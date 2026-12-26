import type { Project } from "./types";
import { exampleProject, assets } from "./scene";
export function themeLabel({ theme, customTheme }: Project["settings"]) {
  return theme.split("、").map(value => value === "自定义" ? customTheme || "自定义主题" : value).join("、");
}

export const uid = () => crypto.randomUUID();
export function createProject(example = false): Project {
  const now = new Date().toISOString();
  const p: Project = {
    id: uid(),
    schemaVersion: 2,
    name: example ? "消失的第七封信 · 基础设置示例" : "",
    createdAt: now,
    updatedAt: now,
    settings: {
      theme: "悬疑",
      customTheme: "",
      summary: example ? "循着一封遗失的信，寻找侦探消失的真相。" : "",
      background: "",
      minPlayers: 4,
      maxPlayers: 6,
      duration: 60,
      difficulty: "普通",
      horror: 1,
      age: "16+",
      plannedRooms: 3,
      area: 80,
      budget: 3000,
      npc: false,
      npcCount: 1,
      npcDescription: "",
      npcModes: [],
      horrorElements: [],
      accessibility: [],
      notes: "",
    },
    rooms: [],
    props: [],
    chapters: [],
    items: [],
    puzzles: [],
    nodes: [],
    edges: [],
    assets,
    story: { world: "", playerRole: "", finalGoal: "", npcRoles: "" },
  };
  return example ? exampleProject(p) : p;
}
export function validateSettings(p: Project): Record<string, string> {
  const s = p.settings;
  const e: Record<string, string> = {};
  if (!p.name.trim()) e.name = "请填写密室名称";
  if (!s.theme.trim()) e.theme = "请至少选择一种主题";
  if (s.theme.split("、").includes("自定义") && !s.customTheme.trim())
    e.customTheme = "请填写自定义主题";
  for (const k of [
    "minPlayers",
    "maxPlayers",
    "plannedRooms",
    ...(s.npc ? ["npcCount"] : []),
  ] as const) {
    const v = s[k as keyof typeof s];
    if (typeof v !== "number" || !Number.isInteger(v) || v < 1)
      e[k] = "请输入正整数";
  }
  if (s.minPlayers > s.maxPlayers) e.maxPlayers = "最多人数不能小于最少人数";
  if (s.plannedRooms > 6) e.plannedRooms = "计划房间数为 1–6";
  if (!(s.area > 0)) e.area = "面积须大于 0";
  if (typeof s.budget !== "number" || !(s.budget >= 0)) e.budget = "预算不能为负数";
  if (!(s.duration >= 15 && s.duration <= 120))
    e.duration = "时长为 15–120 分钟";
  return e;
}
export function progress(p: Project) {
  // Only completed, verifiable design milestones count; later checks never assume success.
  const checks = [
    Object.keys(validateSettings(p)).length === 0,
    p.chapters.some((c) => !!c.title.trim() && !!c.content.trim()),
    p.rooms.length > 0 && !!p.entryRoomId,
    p.puzzles.length > 0,
    p.nodes.some((n) => n.type === "end") && p.edges.length > 0,
    false,
    false,
  ];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}
export function duplicateProject(p: Project, idMap?: Map<string,string>): Project {
  const copy = structuredClone(p);
  const ids = new Map<string, string>([[p.id, uid()]]);
  for (const list of [
    p.rooms,
    p.props,
    p.chapters,
    p.items,
    p.puzzles,
    p.nodes,
    p.edges,
  ])
    for (const entity of list) ids.set(entity.id, uid());
  for (const puzzle of p.puzzles)
    if (puzzle.answerConfig.type === "sequence")
      for (const option of puzzle.answerConfig.options)
        if (!ids.has(option.id)) ids.set(option.id, uid());
  if (idMap) for (const [oldId,newId] of ids) idMap.set(oldId,newId);
  const refs = new Set([
    "id",
    "projectId",
    "roomId",
    "propId",
    "parentId",
    "entryRoomId",
    "supportPropId",
    "targetRoomId",
    "triggerNodeId",
    "chapterId",
    "puzzleId",
    "keyId",
    "coveredPropId",
    "coverId",
    "containedInPropId",
    "controlsPropId",
    "unlocksPropId",
    "entityId",
    "targetId",
    "source",
    "sourceId",
    "target",
  ]);
  const arrays = new Set(["grantedItemIds", "itemIds", "sequence", "mechanismIds"]);
  function walk(v: unknown, key = ""): unknown {
    // Asset and slot identifiers are scoped to their owning project/asset.
    if (["assets", "storageSlots", "defaultSlots"].includes(key)) return v;
    if (typeof v === "string")
      return refs.has(key) || arrays.has(key) ? (ids.get(v) ?? v) : v;
    if (Array.isArray(v)) return v.map((x) => walk(x, key));
    if (v && typeof v === "object")
      return Object.fromEntries(
        Object.entries(v).map(([k, x]) => [k, walk(x, k)]),
      );
    return v;
  }
  const result = walk(copy) as Project;
  result.name = `${p.name || "未命名项目"} · 副本`;
  result.createdAt = result.updatedAt = new Date().toISOString();
  return result;
}
