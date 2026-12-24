import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { App, Button, Input, InputNumber, Modal, Select, Tag } from "antd";
import { useWorkspace } from "../store/useWorkspace";
import { editableTarget, useHistory } from "../store/useHistory";
import { makeChapter, referencesToChapter } from "../domain/scene";
import { uid } from "../domain/projects";
import type { Chapter } from "../domain/types";
export function Story() {
  const { id = "" } = useParams(),
    p = useWorkspace((s) => s.projects.find((x) => x.id === id))!,
    h = useHistory(),
    { message } = App.useApp();
  const [selected, setSelected] = useState<string>(),
    [drag, setDrag] = useState<string>(),
    [over, setOver] = useState<string>(),
    [preview, setPreview] = useState(false);
  const chapters = [...p.chapters].sort((a, b) => a.order - b.order),
    active = chapters.find((x) => x.id === selected) ?? chapters[0];
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (editableTarget(e.target) || !(e.ctrlKey || e.metaKey)) return;
      if (e.key.toLowerCase() === 'z') { e.preventDefault(); if(e.shiftKey) h.redo(id); else h.undo(id); }
      if (e.key.toLowerCase() === 'y') { e.preventDefault(); h.redo(id); }
    };
    window.addEventListener('keydown',key);
    return () => window.removeEventListener('keydown',key);
  },[id,h]);
  const commit = (f: (c: Chapter) => Chapter) => {
    if (active)
      h.commit(id, (p) => ({
        ...p,
        chapters: p.chapters.map((c) => (c.id === active.id ? f(c) : c)),
      }));
  };
  const add = () => {
    const c = makeChapter(id, chapters.length);
    h.commit(id, (p) => ({ ...p, chapters: [...p.chapters, c] }));
    setSelected(c.id);
    message.success("已添加章节");
  };
  const remove = () => {
    if (!active) return;
    const refs = referencesToChapter(p, active.id);
    if (refs.length) {
      Modal.warning({
        title: "无法删除被引用的章节",
        content: `请先解除：${refs.join("、")}`,
      });
      return;
    }
    Modal.confirm({
      title: `删除「${active.title}」？`,
      content: "可使用撤销恢复。",
      onOk: () => {
        h.commit(id, (p) => ({
          ...p,
          chapters: p.chapters
            .filter((c) => c.id !== active.id)
            .map((c, i) => ({ ...c, order: i })),
        }));
        setSelected(undefined);
      },
    });
  };
  const reorder = (from: string, to: string) => {
    if (from === to) return;
    const list = [...chapters];
    const index = list.findIndex((x) => x.id === from),
      target = list.findIndex((x) => x.id === to);
    if (index < 0 || target < 0) return;
    list.splice(target, 0, list.splice(index, 1)[0]);
    h.commit(id, (p) => ({
      ...p,
      chapters: p.chapters.map((c) => ({
        ...c,
        order: list.findIndex((x) => x.id === c.id),
      })),
    }));
    setOver(undefined);
    setDrag(undefined);
    message.success("章节顺序已更新");
  };
  const story = p.story ?? {
    world: "",
    playerRole: "",
    finalGoal: "",
    npcRoles: "",
  };
  return (
    <main className="editor-page">
      <div className="eyebrow">02 / NARRATIVE DESIGN</div>
      <h1>故事剧情编辑器</h1>
      <p className="muted">
        把世界观、玩家身份与章节线索串成一条可以探索的故事。
      </p>
      <div className="quick-actions"><Button disabled={!h.canUndo(id)} onClick={()=>h.undo(id)}>↶ 撤销</Button><Button disabled={!h.canRedo(id)} onClick={()=>h.redo(id)}>↷ 重做</Button></div>
      <div className="story-brief panel">
        <h2>故事设定</h2>
        <div className="editor-grid">
          {(
            [
              ["world", "世界观"],
              ["playerRole", "玩家身份"],
              ["finalGoal", "最终任务"],
              ["npcRoles", "NPC 角色信息"],
            ] as const
          ).map(([key, label]) => (
            <label key={key} data-tour-id={key === "finalGoal" ? "story-goal" : undefined}>
              {label}
              <Input.TextArea
                aria-label={label}
                rows={2}
                value={story[key]}
                onChange={(e) =>
                  h.commit(id, (p) => ({
                    ...p,
                    story: { ...story, [key]: e.target.value },
                  }))
                }
              />
            </label>
          ))}
        </div>
      </div>
      <div className="story-layout">
        <aside className="editor-panel">
          <div className="panel-head">
            <h2>
              剧情章节 <Tag>{chapters.length}</Tag>
            </h2>
            <Button onClick={add}>＋ 新增</Button>
          </div>
          {chapters.length === 0 ? (
            <div className="empty compact">
              <p>还没有章节，先创建序章。</p>
              <Button onClick={add}>添加第一章</Button>
            </div>
          ) : (
            chapters.map((c, i) => (
              <button
                key={c.id}
                draggable
                onDragStart={() => setDrag(c.id)}
                onDragEnd={() => {
                  setDrag(undefined);
                  setOver(undefined);
                }}
                onDragOver={(e) => {
                  e.preventDefault();
                  setOver(c.id);
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  if (drag) reorder(drag, c.id);
                }}
                className={`chapter-card ${active?.id === c.id ? "selected" : ""} ${over === c.id ? "drop-target" : ""}`}
                onClick={() => setSelected(c.id)}
              >
                <small>
                  ☰ {String(i + 1).padStart(2, "0")} · {c.minutes ?? 5} 分钟
                </small>
                <strong>{c.title || "未命名章节"}</strong>
                <span>
                  {c.content.trim() ? "✓ 已填写剧情" : "! 待完善剧情"}
                </span>
              </button>
            ))
          )}
          <p className="muted micro">
            拖动卡片排序；按住鼠标移到目标章节上方。
          </p>
        </aside>
        <section className="editor-panel story-edit">
          {active ? (
            <>
              <div className="panel-head">
                <h2>编辑章节</h2>
                <div>
                  <Button
                    onClick={() => {
                      const copy = {
                        ...structuredClone(active),
                        id: uid(),
                        title: `${active.title} · 副本`,
                        order: chapters.length,
                      };
                      h.commit(id, (p) => ({
                        ...p,
                        chapters: [...p.chapters, copy],
                      }));
                      setSelected(copy.id);
                    }}
                  >
                    复制
                  </Button>{" "}
                  <Button danger onClick={remove}>
                    删除
                  </Button>
                </div>
              </div>
              <label>
                章节标题
                <Input
                  aria-label="章节标题"
                  value={active.title}
                  onChange={(e) =>
                    commit((c) => ({ ...c, title: e.target.value }))
                  }
                />
              </label>
              <label>
                玩家可见剧情文本
                <Input.TextArea
                  aria-label="玩家可见剧情文本"
                  rows={7}
                  value={active.content}
                  onChange={(e) =>
                    commit((c) => ({ ...c, content: e.target.value }))
                  }
                />
              </label>
              <label>
                玩家目标
                <Input.TextArea
                  aria-label="玩家目标"
                  rows={2}
                  value={active.playerGoal}
                  onChange={(e) =>
                    commit((c) => ({ ...c, playerGoal: e.target.value }))
                  }
                />
              </label>
              <div className="editor-grid">
                <label>
                  触发条件
                  <Select
                    aria-label="触发条件"
                    value={active.trigger ?? "开始"}
                    options={[
                      "开始",
                      "进入房间",
                      "关联谜题完成",
                      "手动/待配置",
                    ].map((value) => ({ value, label: value }))}
                    onChange={(v) => commit((c) => ({ ...c, trigger: v }))}
                  />
                </label>
                <label>
                  预计体验时长（分钟）
                  <InputNumber
                    aria-label="预计体验时长"
                    min={1}
                    value={active.minutes}
                    onChange={(v) => commit((c) => ({ ...c, minutes: v ?? 1 }))}
                  />
                </label>
                <label>
                  关联房间
                  <Select
                    aria-label="关联房间"
                    allowClear
                    value={active.roomId}
                    options={p.rooms.map((r) => ({
                      value: r.id,
                      label: r.name,
                    }))}
                    onChange={(v) => commit((c) => ({ ...c, roomId: v }))}
                  />
                </label>
                <label>
                  关联道具
                  <Select
                    aria-label="关联道具"
                    allowClear
                    value={active.propId}
                    options={p.props
                      .filter(
                        (x) => !active.roomId || x.roomId === active.roomId,
                      )
                      .map((x) => ({ value: x.id, label: x.name }))}
                    onChange={(v) => commit((c) => ({ ...c, propId: v }))}
                  />
                </label>
              </div>
              {active.trigger === "关联谜题完成" && (
                <p className="muted">
                  章节已记录触发意图。请在「谜题与机关」中配置推进剧情效果。
                </p>
              )}
            </>
          ) : (
            <div className="empty">选择或创建章节开始编辑。</div>
          )}
        </section>
        <aside className="editor-panel">
          <div className="panel-head">
            <h2>时间轴预览</h2>
            <Button onClick={() => setPreview(true)}>玩家视角</Button>
          </div>
          {chapters.map((c, i) => (
            <div key={c.id} className="timeline">
              <small>
                {String(i + 1).padStart(2, "0")} · {c.trigger}
              </small>
              <strong>{c.title}</strong>
              <p>{c.playerGoal || "待配置玩家目标"}</p>
            </div>
          ))}
          <Link to={`/projects/${id}/rooms`}>下一步：布置房间 →</Link>
        </aside>
      </div>
      <Modal
        open={preview}
        title="玩家视角 · 剧情预览"
        footer={null}
        onCancel={() => setPreview(false)}
      >
        {chapters.map((c) => (
          <section key={c.id}>
            <h3>{c.title}</h3>
            <p>{c.content || "该章节尚未写入玩家可见文本。"}</p>
          </section>
        ))}
      </Modal>
    </main>
  );
}
