import type { Project } from "./types";
import type {
  PlayEvent,
  RunState,
  StepResult,
  RuntimeAction,
} from "./puzzleEngine";
import { designVersion, entityName, designReport } from "./designReport";

export type TestResult =
  "running" | "success" | "ended" | "restarted" | "interrupted";
export type TimeMode = "explore" | "interaction" | "pause";
export type EventCategory =
  "session" | "room" | "item" | "puzzle" | "mechanism";
export interface TestEvent {
  id: string;
  sessionId: string;
  type: string;
  category: EventCategory;
  at: number;
  roomId: string;
  objectId?: string;
  puzzleId?: string;
  name?: string;
  ok?: boolean;
  reason?: string;
  itemIds?: string[];
  actionId?: string;
  actionType?: string;
  durationMs?: number;
}
export interface TestRecord {
  id: string;
  projectId: string;
  projectName: string;
  version: string;
  owner: string;
  startedAt: number;
  endedAt?: number;
  updatedAt: number;
  result: TestResult;
  mode: "webgl" | "list";
  debug: boolean;
  fullStart: boolean;
  rooms: { id: string; name: string }[];
  puzzles: {
    id: string;
    name: string;
    roomId: string;
    goal: boolean;
    necessary?: boolean;
  }[];
  objects: { id: string; name: string; roomId: string }[];
  events: TestEvent[];
  droppedEvents: number;
  time: Record<TimeMode, number>;
  roomStats: Record<string, { visits: number; ms: number }>;
  roomOrder: string[];
  solvedIds: string[];
  counts: Record<string, number>;
  puzzleStats: Record<
    string,
    { first?: number; completed?: number; errors: number; hints?: number; itemIds: string[] }
  >;
}
export type ActionReceipt = {
  action: RuntimeAction;
  status: "COMPLETED" | "FAILED";
  clock: number;
  reason?: string;
};
const maxEvents = 10000;
export class TestRecorder {
  readonly record: TestRecord;
  private last: number;
  private timeMode: TimeMode = "pause";
  private roomId: string;
  constructor(
    private project: Project,
    run: RunState,
    owner: string,
    options: { webgl: boolean; debug: boolean; fullStart: boolean },
    now = Date.now(),
  ) {
    const summary = designReport(project);
    this.record = {
      id: run.sessionId ?? crypto.randomUUID(),
      projectId: project.id,
      projectName: project.name,
      version: designVersion(project),
      owner,
      startedAt: now,
      updatedAt: now,
      result: "running",
      mode: options.webgl ? "webgl" : "list",
      debug: options.debug,
      fullStart: options.fullStart,
      rooms: project.rooms.map(({ id, name }) => ({ id, name })),
      puzzles: project.puzzles.map(({ id, name, roomId }) => ({
        id,
        name,
        roomId,
        goal: summary.goalPuzzles.some((p) => p.id === id),
        necessary: summary.necessaryPuzzles.includes(id),
      })),
      objects: project.props.map(({ id, name, roomId }) => ({
        id,
        name,
        roomId,
      })),
      events: [],
      droppedEvents: 0,
      time: { explore: 0, interaction: 0, pause: 0 },
      roomStats: {},
      roomOrder: [],
      solvedIds: [],
      counts: {},
      puzzleStats: {},
    };
    this.last = now;
    this.roomId = run.currentRoomId;
    this.emit("start", "session", {}, now);
    this.enter(run.currentRoomId, now);
  }
  checkpoint(now = Date.now()) {
    if (this.record.result !== "running") return;
    const delta = Math.max(0, now - this.last);
    this.last = Math.max(now, this.last);
    this.record.time[this.timeMode] += delta;
    if (this.roomId && this.record.roomStats[this.roomId])
      this.record.roomStats[this.roomId].ms += delta;
    this.record.updatedAt = this.last;
  }
  setMode(mode: TimeMode, now = Date.now()) {
    if (this.record.result !== "running" || mode === this.timeMode) return;
    this.checkpoint(now);
    const previous = this.timeMode;
    this.timeMode = mode;
    if (mode === "pause" || previous === "pause")
      this.emit(mode === "pause" ? "pause" : "resume", "session", {}, now);
    if (mode === "interaction" || previous === "interaction")
      this.emit(
        mode === "interaction" ? "dialog-open" : "dialog-close",
        "session",
        {},
        now,
      );
  }
  private emit(
    type: string,
    category: EventCategory,
    fields: Partial<TestEvent> = {},
    now = Date.now(),
  ) {
    if (this.record.result !== "running") return;
    const event: TestEvent = {
      id: crypto.randomUUID(),
      sessionId: this.record.id,
      type,
      category,
      at: now,
      roomId: this.roomId,
      ...fields,
    };
    if (this.record.events.length < maxEvents) this.record.events.push(event);
    else this.record.droppedEvents++;
    this.record.counts[type] = (this.record.counts[type] ?? 0) + 1;
  }
  private enter(id: string, now: number) {
    if (!id) return;
    const first = !this.record.roomStats[id];
    const stats = (this.record.roomStats[id] ??= { visits: 0, ms: 0 });
    stats.visits++;
    this.roomId = id;
    this.record.roomOrder.push(id);
    this.emit(
      "room-enter",
      "room",
      { name: entityName(this.project, id) },
      now,
    );
    if (first)
      this.emit(
        "room-discovered",
        "room",
        { name: entityName(this.project, id) },
        now,
      );
  }
  private puzzle(id: string) {
    return (this.record.puzzleStats[id] ??= { errors: 0, itemIds: [] });
  }
  puzzleStart(id: string, now = Date.now()) {
    if (this.record.result !== "running") return;
    const stats = this.puzzle(id);
    stats.first ??= now;
    this.emit(
      "puzzle-start",
      "puzzle",
      { puzzleId: id, name: entityName(this.project, id) },
      now,
    );
  }
  hint(puzzleId: string, level: number, now = Date.now()) {
    if (this.record.result !== "running") return;
    const stats = this.puzzle(puzzleId);
    stats.first ??= now;
    stats.hints = (stats.hints ?? 0) + 1;
    this.emit(
      "hint-used",
      "puzzle",
      { puzzleId, name: entityName(this.project, puzzleId), reason: `第${level}级提示` },
      now,
    );
  }
  readInventory(objectId: string, now = Date.now()) {
    this.emit(
      "clue-read",
      "item",
      { objectId, name: entityName(this.project, objectId), ok: true },
      now,
    );
  }
  operation(
    event: PlayEvent,
    result: StepResult,
    before: RunState,
    now = Date.now(),
  ) {
    if (this.record.result !== "running") return;
    const objectId = "targetId" in event ? event.targetId : undefined;
    const puzzleId =
      "puzzleId" in event
        ? event.puzzleId
        : this.project.puzzles.find(
            (q) => q.propId === objectId && event.type === "UseItem",
          )?.id;
    const id = puzzleId ?? objectId;
    const fields = {
      objectId,
      puzzleId,
      name: id ? entityName(this.project, id) : undefined,
      ok: result.ok,
      reason: result.ok
        ? undefined
        : event.type === "SubmitAnswer"
          ? "答案未通过验证"
          : result.reason,
      itemIds:
        event.type === "UseItem"
          ? [event.itemId]
          : event.type === "CombineItems"
            ? [...event.itemIds]
            : undefined,
    };
    if (puzzleId) {
      const stats = this.puzzle(puzzleId);
      stats.first ??= now;
      if (!result.ok) stats.errors++;
      if (fields.itemIds)
        stats.itemIds = [...new Set([...stats.itemIds, ...fields.itemIds])];
    }
    switch (event.type) {
      case "EnterRoom":
        break;
      case "SubmitSequence":
      case "SubmitAnswer":
        this.emit(
          result.ok ? "answer-success" : "answer-failure",
          "puzzle",
          fields,
          now,
        );
        break;
      case "UseItem":
        this.emit("item-use", "item", fields, now);
        if (puzzleId)
          this.emit(
            result.ok ? "unlock-success" : "unlock-failure",
            "puzzle",
            fields,
            now,
          );
        break;
      case "CombineItems":
        this.emit("item-combine", "item", fields, now);
        break;
      case "ActivateMechanism": {
        for (const q of this.project.puzzles.filter(
          (q) =>
            (q.answerConfig.type === "mechanism" &&
              q.answerConfig.mechanismIds.includes(event.targetId)) ||
            (q.answerConfig.type === "sequence" &&
              q.answerConfig.sequence.includes(event.targetId)),
        )) {
          const stats = this.puzzle(q.id);
          if (stats.first === undefined) this.puzzleStart(q.id, now);
          if (!result.ok) stats.errors++;
        }
        const accepted =
          result.ok &&
          (result.effects.length > 0 ||
            result.state.activatedIds.some(
              (id) => !before.activatedIds.includes(id),
            ) ||
            Object.values(result.state.mechanisms ?? {}).some(
              (m) =>
                m.direction === "forward" &&
                m.runId !== before.mechanisms?.[m.puzzleId]?.runId,
            ) ||
            Object.entries(result.state.sequenceProgress).some(
              ([id, n]) => n !== before.sequenceProgress[id],
            ) ||
            result.state.pendingActions?.some(
              (a) =>
                !before.pendingActions?.some((b) => b.id === a.id) &&
                !Object.values(result.state.mechanisms ?? {}).some(
                  (m) => m.runId === a.batch && m.direction === "reset",
                ),
            ));
        if (accepted) this.emit("mechanism-trigger", "mechanism", fields, now);
        if (!result.ok)
          this.emit("mechanism-rejected", "mechanism", fields, now);
        break;
      }
      case "ReadClue":
        this.emit("clue-read", "item", fields, now);
        break;
      case "PickUpItem":
        this.emit(
          result.ok ? "item-pickup" : "item-failure",
          "item",
          fields,
          now,
        );
        break;
      case "OpenContainer":
        this.emit("open-request", "item", fields, now);
        break;
      case "MoveObject":
      case "Interact":
      case "CloseContainer":
        this.emit(event.type, "item", fields, now);
        break;
    }
    this.transition(before, result.state, false, now);
  }
  receipt(receipt: ActionReceipt, now = Date.now()) {
    const { action, status, clock, reason } = receipt;
    const target =
      "targetId" in action.effect ? action.effect.targetId : undefined;
    const fields = {
      objectId: target,
      name: target ? entityName(this.project, target) : undefined,
      actionId: action.id,
      actionType: action.effect.type,
      ok: status === "COMPLETED",
      reason: reason ?? action.failureReason,
      durationMs:
        action.startedAt === undefined
          ? undefined
          : Math.max(0, clock - action.startedAt),
    };
    this.emit(
      status === "FAILED" ? "action-failure" : "action-complete",
      "mechanism",
      fields,
      now,
    );
    if (status === "COMPLETED" && action.effect.type === "RevealObject")
      this.emit("door-reveal", "mechanism", fields, now);
    if (status === "COMPLETED" && action.effect.type === "OpenObject")
      this.emit("container-open", "item", fields, now);
  }
  transition(
    before: RunState,
    after: RunState,
    automatic: boolean,
    now = Date.now(),
  ) {
    if (this.record.result !== "running" || after.sessionId !== this.record.id)
      return;
    if (before.currentRoomId !== after.currentRoomId) {
      this.checkpoint(now);
      this.emit(
        "room-leave",
        "room",
        { name: entityName(this.project, this.roomId) },
        now,
      );
      this.enter(after.currentRoomId, now);
    }
    for (const id of after.solvedIds)
      if (!this.record.solvedIds.includes(id)) {
        this.record.solvedIds.push(id);
        const stats = this.puzzle(id);
        stats.completed = now;
        this.emit(
          "puzzle-complete",
          "puzzle",
          { puzzleId: id, name: entityName(this.project, id) },
          now,
        );
      }
    for (const id of after.unlockedIds)
      if (!before.unlockedIds.includes(id))
        this.emit(
          "object-unlocked",
          "puzzle",
          { objectId: id, name: entityName(this.project, id) },
          now,
        );
    for (const m of Object.values(after.mechanisms ?? {})) {
      const previous = before.mechanisms?.[m.puzzleId],
        fields = {
          puzzleId: m.puzzleId,
          objectId: m.propId,
          name: entityName(this.project, m.propId),
          reason: m.reason,
        };
      if (m.direction === "reset" && m.runId !== previous?.runId)
        this.emit(
          automatic ? "auto-reset" : "manual-reset",
          "mechanism",
          fields,
          now,
        );
      if (m.status === "BLOCKED" && previous?.status !== "BLOCKED")
        this.emit("reset-blocked", "mechanism", fields, now);
      if (m.status === "RESET" && previous?.status !== "RESET")
        this.emit("reset-complete", "mechanism", fields, now);
      if (m.status === "FAILED" && previous?.status !== "FAILED")
        this.emit("mechanism-failure", "mechanism", fields, now);
    }
  }
  finish(result: Exclude<TestResult, "running">, now = Date.now()) {
    if (this.record.result !== "running") return;
    this.checkpoint(now);
    this.emit(
      "room-leave",
      "room",
      { name: entityName(this.project, this.roomId) },
      now,
    );
    this.emit(result, "session", {}, now);
    this.record.result = result;
    this.record.endedAt = this.record.updatedAt;
  }
  snapshot() {
    return structuredClone(this.record);
  }
}
export function observations(r: TestRecord) {
  const items: {
    title: string;
    evidence: string;
    suggestion: string;
    puzzleId?: string;
    objectId?: string;
    roomId?: string;
  }[] = [];
  for (const p of r.puzzles) {
    const s = r.puzzleStats[p.id];
    if ((s?.errors ?? 0) >= 2)
      items.push({
        title: p.name + " 多次错误尝试",
        evidence: s.errors + " 次失败",
        suggestion: "可能与线索辨识或输入规则有关，复核提示及答案格式。",
        puzzleId: p.id,
      });
    if (
      (p.necessary || p.goal) &&
      !r.solvedIds.includes(p.id) &&
      r.result !== "success"
    )
      items.push({
        title: p.name + " 通关目标候选未完成",
        evidence: "本次测试没有完成该谜题",
        suggestion: "检查前置条件和替代通关路径。",
        puzzleId: p.id,
      });
  }
  for (const room of r.rooms) {
    const s = r.roomStats[room.id];
    if (s && s.ms >= 60000 && s.ms > r.time.explore / 2)
      items.push({
        title: room.name + " 停留较久",
        evidence: Math.round(s.ms / 1000) + " 秒，" + s.visits + " 次访问",
        suggestion: "可能包含阅读、暂停或探索，观察实际交互与线索分布。",
        roomId: room.id,
      });
    if (s && s.visits >= 3)
      items.push({
        title: room.name + " 多次返回",
        evidence: s.visits + " 次访问",
        suggestion: "检查往返是否符合预期线索路径。",
        roomId: room.id,
      });
  }
  for (const type of ["action-failure", "reset-blocked"] as const) {
    const groups = new Map<string, TestEvent[]>();
    for (const e of r.events.filter((e) => e.type === type)) {
      const key = e.objectId ?? e.puzzleId ?? "";
      groups.set(key, [...(groups.get(key) ?? []), e]);
    }
    for (const events of groups.values())
      if (events.length >= 2)
        items.push({
          title:
            (events[0].name ?? "机关") +
            (type === "action-failure" ? " 多次动作失败" : " 多次复位阻挡"),
          evidence: events.length + " 次独立记录",
          suggestion: "检查运动路径、玩家位置与复位安全条件。",
          objectId: events[0].objectId,
          puzzleId: events[0].puzzleId,
        });
  }
  return items;
}
