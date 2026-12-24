import mapImage from "../assets/river/map.png?inline";
import waterImage from "../assets/river/water.png?inline";
import ferryImage from "../assets/river/ferry.png?inline";
import { createProject, uid } from "./projects";
import { makeRoom, makeChapter, makeProp } from "./scene";
import type { Prop, Puzzle, Effect, FlowNode, Condition } from "./types";

export function createRiverExample() {
  const project = createProject();
  project.name = "河边的错误";
  Object.assign(project.settings, {
    summary:
      "临川镇河道管理站即将拆除。十二年前，周禾在暴雨中失踪。重新核对当晚的原始资料，找出调查记录中的矛盾。",
    background:
      "十二年前的一场暴雨中，周禾在临川镇失踪。河道管理站即将拆除，巡河员刘明留下了一批未经整理的原始资料。",
    plannedRooms: 5,
    area: 320,
    duration: 60,
    minPlayers: 1,
    maxPlayers: 4,
    notes:
      "创作者案情 · 2014年4月17日。20:50 站钟故障，慢33分钟。21:20 周禾与林舟来到旧渡口。21:43 周禾求救。21:48 刘明经北侧堤坝赶往旧渡口。22:05 救援抵达，未找到周禾。22:49 陈建国补录，站钟显示22:16。调查人员将补录时刻当作求救时刻，写入多份证词。周禾去向未知。",
  });
  project.story = {
    world: project.settings.summary,
    playerRole: "重新调查旧案的调查员",
    finalGoal: "还原事发经过，提交复查报告",
    npcRoles: "周禾、林舟、值班员陈建国、巡河员刘明、居民王秀兰",
  };
  const chapters = [
    ["河道管理站办公室", "被遗忘的档案", "找到地下档案室的备用钥匙", 10],
    ["地下档案室", "不可能的证词", "核对巡查路线", 12],
    ["旧河道控制室", "河水不会说谎", "恢复供电，核对监测记录", 15],
    ["废弃渡口", "最后的目击者", "寻找刘明留下的资料", 13],
    ["秘密调查室", "错误的十点十六分", "重建时间线并完成调查", 10],
  ] as const;
  project.rooms = chapters.map(([name, title, playerGoal, minutes], i) => {
    const chapter = makeChapter(project.id, i);
    const room = {
      ...makeRoom(project.id),
      name,
      width: 8,
      depth: 8,
      origin: { x: 0, z: -10 * i },
      spawn: { x: 4, y: 0, z: 6, yaw: 180 },
      chapterId: chapter.id,
      description: playerGoal,
    };
    Object.assign(chapter, {
      title,
      playerGoal,
      minutes,
      roomId: room.id,
      content: playerGoal,
      trigger: i ? "进入" + name : "开始",
    });
    project.chapters.push(chapter);
    return room;
  });
  project.entryRoomId = project.rooms[0].id;
  let index = 0;
  function prop(asset: string, name: string, x: number, z: number, y = 0) {
    const room = project.rooms[index];
    const item = makeProp(
      room.id,
      project.assets.find((a) => a.id === asset)!,
      x,
      z,
    );
    item.name = name;
    item.chapterId = room.chapterId;
    item.transform.position.y = y;
    item.movable = false;
    item.pickup = false;
    project.props.push(item);
    return item;
  }
  function attach(parent: Prop, item: Prop, x = 0, z = 0, slotId?: string) {
    item.parentId = parent.id;
    item.placementType = slotId ? "inside" : "surface";
    item.slotId = slotId;
    const slot = parent.storageSlots?.find((s) => s.id === slotId);
    item.transform.position = {
      x,
      y: slot?.position.y ?? parent.bounds.height,
      z,
    };
    return item;
  }
  function clue(
    name: string,
    content: string,
    x: number,
    z: number,
    y = 1.2,
    asset = "infoBoard",
  ) {
    const item = prop(asset, name, x, z, y);
    item.clueText = content;
    if (asset !== "infoBoard") item.bounds = { width: 0.46, height: 0.36, depth: 0.06 };
    item.collision = false;
    return item;
  }
  function paper(
    parent: Prop,
    name: string,
    content: string,
    x = 0,
    asset = "note",
    slot?: string,
  ) {
    const item = clue(name, content, 0, 0, 0, asset);
    item.bounds = { width: 0.25, height: 0.035, depth: 0.18 };
    return attach(parent, item, x, 0.04, slot);
  }
  function collect(item: Prop) {
    item.pickup = true;
    return item;
  }
  function key(parent: Prop, name: string, x = 0) {
    return collect(attach(parent, prop("key", name, 0, 0), x, 0.12, "main"));
  }
  function lock(
    target: Prop,
    answerConfig: Puzzle["answerConfig"],
    description: string,
    effects: Effect[],
    conditions?: Condition,
  ) {
    const puzzle: Puzzle = {
      id: uid(),
      name: target.name,
      roomId: target.roomId,
      propId: target.id,
      answerConfig,
      description,
      effects,
      conditions,
      hints: [],
      difficulty: "普通",
      estimatedMinutes: 3,
      rewards: [],
      successFeedback: target.name + " · 操作成功",
      failureFeedback: "验证失败，请重新核对证据。",
    };
    project.puzzles.push(puzzle);
    return puzzle;
  }
  const unlock = (item: Prop): Effect => ({
    type: "UnlockObject",
    targetId: item.id,
  });
  const solved = (q: Puzzle): Condition => ({
    type: "PuzzleSolved",
    targetId: q.id,
  });
  function code(
    item: Prop,
    answer: string,
    description: string,
    condition?: Condition,
  ) {
    item.initialState = "locked";
    item.lockType = "数字密码";
    const effects: Effect[] = [unlock(item)];
    if (item.targetRoomId)
      effects.push({ type: "UnlockRoom", targetId: item.targetRoomId });
    return lock(
      item,
      { type: "number", answer, length: answer.length },
      description,
      effects,
      condition,
    );
  }
  function use(
    item: Prop,
    tool: Prop,
    description: string,
    extra: Effect[] = [],
  ) {
    item.initialState = "locked";
    item.lockType = tool.assetId === "key" ? "钥匙" : "物品";
    const effects = [unlock(item), ...extra];
    if (item.targetRoomId)
      effects.push({ type: "UnlockRoom", targetId: item.targetRoomId });
    return lock(item, { type: "key", keyId: tool.id }, description, effects);
  }
  function door(name: string, asset = "door") {
    const item = prop(asset, name, 4, 0);
    item.placementType = "wall";
    item.wallMount = {
      side: "back",
      offset: 4,
      hinge: "left",
      swing: "in",
      maxAngle: 90,
    };
    item.bounds = { width: 1.4, height: 2.2, depth: 0.16 };
    if (project.rooms[index + 1]) {
      item.targetRoomId = project.rooms[index + 1].id;
      item.exitPosition = { x: 4, z: 8 };
    }
    return item;
  }
  const desk = prop("desk", "值班办公桌", 4, 3);
  paper(
    desk,
    "值班日记",
    `2014年4月17日　星期四

今天的雨比预报的还要大，设备也开始出现故障。

老刘提醒我，档案室的备用钥匙已经放进文件柜里的密码箱。

我总是记不住密码，所以还是用了今天的日期。

四位数字，月份在前，日期在后。`,
    -0.4,
    "diary",
  );
  const drawer = prop("drawer", "办公桌抽屉", 3.5, 3.5);
  drawer.bounds = { width: 0.9, height: 0.65, depth: 0.32 };
  const tin = attach(drawer, prop("box", "生锈铁盒", 0, 0), 0, 0, "main");
  tin.bounds = { width: 0.68, height: 0.3, depth: 0.26 };
  tin.storageSlots![0].bounds = { width: 0.64, height: 0.22, depth: 0.24 };
  const tape = collect(
    attach(tin, prop("fragment", "旧录音带", 0, 0), -0.22, 0, "main"),
  );
  collect(
    paper(
      tin,
      "残缺河道地图",
      "临川镇河道巡查图（残页）\n东侧入口往北通向堤坝。西侧支路被雨水浸透，终点已无法辨认。",
      0,
      "map",
      "main",
    ),
  ).bounds.width = 0.18;
  paper(
    tin,
    "刘的手写纸条",
    "如果你看到这些东西，说明管理站终于要拆掉了。\n\n请不要相信十点十六分。\n\n——刘",
    0.22,
    "note",
    "main",
  ).bounds.width = 0.18;
  const recorder = attach(
    desk,
    prop("labDevice", "录音机 · 放入旧录音带", 0, 0),
    0.38,
  );
  recorder.bounds = { width: 0.48, height: 0.32, depth: 0.32 };
  const transcript = clue(
    "录音文字稿",
    `滋……滋……

「值班室吗？我是周禾……我在旧渡口附近。」
「河水已经到了红色标尺的第二格……」

远处传来一次警铃声。

「有人吗？你们能听见吗？」
滋……`,
    5.15,
    3,
    1,
  );
  transcript.hidden = true;
  use(recorder, tape, "放入旧录音带", [
    { type: "RevealObject", targetId: transcript.id },
  ]).successFeedback = "录音已播放，请查看录音机旁的文字稿。";
  prop("clock", "墙上时钟 · 22:16", 2, 0.08, 1.65);
  clue(
    "维修标签",
    "时钟停在晚上10:16。\n「线路异常，时间可能不准确，等待检修。」",
    2,
    0.08,
    1.1,
  );
  const cabinet = prop("cabinet", "文件柜", 6.5, 2);
  const safe = attach(
    cabinet,
    prop("safe", "备用钥匙保管箱", 0, 0),
    0,
    0,
    "upper",
  );
  safe.bounds = { width: 0.68, height: 0.42, depth: 0.38 };
  safe.storageSlots![0].position.y = 0.2;
  code(safe, "0417", "请输入四位数字密码。");
  use(door("地下档案室门"), key(safe, "地下档案室钥匙"), "使用备用钥匙");

  index = 1;
  const archive = prop("table", "中央档案桌", 4, 4);
  paper(
    archive,
    "官方调查档案",
    `临川镇失踪事件调查记录 · 已结案
案件编号：2014-0417
失踪人员：周禾
记录时间：22:16
事件地点：西侧河岸
官方巡查路线：东侧入口 → 西侧仓库 → 新码头
调查结果：疑似意外落水。
备注：相关人员证词时间一致，现场未发现其他异常。`,
    0,
    "book",
  );
  const testimony = (
    name: string,
    witness: string,
    content: string,
    x: number,
    z: number,
  ) => {
    const file = prop("cabinet", name + "档案柜", x, z);
    paper(
      file,
      name + "证词",
      "证人：" + witness + "\n记录时间：22:16\n\n" + content,
      0,
      "letter",
      "upper",
    );
  };
  testimony(
    "值班员",
    "陈建国",
    "「听到求救后，我立即联系了巡河员老刘。我记得他是从东侧入口出去的。具体时间我记不清了，后来是调查人员告诉我时间的。」",
    1.4,
    3,
  );
  testimony(
    "巡河员",
    "刘明",
    "「暴雨冲坏了通往西侧仓库的小路，所以我没有经过仓库。」\n\n「我从东侧入口出去，然后沿北侧堤坝向旧渡口走。到堤坝时，我看了一眼自己的手表，是21:48。」\n\n「他们为什么说我十点十六分才出去？」",
    6.6,
    3,
  );
  const shelf = prop("shelf", "书架", 1.4, 5.6);
  const resident = paper(
    shelf,
    "居民证词",
    "证人：王秀兰\n记录时间：22:16\n\n「我住在北侧堤坝附近，确实看见老刘从我家门口跑过去。」\n\n「新码头那天早就封了，他应该是去旧渡口找人。」",
    0,
    "letter",
  );
  resident.transform.position = { x: 0, y: 1.15, z: 0.2 };
  const map = clue(
    "临川镇河道巡查示意图",
    "每个地点都有唯一的巡查编号。\n\n北侧堤坝 ④ ─── 旧渡口 ⑦\n        │\n东侧入口 ② ─── 西侧仓库 ⑤ ─── 新码头 ⑨",
    1.8,
    0.08,
    1.2,
    "map",
  );
  map.bounds.width = 1.4;
  map.clueImage = mapImage;
  const route =
    "控制室禁止无关人员进入。\n巡查人员请按照实际巡查路线，依次输入经过的三个地点编号。\n起点 → 中途经过地点 → 终点";
  clue("巡查路线记录板", route, 6, 0.08);
  code(
    door("巡查路线验证系统"),
    "247",
    route +
      "\n\n2 · 东侧入口　4 · 北侧堤坝　7 · 旧渡口\n5 · 西侧仓库　9 · 新码头",
  );
  index = 2;
  const bench = prop("drawerDesk", "维修工作台 · 第二层抽屉", 1.5, 4);
  const fuse = collect(
    attach(bench, prop("fragment", "备用保险丝", 0, 0), 0, 0.2, "lower"),
  );
  const box = prop("labDevice", "配电箱 · 安装保险丝", 1.2, 1.2);
  clue(
    "维修便签",
    "控制台无法启动。\n检查发现配电箱缺少一枚保险丝。\n备用保险丝放在维修工作台第二层抽屉里。\n安装完成后，打开总电源。",
    1.2,
    1.55,
    1.25,
  );
  const installed = use(box, fuse, "将保险丝装入配电箱", [
    { type: "ConsumeItem", targetId: fuse.id },
  ]);
  const power = prop("lever", "总电源开关", 2.2, 1.2, 0.65);
  const consoleDesk = prop("desk", "水位监测控制台", 5.8, 3);
  const data = paper(
    consoleDesk,
    "水位监测记录",
    `河道水位监测系统 · 已供电
2014年4月17日 · 独立监测设备时间

时间      水位    标尺             警铃
21:00    1.4m    正常             无
21:15    1.7m    正常             无
21:31    2.0m    红色第一格    无
21:43    2.4m    红色第二格    一次
21:56    2.8m    红色第三格    两次
22:05    3.1m    超过红线       持续`,
    -0.38,
    "waterRecord",
  );
  data.bounds = { ...project.assets.find(a => a.id === data.assetId)!.defaultBounds };
  data.clueImage = waterImage;
  data.clueFrame = { left: 98, top: 433, width: 770, height: 554, sourceWidth: 1054 };
  data.hidden = true;
  const powered = lock(
    power,
    { type: "mechanism", mode: "ALL", mechanismIds: [power.id] },
    "安装保险丝后拉下开关。",
    [{ type: "RevealObject", targetId: data.id }],
    solved(installed),
  );
  powered.successFeedback = "已供电，控制台可查询水位记录。";
  attach(consoleDesk, prop("ornament", "河道模型", 0, 0), 0.38);
  clue(
    "时钟维修报告",
    `设备故障与维修记录
日期：2014年4月17日
设备：管理站机械时钟
故障发生时刻：20:50
故障原因：电路异常导致时钟控制器重置。

独立监测设备时间 20:50
管理站时钟时间 20:17

故障发生后，站内时钟持续存在固定时间偏差，尚未校准。
水位监测设备使用独立时钟，不受本次故障影响。`,
    6,
    0.08,
    1.2,
    "letter",
  );
  const compartment = prop("safe", "控制台储物格", 5.8, 3.55);
  compartment.bounds = { width: 0.7, height: 0.65, depth: 0.34 };
  const tag =
    "此储物格用于保存当晚调查人员收集的物证。\n老刘将密码改为求救信号发生的真实时刻。\n密码格式：24小时制，四位数字。";
  clue("储物格标签", tag, 6.6, 3.4, 0.85);
  code(compartment, "2143", tag);
  const photo = collect(
    paper(
      compartment,
      "旧渡口照片",
      `正面 · 十二年前的旧渡口。木栈桥尽头停着一艘渡轮，雨水漫过了最下面的台阶。

背面 · 手写文字
周禾和林舟最后出现的地方。
我把剩下的资料放进了03号储物柜。
她那天留下的船票，是打开柜子的唯一线索。
——老刘`,
      -0.15,
      "photo",
      "main",
    ),
  );
  photo.clueImage = ferryImage;
  photo.clueFrame = { left: 70, top: 62, width: 736, height: 415, sourceWidth: 871 };
  use(door("渡口房门"), key(compartment, "渡口钥匙", 0.17), "使用渡口钥匙");

  index = 3;
  const seat = prop("table", "渡口长椅", 5.7, 5);
  seat.bounds = { width: 1.8, height: 0.5, depth: 0.55 };
  const ticket = collect(
    paper(
      seat,
      "旧船票",
      `临川渡口 · LINCHUAN FERRY
乘客姓名　周禾
日期　2014-04-17
计划开船时间　21:30
船票编号　0718

因暴雨停航 · 未核销`,
      0,
      "ticket",
    ),
  );
  ticket.clueImage = ferryImage;
  ticket.clueFrame = { left: 54, top: 824, width: 768, height: 258, sourceWidth: 871 };
  ticket.transform.position = { x: 0, y: 0.03, z: 0.32 };
  const counter = prop("desk", "废弃售票台", 1.5, 4);
  paper(
    counter,
    "储物柜管理登记表",
    `旧渡口储物柜使用记录
编号　使用人　密码设置方式
01　售票员　管理密码
02　王师傅　个人密码
03　刘明　遗留船票的四位编号
备注：03号柜暂时封存，禁止清理。`,
  );
  for (const i of [1, 2])
    prop("storageCabinet", "0" + i + "号储物柜", i * 1.5, 1.5).initialState =
      "locked";
  const locker = prop("storageCabinet", "03号储物柜", 6.5, 1.5);
  code(locker, "0718", "请输入四位数字密码。");
  paper(
    locker,
    "刘明的私人日记",
    `2014年4月18日

昨天晚上九点二十左右，我在渡口见到了周禾和林舟。
他们原本打算乘船离开，但暴雨让渡轮提前停航了。
林舟随后离开了渡口，周禾却留了下来。

后来我听见求救声。
我没有走调查记录上写的那条路。西边的小路已经被雨水冲坏，我只能从北侧堤坝绕过去。
到堤坝时，我的手表显示九点四十八分。
等我赶到渡口，周禾已经不见了。
救援人员随后赶到。

可他们来调查的时候，却认定求救发生在十点十六分。
我告诉过他们时钟出了故障，却没有人认真核对。
我不知道周禾去了哪里。但我知道，那份调查记录是错的。`,
    -0.26,
    "diary",
    "upper",
  );
  paper(
    locker,
    "救援到达登记表",
    `救援队车辆行程记录
日期：2014年4月17日
目的地：旧渡口
实际到达时间：22:05
时间来源：车辆独立计时设备
现场情况：未发现失踪人员，持续搜索。`,
    0.26,
    "letter",
    "upper",
  );
  paper(
    locker,
    "隐藏房间纸条",
    "如果有人愿意重新调查这件事，就去公告板后面的房间。\n我把所有原始资料都保存了下来。\n那里有最后的答案。",
    -0.26,
    "note",
    "lower",
  );
  const hiddenKey = key(locker, "暗门钥匙", 0.26);
  hiddenKey.slotId = "lower";
  hiddenKey.transform.position.y = locker.storageSlots![1].position.y;
  const secret = door("秘密调查室暗门", "secretDoor");
  const notice = prop("painting", "渡口公告板", 4, 0.24, 0.1);
  notice.bounds = { width: 1.6, height: 2.1, depth: 0.12 };
  notice.coveredPropId = secret.id;
  notice.collision = false;
  use(secret, hiddenKey, "用暗门钥匙打开调查室");

  index = 4;
  const table = prop("desk", "调查桌", 4, 4);
  const records = prop("drawer", "调查桌抽屉", 4, 4.5);
  paper(
    records,
    "原始值班登记表",
    `河道管理站 · 原始值班登记表
日期：2014年4月17日
记录事项：补录当晚求救事件
登记时刻（站内时钟）：22:16
登记人：陈建国

备注：
本条记录系救援人员抵达后补填，非实际接警时间。此前因现场情况混乱，未能及时登记。`,
    0,
    "letter",
    "main",
  );
  const note =
    "我花了十二年才明白，当初真正的错误是什么。\n\n既然我们已经知道站内时钟存在误差，就应该重新计算那份登记表真正的填写时间。\n\n最后的档案密码，就是值班员填写那份错误记录时的真实时间。\n四位数字，24小时制。";
  paper(table, "调查员笔记", note, 0, "diary");
  const board = prop("painting", "事件时间线展示板", 2, 0.15, 0.8);
  board.bounds = { width: 2.4, height: 1.4, depth: 0.1 };
  board.explorable = true;
  const cards = [
    "管理站设备发生故障",
    "周禾与林舟来到渡口",
    "周禾发出求救信号",
    "巡河员抵达北侧堤坝",
    "救援人员抵达旧渡口",
    "值班员补录事件记录",
  ].map((name, i) => {
    const position = [4, 1, 5, 3, 0, 2].indexOf(i);
    const card = attach(
      board,
      prop("button", name, 0, 0),
      ((position % 3) - 1) * 0.7,
      0.08,
    );
    card.transform.position.y = position < 3 ? 0.95 : 0.45;
    card.bounds = { width: 0.48, height: 0.28, depth: 0.05 };
    return card;
  });
  const timeline = lock(
    board,
    {
      type: "sequence",
      presentation: "cards",
      options: [4, 1, 5, 3, 0, 2].map((i) => ({
        id: cards[i].id,
        label: cards[i].name,
      })),
      sequence: cards.map((c) => c.id),
      resetOnError: true,
    },
    "请按照真实发生的先后顺序选择事件。",
    [{ type: "ShowMessage", message: "时间线已还原" }],
  );
  timeline.successFeedback = "时间线已还原，可以核对最终档案箱。";
  const final = prop("safe", "最终档案箱", 2, 0.75);
  code(final, "2249", note, solved(timeline));
  const report = paper(
    final,
    "关于周禾失踪事件的重新调查报告",
    `原案件编号：2014-0417

经重新核对水位监测记录、巡查路线、证人证词及设备维修记录，确认：

一、周禾实际发出求救信号的时间为21:43，而非原档案中记载的22:16。

二、巡河员刘明经过北侧堤坝前往旧渡口，与官方档案所记载的路线不符。

三、救援人员于22:05抵达旧渡口。

四、原始接警记录于真实时间22:49补录，因站内时钟存在33分钟误差，被登记为22:16。

五、现有证据不足以证明周禾确实意外落水，原调查结论应当重新审查。

我们用十二年的时间寻找一个撒谎的人，却忘了先确认，我们相信的时间究竟对不对。

调查完成 · 最终出口已解锁`,
    0,
    "book",
    "main",
  );
  const exit = door("最终出口");
  exit.initialState = "locked";
  const node = (
    type: FlowNode["type"],
    entityId?: string,
    condition?: Condition,
    effects?: Effect[],
  ) => {
    const n: FlowNode = {
      id: uid(),
      projectId: project.id,
      type,
      entityId,
      condition,
      effects,
      gate: "ALL",
      position: {
        x: 80 + (project.nodes.length % 4) * 300,
        y: 80 + Math.floor(project.nodes.length / 4) * 160,
      },
    };
    project.nodes.push(n);
    return n;
  };
  const start = node("start");
  const edge = (from: FlowNode, to: FlowNode, kind: "hint" | "trigger") =>
    project.edges.push({ id: uid(), source: from.id, target: to.id, kind });
  let previous = start;
  for (const puzzle of project.puzzles) {
    const current = node("puzzle", puzzle.id);
    edge(previous, current, "hint");
    previous = current;
  }
  const reveal = node(
    "action",
    undefined,
    { type: "ItemDiscovered", targetId: notice.id },
    [{ type: "HideObject", targetId: notice.id }],
  );
  edge(start, reveal, "trigger");
  const release = node(
    "action",
    undefined,
    { type: "ClueRead", targetId: report.id },
    [unlock(exit)],
  );
  edge(previous, release, "trigger");
  edge(
    release,
    node("end", undefined, { type: "ObjectOpened", targetId: exit.id }, [
      { type: "CompleteGame" },
    ]),
    "trigger",
  );
  return project;
}
