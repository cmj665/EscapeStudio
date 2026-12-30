import { expect, it } from "vitest";
import { createProject } from "../domain/projects";
import {
  canOpenInner,
  clampExaminePitch,
  clampExamineZoom,
  clueFaceText,
  clueHasReadableContent,
  examineFace,
} from "../domain/clueExamine";

it("旋转超过侧面后判定为背面，正面文字保持可读", () => {
  const diary = createProject(true).props.find((prop) => prop.assetId === "diary")!;
  expect(examineFace(0)).toBe("front");
  expect(examineFace(180)).toBe("back");
  expect(examineFace(-190)).toBe("back");
  expect(clueFaceText(diary, "front")).toBe("07");
  expect(clueFaceText(diary, "back")).toContain("挂画");
  expect(clueFaceText(diary, "inner")).toContain("夹层");
  expect(canOpenInner(diary)).toBe(true);
  expect(clueHasReadableContent(diary)).toBe(true);
});

it("未填写背面或夹层时给出可继续观察的提示，并限制缩放与俯仰", () => {
  const note = createProject(true).props.find((prop) => prop.assetId === "note")!;
  note.clueText = "";
  note.description = "";
  expect(clueFaceText(note, "front")).toBe("这件线索尚未填写内容。");
  expect(clueFaceText(note, "back")).toBe("背面没有写下内容。");
  expect(canOpenInner(note)).toBe(false);
  expect(clampExamineZoom(9)).toBe(2.4);
  expect(clampExamineZoom(0.1)).toBe(0.7);
  expect(clampExaminePitch(120)).toBe(70);
  expect(clampExaminePitch(-90)).toBe(-70);
});
