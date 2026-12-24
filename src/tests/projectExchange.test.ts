import { it, expect } from "vitest";
import { createProject } from "../domain/projects";
import { createHiddenDoorExample } from "../domain/hiddenDoorExample";
import {
  exportExchange,
  importExchange,
  remapImported,
} from "../domain/projectExchange";
import { packFiles, unpackFiles, encode } from "../domain/exchangeZip";
import { TestRecorder } from "../domain/testReport";
import { initialRun } from "../domain/puzzleEngine";
import { designDocument, testDocument } from "../domain/reportDocument";
const image =
  "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVQIHWP4z8DwHwAFgAI/ScLttAAAAABJRU5ErkJggg==";
it("lightweight export restores actual project and omits history by default", async () => {
  const p = createProject(true),
    original = structuredClone(p);
  p.cover = image;
  const result = await exportExchange(p, { format: "json" }),
    restored = importExchange(result.bytes, "json");
  expect(restored.project.props).toHaveLength(p.props.length);
  expect(restored.project.cover).toBe(image);
  expect(restored.history).toEqual([]);
  expect(restored.check.issues.filter((i) => i.severity === "ERROR")).toEqual(
    [],
  );
  expect({ ...p, cover: undefined }).toEqual({ ...original, cover: undefined });
});
it("zip deduplicates cover and custom preview and restores inline bytes", async () => {
  const p = createProject(true);
  p.cover = image;
  p.assets = [
    ...p.assets,
    { ...p.assets[0], id: "custom-image", preview: image },
  ];
  const result = await exportExchange(p, { format: "zip" }),
    files = unpackFiles(result.bytes);
  expect(result.manifest.resources).toHaveLength(1);
  expect(result.manifest.resources[0].refs).toHaveLength(2);
  expect(Object.keys(files)).toContain("assets/1.png");
  const restored = importExchange(result.bytes, "zip");
  expect(restored.project.cover).toBe(image);
  expect(
    restored.project.assets.find((a) => a.id === "custom-image")?.preview,
  ).toBe(image);
});
it("new project remaps nested objects, motion trigger, conditions and reset actions", async () => {
  for (const mode of ["slide", "leaf", "bookcase", "custom"] as const) {
    const p = createHiddenDoorExample(mode);
    const result = await exportExchange(p, { format: "zip" }),
      restored = importExchange(result.bytes, "zip"),
      copy = remapImported(restored.project, [], "新项目").project;
    expect(copy.id).not.toBe(p.id);
    expect(copy.props[0].id).not.toBe(p.props[0].id);
    expect(copy.props[0].reveal?.mode).toBe(mode);
    if (mode === "bookcase" || mode === "custom") {
      expect(copy.props[0].reveal?.coverId).toBe(copy.props[2].id);
      expect(copy.props[2].motion?.trigger.sourceId).toBe(copy.puzzles[0].id);
      expect(copy.props[3].parentId).toBe(copy.props[2].id);
    }
    expect(copy.props[1].reset).toEqual(p.props[1].reset);
  }
});
it("supports legacy schema 2 raw project and refuses unsupported versions", () => {
  const p = createProject(true);
  expect(importExchange(encode(JSON.stringify(p)), "json").legacy).toBe(true);
  expect(() =>
    importExchange(encode(JSON.stringify({ ...p, schemaVersion: 3 })), "json"),
  ).toThrow();
  expect(() => importExchange(encode("{broken"), "json")).toThrow();
  expect(() => importExchange(new Uint8Array([1, 2, 3]), "zip")).toThrow();
});
it("rejects unsafe paths and corrupted bytes before extracting", () => {
  const unsafe = packFiles({ "../unsafe.json": encode("bad") });
  expect(() => unpackFiles(unsafe)).toThrow();
  const valid = packFiles({ "manifest.json": encode("ok") });
  valid[43] ^= 1;
  expect(() => unpackFiles(valid)).toThrow();
});
it("invalid ID / nonfinite / cyclic containers cannot be imported", () => {
  const p = createProject(true);
  p.props[1].id = p.props[0].id;
  expect(() => importExchange(encode(JSON.stringify(p)), "json")).toThrow(
    "重复",
  );
  const q = createProject(true);
  q.props[0].parentId = q.props[1].id;
  q.props[1].parentId = q.props[0].id;
  expect(() => importExchange(encode(JSON.stringify(q)), "json")).toThrow(
    "循环",
  );
  const r = createProject(true);
  r.props[0].transform.position.x = Infinity;
  expect(() => importExchange(encode(JSON.stringify(r)), "json")).toThrow();
});
it("unfinished backup allowed, explicit historical sessions preserve facts and map references", async () => {
  const p = createProject(true);
  const record = new TestRecorder(p, initialRun(p), "private-owner", {
    webgl: false,
    debug: false,
    fullStart: true,
  });
  record.finish("ended");
  const result = await exportExchange(p, {
    format: "zip",
    history: [record.snapshot()],
  });
  const restored = importExchange(result.bytes, "zip");
  const copy = remapImported(restored.project, restored.history, "新项目");
  expect(copy.history[0].projectId).toBe(copy.project.id);
  expect(copy.history[0].id).not.toBe(record.record.id);
  expect(copy.history[0].owner).toBe("");
  expect(copy.history[0].rooms[0].id).toBe(copy.project.rooms[0].id);
  expect(copy.history[0].projectName).toBe(p.name);
  expect(copy.history[0].result).toBe("ended");
  const empty = createProject();
  expect(
    importExchange(
      (await exportExchange(empty, { format: "zip" })).bytes,
      "zip",
    ).check.issues.length,
  ).toBeGreaterThan(0);
});
it("report documents escape user content and retain every object and historical name", () => {
  const p = createProject(true);
  p.name = "<script>恶意</script>";
  const html = designDocument(p);
  expect(html).toContain("&lt;script&gt;");
  expect(html).not.toContain("<script>");
  expect(html).toContain("道具清单");
  expect(html).toContain(p.props.at(-1)!.name);
  const r = new TestRecorder(p, initialRun(p), "test", {
    webgl: false,
    debug: false,
    fullStart: true,
  });
  r.finish("ended");
  p.name = "新版";
  expect(testDocument(r.snapshot())).toContain("主动结束");
  expect(testDocument(r.snapshot())).not.toContain("新版");
});
it("rejects high compression and resource type mismatches; records unavailable resource explicitly", async () => {
  const { zipSync } = await import("fflate");
  const compressed = zipSync(
    { "manifest.json": encode("a".repeat(10000)) },
    { level: 9 },
  );
  expect(() => unpackFiles(compressed)).toThrow(/压缩/);
  const p = createProject(true);
  p.cover = "data:image/png;base64,SGVsbG8=";
  const r = await exportExchange(p, { format: "zip" });
  expect(r.manifest.missing).toHaveLength(1);
  expect(importExchange(r.bytes, "zip").project.cover).toBeUndefined();
});
it("supports self-contained GLB and refuses a model with external dependencies", async () => {
  const glb = (payload: object) => {
    const raw = encode(JSON.stringify(payload)),
      alignment = (raw.length + 3) & ~3,
      bytes = new Uint8Array(20 + alignment);
    const v = new DataView(bytes.buffer);
    v.setUint32(0, 0x46546c67, true);
    v.setUint32(4, 2, true);
    v.setUint32(8, bytes.length, true);
    v.setUint32(12, alignment, true);
    v.setUint32(16, 0x4e4f534a, true);
    bytes.fill(32, 20);
    bytes.set(raw, 20);
    return (
      "data:model/gltf-binary;base64," + btoa(String.fromCharCode(...bytes))
    );
  };
  const p = createProject(true);
  const a = {
    ...p.assets[0],
    id: "custom-glb",
    modelUrl: glb({ asset: { version: "2.0" }, scenes: [{}] }),
  };
  p.assets = [...p.assets, a];
  const r = await exportExchange(p, { format: "zip" });
  expect(r.manifest.resources[0].mime).toBe("model/gltf-binary");
  expect(
    importExchange(r.bytes, "zip").project.assets.find(
      (x) => x.id === "custom-glb",
    )?.modelUrl,
  ).toBe(a.modelUrl);
  a.modelUrl = glb({
    asset: { version: "2.0" },
    buffers: [{ uri: "external.bin" }],
  });
  expect(
    (await exportExchange(p, { format: "zip" })).manifest.missing[0].reason,
  ).toContain("外部资源");
});
it("rejects unsupported runtime fields and leaves model-local asset and slot identifiers untouched", () => {
  const p = createProject(true);
  expect(() =>
    importExchange(
      encode(JSON.stringify({ ...p, pendingActions: [] })),
      "json",
    ),
  ).toThrow("不支持的项目字段");
  const a = { ...p.assets[0], id: p.props[0].id };
  p.assets = [...p.assets, a];
  p.props[0].assetId = a.id;
  const c = remapImported(p, [], "copy").project;
  expect(c.assets.some((x) => x.id === a.id)).toBe(true);
  expect(c.props[0].assetId).toBe(a.id);
});
