import type { Vector3 } from "./types";

/** Both editors operate on meters. Pixel scaling belongs only to the 2D viewport. */
export function projectToPlane(position: Vector3) {
  return { x: position.x, z: position.z };
}

export function moveOnPlane(
  position: Vector3,
  plane: { x: number; z: number },
): Vector3 {
  return { ...position, x: plane.x, z: plane.z };
}

export function degreesToRadians(degrees: number) {
  return (degrees * Math.PI) / 180;
}
