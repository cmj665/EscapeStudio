import type { Prop, Room } from "./types";
export const snap = (v: number, step = 0.25) => Math.round(v / step) * step;
export const worldToScreen = (x: number, z: number, scale: number) => ({
  x: x * scale,
  y: z * scale,
});
export const screenToWorld = (x: number, y: number, scale: number) => ({
  x: x / scale,
  z: y / scale,
});
export function footprint(p: Prop) {
  const w = p.bounds.width * p.transform.scale.x,
    d = p.bounds.depth * p.transform.scale.z;
  const a = (p.transform.yaw * Math.PI) / 180;
  return {
    width: Math.abs(Math.cos(a)) * w + Math.abs(Math.sin(a)) * d,
    depth: Math.abs(Math.sin(a)) * w + Math.abs(Math.cos(a)) * d,
  };
}
export function placementError(room: Room, prop: Prop, others: Prop[], boundaryMargin=0) {
  const { x, z } = prop.transform.position,
    { width, depth } = footprint(prop);
  if (
    x - width / 2 < -boundaryMargin ||
    x + width / 2 > room.width+boundaryMargin ||
    z - depth / 2 < -boundaryMargin ||
    z + depth / 2 > room.depth+boundaryMargin
  )
    return `道具超出「${room.name}」边界，请调整坐标或房间尺寸`;
  if (
    ![
      x,
      z,
      prop.transform.position.y,
      width,
      depth,
      prop.bounds.height,
      prop.transform.scale.y,
    ].every(Number.isFinite) ||
    width <= 0 ||
    depth <= 0 ||
    prop.bounds.height <= 0 ||
    prop.transform.scale.y <= 0 ||
    prop.transform.position.y < 0 ||
    prop.transform.position.y + prop.bounds.height * prop.transform.scale.y >
      room.height
  )
    return "尺寸或高度无效，或道具超出房间高度";
  if (prop.placementType !== "floor" || !prop.collision) return "";
  for (const other of others) {
    if (
      other.id === prop.id ||
      other.placementType !== "floor" ||
      !other.collision
    )
      continue;
    const size = footprint(other);
    const pos = other.transform.position;
    if (
      Math.abs(x - pos.x) < (width + size.width) / 2 - 0.03 &&
      Math.abs(z - pos.z) < (depth + size.depth) / 2 - 0.03
    )
      return `与「${other.name}」重叠，请选择其他位置`;
  }
  return "";
}
export function roomProblems(room: Room, props: Prop[]) {
  return props
    .filter((p) => p.roomId === room.id && !p.parentId)
    .map((p) => ({
      id: p.id,
      error: placementError(
        room,
        p,
        props.filter((q) => q.roomId === room.id && !q.parentId),
      ),
    }))
    .filter((x) => x.error);
}
