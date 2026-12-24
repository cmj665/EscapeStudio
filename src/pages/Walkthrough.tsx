import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { createPortal } from "react-dom";
import { Button } from "antd";
import { useLocation, useNavigate } from "react-router-dom";
import {
  walkthroughContext,
  walkthroughPath,
  walkthroughSteps,
  type WalkthroughStep,
} from "../domain/walkthrough";
import { useLearning } from "../store/useLearning";
import { useWorkspace } from "../store/useWorkspace";
import "./walkthrough.css";

const steps: WalkthroughStep[] = walkthroughSteps;
type Side = "top" | "bottom" | "left" | "right";
const clamp = (value: number, low: number, high: number) =>
  Math.max(low, Math.min(high, value));
const targetElement = (id?: string) =>
  id
    ? document.querySelector<HTMLElement>(
        '[data-tour-id="' + CSS.escape(id) + '"]',
      )
    : null;
function visibleBounds(node: HTMLElement) {
  const rect = node.getBoundingClientRect();
  let { left, right, top, bottom } = rect;
  if (
    !rect.width ||
    !rect.height ||
    getComputedStyle(node).visibility === "hidden"
  )
    return;
  for (
    let parent = node.parentElement;
    parent && parent !== document.body;
    parent = parent.parentElement
  ) {
    const style = getComputedStyle(parent);
    const bound = parent.getBoundingClientRect();
    if (/auto|scroll|hidden|clip/.test(style.overflowX)) {
      left = Math.max(left, bound.left);
      right = Math.min(right, bound.right);
    }
    if (/auto|scroll|hidden|clip/.test(style.overflowY)) {
      top = Math.max(top, bound.top);
      bottom = Math.min(bottom, bound.bottom);
    }
  }
  const footer = document.querySelector("[data-tour-fixed-bottom]");
  if (footer && !footer.contains(node)) {
    const boundary = footer.getBoundingClientRect();
    if (
      boundary.top > 0 &&
      boundary.top < innerHeight &&
      left < boundary.right &&
      right > boundary.left
    ) {
      bottom = Math.min(bottom, boundary.top);
    }
  }
  left = Math.max(0, left);
  right = Math.min(innerWidth, right);
  top = Math.max(0, top);
  bottom = Math.min(innerHeight, bottom);
  if (right > left && bottom > top)
    return new DOMRect(left, top, right - left, bottom - top);
}
function place(
  rect: DOMRect,
  preferred: WalkthroughStep["placement"],
  height: number,
  other?: DOMRect,
) {
  const edge = 10,
    gap = 13;
  const width = Math.min(280, innerWidth - 2 * edge);
  const spaces = {
    top: rect.top,
    bottom: innerHeight - rect.bottom,
    left: rect.left,
    right: innerWidth - rect.right,
  };
  const options = (Object.keys(spaces) as Side[]).map((side) => {
    const vertical = side === "top" || side === "bottom";
    const maxHeight = Math.min(
      innerHeight - 2 * edge,
      vertical ? spaces[side] - edge - gap : innerHeight - 2 * edge,
    );
    const h = Math.min(height, maxHeight);
    const x = rect.left + rect.width / 2,
      y = rect.top + rect.height / 2;
    const left = vertical
      ? clamp(x - width / 2, edge, innerWidth - width - edge)
      : side === "left"
        ? rect.left - width - gap
        : rect.right + gap;
    const top = !vertical
      ? clamp(y - h / 2, edge, innerHeight - h - edge)
      : side === "top"
        ? rect.top - gap - h
        : rect.bottom + gap;
    const overlap = other
      ? Math.max(
          0,
          Math.min(other.right, left + width) - Math.max(other.left, left),
        ) *
        Math.max(0, Math.min(other.bottom, top + h) - Math.max(other.top, top))
      : 0;
    return {
      side,
      left,
      top,
      width,
      maxHeight,
      fit:
        h >= Math.min(75, height) &&
        (vertical || spaces[side] >= width + edge + gap),
      score:
        (h === height ? 500 : h) +
        (side === preferred ? 40 : 0) -
        (550 * overlap) / (width * Math.max(h, 1)),
      arrow: vertical
        ? clamp(x - left, 15, width - 15)
        : clamp(y - top, 15, h - 15),
    };
  });
  return options
    .filter((option) => option.fit)
    .sort((a, b) => b.score - a.score)[0];
}

export function WalkthroughOverlay() {
  const learn = useLearning();
  const id = learn.activeWalkthrough ?? "";
  const run = learn.walkthroughs[id];
  const project = useWorkspace((s) => s.projects.find((p) => p.id === id));
  const location = useLocation();
  const navigate = useNavigate();
  const card = useRef<HTMLElement>(null);
  const [measurement, setMeasurement] = useState<{
    rect?: DOMRect;
    other?: DOMRect;
    avoid?: DOMRect;
    height: number;
    fallback: boolean;
    ready: boolean;
    target: string;
  }>();
  const [inlineHost, setInlineHost] = useState<HTMLDivElement>();
  const [attempt, setAttempt] = useState(0);
  const c =
    project && run
      ? walkthroughContext(project, run, learn.lessons[id])
      : undefined;
  const index = steps.findIndex((s) => s.id === run?.step);
  const current = steps[index];
  const path = c && current ? walkthroughPath(c, current) : "";
  const onProject = location.pathname.startsWith("/projects/" + id + "/");
  const active = !!(c && current && run?.status === "active" && onProject);
  const target =
    c && current
      ? typeof current.target === "function"
        ? current.target(c)
        : current.target
      : "";
  const secondary =
    c && current
      ? typeof current.secondary === "function"
        ? current.secondary(c)
        : current.secondary
      : undefined;
  const onPage = location.pathname === path.split("?")[0];
  const isPlayer = current?.id === "player";
  const [playing, setPlaying] = useState(false);
  const [dragging, setDragging] = useState(false);
  useEffect(() => {
    if (!active) return;
    const start = (event: DragEvent) => {
      if ((event.target as HTMLElement | null)?.closest("[data-tour-id]"))
        setDragging(true);
    };
    const end = () => setDragging(false);
    document.addEventListener("dragstart", start, true);
    document.addEventListener("dragend", end, true);
    document.addEventListener("drop", end, true);
    return () => {
      document.removeEventListener("dragstart", start, true);
      document.removeEventListener("dragend", end, true);
      document.removeEventListener("drop", end, true);
      end();
    };
  }, [active]);

  function move(direction: number, skip = false) {
    if (!c || !run || !current) return;
    const skipped = skip
      ? [...new Set([...run.skipped, current.id])]
      : run.skipped;
    const eligible = (s: WalkthroughStep) =>
      s.when?.(c) !== false &&
      !(c.room && ["room-name", "room-size"].includes(s.id)) &&
      (direction < 0 || !skipped.includes(s.id));
    const next = (
      direction > 0 ? steps.slice(index + 1) : steps.slice(0, index).reverse()
    ).find(eligible);
    if (!next) {
      if (direction > 0)
        learn.updateWalkthrough(id, { status: "finished", skipped });
      return;
    }
    learn.updateWalkthrough(id, {
      step: next.id,
      review: direction < 0,
      skipped,
    });
    const nextPath = walkthroughPath(c, next);
    if (
      next.page !== current.page ||
      next.id === "diary-clue" ||
      next.id === "door-room" ||
      next.id === "puzzle-name" ||
      next.id === "mechanism-reset-mode" ||
      (direction < 0 && location.pathname !== nextPath.split("?")[0])
    ) {
      if (location.pathname + location.search !== nextPath)
        navigate(nextPath, { replace: true });
    }
  }

  const textSteps = [
    "name",
    "customTheme",
    "background",
    "goal",
    "puzzle-name",
    "puzzle-answer",
    "puzzle-success",
    "diary-clue",
    "room-name",
  ];
  const textEntry = !!current && textSteps.includes(current.id);
  const latest = useRef({ c, current, move });
  latest.current = { c, current, move };
  useEffect(() => {
    if (!active || !textEntry) return;
    const finish = (event: Event) => {
      if (
        event instanceof FocusEvent &&
        event.relatedTarget instanceof Element &&
        event.relatedTarget.closest(".coach-card")
      )
        return;
      const node = targetElement(target);
      if (!node?.contains(event.target as Node)) return;
      if (
        event instanceof KeyboardEvent &&
        (event.key !== "Enter" ||
          event.isComposing ||
          event.target instanceof HTMLTextAreaElement)
      )
        return;
      const state = latest.current;
      if (state.c && state.current?.complete(state.c)) state.move(1);
    };
    document.addEventListener("focusout", finish);
    document.addEventListener("keydown", finish);
    return () => {
      document.removeEventListener("focusout", finish);
      document.removeEventListener("keydown", finish);
    };
  }, [active, target, textEntry]);
  useLayoutEffect(() => {
    if (
      !active ||
      !onPage ||
      !current ||
      !["settings", "story", "logic"].includes(current.page)
    )
      return;
    const node = targetElement(target);
    if (
      !node ||
      node.matches("button") ||
      (node.querySelector("button") && !node.querySelector("input,textarea"))
    )
      return;
    const host = document.createElement("div");
    host.className = "coach-inline-host";
    node.after(host);
    setInlineHost(host);
    return () => {
      host.remove();
      setInlineHost(undefined);
    };
  }, [active, onPage, target, current]);

  useEffect(() => {
    if (!active || !c || !current || run.review) return;
    if (!run.skipped.includes(current.id)) {
      const earlier = steps
        .slice(0, index)
        .find(
          (s) =>
            s.verify &&
            s.task <= current.task &&
            s.when?.(c) !== false &&
            !run.skipped.includes(s.id) &&
            !steps.some(
              (other) =>
                other.task === s.task && run.skipped.includes(other.id),
            ) &&
            !s.verify(c),
        );
      if (earlier && current.id !== "player") {
        learn.updateWalkthrough(id, { step: earlier.id });
        navigate(walkthroughPath(c, earlier), { replace: true });
        return;
      }
    }
    if (current.when?.(c) === false || (current.auto && current.complete(c)))
      move(1);
  });

  useLayoutEffect(() => {
    if (!active || !current) return;
    let last = "",
      scrolled: HTMLElement | null = null;
    const started = performance.now();
    const measure = () => {
      const game = isPlayer && !!targetElement("player-world");
      setPlaying(game);
      const exact = onPage && !game ? targetElement(target) : null;
      const dialog = exact?.closest("[role=dialog]");
      if (
        dialog
          ?.getAnimations()
          .some((animation) => animation.playState === "running")
      )
        return;
      const alternate = onPage && !game ? targetElement(current.missing) : null;
      const node = exact?.getClientRects().length ? exact : alternate;
      let rect = node ? visibleBounds(node) : undefined;
      if (node && scrolled !== node) {
        scrolled = node;
        const raw = node.getBoundingClientRect();
        if (!rect || rect.width * rect.height < raw.width * raw.height * 0.85) {
          node.scrollIntoView({ block: "center", inline: "nearest" });
          rect = visibleBounds(node);
        }
      }
      const extra = targetElement(secondary);
      const other = extra ? visibleBounds(extra) : undefined;
      const avoid = dialog?.getBoundingClientRect();
      const height =
        card.current?.querySelector(".coach-content")?.getBoundingClientRect()
          .height ?? 190;
      if (inlineHost) {
        inlineHost.style.height = height + 12 + "px";
        const bounds = inlineHost.getBoundingClientRect();
        if (bounds.bottom > innerHeight - 90 || bounds.top < 8) {
          inlineHost.scrollIntoView({ block: "center", inline: "nearest" });
        }
      }
      const fallback = !!node && node !== exact;
      const ready = !!rect || !onPage || performance.now() - started > 750;
      const key = JSON.stringify([
        target,
        rect?.toJSON(),
        other?.toJSON(),
        avoid?.toJSON(),
        height,
        fallback,
        ready,
        innerWidth,
        innerHeight,
      ]);
      if (last !== key) {
        last = key;
        setMeasurement({ rect, other, avoid, height, fallback, ready, target });
      }
    };
    measure();
    const timer = window.setInterval(measure, 120);
    window.addEventListener("resize", measure);
    window.addEventListener("scroll", measure, true);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("resize", measure);
      window.removeEventListener("scroll", measure, true);
    };
  }, [
    active,
    current,
    target,
    secondary,
    onPage,
    isPlayer,
    attempt,
    location.key,
    inlineHost,
  ]);

  if (
    !active ||
    !current ||
    !c ||
    !measurement?.ready ||
    measurement.target !== target ||
    (playing && isPlayer)
  )
    return null;
  const { rect, other, avoid, height, fallback } = measurement;
  const position =
    rect &&
    place(
      rect,
      current.placement === "auto" ? "bottom" : current.placement,
      height,
      avoid ?? other,
    );
  const inlineRect = inlineHost?.getBoundingClientRect();
  const destination =
    current.id === "key-place" || current.id === "key-confirm"
      ? "拖到这里，放入抽屉"
      : "拖到房间空处放置";
  const brief: Record<string, string> = {
    name: "先给你的密室取个名字吧！",
    background: "描述玩家进入密室的原因，以及需要寻找的线索。",
    goal: "告诉玩家，这次探索要完成什么。",
    "room-template": "创建第一个房间，设置名称和尺寸。",
    "asset-desk": "将书桌从素材库拖进房间。",
    "asset-shelf": "将书架拖到房间的空处。",
    "key-place": "将钥匙拖进刚才创建的抽屉。",
    "puzzle-answer": "填写日记中提示的四位密码。",
    "check-review":
      "查看错误、警告和建议。点选问题，再用「定位问题」前往修复。",
    "door-b": "设置书架移开后的位置，再检查通行空间。",
  };
  const canAdvance =
    onPage &&
    current.complete(c) &&
    (!fallback ||
      (current.id === "check-review" && !!targetElement("check-summary")));
  const returnToTarget = () => {
    setAttempt((n) => n + 1);
    navigate(path, { replace: true });
  };
  return createPortal(
    <div
      className="coach-layer"
      data-inline={!!inlineHost}
      data-dragging={dragging}
    >
      {[rect, onPage ? other : undefined].map(
        (r, i) =>
          r && (
            <div
              key={i}
              className="coach-spot"
              style={{ left: r.x, top: r.y, width: r.width, height: r.height }}
            />
          ),
      )}
      {other && current.secondary && current.auto && (
        <div
          className="coach-drop-hint"
          style={{
            left: other.left + 12,
            top: other.top + 12,
            maxWidth: Math.max(100, other.width - 24),
          }}
        >
          <span aria-hidden="true">↘</span> {destination}
        </div>
      )}
      <section
        ref={card}
        aria-label="逐步操作引导"
        className="coach-card"
        data-step={current.id}
        data-side={inlineHost ? "bottom" : position?.side}
        style={
          inlineRect
            ? ({
                left: inlineRect.left,
                top: inlineRect.top,
                width: Math.min(280, inlineRect.width),
                "--coach-arrow": "24px",
              } as CSSProperties)
            : position
              ? ({
                  left: position.left,
                  top: position.top,
                  width: position.width,
                  "--coach-height": position.maxHeight + "px",
                  "--coach-arrow": position.arrow + "px",
                } as CSSProperties)
              : undefined
        }
      >
        <div className="coach-scroll">
          <div className="coach-content">
            <header>
              <small>
                创作指引 · {index + 1}/{steps.length}
              </small>
              <Button
                size="small"
                type="text"
                aria-label="退出引导"
                onClick={() =>
                  learn.updateWalkthrough(id, { status: "closed" })
                }
              >
                ×
              </Button>
            </header>
            <h3>{current.title}</h3>
            <p>
              {!onPage
                ? "可继续探索，准备好后返回本步骤。"
                : !rect
                  ? "当前控件还未出现。检查编辑器视图或已选对象，也可以重新定位。"
                  : fallback && current.id === "annex-confirm"
                    ? "请重新打开「新建房间」并选择目的地模板。"
                    : fallback && current.missing === "room-add"
                      ? "请重新打开「新建房间」并选择侦探书房。"
                      : fallback && current.missing === "check-run"
                        ? "请重新运行检查，加载本次结果。"
                        : fallback && current.missing === "asset-key"
                          ? "请把钥匙素材重新拖到抽屉槽，再确认放置。"
                          : fallback && current.missing === "room-properties"
                            ? "请在对象树中重新选中书桌。"
                            : fallback && current.missing === "room-assets"
                              ? "请展开素材库，并清空搜索或切回全部分类。"
                              : brief[current.id]
                                ? brief[current.id]
                                : typeof current.body === "function"
                                  ? current.body(c)
                                  : current.body}
            </p>
            {textEntry && (
              <small className="coach-input-hint">
                填写后移出输入框，即可继续
              </small>
            )}
            <div className="coach-actions">
              <Button
                size="small"
                disabled={index === 0}
                onClick={() => move(-1)}
              >
                上一步
              </Button>
              {(!rect || !onPage) && (
                <Button size="small" onClick={returnToTarget}>
                  {onPage ? "重试定位" : "返回步骤"}
                </Button>
              )}
              {(!current.auto || run.review) && !textEntry && (
                <Button
                  size="small"
                  type="primary"
                  disabled={!canAdvance}
                  onClick={() => move(1)}
                >
                  下一步
                </Button>
              )}
              <Button
                size="small"
                aria-label="暂停"
                onClick={() =>
                  learn.updateWalkthrough(id, { status: "paused" })
                }
              >
                暂停
              </Button>
              {current.skippable && (
                <Button size="small" type="text" onClick={() => move(1, true)}>
                  跳过
                </Button>
              )}
            </div>
          </div>
        </div>
      </section>
    </div>,
    document.body,
  );
}
