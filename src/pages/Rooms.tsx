import {usesCover,panelRoomPose,panelLocalPose,hiddenDoorIssues} from '../domain/hiddenDoor';
import { Component,lazy,Suspense,useEffect, useRef, useState,type ReactNode } from "react";
import { useLocation, useParams, useSearchParams, Link } from "react-router-dom";
import {
  App,
  Button,
  Collapse,
  Input,
  InputNumber,
  Modal,
  Select,
  Switch,
  Slider,
  Tooltip,
} from "antd";
import { Stage, Layer, Rect, Text, Line, Circle, Group } from "react-konva";
import type Konva from "konva";
import { readRoomDraft, roomDraftValidity } from "../domain/walkthrough";
import { useLearning } from "../store/useLearning";
import { useWorkspace } from "../store/useWorkspace";
import { editableTarget, useHistory } from "../store/useHistory";
import {
  makeProp,
  makeRoom,
  referencesToProp,
  referencesToRoom,
  templates,
} from "../domain/scene";
import {
  footprint,
  placementError,
  roomProblems,
  screenToWorld,
  snap,
  worldToScreen,
} from "../domain/geometry";
import { uid } from "../domain/projects";
import { CustomAsset } from "./CustomAsset";
import { GlobalMap } from "./GlobalMap";
import { mapIssues, overlapRoom, origin } from "../domain/map";
import { setRelation, type PropRelation } from "../domain/relations";
import { SceneHierarchy } from "./SceneHierarchy";
import { PropMechanismEditor } from "./PropMechanismEditor";
import { useRoomColumns } from "./RoomColumns";
import type {DropHit} from '../features/scene3d/Scene3D';
import {transformError,worldToRoom,isOpening,snapOpening,openingError} from '../features/scene3d/sceneMath';
import {initialRun} from '../domain/puzzleEngine';
import {eased,interpolatePose,initialPose,motionPathError,targetPose} from '../domain/motion';
import {MotionEditor} from './MotionEditor';
import {
  addInstance,
  childrenOf,
  descendants,
  duplicateSubtree,
  moveExisting,
  removeInstance,
  roomPose,
  type NestMode,
} from "../domain/hierarchy";
import type { Asset, Project, Prop, Room, StorageSlot } from "../domain/types";
import "../styles/editors.css";
import "../styles/container.css";
const PIX = 72;
const Scene3D=lazy(()=>import('../features/scene3d/Scene3D'));
class SceneBoundary extends Component<{children:ReactNode;onFallback:()=>void},{error?:string}>{
  state:{error?:string}={};
  static getDerivedStateFromError(error:Error){return{error:error.message}}
  render(){return this.state.error?<div className="scene3d-error" role="alert">三维场景无法运行：{this.state.error}<Button onClick={this.props.onFallback}>返回 2D 编辑</Button></div>:this.props.children}
}
const canRender3D=()=>{try{const canvas=document.createElement('canvas');return !!(canvas.getContext('webgl2')||canvas.getContext('webgl'))}catch{return false}};
const colors: Record<string, string> = {
  家具: "#8271a0",
  机关: "#b29668",
  线索: "#849e9c",
  建筑: "#a67f86",
  建筑组件: "#a67f86",
  装饰: "#706d90",
};
export function Rooms({initialView='2d'}:{initialView?:'2d'|'3d'}) {
  const [locationParams]=useSearchParams();
  const locationKey = useLocation().key;
  const { id = "" } = useParams(),
    p = useWorkspace((s) => s.projects.find((x) => x.id === id))!,
    history = useHistory(),
    { message } = App.useApp();
  const assets = p.assets;
  const [initial3D]=useState(()=>initialView==='3d'&&canRender3D());
  const [roomId, setRoomId] = useState<string|undefined>(locationParams.get('room')??undefined),
    [view, setView] = useState<"map" | "room">(initialView==='3d' ? 'room' : 'map'),
    [spaceView,setSpaceView]=useState<'2d'|'3d'>(initial3D?'3d':'2d'),
    [focus3D,setFocus3D]=useState<string|undefined>(locationParams.get("prop")?locationParams.get("prop")+":check":undefined),
    [threePreview,setThreePreview]=useState<{id:string;transform:Prop['transform']}>(),
    [motionDraft,setMotionDraft]=useState<{id:string;transform:Prop['transform']}>(),
    [motionPlaying,setMotionPlaying]=useState(false),
    [motionProgress,setMotionProgress]=useState(0),
    [panelEditingA,setPanelEditingA]=useState(false),
    [motionPreviewing,setMotionPreviewing]=useState(false),
    [webglError,setWebglError]=useState(initialView==='3d'&&!initial3D?'当前浏览器无法创建 WebGL 上下文，请继续使用 2D 编辑。':''),
    [propId, setPropId] = useState<string|undefined>(locationParams.get('prop')??undefined),
    [category, setCategory] = useState("全部"),
    [search, setSearch] = useState(""),
    [zoom, setZoom] = useState(1),
    [pan, setPan] = useState({ x: 40, y: 40 }),
    [warning, setWarning] = useState(""),
    [preview, setPreview] = useState<{
      assetId: string;
      x: number;
      z: number;
      error: string;
    }>(),
    [dragAsset, setDragAsset] = useState<string>(),
    [dragPreview, setDragPreview] = useState<{
      id: string;
      x: number;
      z: number;
    }>(),
    [assetLibraryOpen, setAssetLibraryOpen] = useState(true),
    [recentAssets, setRecentAssets] = useState<string[]>([]),
    [xray, setXray] = useState(!!locationParams.get('prop')),
    [pendingPlacement, setPendingPlacement] = useState<{
      assetId?: string;
      instanceId?: string;
      parentId: string;
      x: number;
      z: number;
    }>(),
    [placementMode, setPlacementMode] = useState<NestMode>("inside"),
    [placementSlot, setPlacementSlot] = useState<string>(),
    [deleteTargetId, setDeleteTargetId] = useState<string>(),
    [containerAsset, setContainerAsset] = useState("key"),
    [help, setHelp] = useState(
      () => initialView==='2d' && localStorage.getItem("escape-rooms-help") !== "dismissed",
    );
  const stage = useRef<Konva.Stage>(null);
  const columns = useRoomColumns(view === "room");
  const motionFrame=useRef<number|undefined>(undefined);
  const guided = useLearning(s => s.activeWalkthrough === id && s.walkthroughs[id]?.status === "active" ? s.walkthroughs[id].step : undefined);
  const [roomDraft, setRoomDraft] = useState<Room | undefined>(() => {
    if (!guided || !["room-name", "room-size", "room-create", "annex", "annex-confirm"].includes(guided)) return;
    return readRoomDraft(useLearning.getState().walkthroughs[id]?.evidence["room-draft"]);
  });
  const suggestedAsset = guided?.startsWith("asset-") ? guided.slice(6)
    : guided === "key-place" || guided === "key-confirm" ? "key" : undefined;
  useEffect(() => {
    if (!suggestedAsset) return;
    const name = assets.find(asset => asset.id === suggestedAsset)?.name;
    if (!name) return;
    setCategory("全部");
    setSearch(name);
    return () => setSearch(previous => previous === name ? "" : previous);
  }, [suggestedAsset]);
  const { name: validName, size: validSize } = roomDraftValidity(roomDraft);
  const record = (key: string, value?: string) => useLearning.getState().recordWalkthrough(id, key, value);
  const editRoomDraft = (draft?: Room) => {
    setRoomDraft(draft);
    record("room-draft", draft ? JSON.stringify(draft) : "");
  };
  const routeRoom = locationParams.get("room"), routeProp = locationParams.get("prop");
  useEffect(() => {
    if (!guided) return;
    if (routeRoom) {
      setRoomId(routeRoom);
      setView("room");
      if (routeProp) setPropId(routeProp);
    } else if (guided === "annex" || guided === "room-template") {
      setView("map");
    }
  }, [routeRoom, routeProp, guided, locationKey]);
  const resetPreviewTarget=useRef<string|undefined>(undefined);
  const previewControl=useRef<{progress:number;direction:number;subjectId:string;panel:boolean;duration:number;last:number;playing:boolean}|undefined>(undefined);
  useEffect(()=>()=>{if(motionFrame.current!==undefined)cancelAnimationFrame(motionFrame.current)},[]);
  const room = p.rooms.find((r) => r.id === roomId) ?? p.rooms[0],
    prop = p.props.find((x) => x.id === propId && x.roomId === room?.id),
    roomProps = p.props.filter((x) => x.roomId === room?.id),
    canvasProps = p.props.filter(
      (x) => x.roomId === room?.id && (!x.parentId || xray),
    ),
    effectiveDraft=motionDraft&&!motionPreviewing?(()=>{const subject=p.props.find(item=>item.id===motionDraft.id);if(!subject)return undefined;const pose=subject.reveal&&!usesCover(subject)?panelRoomPose(p,subject,panelEditingA?0:1):targetPose(subject)??initialPose(subject);return{id:subject.id,transform:{...subject.transform,position:pose.position,yaw:pose.yaw}}})():motionDraft,
    displayedTransform=prop&&threePreview?.id===prop.id?threePreview.transform:prop&&effectiveDraft?.id===prop.id?effectiveDraft.transform:prop?.transform,
    motionSceneProject=effectiveDraft?{...p,props:p.props.map(item=>item.id===effectiveDraft.id&&!item.reveal?{...item,transform:effectiveDraft.transform}:item)}:p,
    scale = (room && columns.canvasWidth
      ? Math.min(PIX, Math.max(1, columns.canvasWidth - 102) / room.width)
      : PIX) * zoom;
  const commit = (change: (project: Project) => Project) =>
    history.commit(id, change);
  const flash = (s: string) => {
    setWarning(s);
    message.warning(s);
  };
  const markRecent = (assetId: string) =>
    setRecentAssets((previous) =>
      [assetId, ...previous.filter((x) => x !== assetId)].slice(0, 5),
    );
  useEffect(() => {
    const f = (e: KeyboardEvent) => {
      if (e.defaultPrevented || document.querySelector(".ant-modal-wrap:not([style*=none])")) return;
      if (editableTarget(e.target) && !((e.target as HTMLElement).closest(".ant-select") && !(e.target as HTMLInputElement).value)) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) history.redo(id);
        else history.undo(id);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        history.redo(id);
      } else if (e.key === "Delete" && propId) {
        e.preventDefault();
        deleteProp(propId);
      } else if (e.key === "Escape") {
        setPropId(undefined);
        setPreview(undefined);
        setWarning("");
      }
    };
    window.addEventListener("keydown", f);
    return () => window.removeEventListener("keydown", f);
  });
  const addRoom = (index: number) => {
    if (guided && ["room-template", "room-name", "room-size", "room-create", "annex", "annex-confirm"].includes(guided)) {
      if (!guided.startsWith("annex") && templates[index][3] !== "书房") {
        message.info("请选择侦探书房模板，或先跳过逐步引导。");
        return;
      }
      editRoomDraft(makeRoom(id, index));
      record(guided.startsWith("annex") ? "annex-draft" : "study-draft");
      return;
    }
    editRoomDraft(makeRoom(id, index));
  };
  const createRoom = (r: Room) => {
    const name = r.name.trim();
    let suffix = 1;
    r.name = name;
    while (p.rooms.some(room => room.name === r.name)) r.name = name + "（" + suffix++ + "）";
    let slot = 0;
    while (slot < 100) {
      r.origin = { x: (slot % 4) * 13, z: Math.floor(slot / 4) * 12 };
      if (!overlapRoom(r, p.rooms)) break;
      slot++;
    }
    if (overlapRoom(r, p.rooms)) return flash("没有找到足够的空间，请调整房间尺寸。");
    commit((p) => ({
      ...p,
      rooms: [...p.rooms, r],
      entryRoomId: p.entryRoomId ?? r.id,
    }));
    setRoomId(r.id);
    setView(initialView==='3d'?'room':'map');
    setPropId(undefined);
    editRoomDraft();
    message.success(`已创建${r.name}`);
  };
  const updateRoom = (patch: Partial<Room>) => {
    if (!room) return;
    const next = { ...room, ...patch };
    const mapOverlap = overlapRoom(next, p.rooms);
    if (mapOverlap) {
      flash(`与「${mapOverlap}」在全局地图重叠，请先调整房间位置`);
      return;
    }
    if (
      ![next.width, next.depth, next.height].every(
        (v) => Number.isFinite(v) && v > 0,
      ) ||
      next.spawn.x < 0 ||
      next.spawn.x > next.width ||
      next.spawn.z < 0 ||
      next.spawn.z > next.depth
    ) {
      flash("房间尺寸必须大于 0，出生点必须位于房间内");
      return;
    }
    const problems = roomProblems(next, roomProps);
    if (problems.length) {
      flash(`房间缩小会使 ${problems.length} 件道具越界或重叠；请先移动道具。`);
      return;
    }
    commit((p) => ({
      ...p,
      rooms: p.rooms.map((r) => (r.id === room.id ? next : r)),
    }));
  };
  const deleteRoom = () => {
    if (!room) return;
    const refs = referencesToRoom(p, room.id);
    if (refs.length) {
      Modal.warning({
        title: "房间仍被引用，暂不能删除",
        content: `请先处理：${refs.join("、")}`,
      });
      return;
    }
    Modal.confirm({
      title: `删除「${room.name}」？`,
      onOk: () => {
        commit((p) => ({
          ...p,
          rooms: p.rooms.filter((r) => r.id !== room.id),
          entryRoomId:
            p.entryRoomId === room.id
              ? p.rooms.find((r) => r.id !== room.id)?.id
              : p.entryRoomId,
        }));
        setRoomId(undefined);
      },
    });
  };
  const duplicateRoom = () => {
    if (!room) return;
    const newRoom = {
      ...structuredClone(room),
      id: uid(),
      name: `${room.name} · 副本`,
      projectId: id,
    };
    let slot = 0;
    while (slot < 100) {
      newRoom.origin = { x: (slot % 4) * 13, z: Math.floor(slot / 4) * 12 };
      if (!overlapRoom(newRoom, p.rooms)) break;
      slot++;
    }
    const remapped = new Map(roomProps.map((x) => [x.id, uid()]));
    const copied = roomProps.map((x) => ({
      ...structuredClone(x),
      id: remapped.get(x.id)!,
      roomId: newRoom.id,
      targetRoomId: x.targetRoomId === room.id ? newRoom.id : x.targetRoomId,
      puzzleId: undefined,
      parentId: x.parentId ? remapped.get(x.parentId) : undefined,
      supportPropId: x.supportPropId
        ? remapped.get(x.supportPropId)
        : undefined,
      containedInPropId: x.containedInPropId
        ? remapped.get(x.containedInPropId)
        : undefined,
      coveredPropId: x.coveredPropId
        ? remapped.get(x.coveredPropId)
        : undefined,
      controlsPropId: x.controlsPropId
        ? (remapped.get(x.controlsPropId) ?? x.controlsPropId)
        : undefined,
      unlocksPropId: x.unlocksPropId
        ? (remapped.get(x.unlocksPropId) ?? x.unlocksPropId)
        : undefined,
    }));
    commit((p) => ({
      ...p,
      rooms: [...p.rooms, newRoom],
      props: [...p.props, ...copied],
    }));
    setRoomId(newRoom.id);
    setPropId(undefined);
    message.success("房间及道具已复制");
  };
  const validate = (candidate: Prop) =>
    room
      ? placementError(
          room,
          candidate,
          roomProps.filter((x) => !x.parentId),
        )
      : "请先创建房间";
  const place = (assetId: string, x: number, z: number,targetRoomId=room?.id) => {
    if (!targetRoomId) return flash("请先创建房间");
    const targetRoom=p.rooms.find(r=>r.id===targetRoomId),openingAsset=p.assets.find(a=>a.id===assetId);
    if(targetRoom&&openingAsset&&isOpening(makeProp(targetRoomId,openingAsset,x,z))){const mounted=snapOpening(targetRoom,makeProp(targetRoomId,openingAsset,snap(x),snap(z)));const error=openingError(p,mounted);if(error)return flash(error);commit(project=>({...project,props:[...project.props,mounted]}));markRecent(assetId);setRoomId(targetRoomId);setPropId(mounted.id);message.success('已吸附至墙体并生成门洞');return}
    const result = addInstance(p, targetRoomId, assetId, snap(x), snap(z));
    if (!result.project) return flash(result.error ?? "无法添加组件");
    if(result.id){const targetRoom=p.rooms.find(r=>r.id===targetRoomId);if(targetRoom&&isOpening(result.project.props.find(q=>q.id===result.id)!)){const raw=result.project.props.find(q=>q.id===result.id)!;const mounted=snapOpening(targetRoom,raw);const error=openingError(p,mounted);if(error)return flash(error);result.project.props=result.project.props.map(q=>q.id===result.id?mounted:q)}}
    commit(() => result.project!);
    markRecent(assetId);
    setRoomId(targetRoomId);
    setPropId(result.id);
    setWarning("");
    message.success(`已放置${assets.find((a) => a.id === assetId)?.name}`);
  };
  const updateProp = (patch: Partial<Prop>) => {
    if (!prop) return;
    if(patch.bounds&&motionDraft?.id===prop.id)return flash('目标姿态 B 沿用 A 的尺寸，请退出目标编辑后调整尺寸');
    if(patch.transform&&motionDraft?.id===prop.id){commit3DTransform(prop.id,patch.transform);return}
    if(motionPreviewing)return flash('请停止动画预览后修改配置');
    const raw = { ...prop, ...patch },
      next = isOpening(raw)&&room&&(patch.transform||patch.bounds)?snapOpening(room,raw,patch.wallMount?.side):raw,
      error = isOpening(next)?transformError(p,next):patch.transform&&spaceView==='3d'?transformError(p,next):next.parentId ? "" : validate(next);
    if (
      next.storageSlots?.some(
        (slot) =>
          Math.abs(slot.position.x) + slot.bounds.width / 2 >
            next.bounds.width / 2 ||
          Math.abs(slot.position.z) + slot.bounds.depth / 2 >
            next.bounds.depth / 2 ||
          slot.position.y + slot.bounds.height / 2 > next.bounds.height,
      )
    )
      return flash("缩小组件后槽位会超出边界，请先调整槽位尺寸或位置");
    if (error) return flash(error);
    commit((p) => ({
      ...p,
      props: p.props.map((x) => (x.id === prop.id ? next : x)),
    }));
    if (patch.transform && JSON.stringify(next.transform) !== JSON.stringify(prop.transform)) record("desk-edited", prop.id);
    setWarning("");
  };
  const updateSlot = (slotId: string, patch: Partial<StorageSlot>) => {
    if (!prop?.storageSlots) return;
    const slot = prop.storageSlots.find((x) => x.id === slotId);
    if (!slot) return;
    const next = { ...slot, ...patch };
    const contents = childrenOf(p, prop.id).filter((x) => x.slotId === slotId);
    if (next.capacity < contents.length)
      return flash("容量不能小于当前物品数量");
    if (!next.allowNested && contents.some((x) => !!x.storageSlots?.length))
      return flash("该槽位已有嵌套容器，请先移出");
    if (Object.values(next.bounds).some((x) => !Number.isFinite(x) || x <= 0))
      return flash("槽位尺寸必须大于 0");
    if (
      contents.some(
        (x) =>
          x.bounds.width > next.bounds.width ||
          x.bounds.height > next.bounds.height ||
          x.bounds.depth > next.bounds.depth,
      )
    )
      return flash("槽位缩小后无法容纳现有物品");
    if (
      Math.abs(next.position.x) + next.bounds.width / 2 >
        prop.bounds.width / 2 ||
      Math.abs(next.position.z) + next.bounds.depth / 2 >
        prop.bounds.depth / 2 ||
      next.position.y < 0 ||
      next.position.y + next.bounds.height > prop.bounds.height
    )
      return flash("槽位超出容器边界");
    const delta = {
      x: next.position.x - slot.position.x,
      y: next.position.y - slot.position.y,
      z: next.position.z - slot.position.z,
    };
    commit((project) => ({
      ...project,
      props: project.props.map((x) =>
        x.id === prop.id
          ? {
              ...x,
              storageSlots: prop.storageSlots!.map((s) =>
                s.id === slotId ? next : s,
              ),
            }
          : contents.some((child) => child.id === x.id)
            ? {
                ...x,
                transform: {
                  ...x.transform,
                  position: {
                    x: x.transform.position.x + delta.x,
                    y: x.transform.position.y + delta.y,
                    z: x.transform.position.z + delta.z,
                  },
                },
              }
            : x,
      ),
    }));
  };
  const relate = (field: PropRelation, targetId?: string) => {
    if (!prop) return;
    if (field === "supportPropId" || field === "containedInPropId") {
      if (!targetId) return moveToGround(prop.id);
      if (field === "containedInPropId")
        return choosePlacement(targetId, undefined, prop.id);
      const result = moveExisting(p, prop.id, targetId, "surface");
      if (!result.project) return flash(result.error ?? "无法放置");
      commit(() => result.project!);
      message.success("已移动原实例至目标表面");
      return;
    }
    const result = setRelation(p, prop, field, targetId);
    if (!result.prop) return flash(result.error ?? "关联无效");
    updateProp(result.prop);
  };
  const relationSelect = (
    field: PropRelation,
    label: string,
    sameRoom = true,
  ) => (
    <label>
      {label}
      <Select
        aria-label={label}
        allowClear
        value={
          field === "supportPropId"
            ? prop?.placementType === "surface"
              ? prop.parentId
              : undefined
            : field === "containedInPropId"
              ? prop?.placementType === "inside"
                ? prop.parentId
                : undefined
              : prop?.[field]
        }
        options={p.props
          .filter(
            (x) =>
              x.id !== prop?.id &&
              (!sameRoom || x.roomId === prop?.roomId) &&
              (field === "supportPropId"
                ? !!assets.find((a) => a.id === x.assetId)?.canSupport
                : field === "containedInPropId"
                  ? !!assets.find((a) => a.id === x.assetId)?.canContain
                  : true),
          )
          .map((x) => ({
            value: x.id,
            label: `${x.name} · ${p.rooms.find((r) => r.id === x.roomId)?.name}`,
          }))}
        onChange={(v) => relate(field, v)}
      />
    </label>
  );
  const deleteProp = (targetId = propId) => {
    if (!targetId) return;
    setDeleteTargetId(targetId);
  };
  const performDelete = (policy: "eject" | "cascade") => {
    if (!deleteTargetId) return;
    const result = removeInstance(p, deleteTargetId, policy);
    if (!result.project) return flash(result.error ?? "无法删除");
    commit(() => result.project!);
    setDeleteTargetId(undefined);
    setPropId(undefined);
    message.success(
      policy === "eject"
        ? "已移出内部物品并删除容器"
        : "已删除组件及其内部物品，可撤销",
    );
  };
  const duplicateProp = (id = propId) => {
    if (!id) return;
    const result = duplicateSubtree(p, id);
    if (!result.project) return flash(result.error ?? "无法复制");
    commit(() => result.project!);
    setPropId(result.id);
    message.success(
      `已复制组件${descendants(p, id).length ? "及内部物品" : ""}`,
    );
  };
  const choosePlacement = (
    targetId: string,
    assetId?: string,
    instanceId?: string,
    x = 0,
    z = 0,
    slotId?: string,
  ) => {
    const target = p.props.find((x) => x.id === targetId);
    if (!target) return;
    const a = assets.find((x) => x.id === target.assetId);
    const mode: NestMode = a?.canContain
      ? "inside"
      : a?.canSupport
        ? "surface"
        : "behind";
    setRoomId(target.roomId);
    setPendingPlacement({ parentId: targetId, assetId, instanceId, x, z });
    setPlacementMode(mode);
    setPlacementSlot(slotId ?? (target.storageSlots?.length === 1 ? target.storageSlots[0].id : undefined));
    if ((assetId === "key" || p.props.some(item => item.id === instanceId && item.assetId === "key")) &&
        ["drawer", "drawerDesk"].includes(target.assetId)) record("key-placement");
  };
  const confirmPlacement = () => {
    if (!pendingPlacement || !room) return;
    const { assetId, instanceId, parentId, x, z } = pendingPlacement;
    const result = assetId
      ? addInstance(
          p,
          room.id,
          assetId,
          x,
          z,
          parentId,
          placementMode,
          placementSlot,
        )
      : moveExisting(p, instanceId!, parentId, placementMode, placementSlot);
    if (!result.project) return flash(result.error ?? "无法放置");
    commit(() => result.project!);
    if (assetId) markRecent(assetId);
    setPropId(assetId && "id" in result ? (result.id as string) : instanceId);
    setPendingPlacement(undefined);
    message.success(
      assetId ? "已创建独立实例并放置" : "已移动原有实例，ID 保持不变",
    );
  };
  const moveToGround = (instanceId: string) => {
    const item = p.props.find((x) => x.id === instanceId);
    if (!item) return;
    const current = p.rooms.find((r) => r.id === item.roomId)!;
    const pose = roomPose(p, item).position;
    for (
      let radius = 0;
      radius < Math.max(current.width, current.depth);
      radius += 0.5
    ) {
      for (const [dx, dz] of [
        [radius, 0],
        [-radius, 0],
        [0, radius],
        [0, -radius],
        [radius, radius],
      ]) {
        const result = moveExisting(
          p,
          instanceId,
          undefined,
          "ground",
          undefined,
          { x: snap(pose.x + dx), y: 0, z: snap(pose.z + dz) },
        );
        if (result.project) {
          commit(() => result.project!);
          setPropId(instanceId);
          message.success("已移出容器并放置在房间中");
          return;
        }
      }
    }
    flash("找不到合法地面位置，请先整理房间布局");
  };
  const moveToRoom = (instanceId: string, targetRoomId: string) => {
    const item = p.props.find((x) => x.id === instanceId),
      target = p.rooms.find((x) => x.id === targetRoomId);
    if (!item || !target) return;
    if (item.roomId === targetRoomId) return moveToGround(instanceId);
    const descendantsIds = new Set(descendants(p, instanceId).map((x) => x.id));
    const pose = roomPose(p, item);
    const locations = [
      { x: pose.position.x, z: pose.position.z },
      ...Array.from(
        { length: Math.ceil(target.width * 4) },
        (_, i) => i * 0.25 + 0.25,
      ).flatMap((x) =>
        Array.from({ length: Math.ceil(target.depth * 4) }, (_, i) => ({
          x,
          z: i * 0.25 + 0.25,
        })),
      ),
    ];
    for (const location of locations) {
      const candidate: Prop = {
        ...item,
        roomId: targetRoomId,
        parentId: undefined,
        slotId: undefined,
        supportPropId: undefined,
        containedInPropId: undefined,
        placementType: "floor",
        transform: {
          ...item.transform,
          position: { x: location.x, y: 0, z: location.z },
          yaw: pose.yaw,
        },
      };
      if (
        placementError(
          target,
          candidate,
          p.props.filter((x) => x.roomId === targetRoomId && !x.parentId),
        )
      )
        continue;
      commit((project) => ({
        ...project,
        props: project.props.map((x) =>
          x.id === instanceId
            ? candidate
            : descendantsIds.has(x.id)
              ? { ...x, roomId: targetRoomId }
              : x,
        ),
      }));
      setRoomId(targetRoomId);
      setPropId(instanceId);
      message.success("已移动原实例及内部物品到目标房间");
      return;
    }
    flash(`「${target.name}」没有足够空间容纳该组件`);
  };
  const addFrom3D=(assetId:string,hit:DropHit)=>{
    const target=hit.targetId?p.props.find(x=>x.id===hit.targetId):undefined;
    const targetAsset=target?p.assets.find(x=>x.id===target.assetId):undefined;
    if(target&&(targetAsset?.canContain||targetAsset?.canSupport||targetAsset?.canCover))return choosePlacement(target.id,assetId);
    const targetRoom=p.rooms.find(x=>x.id===hit.roomId)??room;
    if(!targetRoom)return flash('请先创建房间');
    const local=worldToRoom(targetRoom,hit.point);
    const asset=p.assets.find(x=>x.id===assetId);
    if(!asset)return flash('素材不存在');
    if(hit.wallSide&&['painting','mirror','window','door','secretDoor','hiddenEntrance'].includes(assetId)){
      const candidate=makeProp(targetRoom.id,asset,Math.max(asset.defaultBounds.width/2,Math.min(targetRoom.width-asset.defaultBounds.width/2,snap(local.x))),Math.max(asset.defaultBounds.depth/2,Math.min(targetRoom.depth-asset.defaultBounds.depth/2,snap(local.z))));
      candidate.placementType='wall';candidate.collision=false;
      candidate.transform.position.y=Math.max(0,Math.min(targetRoom.height-candidate.bounds.height,snap(local.y-candidate.bounds.height/2)));
      candidate.transform.yaw=hit.wallSide==='front'?180:hit.wallSide==='left'?-90:hit.wallSide==='right'?90:0;
      const mounted=isOpening(candidate)?snapOpening(targetRoom,candidate):candidate;
      const error=transformError(p,mounted);if(error)return flash(error);
      commit(project=>({...project,props:[...project.props,mounted]}));setRoomId(targetRoom.id);setPropId(candidate.id);markRecent(assetId);message.success('已吸附至墙面并添加组件');return;
    }
    place(assetId,local.x,local.z,targetRoom.id);
  };
  const moveFrom3D=(instanceId:string,hit:DropHit)=>{
    if(hit.targetId&&hit.targetId!==instanceId)return choosePlacement(hit.targetId,undefined,instanceId);
    const targetRoom=p.rooms.find(x=>x.id===hit.roomId)??room;
    if(!targetRoom)return flash('目标房间不存在');
    const item=p.props.find(x=>x.id===instanceId);if(!item)return;
    if(item.roomId!==targetRoom.id)return moveToRoom(instanceId,targetRoom.id);
    const local=worldToRoom(targetRoom,hit.point);
    const result=moveExisting(p,instanceId,undefined,'ground',undefined,{x:snap(local.x),y:0,z:snap(local.z)});
    if(!result.project)return flash(result.error??'无法移动实例');commit(()=>result.project!);setPropId(instanceId);message.success('已移动原实例，ID 保持不变');
  };
  const commit3DTransform=(instanceId:string,transform:Prop['transform']):string|undefined=>{
    const item=p.props.find(x=>x.id===instanceId);if(!item)return '实例不存在';
    if(motionDraft?.id===instanceId&&item.reveal&&!usesCover(item)){
      if(motionPreviewing)return '请停止动画预览后编辑姿态';
      const target=panelLocalPose(p,item,{position:transform.position,yaw:transform.yaw}),next={...item,reveal:{...item.reveal,[panelEditingA?'initial':'target']:target}};
      const issue=hiddenDoorIssues(p,next)[0];if(issue){flash(issue);return issue}
      updateProp({reveal:next.reveal});setMotionDraft({id:instanceId,transform});setThreePreview(undefined);return;
    }
    const targetRoom=p.rooms.find(r=>r.id===item.roomId);const candidate=isOpening(item)&&targetRoom?snapOpening(targetRoom,{...item,transform}):{...item,transform};const error=transformError(p,candidate);
    setThreePreview(undefined);
    if(error){flash(error);return error;}
    if(motionDraft?.id===instanceId){
      if(motionPreviewing)return '请停止动画预览后编辑姿态';
      const pathError=motionPathError(p,initialRun(p),item,{position:transform.position,yaw:transform.yaw});
      if(pathError){flash(pathError);return pathError;}
      const motion=item.motion??{target:{position:{...item.transform.position},yaw:item.transform.yaw},durationMs:800,easing:'easeInOut' as const,reversible:false,trigger:{type:'direct' as const}};
      updateProp({movable:true,motion:{...motion,target:{position:{...transform.position},yaw:transform.yaw}}});
      setMotionDraft({id:instanceId,transform});setWarning('目标姿态 B 已保存；初始布局 A 未改变');return undefined;
    }
    commit(project=>({...project,props:project.props.map(x=>x.id===instanceId?candidate:x)}));
    if (JSON.stringify(candidate.transform) !== JSON.stringify(item.transform)) record('desk-edited', instanceId);
    setWarning('3D 变换已保存，可撤销');return undefined;
  };
  const beginMotionTarget=(initial=false)=>{if(!prop)return;const panel=!!prop.reveal&&!usesCover(prop),target=panel?panelRoomPose(p,prop,initial?0:1):targetPose(prop)??initialPose(prop);exitMotionTarget();setPanelEditingA(initial);setSpaceView('3d');setMotionDraft({id:prop.id,transform:{...prop.transform,position:{...target.position},yaw:target.yaw}});setWarning(initial?'正在编辑隐藏面板 A；初始面板必须完整覆盖固定墙洞':'正在编辑目标姿态 B；拖动或旋转后释放即可保存，初始姿态 A 保持不变')};
  const exitMotionTarget=()=>{if(motionFrame.current!==undefined)cancelAnimationFrame(motionFrame.current);previewControl.current=undefined;setMotionPlaying(false);setMotionPreviewing(false);setMotionProgress(0);setMotionDraft(undefined);setThreePreview(undefined)};
  const previewPose=(subject:Prop,amount:number,panel:boolean)=>{const pose=panel?panelRoomPose(p,subject,amount):interpolatePose(initialPose(subject),targetPose(subject)??initialPose(subject),eased(amount,subject.motion?.easing));setMotionProgress(amount);setMotionDraft({id:subject.id,transform:{...subject.transform,position:pose.position,yaw:pose.yaw}})};
  const runPreviewFrame=(now:number)=>{const control=previewControl.current;if(!control?.playing)return;const subject=p.props.find(item=>item.id===control.subjectId);if(!subject)return exitMotionTarget();control.progress=Math.max(0,Math.min(1,control.progress+control.direction*(now-control.last)/control.duration));control.last=now;previewPose(subject,control.progress,control.panel);if(control.progress>0&&control.progress<1)motionFrame.current=requestAnimationFrame(runPreviewFrame);else{control.playing=false;setMotionPlaying(false);if(control.direction===1)record("motion-preview",subject.id)}};
  const playMotionPreview=(direction=1)=>{if(!prop)return;const subject=usesCover(prop)?p.props.find(item=>item.id===prop.reveal?.coverId):prop;if(!subject)return flash('请先选择关联遮挡物');const panel=!!subject.reveal&&!usesCover(subject);if(!panel&&!subject.motion)return flash('请先设置目标姿态 B');if(motionFrame.current!==undefined)cancelAnimationFrame(motionFrame.current);const progress=direction===1?0:1;previewControl.current={progress,direction,subjectId:subject.id,panel,duration:Math.max(1,panel?subject.reveal!.durationMs:subject.motion!.durationMs),last:performance.now(),playing:true};setSpaceView('3d');setMotionPreviewing(true);setMotionPlaying(true);previewPose(subject,progress,panel);motionFrame.current=requestAnimationFrame(runPreviewFrame)};
  const pausePreview=()=>{if(previewControl.current)previewControl.current.playing=false;if(motionFrame.current!==undefined)cancelAnimationFrame(motionFrame.current);setMotionPlaying(false)};
  const continuePreview=()=>{const control=previewControl.current;if(!control)return;control.last=performance.now();control.playing=true;setMotionPlaying(true);motionFrame.current=requestAnimationFrame(runPreviewFrame)};
  const seekPreview=(value:number)=>{pausePreview();const control=previewControl.current;if(!control)return;control.progress=value;const subject=p.props.find(item=>item.id===control.subjectId);if(subject)previewPose(subject,value,control.panel)};
  const previewControls=<div className="motion-preview-controls"><p className="motion-mode">{motionPreviewing?'动画预览':motionDraft?panelEditingA&&prop?.reveal?'编辑初始 A 姿态':'编辑目标 B 姿态':'编辑初始 A 姿态'}</p><Button data-tour-id="door-preview" onClick={()=>playMotionPreview(1)}>预览 A → B</Button><Button onClick={()=>playMotionPreview(-1)}>预览 B → A</Button><Button disabled={!motionPlaying} onClick={pausePreview}>暂停预览</Button><Button disabled={!motionPreviewing||motionPlaying} onClick={continuePreview}>继续预览</Button><Button onClick={exitMotionTarget}>停止预览</Button><Button data-tour-id="door-reset" onClick={()=>{exitMotionTarget();if(prop)record("motion-reset",prop.id)}}>恢复初始状态</Button><label>动画进度 {Math.round(motionProgress*100)}%<Slider ariaLabelForHandle="动画进度" min={0} max={1} step={.01} value={motionProgress} disabled={!motionPreviewing} onChange={seekPreview}/></label></div>;
  useEffect(()=>{exitMotionTarget()},[propId,roomId]);
  useEffect(()=>{if(spaceView!=='3d')exitMotionTarget()},[spaceView]);
  useEffect(()=>{if(resetPreviewTarget.current===propId&&prop){resetPreviewTarget.current=undefined;playMotionPreview(-1)}},[propId]);
  const relative = (clientX: number, clientY: number) => {
    const s = stage.current;
    if (!s) return { x: 0, z: 0 };
    const rect = s.container().getBoundingClientRect();
    return screenToWorld(
      clientX - rect.left - pan.x,
      clientY - rect.top - pan.y,
      scale,
    );
  };
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const instanceId = e.dataTransfer.getData("instanceId");
    const assetId = e.dataTransfer.getData("assetId") || dragAsset;
    if (instanceId && !assetId && room) {
      const pos = relative(e.clientX, e.clientY);
      const item = p.props.find((x) => x.id === instanceId);
      if (item?.roomId !== room.id)
        return flash("请先在场景对象树中将组件移到当前房间");
      const result = moveExisting(
        p,
        instanceId,
        undefined,
        "ground",
        undefined,
        { x: snap(pos.x), y: 0, z: snap(pos.z) },
      );
      if (!result.project) return flash(result.error ?? "无法移动实例");
      commit(() => result.project!);
      setPropId(instanceId);
      message.success("已移动原实例，ID 保持不变");
      return;
    }
    if (assetId) {
      const pos = relative(e.clientX, e.clientY);
      const target = [...roomProps].reverse().find((x) => {
        if (x.parentId) return false;
        const at = roomPose(p, x).position,
          size = footprint(x);
        return (
          Math.abs(pos.x - at.x) < size.width / 2 &&
          Math.abs(pos.z - at.z) < size.depth / 2 &&
          (assets.find((a) => a.id === x.assetId)?.canContain ||
            assets.find((a) => a.id === x.assetId)?.canSupport ||
            assets.find((a) => a.id === x.assetId)?.canCover)
        );
      });
      if (target) choosePlacement(target.id, assetId, undefined, pos.x, pos.z);
      else place(assetId, pos.x, pos.z);
    }
    setPreview(undefined);
    setDragAsset(undefined);
  };
  const previewAt = (e: React.DragEvent) => {
    e.preventDefault();
    const assetId = dragAsset;
    if (!assetId || !room) return;
    const { x, z } = relative(e.clientX, e.clientY),
      asset = assets.find((a) => a.id === assetId)!;
    const candidate = makeProp(room.id, asset, snap(x), snap(z));
    const target = roomProps.find((item) => {
      if (item.parentId) return false;
      const at = roomPose(p, item).position,
        size = footprint(item);
      return (
        Math.abs(x - at.x) < size.width / 2 &&
        Math.abs(z - at.z) < size.depth / 2 &&
        !!(
          assets.find((a) => a.id === item.assetId)?.canContain ||
          assets.find((a) => a.id === item.assetId)?.canSupport ||
          assets.find((a) => a.id === item.assetId)?.canCover
        )
      );
    });
    setPreview({
      assetId,
      x: candidate.transform.position.x,
      z: candidate.transform.position.z,
      error: target
        ? `可放置于「${target.name}」；释放后选择方式`
        : validate(candidate),
    });
  };
  const addAtFreeSpot = (a: Asset) => {
    if (!room) return flash("请先创建房间");
    if(isOpening(makeProp(room.id,a,0,0))){place(a.id,room.width/2,room.depth/2);return}
    for (let z = 0.5; z < room.depth; z += 0.5)
      for (let x = 0.5; x < room.width; x += 0.5) {
        if (!validate(makeProp(room.id, a, x, z))) {
          place(a.id, x, z);
          return;
        }
      }
    flash("当前房间没有可放置的位置");
  };
  const value = (
    label: string,
    v: number,
    change: (n: number) => void,
    step = 0.25,
  ) => (
    <label data-tour-id={label === "旋转角度" ? "prop-yaw-" + prop?.id : undefined}>
      {label}
      <InputNumber
        aria-label={label}
        disabled={motionPreviewing||!!motionDraft&&(label.includes('缩放')||label.startsWith('俯仰')||label.startsWith('侧倾')||['宽度（米）','纵深（米）','高度（米）'].includes(label))}
        value={v}
        step={step}
        onChange={(n) => {
          if (n !== null) change(n);
        }}
      />
    </label>
  );
  const changePos = (key: "x" | "y" | "z", n: number) => {
    if (!prop) return;
    updateProp({
      transform: {
        ...displayedTransform!,
        position: { ...displayedTransform!.position, [key]: n },
      },
    });
  };
  return (
    <main className="rooms-page">
      <div className="eyebrow">03 / SPATIAL DESIGN · {view==='room'?spaceView.toUpperCase():'MAP'}</div>
      <div className="panel-head">
        <div>
          <h1>空间布局工作台</h1>
          <p className="muted">
            2D 与 3D 共享同一份米制房间和组件数据；在任一视图编辑后可立即切换核对。
          </p>
        </div>
        <Button onClick={() => setHelp(true)}>操作指引</Button>
      </div>
      <div className="room-toolbar">
        <Button
          type={view === "map" ? "primary" : "default"}
          onClick={() => {
            setView("map");
            setPropId(undefined);
          }}
        >
          全局地图
        </Button>
        <Button
          type={view === "room" ? "primary" : "default"}
          data-tour-id="room-open"
          onClick={() => { setView("room"); if (room) record("room-open", room.id); }}
          disabled={!room}
        >
          单房间编辑
        </Button>
        {view === "room" && (
          <Button
            type={xray ? "primary" : "default"}
            onClick={() => setXray((v) => !v)}
            title="设计者透视，不更改玩家初始隐藏状态"
          >
            {xray ? "◉ 透视开启" : "◌ 透视隐藏物品"}
          </Button>
        )}
        <Tooltip title="撤销 Ctrl+Z">
          <Button
            disabled={!history.canUndo(id)}
            onClick={() => history.undo(id)}
          >
            ↶ 撤销
          </Button>
        </Tooltip>
        <Tooltip title="重做 Ctrl+Shift+Z / Ctrl+Y">
          <Button
            disabled={!history.canRedo(id)}
            onClick={() => history.redo(id)}
          >
            ↷ 重做
          </Button>
        </Tooltip>
        {view === "room" && spaceView==='2d' && (
          <>
            <Button onClick={() => setZoom((z) => Math.max(0.5, z - 0.2))}>
              － 缩小
            </Button>
            <span>{Math.round(zoom * 100)}%</span>
            <Button onClick={() => setZoom((z) => Math.min(2, z + 0.2))}>
              ＋ 放大
            </Button>
            <Button
              onClick={() => {
                setZoom(1);
                setPan({ x: 40, y: 40 });
              }}
            >
              重置视角
            </Button>
          </>
        )}
        {view==='room'&&<><Button type={spaceView==='2d'?'primary':'default'} onClick={()=>setSpaceView('2d')}>2D 平面</Button><Button type={spaceView==='3d'?'primary':'default'} onClick={()=>{if(!canRender3D()){setWebglError('当前浏览器无法创建 WebGL 上下文，请继续使用 2D 编辑。');return;}setWebglError('');setSpaceView('3d')}}>3D 编辑</Button></>}
        <span className="muted">{useWorkspace((s) => s.status)}</span>
      </div>
      {view === "map" ? (
        <GlobalMap
          project={p}
          commit={commit}
          onAdd={addRoom}
          onEnter={(target) => {
            setRoomId(target);
            setPropId(undefined);
            setView("room");
            record("room-open", target);
          }}
        />
      ) : (
        <div ref={columns.layout} style={columns.style} className={columns.threeColumns ? "room-layout three-columns" : columns.stacked ? "room-layout stacked" : "room-layout"}>
          <aside className="editor-panel room-side">
            <div className="panel-head">
              <h2>房间</h2>
              <Select
                aria-label="房间模板"
                placeholder="＋ 新建房间"
                value={null}
                options={templates.map(([name], i) => ({
                  label: name,
                  value: i,
                }))}
                onChange={addRoom}
              />
            </div>
            {p.rooms.map((r) => (
              <button
                key={r.id}
                className={`room-card ${room?.id === r.id ? "selected" : ""}`}
                onClick={() => {
                  setRoomId(r.id);
                  setPropId(undefined);
                }}
              >
                <strong>{r.name}</strong>
                <small>
                  {r.width} × {r.depth} × {r.height} m ·{" "}
                  {p.props.filter((x) => x.roomId === r.id).length} 件道具
                </small>
              </button>
            ))}
            <div className="asset-library" data-tour-id="room-assets">
              <div className="panel-head">
                <h2>素材库</h2>
                <Button
                  size="small"
                  onClick={() => setAssetLibraryOpen((x) => !x)}
                >
                  {assetLibraryOpen ? "收起" : "展开"}
                </Button>
              </div>
              {assetLibraryOpen && (
                <>
                  <CustomAsset onSave={asset => {
                    commit(current => ({...current, assets: [asset, ...current.assets]}));
                    setCategory("全部");
                    setSearch(asset.name);
                  }}/>
                  {!!recentAssets.length && (
                    <div className="recent-assets">
                      <small>最近使用</small>
                      {recentAssets.map((assetId) => {
                        const a = assets.find((x) => x.id === assetId);
                        return a ? (
                          <Button
                            key={assetId}
                            size="small"
                            onClick={() => addAtFreeSpot(a)}
                          >
                            {a.preview} {a.name}
                          </Button>
                        ) : null;
                      })}
                    </div>
                  )}
                  <Input
                    aria-label="搜索道具"
                    placeholder="搜索道具"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                  />
                  <Select
                    aria-label="素材分类"
                    value={category}
                    options={[
                      "全部",
                      "建筑组件",
                      "家具",
                      "机关",
                      "线索",
                      "建筑",
                      "装饰",
                    ].map((x) => ({ value: x, label: x }))}
                    onChange={setCategory}
                  />
                  <div className="asset-list">
                    {assets
                      .filter(
                        (a) =>
                          (category === "全部" || a.category === category) &&
                          a.name.toLowerCase().includes(search.trim().toLowerCase()),
                      )
                      .map((a) => (
                        <div
                          key={a.id}
                          draggable
                          className="asset-card" data-tour-id={"asset-" + a.id}
                          onDragStart={(e) => {
                            e.dataTransfer.setData("assetId", a.id);
                            setDragAsset(a.id);
                          }}
                          onDragEnd={() => setDragAsset(undefined)}
                        >
                          <span className="asset-preview">{a.preview}</span>
                          <div>
                            <strong>{a.name}</strong>
                            <small>
                              {a.category} · {a.defaultBounds.width} ×{" "}
                              {a.defaultBounds.depth} m<br />
                              {a.description} · 拖入画布或点击添加
                            </small>
                          </div>
                          <Button
                            size="small"
                            disabled={!room}
                            aria-label={`添加${a.name}`}
                            onClick={() => addAtFreeSpot(a)}
                          >
                            ＋
                          </Button>
                        </div>
                      ))}
                  </div>
                </>
              )}
            </div>
            <SceneHierarchy
              project={p}
              roomId={room?.id}
              selectedId={propId}
              onSelect={(target, ofRoom) => {
                if (target) record("selection", target);
                setRoomId(ofRoom);
                setPropId(target);
              }}
              onLocate={(target, ofRoom) => {
                record("selection", target);
                const item = p.props.find((x) => x.id === target)!;
                const pose = roomPose(p, item);
                setRoomId(ofRoom);
                setPropId(target);
                setXray(true);
                setFocus3D(`${target}:${Date.now()}`);
                setPan({
                  x: 350 - pose.position.x * scale,
                  y: 260 - pose.position.z * scale,
                });
              }}
              onDropItem={(target, parent, targetRoom, slotId) =>
                parent
                  ? choosePlacement(parent, undefined, target, 0, 0, slotId)
                  : targetRoom
                    ? moveToRoom(target, targetRoom)
                    : moveToGround(target)
              }
              onDropAsset={(assetId, parentId, slotId) =>
                choosePlacement(parentId, assetId, undefined, 0, 0, slotId)
              }
              onCopy={(target) => duplicateProp(target)}
              onDelete={(target) => deleteProp(target)}
              onRename={(target, name) => {
                if (!name.trim()) return flash("名称不能为空");
                commit((project) => ({
                  ...project,
                  props: project.props.map((x) =>
                    x.id === target ? { ...x, name } : x,
                  ),
                }));
              }}
            />
          </aside>
          {columns.threeColumns && columns.divider("left")}
          <section className="canvas-wrap" data-tour-id="room-canvas">
            <div className="canvas-title">
              {room ? `${room.name} · ${spaceView==='3d'?'三维场景':'俯视布局'}` : "选择模板创建第一个房间"}{" "}
              <span>{spaceView==='3d'?'左键旋转 · 右键平移 · 滚轮缩放':'拖拽空白处平移 · 滚轮缩放 · 网格 0.25m'}</span>
            </div>
            {webglError&&<div className="scene3d-error" role="alert">{webglError}</div>}
            {room ? spaceView==='3d' ? <SceneBoundary onFallback={()=>setSpaceView('2d')}><Suspense fallback={<div className="empty">正在加载三维编辑器…</div>}><Scene3D project={motionSceneProject} poseDraft={effectiveDraft} referenceProject={p} previewing={motionPreviewing} roomId={room.id} selectedId={propId} xray={xray} dragAsset={dragAsset} focusId={focus3D} onSelect={(target,ofRoom)=>{if(motionDraft&&target!==motionDraft.id)exitMotionTarget();if(ofRoom)setRoomId(ofRoom);setPropId(target)}} onAdd={addFrom3D} onMoveExisting={moveFrom3D} onPreview={(target,transform)=>setThreePreview(target&&transform?{id:target,transform}:undefined)} onCommit={commit3DTransform}/></Suspense></SceneBoundary> : (
              <div
                className="stage-shell"
                onDrop={onDrop}
                onDragOver={previewAt}
                onDragLeave={() => setPreview(undefined)}
              >
                <Stage
                  ref={stage}
                  width={Math.max(columns.canvasWidth - 2, room.width * scale + 100)}
                  height={Math.max(570, room.depth * scale + 100)}
                  onWheel={(e) => {
                    e.evt.preventDefault();
                    setZoom((z) =>
                      Math.max(
                        0.5,
                        Math.min(2, z + (e.evt.deltaY > 0 ? -0.1 : 0.1)),
                      ),
                    );
                  }}
                  onMouseDown={(e) => {
                    if (e.target === e.target.getStage()) setPropId(undefined);
                  }}
                >
                  <Layer
                    x={pan.x}
                    y={pan.y}
                    draggable
                    onDragEnd={(e) => {
                      if (e.target === e.currentTarget)
                        setPan({ x: e.target.x(), y: e.target.y() });
                    }}
                  >
                    <Rect
                      width={room.width * scale}
                      height={room.depth * scale}
                      fill="#343040"
                      stroke="#bca7cc"
                      strokeWidth={5}
                    />
                    {Array.from(
                      { length: Math.floor(room.width / 0.25) + 1 },
                      (_, i) => (
                        <Line
                          key={`x${i}`}
                          points={[
                            i * 0.25 * scale,
                            0,
                            i * 0.25 * scale,
                            room.depth * scale,
                          ]}
                          stroke="#ffffff10"
                        />
                      ),
                    )}
                    {Array.from(
                      { length: Math.floor(room.depth / 0.25) + 1 },
                      (_, i) => (
                        <Line
                          key={`z${i}`}
                          points={[
                            0,
                            i * 0.25 * scale,
                            room.width * scale,
                            i * 0.25 * scale,
                          ]}
                          stroke="#ffffff10"
                        />
                      ),
                    )}
                    <Circle
                      x={room.spawn.x * scale}
                      y={room.spawn.z * scale}
                      radius={11}
                      fill="#73b5a4"
                      stroke="white"
                      strokeWidth={2}
                      onClick={() => {
                        setPropId(undefined);
                        message.info("出生点可在右侧房间属性中修改");
                      }}
                    />
                    <Text
                      x={room.spawn.x * scale + 14}
                      y={room.spawn.z * scale - 7}
                      text="出生点"
                      fill="#b8e1d0"
                      fontSize={12}
                    />
                    {canvasProps.map((item) => {
                      const geometry = assets.find(a => a.id === item.assetId)?.geometry;
                      const size = footprint(item),
                        selected = item.id === propId,
                        pos = worldToScreen(
                          roomPose(p, item).position.x,
                          roomPose(p, item).position.z,
                          scale,
                        );
                      return (
                        <Group
                          key={item.id}
                          x={pos.x}
                          y={pos.y}
                          draggable={!item.parentId}
                          onDragStart={() => setPropId(item.id)}
                          opacity={item.parentId ? 0.55 : 1}
                          onClick={() => { setPropId(item.id); record("selection", item.id); }}
                          onTap={() => { setPropId(item.id); record("selection", item.id); }}
                          onDragMove={(e) => {
                            setDragPreview({
                              id: item.id,
                              x: snap(e.target.x() / scale),
                              z: snap(e.target.y() / scale),
                            });
                            const candidate = {
                              ...item,
                              transform: {
                                ...item.transform,
                                position: {
                                  ...item.transform.position,
                                  x: snap(e.target.x() / scale),
                                  z: snap(e.target.y() / scale),
                                },
                              },
                            };
                            setWarning(
                              placementError(room, candidate, roomProps) ||
                                `吸附到 X ${candidate.transform.position.x.toFixed(2)} / Z ${candidate.transform.position.z.toFixed(2)} m`,
                            );
                          }}
                          onDragEnd={(e) => {
                            setDragPreview(undefined);
                            const x = snap(e.target.x() / scale),
                              z = snap(e.target.y() / scale);
                            e.target.position(pos);
                            const candidate = {
                              ...item,
                              transform: {
                                ...item.transform,
                                position: { ...item.transform.position, x, z },
                              },
                            };
                            const error = placementError(
                              room,
                              candidate,
                              roomProps,
                            );
                            if (error) flash(error);
                            else {
                              commit((p) => ({
                                ...p,
                                props: p.props.map((q) =>
                                  q.id === item.id ? candidate : q,
                                ),
                              }));
                              if (x !== item.transform.position.x || z !== item.transform.position.z) record("desk-edited", item.id);
                              setWarning(
                                `已移动到 X ${x.toFixed(2)} / Z ${z.toFixed(2)} m`,
                              );
                            }
                          }}
                        >
                          {geometry && geometry.shape !== "box" ? (
                            <Circle
                              radius={1}
                              scaleX={size.width * scale / 2}
                              scaleY={size.depth * scale / 2}
                              strokeScaleEnabled={false}
                              fill={geometry.color}
                              stroke={selected ? "#f3dc9e" : "#d7c6e0"}
                              strokeWidth={selected ? 3 : 1}
                            />
                          ) : <Rect
                            x={(-size.width * scale) / 2}
                            y={(-size.depth * scale) / 2}
                            width={size.width * scale}
                            height={size.depth * scale}
                            fill={geometry?.color ?? colors[item.type] ?? "#8271a0"}
                            stroke={selected ? "#f3dc9e" : "#d7c6e0"}
                            strokeWidth={selected ? 3 : 1}
                            cornerRadius={4}
                          />}
                          {selected &&
                            [
                              [-1, -1],
                              [1, -1],
                              [-1, 1],
                              [1, 1],
                            ].map(([sx, sz], i) => (
                              <Circle
                                key={i}
                                x={(sx * size.width * scale) / 2}
                                y={(sz * size.depth * scale) / 2}
                                radius={4}
                                fill="#f3dc9e"
                                stroke="#211f2a"
                              />
                            ))}
                          <Text
                            text={`${assets.find((a) => a.id === item.assetId)?.preview ?? "▣"} ${item.name}`}
                            x={(-size.width * scale) / 2 + 4}
                            y={-8}
                            width={size.width * scale - 8}
                            fill="white"
                            fontSize={12}
                            ellipsis
                          />
                          {childrenOf(p, item.id).length > 0 && (
                            <Text
                              x={(size.width * scale) / 2 - 20}
                              y={(-size.depth * scale) / 2 + 3}
                              text={"▣" + childrenOf(p, item.id).length}
                              fill="#f7e5a8"
                              fontSize={12}
                            />
                          )}
                          <Text
                            x={(-size.width * scale) / 2}
                            y={(size.depth * scale) / 2 + 3}
                            text={
                              selected
                                ? `↻ ${item.transform.yaw}° · ${item.transform.position.x.toFixed(2)}, ${item.transform.position.z.toFixed(2)}`
                                : ""
                            }
                            fill="#f3dc9e"
                            fontSize={11}
                          />
                        </Group>
                      );
                    })}
                    {preview && (
                      <Rect
                        x={
                          (preview.x -
                            assets.find((a) => a.id === preview.assetId)!
                              .defaultBounds.width /
                              2) *
                          scale
                        }
                        y={
                          (preview.z -
                            assets.find((a) => a.id === preview.assetId)!
                              .defaultBounds.depth /
                              2) *
                          scale
                        }
                        width={
                          assets.find((a) => a.id === preview.assetId)!
                            .defaultBounds.width * scale
                        }
                        height={
                          assets.find((a) => a.id === preview.assetId)!
                            .defaultBounds.depth * scale
                        }
                        fill={
                          preview.error && !preview.error.startsWith("可放置")
                            ? "#d56b6b80"
                            : "#8cd4ab80"
                        }
                        stroke={
                          preview.error && !preview.error.startsWith("可放置")
                            ? "#fa9a9a"
                            : "#b8efcb"
                        }
                        dash={[6, 4]}
                      />
                    )}
                  </Layer>
                </Stage>
                {roomProps.length === 0 && (
                  <div className="canvas-empty">
                    从左侧拖入道具，或点击素材上的 ＋ 添加
                  </div>
                )}
              </div>
            ) : (
              <div className="empty">
                请选择左侧的房间模板，开始创建可编辑的空间。
              </div>
            )}
            <div className="canvas-status">
              {warning
                ? (warning.startsWith("已") || warning.startsWith("吸附")
                    ? "✓ "
                    : "! ") + warning
                : prop
                  ? `已选中：${prop.name} · X ${spaceView==='3d'?displayedTransform?.position.x:dragPreview?.id === prop.id ? dragPreview.x : prop.transform.position.x} / Y ${displayedTransform?.position.y} / Z ${spaceView==='3d'?displayedTransform?.position.z:dragPreview?.id === prop.id ? dragPreview.z : prop.transform.position.z} m`
                  : "点击道具选择；拖拽移动；Delete 删除；Esc 取消选择。"}
            </div>
          </section>
          {columns.threeColumns && columns.divider("right")}
          <aside className="editor-panel property-panel" data-tour-id="room-properties">
            {prop ? (
              <>
                <div className="panel-head">
                  <h2>道具属性</h2>
                  <strong>
                    {assets.find((a) => a.id === prop.assetId)?.preview}{" "}
                    {prop.name}
                  </strong>
                </div>
                <label>
                  名称
                  <Input
                    aria-label="道具名称"
                    value={prop.name}
                    onChange={(e) => updateProp({ name: e.target.value })}
                  />
                </label>
                {["note", "book", "letter", "map", "photo", "waterRecord", "codeCard", "ticket"].includes(prop.assetId)
                  && prop.placementType !== "inside" && (
                    <Button onClick={() => {
                      const board = assets.find(a => a.id === "infoBoard")!;
                      updateProp({ assetId: board.id, bounds: { ...board.defaultBounds }, readable: true });
                    }}>改为正方形信息板</Button>
                  )}
                <label>
                  描述
                  <Input.TextArea
                    aria-label="道具描述"
                    rows={2}
                    value={prop.description}
                    onChange={(e) =>
                      updateProp({ description: e.target.value })
                    }
                  />
                </label>
                <label>
                  所属房间
                  <Select
                    aria-label="道具所属房间"
                    disabled={!!prop.parentId}
                    value={prop.roomId}
                    options={p.rooms.map((r) => ({
                      value: r.id,
                      label: r.name,
                    }))}
                    onChange={(targetId) => {
                      const target = p.rooms.find((r) => r.id === targetId)!;
                      const candidate = { ...prop, roomId: targetId };
                      const error = placementError(
                        target,
                        candidate,
                        p.props.filter(
                          (x) => x.roomId === targetId && !x.parentId,
                        ),
                      );
                      if (error) return flash(error);
                      commit((project) => ({
                        ...project,
                        props: project.props.map((x) =>
                          x.id === prop.id
                            ? candidate
                            : descendants(project, prop.id).some(
                                  (child) => child.id === x.id,
                                )
                              ? { ...x, roomId: targetId }
                              : x,
                        ),
                      }));
                      setRoomId(targetId);
                      message.success("道具已移动到目标房间");
                    }}
                  />
                </label>
                {prop.parentId && (
                  <p className="muted">
                    当前坐标相对父组件；移动父组件后，画布位置会由层级关系重新计算。更换房间前请先移出容器。
                  </p>
                )}
                <div className="property-grid">
                  {value(
                    "X 坐标（米）",
                    dragPreview?.id === prop.id
                      ? dragPreview.x
                      : displayedTransform!.position.x,
                    (n) => changePos("x", n),
                  )}
                  {value("Y 高度（米）", displayedTransform!.position.y, (n) =>
                    changePos("y", n),
                  )}
                  {value(
                    "Z 坐标（米）",
                    dragPreview?.id === prop.id
                      ? dragPreview.z
                      : displayedTransform!.position.z,
                    (n) => changePos("z", n),
                  )}
                  {value(
                    "旋转角度",
                    displayedTransform!.yaw,
                    (n) =>
                      updateProp({ transform: { ...displayedTransform!, yaw: n } }),
                    15,
                  )}
                  {value("宽度（米）", prop.bounds.width, (n) =>
                    updateProp({ bounds: { ...prop.bounds, width: n } }),
                  )}
                  {value("纵深（米）", prop.bounds.depth, (n) =>
                    updateProp({ bounds: { ...prop.bounds, depth: n } }),
                  )}
                  {value("高度（米）", prop.bounds.height, (n) =>
                    updateProp({ bounds: { ...prop.bounds, height: n } }),
                  )}
                  {value(
                    "缩放比例",
                    displayedTransform!.scale.x,
                    (n) =>
                      updateProp({
                        transform: {
                          ...prop.transform,
                          scale: { x: n, y: n, z: n },
                        },
                      }),
                    0.1,
                  )}
                </div>
                {spaceView==='3d'&&<div className="property-grid scene3d-numeric">
                  {value('俯仰 X（度）',displayedTransform?.pitch??0,n=>updateProp({transform:{...prop.transform,pitch:n}}),15)}
                  {value('侧倾 Z（度）',displayedTransform?.roll??0,n=>updateProp({transform:{...prop.transform,roll:n}}),15)}
                  {(['x','y','z'] as const).map(axis=><div key={axis}>{value(`${axis.toUpperCase()} 轴缩放`,displayedTransform?.scale[axis]??1,n=>updateProp({transform:{...prop.transform,scale:{...prop.transform.scale,[axis]:n}}}),.1)}</div>)}
                </div>}
                <div className="quick-actions">
                  <Button
                    onClick={() =>
                      updateProp({
                        transform: {
                          ...displayedTransform!,
                          yaw: (displayedTransform!.yaw + 90) % 360,
                        },
                      })
                    }
                  >
                    ↻ 旋转 90°
                  </Button>
                  <Button onClick={() => duplicateProp()}>复制</Button>
                  <Button danger onClick={() => deleteProp()}>
                    删除
                  </Button>
                </div>
                {!prop.reveal&&<MotionEditor project={p} prop={prop} editing={motionDraft?.id===prop.id} playing={motionPlaying} onChange={updateProp} onStart={()=>beginMotionTarget()} onExit={exitMotionTarget} onPreview={()=>playMotionPreview(1)}/>}
                {(prop.movable||prop.reveal)&&previewControls}
                {!!prop.storageSlots?.length && (
                  <section className="container-manager">
                    <h3>
                      内部物品 ·{" "}
                      {
                        childrenOf(p, prop.id).filter(
                          (x) => x.placementType === "inside",
                        ).length
                      }{" "}
                      件
                    </h3>
                    <p className="muted">
                      槽位和物品均引用当前实例；移动已有物品不会复制。
                    </p>
                    {prop.storageSlots.map((slot) => (
                      <div className="slot-card" key={slot.id}>
                        <div className="panel-head">
                          <strong>{slot.name}</strong>
                          <span>
                            {
                              childrenOf(p, prop.id).filter(
                                (x) => x.slotId === slot.id,
                              ).length
                            }
                            /{slot.capacity}
                          </span>
                        </div>
                        <div className="slot-properties">
                          <label>
                            槽位名称
                            <Input
                              aria-label={"槽位名称 " + slot.id}
                              value={slot.name}
                              onChange={(e) =>
                                updateProp({
                                  storageSlots: prop.storageSlots?.map((s) =>
                                    s.id === slot.id
                                      ? { ...s, name: e.target.value }
                                      : s,
                                  ),
                                })
                              }
                            />
                          </label>
                          <label>
                            容量
                            <InputNumber
                              aria-label={"槽位容量 " + slot.id}
                              min={1}
                              value={slot.capacity}
                              onChange={(v) => {
                                if (v === null) return;
                                const used = childrenOf(p, prop.id).filter(
                                  (x) => x.slotId === slot.id,
                                ).length;
                                if (v < used)
                                  return flash("容量不能小于当前物品数量");
                                updateProp({
                                  storageSlots: prop.storageSlots?.map((s) =>
                                    s.id === slot.id
                                      ? { ...s, capacity: v }
                                      : s,
                                  ),
                                });
                              }}
                            />
                          </label>
                          <label>
                            初始状态
                            <Select
                              aria-label={"槽位状态 " + slot.id}
                              value={slot.initialState}
                              options={["open", "closed"].map((value) => ({
                                value,
                                label: {
                                  open: "开启",
                                  closed: "关闭",
                                }[value],
                              }))}
                              onChange={(v) =>
                                updateProp({
                                  storageSlots: prop.storageSlots?.map((s) =>
                                    s.id === slot.id
                                      ? { ...s, initialState: v }
                                      : s,
                                  ),
                                })
                              }
                            />
                          </label>
                          <label>
                            初始锁定
                            <Switch
                              aria-label={"槽位初始锁定 " + slot.id}
                              checked={!!slot.initialLocked}
                              onChange={(v) =>
                                updateProp({
                                  storageSlots: prop.storageSlots?.map((s) =>
                                    s.id === slot.id
                                      ? { ...s, initialLocked: v }
                                      : s,
                                  ),
                                })
                              }
                            />
                          </label>
                        </div>
                        <details className="slot-geometry">
                          <summary>槽位位置与尺寸</summary>
                          <div className="slot-properties">
                            {(["x", "y", "z"] as const).map((axis) => (
                              <label key={axis}>
                                位置 {axis.toUpperCase()}（米）
                                <InputNumber
                                  aria-label={`槽位位置 ${axis.toUpperCase()} ${slot.id}`}
                                  step={0.05}
                                  value={slot.position[axis]}
                                  onChange={(v) => {
                                    if (v !== null)
                                      updateSlot(slot.id, {
                                        position: {
                                          ...slot.position,
                                          [axis]: v,
                                        },
                                      });
                                  }}
                                />
                              </label>
                            ))}
                            {(["width", "height", "depth"] as const).map(
                              (axis) => (
                                <label key={axis}>
                                  {
                                    (
                                      {
                                        width: "长度",
                                        height: "高度",
                                        depth: "宽度",
                                      } as const
                                    )[axis]
                                  }
                                  （米）
                                  <InputNumber
                                    aria-label={`槽位尺寸 ${axis} ${slot.id}`}
                                    min={0.01}
                                    step={0.05}
                                    value={slot.bounds[axis]}
                                    onChange={(v) => {
                                      if (v !== null)
                                        updateSlot(slot.id, {
                                          bounds: { ...slot.bounds, [axis]: v },
                                        });
                                    }}
                                  />
                                </label>
                              ),
                            )}
                            <label>
                              允许嵌套
                              <Switch
                                aria-label={"槽位允许嵌套 " + slot.id}
                                checked={slot.allowNested}
                                onChange={(v) =>
                                  updateSlot(slot.id, { allowNested: v })
                                }
                              />
                            </label>
                            <label>
                              内部物品可拾取
                              <Switch
                                aria-label={"槽位允许拾取 " + slot.id}
                                checked={slot.allowPickup ?? true}
                                onChange={(v) =>
                                  updateSlot(slot.id, { allowPickup: v })
                                }
                              />
                            </label>
                            <label className="slot-wide">
                              解锁条件
                              <Input
                                aria-label={"槽位解锁条件 " + slot.id}
                                value={slot.unlockCondition ?? ""}
                                onChange={(e) =>
                                  updateSlot(slot.id, {
                                    unlockCondition: e.target.value,
                                  })
                                }
                              />
                            </label>
                          </div>
                        </details>
                        {childrenOf(p, prop.id)
                          .filter((x) => x.slotId === slot.id)
                          .map((child) => (
                            <div className="contained-item" key={child.id}>
                              <button
                                onClick={() => {
                                  setPropId(child.id);
                                  setXray(true);
                                }}
                              >
                                {child.name}
                              </button>
                              <Button
                                size="small"
                                onClick={() => moveToGround(child.id)}
                              >
                                移出
                              </Button>
                              <Button
                                size="small"
                                danger
                                onClick={() => deleteProp(child.id)}
                              >
                                删除
                              </Button>
                            </div>
                          ))}
                      </div>
                    ))}
                    <Select
                      aria-label="选择内部新素材"
                      showSearch
                      value={containerAsset}
                      options={assets
                        .filter((a) => a.category === "线索" || a.canContain)
                        .map((a) => ({ value: a.id, label: a.name }))}
                      onChange={setContainerAsset}
                    />
                    <Button
                      block
                      onClick={() => choosePlacement(prop.id, containerAsset)}
                    >
                      添加新物品
                    </Button>
                    <Select
                      aria-label="移入已有物品"
                      placeholder="选择已有物品移入"
                      value={undefined}
                      options={p.props
                        .filter(
                          (x) =>
                            x.roomId === prop.roomId &&
                            x.id !== prop.id &&
                            !descendants(p, x.id).some((d) => d.id === prop.id),
                        )
                        .map((x) => ({ value: x.id, label: x.name }))}
                      onChange={(v) => choosePlacement(prop.id, undefined, v)}
                    />
                  </section>
                )}
                <PropMechanismEditor project={p} prop={prop} commit={change=>{if(motionPreviewing)exitMotionTarget();commit(change)}} onLocate={target=>{exitMotionTarget();setPropId(target);setFocus3D(`${target}:${Date.now()}`)}} onEditPanel={beginMotionTarget} onPreviewReset={target=>{const subject=p.props.find(item=>item.id===target);if(!subject)return;exitMotionTarget();resetPreviewTarget.current=target;setRoomId(subject.roomId);setPropId(target);setSpaceView('3d');setFocus3D(`${target}:${Date.now()}`)}} />
                <Collapse
                  ghost
                  defaultActiveKey={locationParams.get('field')==='targetRoomId'?['advanced']:undefined}
                  items={[
                    {
                      key: "advanced",
                      label: "高级属性与业务关联",
                      children: (
                        <>
                          <label>
                            所属剧情章节
                            <Select
                              aria-label="道具关联章节"
                              allowClear
                              value={prop.chapterId}
                              options={p.chapters.map((c) => ({
                                value: c.id,
                                label: c.title,
                              }))}
                              onChange={(v) => updateProp({ chapterId: v })}
                            />
                          </label>
                          <div className="switch-row">
                            可交互{" "}
                            <Switch
                              aria-label="道具可交互"
                              checked={prop.interactive}
                              onChange={(v) => updateProp({ interactive: v })}
                            />
                          </div>
                          <div className="switch-row">
                            可拾取{" "}
                            <Switch
                              aria-label="道具可拾取"
                              checked={prop.pickup}
                              onChange={(v) => updateProp({ pickup: v })}
                            />
                          </div>
                          <div className="switch-row">
                            具有碰撞体{" "}
                            <Switch
                              aria-label="道具碰撞体"
                              checked={prop.collision}
                              onChange={(v) => updateProp({ collision: v })}
                            />
                          </div>
                          <div className="switch-row">
                            初始可见{" "}
                            <Switch
                              aria-label="道具初始可见"
                              checked={prop.visible}
                              onChange={(v) => updateProp({ visible: v })}
                            />
                          </div>
                          {[
                            "diary",
                            "letter",
                            "book",
                            "photo",
                            "map",
                            "note",
                            "codeCard",
                          ].includes(prop.assetId) && (
                            <div className="switch-row">
                              可阅读
                              <Switch
                                aria-label="线索可阅读"
                                checked={prop.readable ?? true}
                                onChange={(v) => updateProp({ readable: v })}
                              />
                            </div>
                          )}
                          {prop.assetId === "key" && (
                            <>
                              <label>
                                钥匙外观
                                <Input
                                  aria-label="钥匙外观"
                                  value={prop.keyAppearance ?? ""}
                                  onChange={(e) =>
                                    updateProp({
                                      keyAppearance: e.target.value,
                                    })
                                  }
                                />
                              </label>
                              <label>
                                用途说明
                                <Input
                                  aria-label="钥匙用途"
                                  value={prop.useDescription}
                                  onChange={(e) =>
                                    updateProp({
                                      useDescription: e.target.value,
                                    })
                                  }
                                />
                              </label>
                            </>
                          )}
                          {[
                            "door",
                            "secretDoor",
                            "hiddenEntrance",
                            "passage",
                            "corridor",
                            "stairs",
                          ].includes(prop.assetId) && (
                            <label>
                              目标房间
                              <Select
                                aria-label="门目标房间"
                                allowClear
                                value={prop.targetRoomId}
                                options={p.rooms
                                  .filter((r) => r.id !== room.id)
                                  .map((r) => ({ value: r.id, label: r.name }))}
                                onChange={(v) =>
                                  updateProp({ targetRoomId: v })
                                }
                              />
                            </label>
                          )}
                          {[
                            "door",
                            "secretDoor",
                            "hiddenEntrance",
                            "passage",
                            "corridor",
                            "stairs",
                          ].includes(prop.assetId) && (
                            <>
                              <label>
                                出口位置 X（米）
                                <InputNumber
                                  aria-label="出口位置 X"
                                  value={prop.exitPosition?.x ?? 0.5}
                                  min={0}
                                  onChange={(v) => {
                                    if (v !== null)
                                      updateProp({
                                        exitPosition: {
                                          x: v,
                                          z: prop.exitPosition?.z ?? 1,
                                        },
                                      });
                                  }}
                                />
                              </label>
                              <label>
                                出口位置 Z（米）
                                <InputNumber
                                  aria-label="出口位置 Z"
                                  value={prop.exitPosition?.z ?? 1}
                                  min={0}
                                  onChange={(v) => {
                                    if (v !== null)
                                      updateProp({
                                        exitPosition: {
                                          x: prop.exitPosition?.x ?? 0.5,
                                          z: v,
                                        },
                                      });
                                  }}
                                />
                              </label>
                              <div className="switch-row">
                                隐藏入口{" "}
                                <Switch
                                  aria-label="隐藏入口"
                                  checked={prop.hidden}
                                  onChange={(v) => updateProp({ hidden: v })}
                                />
                              </div>
                              <div className="switch-row">
                                双向通行
                                <Switch
                                  aria-label="双向通行"
                                  checked={prop.bidirectional ?? true}
                                  onChange={(v) =>
                                    updateProp({ bidirectional: v })
                                  }
                                />
                              </div>
                            </>
                          )}
                          {isOpening(prop)&&room&&<section className="property-group">
                            <h3>门洞与安装</h3><p className="muted">门洞由当前实例派生。移动或删除门后，旧位置墙段会自动恢复。</p>
                            <label>安装墙面<Select aria-label="门安装墙面" value={prop.wallMount?.side??snapOpening(room,prop).wallMount?.side} options={['left','right','back','front'].map(side=>({value:side,label:{left:'左墙',right:'右墙',back:'后墙',front:'前墙'}[side as 'left'|'right'|'back'|'front']}))} onChange={side=>{const point={...prop.transform.position};if(side==='left')point.x=0;if(side==='right')point.x=room.width;if(side==='back')point.z=0;if(side==='front')point.z=room.depth;updateProp({transform:{...prop.transform,position:point},wallMount:{...(prop.wallMount??snapOpening(room,prop).wallMount!),side,offset:side==='left'||side==='right'?point.z:point.x}})}}/></label>
                            <label>铰链方向<Select aria-label="门铰链方向" value={prop.wallMount?.hinge??'left'} options={[{value:'left',label:'左侧'},{value:'right',label:'右侧'}]} onChange={hinge=>updateProp({wallMount:{...(prop.wallMount??snapOpening(room,prop).wallMount!),hinge}})}/></label>
                            <label>开启方向<Select aria-label="门开启方向" value={prop.wallMount?.swing??'in'} options={[{value:'in',label:'向内'},{value:'out',label:'向外'}]} onChange={swing=>updateProp({wallMount:{...(prop.wallMount??snapOpening(room,prop).wallMount!),swing}})}/></label>
                            <label>最大开启角度<InputNumber aria-label="门最大开启角度" min={30} max={160} value={prop.wallMount?.maxAngle??90} onChange={maxAngle=>updateProp({wallMount:{...(prop.wallMount??snapOpening(room,prop).wallMount!),maxAngle:maxAngle??90}})} style={{width:'100%'}}/></label>
                          </section>}
                          {["wall", "partition", "window"].includes(
                            prop.assetId,
                          ) && (
                            <p className="muted">
                              直线建筑组件；位置、宽度与旋转会在 3D
                              中作为墙体或门窗边界读取。
                            </p>
                          )}
                          {["desk", "table"].includes(prop.assetId) && (
                            <p className="muted">
                              桌面物品可在其属性中选择本组件作为支撑物。
                            </p>
                          )}
                          {prop.assetId === "shelf" && (
                            <>
                              <div className="switch-row">
                                可移动{" "}
                                <Switch
                                  aria-label="书架可移动"
                                  checked={prop.movable}
                                  onChange={(v) => updateProp({ movable: v })}
                                />
                              </div>
                              {relationSelect("coveredPropId", "遮挡的入口")}
                            </>
                          )}
                          {["button", "lever", "pressurePlate"].includes(
                            prop.assetId,
                          ) && (
                            <>
                              <label>
                                触发方式
                                <Select
                                  aria-label="机关触发方式"
                                  value={prop.triggerMode ?? "点击"}
                                  options={[
                                    "点击",
                                    "拉动",
                                    "旋转",
                                    "踩踏",
                                    "自动",
                                  ].map((value) => ({ value, label: value }))}
                                  onChange={(v) =>
                                    updateProp({ triggerMode: v })
                                  }
                                />
                              </label>
                            </>
                          )}
                          {relationSelect("supportPropId", "放置于组件表面")}
                          {relationSelect(
                            "containedInPropId",
                            "存放于组件内部",
                          )}
                          {prop.assetId !== "shelf" &&
                            relationSelect("coveredPropId", "遮挡的组件")}
                        </>
                      ),
                    },
                  ]}
                />
              </>
            ) : room ? (
              <>
                <h2>房间属性</h2>
                <label>
                  房间名称
                  <Input
                    aria-label="房间名称"
                    value={room.name}
                    onChange={(e) => updateRoom({ name: e.target.value })}
                  />
                </label>
                <label>
                  描述
                  <Input.TextArea
                    aria-label="房间描述"
                    value={room.description}
                    onChange={(e) =>
                      updateRoom({ description: e.target.value })
                    }
                  />
                </label>
                <label>
                  类型
                  <Select
                    aria-label="房间类型"
                    value={room.roomType}
                    options={["书房", "档案室", "实验室", "仓库", "通用"].map(
                      (value) => ({ value, label: value }),
                    )}
                    onChange={(v) => updateRoom({ roomType: v })}
                  />
                </label>
                <div className="property-grid">
                  {value("房间长度 X（米）", room.width, (n) =>
                    updateRoom({ width: n }),
                  )}
                  {value("房间纵深 Z（米）", room.depth, (n) =>
                    updateRoom({ depth: n }),
                  )}
                  {value("房间高度 Y（米）", room.height, (n) =>
                    updateRoom({ height: n }),
                  )}
                  {value("出生点 X", room.spawn.x, (n) =>
                    updateRoom({ spawn: { ...room.spawn, x: n } }),
                  )}
                  {value("出生点 Z", room.spawn.z, (n) =>
                    updateRoom({ spawn: { ...room.spawn, z: n } }),
                  )}
                  {value(
                    "出生朝向",
                    room.spawn.yaw,
                    (n) => updateRoom({ spawn: { ...room.spawn, yaw: n } }),
                    15,
                  )}
                </div>
                <label>
                  地板样式
                  <Select
                    aria-label="地板样式"
                    value={room.floorMaterialId}
                    options={["stone", "wood", "concrete"].map((value) => ({
                      value,
                      label: value,
                    }))}
                    onChange={(v) => updateRoom({ floorMaterialId: v })}
                  />
                </label>
                <label>
                  墙面样式
                  <Select
                    aria-label="墙面样式"
                    value={room.wallMaterialId}
                    options={["plaster", "brick", "metal"].map((value) => ({
                      value,
                      label: value,
                    }))}
                    onChange={(v) => updateRoom({ wallMaterialId: v })}
                  />
                </label>
                <label>墙体厚度（米）<InputNumber aria-label="墙体厚度" min={0.08} max={0.6} step={0.02} value={room.wallThickness??0.2} onChange={value=>updateRoom({wallThickness:value??0.2})} style={{width:'100%'}}/></label>
                <label>环境光<InputNumber aria-label="房间环境光" min={0.35} max={1.7} step={0.05} value={room.ambienceLight??1} onChange={value=>updateRoom({ambienceLight:value??1})} style={{width:'100%'}}/></label>
                <label>
                  所属章节
                  <Select
                    aria-label="房间关联章节"
                    allowClear
                    value={room.chapterId}
                    options={p.chapters.map((c) => ({
                      value: c.id,
                      label: c.title,
                    }))}
                    onChange={(v) => updateRoom({ chapterId: v })}
                  />
                </label>
                <div className="switch-row">
                  玩家入口房间{" "}
                  <Switch
                    aria-label="入口房间"
                    checked={p.entryRoomId === room.id}
                    onChange={(v) => {
                      if (v) commit((p) => ({ ...p, entryRoomId: room.id }));
                    }}
                  />
                </div>
                <p className="muted">房间出口通过「门」道具的目标房间配置。</p>
                <div className="quick-actions">
                  <Button onClick={duplicateRoom}>复制房间</Button>
                  <Button danger onClick={deleteRoom}>
                    删除房间
                  </Button>
                </div>
              </>
            ) : (
              <div className="empty">创建房间后即可编辑属性。</div>
            )}
          </aside>
        </div>
      )}
      <p className="muted">
        2D 与 3D 编辑器共享房间、道具、门与出生点数据，可通过顶部按钮或侧边栏切换。
        <Link to={`/projects/${id}/story`}>返回剧情编辑</Link>
      </p>
      <Modal
        open={!!roomDraft}
        title="配置新房间"
        afterOpenChange={open => {
          if (open) document.querySelector<HTMLInputElement>(".coach-room-name input")?.select();
        }}
        onCancel={() => editRoomDraft()}
        okText="确认创建"
        okButtonProps={{ disabled: !validName || !validSize, ...{ "data-tour-id": "room-confirm" } }}
        onOk={() => {
          if (!roomDraft || !validName || !validSize) return;
          createRoom({ ...roomDraft, spawn: {
            ...roomDraft.spawn, x: Math.min(1.2, roomDraft.width / 2), z: Math.min(1.2, roomDraft.depth / 2),
          } });
        }}
      >
        {roomDraft && <>
          <label className="coach-room-name" data-tour-id="room-name">房间名称 *
            <Input status={validName ? undefined : "error"} aria-label="新房间名称" value={roomDraft.name} onChange={e => editRoomDraft({ ...roomDraft, name: e.target.value })} />
            {!validName && <div role="alert" className="field-error">请填写房间名称</div>}
          </label>
          <fieldset data-tour-id="room-size">
            <legend>房间尺寸（米）</legend>
            <div className="property-grid">
              {(["width", "depth", "height"] as const).map((key, i) => <label key={key}>
                {["长度 X", "纵深 Z", "高度 Y"][i]}
                <InputNumber aria-label={["新房间长度", "新房间纵深", "新房间高度"][i]}
                  status={roomDraft[key] > 0 ? undefined : "error"} value={roomDraft[key] || null}
                  onChange={n => editRoomDraft({ ...roomDraft, [key]: n ?? 0 })}/>
              </label>)}
            </div>
            {!validSize && <div role="alert" className="field-error">请填写大于零的房间尺寸</div>}
          </fieldset>
        </>}
      </Modal>
      <Modal
        open={!!pendingPlacement}
        title="选择组件放置方式"
        onCancel={() => setPendingPlacement(undefined)}
        onOk={confirmPlacement}
        okText={pendingPlacement?.assetId ? "创建并放置" : "移动原实例"}
        okButtonProps={{...{ 'data-tour-id': 'placement-confirm' }, disabled:placementMode === 'inside' && (p.props.find(x=>x.id===pendingPlacement?.parentId)?.storageSlots?.length??0)>1 && !placementSlot}}
      >
        <p
          data-target-id={pendingPlacement?.parentId}
          data-moving-id={pendingPlacement?.instanceId}
        >
          目标：{p.props.find((x) => x.id === pendingPlacement?.parentId)?.name}
          。已有物品移动后保留原实例 ID。
        </p>
        <label>
          放置方式
          <Select
            aria-label="放置方式"
            value={placementMode}
            options={(
              [
                ["inside", "放入内部"],
                ["surface", "放在表面"],
                ["behind", "隐藏在后方"],
              ] as const
            )
              .filter(([mode]) => {
                const a = assets.find(
                  (x) =>
                    x.id ===
                    p.props.find((y) => y.id === pendingPlacement?.parentId)
                      ?.assetId,
                );
                return mode === "inside"
                  ? a?.canContain
                  : mode === "surface"
                    ? a?.canSupport
                    : a?.canCover;
              })
              .map(([value, label]) => ({ value, label }))}
            onChange={(v) => {
              setPlacementMode(v);
              const slots=p.props.find((x) => x.id === pendingPlacement?.parentId)?.storageSlots;
              setPlacementSlot(slots?.length===1?slots[0].id:undefined);
            }}
          />
        </label>
        {placementMode === "inside" && (
          <label>
            容器槽位
            <Select
              aria-label="容器槽位"
              value={placementSlot}
              placeholder="请选择目标槽位"
              options={p.props
                .find((x) => x.id === pendingPlacement?.parentId)
                ?.storageSlots?.map((s) => ({ value: s.id, label: s.name }))}
              onChange={setPlacementSlot}
            />
          </label>
        )}
      </Modal>
      <Modal
        open={!!deleteTargetId}
        title="删除组件及内部物品"
        onCancel={() => setDeleteTargetId(undefined)}
        footer={
          <>
            <Button onClick={() => setDeleteTargetId(undefined)}>取消</Button>
            {!!deleteTargetId && childrenOf(p, deleteTargetId).length > 0 && (
              <Button onClick={() => performDelete("eject")}>
                移出物品后删除
              </Button>
            )}
            <Button
              danger
              type="primary"
              onClick={() => performDelete("cascade")}
            >
              同时删除内部物品
            </Button>
          </>
        }
      >
        <p>
          目标：{p.props.find((x) => x.id === deleteTargetId)?.name}。包含{" "}
          {deleteTargetId ? descendants(p, deleteTargetId).length : 0}{" "}
          件后代物品；删除可撤销。
          {deleteTargetId&&referencesToProp(p,deleteTargetId).map((ref,i)=><span key={i}> 引用此对象的{ref}将失效，请重新关联。</span>)}
        </p>
      </Modal>
      <Modal
        open={help}
        title="2D 空间编辑入门"
        onCancel={() => {
          setHelp(false);
          localStorage.setItem("escape-rooms-help", "dismissed");
        }}
        footer={
          <Button
            type="primary"
            onClick={() => {
              setHelp(false);
              localStorage.setItem("escape-rooms-help", "dismissed");
            }}
          >
            开始设计
          </Button>
        }
      >
        <p>
          ① 在全局地图创建和移动房间，添加普通门或隐藏连接。②
          双击房间进入内部。③ 从左侧拖入组件，或点击 ＋
          自动寻找空位；右侧可配置米制坐标和关联对象。
        </p>
        <p>
          拖拽空白画布可平移，滚轮缩放。Ctrl+Z 撤销、Ctrl+Shift+Z 重做、Delete
          删除选中道具、Esc 取消选择。
        </p>
      </Modal>
    </main>
  );
}
