import { useRef, useState, type ReactNode } from "react";
import { useSearchParams } from "react-router-dom";
import { Button, Input, Select } from "antd";
import { ClueImage } from "./ClueImage";
import { roomPose } from "../domain/hierarchy";
import { conditionNames, effectNames } from "../domain/logicLabels";
import { connect } from "../domain/logic";
import type { Condition, FlowEdge, FlowNode, Project, Prop, Puzzle, Room } from "../domain/types";
import "../styles/roomLogic.css";

type Props = {
  project: Project;
  commit: (change: (p: Project) => Project) => void;
  onEdit: (puzzle: Puzzle) => void;
};

function Evidence({ item, edge, commit, label }: {
  item: Prop;
  edge: FlowEdge;
  commit: Props["commit"];
  label: ReactNode;
}) {
  const original = item.clueText || item.description;
  const source = useRef<HTMLSpanElement>(null);
  const update = (excerpt: string) => commit(p => ({
    ...p, edges: p.edges.map(e => e.id === edge.id ? {...e, excerpt} : e),
  }));
  const capture = () => {
    const selection = window.getSelection();
    if (selection && source.current?.contains(selection.anchorNode) &&
        source.current.contains(selection.focusNode)) {
      const text = selection.toString().trim();
      if (text) update(text);
    }
  };
  const changed = edge.excerpt?.trim() && original && !original.includes(edge.excerpt.trim());
  return <div className="evidence">
    <div className="evidence-source">
      {label}
      <span ref={source} className="clue-value" onMouseUp={capture}>
        {original || (item.clueImage ? "图片线索" : "未填写信息")}
      </span>
      <button type="button" className="remove-clue" aria-label={"移除线索 " + item.name}
        onClick={() => commit(p => ({...p, edges: p.edges.filter(e => e.id !== edge.id)}))}>×</button>
    </div>
    {item.clueImage && <div className="logic-image"><ClueImage prop={item} zoomable/></div>}
    <label className="evidence-excerpt">取用片段
      <Input.TextArea aria-label={"取用片段 " + item.name} autoSize={{minRows:1}}
        value={edge.excerpt ?? ""} placeholder={original || "填写图片中的信息或观察结果"}
        onChange={e => update(e.target.value)}/>
    </label>
    {changed && <small>该片段不在当前原文中，请核对。</small>}
  </div>;
}

function addClue(p: Project, puzzle: Puzzle, prop: Prop) {
  const nodes = [...p.nodes];
  function node(type: "explore" | "puzzle", entityId: string) {
    const existing = nodes.find(n => n.entityId === entityId &&
      (n.type === type || (type === "explore" && n.type === "interaction")));
    if (existing) return existing.id;
    const entry: FlowNode = {
      id: crypto.randomUUID(), projectId: p.id, type, entityId, gate: "ALL",
      position: { x: type === "explore" ? 100 : 420, y: nodes.length * 120 },
    };
    nodes.push(entry);
    return entry.id;
  }
  const source = node("explore", prop.id);
  const target = node("puzzle", puzzle.id);
  const { edge } = connect({ ...p, nodes }, source, target);
  return edge ? { ...p, nodes, edges: [...p.edges, edge] } : p;
}

function Plan({project, room, active, select}: {
  project: Project;
  room: Room;
  active?: Prop;
  select: (prop: Prop) => void;
}) {
  const objects = project.props.filter(item => item.roomId === room.id);
  const aspect = room.width / room.depth;
  return <div className="plan-frame">
    <div className="room-plan" aria-label={room.name + "平面图"}
      style={{ aspectRatio: aspect, width: "100%", maxWidth: 390 * aspect,
        backgroundSize: 100 / room.width + "% " + 100 / room.depth + "%" }}>
      {objects.map(item => {
        const { position, yaw } = roomPose(project, item);
        const selected = active?.id === item.id;
        const { width, depth } = item.bounds;
        return <button key={item.id} type="button" title={item.name}
          aria-label={"定位" + item.name} aria-pressed={selected}
          className={item.parentId ? "plan-item nested" : "plan-item"}
          onClick={() => select(item)}
          style={{
            left: position.x / room.width * 100 + "%",
            top: position.z / room.depth * 100 + "%",
            width: width * item.transform.scale.x / room.width * 100 + "%",
            height: depth * item.transform.scale.z / room.depth * 100 + "%",
          }}>
          <span className="plan-outline" style={{transform: "rotate(" + yaw + "deg)"}}/>
          {(!item.parentId || selected) && <span className="plan-name">{item.name}</span>}
        </button>;
      })}
    </div>
  </div>;
}

export function RoomLogic({project, commit, onEdit}: Props) {
  const [params, setParams] = useSearchParams();
  const [activeId, setActiveId] = useState<string>();
  const plan = useRef<HTMLDivElement>(null);
  function locate(item: Prop) {
    setActiveId(item.id);
    const bounds = plan.current?.getBoundingClientRect();
    if (bounds && (bounds.top < 0 || bounds.bottom > window.innerHeight))
      plan.current?.scrollIntoView({block: "center"});
  }
  const node = project.nodes.find(n => n.id === params.get("node"));
  const prop = (id?: string) => project.props.find(item => item.id === id);
  const room = project.rooms.find(r => r.id === (params.get("room") ??
    project.puzzles.find(q => q.id === node?.entityId)?.roomId ??
    prop(node?.entityId)?.roomId ?? node?.entityId)) ??
    project.rooms.find(r => r.id === project.entryRoomId) ?? project.rooms[0];
  if (!room) return <div className="empty">请先在空间设计中创建房间。</div>;
  const active = prop(activeId ?? node?.entityId);
  const visibleRoom = project.rooms.find(r => r.id === active?.roomId) ?? room;
  const puzzles = project.puzzles.filter(q => q.roomId === room.id);
  const objectLink = (id?: string): ReactNode => {
    const item = prop(id);
    if (!item) return project.rooms.find(r => r.id === id)?.name ??
      project.puzzles.find(q => q.id === id)?.name ??
      project.chapters.find(c => c.id === id)?.title ??
      project.items.find(i => i.id === id)?.name ?? "未关联";
    return <button type="button" className="logic-object"
      aria-pressed={item.id === active?.id} onClick={() => locate(item)}>
      {item.name}
    </button>;
  };
  function condition(c: Condition): ReactNode {
    if ("children" in c) return <span>（{c.children.map((child, i) =>
      <span key={i}>{i > 0 && (c.type === "All" ? " 且 " : " 或 ")}{condition(child)}</span>
    )}）</span>;
    return <>{conditionNames[c.type]} {objectLink(c.targetId)}</>;
  }
  function answer(q: Puzzle) {
    const config = q.answerConfig;
    if ("answer" in config) return <strong>{config.answer || "待填写"}</strong>;
    if (config.type === "key") return <>使用 {objectLink(config.keyId)}</>;
    const ids = config.type === "items" ? config.itemIds :
      config.type === "sequence" ? config.sequence : config.mechanismIds;
    const divider = config.type === "sequence" || (config.type === "items" && config.ordered)
      ? " → " : config.type === "mechanism" && config.mode === "ANY" ? " 或 " : " ＋ ";
    return ids.length ? ids.map((id, i) => <span key={i}>{i > 0 && divider}
      {config.type === "sequence" && config.presentation === "cards"
        ? config.options.find(card => card.id === id)?.label : objectLink(id)}
    </span>) : "待配置";
  }

  function step(q: Puzzle, index: number) {
    const targets = project.nodes.filter(n => n.type === "puzzle" && n.entityId === q.id);
    const links = project.edges.filter(e => targets.some(n => n.id === e.target))
      .map(edge => ({edge, source: project.nodes.find(n => n.id === edge.source)}));
    const hints = links.filter(({edge}) => !edge.kind || edge.kind === "hint");
    const clues = hints.flatMap(({edge, source}) => {
      const item = prop(source?.entityId);
      return item ? [{edge, item}] : [];
    });
    const available = project.props.filter(item =>
      item.id !== q.propId && !clues.some(c => c.item?.id === item.id));
    const target = q.propId ?? project.props.find(item => item.puzzleId === q.id)?.id;
    const fragments = clues.map(({edge, item}) =>
      edge.excerpt?.trim() || item.clueText.trim() || item.description.trim());
    const combined = fragments.join("");
    const joined = clues.length > 1 && "answer" in q.answerConfig &&
      combined === q.answerConfig.answer && fragments.every(Boolean);
    return <article className="logic-step" key={q.id}>
      <header><h3>{index + 1}. {q.name || "未命名谜题"}</h3>
        <Button size="small" onClick={() => onEdit(q)}>编辑谜题</Button>
      </header>
      <div className="logic-line"><b>线索</b>
        <div className="logic-clues">
          {hints.filter(({source}) => source?.type === "puzzle").map(({source, edge}) => {
            const previous = project.puzzles.find(p => p.id === source?.entityId);
            return previous && <span key={edge.id}>来自 {objectLink(previous.propId ?? previous.id)} · {answer(previous)}</span>;
          })}
          {clues.length > 0 && <small className="evidence-help">拖选原文中的关键内容，或直接填写片段。留空时取用全文。</small>}
          {clues.map(({edge, item}) => <Evidence key={edge.id} edge={edge} item={item}
            commit={commit} label={objectLink(item.id)}/>)}
          <Select aria-label={"添加线索 " + q.name} placeholder="＋ 添加线索" showSearch
            optionFilterProp="label" value={undefined}
            options={available.map(item => ({ value: item.id, label: item.name + " · " +
              project.rooms.find(r => r.id === item.roomId)?.name }))}
            onChange={id => {
              const item = prop(id);
              if (item) commit(p => addClue(p, q, item));
            }}/>
        </div>
      </div>
      {q.hints.filter(Boolean).map((hint, i) => <div className="logic-line" key={i}>
        <b>提示</b><div>{hint}</div>
      </div>)}
      {q.conditions && <div className="logic-line"><b>前提</b><div>{condition(q.conditions)}</div></div>}
      {links.filter(({edge}) => edge.kind === "prerequisite").map(({edge, source}) =>
        <div className="logic-line" key={edge.id}><b>前提</b><div>{objectLink(source?.entityId)}</div></div>)}
      <div className="logic-line"><b>推理</b>
        <div>
          {clues.length > 0 && <div className="evidence-chain">
            {clues.map(({edge, item}, i) => <span key={edge.id}>
              {i > 0 && " ＋ "}{objectLink(item.id)} 「{fragments[i] || "待填写"}」
            </span>)}
            {joined && <> → 按顺序拼接 → <strong>{combined}</strong></>}
          </div>}
          <Input.TextArea aria-label={"推理过程 " + q.name} autoSize={{minRows:1}}
            placeholder="说明这些片段如何组合、推导出答案"
            value={q.description} onChange={e => {
              const description = e.target.value;
              commit(p => ({...p, puzzles: p.puzzles.map(item =>
                item.id === q.id ? {...item, description} : item)}));
            }}/>
        </div>
      </div>
      <div className="logic-line"><b>答案</b><div>{answer(q)} <span className="logic-arrow">→</span> {objectLink(target)}</div></div>
      {!!q.effects?.length && <div className="logic-line"><b>结果</b>
        <div className="logic-effects">{q.effects.map((effect, i) => <span key={i}>
          {effectNames[effect.type]} {"targetId" in effect ? objectLink(effect.targetId) :
            effect.type === "ShowMessage" ? effect.message : null}
        </span>)}</div>
      </div>}
    </article>;
  }

  return <section className="room-logic">
    <header><h2>房间平面图</h2>
      <Select aria-label="通关房间" value={room.id} options={project.rooms.map(r => ({label:r.name, value:r.id}))}
        onChange={id => { setActiveId(undefined); setParams({tab:"flow", room:id}); }}/>
    </header>
    <div ref={plan}>
      <Plan project={project} room={visibleRoom} active={active} select={locate}/>
    </div>
    <div className="plan-location" role="status">
      {active ? <>{visibleRoom.name} · {active.parentId && <>{objectLink(active.parentId)} / </>}
        <strong>{active.name}</strong> {active.clueText && " · " + active.clueText}</> :
        "点击下方线索或对象，在图中定位"}
      {visibleRoom.id !== room.id && <Button size="small" onClick={() => setActiveId(undefined)}>返回{room.name}</Button>}
    </div>
    <h2>{room.name} · 通关逻辑</h2>
    {puzzles.length ? puzzles.map(step) : <div className="empty">此房间还没有谜题，可在谜题管理中添加。</div>}
  </section>;
}
