import type { Project } from "./types";
import type { TestRecord } from "./testReport";
import { duplicateProject } from "./projects";
import { validateExchangeProject } from "./exchangeValidation";
import { validateProject } from "./projectValidation";
import {
  encode,
  decode,
  packFiles,
  unpackFiles,
  MAX_PACKAGE,
  MAX_RESOURCE,
  MAX_ENTRIES,
} from "./exchangeZip";
import { assets } from "./scene";

export type ResourceRef = {
  assetId?: string;
  propId?: string;
  field: "cover" | "preview" | "modelUrl" | "clueImage";
};
export interface PackResource {
  path: string;
  mime: string;
  size: number;
  refs: ResourceRef[];
}
export interface ExchangeManifest {
  format: "EscapeStudio";
  exchangeVersion: 1;
  schemaVersion: 2;
  appVersion: string;
  exportedAt: string;
  projectName: string;
  resources: PackResource[];
  missing: { ref: ResourceRef; reason: string }[];
  builtins: string[];
  history: boolean;
  reports: string[];
}
export interface ExchangeOptions {
  format: "json" | "zip";
  history?: TestRecord[];
  reports?: Record<string, string>;
}
const mimeExtensions: Record<string, string> = {
  "image/png": "png",
  "image/jpeg": "jpg",
  "image/gif": "gif",
  "image/webp": "webp",
  "model/gltf-binary": "glb",
};
const resourceType = (ref: ResourceRef) =>
  ref.field === "modelUrl" ? "model" : "image";
function base64(bytes: Uint8Array) {
  let s = "";
  for (let i = 0; i < bytes.length; i += 8192)
    s += String.fromCharCode(...bytes.subarray(i, i + 8192));
  return btoa(s);
}
function dataUrl(mime: string, bytes: Uint8Array) {
  return "data:" + mime + ";base64," + base64(bytes);
}
function dataBytes(value: string) {
  const match = /^data:([^;,]+);base64,([A-Za-z0-9+/=]+)$/.exec(value);
  if (!match) throw Error("仅支持 Base64 资源数据");
  if (match[2].length > MAX_RESOURCE * 1.4) throw Error("资源超过 16 MiB");
  return {
    mime: match[1],
    bytes: Uint8Array.from(atob(match[2]), (c) => c.charCodeAt(0)),
  };
}
export async function verifyImportedImages(project: Project) {
  if (typeof createImageBitmap !== "function") return;
  const images = new Set(
    refs(project)
      .filter((r) => resourceType(r.ref) === "image")
      .map((r) => r.value),
  );
  for (const value of images) {
    const { mime, bytes } = dataBytes(value);
    let bitmap: ImageBitmap;
    try {
      bitmap = await createImageBitmap(
        new Blob([new Uint8Array(bytes)], { type: mime }),
      );
    } catch {
      throw Error("导入图片内容无法解码");
    }
    const tooLarge = bitmap.width * bitmap.height > 24000000;
    bitmap.close();
    if (tooLarge) throw Error("导入图片像素数量超过 2400 万");
  }
}
function verifyResource(
  mime: string,
  bytes: Uint8Array,
  kind: "image" | "model",
) {
  if (!mimeExtensions[mime] || bytes.length > MAX_RESOURCE || bytes.length < 4)
    throw Error("不支持的资源类型或大小");
  const b = bytes,
    v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  if (kind === "model") {
    if (
      mime !== "model/gltf-binary" ||
      b.length < 20 ||
      v.getUint32(0, true) !== 0x46546c67 ||
      v.getUint32(4, true) !== 2 ||
      v.getUint32(8, true) !== b.length ||
      v.getUint32(16, true) !== 0x4e4f534a
    )
      throw Error("只支持自包含 GLB 2.0 模型");
    const end = 20 + v.getUint32(12, true);
    if (end > b.length) throw Error("GLB 结构损坏");
    const json = JSON.parse(decode(b.subarray(20, end))) as {
      buffers?: { uri?: string }[];
      images?: { uri?: string }[];
    };
    if (
      [...(json.buffers ?? []), ...(json.images ?? [])].some((o) => o.uri) ||
      /"uri"\s*:/.test(JSON.stringify(json))
    )
      throw Error("GLB 含外部资源，无法完整迁移");
    return;
  }
  const ok =
    (mime === "image/png" &&
      b[0] === 137 &&
      b[1] === 80 &&
      b[2] === 78 &&
      b[3] === 71) ||
    (mime === "image/jpeg" && b[0] === 255 && b[1] === 216) ||
    (mime === "image/gif" &&
      String.fromCharCode(...b.subarray(0, 3)) === "GIF") ||
    (mime === "image/webp" &&
      b.length >= 12 &&
      String.fromCharCode(...b.subarray(0, 4)) === "RIFF" &&
      String.fromCharCode(...b.subarray(8, 12)) === "WEBP");
  if (!ok) throw Error("图片类型与文件内容不一致");
}
function refs(project: Project): { ref: ResourceRef; value: string }[] {
  const result: { ref: ResourceRef; value: string }[] = [];
  if (project.cover)
    result.push({ ref: { field: "cover" }, value: project.cover });
  for (const prop of project.props) {
    if (prop.clueImage)
      result.push({ ref: { propId: prop.id, field: "clueImage" }, value: prop.clueImage });
  }
  for (const a of project.assets) {
    if (a.modelUrl)
      result.push({
        ref: { assetId: a.id, field: "modelUrl" },
        value: a.modelUrl,
      });
    if (
      a.preview &&
      (/^(?:data:|blob:|escape-resource:|https?:|\/|\.\/)/i.test(a.preview) ||
        /\.(?:png|jpe?g|webp|gif)(?:\?|$)/i.test(a.preview))
    )
      result.push({
        ref: { assetId: a.id, field: "preview" },
        value: a.preview,
      });
  }
  return result;
}
function assign(project: Project, ref: ResourceRef, value?: string) {
  if (ref.field === "clueImage") {
    const prop = project.props.find(p => p.id === ref.propId);
    if (!prop || ref.assetId) throw Error("线索图片关联目标无效");
    prop.clueImage = value;
    if (!value) delete prop.clueFrame;
    return;
  }
  if (ref.propId) throw Error("资源关联目标无效");
  if (ref.field === "cover" && !ref.assetId) {
    project.cover = value;
    return;
  }
  const asset = project.assets.find((a) => a.id === ref.assetId);
  if (!asset || !["preview", "modelUrl"].includes(ref.field))
    throw Error("资源关联目标无效");
  asset[ref.field as "preview" | "modelUrl"] = value;
}
async function readResource(value: string, kind: "image" | "model") {
  if (value.startsWith("data:")) return dataBytes(value);
  if (typeof location === "undefined") throw Error("无法读取本地资源");
  const url = new URL(value, location.href);
  if (
    url.protocol !== "blob:" &&
    (url.origin !== location.origin ||
      !["http:", "https:"].includes(url.protocol))
  )
    throw Error("外部资源无法保证可携带，已记录缺失");
  const response = await fetch(url);
  if (!response.ok) throw Error("资源已丢失或无法读取");
  const length = Number(response.headers.get("content-length") ?? 0);
  if (length > MAX_RESOURCE) throw Error("资源超过 16 MiB");
  const reader = response.body?.getReader();
  if (!reader) throw Error("资源无法读取");
  let total = 0;
  const chunks: Uint8Array[] = [];
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.length;
    if (total > MAX_RESOURCE) {
      await reader.cancel();
      throw Error("资源超过 16 MiB");
    }
    chunks.push(value);
  }
  const bytes = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  const mime =
    kind === "model"
      ? "model/gltf-binary"
      : (response.headers.get("content-type") ?? "").split(";")[0];
  return { mime, bytes };
}
const projectFields = [
  "id",
  "schemaVersion",
  "name",
  "createdAt",
  "updatedAt",
  "settings",
  "cover",
  "rooms",
  "props",
  "chapters",
  "items",
  "puzzles",
  "nodes",
  "edges",
  "assets",
  "story",
  "entryRoomId",
] as const;
function snapshotProject(project: Project) {
  return Object.fromEntries(
    projectFields.map((key) => [key, structuredClone(project[key])]),
  ) as unknown as Project;
}
const historyFields = [
  "id",
  "projectId",
  "projectName",
  "version",
  "owner",
  "startedAt",
  "endedAt",
  "updatedAt",
  "result",
  "mode",
  "debug",
  "fullStart",
  "rooms",
  "puzzles",
  "objects",
  "events",
  "droppedEvents",
  "time",
  "roomStats",
  "roomOrder",
  "solvedIds",
  "counts",
  "puzzleStats",
] as const;
function historical(records: TestRecord[], id: string) {
  return records
    .filter((r) => r.projectId === id && r.result !== "running")
    .slice(0, 100)
    .map(
      (r) =>
        ({
          ...Object.fromEntries(
            historyFields.map((k) => [k, structuredClone(r[k])]),
          ),
          owner: "",
          events: r.events.map((e) => {
            const {
              id,
              sessionId,
              type,
              category,
              at,
              roomId,
              objectId,
              puzzleId,
              name,
              ok,
              reason,
              itemIds,
              actionId,
              actionType,
              durationMs,
            } = e;
            return {
              id,
              sessionId,
              type,
              category,
              at,
              roomId,
              objectId,
              puzzleId,
              name,
              ok,
              reason,
              itemIds,
              actionId,
              actionType,
              durationMs,
            };
          }),
        }) as TestRecord,
    );
}
export async function exportExchange(
  source: Project,
  options: ExchangeOptions,
  onProgress?: (message: string) => void,
) {
  const project = snapshotProject(source);
  validateExchangeProject(project);
  const manifest: ExchangeManifest = {
    format: "EscapeStudio",
    exchangeVersion: 1,
    schemaVersion: 2,
    appVersion: "0.1.0",
    exportedAt: new Date().toISOString(),
    projectName: project.name,
    resources: [],
    missing: [],
    builtins: assets.map((a) => a.id),
    history: options.history !== undefined,
    reports: Object.keys(options.reports ?? {}),
  };
  const files: Record<string, Uint8Array> = {},
    seen = new Map<string, PackResource>(),
    references = refs(project);
  let total = 0;
  for (const [index, { ref, value }] of references.entries()) {
    onProgress?.("整理资源 " + (index + 1) + " / " + references.length);
    try {
      if (options.format === "json" && !value.startsWith("data:"))
        throw Error("轻量格式仅保留已经内嵌的资源，请选择完整资源包");
      const { mime, bytes } = await readResource(value, resourceType(ref));
      verifyResource(mime, bytes, resourceType(ref));
      if (options.format === "json") {
        assign(project, ref, dataUrl(mime, bytes));
        continue;
      }
      const key = mime + ":" + base64(bytes);
      let record = seen.get(key);
      if (!record) {
        total += bytes.length;
        if (total > MAX_PACKAGE || seen.size >= MAX_ENTRIES - 5)
          throw Error("资源包容量或数量超限");
        record = {
          path: "assets/" + (seen.size + 1) + "." + mimeExtensions[mime],
          mime,
          size: bytes.length,
          refs: [],
        };
        seen.set(key, record);
        manifest.resources.push(record);
        files[record.path] = bytes;
      }
      record.refs.push(ref);
      assign(project, ref, "escape-resource:" + record.path);
    } catch (e) {
      manifest.missing.push({
        ref,
        reason: e instanceof Error ? e.message : String(e),
      });
      assign(project, ref, undefined);
    }
  }
  const history = options.history
    ? historical(options.history, source.id)
    : undefined;
  if (options.format === "json") {
    const bytes = encode(
      JSON.stringify(
        { manifest, project, history, reports: options.reports },
        null,
        2,
      ),
    );
    if (bytes.length > MAX_PACKAGE) throw Error("文件超过 64 MiB");
    return { bytes, manifest };
  }
  files["manifest.json"] = encode(JSON.stringify(manifest, null, 2));
  files["project.json"] = encode(JSON.stringify(project, null, 2));
  if (history) files["test-history.json"] = encode(JSON.stringify(history));
  for (const [name, html] of Object.entries(options.reports ?? {})) {
    if (!/^[a-zA-Z0-9_-]+\.html$/.test(name)) throw Error("报告文件名称无效");
    files["reports/" + name] = encode(html);
  }
  onProgress?.("生成 ZIP 资源包");
  return { bytes: packFiles(files), manifest };
}
function readJson(bytes: Uint8Array) {
  try {
    return JSON.parse(decode(bytes));
  } catch {
    throw Error("JSON 文件损坏或编码无效");
  }
}
function checkHistory(value: unknown, projectId: string): TestRecord[] {
  if (value === undefined) return [];
  if (!Array.isArray(value) || value.length > 100)
    throw Error("测试历史结构或数量无效");
  const ids = new Set<string>();
  const finite = (n: unknown) =>
    typeof n === "number" && Number.isFinite(n) && n >= 0;
  const dict = (o: unknown) =>
    !!o && typeof o === "object" && !Array.isArray(o);
  const textList = (o: unknown) =>
    Array.isArray(o) && o.every((v) => typeof v === "string");
  const entities = (o: unknown, room = false) =>
    Array.isArray(o) &&
    o.every(
      (v) =>
        !!v &&
        typeof v.id === "string" &&
        typeof v.name === "string" &&
        (!room || typeof v.roomId === "string"),
    );
  for (const r of value) {
    if (
      !r ||
      typeof r.id !== "string" ||
      ids.has(r.id) ||
      r.projectId !== projectId ||
      !["success", "ended", "restarted", "interrupted"].includes(r.result) ||
      typeof r.projectName !== "string" ||
      typeof r.version !== "string" ||
      !["webgl", "list"].includes(r.mode) ||
      !Number.isFinite(r.startedAt) ||
      !Number.isFinite(r.updatedAt) ||
      !Array.isArray(r.events) ||
      r.events.length > 10000 ||
      !Array.isArray(r.rooms) ||
      !Array.isArray(r.puzzles) ||
      !Array.isArray(r.objects) ||
      !Array.isArray(r.roomOrder) ||
      !Array.isArray(r.solvedIds) ||
      !r.time ||
      !dict(r.roomStats) ||
      !dict(r.counts) ||
      !dict(r.puzzleStats) ||
      !finite(r.droppedEvents) ||
      !finite(r.endedAt) ||
      !entities(r.rooms) ||
      !entities(r.objects, true) ||
      !entities(r.puzzles, true) ||
      !textList(r.roomOrder) ||
      !textList(r.solvedIds) ||
      Object.values(r.roomStats).some(
        (s) =>
          !s ||
          !finite((s as { visits: number }).visits) ||
          !finite((s as { ms: number }).ms),
      ) ||
      Object.values(r.counts).some((n) => !finite(n)) ||
      Object.values(r.puzzleStats).some(
        (s) =>
          !s ||
          !finite((s as { errors: number }).errors) ||
          !textList((s as { itemIds: string[] }).itemIds),
      )
    )
      throw Error("测试历史结构无效");
    if (
      !["explore", "interaction", "pause"].every(
        (key) => Number.isFinite(r.time[key]) && r.time[key] >= 0,
      ) ||
      r.events.some(
        (e: unknown) =>
          !e ||
          typeof (e as { id?: unknown }).id !== "string" ||
          (e as { sessionId?: unknown }).sessionId !== r.id ||
          !finite((e as { at?: unknown }).at) ||
          typeof (e as { type?: unknown }).type !== "string" ||
          typeof (e as { roomId?: unknown }).roomId !== "string" ||
          ((e as { itemIds?: unknown }).itemIds !== undefined &&
            !textList((e as { itemIds?: unknown }).itemIds)),
      )
    )
      throw Error("测试历史事件无效");
    ids.add(r.id);
  }
  return historical(value as TestRecord[], projectId);
}
export function importExchange(bytes: Uint8Array, format: "json" | "zip") {
  if (bytes.length > MAX_PACKAGE) throw Error("文件超过 64 MiB");
  const files = format === "zip" ? unpackFiles(bytes) : undefined;
  if (files && (!files["manifest.json"] || !files["project.json"]))
    throw Error("ZIP 缺少 manifest.json 或 project.json");
  const result = files
    ? {
        manifest: readJson(files["manifest.json"]),
        project: readJson(files["project.json"]),
        history: files["test-history.json"]
          ? readJson(files["test-history.json"])
          : undefined,
      }
    : readJson(bytes);
  // Legacy raw schema 2 is the prior emergency backup format, one project at a time.
  const legacy =
    result?.schemaVersion === 2 ||
    (Array.isArray(result) &&
      result.length === 1 &&
      result[0]?.schemaVersion === 2);
  const manifest: ExchangeManifest = legacy
    ? {
        format: "EscapeStudio",
        exchangeVersion: 1,
        schemaVersion: 2,
        appVersion: "legacy",
        exportedAt: "",
        projectName: "",
        resources: [],
        missing: [],
        builtins: [],
        history: false,
        reports: [],
      }
    : result?.manifest;
  if (
    !manifest ||
    manifest.format !== "EscapeStudio" ||
    manifest.exchangeVersion !== 1 ||
    manifest.schemaVersion !== 2
  )
    throw Error("不支持的交换格式或版本");
  if (
    !Array.isArray(manifest.resources) ||
    manifest.resources.length > MAX_ENTRIES ||
    !Array.isArray(manifest.missing) ||
    !Array.isArray(manifest.reports) ||
    manifest.missing.some(
      (m) =>
        !m ||
        !m.ref ||
        !["cover", "preview", "modelUrl", "clueImage"].includes(m.ref.field) ||
        typeof m.reason !== "string",
    ) ||
    manifest.reports.some(
      (name) =>
        typeof name !== "string" || !/^[a-zA-Z0-9_-]+\.html$/.test(name),
    )
  )
    throw Error("资源清单无效");
  if (files && manifest.reports.some((name) => !files["reports/" + name]))
    throw Error("报告清单与资源包不一致");
  const raw = legacy
    ? Array.isArray(result)
      ? result[0]
      : result
    : result.project;
  const project = validateExchangeProject(raw),
    claimed = new Set<string>();
  for (const resource of manifest.resources) {
    if (
      !resource ||
      !files ||
      typeof resource.path !== "string" ||
      !resource.path.startsWith("assets/") ||
      claimed.has(resource.path) ||
      !files[resource.path] ||
      files[resource.path].length !== resource.size ||
      !Array.isArray(resource.refs) ||
      !resource.refs.length
    )
      throw Error("资源清单缺失或无效");
    claimed.add(resource.path);
    for (const ref of resource.refs) {
      if (!ref || !["cover", "modelUrl", "preview", "clueImage"].includes(ref.field))
        throw Error("资源引用无效");
      const original = refs(project).find(
        (r) => r.ref.field === ref.field && r.ref.assetId === ref.assetId && r.ref.propId === ref.propId,
      );
      if (original?.value !== "escape-resource:" + resource.path)
        throw Error("资源引用与清单不一致");
      verifyResource(resource.mime, files[resource.path], resourceType(ref));
      assign(project, ref, dataUrl(resource.mime, files[resource.path]));
    }
  }
  if (
    files &&
    Object.keys(files).some(
      (path) => path.startsWith("assets/") && !claimed.has(path),
    )
  )
    throw Error("ZIP 包含未声明资源");
  for (const { ref, value } of refs(project)) {
    if (!value.startsWith("data:")) throw Error("存在未恢复或不安全的资源地址");
    const { mime, bytes } = dataBytes(value);
    verifyResource(mime, bytes, resourceType(ref));
  }
  const history = checkHistory(legacy ? undefined : result.history, project.id);
  if (!legacy && manifest.history !== (result.history !== undefined))
    throw Error("测试历史与清单不一致");
  return {
    project,
    manifest,
    history,
    legacy,
    check: validateProject(project),
  };
}
export function remapImported(
  project: Project,
  history: TestRecord[],
  name: string,
) {
  const map = new Map<string, string>(),
    copy = duplicateProject(project, map);
  copy.name = name.trim() || project.name;
  const ref = (id: string) => {
    if (!id) return id;
    if (!map.has(id)) map.set(id, crypto.randomUUID());
    return map.get(id)!;
  };
  const records = history.map((r) => {
    const session = crypto.randomUUID();
    return {
      ...structuredClone(r),
      id: session,
      projectId: copy.id,
      owner: "",
      rooms: r.rooms.map((o) => ({ ...o, id: ref(o.id) })),
      objects: r.objects.map((o) => ({
        ...o,
        id: ref(o.id),
        roomId: ref(o.roomId),
      })),
      puzzles: r.puzzles.map((o) => ({
        ...o,
        id: ref(o.id),
        roomId: ref(o.roomId),
      })),
      roomOrder: r.roomOrder.map(ref),
      solvedIds: r.solvedIds.map(ref),
      roomStats: Object.fromEntries(
        Object.entries(r.roomStats).map(([id, s]) => [ref(id), s]),
      ),
      puzzleStats: Object.fromEntries(
        Object.entries(r.puzzleStats).map(([id, s]) => [
          ref(id),
          { ...s, itemIds: s.itemIds.map(ref) },
        ]),
      ),
      events: r.events.map((e) => ({
        ...e,
        id: crypto.randomUUID(),
        sessionId: session,
        roomId: ref(e.roomId),
        objectId: e.objectId ? ref(e.objectId) : undefined,
        puzzleId: e.puzzleId ? ref(e.puzzleId) : undefined,
        itemIds: e.itemIds?.map(ref),
        actionId: e.actionId ? ref(e.actionId) : undefined,
      })),
    };
  });
  return { project: copy, history: records };
}
