import { useEffect, useRef, useState } from "react";
import {
  App,
  Button,
  InputNumber,
  Modal,
  Select,
  Switch,
  Tag,
  Tooltip,
} from "antd";
import { Stage, Layer, Rect, Line, Text, Circle, Group } from "react-konva";
import type Konva from "konva";
import type { Project, Room, Prop } from "../domain/types";
import { assets, templates, referencesToProp } from "../domain/scene";
import {
  connections,
  createConnection,
  mapIssues,
  origin,
  overlapRoom,
} from "../domain/map";
import { roomProblems, snap } from "../domain/geometry";
import {corridors} from '../domain/corridors';
import "../styles/map.css";
const PIX = 36;
export function GlobalMap({
  project,
  commit,
  onEnter,
  onAdd,
}: {
  project: Project;
  commit: (f: (p: Project) => Project) => void;
  onEnter: (id: string) => void;
  onAdd: (index: number) => void;
}) {
  const { message } = App.useApp(),
    stage = useRef<Konva.Stage>(null);
  const shell = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({width: 1150, height: 720});
  const [drawing, setDrawing] = useState(false);
  const [first, setFirst] = useState<string>();
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const {width, height} = entry.contentRect;
      setSize({width, height});
    });
    observer.observe(shell.current!);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!drawing) return;
    const cancel = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrawing(false);
        setFirst(undefined);
      }
    };
    window.addEventListener("keydown", cancel);
    return () => window.removeEventListener("keydown", cancel);
  }, [drawing]);
  const [selected, setSelected] = useState(project.rooms[0]?.id),
    [selectedLink, setSelectedLink] = useState<string>(),
    [source, setSource] = useState<string>(),
    [target, setTarget] = useState<string>(),
    [kind, setKind] = useState("door"),
    [zoom, setZoom] = useState(1),
    [pan, setPan] = useState({ x: 65, y: 80 }),
    [feedback, setFeedback] = useState("");
  const scale = PIX * zoom,
    links = connections(project),
    issues = mapIssues(project),
    room = project.rooms.find((x) => x.id === selected),
    link = links.find((x) => x.id === selectedLink);
  const warn = (msg: string) => {
    setFeedback(msg);
    message.warning(msg);
  };
  const updateRoom = (r: Room) => {
    if (
      ![r.width, r.depth, r.height, origin(r).x, origin(r).z].every(
        Number.isFinite,
      ) ||
      r.width <= 0 ||
      r.depth <= 0 ||
      r.height <= 0
    )
      return warn("房间尺寸必须大于 0，坐标须为有效数字");
    const conflict = overlapRoom(r, project.rooms);
    if (conflict) return warn(`与「${conflict}」重叠，请移动房间`);
    const problems = roomProblems(r, project.props);
    if (problems.length)
      return warn(`${problems.length} 件道具将超出房间，请先在单房间视角调整`);
    commit((p) => ({
      ...p,
      rooms: p.rooms.map((x) => (x.id === r.id ? r : x)),
    }));
    setFeedback("房间位置与尺寸已更新");
  };
  const addLink = (from = source, to = target) => {
    if (!from || !to) {
      setMissing(true);
      return;
    }
    const result = createConnection(project, from, to, kind);
    if (!result.prop) return warn(result.error ?? "无法连接房间");
    setMissing(false);
    setFirst(undefined);
    setDrawing(false);
    const prop = result.prop;
    commit((p) => ({ ...p, props: [...p.props, prop] }));
    setSelectedLink(prop.id);
    setFeedback(`已创建「${prop.name}」连接`);
    message.success("连接已创建，可在右侧配置入口和出口");
  };
  const updateLink = (patch: Partial<Prop>) => {
    if (!link) return;
    const next = { ...link, ...patch };
    const start = project.rooms.find((r) => r.id === next.roomId);
    const dest = project.rooms.find((r) => r.id === next.targetRoomId);
    if (!dest || !start || start.id === dest.id)
      return warn("请选择不同且有效的起始与目标房间");
    if (
      ![next.bounds.width, next.bounds.height, next.bounds.depth].every(
        (x) => Number.isFinite(x) && x > 0,
      )
    )
      return warn("连接尺寸必须大于 0");
    if (
      next.transform.position.x < 0 ||
      next.transform.position.x > start.width ||
      next.transform.position.z < 0 ||
      next.transform.position.z > start.depth
    )
      return warn("入口位置超出起始房间");
    if (
      next.exitPosition &&
      (next.exitPosition.x < 0 ||
        next.exitPosition.x > dest.width ||
        next.exitPosition.z < 0 ||
        next.exitPosition.z > dest.depth)
    )
      return warn("出口位置超出目标房间");
    commit((p) => ({
      ...p,
      props: p.props.map((x) => (x.id === link.id ? next : x)),
    }));
  };
  const number = (name: string, value: number, fn: (n: number) => void) => (
    <label>
      {name}
      <InputNumber
        aria-label={name}
        value={value}
        step={0.25}
        onChange={(v) => {
          if (v !== null) fn(v);
        }}
      />
    </label>
  );
  return (
    <div className="global-map-layout">
      <aside className="editor-panel map-side">
        <h2>地图构建</h2>{!project.rooms.length&&<p className="muted">还没有房间。选择下方模板创建第一个房间。</p>}
        <p className="muted">
          多个房间组成完整密室。拖动房间调整位置，双击进入内部。
        </p>
        <Select
          data-tour-id="room-add"
          aria-label="全局新建房间"
          placeholder="＋ 新建房间"
          value={null}
          options={templates.map(([name], i) => ({ label: name, value: i }))}
          onChange={onAdd}
        />
        <h3>创建连接</h3>
        <Button block type={drawing ? "primary" : "default"} onClick={() => {
          setDrawing(!drawing);
          setFirst(undefined);
          setMissing(false);
        }}>{drawing ? "取消连线" : "在地图上连线"}</Button>
        {drawing && <p role="status">{first ? "点击目标房间的连接点" : "点击起始房间的连接点"}</p>}
        <label>
          起始房间
          <Select
            aria-label="连接起始房间"
            status={missing && !source ? "error" : undefined}
            value={source}
            options={project.rooms.map((r) => ({ value: r.id, label: r.name }))}
            onChange={setSource}
          />
        </label>
        <label>
          目标房间
          <Select
            aria-label="连接目标房间"
            status={missing && !target ? "error" : undefined}
            value={target}
            options={project.rooms.map((r) => ({ value: r.id, label: r.name }))}
            onChange={setTarget}
          />
        </label>
        <label>
          连接类型
          <Select
            aria-label="连接类型"
            value={kind}
            options={[
              "door",
              "passwordDoor",
              "secretDoor",
              "hiddenEntrance",
              "passage",
              "corridor",
              "stairs",
            ].map((id) => ({
              value: id,
              label: id === "door" ? "普通门" : id === "passwordDoor" ? "密码门" : assets.find((a) => a.id === id)?.name,
            }))}
            onChange={value => { setKind(value); setFirst(undefined); }}
          />
        </label>
        {missing && (!source || !target) && <p className="field-error" role="alert">请选择起始房间和目标房间</p>}
        <Button type="primary" block onClick={() => addLink()}>
          ＋ 添加房间连接
        </Button>
        <h3>已有连接</h3>
        {links.length === 0 ? (
          <p className="muted">还没有连接。至少连接入口房间与下一间房。</p>
        ) : (
          links.map((x) => (
            <button
              className={`map-link-card ${selectedLink === x.id ? "selected" : ""}`}
              key={x.id}
              onClick={() => {
                setSelectedLink(x.id);
                setSelected(x.roomId);
              }}
            >
              <span>
                {x.hidden ? "◇" : "↔"} {x.name}
              </span>
              <small>
                {project.rooms.find((r) => r.id === x.roomId)?.name} →{" "}
                {project.rooms.find((r) => r.id === x.targetRoomId)?.name ??
                  "目标缺失"}
              </small>
            </button>
          ))
        )}
      </aside>
      <section className="canvas-wrap global-map-canvas">
        <div className="canvas-title">
          完整密室地图 <span>矩形房间 · 直线连接 · 单位：米</span>
        </div>
        <div className="map-canvas-toolbar">
          <Button onClick={() => setZoom((x) => Math.max(0.45, x - 0.15))}>
            －
          </Button>
          <span>{Math.round(zoom * 100)}%</span>
          <Button onClick={() => setZoom((x) => Math.min(2, x + 0.15))}>
            ＋
          </Button>
          <Button
            onClick={() => {
              setZoom(1);
              setPan({ x: 65, y: 80 });
            }}
          >
            视角复位
          </Button>
        </div>
        <div ref={shell} className="stage-shell map-stage">
          <Stage
            ref={stage}
            {...size}
            {...pan}
            draggable
            onDragEnd={e => {
              if (e.target === e.currentTarget) setPan(e.target.position());
            }}
            onWheel={(e) => {
              e.evt.preventDefault();
              setZoom((x) =>
                Math.min(
                  2,
                  Math.max(0.45, x + (e.evt.deltaY > 0 ? -0.1 : 0.1)),
                ),
              );
            }}
          >
            <Layer>
              <Group listening={false}>
              {Array.from({ length: 65 }, (_, i) => (
                <Line
                  key={`gridX${i}`}
                  points={[i * scale, -300, i * scale, 1100]}
                  stroke="#ffffff0b"
                />
              ))}
              {Array.from({ length: 50 }, (_, i) => (
                <Line
                  key={`gridZ${i}`}
                  points={[-300, i * scale, 1500, i * scale]}
                  stroke="#ffffff0b"
                />
              ))}
              </Group>
              {links.map((x) => {
                const a = project.rooms.find((r) => r.id === x.roomId),
                  b = project.rooms.find((r) => r.id === x.targetRoomId);
                if (!a || !b) return null;
                const path=corridors(project).find(c=>c.id===x.id);
                const start={x:(path?.from.x??origin(a).x+x.transform.position.x)*scale,y:(path?.from.z??origin(a).z+x.transform.position.z)*scale},end={x:(path?.to.x??origin(b).x+(x.exitPosition?.x??0))*scale,y:(path?.to.z??origin(b).z+(x.exitPosition?.z??0))*scale};
                return (
                  <Group
                    key={x.id}
                    onClick={() => {
                      setSelectedLink(x.id);
                      setSelected(x.roomId);
                    }}
                  >
                    <Line
                      points={[start.x, start.y, end.x, end.y]}
                      stroke={x.hidden ? "#d2a4ec" : "#d3b889"}
                      strokeWidth={selectedLink === x.id ? 6 : 4}
                      dash={x.hidden ? [8, 6] : undefined}
                      lineCap="round"
                    />
                    <Circle x={start.x} y={start.y} radius={6} fill="#d3b889" />
                    <Circle x={end.x} y={end.y} radius={6} fill="#d3b889" />
                    <Text
                      x={(start.x + end.x) / 2 + 8}
                      y={(start.y + end.y) / 2 - 20}
                      text={x.name}
                      fill="#ead8f5"
                      fontSize={13}
                    />
                  </Group>
                );
              })}
              {project.rooms.map((r, i) => (
                <Group
                  key={r.id}
                  x={origin(r).x * scale}
                  y={origin(r).z * scale}
                  draggable={!drawing}
                  onClick={() => {
                    setSelected(r.id);
                    setSelectedLink(undefined);
                  }}
                  onDblClick={() => !drawing && onEnter(r.id)}
                  onDragMove={(e) => {
                    const candidate = {
                      ...r,
                      origin: {
                        x: snap(e.target.x() / scale),
                        z: snap(e.target.y() / scale),
                      },
                    };
                    const conflict = overlapRoom(candidate, project.rooms);
                    setFeedback(
                      conflict
                        ? `! 与「${conflict}」重叠`
                        : `吸附到 X ${candidate.origin.x} / Z ${candidate.origin.z} 米`,
                    );
                  }}
                  onDragEnd={(e) => {
                    const candidate = {
                      ...r,
                      origin: {
                        x: snap(e.target.x() / scale),
                        z: snap(e.target.y() / scale),
                      },
                    };
                    e.target.position({
                      x: origin(r).x * scale,
                      y: origin(r).z * scale,
                    });
                    updateRoom(candidate);
                  }}
                >
                  <Rect
                    width={r.width * scale}
                    height={r.depth * scale}
                    fill={["#51483f", "#42505a", "#51455f", "#4e4c44"][i % 4]}
                    stroke={selected === r.id ? "#f4d5a5" : "#a59aaf"}
                    strokeWidth={selected === r.id ? 5 : 3}
                    cornerRadius={2}
                  />
                  <Text
                    x={12}
                    y={12}
                    width={r.width * scale - 24}
                    text={`${String(i + 1).padStart(2, "0")}  ${r.name}`}
                    fill="#f3e7e7"
                    fontSize={18}
                    fontStyle="bold"
                  />
                  <Text
                    x={12}
                    y={40}
                    text={`${r.width} × ${r.depth} m · ${project.props.filter((x) => x.roomId === r.id).length} 件组件`}
                    fill="#c8becd"
                    fontSize={12}
                  />
                  {project.entryRoomId === r.id && (
                    <Text
                      x={12}
                      y={r.depth * scale - 28}
                      text="● 玩家入口"
                      fill="#a8dec4"
                      fontSize={12}
                    />
                  )}
                  {drawing && <Circle
                    x={first ? 0 : r.width * scale}
                    y={r.depth * scale / 2}
                    radius={10}
                    hitStrokeWidth={16}
                    stroke="white"
                    strokeWidth={2}
                    fill={first === r.id ? "#74dbb8" : "#ffbd57"}
                    onClick={e => {
                      e.cancelBubble = true;
                      if (!first || first === r.id) setFirst(first ? undefined : r.id);
                      else addLink(first, r.id);
                    }}
                  />}
                </Group>
              ))}
            </Layer>
          </Stage>
          {project.rooms.length === 0 && (
            <div className="canvas-empty">
              从左侧创建房间，开始搭建密室地图。
            </div>
          )}
        </div>
        <div className="canvas-status">
          {feedback || "拖动房间定位；双击进入内部；选择连接线编辑入口与出口。"}
        </div>
      </section>
      <aside className="editor-panel property-panel map-properties">
        {link ? (
          <>
            <h2>连接组件</h2>
            <Tag>{link.hidden ? "隐藏连接" : "普通连接"}</Tag>
            <h3>{link.name}</h3>
            <label>
              组件名称
              <input
                aria-label="连接名称"
                className="map-text-input"
                value={link.name}
                onChange={(e) => updateLink({ name: e.target.value })}
              />
            </label>
            <label>
              起始房间
              <Select
                aria-label="编辑连接起始房间"
                value={link.roomId}
                options={project.rooms.map((r) => ({
                  value: r.id,
                  label: r.name,
                }))}
                onChange={(v) => {
                  if (v === link.targetRoomId)
                    return warn("起始与目标房间不能相同");
                  const room = project.rooms.find((r) => r.id === v)!;
                  updateLink({
                    roomId: v,
                    transform: {
                      ...link.transform,
                      position: {
                        ...link.transform.position,
                        x: room.width - 0.5,
                        z: room.depth / 2,
                      },
                    },
                  });
                }}
              />
            </label>
            <label>
              目标房间
              <Select
                aria-label="编辑连接目标房间"
                value={link.targetRoomId}
                options={project.rooms
                  .filter((r) => r.id !== link.roomId)
                  .map((r) => ({ value: r.id, label: r.name }))}
                onChange={(v) =>
                  updateLink({
                    targetRoomId: v,
                    exitPosition: {
                      x: 0.5,
                      z: project.rooms.find((r) => r.id === v)!.depth / 2,
                    },
                  })
                }
              />
            </label>
            <div className="property-grid">
              {number("入口 X", link.transform.position.x, (n) =>
                updateLink({
                  transform: {
                    ...link.transform,
                    position: { ...link.transform.position, x: n },
                  },
                }),
              )}
              {number("入口 Z", link.transform.position.z, (n) =>
                updateLink({
                  transform: {
                    ...link.transform,
                    position: { ...link.transform.position, z: n },
                  },
                }),
              )}
              {number("出口 X", link.exitPosition?.x ?? 0.5, (n) =>
                updateLink({
                  exitPosition: { x: n, z: link.exitPosition?.z ?? 0 },
                }),
              )}
              {number("出口 Z", link.exitPosition?.z ?? 0, (n) =>
                updateLink({
                  exitPosition: { x: link.exitPosition?.x ?? 0.5, z: n },
                }),
              )}
              {number("通道宽度", link.bounds.width, (n) =>
                updateLink({ bounds: { ...link.bounds, width: n } }),
              )}
              {number("通道高度", link.bounds.height, (n) =>
                updateLink({ bounds: { ...link.bounds, height: n } }),
              )}
            </div>
            <label>
              开启条件
              <input
                aria-label="连接开启条件"
                className="map-text-input"
                value={link.openCondition ?? ""}
                onChange={(e) => updateLink({ openCondition: e.target.value })}
              />
            </label>
            <label>
              初始状态
              <Select
                aria-label="连接初始状态"
                value={link.initialState}
                options={["开启", "关闭", "锁定"].map((value) => ({
                  value,
                  label: value,
                }))}
                onChange={(v) => updateLink({ initialState: v })}
              />
            </label>
            <label>
              双向通行{" "}
              <Switch
                aria-label="连接双向通行"
                checked={link.bidirectional ?? true}
                onChange={(v) => updateLink({ bidirectional: v })}
              />
            </label>
            <Button onClick={() => updateLink({ hidden: !link.hidden })}>
              {link.hidden ? "设为可见" : "设为隐藏"}
            </Button>{" "}
            <Button
              danger
              onClick={() => {
                const refs = referencesToProp(project, link.id);
                if (refs.length) {
                  Modal.warning({
                    title: "连接仍被引用",
                    content: `请先解除：${refs.join("、")}`,
                  });
                  return;
                }
                Modal.confirm({
                  title: `删除「${link.name}」连接？`,
                  content: "删除后可能使房间不可达，可使用撤销恢复。",
                  onOk: () => {
                    commit((p) => ({
                      ...p,
                      props: p.props.filter((x) => x.id !== link.id),
                    }));
                    setSelectedLink(undefined);
                  },
                });
              }}
            >
              删除连接
            </Button>
          </>
        ) : room ? (
          <>
            <h2>全局房间属性</h2>
            <h3>{room.name}</h3>
            <div className="property-grid">
              {number("地图 X", origin(room).x, (n) =>
                updateRoom({ ...room, origin: { ...origin(room), x: n } }),
              )}
              {number("地图 Z", origin(room).z, (n) =>
                updateRoom({ ...room, origin: { ...origin(room), z: n } }),
              )}
              {number("房间宽度", room.width, (n) =>
                updateRoom({ ...room, width: n }),
              )}
              {number("房间纵深", room.depth, (n) =>
                updateRoom({ ...room, depth: n }),
              )}
            </div>
            <Tooltip title="双击地图房间也可进入">
              <Button type="primary" onClick={() => onEnter(room.id)}>
                进入房间编辑
              </Button>
            </Tooltip>
          </>
        ) : (
          <div className="empty">选择房间或连接查看属性。</div>
        )}
        <h3>地图检查</h3>
        {issues.length ? (
          issues.map((x, i) => (
            <p className="map-issue" key={i}>
              ! {x}
            </p>
          ))
        ) : (
          <p className="map-pass">✓ 目前没有重叠、失效连接或不可达房间</p>
        )}
      </aside>
    </div>
  );
}
