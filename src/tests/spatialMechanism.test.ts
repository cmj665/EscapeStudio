import { expect, it } from "vitest";
import { createProject } from "../domain/projects";
import { initialRun } from "../domain/puzzleEngine";
import { objectCapabilities } from "../domain/interactionCapabilities";
import {
  leverPulled,
  mechanismActionLabel,
  mechanismMode,
  playerOnPlate,
  rotaryAligned,
} from "../domain/spatialMechanism";
import { playerCanStand } from "../domain/playerRuntime";
import { origin } from "../domain/map";

it("机关按类型给出踩踏、拉动和旋转操作，压力板不再阻挡行走", () => {
  const project = createProject(true);
  const plate = project.props.find((prop) => prop.name === "书房压力板")!;
  const lever = project.props.find((prop) => prop.name === "书房拉杆")!;
  const rotary = project.props.find((prop) => prop.name === "隐藏旋转机关")!;
  const button = project.props.find((prop) => prop.name === "红色按钮")!;
  expect(mechanismMode(plate)).toBe("step");
  expect(mechanismMode(lever)).toBe("pull");
  expect(mechanismMode(rotary)).toBe("turn");
  expect(mechanismMode(button)).toBe("press");
  expect(mechanismActionLabel(plate)).toBe("踩下");
  expect(objectCapabilities(project, initialRun(project), lever).some((item) => item.label === "拉动")).toBe(true);
  const room = project.rooms.find((item) => item.id === plate.roomId)!;
  const at = origin(room);
  expect(
    playerCanStand(project, initialRun(project), room, {
      x: at.x + plate.transform.position.x,
      y: 1.65,
      z: at.z + plate.transform.position.z,
    }),
  ).toBe(true);
});

it("玩家站上压力板、拉杆拉到底、转盘对准目标后才算完成空间操作", () => {
  const project = createProject(true);
  const plate = project.props.find((prop) => prop.name === "书房压力板")!;
  const rotary = project.props.find((prop) => prop.name === "隐藏旋转机关")!;
  const room = project.rooms.find((item) => item.id === plate.roomId)!;
  const at = origin(room);
  const state = initialRun(project);
  expect(
    playerOnPlate(project, state, plate, {
      x: at.x + plate.transform.position.x,
      y: 1.65,
      z: at.z + plate.transform.position.z,
    }),
  ).toBe(true);
  expect(
    playerOnPlate(project, state, plate, {
      x: at.x + plate.transform.position.x + 2,
      y: 1.65,
      z: at.z + plate.transform.position.z,
    }),
  ).toBe(false);
  expect(leverPulled(0.5)).toBe(false);
  expect(leverPulled(0.95)).toBe(true);
  expect(rotaryAligned(rotary, 0)).toBe(false);
  expect(rotaryAligned(rotary, 120)).toBe(true);
  expect(rotaryAligned(rotary, 128)).toBe(true);
});
