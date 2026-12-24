import { expect, it } from "vitest";
import { createProject } from "../domain/projects";
import { initialRun, step, advanceActions } from "../domain/puzzleEngine";
import { designReport, designVersion } from "../domain/designReport";
import { TestRecorder, observations } from "../domain/testReport";
const opts = { webgl: true, debug: false, fullStart: true };
it("counts actual instances once, tracks project revisions without modifying source", () => {
  const p = createProject(true),
    before = structuredClone(p),
    report = designReport(p);
  expect(report.stats["房间"]).toBe(p.rooms.length);
  expect(report.stats["对象实例"]).toBe(p.props.length);
  expect(report.stats["谜题"]).toBe(p.puzzles.length);
  expect(new Set(report.objects.map((o) => o.id)).size).toBe(p.props.length);
  expect(p).toEqual(before);
  p.name = "改名";
  expect(designVersion(p)).not.toBe(report.version);
});
it("records repeated room visits and separate time buckets, isolates historical version and session", () => {
  const p = createProject(true),
    s = initialRun(p),
    r = new TestRecorder(p, s, "tab", opts, 1000),
    target = p.rooms[1].id;
  r.setMode("explore", 2000);
  const next = { ...s, currentRoomId: target };
  r.transition(s, next, false, 4000);
  r.setMode("interaction", 5000);
  r.setMode("pause", 7000);
  r.transition(next, s, false, 8000);
  r.finish("ended", 9000);
  expect(r.record.time).toEqual({
    pause: 3000,
    explore: 3000,
    interaction: 2000,
  });
  expect(r.record.roomStats[s.currentRoomId]).toEqual({ visits: 2, ms: 4000 });
  expect(r.record.roomStats[target]).toEqual({ visits: 1, ms: 4000 });
  expect(r.record.events.filter((e) => e.type === "room-enter")).toHaveLength(
    3,
  );
  expect(r.record.events.filter((e) => e.type === "room-leave")).toHaveLength(
    3,
  );
  const version = r.record.version;
  p.name = "新设计";
  expect(r.record.version).toBe(version);
  expect(new TestRecorder(p, initialRun(p), "tab", opts).record.id).not.toBe(
    r.record.id,
  );
});
it("records real answer attempts without plaintext answers; unique completion; observation evidence", () => {
  const p = createProject(true);
  let s = initialRun(p);
  const r = new TestRecorder(p, s, "tab", opts, 1000),
    q = p.puzzles.find((q) => q.answerConfig.type === "number")!;
  r.puzzleStart(q.id, 1100);
  for (const answer of ["private-wrong", "private-wrong", "0716"]) {
    const event = { type: "SubmitAnswer" as const, puzzleId: q.id, answer },
      result = step(p, s, event);
    r.operation(event, result, s, 1200);
    s = result.state;
  }
  let next = advanceActions(p, s, 5000, undefined, (a) => r.receipt(a, 2000));
  r.transition(s, next, true, 2000);
  r.transition(s, next, true, 2100);
  expect(r.record.counts["answer-failure"]).toBe(2);
  expect(r.record.solvedIds).toContain(q.id);
  expect(r.record.counts["puzzle-complete"]).toBe(1);
  expect(JSON.stringify(r.snapshot())).not.toContain("private-wrong");
  expect(observations(r.record).some((x) => x.puzzleId === q.id)).toBe(true);
});
it("records actual action receipts and de-duplicates continuous reset obstruction", () => {
  const p = createProject(true),
    s = initialRun(p),
    r = new TestRecorder(p, s, "tab", opts);
  const id = p.props[0].id;
  const action = {
    id: "a",
    batch: "b",
    at: 0,
    effect: {
      type: "MoveObject" as const,
      targetId: id,
      position: { x: 0, y: 0, z: 0 },
    },
    startedAt: 10,
  };
  r.receipt({ action, status: "COMPLETED", clock: 110 });
  r.receipt({
    action: { ...action, id: "b" },
    status: "FAILED",
    clock: 120,
    reason: "受阻",
  });
  expect(r.record.counts["action-complete"]).toBe(1);
  expect(r.record.counts["action-failure"]).toBe(1);
  const m = {
    sessionId: s.sessionId,
    propId: id,
    puzzleId: "p",
    runId: "r",
    direction: "reset" as const,
    status: "BLOCKED" as const,
    snapshot: {},
    resetPlan: [],
    rewardKeys: [],
    reason: "玩家阻挡",
  };
  const blocked = { ...s, mechanisms: { p: m } };
  r.transition(s, blocked, true);
  r.transition(blocked, blocked, true);
  expect(r.record.counts["reset-blocked"]).toBe(1);
  expect(r.record.counts["auto-reset"]).toBe(1);
  r.finish("restarted");
  r.finish("success");
  expect(r.record.result).toBe("restarted");
});
it("engine emits exactly one receipt per terminal action and none while running", () => {
  const p = createProject(true),
    s = initialRun(p),
    door = p.props.find((x) => x.assetId === "secretDoor")!;
  s.unlockedIds.push(door.id);
  s.hiddenOverrides[door.id] = false;
  s.openedIds = [];
  s.doorProgress = { [door.id]: 0 };
  s.pendingActions = [
    {
      id: "open",
      batch: "one",
      at: 0,
      status: "PENDING",
      effect: {
        type: "OpenObject",
        targetId: door.id,
        timing: { mode: "after", delayMs: 0, durationMs: 1000 },
      },
    },
    {
      id: "bad",
      batch: "two",
      at: 0,
      status: "PENDING",
      effect: { type: "OpenObject", targetId: "missing" },
    },
  ];
  const r = new TestRecorder(p, s, "tab", opts);
  const observe = (a: Parameters<TestRecorder["receipt"]>[0]) => r.receipt(a);
  let next = advanceActions(p, s, 50, undefined, observe);
  expect(r.record.counts["action-failure"]).toBe(1);
  expect(r.record.counts["action-complete"]).toBeUndefined();
  next = advanceActions(p, next, 500, undefined, observe);
  expect(r.record.counts["action-complete"]).toBeUndefined();
  next = advanceActions(p, next, 500, undefined, observe);
  advanceActions(p, next, 5000, undefined, observe);
  expect(r.record.counts["action-complete"]).toBe(1);
  expect(r.record.counts["container-open"]).toBe(1);
  expect(r.record.events.find((e) => e.actionId === "open")?.durationMs).toBe(
    1000,
  );
});
it("design report distinguishes optional alternative goals from model necessary puzzles", () => {
  const p = createProject(true),
    goal = p.puzzles.find((q) =>
      q.effects?.some((e) => e.type === "CompleteGame"),
    )!;
  const copy = structuredClone(goal);
  copy.id = "alternative";
  p.puzzles.push(copy);
  const report = designReport(p);
  expect(report.goalPuzzles.map((q) => q.id)).toContain(copy.id);
  expect(report.necessaryPuzzles).not.toContain(goal.id);
});
