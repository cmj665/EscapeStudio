import { clueFaceText, clueHasReadableContent } from "./clueExamine";
import type { Project, Prop, Puzzle } from "./types";
import type { RunState } from "./puzzleEngine";

export interface NotebookEntry {
  id: string;
  name: string;
  text: string;
  roomName: string;
}

export function notebookEntries(project: Project, state: RunState): NotebookEntry[] {
  const ids = [...new Set([...state.readIds, ...state.inventoryIds])];
  return ids.flatMap((id) => {
    const prop = project.props.find((item) => item.id === id);
    if (!prop || !clueHasReadableContent(prop)) return [];
    if (!state.readIds.includes(id) && !state.inventoryIds.includes(id)) return [];
    if (!state.readIds.includes(id)) return [];
    return [{
      id: prop.id,
      name: prop.name,
      text: notebookText(prop),
      roomName: project.rooms.find((room) => room.id === prop.roomId)?.name ?? "",
    }];
  });
}

function notebookText(prop: Prop) {
  const parts = [clueFaceText(prop, "front")];
  if (prop.clueBackText?.trim()) parts.push("背面：" + prop.clueBackText.trim());
  if (prop.clueInnerText?.trim()) parts.push("夹层：" + prop.clueInnerText.trim());
  return parts.filter(Boolean).join("\n");
}

export function puzzleHintList(puzzle: Puzzle) {
  const written = puzzle.hints.map((hint) => hint.trim()).filter(Boolean);
  if (written.length) return written;
  return [
    "先观察这个房间里已经读过的线索。",
    puzzle.description.trim() || "再检查与这道谜题相关的物件。",
    "如果仍然卡住，打开线索本核对已经发现的内容。",
  ];
}

export function nextPuzzleHint(puzzle: Puzzle, used: number) {
  const hints = puzzleHintList(puzzle);
  const level = Math.min(hints.length, Math.max(0, used) + 1);
  return { text: hints[level - 1], level, total: hints.length, exhausted: used >= hints.length };
}

export function hintTargetPuzzle(project: Project, state: RunState, focusId?: string) {
  const focused = focusId
    ? project.puzzles.find((puzzle) => puzzle.propId === focusId && !state.solvedIds.includes(puzzle.id))
    : undefined;
  if (focused) return focused;
  return (
    project.puzzles.find((puzzle) => puzzle.roomId === state.currentRoomId && !state.solvedIds.includes(puzzle.id)) ??
    project.puzzles.find((puzzle) => !state.solvedIds.includes(puzzle.id))
  );
}
