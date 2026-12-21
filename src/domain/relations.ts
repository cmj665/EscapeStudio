import type { Project, Prop } from "./types";
export type PropRelation =
  | "supportPropId"
  | "containedInPropId"
  | "coveredPropId"
  | "controlsPropId"
  | "unlocksPropId";
export function relationError(
  project: Project,
  prop: Prop,
  field: PropRelation,
  targetId?: string,
) {
  if (!targetId) return "";
  const target = project.props.find((x) => x.id === targetId);
  if (!target) return "关联组件不存在";
  if (prop.id === target.id) return "组件不能关联自身";
  if (
    ["supportPropId", "containedInPropId", "coveredPropId"].includes(field) &&
    target.roomId !== prop.roomId
  )
    return "此关系要求组件处于同一房间";
  if (
    field === "supportPropId" &&
    target.bounds.height + target.transform.position.y >=
      project.rooms.find((r) => r.id === prop.roomId)!.height
  )
    return "支撑物顶部超出房间高度";
  let cursor: Prop | undefined = target;
  const seen = new Set<string>();
  while (cursor && !seen.has(cursor.id)) {
    if (cursor.id === prop.id) return "组件关系不能形成循环";
    seen.add(cursor.id);
    const nextId: string | undefined = cursor[field];
    cursor = nextId ? project.props.find((x) => x.id === nextId) : undefined;
  }
  return "";
}
export function setRelation(
  project: Project,
  prop: Prop,
  field: PropRelation,
  targetId?: string,
) {
  const error = relationError(project, prop, field, targetId);
  if (error) return { error };
  let next: Prop = { ...prop, [field]: targetId };
  if (field === "supportPropId" && targetId) {
    const support = project.props.find((x) => x.id === targetId)!;
    next = {
      ...next,
      placementType: "surface",
      transform: {
        ...next.transform,
        position: {
          ...next.transform.position,
          y:
            support.transform.position.y +
            support.bounds.height * support.transform.scale.y,
        },
      },
    };
  } else if (field === "supportPropId" && !targetId)
    next = { ...next, placementType: "floor" };
  return { prop: next };
}
