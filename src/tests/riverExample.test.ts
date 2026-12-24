import {exportExchange,importExchange} from "../domain/projectExchange";
import { it, expect } from "vitest";
import { createRiverExample } from "../domain/riverExample";
import {
  initialRun,
  step,
  advanceActions,
  type PlayEvent,
} from "../domain/puzzleEngine";
import { validateProject } from "../domain/projectValidation";
it("plays through the five rooms, allows backtracking and gates the exit on reading the report", () => {
  const p = createRiverExample();
  const check = validateProject(p);
  expect(check.issues.filter((i) => i.severity === "ERROR")).toEqual([]);
  expect(check.reachability.rooms).toHaveLength(5);
  let s = initialRun(p);
  const id = (name: string) => p.props.find((x) => x.name === name)!.id;
  const run = (e: PlayEvent, ok = true) => {
    const r = step(p, s, e);
    expect(r.ok, JSON.stringify(e) + r.message).toBe(ok);
    s = r.state;
    for (let i = 0; i < 60; i++) s = advanceActions(p, s, 50);
  };
  const open = (name: string) =>
    run({ type: "OpenContainer", targetId: id(name) });
  const pick = (name: string) =>
    run({ type: "PickUpItem", targetId: id(name) });
  const read = (name: string) => run({ type: "ReadClue", targetId: id(name) });
  const use = (name: string, key: string) =>
    run({ type: "UseItem", targetId: id(name), itemId: id(key) });
  const code = (i: number, answer: string, ok = true) =>
    run({ type: "SubmitAnswer", puzzleId: p.puzzles[i].id, answer }, ok);
  const room = (i: number) =>
    run({ type: "EnterRoom", targetId: p.rooms[i].id });
  read("值班日记");
  run({ type: "PickUpItem", targetId: id("地下档案室钥匙") }, false);
  open("办公桌抽屉");
  open("生锈铁盒");
  pick("旧录音带");
  pick("残缺河道地图");
  use("录音机 · 放入旧录音带", "旧录音带");
  read("录音文字稿");
  open("文件柜");
  code(1, "0417");
  open("备用钥匙保管箱");
  pick("地下档案室钥匙");
  use("地下档案室门", "地下档案室钥匙");
  open("地下档案室门");
  room(1);
  room(0);
  room(1);
  code(3, "247");
  open("巡查路线验证系统");
  room(2);
  run({ type: "ActivateMechanism", targetId: id("总电源开关") }, false);
  run({ type: "ReadClue", targetId: id("水位监测记录") }, false);
  open("维修工作台 · 第二层抽屉");
  pick("备用保险丝");
  use("配电箱 · 安装保险丝", "备用保险丝");
  run({ type: "ActivateMechanism", targetId: id("总电源开关") });
  read("水位监测记录");
  code(6, "2143");
  open("控制台储物格");
  pick("旧渡口照片");
  pick("渡口钥匙");
  use("渡口房门", "渡口钥匙");
  open("渡口房门");
  room(3);
  pick("旧船票");
  code(8, "0718");
  open("03号储物柜");
  read("刘明的私人日记");
  pick("暗门钥匙");
  run({ type: "Interact", targetId: id("渡口公告板") });
  use("秘密调查室暗门", "暗门钥匙");
  open("秘密调查室暗门");
  room(4);
  code(11, "2249", false);
  const q = p.puzzles[10];
  if (q.answerConfig.type !== "sequence") throw Error();
  run(
    {
      type: "SubmitSequence",
      puzzleId: q.id,
      ids: [...q.answerConfig.sequence].reverse(),
    },
    false,
  );
  run({ type: "SubmitSequence", puzzleId: q.id, ids: q.answerConfig.sequence });
  code(11, "2249");
  open("最终档案箱");
  run({ type: "OpenContainer", targetId: id("最终出口") }, false);
  read("关于周禾失踪事件的重新调查报告");
  open("最终出口");
  expect(s.completed).toBe(true);
});

it("preserves each clue image and its display area through both project formats", async () => {
 const project=createRiverExample();
 const clues=project.props.filter(p=>p.clueImage);
 expect(clues.map(p=>p.assetId)).toEqual(["map","waterRecord","photo","ticket"]);
 for (const format of ["json","zip"] as const) {
   const result=await exportExchange(project,{format});
   expect(result.manifest.missing).toEqual([]);
   const restored=importExchange(result.bytes,format).project;
   for(const clue of clues){
     const prop=restored.props.find(p=>p.id===clue.id);
     expect(prop?.clueImage).toBe(clue.clueImage);
     expect(prop?.clueFrame).toEqual(clue.clueFrame);
   }
 }
});
