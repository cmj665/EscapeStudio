import { eventLabels } from "./reportLabels";
import { panelPoses, usesCover } from "./hiddenDoor";
import type { Project } from "./types";
import type { TestRecord } from "./testReport";
import {
  designReport,
  effectText,
  conditionText,
  entityName,
  puzzleTypes,
  resetNames,
} from "./designReport";
import { observations } from "./testReport";
import { validateProject } from "./projectValidation";
import { origin } from "./map";
import { corridors } from "./corridors";
const esc = (v: unknown) =>
  String(v ?? "—").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]!,
  );
const date = (v?: number | string) =>
  v ? new Date(v).toLocaleString("zh-CN") : "—";
const duration = (ms: number) => Math.round(ms / 1000) + " 秒";
const table = (headers: string[], rows: unknown[][]) =>
  "<table><thead><tr>" +
  headers.map((h) => "<th>" + esc(h) + "</th>").join("") +
  "</tr></thead><tbody>" +
  (rows.length
    ? rows
        .map(
          (row) =>
            "<tr>" +
            row.map((v) => "<td>" + esc(v) + "</td>").join("") +
            "</tr>",
        )
        .join("")
    : '<tr><td colspan="' + headers.length + '">暂无数据</td></tr>') +
  "</tbody></table>";
const section = (title: string, content: string) =>
  "<section><h2>" + esc(title) + "</h2>" + content + "</section>";
const page = (title: string, body: string) =>
  '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; img-src data:; style-src \'unsafe-inline\';"><title>' +
  esc(title) +
  '</title><style>@page{size:A4;margin:16mm}*{box-sizing:border-box}body{font:12px/1.65 "Microsoft YaHei","Noto Sans CJK SC",sans-serif;color:#262338;background:white;max-width:195mm;margin:24px auto;padding:0 10px}h1{font-size:25px;margin-bottom:4px;color:#382c57}h2{font-size:17px;margin:24px 0 8px;color:#60478a;border-bottom:1px solid #bfb2d2;padding-bottom:5px;break-after:avoid}p{white-space:pre-wrap;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;table-layout:fixed;margin:8px 0 16px}td,th{border:1px solid #ded9e6;padding:6px;text-align:left;vertical-align:top;overflow-wrap:anywhere;white-space:pre-wrap}th{background:#eee9f5;color:#312742}thead{display:table-header-group}tr{break-inside:avoid}img{max-width:90mm;max-height:55mm;object-fit:contain}svg{width:100%;height:auto;max-height:120mm;break-inside:avoid}section{break-inside:auto}.note{font-size:10px;color:#655e70}.title{border-bottom:2px solid #60478a;margin-bottom:14px} @media print{body{margin:0;padding:0}th{print-color-adjust:exact}}</style></head><body><header class="title"><h1>' +
  esc(title) +
  "</h1><p>报告生成时间 " +
  esc(date(Date.now())) +
  "</p></header>" +
  body +
  "</body></html>";
function map(p: Project) {
  if (!p.rooms.length) return "<p>暂无房间</p>";
  const x0 = Math.min(...p.rooms.map((r) => origin(r).x)),
    z0 = Math.min(...p.rooms.map((r) => origin(r).z)),
    x1 = Math.max(...p.rooms.map((r) => origin(r).x + r.width)),
    z1 = Math.max(...p.rooms.map((r) => origin(r).z + r.depth));
  const scale = Math.min(
      550 / Math.max(1, x1 - x0),
      300 / Math.max(1, z1 - z0),
    ),
    x = (v: number) => (v - x0) * scale + 15,
    z = (v: number) => (v - z0) * scale + 15;
  return (
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' +
    ((x1 - x0) * scale + 30) +
    " " +
    ((z1 - z0) * scale + 30) +
    '">' +
    corridors(p)
      .map(
        (c) =>
          '<line x1="' +
          x(c.from.x) +
          '" y1="' +
          z(c.from.z) +
          '" x2="' +
          x(c.to.x) +
          '" y2="' +
          z(c.to.z) +
          '" stroke="#9175b8" stroke-width="4" ' +
          (c.hidden ? 'stroke-dasharray="7 4"' : "") +
          "/>",
      )
      .join("") +
    p.rooms
      .map(
        (r) =>
          '<rect x="' +
          x(origin(r).x) +
          '" y="' +
          z(origin(r).z) +
          '" width="' +
          r.width * scale +
          '" height="' +
          r.depth * scale +
          '" fill="#f2eef7" stroke="#60478a"/><text x="' +
          (x(origin(r).x) + 5) +
          '" y="' +
          (z(origin(r).z) + 18) +
          '" font-size="10" fill="#262338">' +
          esc(r.name) +
          "</text>",
      )
      .join("") +
    "</svg>"
  );
}
export function designDocument(p: Project) {
  const d = designReport(p),
    c = validateProject(p);
  const cover =
    p.cover &&
    /^data:image\/(png|jpeg|gif|webp);base64,[A-Za-z0-9+/=]+$/.test(p.cover)
      ? '<img src="' + esc(p.cover) + '" alt="项目封面">'
      : "<p>封面未配置或不可离线读取</p>";
  return page(
    p.name + " · 密室设计报告",
    section(
      "项目概况",
      cover +
        table(
          ["字段", "内容"],
          [
            [
              "主题",
              p.settings.theme === "自定义"
                ? p.settings.customTheme
                : p.settings.theme,
            ],
            ["预计时长", p.settings.duration + " 分钟"],
            ["创建", date(p.createdAt)],
            ["修改", date(p.updatedAt)],
            ["入口房间", entityName(p, p.entryRoomId ?? p.rooms[0]?.id ?? "—")],
            ["通关目标", p.story?.finalGoal],
            ["故事背景", p.settings.background],
          ],
        ),
    ) +
      section("项目统计", table(["项目", "数量"], Object.entries(d.stats))) +
      section(
        "空间结构",
        map(p) +
          table(
            ["源房间", "连接", "目标房间"],
            d.links.map((l) => [
              entityName(p, l.roomId),
              l.name +
                (l.hidden ? "（隐藏）" : "") +
                (l.bidirectional === false ? " 单向" : " 双向"),
              entityName(p, l.targetRoomId!),
            ]),
          ),
      ) +
      section(
        "道具清单",
        table(
          ["名称", "房间", "素材", "父对象", "拾取", "谜题 / 动作"],
          d.objects.map((o) => [
            o.name,
            entityName(p, o.roomId),
            o.asset,
            o.parent,
            o.pickup ? "是" : "否",
            (o.puzzle ? "是" : "否") + " / " + (o.action ? "是" : "否"),
          ]),
        ),
      ) +
      section(
        "谜题设计摘要",
        table(
          ["谜题", "类型 / 房间", "触发及依赖", "必要道具", "效果"],
          p.puzzles.map((q) => {
            const node = p.nodes.find(
              (n) => n.entityId === q.id && n.type === "puzzle",
            );
            const a = q.answerConfig;
            return [
              q.name,
              puzzleTypes[a.type] + " / " + entityName(p, q.roomId),
              conditionText(p, q.conditions) +
                " " +
                p.edges
                  .filter(
                    (e) => e.kind === "prerequisite" && e.target === node?.id,
                  )
                  .map((e) =>
                    entityName(
                      p,
                      p.nodes.find((n) => n.id === e.source)?.entityId ??
                        e.source,
                    ),
                  )
                  .join(node?.gate === "ANY" ? " 或 " : " 且 "),
              a.type === "key"
                ? entityName(p, a.keyId)
                : a.type === "items"
                  ? a.itemIds.map((id) => entityName(p, id)).join("、")
                  : a.type === "mechanism"
                    ? a.mechanismIds.map((id) => entityName(p, id)).join("、") +
                      " " +
                      a.mode
                    : a.type === "sequence"
                      ? a.sequence.map((id) => entityName(p, id)).join(" → ")
                      : "—",
              q.effects?.map((e) => effectText(p, e)).join("；") ||
                q.rewards.map((r) => entityName(p, r.targetId)).join("、"),
            ];
          }),
        ),
      ) +
      section(
        "机关动作及复位",
        table(
          ["机关 / 房间", "A/B、隐藏、触发", "配置及复位"],
          d.mechanisms.map((m) => [
            m.name + " / " + entityName(p, m.roomId),
            [
              "A (" +
                Object.values(m.transform.position).join(", ") +
                ") / " +
                m.transform.yaw +
                "°",
              m.motion
                ? "B (" +
                  Object.values(m.motion.target.position).join(", ") +
                  ") / " +
                  m.motion.target.yaw +
                  "°"
                : undefined,
              m.motion
                ? "触发 " +
                  {
                    direct: "直接操作",
                    mechanism: "机关",
                    puzzle: "谜题",
                    item: "道具",
                  }[m.motion.trigger.type] +
                  " " +
                  (m.motion.trigger.sourceId
                    ? entityName(p, m.motion.trigger.sourceId)
                    : "")
                : undefined,
              m.reveal
                ? "隐藏方式 " +
                  {
                    slide: "滑动",
                    leaf: "隐藏门扇",
                    bookcase: "书架遮挡",
                    custom: "自定义遮挡",
                  }[m.reveal.mode ?? "slide"] +
                  (usesCover(m)
                    ? " · " + entityName(p, m.reveal.coverId ?? "—")
                    : " · 面板 A/B " +
                      Object.values(panelPoses(m).a.position).join(", ") +
                      " → " +
                      Object.values(panelPoses(m).b.position).join(", "))
                : undefined,
            ]
              .filter(Boolean)
              .join("\n"),
            (m.motion?.durationMs ?? m.reveal?.durationMs ?? "—") +
              "ms / " +
              (m.reset ? resetNames[m.reset.mode] : "未配置") +
              " / " +
              (m.reset?.delayMs ?? "—") +
              " " +
              (m.reset?.effects?.map((e) => effectText(p, e)).join("；") ?? ""),
          ]),
        ),
      ) +
      section(
        "项目检查摘要",
        table(
          ["错误", "警告", "建议", "可达性模型"],
          [
            [
              c.issues.filter((i) => i.severity === "ERROR").length,
              c.issues.filter((i) => i.severity === "WARNING").length,
              c.issues.filter((i) => i.severity === "INFO").length,
              c.reachability.status,
            ],
          ],
        ) +
          "<p>静态检查不能替代真实玩家测试。</p>" +
          table(
            ["类型", "标题", "原因", "修复建议"],
            c.issues.map((i) => [i.severity, i.title, i.reason, i.suggestion]),
          ),
      ),
  );
}
const outcomes = {
  running: "进行中",
  success: "成功通关",
  ended: "主动结束",
  restarted: "重新开始",
  interrupted: "异常中断",
};
export function testDocument(r: TestRecord) {
  const n = (id: string) =>
    r.rooms.find((x) => x.id === id)?.name ??
    r.objects.find((x) => x.id === id)?.name ??
    r.puzzles.find((x) => x.id === id)?.name ??
    id;
  return page(
    r.projectName + " · 玩家测试报告",
    section(
      "测试概览",
      table(
        ["字段", "内容"],
        [
          ["会话", r.id],
          ["设计版本", r.version],
          ["结果", outcomes[r.result]],
          [
            "模式",
            (r.mode === "webgl" ? "WebGL" : "列表") +
              " / " +
              (r.debug ? "调试" : r.fullStart ? "完整起点" : "局部起点"),
          ],
          ["开始", date(r.startedAt)],
          ["结束", date(r.endedAt)],
          ["总耗时", duration((r.endedAt ?? r.updatedAt) - r.startedAt)],
          ["有效探索", duration(r.time.explore + r.time.interaction)],
          ["自由探索", duration(r.time.explore)],
          ["阅读及交互", duration(r.time.interaction)],
          ["暂停", duration(r.time.pause)],
          ["完成谜题", r.solvedIds.length + "/" + r.puzzles.length],
          ["密码错误", r.counts["answer-failure"] ?? 0],
          ["道具拾取", r.counts["item-pickup"] ?? 0],
          ["道具使用", r.counts["item-use"] ?? 0],
          ["机关触发", r.counts["mechanism-trigger"] ?? 0],
          ["动作失败", r.counts["action-failure"] ?? 0],
          ["安全复位阻挡", r.counts["reset-blocked"] ?? 0],
        ],
      ),
    ) +
      section(
        "房间探索",
        "<p>" +
          esc(r.roomOrder.map(n).join(" → ")) +
          "</p>" +
          table(
            ["房间", "访问次数", "停留"],
            r.rooms.map((o) => [
              o.name,
              r.roomStats[o.id]?.visits ?? 0,
              duration(r.roomStats[o.id]?.ms ?? 0),
            ]),
          ),
      ) +
      section(
        "谜题表现",
        table(
          ["谜题", "状态", "错误", "首次操作", "完成时间", "道具"],
          r.puzzles.map((q) => [
            q.name,
            r.solvedIds.includes(q.id) ? "已完成" : "未完成",
            r.puzzleStats[q.id]?.errors ?? 0,
            date(r.puzzleStats[q.id]?.first),
            date(r.puzzleStats[q.id]?.completed),
            r.puzzleStats[q.id]?.itemIds.map(n).join("、") ?? "—",
          ]),
        ),
      ) +
      section(
        "关键操作时间轴",
        table(
          ["时间", "事件", "房间", "对象", "结果 / 原因", "动作时长"],
          r.events.map((e) => [
            date(e.at),
            eventLabels[e.type] ?? e.type,
            n(e.roomId),
            e.name ?? "—",
            (e.ok === false ? "失败" : e.ok ? "成功" : "—") +
              " " +
              (e.reason ?? ""),
            e.durationMs === undefined ? "—" : e.durationMs + "ms",
          ]),
        ) +
          "<p>省略事件 " +
          r.droppedEvents +
          " 条。</p>",
      ) +
      section(
        "体验观察与建议",
        table(
          ["观察", "数据", "建议"],
          observations(r).map((o) => [o.title, o.evidence, o.suggestion]),
        ) + "<p>单次试玩仅反映本次记录。</p>",
      ),
  );
}
export function openPrintDocument(html: string) {
  const url = URL.createObjectURL(
    new Blob([html], { type: "text/html;charset=utf-8" }),
  );
  const opened = window.open(url, "_blank");
  if (!opened) {
    URL.revokeObjectURL(url);
    throw Error("浏览器阻止打开打印页面，请允许弹窗");
  }
  opened.opener = null;
  opened.addEventListener(
    "load",
    () => {
      try {
        opened.print();
      } catch {
        /* User can print with Ctrl+P. */
      }
    },
    { once: true },
  );
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}
