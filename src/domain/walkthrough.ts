import { validateSettings } from "./projects";
import { puzzleIssues } from "./logic";
import { coverConfigurationError } from "./hiddenDoor";
import { motionPathError } from "./motion";
import { initialRun } from "./puzzleEngine";
import { evaluateLesson, type LessonEvidence } from "./tutorial";
import type { Project, Prop, Room } from "./types";
import type { Walkthrough } from "../store/useLearning";

type Page = "settings" | "story" | "map" | "room" | "logic" | "check" | "test";
type Placement = "top" | "bottom" | "left" | "right" | "auto";
export function readRoomDraft(raw?: string): Room | undefined {
  try {
    return raw ? (JSON.parse(raw) as Room) : undefined;
  } catch {
    return undefined;
  }
}

export function roomDraftValidity(draft?: Room) {
  return {
    name: !!draft?.name.trim(),
    size:
      !!draft &&
      [draft.width, draft.depth, draft.height].every(
        (n) => Number.isFinite(n) && n > 0,
      ),
  };
}

export interface WalkthroughContext {
  project: Project;
  run: Walkthrough;
  room?: Project["rooms"][number];
  desk?: Prop;
  drawer?: Prop;
  diary?: Prop;
  door?: Prop;
  shelf?: Prop;
  button?: Prop;
  puzzle?: Project["puzzles"][number];
  done: boolean[];
  errors: Record<string, string>;
  roomDraft: ReturnType<typeof roomDraftValidity>;
}
type Test = (context: WalkthroughContext) => boolean;
export interface WalkthroughStep {
  id: string;
  task: number;
  page: Page;
  target: string | ((context: WalkthroughContext) => string);
  title: string;
  body: string | ((context: WalkthroughContext) => string);
  placement: Placement;
  when?: Test;
  complete: Test;
  auto: boolean;
  skippable: boolean;
  missing?: string;
  secondary?: string | ((context: WalkthroughContext) => string);
  verify?: Test;
}
type Options = Partial<
  Pick<
    WalkthroughStep,
    | "placement"
    | "when"
    | "auto"
    | "skippable"
    | "missing"
    | "secondary"
    | "verify"
  >
>;
const step = (
  id: string,
  task: number,
  page: Page,
  target: WalkthroughStep["target"],
  title: string,
  body: WalkthroughStep["body"],
  complete: Test,
  options: Options = {},
): WalkthroughStep => ({
  id,
  task,
  page,
  target,
  title,
  body,
  complete,
  placement: "auto",
  auto: false,
  skippable: true,
  ...options,
});
const event =
  (key: string): Test =>
  (c) =>
    !!c.run.evidence[key];
const taskDone =
  (task: number): Test =>
  (c) =>
    c.done[task];
const annexExists: Test = (c) =>
  !!c.room && c.project.rooms.some((r) => r.id !== c.room?.id);
const keyInDrawer: Test = (c) =>
  c.done[4] &&
  !!c.drawer &&
  c.project.props.some(
    (p) =>
      p.assetId === "key" &&
      p.parentId === c.drawer?.id &&
      c.drawer?.storageSlots?.some((slot) => slot.id === p.slotId),
  );
const validNumberAnswer: Test = (c) => {
  const config = c.puzzle?.answerConfig;
  return (
    c.done[6] &&
    config?.type === "number" &&
    /^\d+$/.test(config.answer) &&
    config.answer.length === (config.length ?? 4)
  );
};
const fieldValid =
  (key: string): Test =>
  (c) =>
    !c.errors[key];
const acknowledge = () => true;
const draft = (id: string, title: string, body: string) =>
  step(
    id,
    1,
    "map",
    id,
    title,
    body,
    (c) => (id === "room-name" ? c.roomDraft.name : c.roomDraft.size),
    { missing: "room-add" },
  );
const required = (id: string, title: string, body: string) =>
  step(id, 0, "settings", "settings-" + id, title, body, fieldValid(id), {
    when: (c) => c.run.step === id || !!c.errors[id],
  });
const asset = (
  id: string,
  task: number,
  title: string,
  body: string,
  complete: Test,
  page: Page = "room",
) =>
  step("asset-" + id, task, page, "asset-" + id, title, body, complete, {
    auto: true,
    placement: "right",
    secondary: "room-canvas",
    verify: complete,
    missing: "room-assets",
  });
const deskNode = (c: WalkthroughContext) => "node-" + c.desk?.id;
const drawerSlot = (c: WalkthroughContext) =>
  "slot-" + c.drawer?.id + "-" + c.drawer?.storageSlots?.[0]?.id;
const linkedTrigger: Test = (c) =>
  !!c.door &&
  !!c.button &&
  c.project.puzzles.some(
    (q) =>
      q.propId === c.button?.id &&
      q.effects?.some(
        (e) => e.type === "RevealObject" && e.targetId === c.door?.id,
      ),
  );

export const walkthroughSteps = [
  step(
    "name",
    0,
    "settings",
    "settings-name",
    "填写密室名称",
    "为项目起一个名字，例如「侦探失踪之谜」。填写后点击下一步。",
    fieldValid("name"),
    { verify: fieldValid("name") },
  ),
  step(
    "theme",
    0,
    "settings",
    "settings-theme",
    "选择密室主题",
    "点击主题卡片，例如「悬疑」。选择「自定义」时，接下来将填写主题名称。",
    event("theme"),
    { auto: true },
  ),
  step(
    "customTheme",
    0,
    "settings",
    "settings-customTheme",
    "填写自定义主题",
    "输入自己的主题名称，例如「蒸汽时代」 。",
    fieldValid("customTheme"),
    {
      when: (c) => c.project.settings.theme.split("、").includes("自定义"),
      verify: fieldValid("customTheme"),
    },
  ),
  step(
    "difficulty",
    0,
    "settings",
    "settings-difficulty",
    "选择解谜难度",
    "推荐「新手」。也可以保留当前难度，点击下一步。",
    acknowledge,
  ),
  step(
    "players-min",
    0,
    "settings",
    "settings-minPlayers",
    "确认最少人数",
    "输入最少玩家人数，或保留当前值。",
    fieldValid("minPlayers"),
  ),
  step(
    "players-max",
    0,
    "settings",
    "settings-maxPlayers",
    "确认最多人数",
    "输入最多玩家人数，人数不能少于最少人数。",
    fieldValid("maxPlayers"),
  ),
  step(
    "background",
    0,
    "settings",
    "settings-background",
    "写下故事背景",
    "用一两句话描述玩家为何走进书房，例如「侦探突然失踪，桌上的日记留下了调查方向。」",
    (c) => !!c.project.settings.background.trim(),
  ),
  step(
    "goal",
    0,
    "story",
    "story-goal",
    "填写最终任务",
    "告诉玩家他们要做到什么，例如「读日记、打开抽屉，找到失踪线索」。试玩时会显示这段目标。",
    (c) => !!c.project.story?.finalGoal.trim(),
  ),
  required("duration", "修正预计时长", "选择 15–120 分钟。"),
  required("plannedRooms", "修正计划房间数", "输入 1–6 个计划房间。"),
  required("area", "修正场地面积", "输入大于 0 的面积。"),
  required("budget", "修正预算", "输入非负预算。"),
  required("npcCount", "确认 NPC 数量", "启用真人 NPC 时，数量需要是正整数。"),
  step(
    "save-settings",
    0,
    "settings",
    "settings-save",
    "保存项目并开始布置",
    "点击「完成设置，查看概览」。应用校验并保存后会前往空间设计。",
    event("settings-saved"),
    { auto: true },
  ),
  step(
    "room-template",
    1,
    "map",
    "room-add",
    "添加第一间房",
    "打开「新建房间」，选择「侦探书房」，进入房间配置。",
    event("study-draft"),
    { auto: true, when: (c) => !c.room },
  ),
  draft(
    "room-name",
    "确认房间名称",
    "可保留「侦探书房」，也可换名。房间仍然属于书房类型。",
  ),
  draft(
    "room-size",
    "确认房间尺寸",
    "确认长度、纵深和高度。第一次可直接保留模板尺寸。",
  ),
  step(
    "room-create",
    1,
    "map",
    "room-confirm",
    "创建侦探书房",
    "点击「确认创建」。创建成功后会引导你打开房间编辑器。",
    taskDone(1),
    { auto: true, missing: "room-add", verify: taskDone(1) },
  ),
  step(
    "room-open",
    1,
    "map",
    "room-open",
    "进入单房间编辑",
    "点击「单房间编辑」打开素材库和俯视画布。",
    event("room-open"),
    { auto: true },
  ),
  asset(
    "desk",
    2,
    "拖入书桌",
    "按住高亮的书桌素材，把它拖到俯视画布的空处，避开蓝色出生点。也可用素材上的＋自动放置。",
    taskDone(2),
  ),
  step(
    "desk-select",
    2,
    "room",
    deskNode,
    "选中书桌",
    "点击对象树中的书桌，查看右侧道具属性。",
    (c) => c.run.evidence.selection === c.desk?.id && !!c.desk,
    { auto: true, secondary: "room-properties" },
  ),
  step(
    "desk-move",
    2,
    "room",
    (c) => "prop-yaw-" + c.desk?.id,
    "旋转书桌",
    "把旋转角度改为 15°，或在画布把书桌向空处拖动一点，再点击下一步。",
    (c) => !!c.desk && c.run.evidence["desk-edited"] === c.desk.id,
    { secondary: "room-canvas", missing: "room-properties" },
  ),
  asset(
    "shelf",
    3,
    "添加书架",
    "拖书架到房间空地，或点击＋。稍后会用它遮住暗门。",
    taskDone(3),
  ),
  asset(
    "drawer",
    4,
    "添加抽屉",
    "点击＋或拖入上锁抽屉，给钥匙准备一个真实容器。",
    (c) => !!c.drawer,
  ),
  step(
    "key-place",
    4,
    "room",
    "asset-key",
    "将钥匙拖入抽屉槽",
    "将钥匙素材拖到高亮的抽屉槽。在放置对话框中选择「放入容器内部」并确认。",
    (c) => keyInDrawer(c) || event("key-placement")(c),
    {
      auto: true,
      secondary: drawerSlot,
      missing: "room-assets",
    },
  ),
  step(
    "key-confirm",
    4,
    "room",
    "placement-confirm",
    "确认放入钥匙",
    "点击「创建并放置」。钥匙成功成为抽屉内部物品后才会继续。",
    keyInDrawer,
    {
      auto: true,
      missing: "asset-key",
      secondary: drawerSlot,
      verify: keyInDrawer,
    },
  ),
  asset(
    "diary",
    5,
    "添加日记",
    "把日记放在玩家能靠近的位置。点击＋也可放置。",
    (c) => !!c.diary,
  ),
  step(
    "diary-clue",
    5,
    "room",
    "prop-clue",
    "填写日记线索",
    "在阅读内容中留下四位密码提示，例如「侦探把生日 0716 设为抽屉密码」。",
    taskDone(5),
    { verify: taskDone(5) },
  ),
  step(
    "puzzle-add",
    6,
    "logic",
    "puzzle-add-number",
    "创建数字密码谜题",
    "点击「＋数字密码」开始创建，教学使用四位数字。",
    (c) => !!c.puzzle,
    { auto: true, verify: (c) => !!c.puzzle },
  ),
  step(
    "puzzle-name",
    6,
    "logic",
    "puzzle-name",
    "确认谜题名称",
    "命名为「侦探的抽屉密码」，或使用自己的名称。",
    (c) => !!c.puzzle?.name.trim(),
  ),
  step(
    "puzzle-type",
    6,
    "logic",
    "puzzle-type",
    "确认谜题类型",
    "选择「数字密码」，然后点击下一步。",
    (c) => c.puzzle?.answerConfig.type === "number",
  ),
  step(
    "puzzle-room",
    6,
    "logic",
    "puzzle-room",
    "确认所属房间",
    "选中放置抽屉的书房。如果已选中，可以直接继续。",
    (c) => !!c.room && c.puzzle?.roomId === c.room.id,
  ),
  step(
    "puzzle-object",
    6,
    "logic",
    "puzzle-object",
    "关联抽屉实例",
    "在下拉框选择刚刚放入钥匙的抽屉。",
    (c) => !!c.drawer && c.puzzle?.propId === c.drawer.id,
    { auto: true },
  ),
  step(
    "puzzle-condition",
    6,
    "logic",
    "puzzle-condition",
    "确认前置条件",
    "最简单的密码谜题可以让玩家自由尝试。保留空条件组，即可继续。",
    acknowledge,
  ),
  step(
    "puzzle-answer",
    6,
    "logic",
    "puzzle-answer",
    "填写正确答案",
    "填写日记提示中的四位数字，例如 0716。",
    validNumberAnswer,
    { verify: validNumberAnswer },
  ),
  step(
    "puzzle-success",
    6,
    "logic",
    "puzzle-success",
    "填写成功反馈",
    "输入密码正确时玩家看到的提示，例如「抽屉解锁了，打开它寻找钥匙」。",
    (c) => !!c.puzzle?.successFeedback?.trim(),
  ),
  step(
    "puzzle-effect-add",
    6,
    "logic",
    "puzzle-effect-add",
    "添加密码正确后的动作",
    "点击「添加效果」，给正确答案配置解锁动作。",
    (c) => !!c.puzzle?.effects?.length,
    { auto: true },
  ),
  step(
    "puzzle-effect-kind",
    6,
    "logic",
    "puzzle-effect-kind",
    "选择解锁动作",
    "选择「解锁对象」。这一步决定密码正确后能做什么。",
    (c) => c.puzzle?.effects?.[0]?.type === "UnlockObject",
    { auto: true },
  ),
  step(
    "puzzle-effect-target",
    6,
    "logic",
    "puzzle-effect-target",
    "将解锁动作指向抽屉",
    "从目标列表中选择放了钥匙的抽屉。",
    (c) =>
      !!c.drawer &&
      c.puzzle?.effects?.some(
        (e) => e.type === "UnlockObject" && e.targetId === c.drawer?.id,
      ) === true,
    { auto: true },
  ),
  step(
    "puzzle-save",
    6,
    "logic",
    "puzzle-save",
    "确认谜题配置",
    "谜题会自动保存。确认配置完整后点击下一步。答对密码可以解锁关联抽屉。",
    (c) => !!c.puzzle && puzzleIssues(c.project, c.puzzle).length === 0,
  ),
  step(
    "annex",
    7,
    "map",
    "room-add",
    "添加暗门后的房间",
    "选择另一种房间模板作为暗门目的地，例如「秘密档案室」。",
    (c) => annexExists(c) || event("annex-draft")(c),
    { auto: true },
  ),
  step(
    "annex-confirm",
    7,
    "map",
    "room-confirm",
    "确认暗门后的房间",
    "可保留模板名称和尺寸。点击「确认创建」添加暗门的目的地。",
    annexExists,
    { auto: true, missing: "room-add", verify: annexExists },
  ),
  asset(
    "button",
    7,
    "添加触发按钮",
    "点击＋放置按钮。玩家将用它启动书架机关。",
    (c) => !!c.button,
  ),
  asset(
    "secretDoor",
    7,
    "添加暗门",
    "把暗门拖到一面空墙上，或点击＋让编辑器选位置。",
    (c) => !!c.door,
  ),
  step(
    "door-room",
    7,
    "room",
    "door-room",
    "选择机关动作目标",
    "选择另一间房。这是书架移开后暗门通向的位置。",
    (c) =>
      !!c.door?.targetRoomId &&
      c.project.rooms.some(
        (r) => r.id === c.door?.targetRoomId && r.id !== c.room?.id,
      ),
    { auto: true },
  ),
  step(
    "door-mode",
    7,
    "room",
    "door-mode",
    "选择书架遮挡",
    "在隐藏方式中选择「书架遮挡」，保留暗门初始隐藏。",
    (c) => c.door?.reveal?.mode === "bookcase",
    { auto: true },
  ),
  step(
    "door-cover",
    7,
    "room",
    "door-cover",
    "关联遮挡物",
    "选择刚添加的书架作为运动对象。",
    (c) => !!c.shelf && c.door?.reveal?.coverId === c.shelf.id,
    { auto: true },
  ),
  step(
    "door-a",
    7,
    "room",
    "door-align",
    "设置书架 A 姿态",
    "点击「将书架对齐门洞」。编辑器会检查该位置是否被其他道具占用；遇到冲突时先移开挡路物件。",
    (c) => !!c.shelf && c.run.evidence["cover-aligned"] === c.shelf.id,
    { auto: true },
  ),
  step(
    "door-b",
    7,
    "room",
    "door-b",
    "设置书架 B 姿态",
    "点击「设置沿墙移开的 B 姿态」计算可通行位置，也可在下方修改坐标。确认遮挡校验通过后继续。",
    (c) =>
      !!c.door &&
      !!c.shelf?.motion &&
      !coverConfigurationError(c.project, c.door) &&
      !motionPathError(
        c.project,
        initialRun(c.project),
        c.shelf,
        c.shelf.motion.target,
      ),
  ),
  step(
    "door-duration",
    7,
    "room",
    "door-duration",
    "确认动画时长",
    "动画以毫秒计。可以保留 1800 毫秒，或输入大于 0 的时长。",
    (c) => (c.shelf?.motion?.durationMs ?? 0) > 0,
  ),
  step(
    "door-trigger",
    7,
    "room",
    "door-trigger",
    "绑定按键触发",
    "在触发机关中选择按钮。系统将创建真实的暗门显现联动。",
    linkedTrigger,
    { auto: true, verify: taskDone(7) },
  ),
  step(
    "door-preview",
    7,
    "room",
    "door-preview",
    "预览书架运动",
    "点击「预览 A → B」，观察书架移开。等动画播放完毕再继续。",
    event("motion-preview"),
  ),
  step(
    "door-reset",
    7,
    "room",
    "door-reset",
    "复位编辑预览",
    "点击「恢复初始状态」。试玩使用一次触发的默认规则，重新开始测试时书架会回到 A。",
    event("motion-reset"),
    { auto: true },
  ),
  step(
    "mechanism-reset-mode",
    7,
    "room",
    "mechanism-reset-mode",
    "选择实际机关的复位方式",
    "选择「单次触发」。本次试玩中按钮只需启动一次书架机关。",
    (c) => c.button?.reset?.mode === "once",
    { auto: true },
  ),
  step(
    "check-run",
    8,
    "check",
    "check-run",
    "运行项目检查",
    "点击按钮检查当前项目版本。",
    taskDone(8),
    { auto: true },
  ),
  step(
    "check-review",
    8,
    "check",
    (c) => (c.done[8] ? "check-summary" : "check-run"),
    "查看检查结果",
    (c) =>
      c.done[8]
        ? "错误表示明确问题，警告表示风险，建议可帮助完善设计。点开问题可查看修复方法，再用「定位问题」前往编辑。阅读后点击下一步进入试玩。"
        : "项目已修改。请重新运行当前版本的检查。",
    taskDone(8),
    { missing: "check-run" },
  ),
  step(
    "player",
    9,
    "test",
    "player-start",
    "开始第一人称试玩",
    "从入口开始正常测试。进入视角后，游戏内提示将引导移动、观察、交互、解谜和拾取。",
    (c) => c.done[9] && !!c.run.evidence["player-practice"],
    { auto: true },
  ),
] satisfies WalkthroughStep[];

export function walkthroughContext(
  project: Project,
  run: Walkthrough,
  lesson?: LessonEvidence,
): WalkthroughContext {
  const room = project.rooms.find(
    (r) => r.name.includes("侦探书房") || r.roomType === "书房",
  );
  const props = project.props.filter((p) => p.roomId === room?.id);
  const find = (...ids: string[]) => props.find((p) => ids.includes(p.assetId));
  const puzzle =
    project.puzzles.find((q) => q.id === run.evidence.puzzle) ??
    project.puzzles.find(
      (q) => q.roomId === room?.id && q.answerConfig.type === "number",
    );
  return {
    project,
    run,
    room,
    puzzle,
    errors: validateSettings(project),
    roomDraft: roomDraftValidity(readRoomDraft(run.evidence["room-draft"])),
    desk: find("desk", "drawerDesk"),
    drawer: find("drawer", "drawerDesk"),
    diary: find("diary"),
    door: find("secretDoor"),
    shelf: find("shelf"),
    button: find("button"),
    done: evaluateLesson(project, lesson ?? { skipped: [] }),
  };
}

export function walkthroughPath(c: WalkthroughContext, step: WalkthroughStep) {
  const base = "/projects/" + c.project.id;
  if (step.page === "map") return base + "/rooms";
  if (step.page === "room") {
    const prop =
      step.id === "diary-clue"
        ? c.diary
        : step.id.startsWith("door-")
          ? c.door
          : step.id === "mechanism-reset-mode"
            ? c.button
            : undefined;
    const params = new URLSearchParams({ room: c.room?.id ?? "" });
    if (prop) params.set("prop", prop.id);
    return base + "/rooms?" + params;
  }
  if (step.page === "logic" && c.puzzle)
    return base + "/logic?puzzle=" + encodeURIComponent(c.puzzle.id);
  return base + "/" + step.page;
}
