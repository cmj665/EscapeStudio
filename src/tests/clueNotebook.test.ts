import { expect, it } from "vitest";
import { createProject } from "../domain/projects";
import { initialRun, step } from "../domain/puzzleEngine";
import { hintTargetPuzzle, nextPuzzleHint, notebookEntries, puzzleHintList } from "../domain/clueNotebook";

it("线索本只收录已经阅读过的线索，并带上背面和夹层内容", () => {
  const project = createProject(true);
  const diary = project.props.find((prop) => prop.assetId === "diary")!;
  const start = initialRun(project);
  expect(notebookEntries(project, start)).toEqual([]);
  const read = step(project, start, { type: "ReadClue", targetId: diary.id });
  const entries = notebookEntries(project, read.state);
  expect(entries).toHaveLength(1);
  expect(entries[0].name).toBe(diary.name);
  expect(entries[0].text).toContain("07");
  expect(entries[0].text).toContain("背面");
  expect(entries[0].text).toContain("夹层");
});

it("求助提示按由模糊到明确逐级给出，并优先对应当前关注的谜题", () => {
  const project = createProject(true);
  const safe = project.puzzles.find((puzzle) => puzzle.name === "第七封信保险箱")!;
  expect(puzzleHintList(safe)[0]).toContain("日记");
  expect(nextPuzzleHint(safe, 0).level).toBe(1);
  expect(nextPuzzleHint(safe, 1).text).not.toBe(nextPuzzleHint(safe, 0).text);
  expect(nextPuzzleHint(safe, 9).exhausted).toBe(true);
  const start = initialRun(project);
  expect(hintTargetPuzzle(project, start, safe.propId)?.id).toBe(safe.id);
});
