import { themeLabel } from "../domain/projects";
import { useEffect, useMemo, useState } from "react";
import {
  Alert,
  App as AntApp,
  Button,
  Card,
  Checkbox,
  Input,
  Modal,
  Select,
  Space,
  Table,
  Tabs,
  Tag,
} from "antd";
import {
  Link,
  useNavigate,
  useParams,
  useSearchParams,
} from "react-router-dom";
import {eventLabels} from "../domain/reportLabels";
import type { Project } from "../domain/types";
import { designDocument, testDocument, openPrintDocument } from "../domain/reportDocument";
import {
  conditionText,
  designReport,
  designVersion,
  effectText,
  entityName,
  puzzleTypes,
  resetNames,
} from "../domain/designReport";
import { connections, origin } from "../domain/map";
import { panelPoses, usesCover } from "../domain/hiddenDoor";
import { corridors } from "../domain/corridors";
import {
  observations,
  type TestRecord,
  type TestEvent,
} from "../domain/testReport";
import {
  deleteProjectTestRecords,
  deleteTestRecord,
  loadTestRecords,
} from "../services/testHistory";
import { useWorkspace } from "../store/useWorkspace";
import { getProjectCheckRecord } from "./ProjectCheck";
import "./reports.css";

const date = (n: number | string | undefined) =>
  n ? new Date(n).toLocaleString() : "未配置";
const duration = (ms: number) =>
  Math.floor(ms / 60000) + " 分 " + Math.floor((ms % 60000) / 1000) + " 秒";
const outcomes = {
  running: "进行中",
  success: "成功通关",
  ended: "主动结束",
  restarted: "重新开始",
  interrupted: "异常中断",
};
const categories = {
  session: "会话状态",
  room: "房间探索",
  item: "道具交互",
  puzzle: "谜题操作",
  mechanism: "机关动作",
};
const field = (label: string, value: React.ReactNode) => (
  <div className="report-field" key={label}>
    <span>{label}</span>
    <strong>
      {value === undefined || value === null || value === "" ? "未配置" : value}
    </strong>
  </div>
);
function Locate({
  project,
  objectId,
  puzzleId,
  roomId,
}: {
  project: Project;
  objectId?: string;
  puzzleId?: string;
  roomId?: string;
}) {
  const prop = project.props.find((p) => p.id === objectId),
    puzzle = project.puzzles.find((q) => q.id === puzzleId),
    room = project.rooms.find((r) => r.id === (prop?.roomId ?? roomId));
  const base = "/projects/" + project.id;
  if (puzzle)
    return (
      <Link
        to={base + "/logic?tab=puzzles&puzzle=" + encodeURIComponent(puzzle.id)}
      >
        定位谜题
      </Link>
    );
  if (room && (!objectId || prop))
    return (
      <Link
        to={
          base +
          "/scene3d?room=" +
          encodeURIComponent(room.id) +
          "&prop=" +
          encodeURIComponent(prop?.id ?? "")
        }
      >
        定位{prop ? "对象" : "房间"}
      </Link>
    );
  return <span className="muted">关联配置已不存在</span>;
}
function Stats({ values }: { values: Record<string, React.ReactNode> }) {
  return (
    <div className="report-stats">
      {Object.entries(values).map(([label, value]) => field(label, value))}
    </div>
  );
}
function SpaceMap({ project }: { project: Project }) {
  const navigate = useNavigate();
  if (!project.rooms.length) return <p>尚未配置房间。</p>;
  const minX = Math.min(...project.rooms.map((r) => origin(r).x)),
    minZ = Math.min(...project.rooms.map((r) => origin(r).z)),
    maxX = Math.max(...project.rooms.map((r) => origin(r).x + r.width)),
    maxZ = Math.max(...project.rooms.map((r) => origin(r).z + r.depth));
  const scale = Math.min(
    600 / Math.max(1, maxX - minX),
    320 / Math.max(1, maxZ - minZ),
  );
  const x = (v: number) => (v - minX) * scale + 24,
    z = (v: number) => (v - minZ) * scale + 24;
  const entry = project.entryRoomId ?? project.rooms[0]?.id;
  return (
    <>
      <svg
        className="report-map"
        viewBox={
          "0 0 " +
          ((maxX - minX) * scale + 48) +
          " " +
          ((maxZ - minZ) * scale + 48)
        }
        role="img"
        aria-label="房间全局布局"
      >
        {corridors(project).map((c) => (
          <line
            key={c.id}
            x1={x(c.from.x)}
            y1={z(c.from.z)}
            x2={x(c.to.x)}
            y2={z(c.to.z)}
            stroke={c.hidden ? "#d8a36a" : "#a9a1d7"}
            strokeWidth={Math.max(3, c.width * scale)}
            strokeDasharray={c.hidden ? "8 5" : undefined}
          />
        ))}
        {project.rooms.map((r) => (
          <a
            key={r.id}
            href={
              "/projects/" +
              project.id +
              "/scene3d?room=" +
              encodeURIComponent(r.id)
            }
            onClick={(e) => {
              e.preventDefault();
              navigate(
                "/projects/" +
                  project.id +
                  "/scene3d?room=" +
                  encodeURIComponent(r.id),
              );
            }}
          >
            <rect
              x={x(origin(r).x)}
              y={z(origin(r).z)}
              width={r.width * scale}
              height={r.depth * scale}
              rx="3"
              fill="#413950"
              stroke={r.id === entry ? "#dbcbff" : "#9b8bad"}
              strokeWidth="2"
            />
            <text
              x={x(origin(r).x) + 8}
              y={z(origin(r).z) + 20}
              fill="#fff"
              fontSize="12"
            >
              {r.name}
              {r.id === entry ? " · 入口" : ""}
            </text>
          </a>
        ))}
      </svg>
      <p>虚线为隐藏连接，方向与连接配置以清单为准。</p>
      {connections(project).map((c) => (
        <div key={c.id}>
          {entityName(project, c.roomId)}{" "}
          {c.bidirectional === false ? "→" : "↔"}{" "}
          {entityName(project, c.targetRoomId!)} · {c.name}{" "}
          <Locate project={project} objectId={c.id} />
        </div>
      ))}
    </>
  );
}
function Design({ project }: { project: Project }) {
  const report = useMemo(() => designReport(project), [project]),
    check = getProjectCheckRecord(project.id);
  const [query, setQuery] = useState(""),
    [room, setRoom] = useState(""),
    [asset, setAsset] = useState("");
  const visible = report.objects.filter(
    (o) =>
      (!room || o.roomId === room) &&
      (!asset || o.asset === asset) &&
      o.name.toLocaleLowerCase().includes(query.toLocaleLowerCase()),
  );
  return (
    <div className="report-sections">
      <Card title="项目概况">
        {project.cover && (
          <img className="report-cover" src={project.cover} alt="项目封面" />
        )}
        <Stats
          values={{
            项目名称: project.name,
            主题:
              themeLabel(project.settings),
            预计游玩时长: project.settings.duration
              ? project.settings.duration + " 分钟"
              : "未配置",
            创建时间: date(project.createdAt),
            最近修改: date(project.updatedAt),
            初始房间: entityName(
              project,
              project.entryRoomId ?? project.rooms[0]?.id ?? "未配置",
            ),
            通关目标: project.story?.finalGoal ?? "未配置",
          }}
        />
        <p>故事背景</p>
        <p>{project.settings.background || "未配置"}</p>
        {!project.cover && <p className="muted">项目封面未配置</p>}
      </Card>
      <Card title="项目统计">
        <Stats values={report.stats} />
        <p className="muted">
          通道按连接实例计数，门与暗门属于通道或对象的细分。显式动作包含谜题、关系节点及复位配置，自动推导动作由运行时记录。
        </p>
      </Card>
      <Card title="空间结构">
        <SpaceMap project={project} />
        <Table
          pagination={false}
          size="small"
          rowKey="id"
          dataSource={project.rooms}
          columns={[
            { title: "房间", dataIndex: "name" },
            {
              title: "主要对象",
              render: (_, r) =>
                project.props
                  .filter((p) => p.roomId === r.id && !p.parentId)
                  .map((p) => p.name)
                  .join("、") || "未配置",
            },
            {
              title: "通关目标候选",
              render: (_, r) =>
                report.goalPuzzles
                  .filter((q) => q.roomId === r.id)
                  .map((q) => q.name)
                  .join("、") || "—",
            },
            {
              title: "定位",
              render: (_, r) => <Locate project={project} roomId={r.id} />,
            },
          ]}
        />
      </Card>
      <Card title="道具清单">
        <Space wrap>
          <Input.Search
            placeholder="搜索对象"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Select
            aria-label="道具房间筛选"
            value={room}
            onChange={setRoom}
            options={[
              { value: "", label: "所有房间" },
              ...project.rooms.map((r) => ({ value: r.id, label: r.name })),
            ]}
          />
          <Select
            aria-label="素材类型筛选"
            value={asset}
            onChange={setAsset}
            options={[
              { value: "", label: "所有类型" },
              ...Array.from(new Set(report.objects.map((o) => o.asset))).map(
                (value) => ({ value, label: value }),
              ),
            ]}
          />
        </Space>
        <Table
          rowKey="id"
          size="small"
          dataSource={visible}
          pagination={{ pageSize: 10 }}
          columns={[
            { title: "对象名称", dataIndex: "name" },
            { title: "房间", render: (_, o) => entityName(project, o.roomId) },
            { title: "素材类型", dataIndex: "asset" },
            { title: "父对象", dataIndex: "parent" },
            { title: "可拾取", render: (_, o) => (o.pickup ? "是" : "否") },
            {
              title: "参与谜题 / 动作",
              render: (_, o) =>
                (o.puzzle ? "是" : "否") + " / " + (o.action ? "是" : "否"),
            },
            {
              title: "定位",
              render: (_, o) => <Locate project={project} objectId={o.id} />,
            },
          ]}
        />
      </Card>
      <Card title="谜题设计摘要">
        <Stats
          values={Object.fromEntries(
            Object.entries(puzzleTypes).map(([k, v]) => [
              v,
              project.puzzles.filter((q) => q.answerConfig.type === k).length,
            ]),
          )}
        />
        {project.puzzles.map((q) => {
          const cfg = q.answerConfig,
            node = project.nodes.find(
              (n) => n.entityId === q.id && n.type === "puzzle",
            );
          const dependencies = project.edges.filter(
            (e) => e.kind === "prerequisite" && e.target === node?.id,
          );
          return (
            <details key={q.id} open>
              <summary>
                {q.name} · {puzzleTypes[cfg.type]} ·{" "}
                {entityName(project, q.roomId)}
              </summary>
              <p>触发条件 {conditionText(project, q.conditions)}</p>
              <p>
                必要道具{" "}
                {cfg.type === "key"
                  ? entityName(project, cfg.keyId)
                  : cfg.type === "items"
                    ? cfg.itemIds
                        .map((id) => entityName(project, id))
                        .join("、")
                    : "—"}
              </p>
              {(cfg.type === "mechanism" || cfg.type === "sequence") && (
                <p>
                  触发机关{" "}
                  {(cfg.type === "mechanism" ? cfg.mechanismIds : cfg.sequence)
                    .map((id) => entityName(project, id))
                    .join("、")}{" "}
                  {cfg.type === "mechanism" ? cfg.mode : ""}
                </p>
              )}
              <p>
                依赖{" "}
                {dependencies.length
                  ? dependencies
                      .map((e) =>
                        entityName(
                          project,
                          project.nodes.find((n) => n.id === e.source)
                            ?.entityId ?? e.source,
                        ),
                      )
                      .join(node?.gate === "ANY" ? " 或 " : " 且 ")
                  : "无强制图前置"}
              </p>
              <p>
                执行结果{" "}
                {q.effects?.map((e) => effectText(project, e)).join("；") ||
                  q.rewards
                    .map((r) => entityName(project, r.targetId))
                    .join("、") ||
                  "未配置"}
              </p>
              <Locate project={project} puzzleId={q.id} />
            </details>
          );
        })}
        <p>
          通关效果候选 {report.goalPuzzles.map((q) => q.name).join("、") || "—"}
          ；结束节点 {report.goalNodes.length}{" "}
          个。存在替代路径时必要性须结合规则判断。
        </p>
        <Link to={"/projects/" + project.id + "/logic?tab=flow"}>
          查看房间通关逻辑
        </Link>
      </Card>
      <Card title="机关设计摘要">
        {report.mechanisms.map((m) => (
          <details key={m.id} open>
            <summary>
              {m.name} · {entityName(project, m.roomId)}
            </summary>
            <p>
              触发方式 {m.motion?.trigger.type ?? m.triggerMode ?? "对象交互"}{" "}
              {m.motion?.trigger.sourceId
                ? entityName(project, m.motion.trigger.sourceId)
                : ""}
            </p>
            {m.motion && (
              <p>
                A {JSON.stringify(m.transform.position)} / {m.transform.yaw}° →
                B {JSON.stringify(m.motion.target.position)} /{" "}
                {m.motion.target.yaw}° · 配置 {m.motion.durationMs}ms
              </p>
            )}
            {m.reveal && !usesCover(m) && (
              <p>
                隐藏面板 A {JSON.stringify(panelPoses(m).a)} → B{" "}
                {JSON.stringify(panelPoses(m).b)}
              </p>
            )}
            {m.reveal && (
              <p>
                隐藏方式 {m.reveal.mode ?? "slide"} ·{" "}
                {m.reveal.coverId
                  ? entityName(project, m.reveal.coverId)
                  : "面板"}{" "}
                · 配置 {m.reveal.durationMs}ms
              </p>
            )}
            <p>
              复位方式 {m.reset ? resetNames[m.reset.mode] : "未配置"}{" "}
              {m.reset?.mode === "auto"
                ? " / 等待 " + (m.reset.delayMs ?? 3000) + "ms"
                : ""}
            </p>
            {project.puzzles
              .filter(
                (q) =>
                  q.propId === m.id ||
                  (q.answerConfig.type === "mechanism" &&
                    q.answerConfig.mechanismIds.includes(m.id)) ||
                  (q.answerConfig.type === "sequence" &&
                    q.answerConfig.sequence.includes(m.id)),
              )
              .map((q) => (
                <p key={q.id}>
                  {q.name} →{" "}
                  {q.effects?.map((e) => effectText(project, e)).join(" → ") ||
                    "未配置动作"}
                </p>
              ))}
            {m.reset?.effects?.map((e, i) => (
              <p key={i}>
                复位 {i + 1}. {effectText(project, e)}
              </p>
            ))}
            <Locate project={project} objectId={m.id} />
          </details>
        ))}
      </Card>
      <Card title="项目检查摘要">
        {check ? (
          <>
            <Stats
              values={{
                错误: check.result.issues.filter((i) => i.severity === "ERROR")
                  .length,
                警告: check.result.issues.filter(
                  (i) => i.severity === "WARNING",
                ).length,
                建议: check.result.issues.filter((i) => i.severity === "INFO")
                  .length,
                最近检查: check.time,
                状态: check.project === project ? "当前版本" : "已过期",
              }}
            />
            <p>静态检查不能替代真实玩家测试。</p>
          </>
        ) : (
          <p>尚未进行项目检查。</p>
        )}
        <Link to={"/projects/" + project.id + "/check"}>查看项目检查</Link>
      </Card>
    </div>
  );
}
function eventName(e: TestEvent) {
  return eventLabels[e.type] ?? e.type;
}
function TestDetail({
  record: r,
  project,
}: {
  record: TestRecord;
  project: Project;
}) {
  const [category, setCategory] = useState("all"),
    [event, setEvent] = useState<TestEvent>();
  const events = r.events.filter(
    (e) =>
      category === "all" ||
      (category === "failure"
        ? e.ok === false ||
          ["reset-blocked", "mechanism-failure"].includes(e.type)
        : e.category === category),
  );
  const suggestions = observations(r);
  const count = (type: string) => r.counts[type] ?? 0;
  return (
    <div className="report-sections">
      <Card title="测试概览" extra={<Button onClick={()=>openPrintDocument(testDocument(r))}>导出本次 PDF（浏览器另存）</Button>}>
        <Tag color={r.result === "success" ? "green" : "orange"}>
          {outcomes[r.result]}
        </Tag>
        <Tag>{r.debug ? "调试" : r.fullStart ? "完整起点" : "局部起点"}</Tag>
        <Tag>{r.mode === "webgl" ? "WebGL" : "列表模式"}</Tag>
        <p>
          设计版本 {r.version}{" "}
          {r.version === designVersion(project) ? "（当前）" : "（历史版本）"}
        </p>
        <Stats
          values={{
            测试时项目: r.projectName,
            开始: date(r.startedAt),
            结束: date(r.endedAt),
            实际总耗时: duration((r.endedAt ?? r.updatedAt) - r.startedAt),
            有效探索时间: duration(r.time.explore + r.time.interaction),
            自由探索: duration(r.time.explore),
            阅读及交互: duration(r.time.interaction),
            暂停: duration(r.time.pause),
            探索房间: Object.keys(r.roomStats).length + "/" + r.rooms.length,
            完成谜题: r.solvedIds.length + "/" + r.puzzles.length,
            密码错误: count("answer-failure"),
            道具拾取: count("item-pickup"),
            道具使用: count("item-use"),
            机关触发: count("mechanism-trigger"),
            动作失败: count("action-failure"),
            安全复位阻挡: count("reset-blocked"),
          }}
        />
        <p>
          模型必要谜题完成{" "}
          {
            r.puzzles.filter((q) => q.necessary && r.solvedIds.includes(q.id))
              .length
          }
          /{r.puzzles.filter((q) => q.necessary).length}
          （静态禁用对照，复杂动态或预算不足时未确定）。直接通关效果候选完成{" "}
          {r.puzzles.filter((q) => q.goal && r.solvedIds.includes(q.id)).length}
          /{r.puzzles.filter((q) => q.goal).length}，通关结果由运行时判定。
        </p>
        <p className="muted">
          有效探索含自由移动与交互时间，暂停独立统计。房间停留含该房间内的全部时间。
        </p>
      </Card>
      <Card title="房间探索分析">
        <p>
          {r.roomOrder
            .map((id) => r.rooms.find((x) => x.id === id)?.name ?? id)
            .join(" → ")}
        </p>
        {r.rooms.map((room) => {
          const s = r.roomStats[room.id];
          return (
            <div className="report-bar-row" key={room.id}>
              <span>{room.name}</span>
              <progress
                value={s?.ms ?? 0}
                max={Math.max(
                  1,
                  ...Object.values(r.roomStats).map((s) => s.ms),
                )}
              />
              <span>
                {s ? duration(s.ms) + " / " + s.visits + " 次" : "未探索"}
              </span>
              <Locate project={project} roomId={room.id} />
            </div>
          );
        })}
      </Card>
      <Card title="谜题表现分析">
        <Table
          rowKey="id"
          pagination={false}
          size="small"
          dataSource={r.puzzles}
          columns={[
            { title: "谜题", dataIndex: "name" },
            {
              title: "状态",
              render: (_, q) =>
                (r.solvedIds.includes(q.id) ? "已完成" : "未完成") +
                (q.necessary ? " · 模型必要" : ""),
            },
            {
              title: "首次操作",
              render: (_, q) => date(r.puzzleStats[q.id]?.first),
            },
            {
              title: "完成时间",
              render: (_, q) => date(r.puzzleStats[q.id]?.completed),
            },
            {
              title: "首次至完成跨度",
              render: (_, q) => {
                const s = r.puzzleStats[q.id];
                return s?.first && s.completed
                  ? duration(s.completed - s.first)
                  : "—";
              },
            },
            {
              title: "错误尝试",
              render: (_, q) => r.puzzleStats[q.id]?.errors ?? 0,
            },
            {
              title: "提示次数",
              render: (_, q) => r.puzzleStats[q.id]?.hints ?? 0,
            },
            {
              title: "相关道具",
              render: (_, q) =>
                r.puzzleStats[q.id]?.itemIds
                  .map((id) => r.objects.find((o) => o.id === id)?.name ?? id)
                  .join("、") || "—",
            },
            {
              title: "定位",
              render: (_, q) => <Locate project={project} puzzleId={q.id} />,
            },
          ]}
        />
        <p>时间跨度包括玩家暂时离开谜题的时间。</p>
      </Card>
      <Card title="关键操作时间轴">
        <Select
          aria-label="事件类型筛选"
          value={category}
          onChange={setCategory}
          options={[
            { value: "all", label: "全部事件" },
            ...Object.entries(categories).map(([value, label]) => ({
              value,
              label,
            })),
            { value: "failure", label: "失败及阻挡" },
          ]}
        />
        {r.droppedEvents > 0 && (
          <Alert
            message={
              "时间轴达到记录上限，省略 " +
              r.droppedEvents +
              " 条；汇总计数继续累计。"
            }
            type="warning"
          />
        )}
        <Table
          size="small"
          rowKey="id"
          dataSource={events}
          pagination={{ pageSize: 15 }}
          columns={[
            { title: "时间", render: (_, e) => duration(e.at - r.startedAt) },
            { title: "事件", render: (_, e) => eventName(e) },
            {
              title: "房间",
              render: (_, e) =>
                r.rooms.find((x) => x.id === e.roomId)?.name ?? e.roomId,
            },
            { title: "对象", dataIndex: "name" },
            {
              title: "结果",
              render: (_, e) =>
                e.ok === false ? "失败" : e.ok === true ? "成功" : "—",
            },
            {
              title: "详情",
              render: (_, e) => (
                <Button size="small" onClick={() => setEvent(e)}>
                  查看详情
                </Button>
              ),
            },
          ]}
        />
        <Modal
          open={!!event}
          title={event ? eventName(event) : ""}
          onCancel={() => setEvent(undefined)}
          footer={null}
        >
          {event && (
            <>
              <p>
                {event.name} · {date(event.at)}
              </p>
              <p>
                {event.actionType ?? ""} {event.reason ?? "—"}
              </p>
              {event.durationMs !== undefined && (
                <p>实际动作时钟 {event.durationMs}ms</p>
              )}
              <Locate
                project={project}
                objectId={event.objectId}
                puzzleId={event.puzzleId}
                roomId={event.roomId}
              />
            </>
          )}
        </Modal>
      </Card>
      <Card title="体验观察与修复引导">
        {suggestions.length ? (
          suggestions.map((s, i) => (
            <div key={i} className="report-observation">
              <strong>{s.title}</strong>
              <p>{s.evidence}</p>
              <p>{s.suggestion}</p>
              <Locate
                project={project}
                objectId={s.objectId}
                puzzleId={s.puzzleId}
                roomId={s.roomId}
              />
            </div>
          ))
        ) : (
          <p>本次记录未达到观察规则阈值，暂时没有足够数据形成具体建议。</p>
        )}
        <p className="muted">单次试玩仅反映本次记录，不代表所有玩家体验。</p>
      </Card>
    </div>
  );
}
function Tests({ project, session }: { project: Project; session?: string }) {
  const { modal } = AntApp.useApp();
  const [records, setRecords] = useState<TestRecord[]>([]),
    [selected, setSelected] = useState(session),
    [filter, setFilter] = useState("all"),
    [compare, setCompare] = useState<string[]>([]),
    [loading, setLoading] = useState(true),
    [error, setError] = useState("");
  const reload = () => {
    setLoading(true);
    loadTestRecords(project.id)
      .then((data) => {
        setRecords(data);
        setLoading(false);
        setError("");
      })
      .catch((e) => {
        setLoading(false);
        setError(String(e));
      });
  };
  useEffect(reload, [project.id]);
  const list = records.filter((r) => filter === "all" || r.result === filter),
    record = records.find((r) => r.id === selected) ?? list[0],
    comparison = records.filter((r) => compare.includes(r.id));
  const remove = (id: string) =>
    modal.confirm({
      title: "删除本条测试记录？",
      okText: "确认删除",
      cancelText: "取消",
      onOk: async () => {
        await deleteTestRecord(id);
        setSelected(undefined);
        setCompare((c) => c.filter((x) => x !== id));
        reload();
      },
    });
  return (
    <div className="report-sections">
      <Card
        title="测试历史"
        loading={loading}
        extra={
          <Space>
            <Link to={"/projects/" + project.id + "/test"}>开始玩家测试</Link>
            <Button
              danger
              disabled={!records.length}
              onClick={() =>
                modal.confirm({
                  title: "清空本项目测试历史？",
                  okText: "确认清空",
                  cancelText: "取消",
                  onOk: async () => {
                    await deleteProjectTestRecords(project.id);
                    setSelected(undefined);
                    setCompare([]);
                    reload();
                  },
                })
              }
            >
              清空历史
            </Button>
          </Space>
        }
      >
        {error && <Alert type="error" message={error} />}
        <Select
          aria-label="测试结果筛选"
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setSelected(undefined);
          }}
          options={[
            { value: "all", label: "全部结果" },
            ...Object.entries(outcomes).map(([value, label]) => ({
              value,
              label,
            })),
          ]}
        />
        {!list.length ? (
          <p>
            暂无符合条件的测试记录。
            <Link to={"/projects/" + project.id + "/test"}>开始玩家测试</Link>
          </p>
        ) : (
          <Table
            rowKey="id"
            dataSource={list}
            size="small"
            pagination={{ pageSize: 10 }}
            columns={[
              {
                title: "对比",
                render: (_, r) => (
                  <Checkbox
                    checked={compare.includes(r.id)}
                    onChange={(e) =>
                      setCompare((c) =>
                        e.target.checked
                          ? [...c, r.id]
                          : c.filter((id) => id !== r.id),
                      )
                    }
                  />
                ),
              },
              { title: "开始时间", render: (_, r) => date(r.startedAt) },
              { title: "结果", render: (_, r) => outcomes[r.result] },
              {
                title: "版本",
                render: (_, r) =>
                  r.version === designVersion(project) ? "当前版本" : r.version,
              },
              {
                title: "操作",
                render: (_, r) => (
                  <Space>
                    <Button size="small" onClick={() => setSelected(r.id)}>
                      查看报告
                    </Button>
                    <Button size="small" danger onClick={() => remove(r.id)}>
                      删除记录
                    </Button>
                  </Space>
                ),
              },
            ]}
          />
        )}
      </Card>
      {comparison.length >= 2 && (
        <Card title="测试对比">
          <p>不同版本、调试/局部测试与提前退出不能直接比较通关效率。</p>
          <Table
            rowKey="id"
            pagination={false}
            dataSource={comparison}
            columns={[
              { title: "版本", dataIndex: "version" },
              { title: "结果", render: (_, r) => outcomes[r.result] },
              {
                title: "有效探索",
                render: (_, r) => duration(r.time.explore + r.time.interaction),
              },
              { title: "完成谜题", render: (_, r) => r.solvedIds.length },
              {
                title: "密码错误",
                render: (_, r) => r.counts["answer-failure"] ?? 0,
              },
              {
                title: "动作失败",
                render: (_, r) => r.counts["action-failure"] ?? 0,
              },
            ]}
          />
        </Card>
      )}
      {record && (
        <TestDetail key={record.id} project={project} record={record} />
      )}
    </div>
  );
}
export function Reports() {
  const { id } = useParams(),
    project = useWorkspace((s) => s.projects.find((p) => p.id === id)),
    [params, setParams] = useSearchParams();
  if (!project) return null;
  return (
    <main className="reports">
      <header className="report-heading">
        <div>
          <h1>设计与测试报告</h1>
          <p>{project.name}</p>
        </div>
        {params.get("tab") !== "tests" && <Button onClick={() => openPrintDocument(designDocument(project))}>导出设计 PDF（浏览器另存）</Button>}
      </header>
      <Tabs
        activeKey={params.get("tab") === "tests" ? "tests" : "design"}
        onChange={(tab) => setParams({ tab })}
        items={[
          {
            key: "design",
            label: "密室设计报告",
            children: <Design project={project} />,
          },
          {
            key: "tests",
            label: "玩家测试报告",
            children: (
              <Tests
                key={project.id}
                project={project}
                session={params.get("session") ?? undefined}
              />
            ),
          },
        ]}
      />
    </main>
  );
}
