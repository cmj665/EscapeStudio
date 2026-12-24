import type { Project, Condition, Effect } from "./types";
import { connections, connectionKinds } from "./map";
import { analyzeReachability } from "./reachability";
import { conditionNames, effectNames } from "./logicLabels";

export const puzzleTypes = {
  number: "数字密码",
  text: "文字密码",
  key: "钥匙",
  items: "物品组合",
  sequence: "顺序机关",
  mechanism: "机关组合",
};
export const resetNames = {
  once: "单次触发",
  toggle: "手动复位",
  auto: "自动复位",
};
export const mechanismAssets = new Set([
  "button",
  "lever",
  "pressurePlate",
  "rotary",
]);
export function designVersion(p: Project) {
  // Hash the actual design in addition to the modification time.
  let hash = 2166136261;
  for (const char of JSON.stringify(p)) {
    hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
  }
  return p.updatedAt + " / " + (hash >>> 0).toString(16);
}
export function entityName(p: Project, id: string) {
  return (
    p.props.find((x) => x.id === id)?.name ??
    p.puzzles.find((x) => x.id === id)?.name ??
    p.rooms.find((x) => x.id === id)?.name ??
    p.chapters.find((x) => x.id === id)?.title ??
    id
  );
}
export function conditionText(p: Project, c?: Condition): string {
  if (!c) return "未配置";
  if (c.type === "All" || c.type === "Any")
    return (
      "(" +
      c.children
        .map((child) => conditionText(p, child))
        .join(c.type === "All" ? " 且 " : " 或 ") +
      ")"
    );
  return conditionNames[c.type] + " " + entityName(p, c.targetId);
}
export function effectText(p: Project, e: Effect) {
  return (
    effectNames[e.type] +
    ("targetId" in e ? " " + entityName(p, e.targetId) : "") +
    (e.timing
      ? " · " +
        (e.timing.mode === "parallel" ? "并行" : "顺序") +
        " / 延迟 " +
        e.timing.delayMs +
        "ms / 配置 " +
        e.timing.durationMs +
        "ms"
      : "")
  );
}
export function designReport(p: Project) {
  const effects = [
    ...p.puzzles.flatMap((q) => q.effects ?? []),
    ...p.nodes.flatMap((n) => n.effects ?? []),
    ...p.props.flatMap((o) => o.reset?.effects ?? []),
  ];
  const mechanisms = p.props.filter(
    (o) => mechanismAssets.has(o.assetId) || o.motion || o.reveal || o.reset,
  );
  const refs = new Set<string>();
  const addConditions = (c?: Condition) => {
    if (!c) return;
    if (c.type === "All" || c.type === "Any") c.children.forEach(addConditions);
    else refs.add(c.targetId);
  };
  for (const q of p.puzzles) {
    if (q.propId) refs.add(q.propId);
    addConditions(q.conditions);
    const a = q.answerConfig;
    if (a.type === "key") refs.add(a.keyId);
    if (a.type === "items") a.itemIds.forEach((id) => refs.add(id));
    if (a.type === "sequence") a.sequence.forEach((id) => refs.add(id));
    if (a.type === "mechanism") a.mechanismIds.forEach((id) => refs.add(id));
    q.rewards.forEach((r) => refs.add(r.targetId));
  }
  p.nodes.forEach((n) => {
    addConditions(n.condition);
    if (n.entityId) refs.add(n.entityId);
  });
  const actionRefs = new Set(
    effects.flatMap((e) => ("targetId" in e ? [e.targetId] : [])),
  );
  // Only direct CompleteGame producers are goal candidates. Multiple producers may be alternatives.
  const goalPuzzles = p.puzzles.filter((q) =>
    q.effects?.some((e) => e.type === "CompleteGame"),
  );
  const goalNodes = p.nodes.filter(
    (n) =>
      n.type === "end" || n.effects?.some((e) => e.type === "CompleteGame"),
  );
  const necessaryPuzzles =
    p.puzzles.length <= 50 && analyzeReachability(p).status === "reachable"
      ? p.puzzles
          .filter((q) => {
            const without = {
              ...p,
              puzzles: p.puzzles.map((candidate) =>
                candidate.id === q.id
                  ? {
                      ...candidate,
                      conditions: { type: "Any" as const, children: [] },
                    }
                  : candidate,
              ),
            };
            return analyzeReachability(without).status === "unreachable";
          })
          .map((q) => q.id)
      : [];
  return {
    version: designVersion(p),
    links: connections(p),
    mechanisms,
    goalPuzzles,
    goalNodes,
    necessaryPuzzles,
    stats: {
      房间: p.rooms.length,
      通道: connections(p).length,
      普通门: p.props.filter(
        (o) => o.assetId === "door" && !o.hidden && !o.reveal,
      ).length,
      暗门: p.props.filter(
        (o) =>
          connectionKinds.includes(
            o.assetId as (typeof connectionKinds)[number],
          ) &&
          (o.hidden ||
            o.reveal ||
            ["secretDoor", "hiddenEntrance"].includes(o.assetId)),
      ).length,
      对象实例: p.props.length,
      素材种类: new Set(p.props.map((o) => o.assetId)).size,
      容器: p.props.filter(
        (o) =>
          o.storageSlots?.length ||
          [
            "safe",
            "chest",
            "box",
            "fileBox",
            "drawer",
            "nightstand",
            "cabinet",
            "storageCabinet",
            "wardrobe",
          ].includes(o.assetId),
      ).length,
      可拾取道具: p.props.filter((o) => o.pickup).length,
      线索: p.props.filter((o) => o.clueText.trim() || o.readable).length,
      谜题: p.puzzles.length,
      机关: p.props.filter((o) => mechanismAssets.has(o.assetId) || o.reset)
        .length,
      运动及显现对象: p.props.filter((o) => o.motion || o.reveal).length,
      显式动作: effects.length,
      单次复位配置: mechanisms.filter((o) => o.reset?.mode === "once").length,
      手动复位配置: mechanisms.filter((o) => o.reset?.mode === "toggle").length,
      自动复位配置: mechanisms.filter((o) => o.reset?.mode === "auto").length,
    },
    objects: p.props.map((o) => ({
      id: o.id,
      name: o.name,
      roomId: o.roomId,
      asset: p.assets.find((a) => a.id === o.assetId)?.name ?? o.assetId,
      parent: o.parentId ? entityName(p, o.parentId) : "—",
      pickup: !!o.pickup,
      puzzle: refs.has(o.id) || actionRefs.has(o.id),
      action: actionRefs.has(o.id) || !!o.motion || !!o.reveal || !!o.reset,
    })),
  };
}
