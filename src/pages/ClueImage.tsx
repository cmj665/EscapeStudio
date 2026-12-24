import { App, Button, Space } from "antd";
import { useRef, useState } from "react";
import type { Prop } from "../domain/types";
import { MAX_RESOURCE } from "../domain/exchangeZip";
import "./clueImage.css";

const formats = ["image/png", "image/jpeg", "image/webp", "image/gif"];

async function readImage(file: File) {
  if (!formats.includes(file.type) || file.size > MAX_RESOURCE)
    throw Error("请选择不超过 16 MiB 的 PNG、JPEG、WebP 或 GIF 图片。");
  const bitmap = await createImageBitmap(file);
  const pixels = bitmap.width * bitmap.height;
  bitmap.close();
  if (pixels > 24000000) throw Error("图片像素数不能超过 2400 万。");
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(Error("图片读取失败"));
    reader.readAsDataURL(file);
  });
}

export function ClueImage({ prop, zoomable = false }: { prop: Prop; zoomable?: boolean }) {
  const [zoom, setZoom] = useState(false);
  const { clueImage, clueFrame: frame } = prop;
  if (!clueImage || !/^data:image\/(png|jpeg|webp|gif);base64,/.test(clueImage)) return null;
  return (
    <div className="clue-image">
      {zoomable && <Button size="small" onClick={() => setZoom(!zoom)}>{zoom ? "适应窗口" : "放大图片"}</Button>}
      <div className="clue-image-scroll">
        <div style={{ width: zoom ? "180%" : "100%" }}>
          <div className="clue-image-frame" style={frame ? { aspectRatio: frame.width / frame.height } : undefined}>
            <img src={clueImage} alt={prop.name} style={frame ? {
              position: "absolute",
              width: (frame.sourceWidth / frame.width) * 100 + "%",
              left: (-frame.left / frame.width) * 100 + "%",
              top: (-frame.top / frame.height) * 100 + "%",
            } : undefined} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ClueImageEditor({ prop, onChange }: { prop: Prop; onChange: (patch: Partial<Prop>) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const { message } = App.useApp();
  const [busy, setBusy] = useState(false);
  async function upload(file: File) {
    setBusy(true);
    try {
      const clueImage = await readImage(file);
      if (input.current) onChange({ clueImage, clueFrame: undefined });
    } catch (error) {
      message.error(error instanceof Error && error.message.includes("图片") ? error.message : "图片无法读取，请重新选择。");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="clue-image-editor">
      <ClueImage prop={prop} />
      <input ref={input} type="file" hidden accept={formats.join(",")} aria-label="线索图片" onChange={event => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (file) void upload(file);
      }} />
      <Space wrap>
        <Button loading={busy} onClick={() => input.current?.click()}>{prop.clueImage ? "更换图片" : "上传图片"}</Button>
        {prop.clueImage && <Button disabled={busy} onClick={() => onChange({ clueImage: undefined, clueFrame: undefined })}>移除图片</Button>}
      </Space>
      <p className="micro">PNG、JPEG、WebP、GIF · 最大 16 MiB</p>
    </div>
  );
}
