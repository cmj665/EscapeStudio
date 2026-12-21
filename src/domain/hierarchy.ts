import type { Project, Prop, Vector3 } from "./types";
import { assets, makeProp } from "./scene";
import { placementError } from "./geometry";
import { uid } from "./projects";
import {puzzleReferences} from './logic';
export type NestMode = "inside" | "surface" | "behind";
export const childrenOf = (p: Project, id: string) =>
  p.props.filter((x) => x.parentId === id);
export function descendants(p: Project, id: string) {
  const result: Prop[] = [];
  const visit = (parent: string) => {
    for (const child of childrenOf(p, parent)) {
      if (result.some((x) => x.id === child.id)) continue;
      result.push(child);
      visit(child.id);
    }
  };
  visit(id);
  return result;
}
/** Returns room-local pose. Child transform is stored relative to its parent; no cached world copy. */
export function roomPose(
  p: Project,
  prop: Prop,
  seen = new Set<string>(),
): { position: Vector3; yaw: number } {
  if (!prop.parentId)
    return { position: prop.transform.position, yaw: prop.transform.yaw };
  const chain:Prop[]=[];let cursor:Prop|undefined=prop;
  while(cursor){
    if(seen.has(cursor.id))throw new Error('组件层级包含循环');
    seen.add(cursor.id);chain.push(cursor);
    cursor=cursor.parentId?p.props.find(x=>x.id===cursor?.parentId):undefined;
    if(chain.at(-1)?.parentId&&!cursor)throw new Error('父组件不存在');
  }
  const rad=Math.PI/180;
  const apply=(point:Vector3):Vector3=>{
    let v={...point};
    for(const node of chain){
      const t=node.transform,rz=(t.roll??0)*rad,rx=(t.pitch??0)*rad,ry=-t.yaw*rad;
      let x=v.x*t.scale.x,y=v.y*t.scale.y,z=v.z*t.scale.z;
      [x,y]=[x*Math.cos(rz)-y*Math.sin(rz),x*Math.sin(rz)+y*Math.cos(rz)];
      [y,z]=[y*Math.cos(rx)-z*Math.sin(rx),y*Math.sin(rx)+z*Math.cos(rx)];
      [x,z]=[x*Math.cos(ry)+z*Math.sin(ry),-x*Math.sin(ry)+z*Math.cos(ry)];
      v={x:x+t.position.x,y:y+t.position.y,z:z+t.position.z};
    }
    return v;
  };
  const position=apply({x:0,y:0,z:0}),forward=apply({x:0,y:0,z:1});
  return{position,yaw:Math.atan2(position.x-forward.x,forward.z-position.z)/rad};
}
export function moveExisting(
  p: Project,
  id: string,
  parentId?: string,
  mode: NestMode | "ground" = "ground",
  slotId?: string,
  ground?: Vector3,
): { project?: Project; error?: string } {
  const item = p.props.find((x) => x.id === id);
  if (!item) return { error: "实例不存在" };
  let next: Prop;
  const roomId = item.roomId;
  if (parentId) {
    const parent = p.props.find((x) => x.id === parentId);
    if (!parent) return { error: "目标组件不存在" };
    if (id === parentId || descendants(p, id).some((x) => x.id === parentId))
      return { error: "不能把组件放进自身或后代" };
    if (parent.roomId !== item.roomId)
      return { error: "请先将组件移到同一房间" };
    let depth = 1,
      cursor: Prop | undefined = parent;
    const seen = new Set<string>();
    while (cursor.parentId) {
      if (seen.has(cursor.id)) return { error: "组件层级包含循环" };
      seen.add(cursor.id);
      depth++;
      cursor = p.props.find((x) => x.id === cursor?.parentId);
      if (!cursor) return { error: "父组件不存在" };
    }
    let subtreeDepth = 0;
    const visit = (nodeId: string, level: number) => {
      subtreeDepth = Math.max(subtreeDepth, level);
      for (const child of childrenOf(p, nodeId)) visit(child.id, level + 1);
    };
    visit(id, 0);
    if (depth + subtreeDepth > 6) return { error: "容器嵌套最多 6 层" };
    const asset =
      p.assets.find((x) => x.id === parent.assetId) ??
      assets.find((x) => x.id === parent.assetId);
    if (mode === "inside" && !asset?.canContain && !parent.storageSlots?.length)
      return { error: `「${parent.name}」不支持内部存放` };
    if (mode === "surface" && !asset?.canSupport)
      return { error: `「${parent.name}」没有可放置表面` };
    if (mode === "behind" && !asset?.canCover)
      return { error: `「${parent.name}」不支持遮挡物品` };
    const slot = parent.storageSlots?.find((s) => s.id === slotId);
    if (mode === "inside" && !slot) return { error: "请选择有效的容器槽位" };
    if (slot) {
      const count = p.props.filter(
        (x) => x.parentId === parentId && x.slotId === slot.id && x.id !== id,
      ).length;
      if (count >= slot.capacity) return { error: `「${slot.name}」已满` };
      if (
        item.bounds.width > slot.bounds.width ||
        item.bounds.height > slot.bounds.height ||
        item.bounds.depth > slot.bounds.depth
      )
        return { error: "物品尺寸超过槽位容量" };
      if (item.storageSlots?.length && !slot.allowNested)
        return { error: "该槽位不允许嵌套容器" };
    }
    const pos =
      mode === "inside"
        ? { ...slot!.position }
        : mode === "surface"
          ? { x: 0, y: parent.bounds.height, z: 0 }
          : { x: 0, y: 0, z: parent.bounds.depth / 2 + 0.06 };
    next = {
      ...item,
      parentId,
      slotId: mode === "inside" ? slotId : undefined,
      supportPropId: undefined,
      containedInPropId: undefined,
      placementType: mode,
      transform: { ...item.transform, position: pos, yaw: 0 },
    };
  } else {
    const pose = ground
      ? { position: ground, yaw: roomPose(p, item).yaw }
      : roomPose(p, item);
    next = {
      ...item,
      parentId: undefined,
      slotId: undefined,
      supportPropId: undefined,
      containedInPropId: undefined,
      placementType: "floor",
      transform: {
        ...item.transform,
        position: { ...pose.position, y: 0 },
        yaw: pose.yaw,
      },
    };
    const room = p.rooms.find((x) => x.id === roomId);
    if (!room) return { error: "所属房间不存在" };
    const remaining = p.props.filter(
      (x) =>
        x.roomId === roomId &&
        x.id !== id &&
        x.id !== item.parentId &&
        !x.parentId,
    );
    const error = placementError(room, next, remaining);
    if (error) return { error };
  }
  return {
    project: { ...p, props: p.props.map((x) => (x.id === id ? next : x)) },
  };
}
export function addInstance(
  p: Project,
  roomId: string,
  assetId: string,
  x: number,
  z: number,
  parentId?: string,
  mode: NestMode = "inside",
  slotId?: string,
) {
  const asset =
      p.assets.find((a) => a.id === assetId) ??
      assets.find((a) => a.id === assetId),
    room = p.rooms.find((r) => r.id === roomId);
  if (!asset || !room) return { error: "素材或房间不存在" };
  const prop = makeProp(roomId, asset, x, z);
  if (!parentId) {
    const error = placementError(
      room,
      prop,
      p.props.filter((x) => x.roomId === roomId && !x.parentId),
    );
    return error
      ? { error }
      : { project: { ...p, props: [...p.props, prop] }, id: prop.id };
  }
  const initial = { ...p, props: [...p.props, prop] };
  const result = moveExisting(initial, prop.id, parentId, mode, slotId);
  return result.project
    ? { project: result.project, id: prop.id }
    : { error: result.error };
}
export function duplicateSubtree(p: Project, id: string) {
  const root = p.props.find((x) => x.id === id);
  if (!root) return { error: "实例不存在" };
  const group = [root, ...descendants(p, id)],
    ids = new Map(group.map((x) => [x.id, uid()]));
  const copies = group.map((x) => ({
    ...structuredClone(x),
    id: ids.get(x.id)!,
    name: x.id === id ? `${x.name} · 副本` : x.name,
    puzzleId: undefined,
    parentId: x.parentId ? (ids.get(x.parentId) ?? x.parentId) : undefined,
    supportPropId: x.supportPropId
      ? (ids.get(x.supportPropId) ?? x.supportPropId)
      : undefined,
    containedInPropId: x.containedInPropId
      ? (ids.get(x.containedInPropId) ?? x.containedInPropId)
      : undefined,
    coveredPropId: x.coveredPropId
      ? (ids.get(x.coveredPropId) ?? x.coveredPropId)
      : undefined,
    controlsPropId: x.controlsPropId
      ? (ids.get(x.controlsPropId) ?? x.controlsPropId)
      : undefined,
    unlocksPropId: x.unlocksPropId
      ? (ids.get(x.unlocksPropId) ?? x.unlocksPropId)
      : undefined,
  }));
  if (!root.parentId) {
    const room = p.rooms.find((r) => r.id === root.roomId)!;
    const originals = p.props.filter(
      (x) => x.roomId === room.id && !x.parentId,
    );
    let placed = false;
    for (let z = 0.25; z < room.depth && !placed; z += 0.25)
      for (let x = 0.25; x < room.width && !placed; x += 0.25) {
        const candidate = {
          ...copies[0],
          transform: {
            ...copies[0].transform,
            position: { ...copies[0].transform.position, x, z },
          },
        };
        if (!placementError(room, candidate, originals)) {
          copies[0] = candidate;
          placed = true;
        }
      }
    if (!placed) return { error: "房间没有足够空间放置副本" };
  } else if (root.placementType === "inside") {
    const parent = p.props.find((x) => x.id === root.parentId)!;
    const slot = parent.storageSlots?.find((x) => x.id === root.slotId);
    if (!slot) return { error: "原容器槽位不存在" };
    const used = childrenOf(p, parent.id).filter(
      (x) => x.slotId === slot.id,
    ).length;
    if (used >= slot.capacity)
      return { error: `「${slot.name}」已满，无法复制` };
  }
  return {
    project: { ...p, props: [...p.props, ...copies] },
    id: copies[0].id,
  };
}
export function removeInstance(
  p: Project,
  id: string,
  policy: "eject" | "cascade",
): { project?: Project; error?: string; affected?: number } {
  const root = p.props.find((x) => x.id === id);
  if (!root) return { error: "实例不存在" };
  const descendantsAll = descendants(p, id),
    removed = new Set(
      policy === "cascade" ? [id, ...descendantsAll.map((x) => x.id)] : [id],
    );
  for (const x of p.props.filter(
    (x) => !removed.has(x.id) && !(policy === "eject" && x.parentId === id),
  ))
    if (
      [
        x.coveredPropId,
        x.reveal?.coverId,
        ...(x.reset?.effects??[]).flatMap(e=>'targetId'in e?[e.targetId]:[]),
        x.controlsPropId,
        x.unlocksPropId,
        x.supportPropId,
        x.containedInPropId,
      ].some((ref) => ref && removed.has(ref))
    )
      return { error: `「${x.name}」仍引用该组件，请先解除关联` };
  if (
    p.chapters.some((x) => x.propId && removed.has(x.propId)) ||
    p.puzzles.some((x) => [...removed].some(id=>puzzleReferences(x,id))) ||
    p.nodes.some((x) => x.entityId && removed.has(x.entityId))
  )
    return { error: "剧情、谜题或流程仍引用该组件" };
  let props = p.props.filter((x) => !removed.has(x.id));
  if (policy === "eject") {
    const direct = childrenOf(p, id);
    const room = p.rooms.find((r) => r.id === root.roomId)!;
    for (const child of direct) {
      const pose = roomPose(p, child);
      let moved: Prop = {
        ...child,
        parentId: undefined,
        slotId: undefined,
        supportPropId: undefined,
        containedInPropId: undefined,
        placementType: "floor",
        transform: {
          ...child.transform,
          position: { ...pose.position, y: 0 },
          yaw: pose.yaw,
        },
      };
      let error = placementError(
        room,
        moved,
        props.filter(
          (x) => x.id !== child.id && x.roomId === room.id && !x.parentId,
        ),
      );
      if (error) {
        let found = false;
        for (let z = 0.25; z < room.depth && !found; z += 0.25)
          for (let x = 0.25; x < room.width && !found; x += 0.25) {
            const candidate = {
              ...moved,
              transform: { ...moved.transform, position: { x, y: 0, z } },
            };
            if (
              !placementError(
                room,
                candidate,
                props.filter(
                  (q) =>
                    q.id !== child.id && q.roomId === room.id && !q.parentId,
                ),
              )
            ) {
              moved = candidate;
              found = true;
            }
          }
        if (!found) return { error: `无法移出「${child.name}」：${error}` };
      }
      props = props.map((x) => (x.id === child.id ? moved : x));
    }
  }
  return { project: { ...p, props }, affected: descendantsAll.length };
}
