import { Button, Space } from "antd";
import { Canvas, useThree } from "@react-three/fiber";
import { useEffect, useMemo, useRef, useState, type PointerEvent, type WheelEvent } from "react";
import { CanvasTexture, DoubleSide, SRGBColorSpace } from "three";
import type { Prop } from "../domain/types";
import {
  canOpenInner,
  clampExaminePitch,
  clampExamineZoom,
  clueFaceText,
  examineFace,
  type ClueFace,
} from "../domain/clueExamine";
import { ClueImage } from "./ClueImage";
import "./clueExamine.css";

function wrapText(text: string, width: number) {
  return text.split("\n").flatMap((line) => {
    const chars = [...line];
    if (!chars.length) return [""];
    const lines: string[] = [];
    for (let index = 0; index < chars.length; ) {
      let end = Math.min(chars.length, index + width);
      if (end < chars.length && /[。，、；：！？,.!?]/.test(chars[end] ?? "")) end += 1;
      lines.push(chars.slice(index, end).join(""));
      index = end;
    }
    return lines;
  });
}

function useFaceTexture(prop: Prop, face: ClueFace) {
  const [texture, setTexture] = useState<CanvasTexture>();
  const text = clueFaceText(prop, face);
  const image = face === "front" ? prop.clueImage : undefined;
  const frame = face === "front" ? prop.clueFrame : undefined;
  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = 768;
    canvas.height = 1024;
    const context = canvas.getContext("2d");
    if (!context) return;
    const surface = new CanvasTexture(canvas);
    surface.colorSpace = SRGBColorSpace;
    const paint = () => {
      context.fillStyle = face === "back" ? "#e4d3b0" : face === "inner" ? "#f7f1de" : "#f3ead4";
      context.fillRect(0, 0, 768, 1024);
      context.fillStyle = "#3a3126";
      context.font = "bold 42px sans-serif";
      context.fillText(face === "back" ? "背面" : face === "inner" ? "夹层" : prop.name, 48, 88, 672);
      context.font = "32px sans-serif";
      wrapText(text || " ", 16)
        .slice(0, 16)
        .forEach((line, index) => context.fillText(line, 48, 170 + index * 46, 672));
      surface.needsUpdate = true;
    };
    paint();
    const picture = new Image();
    if (image && /^data:image\/(png|jpeg|webp|gif);base64,/.test(image)) {
      picture.onload = () => {
        const area = frame ?? { left: 0, top: 0, width: picture.naturalWidth, height: picture.naturalHeight };
        const scale = Math.min(672 / area.width, 520 / area.height);
        context.fillStyle = "#f3ead4";
        context.fillRect(0, 0, 768, 1024);
        context.fillStyle = "#3a3126";
        context.font = "bold 42px sans-serif";
        context.fillText(prop.name, 48, 88, 672);
        context.drawImage(
          picture,
          area.left,
          area.top,
          area.width,
          area.height,
          (768 - area.width * scale) / 2,
          140,
          area.width * scale,
          area.height * scale,
        );
        if (text) {
          context.font = "28px sans-serif";
          wrapText(text, 18)
            .slice(0, 4)
            .forEach((line, index) => context.fillText(line, 48, 700 + index * 40, 672));
        }
        surface.needsUpdate = true;
      };
      picture.src = image;
    }
    setTexture(surface);
    return () => {
      picture.onload = null;
      surface.dispose();
    };
  }, [face, frame, image, prop.name, text]);
  return texture;
}

function CameraRig({ distance }: { distance: number }) {
  const { camera } = useThree();
  useEffect(() => {
    camera.position.set(0, 0, distance);
    camera.lookAt(0, 0, 0);
  }, [camera, distance]);
  return null;
}

function ExaminePaper({
  prop,
  yaw,
  pitch,
  zoom,
  innerOpen,
}: {
  prop: Prop;
  yaw: number;
  pitch: number;
  zoom: number;
  innerOpen: boolean;
}) {
  const front = useFaceTexture(prop, "front");
  const back = useFaceTexture(prop, "back");
  const inner = useFaceTexture(prop, "inner");
  return (
    <>
      <color attach="background" args={["#14111c"]} />
      <ambientLight intensity={1.15} />
      <directionalLight position={[2.4, 3.2, 4]} intensity={1.6} />
      <CameraRig distance={2.15 / zoom} />
      <group rotation={[(pitch * Math.PI) / 180, (yaw * Math.PI) / 180, 0]}>
        <mesh>
          <boxGeometry args={[1.08, 1.42, 0.045]} />
          <meshStandardMaterial color="#cbb892" roughness={0.9} />
        </mesh>
        {front && (
          <mesh position={[0, 0, 0.024]}>
            <planeGeometry args={[1.02, 1.36]} />
            <meshStandardMaterial map={front} roughness={0.85} />
          </mesh>
        )}
        {back && (
          <mesh position={[0, 0, -0.024]} rotation={[0, Math.PI, 0]}>
            <planeGeometry args={[1.02, 1.36]} />
            <meshStandardMaterial map={back} roughness={0.85} side={DoubleSide} />
          </mesh>
        )}
        {innerOpen && inner && (
          <mesh position={[0.12, 0.02, 0.08]} rotation={[0, -0.12, 0]}>
            <planeGeometry args={[0.96, 1.26]} />
            <meshStandardMaterial map={inner} roughness={0.88} />
          </mesh>
        )}
      </group>
    </>
  );
}

export function ClueExamine({
  prop,
  webgl,
  onClose,
  combineLabel,
  onCombine,
}: {
  prop: Prop;
  webgl: boolean;
  onClose: () => void;
  combineLabel?: string;
  onCombine?: () => void;
}) {
  const [yaw, setYaw] = useState(0);
  const [pitch, setPitch] = useState(8);
  const [zoom, setZoom] = useState(1);
  const [innerOpen, setInnerOpen] = useState(false);
  const drag = useRef<{ x: number; y: number } | undefined>(undefined);
  const face: ClueFace = innerOpen ? "inner" : examineFace(yaw);
  const text = clueFaceText(prop, face);
  const innerAvailable = canOpenInner(prop);
  const title = useMemo(() => `${prop.name} · 近距离检视`, [prop.name]);

  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.code === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.code === "ArrowLeft") setYaw((value) => value - 12);
      if (event.code === "ArrowRight") setYaw((value) => value + 12);
      if (event.code === "ArrowUp") setPitch((value) => clampExaminePitch(value + 8));
      if (event.code === "ArrowDown") setPitch((value) => clampExaminePitch(value - 8));
      if (event.key === "+" || event.key === "=") setZoom((value) => clampExamineZoom(value + 0.15));
      if (event.key === "-" || event.key === "_") setZoom((value) => clampExamineZoom(value - 0.15));
      if (event.code === "KeyF") setYaw((value) => (examineFace(value) === "front" ? 180 : 0));
      if (event.code === "KeyQ" && innerAvailable)
        setInnerOpen((value) => {
          const next = !value;
          if (next) setYaw(0);
          return next;
        });
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [innerAvailable, onClose]);

  const startDrag = (event: PointerEvent<HTMLDivElement>) => {
    drag.current = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveDrag = (event: PointerEvent<HTMLDivElement>) => {
    if (!drag.current) return;
    const dx = event.clientX - drag.current.x;
    const dy = event.clientY - drag.current.y;
    drag.current = { x: event.clientX, y: event.clientY };
    setYaw((value) => value + dx * 0.45);
    setPitch((value) => clampExaminePitch(value + dy * 0.35));
  };
  const endDrag = () => {
    drag.current = undefined;
  };
  const onWheel = (event: WheelEvent<HTMLDivElement>) => {
    event.preventDefault();
    setZoom((value) => clampExamineZoom(value + (event.deltaY < 0 ? 0.12 : -0.12)));
  };

  return (
    <div className="clue-examine" role="dialog" aria-modal="true" aria-label={prop.name}>
      <div className="clue-examine-bar">
        <div>
          <h2>{title}</h2>
          <p>拖动旋转，滚轮缩放。翻到背面或打开夹层，才能看到隐藏字迹。</p>
        </div>
        <Button onClick={onClose}>关闭</Button>
      </div>
      <div
        className="clue-examine-stage"
        onPointerDown={startDrag}
        onPointerMove={moveDrag}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onWheel={onWheel}
      >
        {webgl ? (
          <Canvas className="clue-examine-canvas" camera={{ fov: 42, near: 0.05, far: 20, position: [0, 0, 2.15] }}>
            <ExaminePaper prop={prop} yaw={yaw} pitch={pitch} zoom={zoom} innerOpen={innerOpen} />
          </Canvas>
        ) : (
          <div className="clue-examine-fallback">
            <div
              className="clue-examine-card"
              style={{ transform: `rotateX(${-pitch}deg) rotateY(${yaw}deg) scale(${zoom})` }}
            >
              {face === "front" && prop.clueImage ? <ClueImage prop={prop} /> : null}
              {text}
            </div>
          </div>
        )}
        <div className="clue-examine-readout" aria-live="polite">
          <strong>{face === "inner" ? "夹层内容" : face === "back" ? "背面内容" : "正面内容"}</strong>
          {face === "front" && prop.clueImage ? <ClueImage prop={prop} zoomable /> : null}
          {text ? <p className="play-clue">{text}</p> : null}
        </div>
      </div>
      <div className="clue-examine-tools">
        <Space wrap>
          <Button onClick={() => setYaw((value) => value - 18)}>向左旋转</Button>
          <Button onClick={() => setYaw((value) => value + 18)}>向右旋转</Button>
          <Button onClick={() => setYaw(examineFace(yaw) === "front" ? 180 : 0)}>
            {examineFace(yaw) === "front" ? "翻到背面" : "翻回正面"}
          </Button>
          {innerAvailable && (
            <Button
              onClick={() =>
                setInnerOpen((value) => {
                  const next = !value;
                  if (next) setYaw(0);
                  return next;
                })
              }
            >
              {innerOpen ? "合上夹层" : "打开夹层"}
            </Button>
          )}
          <Button onClick={() => setZoom((value) => clampExamineZoom(value + 0.2))}>拉近</Button>
          <Button onClick={() => setZoom((value) => clampExamineZoom(value - 0.2))}>拉远</Button>
          <Button
            onClick={() => {
              setYaw(0);
              setPitch(8);
              setZoom(1);
              setInnerOpen(false);
            }}
          >
            复位
          </Button>
          {combineLabel && onCombine && (
            <Button type="primary" onClick={onCombine}>
              {combineLabel}
            </Button>
          )}
        </Space>
        <span>
          当前倍率 {zoom.toFixed(1)}× · 水平 {Math.round(yaw)}°
        </span>
      </div>
    </div>
  );
}
