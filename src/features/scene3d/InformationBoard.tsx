import { useEffect, useState } from "react";
import { CanvasTexture, SRGBColorSpace } from "three";
import type { Prop } from "../../domain/types";

export function InformationBoard({ prop }: { prop: Prop }) {
  const [texture, setTexture] = useState<CanvasTexture>();
  const { clueImage, clueFrame, clueText, name } = prop;

  useEffect(() => {
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 768;
    const context = canvas.getContext("2d");
    if (!context) return;
    const surface = new CanvasTexture(canvas);
    surface.colorSpace = SRGBColorSpace;
    context.fillStyle = "#fffdf6";
    context.fillRect(0, 0, 768, 768);
    context.fillStyle = "#343040";
    context.font = "bold 42px sans-serif";
    context.fillText(name, 40, 80, 688);
    context.font = "32px sans-serif";
    const lines = clueText.split("\n").flatMap(line => line.match(/.{1,20}/gu) ?? [""]);
    lines.slice(0, 13).forEach((line, i) => context.fillText(line, 40, 150 + i * 44, 688));
    setTexture(surface);
    const image = new Image();
    if (clueImage && /^data:image\/(png|jpeg|webp|gif);base64,/.test(clueImage)) {
      image.onload = () => {
        const { left, top, width, height } = clueFrame ?? {
          left: 0, top: 0, width: image.naturalWidth, height: image.naturalHeight,
        };
        const scale = 720 / Math.max(width, height);
        context.fillStyle = "#fffdf6";
        context.fillRect(0, 0, 768, 768);
        context.drawImage(image, left, top, width, height,
          (768 - width * scale) / 2, (768 - height * scale) / 2, width * scale, height * scale);
        surface.needsUpdate = true;
      };
      image.src = clueImage;
    }
    return () => {
      image.onload = null;
      surface.dispose();
    };
  }, [clueImage, clueFrame, clueText, name]);

  return (
    <>
      <mesh position={[0, .5, 0]}>
        <boxGeometry args={[1, 1, 1]} />
        <meshStandardMaterial color="#e8e4da" />
      </mesh>
      <mesh position={[0, .5, .51]}>
        <planeGeometry args={[.96, .96]} />
        <meshBasicMaterial map={texture} />
      </mesh>
    </>
  );
}
