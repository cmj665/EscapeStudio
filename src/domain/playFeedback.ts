import type { Project, Room } from "./types";
import type { PlayEvent, RunState, StepResult } from "./puzzleEngine";

export type FeedbackKind = "success" | "fail" | "open" | "pickup" | "mechanism" | "unlock";

export function roomAmbience(project: Project, state: RunState, room: Room) {
  const base = Number.isFinite(room.ambienceLight) ? room.ambienceLight! : 1;
  const solved = project.puzzles.filter((puzzle) => puzzle.roomId === room.id && state.solvedIds.includes(puzzle.id)).length;
  const openedPassages = project.props.filter(
    (prop) =>
      prop.roomId === room.id &&
      ["secretDoor", "hiddenEntrance", "passage"].includes(prop.assetId) &&
      state.openedIds.includes(prop.id),
  ).length;
  return Math.min(1.7, Math.max(0.35, base + solved * 0.08 + openedPassages * 0.2));
}

export function corridorLight(opened: boolean) {
  return opened ? 1.35 : 0.4;
}

export function feedbackForResult(event: PlayEvent, result: StepResult, before: RunState): FeedbackKind | undefined {
  if (!result.ok) return "fail";
  if (result.state.solvedIds.length > before.solvedIds.length || event.type === "UseItem" || event.type === "SubmitAnswer")
    return "unlock";
  if (event.type === "OpenContainer" || event.type === "CloseContainer") return "open";
  if (event.type === "PickUpItem") return "pickup";
  if (event.type === "ActivateMechanism" || event.type === "MoveObject") return "mechanism";
  return undefined;
}

export function feedbackShake(kind: FeedbackKind) {
  return kind === "fail" ? 1 : kind === "mechanism" || kind === "open" ? 0.45 : 0.2;
}
