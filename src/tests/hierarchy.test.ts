import { expect, it } from "vitest";
import { createProject, duplicateProject } from "../domain/projects";
import { assets, makeRoom, makeProp, normalizeProject } from "../domain/scene";
import {
  addInstance,
  childrenOf,
  duplicateSubtree,
  moveExisting,
  removeInstance,
  roomPose,
} from "../domain/hierarchy";
import { roomProblems } from "../domain/geometry";

const setup = () => {
  const p = createProject();
  const room = makeRoom(p.id);
  p.rooms = [room];
  return { p, room };
};

it("相同素材可创建多个独立实例，跨容器移动保留同一 ID 和数量", () => {
  let { p, room } = setup();
  for (const [assetId, x, z] of [
    ["safe", 2, 2],
    ["safe", 4, 2],
    ["key", 3, 4],
  ] as const) {
    const result = addInstance(p, room.id, assetId, x, z);
    expect(result.error).toBeUndefined();
    p = result.project!;
  }
  const [first, second, key] = p.props;
  expect(first.assetId).toBe(second.assetId);
  expect(first.id).not.toBe(second.id);
  const count = p.props.length;
  p = moveExisting(p, key.id, first.id, "inside", "main").project!;
  expect(p.props).toHaveLength(count);
  expect(p.props.find((x) => x.id === key.id)?.parentId).toBe(first.id);
  p = moveExisting(p, key.id, second.id, "inside", "main").project!;
  expect(p.props).toHaveLength(count);
  expect(childrenOf(p, first.id)).toHaveLength(0);
  expect(childrenOf(p, second.id)[0].id).toBe(key.id);
  p = moveExisting(p, key.id, undefined, "ground", undefined, {
    x: 3,
    y: 0,
    z: 4,
  }).project!;
  expect(p.props).toHaveLength(count);
  expect(p.props.find((x) => x.id === key.id)?.parentId).toBeUndefined();
  const copy = duplicateSubtree(p, key.id);
  expect(copy.project?.props).toHaveLength(count + 1);
  expect(copy.id).not.toBe(key.id);
});

it("子实例使用父级局部坐标，父组件移动旋转后从同一数据派生房间位置", () => {
  let { p, room } = setup();
  const desk = makeProp(
      room.id,
      assets.find((x) => x.id === "desk")!,
      2,
      2,
    ),
    letter = makeProp(
      room.id,
      assets.find((x) => x.id === "letter")!,
      3,
      3,
    );
  p.props = [desk, letter];
  p = moveExisting(p, letter.id, desk.id, "surface").project!;
  const local = p.props.find((x) => x.id === letter.id)!.transform.position;
  expect(local.y).toBe(desk.bounds.height);
  p.props[0] = {
    ...p.props[0],
    transform: {
      ...p.props[0].transform,
      position: { x: 4, y: 0, z: 3 },
      yaw: 90,
    },
  };
  const pose = roomPose(p, p.props[1]);
  expect(pose.position).toEqual({ x: 4, y: desk.bounds.height, z: 3 });
  expect(pose.yaw).toBe(90);
  expect(roomProblems(room, p.props)).toEqual([]);
});

it("槽位容量、尺寸、循环及外部引用有明确错误；复制项目重映射层级", () => {
  let { p, room } = setup();
  const safe = makeProp(
      room.id,
      assets.find((x) => x.id === "safe")!,
      2,
      2,
    ),
    key = makeProp(
      room.id,
      assets.find((x) => x.id === "key")!,
      3,
      3,
    ),
    letter = makeProp(
      room.id,
      assets.find((x) => x.id === "letter")!,
      4,
      4,
    );
  safe.storageSlots![0].capacity = 1;
  p.props = [safe, key, letter];
  p = moveExisting(p, key.id, safe.id, "inside", "main").project!;
  expect(moveExisting(p, letter.id, safe.id, "inside", "main").error).toContain(
    "已满",
  );
  expect(moveExisting(p, safe.id, key.id, "inside", "main").error).toContain(
    "自身或后代",
  );
  const copy = duplicateProject(p);
  expect(copy.props.find((x) => x.assetId === "key")?.parentId).toBe(
    copy.props.find((x) => x.assetId === "safe")?.id,
  );
  const removed = removeInstance(p, safe.id, "eject");
  expect(removed.project?.props).toHaveLength(2);
  expect(
    removed.project?.props.find((x) => x.id === key.id)?.parentId,
  ).toBeUndefined();
});

it("旧版支撑关系迁移为局部变换，已有容器补齐槽位且重复读取稳定", () => {
  const { p, room } = setup();
  const desk = makeProp(
      room.id,
      assets.find((x) => x.id === "desk")!,
      2,
      2,
    ),
    letter = makeProp(
      room.id,
      assets.find((x) => x.id === "letter")!,
      2,
      2,
    );
  letter.supportPropId = desk.id;
  letter.placementType = "surface";
  letter.transform.position.y = desk.bounds.height;
  const safe = makeProp(
    room.id,
    assets.find((x) => x.id === "safe")!,
    4,
    4,
  );
  safe.storageSlots = undefined;
  p.props = [desk, letter, safe];
  const result = normalizeProject(p);
  expect(result.props[1].parentId).toBe(desk.id);
  expect(result.props[1].transform.position.y).toBe(desk.bounds.height);
  expect(result.props[2].storageSlots?.[0].id).toBe("main");
  expect(normalizeProject(result).props[1].transform).toEqual(
    result.props[1].transform,
  );
});

it("示例项目包含三间房和真实嵌套关系，根组件布局合法", () => {
  const p = createProject(true);
  expect(p.rooms).toHaveLength(3);
  expect(
    p.props.some(
      (x) =>
        x.assetId === "photo" && x.placementType === "behind" && !!x.parentId,
    ),
  ).toBe(true);
  expect(
    p.props.some(
      (x) =>
        x.assetId === "fileBox" && x.placementType === "inside" && !!x.parentId,
    ),
  ).toBe(true);
  expect(p.props.filter((x) => x.assetId === "diary").length).toBeGreaterThan(
    1,
  );
  for (const room of p.rooms) expect(roomProblems(room, p.props)).toEqual([]);
});
it('父级缩放只在空间投影应用一次，表面物品保留父级局部高度',()=>{
  let {p,room}=setup();const desk=makeProp(room.id,assets.find(x=>x.id==='desk')!,2,2),key=makeProp(room.id,assets.find(x=>x.id==='key')!,4,4);desk.transform.scale={x:2,y:1.5,z:1};desk.transform.yaw=90;p.props=[desk,key];
  p=moveExisting(p,key.id,desk.id,'surface').project!;
  const child=p.props.find(x=>x.id===key.id)!;expect(child.transform.position.y).toBe(desk.bounds.height);
  child.transform.position.x=.2;const pose=roomPose(p,child);expect(pose.position.y).toBeCloseTo(1.125);expect(pose.position.z).toBeCloseTo(2.4);
});

it("复制嵌套容器只在复制时生成新 ID，并重映射整棵子树；级联删除保护外部引用", () => {
  let { p, room } = setup();
  const safe = makeProp(
      room.id,
      assets.find((x) => x.id === "safe")!,
      2,
      2,
    ),
    box = makeProp(
      room.id,
      assets.find((x) => x.id === "box")!,
      3,
      3,
    ),
    key = makeProp(
      room.id,
      assets.find((x) => x.id === "key")!,
      4,
      4,
    );
  p.props = [safe, box, key];
  p = moveExisting(p, box.id, safe.id, "inside", "main").project!;
  p = moveExisting(p, key.id, box.id, "inside", "main").project!;
  const result = duplicateSubtree(p, safe.id);
  expect(result.project?.props).toHaveLength(6);
  const copied = result.project!;
  expect(new Set(copied.props.map((x) => x.id)).size).toBe(6);
  const newSafe = copied.props.find((x) => x.id === result.id)!;
  const newBox = childrenOf(copied, newSafe.id)[0];
  const newKey = childrenOf(copied, newBox.id)[0];
  expect(newKey.id).not.toBe(key.id);
  expect(newKey.parentId).toBe(newBox.id);
  const external = makeProp(
    room.id,
    assets.find((x) => x.id === "button")!,
    5,
    5,
  );
  external.controlsPropId = safe.id;
  copied.props.push(external);
  expect(removeInstance(copied, safe.id, "cascade").error).toContain("仍引用");
  external.controlsPropId = undefined;
  const removed = removeInstance(copied, safe.id, "cascade");
  expect(removed.project?.props.some((x) => x.id === result.id)).toBe(true);
  expect(removed.project?.props.some((x) => x.id === safe.id)).toBe(false);
});
