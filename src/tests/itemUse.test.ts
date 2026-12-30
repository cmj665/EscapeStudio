import { expect, it } from "vitest";
import { createProject } from "../domain/projects";
import { initialRun } from "../domain/puzzleEngine";
import { combineItemIds, findPairCombinePuzzle, heldItem, itemUseLabel } from "../domain/itemUse";

it("手持物品后，门锁提示改为使用该物品名称", () => {
  const project = createProject(true);
  const key = project.props.find((prop) => prop.name === "暗门钥匙")!;
  const door = project.props.find((prop) => prop.name === "隐藏暗门")!;
  const state = initialRun(project);
  expect(heldItem(project, state, key.id)).toBeUndefined();
  state.inventoryIds = [key.id];
  expect(heldItem(project, state, key.id)?.name).toBe("暗门钥匙");
  expect(itemUseLabel(project, door.id)).toBe("使用钥匙");
  expect(itemUseLabel(project, door.id, key.id)).toBe("使用暗门钥匙");
});

it("两件背包物品可以匹配当前未完成的双物品组合谜题", () => {
  const project = createProject(true);
  const fragment = project.props.find((prop) => prop.name === "实验记录碎片")!;
  const chip = project.props.find((prop) => prop.name === "实验芯片")!;
  const key = project.props.find((prop) => prop.name === "暗门钥匙")!;
  const state = initialRun(project);
  const puzzle = findPairCombinePuzzle(project, state, fragment.id, chip.id)!;
  expect(puzzle.name).toBe("实验记录组合");
  expect(findPairCombinePuzzle(project, state, fragment.id, key.id)).toBeUndefined();
  expect(combineItemIds(puzzle, chip.id, fragment.id)).toEqual([chip.id, fragment.id]);
  state.solvedIds = [puzzle.id];
  expect(findPairCombinePuzzle(project, state, fragment.id, chip.id)).toBeUndefined();
});
