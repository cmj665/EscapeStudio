import type { Project, Puzzle } from "./types";
import type { RunState } from "./puzzleEngine";

export function heldItem(project: Project, state: RunState, itemId?: string) {
  if (!itemId || !state.inventoryIds.includes(itemId)) return undefined;
  return project.props.find((prop) => prop.id === itemId);
}

export function itemUseLabel(project: Project, targetId: string, itemId?: string) {
  const item = itemId ? project.props.find((prop) => prop.id === itemId) : undefined;
  const puzzle = project.puzzles.find((entry) => entry.propId === targetId && entry.answerConfig.type === "key");
  if (item) return `使用${item.name}`;
  return puzzle?.answerConfig.type === "key" && project.props.find((prop) => puzzle.answerConfig.type === "key" && prop.id === puzzle.answerConfig.keyId)?.assetId === "key"
    ? "使用钥匙"
    : "使用物品";
}

export function findPairCombinePuzzle(project: Project, state: RunState, firstId: string, secondId: string): Puzzle | undefined {
  if (firstId === secondId) return undefined;
  return project.puzzles.find((puzzle) => {
    if (puzzle.answerConfig.type !== "items" || state.solvedIds.includes(puzzle.id)) return false;
    const ids = puzzle.answerConfig.itemIds;
    return ids.length === 2 && ids.includes(firstId) && ids.includes(secondId);
  });
}

export function combineItemIds(puzzle: Puzzle, firstId: string, secondId: string) {
  if (puzzle.answerConfig.type !== "items") return [firstId, secondId];
  return puzzle.answerConfig.ordered ? puzzle.answerConfig.itemIds : [firstId, secondId];
}
