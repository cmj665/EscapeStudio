import type { Prop } from "./types";

export type ClueFace = "front" | "back" | "inner";

const innerAssets = new Set(["diary", "book", "letter"]);

export function wrapDegrees(value: number) {
  return ((value % 360) + 360) % 360;
}

export function examineFace(yaw: number): Exclude<ClueFace, "inner"> {
  const wrapped = wrapDegrees(yaw);
  return wrapped > 90 && wrapped < 270 ? "back" : "front";
}

export function canOpenInner(prop: Prop) {
  return innerAssets.has(prop.assetId);
}

export function clueFaceText(prop: Prop, face: ClueFace) {
  if (face === "back") return prop.clueBackText?.trim() || "背面没有写下内容。";
  if (face === "inner") return prop.clueInnerText?.trim() || "夹层里没有更多字迹。";
  return prop.clueText.trim() || prop.description.trim() || (prop.clueImage ? "" : "这件线索尚未填写内容。");
}

export function clueHasReadableContent(prop: Prop) {
  return !!(prop.clueText.trim() || prop.description.trim() || prop.clueImage || prop.clueBackText?.trim() || prop.clueInnerText?.trim());
}

export function clampExamineZoom(value: number) {
  return Math.min(2.4, Math.max(0.7, value));
}

export function clampExaminePitch(value: number) {
  return Math.min(70, Math.max(-70, value));
}
