import { expect, it } from "vitest";
import { createProject, duplicateProject } from "../domain/projects";
import { assets, makeRoom, makeProp, normalizeProject } from "../domain/scene";
import {
  createConnection,
  mapIssues,
  origin,
  overlapRoom,
} from "../domain/map";
import { relationError, setRelation } from "../domain/relations";
it("全局地图的房间位置、重叠与可达性", () => {
  const p = createProject();
  const a = makeRoom(p.id),
    b = { ...makeRoom(p.id), origin: { x: 9, z: 0 } };
  p.rooms = [a, b];
  p.entryRoomId = a.id;
  expect(overlapRoom(b, p.rooms)).toBeUndefined();
  expect(mapIssues(p).join("")).toContain("无法从入口房间到达");
  const created = createConnection(p, a.id, b.id, "passage");
  expect(created.error).toBeUndefined();
  p.props.push(created.prop!);
  expect(mapIssues(p)).toEqual([]);
  expect(createConnection(p, a.id, b.id, "passage").error).toContain("已有");
  expect(createConnection(p, a.id, a.id, "door").error).toContain("同一个");
  expect(
    origin(
      normalizeProject({ ...p, rooms: p.rooms.map(({ origin, ...r }) => r) })
        .rooms[1],
    ).x,
  ).toBe(12);
});
it("组件关系保留三维高度、阻止循环与悬空引用", () => {
  const p = createProject();
  const r = makeRoom(p.id);
  p.rooms = [r];
  const desk = makeProp(
      r.id,
      assets.find((a) => a.id === "desk")!,
      2,
      2,
    ),
    letter = makeProp(
      r.id,
      assets.find((a) => a.id === "letter")!,
      3,
      3,
    );
  p.props = [desk, letter];
  const result = setRelation(p, letter, "supportPropId", desk.id);
  expect(result.error).toBeUndefined();
  expect(result.prop?.transform.position.y).toBe(desk.bounds.height);
  expect(result.prop?.placementType).toBe("surface");
  p.props[1] = result.prop!;
  expect(relationError(p, desk, "supportPropId", letter.id)).toContain("循环");
  expect(relationError(p, desk, "controlsPropId", "missing")).toContain(
    "不存在",
  );
  const copy = duplicateProject(p);
  expect(copy.props[1].supportPropId).toBe(copy.props[0].id);
});
it("单向连接只允许从起点到终点到达", () => {
  const p = createProject(),
    a = makeRoom(p.id),
    b = { ...makeRoom(p.id), origin: { x: 9, z: 0 } };
  p.rooms = [a, b];
  p.entryRoomId = b.id;
  const link = createConnection(p, a.id, b.id, "passage").prop!;
  link.bidirectional = false;
  p.props = [link];
  expect(mapIssues(p).join("")).toContain("无法从入口房间到达");
  link.bidirectional = true;
  expect(mapIssues(p)).toEqual([]);
});
