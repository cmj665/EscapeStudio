import { describe, expect, it } from "vitest";
import { createProject } from "../domain/projects";
import { createHiddenDoorExample } from "../domain/hiddenDoorExample";
import { assets, makeProp, makeRoom } from "../domain/scene";
import { evaluateLesson } from "../domain/tutorial";

describe("交互式教学的真实数据判定", () => {
  it("跳过任务、其他房间或仅放置钥匙不会冒充完成", () => {
    const p = createProject();
    p.name = "练习";
    const room = makeRoom(p.id, 0),
      other = makeRoom(p.id, 1);
    room.name = "侦探书房";
    p.rooms = [room, other];
    const make = (id: string, roomId = room.id) =>
      makeProp(
        roomId,
        assets.find((a) => a.id === id)!,
        1,
        1,
      );
    p.props = [make("shelf", other.id), make("key"), make("diary")];
    expect(evaluateLesson(p, { skipped: [2, 3, 4, 5] })).toEqual([
      true,
      true,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
      false,
    ]);
    const drawer = make("drawerDesk");
    p.props.push(drawer, make("shelf"));
    p.props[1].parentId = drawer.id;
    p.props[1].slotId = drawer.storageSlots![0].id;
    p.props[2].clueText = "密码是 1234";
    expect(evaluateLesson(p, { skipped: [] })).toEqual([
      true,
      true,
      true,
      true,
      true,
      true,
      false,
      false,
      false,
      false,
    ]);
    p.props[1].slotId = "不存在的槽";
    expect(evaluateLesson(p, { skipped: [] })[4]).toBe(false);
  });
  it("真实密码、暗门、检查版本与试玩证据共同完成任务", () => {
    const p = createHiddenDoorExample();
    p.rooms[0].name = "侦探书房";
    const make = (id: string) =>
      makeProp(
        p.rooms[0].id,
        assets.find((a) => a.id === id)!,
        1,
        1,
      );
    const drawer = make("drawerDesk"),
      key = make("key"),
      diary = make("diary"),
      safe = make("safe");
    key.parentId = drawer.id;
    key.slotId = drawer.storageSlots![0].id;
    diary.clueText = "1234";
    p.props.push(drawer, key, diary, safe);
    p.puzzles.push({
      ...p.puzzles[0],
      id: "practice-code",
      propId: safe.id,
      answerConfig: { type: "number", answer: "1234", length: 4 },
    });
    expect(
      evaluateLesson(p, { skipped: [], checked: p.updatedAt, played: true }),
    ).toEqual(Array(10).fill(true));
    const door = p.props.find((x) => x.reveal)!;
    door.reveal!.coverId = "missing";
    p.updatedAt = "new";
    const result = evaluateLesson(p, {
      skipped: [],
      checked: "old",
      played: true,
    });
    expect(result[7]).toBe(false);
    expect(result[8]).toBe(false);
  });
});
