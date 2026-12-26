import { useEffect, useLayoutEffect, useState } from "react";
import { Button, Modal, Progress, Tag } from "antd";
import { useLocation, useNavigate } from "react-router-dom";
import { createProject } from "../domain/projects";
import { walkthroughContext, walkthroughPath, walkthroughSteps } from "../domain/walkthrough";
import { evaluateLesson, lessonTitle, tasks } from "../domain/tutorial";
import type { Project } from "../domain/types";
import { useLearning, type TourKind } from "../store/useLearning";
import { useWorkspace } from "../store/useWorkspace";
import "./learning.css";

type Step = { page: string; selector: string; title: string; body: string };
const settings: Step = {
  page: "settings",
  selector: "#section-0",
  title: "项目基本信息",
  body: "为项目命名，选择主题和玩家体验目标。设置会自动保存。",
};
const space: Step[] = [
  {
    page: "rooms",
    selector: ".room-toolbar",
    title: "空间工作台",
    body: "在全局地图创建房间与连接，双击房间进入内部；单房间编辑可切换 2D 和 3D。",
  },
  {
    page: "scene3d",
    selector: ".asset-library",
    title: "素材库",
    body: "搜索家具、容器或线索，拖到画布空位，也可使用素材的添加按钮。",
  },
  {
    page: "scene3d",
    selector: ".scene-tree",
    title: "场景对象树",
    body: "展开父对象，拖动物品到容器槽位以建立真实父子关系。",
  },
  {
    page: "scene3d",
    selector: ".canvas-wrap",
    title: "空间画布与 3D 操作",
    body: "选择对象后拖动或使用三轴工具移动，切换旋转工具调整方向；工具栏可返回 2D 或全局地图。",
  },
  {
    page: "scene3d",
    selector: ".property-panel",
    title: "属性面板",
    body: "选中实例，在此输入精确坐标、旋转、容器、阅读和门体配置。",
  },
];
const logic: Step[] = [
  {
    page: "logic",
    selector: ".logic-kind-grid",
    title: "谜题设计",
    body: "创建数字、文本、钥匙或组合谜题，关联实际房间与对象。",
  },
  {
    page: "logic",
    selector: ".logic-editor",
    title: "条件与完成效果",
    body: "在前置条件中选择 All（AND）或 Any（OR）；添加实际道具条件及完成效果，在房间通关逻辑中查看线索和解锁对象。请先创建或选中谜题。",
  },
];
const mechanism: Step[] = [
  {
    page: "scene3d",
    selector: ".scene-tree",
    title: "选择机关对象",
    body: "在素材库放入按钮、保险箱或暗门，再在对象树选中。",
  },
  {
    page: "scene3d",
    selector: ".prop-mechanism",
    title: "机关触发与动作",
    body: "在交互与机关中配置触发方式、条件、动作队列和复位方式。未选中对象时请先选择真实机关。",
  },
  {
    page: "scene3d",
    selector: ".property-panel",
    title: "A/B 姿态与预览",
    body: "可移动家具启用 A/B 姿态，编辑目标 B，再使用正向、反向和暂停预览。复位需要安全阻挡检查。",
  },
];
const check: Step[] = [
  {
    page: "check",
    selector: ".check-heading",
    title: "运行项目检查",
    body: "开始检查当前配置。错误表示明确非法或阻塞；警告表示风险；建议用于完善设计。",
  },
  {
    page: "check",
    selector: ".check-detail",
    title: "定位并修复",
    body: "选择问题看原因与建议，定位对象，在编辑器修改后返回重新检查。",
  },
];
const test: Step[] = [
  {
    page: "test",
    selector: ".play-setup-card",
    title: "第一次试玩",
    body: "从入口开始，进入视角后使用 WASD 移动、鼠标观察、E 交互、Tab 背包、Esc 暂停。结束测试后可以查看报告。",
  },
];
const tours: Record<TourKind, Step[]> = {
  basic: [
    settings,
    ...space,
    ...logic.slice(0, 1),
    ...mechanism.slice(1, 2),
    ...check.slice(0, 1),
    ...test,
  ],
  space,
  logic,
  mechanism,
  check,
  test,
};
const labels: Record<TourKind, string> = {
  basic: "基础导览",
  space: "空间编辑器",
  logic: "谜题编辑器",
  mechanism: "机关编辑器",
  check: "项目检查",
  test: "玩家测试",
};
export function Welcome({
  onCreate,
  onExample,
}: {
  onCreate: () => void;
  onExample: () => void;
}) {
  const welcomed = useLearning((s) => s.welcomed),
    welcome = useLearning((s) => s.welcome);
  if (welcomed) return null;
  return (
    <section className="learning-welcome" aria-label="首次启动欢迎">
      <div>
        <small>ESCAPE STUDIO</small>
        <h2>欢迎来到密室工坊</h2>
        <p>从故事灵感到可试玩的三维密室，逐步完成你的第一个创作。</p>
        <div className="learning-flow">
          <span>构思故事</span>
          <b>→</b>
          <span>布置空间</span>
          <b>→</b>
          <span>设计谜题</span>
          <b>→</b>
          <span>试玩检查</span>
        </div>
        <div className="learning-actions">
          <Button
            type="primary"
            size="large"
            onClick={() => {
              welcome();
              onCreate();
            }}
          >
            创建第一个项目
          </Button>
          <Button
            onClick={() => {
              welcome();
              onExample();
            }}
          >
            打开示例项目
          </Button>
          <Button type="text" onClick={welcome}>
            稍后再说
          </Button>
        </div>
      </div>
      <div className="learning-mark" aria-hidden="true">
        ◈
        <span>
          YOUR FIRST
          <br />
          ESCAPE ROOM
        </span>
      </div>
    </section>
  );
}
function stepPath(project: Project, page: string) {
  return `/projects/${project.id}/${page}${page === "scene3d" && project.rooms[0] ? "?room=" + encodeURIComponent(project.rooms[0].id) : ""}`;
}
function tourPath(project: Project, step: Step, kind: TourKind) {
  const target =
    step.page === "scene3d" &&
    (kind === "mechanism" || step.selector === ".prop-mechanism")
      ? project.props.find((p) =>
          [
            "button",
            "lever",
            "rotary",
            "safe",
            "secretDoor",
            "passage",
            "hiddenEntrance",
          ].includes(p.assetId),
        )
      : undefined;
  return target
    ? `/projects/${project.id}/scene3d?room=${encodeURIComponent(target.roomId)}&prop=${encodeURIComponent(target.id)}`
    : stepPath(project, step.page);
}
export function HelpCenter({ project }: { project?: Project }) {
  const [open, setOpen] = useState(false),
    learn = useLearning(),
    navigate = useNavigate(),
    location = useLocation();
  const all = useWorkspace((s) => s.projects);
  const walkthrough = project ? learn.walkthroughs[project.id] : undefined;
  const lesson = all.find((p) => p.id === learn.currentLesson);
  const launch = (kind: TourKind) => {
    if (!project) return;
    setOpen(false);
    localStorage.setItem("escape-rooms-help", "dismissed");
    learn.startTour(kind, project.id);
    navigate(tourPath(project, tours[kind][0], kind));
  };
  const createLesson = () => {
    const draft = createProject();
    const p = { ...draft, name: lessonTitle };
    useWorkspace.getState().put(p);
    learn.startLesson(p.id);
    localStorage.setItem("escape-rooms-help", "dismissed");
    setOpen(false);
    navigate(stepPath(p, "settings"));
  };
  const currentKind: TourKind | undefined =
    location.pathname.endsWith("/rooms") ||
    location.pathname.endsWith("/scene3d")
      ? "space"
      : location.pathname.endsWith("/logic")
        ? "logic"
        : location.pathname.endsWith("/check")
          ? "check"
          : location.pathname.endsWith("/test")
            ? "test"
            : undefined;
  return (
    <>
      {project && currentKind && (
        <Button size="small" onClick={() => launch(currentKind)}>
          页面导览
        </Button>
      )}
      <Button className="help-entry" onClick={() => setOpen(true)}>
        帮助中心
      </Button>
      <Modal
        open={open}
        title="帮助中心 · 学习 EscapeStudio"
        footer={null}
        onCancel={() => setOpen(false)}
        width={560}
      >
        <p>选择页面导览或通过真实项目完成练习，随时退出后回来继续。</p>
        <div className="learning-help-list">
          {(Object.keys(labels) as TourKind[]).map((kind) => (
            <div key={kind}>
              <span>
                {labels[kind]}{" "}
                {learn.learned.includes(kind) && (
                  <Tag color="green">已学习</Tag>
                )}
              </span>
              <Button disabled={!project} onClick={() => launch(kind)}>
                开始导览
              </Button>
            </div>
          ))}
        </div>
        {!project && <p>打开任意项目即可开始页面导览。</p>}
        {learn.tour &&
          project?.id === learn.tour.projectId &&
          (learn.tour.paused ||
            location.pathname !==
              `/projects/${project.id}/${tours[learn.tour.kind][learn.tour.index].page}`) && (
            <Button
              onClick={() => {
                learn.resume();
                setOpen(false);
                navigate(
                  tourPath(
                    project!,
                    tours[learn.tour!.kind][learn.tour!.index],
                    learn.tour!.kind,
                  ),
                );
              }}
            >
              继续上次导览
            </Button>
          )}
        {project && <>
          {walkthrough && ["paused", "active"].includes(walkthrough.status) && <Button onClick={() => {
            const step = walkthroughSteps.find(item => item.id === walkthrough.step) ?? walkthroughSteps[0];
            learn.updateWalkthrough(project.id, { status: "active" });
            setOpen(false);
            navigate(walkthroughPath(walkthroughContext(project, walkthrough, learn.lessons[project.id]), step));
          }}>继续逐步引导</Button>}
          <Button onClick={() => {
            localStorage.setItem("escape-rooms-help", "dismissed");
            learn.startWalkthrough(project.id);
            setOpen(false);
            navigate(stepPath(project, "settings"));
          }}>{walkthrough ? "重新学习逐步引导" : "开始逐步引导"}</Button>
        </>}
        <h3>{lessonTitle}</h3>
        <p>通过十个真实操作完成自己的密室项目。</p>
        <Button type="primary" onClick={createLesson}>
          开始新的教学项目
        </Button>
        {lesson && (
          <Button
            onClick={() => {
              setOpen(false);
              navigate(stepPath(lesson, "settings"));
            }}
          >
            继续教学项目
          </Button>
        )}
      </Modal>
    </>
  );
}
export function LessonPanel({ project }: { project: Project }) {
  const lesson = useLearning((s) => s.lessons[project.id]),
    skip = useLearning((s) => s.skipTask),
    navigate = useNavigate(),
    guided = useLearning((s) => !!s.walkthroughs[project.id]),
    [expanded, setExpanded] = useState(!guided);
  if (!lesson) return null;
  const done = evaluateLesson(project, lesson),
    count = done.filter(Boolean).length,
    remaining = tasks.findIndex(
      (_, i) => !done[i] && !lesson.skipped.includes(i),
    );
  const go = (i: number) => {
    const page = tasks[i].page;
    navigate(
      stepPath(
        project,
        i >= 2 && i <= 5 && project.rooms.length ? "scene3d" : page,
      ),
    );
  };
  return (
    <section className="lesson-panel" aria-label="交互式教学任务">
      <header>
        <strong>{lessonTitle}</strong>
        <span>
          {count}/10 已完成 · {lesson.skipped.filter((i) => !done[i]).length}{" "}
          已跳过
        </span>
        <Button size="small" onClick={() => setExpanded((v) => !v)}>
          {expanded ? "收起任务" : "展开任务"}
        </Button>
      </header>
      <Progress percent={count * 10} showInfo={false} strokeColor="#b798ec" />
      {expanded && (
        <>
          <p role="status">
            {count === 10
              ? "教学任务全部完成！你的项目可以继续编辑。"
              : remaining < 0
                ? "已完成或跳过所有任务；跳过的知识点可以继续练习。"
                : `当前任务：${tasks[remaining].title}。${tasks[remaining].hint}`}
          </p>
          <div className="lesson-tasks">
            {tasks.map((task, i) => (
              <div
                key={task.title}
                className={
                  done[i]
                    ? "lesson-done"
                    : remaining === i
                      ? "lesson-current"
                      : ""
                }
              >
                <span>
                  {done[i]
                    ? "✓"
                    : lesson.skipped.includes(i)
                      ? "○"
                      : `${i + 1}.`}{" "}
                  {task.title}
                </span>
                <Button size="small" onClick={() => go(i)}>
                  {done[i] ? "复习" : "前往"}
                </Button>
                {!done[i] && !lesson.skipped.includes(i) && (
                  <Button
                    type="text"
                    size="small"
                    onClick={() => skip(project.id, i)}
                  >
                    跳过任务
                  </Button>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
export function TourOverlay() {
  const tour = useLearning((s) => s.tour),
    learn = useLearning(),
    navigate = useNavigate(),
    location = useLocation(),
    project = useWorkspace((s) =>
      s.projects.find((p) => p.id === tour?.projectId),
    );
  const [rect, setRect] = useState<DOMRect>(),
    step = tour ? tours[tour.kind][tour.index] : undefined;
  const active =
    !!tour &&
    !tour.paused &&
    !!project &&
    !!step &&
    location.pathname === `/projects/${tour.projectId}/${step.page}`;
  useLayoutEffect(() => {
    if (!active || !step) return;
    let last = "",
      located = false;
    const measure = () => {
      if (document.querySelector(".player-test")) {
        setRect(undefined);
        return;
      }
      const exact = document.querySelector(step.selector);
      const target =
        exact ??
        document.querySelector(".room-toolbar") ??
        document.querySelector("main");
      let r = target?.getBoundingClientRect();
      if (!r) return;
      if (exact && !located) {
        located = true;
        if (
          r.top > innerHeight - 70 ||
          r.bottom < 70 ||
          r.left > innerWidth - 70 ||
          r.right < 70
        ) {
          exact.scrollIntoView({ block: "start", inline: "nearest" });
          r = exact.getBoundingClientRect();
        }
      }
      const key = [r.x, r.y, r.width, r.height, innerWidth, innerHeight].join();
      if (key !== last) {
        last = key;
        setRect(r);
      }
    };
    measure();
    const timer = setInterval(measure, 200);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      clearInterval(timer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
      setRect(undefined);
    };
  }, [active, step, location.pathname]);
  useEffect(() => {
    if (!active) return;
    const handler = (e: KeyboardEvent) => {
      if (
        e.key === "Escape" &&
        !document.querySelector(".player-test") &&
        !document.pointerLockElement
      )
        learn.close();
    };
    window.addEventListener("keydown", handler, true);
    return () => window.removeEventListener("keydown", handler, true);
  }, [active, learn.close]);
  if (
    !active ||
    !tour ||
    !project ||
    !step ||
    !rect ||
    document.querySelector(".player-test")
  )
    return null;
  const move = (delta: number) => {
    const index = tour.index + delta;
    if (index === tours[tour.kind].length) {
      learn.complete();
      return;
    }
    if (index < 0) return;
    learn.setStep(index);
    const next = tours[tour.kind][index];
    if (next.page !== step.page) navigate(tourPath(project, next, tour.kind));
  };
  const w = innerWidth,
    h = innerHeight,
    left = Math.min(w - 4, Math.max(4, rect.left)),
    top = Math.min(h - 4, Math.max(4, rect.top)),
    right = Math.max(4, Math.min(w - 4, rect.right)),
    bottom = Math.max(4, Math.min(h - 4, rect.bottom));
  const cardWidth = Math.min(330, w - 20);
  const cardLeft =
    right + cardWidth + 15 < w
      ? right + 10
      : left - cardWidth - 15 > 0
        ? left - cardWidth - 10
        : w - cardWidth - 12;
  const cardTop = Math.max(8, Math.min(h - 250, top));
  return (
    <div className="tour-layer">
      <div
        className="tour-highlight"
        style={{
          left,
          top,
          width: Math.max(0, right - left),
          height: Math.max(0, bottom - top),
        }}
      />
      <section
        className="tour-card"
        aria-label="交互式导览"
        style={{ left: cardLeft, top: cardTop, width: cardWidth }}
      >
        <header>
          <small>
            {labels[tour.kind]} · {tour.index + 1}/{tours[tour.kind].length}
          </small>
          <Button
            type="text"
            size="small"
            aria-label="关闭导览"
            onClick={learn.close}
          >
            ×
          </Button>
        </header>
        <h3>{step.title}</h3>
        <p>{step.body}</p>
        <div className="learning-actions">
          <Button
            size="small"
            disabled={tour.index === 0}
            onClick={() => move(-1)}
          >
            上一步
          </Button>
          <Button size="small" type="primary" onClick={() => move(1)}>
            {tour.index === tours[tour.kind].length - 1 ? "完成导览" : "下一步"}
          </Button>
          <Button size="small" onClick={learn.pause}>
            暂停导览
          </Button>
          <Button type="text" size="small" onClick={learn.close}>
            跳过导览
          </Button>
        </div>
      </section>
    </div>
  );
}
