import type { Asset, Chapter, Project, Prop, Room, Puzzle, FlowNode, FlowEdge } from "./types";
import { uid } from "./projects";
import {puzzleReferences} from './logic';
const assetPurpose: Record<string, string> = {
  desk: "可在桌面放置线索",
  table: "可在桌面摆放物品",
  shelf: "可存放线索并遮挡入口",
  cabinet: "分层存放物品",
  storageCabinet: "分层存放物品",
  wardrobe: "可嵌套盒子的储物家具",
  drawer: "可锁定的内部容器",
  drawerDesk: "桌面与抽屉组合",
  safe: "可锁定并存放关键物品",
  chest: "可锁定的宝箱容器",
  box: "可嵌套的储物盒",
  fileBox: "可存放纸条与照片",
  key: "可拾取并关联锁具",
  diary: "可阅读的剧情线索",
  letter: "可阅读的剧情线索",
  photo: "可隐藏的视觉线索",
  painting: "可遮挡隐藏物品",
  rug: "可遮挡地面线索",
  door: "连接房间的门",
  secretDoor: "可设置隐藏与开启条件的门",
  passage: "连接房间的隐藏通道",
  button: "触发关联组件的机关",
  rotary: "旋转触发机关",
};
export const assets: Asset[] = [
  ["desk", "书桌", "家具", 1.4, 0.75, 0.7, "▤"],
  ["chair", "椅子", "家具", 0.55, 0.85, 0.55, "▥"],
  ["shelf", "书架", "家具", 1.2, 2, 0.4, "▥"],
  ["cabinet", "档案柜", "家具", 1.1, 1.8, 0.55, "▤"],
  ["bed", "床", "家具", 2, 0.6, 1.4, "▰"],
  ["safe", "保险箱", "机关", 0.7, 0.8, 0.7, "▣"],
  ["lock", "密码锁", "机关", 0.25, 0.25, 0.15, "◇"],
  ["drawer", "上锁抽屉", "机关", 0.8, 0.6, 0.5, "▤"],
  ["chest", "宝箱", "机关", 0.8, 0.6, 0.6, "▣"],
  ["diary", "日记", "线索", 0.28, 0.04, 0.2, "▤"],
  ["letter", "信件", "线索", 0.25, 0.02, 0.16, "▱"],
  ["key", "钥匙", "线索", 0.16, 0.03, 0.07, "⚿"],
  ["photo", "照片", "线索", 0.2, 0.01, 0.15, "▧"],
  ["book", "书籍", "线索", 0.22, 0.04, 0.16, "▤"],
  ["door", "普通门", "建筑组件", 0.9, 2, 0.15, "▥"],
  ["window", "窗户", "建筑组件", 1.2, 1, 0.12, "▧"],
  ["painting", "挂画", "装饰", 0.8, 0.6, 0.08, "▧"],
  ["lamp", "台灯", "装饰", 0.25, 0.45, 0.25, "✧"],
  ["rug", "地毯", "装饰", 1.5, 0.02, 1, "▱"],
  ["wall", "墙体", "建筑组件", 2, 2.8, 0.18, "▰"],
  ["table", "桌子", "家具", 1.3, 0.75, 0.8, "▤"],
  ["partition", "隔断", "建筑组件", 1.5, 2.4, 0.12, "▯"],
  ["secretDoor", "暗门", "建筑组件", 0.9, 2, 0.18, "◧"],
  ["hiddenEntrance", "隐藏入口", "建筑组件", 0.9, 2, 0.18, "◇"],
  ["passage", "密道", "建筑组件", 1, 2.2, 0.8, "▱"],
  ["corridor", "连接通道", "建筑组件", 1.2, 2.4, 1, "↔"],
  ["stairs", "楼梯", "建筑组件", 1.5, 1.2, 2, "≋"],
  ["wardrobe", "衣柜", "家具", 1.2, 2, 0.6, "▤"],
  ["sofa", "沙发", "家具", 1.8, 0.85, 0.8, "▰"],
  ["button", "按钮", "机关", 0.25, 0.2, 0.15, "●"],
  ["lever", "拉杆", "机关", 0.3, 0.65, 0.3, "╱"],
  ["pressurePlate", "压力感应板", "机关", 0.8, 0.04, 0.8, "▣"],
  ["map", "地图", "线索", 0.4, 0.02, 0.3, "▧"],
  ["infoBoard", "信息板", "线索", 0.7, 0.7, 0.05, "▣"],
  ["waterRecord", "水位监测记录", "线索", 0.6, 0.6, 0.05, "▥"],
  ["ticket", "船票", "线索", 0.2, 0.01, 0.09, "▭"],
  ["note", "纸条", "线索", 0.18, 0.01, 0.12, "▱"],
  ["plant", "盆栽", "装饰", 0.4, 0.7, 0.4, "♣"],
  ["clock", "时钟", "装饰", 0.4, 0.4, 0.1, "◷"],
  ["storageCabinet", "储物柜", "家具", 1.2, 1.8, 0.6, "▤"],
  ["nightstand", "床头柜", "家具", 0.55, 0.6, 0.45, "▤"],
  ["drawerDesk", "带抽屉的书桌", "家具", 1.5, 0.75, 0.75, "▤"],
  ["box", "储物盒", "家具", 0.45, 0.3, 0.35, "▣"],
  ["rotary", "旋转机关", "机关", 0.5, 0.5, 0.5, "◉"],
  ["codeCard", "密码卡片", "线索", 0.15, 0.01, 0.1, "▧"],
  ["fragment", "碎片", "线索", 0.15, 0.02, 0.12, "◇"],
  ["chandelier", "吊灯", "装饰", 0.65, 0.55, 0.65, "✧"],
  ["mirror", "镜子", "装饰", 0.7, 1.2, 0.08, "▧"],
  ["ornament", "装饰摆件", "装饰", 0.3, 0.4, 0.3, "♢"],
  ["undergroundEntrance", "地下入口", "建筑组件", 1, 0.15, 1, "▣"],
  ["fileBox", "文件盒", "家具", 0.42, 0.3, 0.32, "▣"],
  ["labDevice", "实验设备", "机关", 0.8, 1.2, 0.7, "◎"],
].map(([id, name, category, w, h, d, preview]) => ({
  id: String(id),
  name: String(name),
  category: String(category),
  defaultBounds: { width: Number(w), height: Number(h), depth: Number(d) },
  preview: String(preview),
  fallbackGeometry: String(id),
  interaction: ["机关", "线索", "建筑", "建筑组件"].includes(String(category))
    ? "inspect"
    : "none",
  collision: !["线索", "装饰"].includes(String(category)) && String(id) !== "pressurePlate",
  puzzleCapable: ["机关", "建筑", "建筑组件"].includes(String(category)),
  description:
    assetPurpose[String(id)] ??
    (
      {
        家具: "用于布置房间并配置空间属性",
        机关: "可关联机关事件或谜题",
        线索: "可阅读、拾取或隐藏",
        装饰: "可布置氛围或遮挡线索",
        建筑组件: "用于构建或连接房间",
      } as Record<string, string>
    )[String(category)] ??
    "可配置的空间组件",
  canContain: [
    "cabinet",
    "wardrobe",
    "storageCabinet",
    "drawer",
    "drawerDesk",
    "nightstand",
    "safe",
    "chest",
    "box",
    "fileBox",
    "shelf",
  ].includes(String(id)),
  canSupport: [
    "desk",
    "table",
    "shelf",
    "cabinet",
    "storageCabinet",
    "drawerDesk",
    "nightstand",
    "safe",
    "chest",
    "box",
    "fileBox",
  ].includes(String(id)),
  canCover: ["painting", "rug", "shelf", "wardrobe", "cabinet"].includes(
    String(id),
  ),
  defaultSlots: [
    "cabinet",
    "wardrobe",
    "storageCabinet",
    "drawerDesk",
    "shelf",
  ].includes(String(id))
    ? [
        {
          id: "upper",
          name: "上层 / 第一抽屉",
          position: { x: 0, y: Number(h) * 0.68, z: 0 },
          bounds: {
            width: Number(w) * 0.8,
            height: Number(h) * 0.25,
            depth: Number(d) * 0.7,
          },
          capacity: 5,
          initialState: "closed" as const,
          allowNested: true,
          allowPickup: true,
        },
        {
          id: "lower",
          name: "下层 / 第二抽屉",
          position: { x: 0, y: Number(h) * 0.28, z: 0 },
          bounds: {
            width: Number(w) * 0.8,
            height: Number(h) * 0.25,
            depth: Number(d) * 0.7,
          },
          capacity: 5,
          initialState: "closed" as const,
          allowNested: true,
          allowPickup: true,
        },
      ]
    : ["safe", "chest", "box", "fileBox", "drawer", "nightstand"].includes(
          String(id),
        )
      ? [
          {
            id: "main",
            name: "内部空间",
            position: { x: 0, y: Number(h) * 0.4, z: 0 },
            bounds: {
              width: Number(w) * 0.85,
              height: Number(h) * 0.6,
              depth: Number(d) * 0.85,
            },
            capacity: 6,
            initialState: "closed" as const,
            initialLocked: String(id) === "safe",
            allowNested: true,
            allowPickup: true,
          },
        ]
      : undefined,
  license: "程序化原创",
  source: "Escape Studio",
}));
export const templates = [
  ["侦探书房", 7, 6, "书房"],
  ["秘密档案室", 8, 6, "档案室"],
  ["地下实验室", 9, 7, "实验室"],
  ["废弃仓库", 10, 8, "仓库"],
  ["自定义房间", 6, 6, "通用"],
] as const;
export function makeRoom(projectId: string, index = 4): Room {
  const [name, width, depth, roomType] = templates[index];
  return {
    id: uid(),
    projectId,
    name,
    description: "",
    roomType,
    width,
    depth,
    height: 2.8,
    spawn: {
      x: Math.min(1.2, width / 2),
      y: 0,
      z: Math.min(1.2, depth / 2),
      yaw: 0,
    },
    floorMaterialId: "stone",
    wallMaterialId: "plaster",
    origin: { x: 0, z: 0 },
  };
}
export function makeProp(
  roomId: string,
  asset: Asset,
  x: number,
  z: number,
): Prop {
  return {
    id: uid(),
    roomId,
    assetId: asset.id,
    type: asset.category,
    name: asset.name,
    transform: {
      position: { x, y: 0, z },
      yaw: 0,
      scale: { x: 1, y: 1, z: 1 },
    },
    bounds: { ...asset.defaultBounds },
    placementType: "floor",
    description: "",
    visible: true,
    explorable: asset.interaction === "inspect",
    clueText: "",
    grantedItemIds: [],
    interactive: asset.interaction === "inspect",
    pickup: asset.geometry?.pickup ?? asset.category === "线索",
    collision: asset.collision,
    initialState:
      asset.id === "door" ? "关闭" : asset.id === "safe" ? "锁定" : "默认",
    storageSlots: asset.defaultSlots
      ? structuredClone(asset.defaultSlots)
      : undefined,
    hidden: ["secretDoor", "hiddenEntrance", "passage"].includes(asset.id),
    movable: asset.id === "shelf",
    lockType: asset.id === "safe" ? "数字密码" : "无",
    openCondition: "",
    triggerEvent: "",
    triggerMode: asset.category === "机关" ? "点击" : "无",
    bidirectional: ["door", "secretDoor", "passage", "corridor"].includes(
      asset.id,
    ),
    keyAppearance: asset.id === "key" ? "铜制" : "",
    readable: [
      "diary",
      "letter",
      "book",
      "photo",
      "map",
      "waterRecord",
      "infoBoard",
      "ticket",
      "note",
      "codeCard",
    ].includes(asset.id),
  };
}
export function makeChapter(projectId: string, order: number): Chapter {
  return {
    id: uid(),
    projectId,
    title: `第 ${order + 1} 章`,
    content: "",
    playerGoal: "",
    order,
    trigger: order === 0 ? "开始" : "手动/待配置",
    minutes: 5,
  };
}
export function normalizeProject(p: Project): Project {
  return {
    ...p,
    story: p.story ?? {
      world: "",
      playerRole: "",
      finalGoal: "",
      npcRoles: "",
    },
    assets: [
      ...assets.map(base => ({...base,...p.assets?.find(saved=>saved.id===base.id)})),
      ...(p.assets ?? []).filter((a) => !assets.some((b) => b.id === a.id)),
    ],
    rooms: p.rooms.map((r, i) => ({
      ...r,
      origin: r.origin ?? { x: (i % 3) * 12, z: Math.floor(i / 3) * 11 },
      description: r.description ?? "",
      roomType: r.roomType ?? "通用",
      wallMaterialId: r.wallMaterialId ?? "plaster",
    })),
    props: p.props.map((x) => {
      const asset = p.assets?.find(a => a.id === x.assetId) ?? assets.find(a => a.id === x.assetId);
      const parentId = x.parentId ?? x.containedInPropId ?? x.supportPropId;
      const parent = parentId
        ? p.props.find((q) => q.id === parentId)
        : undefined;
      const legacyParent =
        !x.parentId && parent && parent.roomId === x.roomId
          ? parent
          : undefined;
      const angle = legacyParent
        ? (legacyParent.transform.yaw * Math.PI) / 180
        : 0;
      const dx = legacyParent
        ? x.transform.position.x - legacyParent.transform.position.x
        : 0;
      const dz = legacyParent
        ? x.transform.position.z - legacyParent.transform.position.z
        : 0;
      const legacyMode = legacyParent
        ? x.containedInPropId
          ? "inside"
          : "surface"
        : undefined;
      const defaultSlot = asset?.defaultSlots;
      const parentSlot = assets.find((a) => a.id === legacyParent?.assetId)
        ?.defaultSlots?.[0];
      return {
        ...x,
        parentId: x.parentId ?? legacyParent?.id,
        supportPropId: legacyParent ? undefined : x.supportPropId,
        containedInPropId: legacyParent ? undefined : x.containedInPropId,
        slotId:
          x.slotId ?? (legacyMode === "inside" ? parentSlot?.id : undefined),
        placementType: legacyMode ?? x.placementType,
        transform: legacyParent
          ? {
              ...x.transform,
              position: {
                x: dx * Math.cos(angle) + dz * Math.sin(angle),
                y: x.transform.position.y - legacyParent.transform.position.y,
                z: -dx * Math.sin(angle) + dz * Math.cos(angle),
              },
              yaw: x.transform.yaw - legacyParent.transform.yaw,
            }
          : x.transform,
        storageSlots: (
          x.storageSlots ??
          (defaultSlot ? structuredClone(defaultSlot) : undefined)
        )?.map((slot) =>
          slot.initialState === "locked"
            ? { ...slot, initialState: "closed" as const, initialLocked: true }
            : slot,
        ),
        interactive: x.interactive ?? x.explorable,
        pickup: x.pickup ?? false,
        collision: x.assetId === "pressurePlate" ? false : (x.collision ?? true),
        initialState: x.initialState ?? "默认",
      };
    }),
    chapters: p.chapters.map((c) => ({
      ...c,
      minutes: c.minutes ?? 5,
      trigger: c.trigger ?? "开始",
    })),
  };
}
export function exampleProject(p: Project): Project {
  const rooms = templates.slice(0, 3).map((_, i) => ({
    ...makeRoom(p.id, i),
    origin: [
      { x: 0, z: 0 },
      { x: 9, z: 0 },
      { x: 9, z: 9 },
    ][i],
  }));
  // Keep the laboratory entrance lane clear of the table placed near its center.
  rooms[2].spawn.x=.7;
  rooms[1].ambienceLight = 0.78;
  const chapters = [
    "序章：神秘来信",
    "第一幕：侦探书房",
    "第二幕：秘密档案",
    "终章：地下实验室",
  ].map((title, i) => ({
    ...makeChapter(p.id, i),
    title,
    content: [
      "你收到一封没有署名的信。",
      "侦探留下的线索散落在书房。",
      "档案室隐藏着实验记录。",
      "真相沉睡在地下实验室。",
    ][i],
    playerGoal: [
      "寻找侦探",
      "搜集两段数字",
      "找到实验室入口",
      "揭开最后的真相",
    ][i],
    roomId: rooms[Math.min(i, 2)].id,
  }));
  rooms.forEach((r, i) => (r.chapterId = chapters[Math.min(i + 1, 3)].id));
  const specs: [number, string, number, number, string?, string?][] = [
    [0, "desk", 2, 2],
    [0, "shelf", 5.5, 1],
    [0, "diary", 2, 3, "07"],
    [0, "painting", 5, 4, "16"],
    [0, "safe", 4, 2],
    [0, "key", 3, 4],
    [0, "door", 6.3, 3, undefined, rooms[1].id],
    [1, "cabinet", 2, 2],
    [1, "letter", 3, 3, "ORION"],
    [2, "lamp", 3, 3],
    [2, "chest", 5, 4],
  ];
  const props: Prop[] = specs.map(([i, id, x, z, clue, target]) => {
    const a = assets.find((a) => a.id === id)!;
    return {
      ...makeProp(rooms[i].id, a, x, z),
      clueText: clue ?? "",
      targetRoomId: target,
      chapterId: rooms[i].chapterId,
    };
  });
  const desk = props.find((x) => x.assetId === "desk")!,
    safe = props.find((x) => x.assetId === "safe")!,
    cabinet = props.find((x) => x.assetId === "cabinet")!;
  const diary = props.find((x) => x.assetId === "diary")!,
    key = props.find((x) => x.assetId === "key")!,
    letter = props.find((x) => x.assetId === "letter")!;
  diary.parentId = desk.id;
  diary.placementType = "surface";
  diary.transform.position = { x: 0, y: desk.bounds.height, z: 0 };
  diary.clueBackText = "背面写着：后两位数字藏在挂画后面。";
  diary.clueInnerText = "夹层便条：先读正面，再核对挂画上的数字。";
  const studyCabinet = makeProp(
    rooms[0].id,
    assets.find((a) => a.id === "storageCabinet")!,
    1,
    4,
  );
  studyCabinet.name = "木质储物柜";
  studyCabinet.chapterId = chapters[1].id;
  props.push(studyCabinet);
  key.name = "铜钥匙";
  key.parentId = studyCabinet.id;
  key.slotId = "upper";
  key.placementType = "inside";
  key.transform.position = { ...studyCabinet.storageSlots![0].position };
  letter.parentId = cabinet.id;
  letter.slotId = "upper";
  letter.placementType = "inside";
  letter.transform.position = { ...cabinet.storageSlots![0].position };
  const secondDiary = makeProp(
    rooms[0].id,
    assets.find((a) => a.id === "diary")!,
    3.25,
    4.5,
  );
  secondDiary.name = "备用侦探笔记";
  secondDiary.chapterId = chapters[1].id;
  props.push(secondDiary);
  const fileBox = makeProp(
    rooms[1].id,
    assets.find((a) => a.id === "fileBox")!,
    4.5,
    2.5,
  );
  fileBox.chapterId = chapters[2].id;
  props.push(fileBox);
  const photo = makeProp(
    rooms[1].id,
    assets.find((a) => a.id === "photo")!,
    0,
    0,
  );
  photo.name = "实验照片";
  photo.parentId = fileBox.id;
  photo.slotId = "main";
  photo.placementType = "inside";
  photo.transform.position = { ...fileBox.storageSlots![0].position };
  photo.chapterId = chapters[2].id;
  props.push(photo);
  const add = (
    roomIndex: number,
    assetId: string,
    name: string,
    x: number,
    z: number,
  ) => {
    const item = makeProp(
      rooms[roomIndex].id,
      assets.find((a) => a.id === assetId)!,
      x,
      z,
    );
    item.name = name;
    item.chapterId = rooms[roomIndex].chapterId;
    props.push(item);
    return item;
  };
  const secretDoor = add(0, "secretDoor", "隐藏暗门", 6.3, 5);
  secretDoor.targetRoomId = rooms[1].id;
  secretDoor.hidden = true;
  secretDoor.openCondition = "保险箱钥匙";
  secretDoor.lockType = "钥匙";
  const hiddenPhoto = add(0, "photo", "神秘照片", 0, 0);
  hiddenPhoto.parentId = props.find((x) => x.assetId === "painting")!.id;
  hiddenPhoto.placementType = "behind";
  hiddenPhoto.transform.position = { x: 0, y: 0, z: 0.1 };
  hiddenPhoto.hidden = true;
  const seventhLetter = add(0, "letter", "第七封信", 0, 0);
  seventhLetter.parentId = safe.id;
  seventhLetter.slotId = "main";
  seventhLetter.placementType = "inside";
  seventhLetter.transform.position = { ...safe.storageSlots![0].position, x: -0.13, z: -0.1 };
  const doorKey = add(0, "key", "暗门钥匙", 0, 0);
  doorKey.parentId = safe.id;
  doorKey.slotId = "main";
  doorKey.placementType = "inside";
  doorKey.transform.position = { ...safe.storageSlots![0].position, x: 0.13, z: 0.13 };
  doorKey.unlocksPropId = secretDoor.id;
  fileBox.parentId = cabinet.id;
  fileBox.slotId = "lower";
  fileBox.placementType = "inside";
  fileBox.transform.position = { ...cabinet.storageSlots![1].position };
  const passwordNote = add(1, "note", "密码纸条", 0, 0);
  passwordNote.parentId = fileBox.id;
  passwordNote.slotId = "main";
  passwordNote.placementType = "inside";
  passwordNote.transform.position = { ...fileBox.storageSlots![0].position };
  const passage = add(1, "passage", "实验室密道", 7.3, 5);
  // Park the sliding panel along the source wall, away from the southbound corridor.
  passage.reveal={durationMs:1800,distance:2,direction:"left",easing:"easeInOut"};
  passage.targetRoomId = rooms[2].id;
  passage.hidden = true;
  passage.openCondition = "旋转机关";
  const rotary = add(1, "rotary", "隐藏旋转机关", 6, 4);
  rotary.controlsPropId = passage.id;
  rotary.triggerEvent = "开启实验室密道";
  rotary.mechanismControl = { mode: "turn", targetAngle: 120, tolerance: 12 };
  const studyPlate = add(0, "pressurePlate", "书房压力板", 3.2, 5.25);
  studyPlate.collision = false;
  const studyLever = add(0, "lever", "书房拉杆", 5.6, 4.55);
  add(2, "table", "实验桌", 2, 2);
  add(2, "storageCabinet", "实验储物柜", 6, 2);
  add(2, "labDevice", "实验设备", 4, 4);
  const finalItem = add(2, "fragment", "实验记录碎片", 0, 0),
    chest = props.find((x) => x.assetId === "chest")!;
  finalItem.parentId = chest.id;
  finalItem.slotId = "main";
  finalItem.placementType = "inside";
  finalItem.transform.position = { ...chest.storageSlots![0].position };
  const chip=add(2,'fragment','实验芯片',3,4);
  const buttons=[add(1,'button','红色按钮',3,5),add(1,'button','蓝色按钮',4,5),add(1,'button','绿色按钮',5,5)];
  const puzzle=(name:string,roomId:string,propId:string,answerConfig:Puzzle['answerConfig'],effects:Puzzle['effects']):Puzzle=>({id:uid(),roomId,propId,name,description:'',answerConfig,hints:[],difficulty:'普通',estimatedMinutes:5,successFeedback:`${name}已完成`,failureFeedback:'操作不正确，请检查线索',rewards:[],effects});
  const puzzles:Puzzle[]=[
    puzzle('第七封信保险箱',rooms[0].id,safe.id,{type:'number',answer:'0716',length:4},[{type:'UnlockObject',targetId:safe.id},{type:'RevealObject',targetId:secretDoor.id},{type:'ShowMessage',message:'保险箱已解锁，请手动打开并寻找钥匙'}]),
    puzzle('暗门钥匙',rooms[0].id,secretDoor.id,{type:'key',keyId:doorKey.id},[{type:'UnlockObject',targetId:secretDoor.id},{type:'UnlockRoom',targetId:rooms[1].id}]),
    puzzle('档案文字密码',rooms[1].id,fileBox.id,{type:'text',answer:'ORION',ignoreCase:true,trim:true},[{type:'UnlockObject',targetId:fileBox.id}]),
    puzzle('三色按钮顺序',rooms[1].id,buttons[0].id,{type:'sequence',options:buttons.map(x=>({id:x.id,label:x.name})),sequence:buttons.map(x=>x.id),resetOnError:true},[{type:'ActivateMechanism',targetId:rotary.id}]),
    puzzle('实验室密道机关',rooms[1].id,rotary.id,{type:'mechanism',mode:'ALL',mechanismIds:[rotary.id,buttons[2].id]},[{type:'RevealObject',targetId:passage.id},{type:'UnlockPassage',targetId:passage.id},{type:'UnlockRoom',targetId:rooms[2].id}]),
    puzzle('书房压力板',rooms[0].id,studyPlate.id,{type:'mechanism',mode:'ALL',mechanismIds:[studyPlate.id],repeatable:true},[{type:'ShowMessage',message:'压力板已经触发'}]),
    puzzle('书房拉杆',rooms[0].id,studyLever.id,{type:'mechanism',mode:'ALL',mechanismIds:[studyLever.id],repeatable:true},[{type:'ShowMessage',message:'拉杆已经拉到底'}]),
    puzzle('实验记录组合',rooms[2].id,chest.id,{type:'items',itemIds:[finalItem.id,chip.id],consume:true},[{type:'AdvanceStory',targetId:chapters[3].id},{type:'CompleteGame'}]),
  ];
  puzzles[0].hints = ["先看看书桌上的日记。", "挂画附近也许还藏着另一组数字。", "把两处数字按先前后后的顺序拼起来。"];
  puzzles[1].hints = ["暗门现在还打不开。", "钥匙可能不在明面上。", "先打开已经解锁的容器，再寻找能对上这扇门的钥匙。"];
  puzzles[2].hints = ["档案室里有需要文字密码的容器。", "留意信件或纸条上的单词。", "密码不区分大小写，按线索原文输入即可。"];
  puzzles[3].hints = ["三个按钮的顺序很重要。", "按错会重新开始。", "按红、蓝、绿的顺序尝试。"];
  puzzles[4].hints = ["密道还没有显现。", "转盘需要转到指定刻度。", "先完成按钮顺序，再处理旋转机关。"];
  puzzles[7].hints = ["终点需要把两件实验物品合在一起。", "碎片在宝箱里，芯片在房间另一侧。", "两件都拿到后再尝试组合。"];
  const node=(type:FlowNode['type'],entityId:string|undefined,i:number,gate:FlowNode['gate']='ALL'):FlowNode=>({id:uid(),projectId:p.id,type,entityId,position:{x:type==='explore'?100:type==='puzzle'?420:type==='end'?930:50,y:80+(type==='explore'?i-1:type==='puzzle'?i-3:0)*145},gate});
  const nodes:FlowNode[]=[node('start',undefined,0),node('explore',diary.id,1),node('explore',props.find(x=>x.assetId==='painting')!.id,2),...puzzles.map((q,i)=>node('puzzle',q.id,i+3)),node('end',undefined,9)];
  const edge=(a:number,b:number):FlowEdge=>({id:uid(),source:nodes[a].id,target:nodes[b].id,kind:'hint'});
  const edges:FlowEdge[]=[edge(1,3),edge(2,3)];
  return {
    ...p,
    name: "消失的第七封信",
    settings: {
      ...p.settings,
      background: "一位侦探突然失踪，留下第七封未寄出的信。",
    },
    story: {
      world: "失踪侦探的旧宅与隐藏实验室",
      playerRole: "受邀调查的朋友",
      finalGoal: "找到第七封信，揭开实验真相",
      npcRoles: "",
    },
    rooms,
    chapters,
    props,
    puzzles,
    nodes,
    edges,
    entryRoomId: rooms[0].id,
    assets,
  };
}
export function referencesToChapter(p: Project, id: string) {
  return [
    ...p.rooms
      .filter((x) => x.chapterId === id)
      .map((x) => `房间「${x.name}」`),
    ...p.props
      .filter((x) => x.chapterId === id)
      .map((x) => `道具「${x.name}」`),
    ...p.nodes.filter((x) => x.entityId === id).map(() => "流程节点"),
    ...p.puzzles.flatMap((x) =>
      x.rewards
        .filter((r) => r.type === "chapter" && r.targetId === id)
        .map(() => `谜题「${x.name}」奖励`),
    ),
  ];
}
export function referencesToRoom(p: Project, id: string) {
  return [
    ...p.props.filter((x) => x.roomId === id).map((x) => `道具「${x.name}」`),
    ...p.chapters
      .filter((x) => x.roomId === id)
      .map((x) => `章节「${x.title}」`),
    ...p.props
      .filter((x) => x.targetRoomId === id)
      .map((x) => `门「${x.name}」`),
    ...p.props
      .filter((x) => x.roomId !== id && x.exitPosition && x.targetRoomId === id)
      .map((x) => `通道「${x.name}」`),
    ...p.puzzles.filter((x) => x.roomId === id).map((x) => `谜题「${x.name}」`),
  ];
}
export function referencesToProp(p: Project, id: string) {
  return [
    ...p.props.filter(x=>x.reset?.effects?.some(e=>'targetId'in e&&e.targetId===id)).map(x=>`机关复位「${x.name}」`),
    ...p.props.filter(x=>x.reveal?.coverId===id).map(x=>`暗门遮挡联动「${x.name}」`),
    ...p.chapters
      .filter((x) => x.propId === id)
      .map((x) => `章节「${x.title}」`),
    ...p.puzzles.filter((x) => puzzleReferences(x,id)).map((x) => `谜题「${x.name}」`),
    ...p.props
      .filter((x) => x.supportPropId === id)
      .map((x) => `支撑道具「${x.name}」`),
    ...p.props
      .filter(
        (x) =>
          x.containedInPropId === id ||
          x.coveredPropId === id ||
          x.controlsPropId === id ||
          x.unlocksPropId === id,
      )
      .map((x) => `关联组件「${x.name}」`),
    ...p.nodes.filter((x) => x.entityId === id).map(() => "流程节点"),
  ];
}
