import { expect, it } from "vitest";
import { createProject } from "../domain/projects";
import { initialRun, step } from "../domain/puzzleEngine";
import { corridorLight, feedbackForResult, roomAmbience } from "../domain/playFeedback";

it("房间灯光会随解谜和暗门打开而增强，通道打开后更亮", () => {
  const project = createProject(true);
  const room = project.rooms[0];
  const start = initialRun(project);
  const before = roomAmbience(project, start, room);
  const safe = project.puzzles.find((puzzle) => puzzle.answerConfig.type === "number")!;
  const unlocked = step(project, start, { type: "SubmitAnswer", puzzleId: safe.id, answer: "0716" });
  expect(unlocked.ok).toBe(true);
  expect(roomAmbience(project, unlocked.state, room)).toBeGreaterThan(before);
  const door = project.props.find((prop) => prop.name === "隐藏暗门")!;
  const opened = { ...unlocked.state, openedIds: [...unlocked.state.openedIds, door.id] };
  expect(roomAmbience(project, opened, room)).toBeGreaterThan(roomAmbience(project, unlocked.state, room));
  expect(corridorLight(true)).toBeGreaterThan(corridorLight(false));
});

it("失败操作给出失败反馈，开锁和开门给出对应环境反馈", () => {
  const project = createProject(true);
  const start = initialRun(project);
  const safe = project.puzzles.find((puzzle) => puzzle.answerConfig.type === "number")!;
  const wrong = step(project, start, { type: "SubmitAnswer", puzzleId: safe.id, answer: "0000" });
  expect(feedbackForResult({ type: "SubmitAnswer", puzzleId: safe.id, answer: "0000" }, wrong, start)).toBe("fail");
  const right = step(project, start, { type: "SubmitAnswer", puzzleId: safe.id, answer: "0716" });
  expect(feedbackForResult({ type: "SubmitAnswer", puzzleId: safe.id, answer: "0716" }, right, start)).toBe("unlock");
  expect(feedbackForResult({ type: "OpenContainer", targetId: safe.propId! }, { ...right, ok: true }, right.state)).toBe("open");
});
