import { PLAYER_RADIUS, propPosition } from "./playerRuntime";
import type { Project, Prop, Vector3 } from "./types";
import type { RunState } from "./puzzleEngine";

export type MechanismMode = "press" | "step" | "pull" | "turn";

export function mechanismMode(prop: Prop): MechanismMode {
  if (prop.mechanismControl?.mode) return prop.mechanismControl.mode;
  if (prop.assetId === "pressurePlate") return "step";
  if (prop.assetId === "lever") return "pull";
  if (prop.assetId === "rotary") return "turn";
  return "press";
}

export function mechanismActionLabel(prop: Prop) {
  const mode = mechanismMode(prop);
  if (mode === "step") return "踩下";
  if (mode === "pull") return "拉动";
  if (mode === "turn") return "旋转";
  return "按下";
}

export function rotaryTarget(prop: Prop) {
  const angle = prop.mechanismControl?.targetAngle;
  return Number.isFinite(angle) ? ((angle! % 360) + 360) % 360 : 90;
}

export function rotaryTolerance(prop: Prop) {
  const tolerance = prop.mechanismControl?.tolerance;
  return Number.isFinite(tolerance) && tolerance! > 0 ? tolerance! : 12;
}

export function angleDelta(current: number, target: number) {
  const delta = Math.abs((((current - target) % 360) + 360) % 360);
  return Math.min(delta, 360 - delta);
}

export function rotaryAligned(prop: Prop, angle: number) {
  return angleDelta(angle, rotaryTarget(prop)) <= rotaryTolerance(prop);
}

export function leverPulled(progress: number) {
  return progress >= 0.92;
}

export function playerOnPlate(project: Project, state: RunState, plate: Prop, playerWorld: Vector3) {
  if (plate.assetId !== "pressurePlate" && mechanismMode(plate) !== "step") return false;
  if (plate.roomId !== state.currentRoomId) return false;
  const at = propPosition(project, state, plate);
  const halfW = (plate.bounds.width * plate.transform.scale.x) / 2 + PLAYER_RADIUS * 0.35;
  const halfD = (plate.bounds.depth * plate.transform.scale.z) / 2 + PLAYER_RADIUS * 0.35;
  const yaw = ((state.rotations?.[plate.id] ?? plate.transform.yaw) * Math.PI) / 180;
  const dx = playerWorld.x - at.x;
  const dz = playerWorld.z - at.z;
  const lx = dx * Math.cos(yaw) + dz * Math.sin(yaw);
  const lz = -dx * Math.sin(yaw) + dz * Math.cos(yaw);
  return Math.abs(lx) <= halfW && Math.abs(lz) <= halfD;
}
