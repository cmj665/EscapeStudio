import { Button } from "antd";
import { useEffect, useRef, useState, type PointerEvent } from "react";
import type { Prop } from "../domain/types";
import { leverPulled, rotaryAligned, rotaryTarget, rotaryTolerance } from "../domain/spatialMechanism";
import "./mechanismOperate.css";

export function MechanismOperate({
  prop,
  onCancel,
  onComplete,
}: {
  prop: Prop;
  onCancel: () => void;
  onComplete: () => void;
}) {
  return prop.assetId === "lever" || prop.mechanismControl?.mode === "pull" ? (
    <LeverOperate prop={prop} onCancel={onCancel} onComplete={onComplete} />
  ) : (
    <RotaryOperate prop={prop} onCancel={onCancel} onComplete={onComplete} />
  );
}

function LeverOperate({ prop, onCancel, onComplete }: { prop: Prop; onCancel: () => void; onComplete: () => void }) {
  const [progress, setProgress] = useState(0);
  const drag = useRef(false);
  const done = useRef(false);
  const track = useRef<HTMLDivElement>(null);

  const updateFromClientY = (clientY: number) => {
    const box = track.current?.getBoundingClientRect();
    if (!box) return;
    const next = Math.min(1, Math.max(0, (clientY - box.top - 28) / (box.height - 56)));
    setProgress(next);
    if (!done.current && leverPulled(next)) {
      done.current = true;
      onComplete();
    }
  };

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.code === "Escape") onCancel();
      if (event.code === "ArrowDown" || event.code === "KeyS") {
        setProgress((value) => {
          const next = Math.min(1, value + 0.12);
          if (!done.current && leverPulled(next)) {
            done.current = true;
            onComplete();
          }
          return next;
        });
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onCancel, onComplete]);

  return (
    <div className="mechanism-operate" role="dialog" aria-modal="true" aria-label={prop.name}>
      <div className="mechanism-operate-card">
        <h2>{prop.name}</h2>
        <p>按住把手向下拉到底。也可以用方向键下或 S 键拉动。</p>
        <div
          ref={track}
          className="lever-track"
          aria-label="拉杆轨道"
          onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
            drag.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            updateFromClientY(event.clientY);
          }}
          onPointerMove={(event: PointerEvent<HTMLDivElement>) => {
            if (drag.current) updateFromClientY(event.clientY);
          }}
          onPointerUp={() => {
            drag.current = false;
          }}
        >
          <div className="lever-handle" style={{ top: 8 + progress * 148 }} />
        </div>
        <p>当前拉动 {Math.round(progress * 100)}%</p>
        <div className="mechanism-operate-actions">
          <Button onClick={onCancel}>取消</Button>
          <Button
            type="primary"
            onClick={() => {
              setProgress(1);
              if (!done.current) {
                done.current = true;
                onComplete();
              }
            }}
          >
            拉到底
          </Button>
        </div>
      </div>
    </div>
  );
}

function RotaryOperate({ prop, onCancel, onComplete }: { prop: Prop; onCancel: () => void; onComplete: () => void }) {
  const [angle, setAngle] = useState(0);
  const dial = useRef<HTMLDivElement>(null);
  const drag = useRef(false);
  const target = rotaryTarget(prop);
  const aligned = rotaryAligned(prop, angle);

  const updateFromPointer = (clientX: number, clientY: number) => {
    const box = dial.current?.getBoundingClientRect();
    if (!box) return;
    const dx = clientX - (box.left + box.width / 2);
    const dy = clientY - (box.top + box.height / 2);
    const next = ((Math.atan2(dx, -dy) * 180) / Math.PI + 360) % 360;
    setAngle(next);
  };

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.code === "Escape") onCancel();
      if (event.code === "ArrowLeft" || event.code === "KeyA") setAngle((value) => (value + 345) % 360);
      if (event.code === "ArrowRight" || event.code === "KeyD") setAngle((value) => (value + 15) % 360);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [onCancel]);

  return (
    <div className="mechanism-operate" role="dialog" aria-modal="true" aria-label={prop.name}>
      <div className="mechanism-operate-card">
        <h2>{prop.name}</h2>
        <p>
          拖动转盘，对准 {Math.round(target)}° 刻度，容差 {Math.round(rotaryTolerance(prop))}°。方向键或 A/D 也可旋转。
        </p>
        <div
          ref={dial}
          className="rotary-dial"
          aria-label="旋转转盘"
          onPointerDown={(event: PointerEvent<HTMLDivElement>) => {
            drag.current = true;
            event.currentTarget.setPointerCapture(event.pointerId);
            updateFromPointer(event.clientX, event.clientY);
          }}
          onPointerMove={(event: PointerEvent<HTMLDivElement>) => {
            if (drag.current) updateFromPointer(event.clientX, event.clientY);
          }}
          onPointerUp={() => {
            drag.current = false;
          }}
        >
          <div className="rotary-target" style={{ transform: `rotate(${target}deg)` }} />
          <div className="rotary-pointer" style={{ transform: `rotate(${angle}deg)` }} />
        </div>
        <p>
          当前 {Math.round(angle)}° · {aligned ? "已经对准目标刻度" : "尚未对准"}
        </p>
        <div className="mechanism-operate-actions">
          <Button onClick={onCancel}>取消</Button>
          <Button type="primary" disabled={!aligned} onClick={onComplete}>
            确认刻度
          </Button>
        </div>
      </div>
    </div>
  );
}
