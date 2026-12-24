import type { Project } from "./types";
import { coverConfigurationError } from "./hiddenDoor";

export const lessonTitle = "第一次创作：制作你的第一个密室";
export const tasks = [
  {
    title: "创建密室项目",
    page: "settings",
    hint: "填写项目名称与主题，设计你的密室。",
  },
  {
    title: "创建侦探书房",
    page: "rooms",
    hint: "在全局地图新建房间，选择侦探书房模板。",
  },
  {
    title: "布置书桌",
    page: "rooms",
    hint: "进入侦探书房，在素材库搜索书桌，拖进空白画布。",
  },
  {
    title: "布置书架",
    page: "rooms",
    hint: "搜索书架，拖入书房；为暗门预留墙边位置。",
  },
  {
    title: "将钥匙放进抽屉",
    page: "rooms",
    hint: "添加上锁抽屉或带抽屉的书桌，再将钥匙拖到对象树的抽屉槽，确认放入。",
  },
  {
    title: "创建日记线索",
    page: "rooms",
    hint: "放置日记，选中它，在阅读内容中填写密码提示。",
  },
  {
    title: "创建密码谜题",
    page: "logic",
    hint: "添加保险箱或密码锁，在谜题编辑器创建数字密码谜题并关联真实对象，填写正确密码。",
  },
  {
    title: "配置书架暗门",
    page: "rooms",
    hint: "另建目标房间并在书房墙边添加暗门。先将书架 A 姿态调整到门洞前，选择书架遮挡式和真实书架，再设置 B 姿态移开入口及触发按钮。查看属性面板的遮挡反馈。",
  },
  {
    title: "运行项目检查",
    page: "check",
    hint: "点击开始检查，阅读问题并定位修复；检查结果可以含警告。",
  },
  {
    title: "进入第一人称试玩",
    page: "test",
    hint: "从入口开始正常 WebGL 测试，进入视角，完成一次探索后结束并查看报告。",
  },
] as const;
export interface LessonEvidence {
  checked?: string;
  played?: boolean;
  skipped: number[];
}
export function evaluateLesson(
  project: Project,
  evidence: LessonEvidence,
): boolean[] {
  const room = project.rooms.find(
    (r) => r.name.includes("侦探书房") || r.roomType === "书房",
  );
  const props = project.props.filter((p) => p.roomId === room?.id);
  const byAsset = (id: string) => props.filter((p) => p.assetId === id);
  const key = byAsset("key").some((k) =>
    props.some(
      (p) =>
        p.id === k.parentId &&
        ["drawer", "drawerDesk"].includes(p.assetId) &&
        p.storageSlots?.some((s) => s.id === k.slotId),
    ),
  );
  const puzzle = project.puzzles.some(
    (q) =>
      q.roomId === room?.id &&
      q.answerConfig.type === "number" &&
      /^\d+$/.test(q.answerConfig.answer) &&
      q.answerConfig.answer.length === (q.answerConfig.length ?? 4) &&
      props.some(
        (p) =>
          p.id === q.propId &&
          ["safe", "lock", "drawer", "chest", "door", "secretDoor"].includes(
            p.assetId,
          ),
      ),
  );
  const hidden = props.some(
    (p) =>
      p.reveal?.mode === "bookcase" &&
      p.hidden &&
      project.rooms.some((r) => r.id === p.targetRoomId && r.id !== room?.id) &&
      byAsset("shelf").some((s) => s.id === p.reveal?.coverId && s.motion) &&
      !coverConfigurationError(project, p) &&
      project.puzzles.some((q) =>
        q.effects?.some(
          (e) => e.type === "RevealObject" && e.targetId === p.id,
        ),
      ),
  );
  return [
    !!project.name.trim(),
    !!room,
    byAsset("desk").length + byAsset("drawerDesk").length > 0,
    byAsset("shelf").length > 0,
    key,
    byAsset("diary").some((p) => !!p.clueText.trim()),
    puzzle,
    hidden,
    evidence.checked === project.updatedAt,
    !!evidence.played,
  ];
}
