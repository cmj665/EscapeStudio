import type { Project } from "./types";
import { createProject } from "./projects";
import { normalizeProject, assets } from "./scene";
type Obj = Record<string, unknown>;
const obj = (v: unknown, label: string): Obj => {
  if (!v || typeof v !== "object" || Array.isArray(v))
    throw Error(label + " 必须是对象");
  return v as Obj;
};
const arr = (v: unknown, label: string): unknown[] => {
  if (!Array.isArray(v) || v.length > 10000)
    throw Error(label + " 必须是长度合理的数组");
  return v;
};
const str = (v: unknown, label: string) => {
  if (typeof v !== "string") throw Error(label + " 必须是文本");
  return v;
};
const num = (v: unknown, label: string) => {
  if (typeof v !== "number" || !Number.isFinite(v) || Math.abs(v) > 1e12)
    throw Error(label + " 数值无效");
  return v;
};
const bool = (v: unknown, label: string) => {
  if (typeof v !== "boolean") throw Error(label + " 必须为布尔值");
};
const one = (v: unknown, values: string[], label: string) => {
  if (typeof v !== "string" || !values.includes(v))
    throw Error(label + " 类型不支持");
};
const strings = (v: unknown, label: string) =>
  arr(v, label).forEach((x) => str(x, label));
function vector(v: unknown, label: string, keys = ["x", "y", "z"]) {
  const o = obj(v, label);
  keys.forEach((k) => num(o[k], label + "." + k));
}
function pose(v: unknown, label: string) {
  const o = obj(v, label);
  vector(o.position, label);
  num(o.yaw, label + ".yaw");
}
function bounds(v: unknown, label: string) {
  const o = obj(v, label);
  for (const k of ["width", "height", "depth"])
    if (num(o[k], label) <= 0) throw Error(label + " 尺寸必须为正数");
}
function slots(v: unknown, label: string) {
  const ids = new Set<string>();
  for (const x of arr(v, label)) {
    const o = obj(x, label),
      id = str(o.id, label);
    if (!id || ids.has(id)) throw Error(label + " 重复槽位ID");
    ids.add(id);
    str(o.name, label);
    vector(o.position, label);
    bounds(o.bounds, label);
    num(o.capacity, label);
    one(o.initialState, ["open", "closed", "locked"], label);
    bool(o.allowNested, label);
  }
}
function condition(v: unknown, depth = 0) {
  if (depth > 30) throw Error("条件层级过深");
  const o = obj(v, "条件");
  one(
    o.type,
    [
      "All",
      "Any",
      "HasItem",
      "ItemDiscovered",
      "ClueRead",
      "PuzzleSolved",
      "ObjectUnlocked",
      "ObjectOpened",
      "MechanismActivated",
      "RoomVisited",
      "RoomUnlocked",
      "StoryReached",
    ],
    "条件",
  );
  if (o.type === "All" || o.type === "Any")
    arr(o.children, "子条件").forEach((c) => condition(c, depth + 1));
  else str(o.targetId, "条件目标");
}
function effects(v: unknown) {
  for (const x of arr(v, "动作")) {
    const o = obj(x, "动作");
    one(
      o.type,
      [
        "UnlockObject",
        "LockObject",
        "OpenObject",
        "CloseObject",
        "RevealObject",
        "HideObject",
        "GrantItem",
        "ConsumeItem",
        "ActivateMechanism",
        "DeactivateMechanism",
        "UnlockRoom",
        "UnlockPassage",
        "AdvanceStory",
        "MoveObject",
        "ShowMessage",
        "CompleteGame",
      ],
      "动作",
    );
    if (o.type === "ShowMessage") str(o.message, "消息");
    else if (o.type !== "CompleteGame") str(o.targetId, "动作目标");
    if (o.type === "MoveObject") {
      vector(o.position, "动作位置");
      if (o.yaw !== undefined) num(o.yaw, "动作角度");
    }
    if (o.timing !== undefined) {
      const t = obj(o.timing, "计时");
      if (num(t.delayMs, "延迟") < 0 || num(t.durationMs, "时长") < 0)
        throw Error("计时不能为负数");
      one(t.mode, ["after", "parallel"], "计时");
    }
  }
}
function inspect(v: unknown, depth = 0) {
  if (depth > 60) throw Error("数据层级过深");
  if (typeof v === "number") num(v, "数据");
  if (v && typeof v === "object")
    for (const [k, x] of Object.entries(v)) {
      if (["__proto__", "prototype", "constructor"].includes(k))
        throw Error("非法数据键");
      inspect(x, depth + 1);
    }
}
export function validateExchangeProject(value: unknown): Project {
  inspect(value);
  const p = obj(value, "项目");
  const projectKeys = new Set([
    "id",
    "schemaVersion",
    "name",
    "settings",
    "cover",
    "createdAt",
    "updatedAt",
    "entryRoomId",
    "rooms",
    "props",
    "chapters",
    "items",
    "puzzles",
    "nodes",
    "edges",
    "assets",
    "story",
  ]);
  for (const key of Object.keys(p))
    if (!projectKeys.has(key)) throw Error("不支持的项目字段：" + key);
  if (p.schemaVersion !== 2)
    throw Error("项目数据版本不受支持（当前支持 schemaVersion 2）");
  str(p.id, "项目ID");
  str(p.name, "项目名称");
  str(p.createdAt, "创建时间");
  str(p.updatedAt, "更新时间");
  const defaults = createProject().settings,
    settings = obj(p.settings, "设置");
  for (const key of Object.keys(settings))
    if (!Object.hasOwn(defaults, key))
      throw Error("不支持的项目配置字段：" + key);
  for (const [key, value] of Object.entries(defaults)) {
    const field = settings[key];
    if (field === undefined) continue;
    if (typeof value === "string") str(field, key);
    else if (typeof value === "number") num(field, key);
    else if (typeof value === "boolean") bool(field, key);
    else strings(field, key);
  }
  const ids = new Set<string>();
  const lists = [
    "rooms",
    "props",
    "chapters",
    "items",
    "puzzles",
    "nodes",
    "edges",
  ] as const;
  for (const key of lists)
    for (const x of arr(p[key], key)) {
      const o = obj(x, key),
        id = str(o.id, key + " ID");
      if (
        !id ||
        ["__proto__", "prototype", "constructor"].includes(id) ||
        ids.has(id) ||
        id === p.id
      )
        throw Error("重复或无效实例ID：" + id);
      ids.add(id);
    }
  const typed = p as unknown as Project;
  for (const r of typed.rooms) {
    str(r.name, "房间名称");
    bounds(r, "房间");
    vector(r.spawn, "出生点", ["x", "y", "z", "yaw"]);
    if (r.origin) vector(r.origin, "房间原点", ["x", "z"]);
    if (r.ambienceLight !== undefined && (num(r.ambienceLight, "环境光") < 0.35 || r.ambienceLight > 1.7))
      throw Error("环境光无效");
  }
  for (const o of typed.props) {
    str(o.name, "对象名称");
    str(o.roomId, "所属房间");
    str(o.assetId, "素材ID");
    str(o.type, "对象类型");
    pose(o.transform, "A姿态");
    vector(o.transform.scale, "缩放");
    bounds(o.bounds, "对象尺寸");
    one(
      o.placementType,
      ["floor", "ground", "wall", "surface", "inside", "behind"],
      "摆放方式",
    );
    for (const k of ["description", "clueText"] as const) str(o[k], k);
    if (o.clueImage !== undefined) str(o.clueImage, "线索图片");
    if (o.clueBackText !== undefined) str(o.clueBackText, "背面内容");
    if (o.clueInnerText !== undefined) str(o.clueInnerText, "夹层内容");
    if (o.clueFrame) {
      const {left, top, width, height, sourceWidth} = o.clueFrame;
      if (!o.clueImage || ![left, top, width, height, sourceWidth].every(Number.isSafeInteger)
        || left < 0 || top < 0 || width < 1 || height < 1 || left + width > sourceWidth
        || sourceWidth > 24000 || top + height > 24000)
        throw Error("线索图片显示范围无效");
    }
    for (const k of ["visible", "explorable"] as const) bool(o[k], k);
    strings(o.grantedItemIds, "奖励道具");
    if (o.storageSlots) slots(o.storageSlots, "容器槽位");
    if (o.motion) {
      pose(o.motion.target, "B姿态");
      if (num(o.motion.durationMs, "运动时长") < 0) throw Error("运动时长无效");
      one(o.motion.easing, ["linear", "easeInOut"], "缓动");
      bool(o.motion.reversible, "可逆");
      one(
        o.motion.trigger?.type,
        ["direct", "mechanism", "puzzle", "item"],
        "运动触发",
      );
    }
    if (o.reveal) {
      if (num(o.reveal.durationMs, "显现时长") < 0) throw Error("显现时长无效");
      num(o.reveal.distance, "显现距离");
      one(o.reveal.easing, ["linear", "easeInOut"], "缓动");
      if (o.reveal.mode)
        one(o.reveal.mode, ["slide", "leaf", "bookcase", "custom"], "暗门方式");
      if (o.reveal.initial) pose(o.reveal.initial, "面板A");
      if (o.reveal.target) pose(o.reveal.target, "面板B");
    }
    if (o.mechanismControl) {
      if (o.mechanismControl.mode)
        one(o.mechanismControl.mode, ["press", "step", "pull", "turn"], "机关操作");
      if (o.mechanismControl.targetAngle !== undefined)
        num(o.mechanismControl.targetAngle, "转盘目标刻度");
      if (o.mechanismControl.tolerance !== undefined && num(o.mechanismControl.tolerance, "转盘容差") <= 0)
        throw Error("转盘容差无效");
    }
    if (o.reset) {
      one(o.reset.mode, ["once", "toggle", "auto"], "复位");
      if (o.reset.effects) effects(o.reset.effects);
      if (o.reset.delayMs !== undefined && num(o.reset.delayMs, "自动等待") < 0)
        throw Error("复位等待无效");
    }
  }
  for (const q of typed.puzzles) {
    str(q.name, "谜题名称");
    str(q.roomId, "谜题房间");
    const a = obj(q.answerConfig, "答案配置");
    one(
      a.type,
      ["number", "text", "items", "sequence", "key", "mechanism"],
      "答案类型",
    );
    if (a.type === "number" || a.type === "text") str(a.answer, "答案");
    if (a.type === "items") strings(a.itemIds, "组合道具");
    if (a.type === "key") str(a.keyId, "钥匙");
    if (a.type === "mechanism") {
      strings(a.mechanismIds, "机关");
      one(a.mode, ["ALL", "ANY"], "机关模式");
    }
    if (a.type === "sequence") {
      strings(a.sequence, "顺序");
      for (const x of arr(a.options, "顺序选项")) {
        const option = obj(x, "选项");
        str(option.id, "选项ID");
        str(option.label, "选项名称");
      }
    }
    strings(q.hints, "提示");
    for (const x of arr(q.rewards, "奖励")) {
      const r = obj(x, "奖励");
      one(r.type, ["item", "room", "chapter"], "奖励类型");
      str(r.targetId, "奖励目标");
    }
    if (q.conditions) condition(q.conditions);
    if (q.effects) effects(q.effects);
  }
  for (const n of typed.nodes) {
    one(
      n.type,
      [
        "start",
        "explore",
        "puzzle",
        "room",
        "chapter",
        "end",
        "interaction",
        "condition",
        "and",
        "or",
        "reward",
        "action",
        "roomUnlock",
        "story",
      ],
      "节点",
    );
    one(n.gate, ["ALL", "ANY"], "节点聚合");
    vector(n.position, "节点位置", ["x", "y"]);
    if (n.condition) condition(n.condition);
    if (n.effects) effects(n.effects);
  }
  for (const e of typed.edges) {
    str(e.source, "边起点");
    str(e.target, "边终点");
    if (e.excerpt !== undefined) str(e.excerpt, "线索摘录");
    if (e.kind) one(e.kind, ["hint", "prerequisite", "trigger"], "边类型");
  }
  for (const c of typed.chapters) {
    str(c.title, "章节名称");
    str(c.content, "章节内容");
    num(c.order, "章节顺序");
  }
  for (const i of typed.items) str(i.name, "道具名称");
  const assetIds = new Set<string>();
  for (const x of arr(p.assets ?? assets, "素材")) {
    const a = obj(x, "素材");
    const id = str(a.id, "素材ID");
    if (assetIds.has(id)) throw Error("重复素材ID");
    assetIds.add(id);
    str(a.name, "素材名称");
    str(a.fallbackGeometry, "素材几何");
    bounds(a.defaultBounds, "素材尺寸");
    if (a.geometry !== undefined) {
      const geometry = obj(a.geometry, "自定义几何");
      one(geometry.shape, ["box", "cylinder", "sphere"], "形状");
      one(geometry.material, ["wood", "metal", "plastic"], "材质");
      bool(geometry.pickup, "可拾取");
      if (typeof geometry.color !== "string" || !/^#[0-9a-f]{6}$/i.test(geometry.color))
        throw Error("自定义颜色无效");
    }
    if (a.defaultSlots) slots(a.defaultSlots, "默认槽位");
    if (a.modelUrl !== undefined) str(a.modelUrl, "模型地址");
    if (a.preview !== undefined) str(a.preview, "素材预览");
  }
  if (p.cover !== undefined) str(p.cover, "封面");
  const normalized = normalizeProject({
    ...typed,
    settings: { ...defaults, ...typed.settings },
  });
  const props = new Map(normalized.props.map((o) => [o.id, o]));
  for (const o of normalized.props) {
    const seen = new Set([o.id]);
    let parent = o.parentId;
    while (parent) {
      if (seen.has(parent)) throw Error("循环容器关系：" + o.name);
      seen.add(parent);
      parent = props.get(parent)?.parentId;
    }
  }
  // Preserve unfinished designs; their reference and logical errors are surfaced by project validation.
  return normalized;
}
