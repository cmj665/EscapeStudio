import { expect, it } from "vitest";
import {
  degreesToRadians,
  moveOnPlane,
  projectToPlane,
} from "../domain/spatial";

it("2D 地面投影和移动保留 3D 高度，且不修改输入", () => {
  const position = { x: 1, y: 0.8, z: 3 };
  expect(projectToPlane(position)).toEqual({ x: 1, z: 3 });
  expect(moveOnPlane(position, { x: 2, z: 4 })).toEqual({ x: 2, y: 0.8, z: 4 });
  expect(position).toEqual({ x: 1, y: 0.8, z: 3 });
  expect(degreesToRadians(90)).toBeCloseTo(Math.PI / 2);
});
