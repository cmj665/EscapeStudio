import type { Project, Prop, Room } from "./types";
import { assets, makeProp } from "./scene";
import { placementError } from "./geometry";
export const connectionKinds = [
  "door",
  "secretDoor",
  "hiddenEntrance",
  "passage",
  "corridor",
  "stairs",
] as const;
export function origin(room: Room) {
  return room.origin ?? { x: 0, z: 0 };
}
export function overlapRoom(candidate: Room, others: Room[]) {
  const a = origin(candidate);
  return others.find(
    (b) =>
      b.id !== candidate.id &&
      a.x < origin(b).x + b.width &&
      a.x + candidate.width > origin(b).x &&
      a.z < origin(b).z + b.depth &&
      a.z + candidate.depth > origin(b).z,
  )?.name;
}
export function connections(project: Project) {
  return project.props.filter(
    (p) =>
      connectionKinds.includes(p.assetId as (typeof connectionKinds)[number]) &&
      p.targetRoomId,
  );
}
export function createConnection(
  project: Project,
  sourceId: string,
  targetId: string,
  kind: string,
): { prop?: Prop; error?: string } {
  const password = kind === "passwordDoor";
  if (password) kind = "door";
  const source = project.rooms.find((x) => x.id === sourceId),
    target = project.rooms.find((x) => x.id === targetId),
    asset = assets.find((x) => x.id === kind);
  if (!source || !target) return { error: "起始房间或目标房间不存在" };
  if (source.id === target.id) return { error: "连接不能指向同一个房间" };
  if (
    !asset ||
    !connectionKinds.includes(kind as (typeof connectionKinds)[number])
  )
    return { error: "请选择连接组件" };
  if (
    connections(project).some(
      (x) =>
        x.roomId === sourceId &&
        x.targetRoomId === targetId &&
        x.assetId === kind &&
        (kind !== "door" || (x.lockType === "数字密码") === password),
    )
  )
    return { error: "这两个房间之间已有同类连接" };
  const prop = makeProp(
    source.id,
    asset,
    source.width - asset.defaultBounds.width / 2,
    Math.min(source.depth / 2, source.depth - asset.defaultBounds.depth / 2),
  );
  if (password) {
    prop.name = "密码门";
    prop.lockType = "数字密码";
    prop.initialState = "锁定";
  }
  prop.targetRoomId = target.id;
  prop.exitPosition = { x: asset.defaultBounds.width / 2, z: target.depth / 2 };
  prop.hidden = ["secretDoor", "hiddenEntrance", "passage"].includes(kind);
  prop.collision = false;
  const error = placementError(
    source,
    prop,
    project.props.filter((x) => x.roomId === source.id),
  );
  return error ? { error } : { prop };
}
export function mapIssues(project: Project) {
  const issues: string[] = [];
  const rooms = project.rooms,
    links = connections(project);
  for (const room of rooms) {
    const overlap = overlapRoom(room, rooms);
    if (overlap) issues.push(`「${room.name}」与「${overlap}」在全局地图重叠`);
  }
  for (const link of links) {
    const source = rooms.find((x) => x.id === link.roomId),
      target = rooms.find((x) => x.id === link.targetRoomId);
    if (!source || !target) {
      issues.push(`「${link.name}」连接的房间不存在`);
      continue;
    }
    if (source.id === target.id) issues.push(`「${link.name}」不能连接自身`);
    if (
      link.transform.position.x < 0 ||
      link.transform.position.x > source.width ||
      link.transform.position.z < 0 ||
      link.transform.position.z > source.depth
    )
      issues.push(`「${link.name}」入口超出起始房间`);
    if (
      ![link.bounds.width, link.bounds.height, link.bounds.depth].every(
        (x) => Number.isFinite(x) && x > 0,
      )
    )
      issues.push(`「${link.name}」尺寸无效`);
    if (
      link.exitPosition &&
      (link.exitPosition.x < 0 ||
        link.exitPosition.x > target.width ||
        link.exitPosition.z < 0 ||
        link.exitPosition.z > target.depth)
    )
      issues.push(`「${link.name}」出口超出目标房间`);
  }
  for (const prop of project.props)
    if (
      connectionKinds.includes(
        prop.assetId as (typeof connectionKinds)[number],
      ) &&
      !prop.targetRoomId
    )
      issues.push(`「${prop.name}」尚未设置目标房间`);
  if (rooms.length && !project.entryRoomId) issues.push("请设置入口房间");
  if (project.entryRoomId) {
    const seen = new Set([project.entryRoomId]);
    let changed = true;
    while (changed) {
      changed = false;
      for (const link of links) {
        if (
          seen.has(link.roomId) &&
          link.targetRoomId &&
          !seen.has(link.targetRoomId)
        ) {
          seen.add(link.targetRoomId);
          changed = true;
        }
        if (
          link.bidirectional !== false &&
          link.targetRoomId &&
          seen.has(link.targetRoomId) &&
          !seen.has(link.roomId)
        ) {
          seen.add(link.roomId);
          changed = true;
        }
      }
    }
    for (const room of rooms)
      if (!seen.has(room.id)) issues.push(`「${room.name}」无法从入口房间到达`);
  }
  return [...new Set(issues)];
}
