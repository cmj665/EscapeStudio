import { useEffect, useState } from "react";
import type { Project, Vector3 } from "../domain/types";
import type { RunState } from "../domain/puzzleEngine";
import { useLearning } from "../store/useLearning";
import { Button } from "antd";

interface Props {
  project: Project;
  run: RunState;
  paused: boolean;
  dialogOpen: boolean;
  position: Vector3;
  look: { yaw: number; pitch: number };
  interacted: boolean;
  enabled: boolean;
}

export function PlayerWalkthrough({
  project,
  run,
  paused,
  dialogOpen,
  position,
  look,
  interacted,
  enabled,
}: Props) {
  const course = useLearning((s) =>
    s.activeWalkthrough === project.id ? s.walkthroughs[project.id] : undefined,
  );
  const learn = useLearning.getState();
  const [start, setStart] = useState<{
    position: Vector3;
    look: Props["look"];
  }>();
  const [moved, setMoved] = useState(false);
  const [looked, setLooked] = useState(false);
  const active = course?.step === "player" && course.status === "active";
  const solved = run.solvedIds.some((id) =>
    project.puzzles.some(
      (q) => q.id === id && q.answerConfig.type === "number",
    ),
  );
  const pickedUp = run.inventoryIds.length > 0;
  useEffect(() => {
    if (!active || !enabled || paused || dialogOpen) return;
    if (!start) {
      setStart({ position, look });
      return;
    }
    if (
      !moved &&
      Math.hypot(position.x - start.position.x, position.z - start.position.z) >
        0.15
    )
      setMoved(true);
    if (
      !looked &&
      Math.hypot(look.yaw - start.look.yaw, look.pitch - start.look.pitch) > 5
    )
      setLooked(true);
    if (moved && looked && interacted && solved && pickedUp) {
      useLearning
        .getState()
        .recordWalkthrough(project.id, "player-practice", run.sessionId);
    }
  }, [
    active,
    enabled,
    paused,
    dialogOpen,
    start,
    position,
    look,
    moved,
    looked,
    interacted,
    solved,
    pickedUp,
    project.id,
    run.sessionId,
  ]);

  if (
    course?.step !== "player" ||
    !["active", "paused"].includes(course.status)
  )
    return null;
  if (course.status === "paused")
    return paused && !dialogOpen ? (
      <aside className="player-coach">
        <Button
          size="small"
          onClick={() =>
            learn.updateWalkthrough(project.id, { status: "active" })
          }
        >
          继续试玩引导
        </Button>
      </aside>
    ) : null;
  const hints = [
    ["移动", "点击进入视角，用 WASD 走几步。", enabled && moved],
    [
      "观察",
      "移动鼠标观察四周。键盘模式可用 I/J/K/L 转动视角。",
      enabled && looked,
    ],
    ["交互", "靠近日记，准星对准它并按 E 阅读密码线索。", interacted],
    ["解谜", "靠近抽屉，准星对准它并按 E，再输入日记里的密码。", solved],
    [
      "拾取",
      "打开抽屉，靠近并瞄准其中的钥匙，按 E 拾取。Tab 可查看背包。",
      pickedUp,
    ],
  ] as const;
  const current = hints.findIndex(([, , done]) => !done);
  return (
    <aside className="player-coach" aria-label="试玩操作教学">
      <strong>
        {current < 0
          ? "操作教学已完成"
          : "操作教学 · " + (current + 1) + "/5 · " + hints[current][0]}
      </strong>
      <p>
        {!enabled
          ? "请从项目入口使用三维正常模式，或在暂停时跳过试玩教学。"
          : current < 0
            ? "可以继续探索，或按 Esc 结束并查看报告。操作练习与通关分别记录。"
            : hints[current][1]}
      </p>
      {paused && !dialogOpen && (
        <>
          <Button
            size="small"
            onClick={() =>
              learn.updateWalkthrough(project.id, { status: "paused" })
            }
          >
            暂停引导
          </Button>{" "}
          <Button
            size="small"
            onClick={() =>
              learn.updateWalkthrough(project.id, {
                status: "finished",
                skipped: [...course.skipped, "player"],
              })
            }
          >
            跳过试玩教学
          </Button>{" "}
          <Button
            size="small"
            onClick={() =>
              learn.updateWalkthrough(project.id, { status: "closed" })
            }
          >
            退出引导
          </Button>
        </>
      )}
    </aside>
  );
}
