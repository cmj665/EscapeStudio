import { useState } from "react";
import { Button, Input, Tag } from "antd";
import type { Project, Prop } from "../domain/types";
import { FolderOutlined, FileOutlined, FolderOpenOutlined } from "@ant-design/icons";
import { childrenOf, descendants } from "../domain/hierarchy";
import "../styles/hierarchy.css";
function guides(depth: number) {
  return Array.from({length: depth}, (_, index) => {
    const x = 17 + index * 16;
    return `linear-gradient(90deg, transparent ${x}px, #a497b775 ${x}px ${x + 1}px, transparent ${x + 1}px)`;
  }).join(", ");
}

export function SceneHierarchy({
  project,
  roomId,
  selectedId,
  onSelect,
  onLocate,
  onDropItem,
  onDropAsset,
  onCopy,
  onDelete,
  onRename,
}: {
  project: Project;
  roomId?: string;
  selectedId?: string;
  onSelect: (id: string, roomId: string) => void;
  onLocate: (id: string, roomId: string) => void;
  onDropItem: (
    id: string,
    parentId?: string,
    roomId?: string,
    slotId?: string,
  ) => void;
  onDropAsset: (assetId: string, parentId: string, slotId?: string) => void;
  onCopy: (id: string) => void;
  onDelete: (id: string) => void;
  onRename: (id: string, name: string) => void;
}) {
  const [query, setQuery] = useState(""),
    [collapsed, setCollapsed] = useState<Set<string>>(new Set()),
    [editing, setEditing] = useState<string>(),
    [name, setName] = useState(""),
    [draggingId, setDraggingId] = useState<string>(),
    [hover, setHover] = useState<string>();
  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const roots = (id: string) =>
    project.props.filter((x) => x.roomId === id && !x.parentId);
  const node = (item: Prop, depth = 0): React.ReactNode => {
    const children = childrenOf(project, item.id),
      asset = project.assets.find((a) => a.id === item.assetId),
      matches =
        !query ||
        item.name.toLowerCase().includes(query.toLowerCase()) ||
        descendants(project, item.id).some((x) =>
          x.name.toLowerCase().includes(query.toLowerCase()),
        );
    if (!matches) return null;
    return (
      <div key={item.id}>
        <div
          className={`tree-node ${selectedId === item.id ? "selected" : ""} ${hover === item.id ? "drop-target" : ""}`}
          data-instance-id={item.id}
          style={{ paddingLeft: 8 + depth * 16, backgroundImage: guides(depth) }}
          draggable
          onPointerDown={() => setDraggingId(item.id)}
          onDragStart={(e) => {
            e.stopPropagation();
            e.dataTransfer.setData("instanceId", item.id);
            e.dataTransfer.effectAllowed = "move";
          }}
          onDragEnd={() => setDraggingId(undefined)}
          onDragOver={(e) => {
            e.preventDefault();
            setHover(item.id);
          }}
          onDragLeave={() => setHover(undefined)}
          onDrop={(e) => {
            e.preventDefault();
            e.stopPropagation();
            setHover(undefined);
            const id = e.dataTransfer.getData("instanceId")
              ? (draggingId ?? e.dataTransfer.getData("instanceId"))
              : "";
            const assetId = e.dataTransfer.getData("assetId");
            setDraggingId(undefined);
            if (id && id !== item.id) onDropItem(id, item.id);
            else if (assetId) onDropAsset(assetId, item.id);
          }}
          onClick={() => onSelect(item.id, item.roomId)}
          onDoubleClick={() => onLocate(item.id, item.roomId)}
        >
          <button
            className="tree-toggle"
            aria-label={`${collapsed.has(item.id) ? "展开" : "折叠"} ${item.name}`}
            onClick={(e) => {
              e.stopPropagation();
              toggle(item.id);
            }}
          >
            {children.length ? (collapsed.has(item.id) ? "▸" : "▾") : "·"}
          </button>
          <span className="tree-glyph">
            {asset?.canContain || item.storageSlots?.length || children.length
              ? collapsed.has(item.id) ? <FolderOutlined/> : <FolderOpenOutlined/>
              : <FileOutlined/>}
          </span>
          {editing === item.id ? (
            <Input
              size="small"
              aria-label="重命名组件"
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
              onClick={(e) => e.stopPropagation()}
              onPressEnter={(e) => {
                e.stopPropagation();
                onRename(item.id, name);
                setEditing(undefined);
              }}
              onBlur={() => {
                if (name.trim()) onRename(item.id, name);
                setEditing(undefined);
              }}
            />
          ) : (
            <span className="tree-name" data-tour-id={"node-" + item.id}>{item.name}</span>
          )}
          {item.hidden ||
          item.placementType === "inside" ||
          item.placementType === "behind" ? (
            <span title="隐藏或容器内部">◌</span>
          ) : null}
          {item.initialState === "锁定" ? <span title="已锁定">⌑</span> : null}
          {children.length > 0 && <Tag>{children.length}</Tag>}
          <div className="tree-actions">
            <button
              aria-label={`定位 ${item.name}`}
              title="定位"
              onClick={(e) => {
                e.stopPropagation();
                onLocate(item.id, item.roomId);
              }}
            >
              ⌖
            </button>
            <button
              aria-label={`重命名 ${item.name}`}
              title="重命名"
              onClick={(e) => {
                e.stopPropagation();
                setEditing(item.id);
                setName(item.name);
              }}
            >
              ✎
            </button>
            <button
              aria-label={`复制 ${item.name}`}
              title="复制"
              onClick={(e) => {
                e.stopPropagation();
                onCopy(item.id);
              }}
            >
              ⧉
            </button>
            <button
              aria-label={`删除 ${item.name}`}
              title="删除"
              onClick={(e) => {
                e.stopPropagation();
                onDelete(item.id);
              }}
            >
              ×
            </button>
          </div>
        </div>
        {!collapsed.has(item.id) && (
          <>
            {item.storageSlots?.map((slot) => (
              <div key={slot.id}>
                <div
                  className={hover === slot.id ? "tree-slot drop-target" : "tree-slot"}
                  data-parent-id={item.id}
                  data-slot-id={slot.id}
                  data-tour-id={"slot-" + item.id + "-" + slot.id}
                  style={{ paddingLeft: 20 + (depth + 1) * 16, backgroundImage: guides(depth + 1) }}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setHover(slot.id);
                  }}
                  onDragLeave={() => setHover(undefined)}
                  onDrop={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    setHover(undefined);
                    const id = e.dataTransfer.getData("instanceId")
                        ? (draggingId ?? e.dataTransfer.getData("instanceId"))
                        : "",
                      assetId = e.dataTransfer.getData("assetId");
                    setDraggingId(undefined);
                    if (id) onDropItem(id, item.id, undefined, slot.id);
                    else if (assetId) onDropAsset(assetId, item.id, slot.id);
                  }}
                >
                  <FolderOpenOutlined/> {slot.name}{" "}
                  <small>
                    {children.filter((x) => x.slotId === slot.id).length}/
                    {slot.capacity}
                  </small>
                </div>
                {children
                  .filter((x) => x.slotId === slot.id)
                  .map((x) => node(x, depth + 2))}
              </div>
            ))}
            {children.filter((x) => !x.slotId).map((x) => node(x, depth + 1))}
          </>
        )}
      </div>
    );
  };
  return (
    <section className="scene-tree">
      <div className="panel-head">
        <h2>场景对象树</h2>
        <span className="muted">{project.props.length} 个实例</span>
      </div>
      <Input
        aria-label="搜索场景对象"
        placeholder="搜索对象名称"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="tree-scroll">
        {project.rooms.map((room) => (
          <div key={room.id}>
            <div
              className={`tree-room ${room.id === roomId ? "current" : ""} ${hover === room.id ? "drop-target" : ""}`}
              onDragOver={e => { e.preventDefault(); setHover(room.id); }}
              onDragLeave={() => setHover(undefined)}
              onDrop={(e) => {
                e.preventDefault();
                const id = e.dataTransfer.getData("instanceId")
                  ? (draggingId ?? e.dataTransfer.getData("instanceId"))
                  : "";
                setDraggingId(undefined);
                setHover(undefined);
                if (id) onDropItem(id, undefined, room.id);
              }}
            >
              <button
                aria-label={`${collapsed.has(room.id) ? "展开" : "折叠"}房间 ${room.name}`}
                onClick={() => toggle(room.id)}
              >
                {collapsed.has(room.id) ? "▸" : "▾"}
              </button>
              <strong onClick={() => toggle(room.id)}>⌂ {room.name}</strong>
              <small>{roots(room.id).length}</small>
            </div>
            {!collapsed.has(room.id) && roots(room.id).map((x) => node(x, 1))}
          </div>
        ))}
      </div>
      <p className="muted micro">
        点击选中，双击定位；拖到容器改变从属，拖到房间移出容器。节点右侧可重命名、复制或删除。
      </p>
      <Button size="small" onClick={() => setCollapsed(new Set())}>
        全部展开
      </Button>
    </section>
  );
}
