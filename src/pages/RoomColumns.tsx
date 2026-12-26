import { useLayoutEffect, useRef, useState, type CSSProperties } from "react";

const limits = { left: [220, 480], right: [260, 560] } as const;
type Side = keyof typeof limits;
const initial = { left: 310, right: 270 };
const minimumCanvas = 400;
const gutters = 28;

export function useRoomColumns(enabled: boolean) {
  const layout = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [sizes, setSizes] = useState(initial);
  const drag = useRef<{ start: number; size: number } | null>(null);
  useLayoutEffect(() => {
    const element = layout.current;
    if (!enabled || !element) return;
    const observer = new ResizeObserver(([entry]) => setWidth(entry.contentRect.width));
    observer.observe(element);
    return () => observer.disconnect();
  }, [enabled]);

  const available = width - gutters - minimumCanvas;
  const threeColumns = available >= limits.left[0] + limits.right[0];
  const left = threeColumns
    ? Math.max(limits.left[0], Math.min(sizes.left, available - limits.right[0]))
    : Math.min(sizes.left, Math.max(220, width - minimumCanvas - 14));
  const right = Math.max(limits.right[0], Math.min(sizes.right, available - left));
  const stacked = width < 634;
  const canvasWidth = threeColumns ? width - left - right - gutters : stacked ? width : width - left - 14;
  const style = { "--room-left": left + "px", "--room-right": right + "px" } as CSSProperties;

  function divider(side: Side) {
    const size = side === "left" ? left : right;
    const other = side === "left" ? right : left;
    const [min, limit] = limits[side];
    const max = Math.min(limit, available - other);
    const direction = side === "left" ? 1 : -1;
    const resize = (next: number) => {
      const value = Math.max(min, Math.min(max, next));
      setSizes(side === "left" ? { left: value, right } : { left, right: value });
    };
    return (
      <div
        className="room-divider"
        role="separator"
        aria-label={side === "left" ? "调整素材栏宽度" : "调整属性栏宽度"}
        aria-orientation="vertical"
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={size}
        tabIndex={0}
        onPointerDown={event => {
          if (event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          drag.current = { start: event.clientX, size };
        }}
        onPointerMove={event => {
          if (drag.current && event.currentTarget.hasPointerCapture(event.pointerId))
            resize(drag.current.size + (event.clientX - drag.current.start) * direction);
        }}
        onLostPointerCapture={() => { drag.current = null; }}
        onDoubleClick={() => resize(initial[side])}
        onKeyDown={event => {
          if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
            event.preventDefault();
            resize(size + (event.key === "ArrowLeft" ? -1 : 1) * direction * 10);
          }
        }}
      />
    );
  }
  return { layout, style, threeColumns, stacked, canvasWidth, divider };
}
