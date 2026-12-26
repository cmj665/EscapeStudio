import {panelPose,panelRoomPose,usesCover} from '../../domain/hiddenDoor';
import {createContext,useContext,useEffect,useRef,useState} from 'react';
import {App,Button,Segmented,Slider,Tooltip} from 'antd';
import {Canvas,useThree,type ThreeEvent} from '@react-three/fiber';
import {Html,OrbitControls,TransformControls,OrthographicCamera,PerspectiveCamera} from '@react-three/drei';
import {Group,Plane,Raycaster,Vector2,Vector3 as ThreeVector3} from 'three';
import type {OrbitControls as OrbitControlsImpl} from 'three-stdlib';
import type {Project,Prop,Room,Vector3} from '../../domain/types';
import {childrenOf,descendants,roomPose} from '../../domain/hierarchy';
import {connectionKinds,origin} from '../../domain/map';
import {corridors} from '../../domain/corridors';
import {roomAtWorld,worldPosition,worldToRoom,wallCuts,wallThickness,doorMountedProp,isOpening} from './sceneMath';
import {transformError} from './sceneMath';
import {AssetModel} from './Models';
import './scene3d.css';

const EditPose=createContext<{draft?:{id:string;transform:Prop['transform']};reference?:Project;previewing?:boolean}>({});
const RAD=Math.PI/180;
export type TransformMode='select'|'direct'|'translate'|'rotate'|'scale';
export type DropHit={roomId?:string;targetId?:string;point:Vector3;wallSide?:string};
type SceneProps={poseDraft?:{id:string;transform:Prop['transform']};referenceProject?:Project;previewing?:boolean;project:Project;roomId:string;selectedId?:string;xray:boolean;dragAsset?:string;onSelect:(id?:string,roomId?:string)=>void;onAdd:(assetId:string,hit:DropHit)=>void;onMoveExisting:(instanceId:string,hit:DropHit)=>void;onPreview:(id?:string,transform?:Prop['transform'])=>void;onCommit:(id:string,transform:Prop['transform'])=>string|undefined;focusId?:string};

function ConnectionBridges({project}:{project:Project}){return <group>{corridors(project).map(path=>{const dx=path.to.x-path.from.x,dz=path.to.z-path.from.z,length=Math.hypot(dx,dz);return <group key={path.id} position={[(path.from.x+path.to.x)/2,0,(path.from.z+path.to.z)/2]} rotation={[0,Math.atan2(dx,dz),0]} userData={{instanceId:path.id,roomId:path.sourceId}}><mesh position={[0,-.025,0]}><boxGeometry args={[path.width,.05,length]}/><meshStandardMaterial color="#615967"/></mesh>{[-1,1].map(side=><mesh key={side} position={[side*path.width/2,path.height/2,0]}><boxGeometry args={[.14,path.height,length]}/><meshStandardMaterial color="#706879"/></mesh>)}<mesh position={[0,path.height,0]}><boxGeometry args={[path.width,.12,length]}/><meshStandardMaterial color="#595160"/></mesh></group>})}</group>}
function RoomShell({project,room,hideWalls,cutaway,shadows}:{project:Project;room:Room;hideWalls:boolean;cutaway:boolean;shadows:boolean}){
 const floorColor={wood:'#514439',stone:'#45414a',concrete:'#464b50'}[room.floorMaterialId??'stone']??'#45414a';
 const wallColor={plaster:'#82778a',brick:'#66545c',metal:'#5f6973'}[room.wallMaterialId??'plaster']??'#82778a';
 const walls=(['left','right','back','front'] as const).filter(side=>!hideWalls&&!(cutaway&&side==='front'));
 return <group userData={{roomId:room.id}}>
  <mesh rotation={[-Math.PI/2,0,0]} position={[room.width/2,-.035,room.depth/2]} receiveShadow userData={{roomId:room.id,kind:'floor'}}><planeGeometry args={[room.width,room.depth]}/><meshStandardMaterial color={floorColor} roughness={.95}/></mesh>
  <gridHelper args={[Math.max(room.width,room.depth),Math.max(1,Math.round(Math.max(room.width,room.depth)*4)),'#8e8393','#615767']} position={[room.width/2,.005,room.depth/2]}/>
  {walls.flatMap(side=>wallCuts(project,room,side).map((segment,i)=>{const span=segment.end-segment.start,height=segment.top-segment.bottom;if(span<=.001||height<=.001)return null;const along=(segment.start+segment.end)/2;const x=side==='left'?0:side==='right'?room.width:along,z=side==='back'?0:side==='front'?room.depth:along;return <mesh key={`${side}-${i}`} position={[x,(segment.top+segment.bottom)/2,z]} castShadow={shadows} receiveShadow userData={{roomId:room.id,wallSide:side}}><boxGeometry args={side==='left'||side==='right'?[wallThickness(room),height,span]:[span,height,wallThickness(room)]}/><meshStandardMaterial color={wallColor} roughness={.92} side={2}/></mesh>}))}
  <mesh position={[room.spawn.x,.045,room.spawn.z]} rotation={[-Math.PI/2,0,0]} userData={{roomId:room.id,kind:'spawn'}}><ringGeometry args={[.18,.28,20]}/><meshBasicMaterial color="#9bd5b1" side={2}/></mesh>
 </group>;
}
function ModelNode({project,prop,selectedId,xray,openContainers,setOpenContainers,mode,space,snapping,containerView,shellOpacity,onSelect,onPreview,onCommit,onMoveExisting,projectPointer,setDragging,onFeedback,onModelError}:{project:Project;prop:Prop;selectedId?:string;xray:boolean;openContainers:Set<string>;setOpenContainers:(id:string)=>void;mode:TransformMode;space:'world'|'local';snapping:boolean;containerView?:{id:string;mode:'xray'|'open'|'section'};shellOpacity:number;onSelect:SceneProps['onSelect'];onPreview:SceneProps['onPreview'];onCommit:SceneProps['onCommit'];onMoveExisting:SceneProps['onMoveExisting'];projectPointer:React.MutableRefObject<((x:number,y:number,ignoreId?:string)=>DropHit|undefined)|undefined>;setDragging:(value:boolean)=>void;onFeedback:(value:string)=>void;onModelError:(error:Error)=>void}){
 const edit=useContext(EditPose),isPose=edit.draft?.id===prop.id,revealAmount=0;
 const asset=project.assets.find(a=>a.id===prop.assetId),group=useRef<Group>(null),selected=selectedId===prop.id,opened=openContainers.has(prop.id)||containerView?.id===prop.id&&containerView.mode==='open',children=childrenOf(project,prop.id),transparent=containerView?.id===prop.id&&containerView?.mode==='xray',section=containerView?.id===prop.id&&containerView.mode==='section';
 const [hovered,setHovered]=useState(false),[draggingLocal,setDraggingLocal]=useState(false);
 const drag=useRef<{pointerId:number;plane:Plane;offset:ThreeVector3;origin:Prop['transform'];moved:boolean}|undefined>(undefined);
 const transform=isPose?edit.draft!.transform:doorMountedProp(project.rooms.find(r=>r.id===prop.roomId)!,prop).transform;
 const read=():Prop['transform']|undefined=>{const obj=group.current;if(!obj)return;return{position:{x:obj.position.x,y:obj.position.y,z:obj.position.z},yaw:-obj.rotation.y/RAD,pitch:obj.rotation.x/RAD,roll:obj.rotation.z/RAD,scale:{x:obj.scale.x,y:obj.scale.y,z:obj.scale.z}}};
 const restore=()=>{const obj=group.current;if(!obj)return;obj.position.set(transform.position.x,transform.position.y,transform.position.z);obj.rotation.set((transform.pitch??0)*RAD,-transform.yaw*RAD,(transform.roll??0)*RAD,'YXZ');obj.scale.set(transform.scale.x,transform.scale.y,transform.scale.z)};
 const finish=()=>{drag.current=undefined;setDraggingLocal(false);setDragging(false);onPreview()};
 useEffect(()=>{if(!draggingLocal)return;const onKey=(e:KeyboardEvent)=>{if(e.key==='Escape'){restore();finish();onFeedback('已取消拖动，位置未保存')}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[draggingLocal]);
 const pointerDown=(event:ThreeEvent<PointerEvent>)=>{if(edit.previewing||mode!=='direct'||event.button!==0)return;event.stopPropagation();onSelect(prop.id,prop.roomId);const obj=group.current;if(!obj)return;obj.updateWorldMatrix(true,false);const base=new ThreeVector3();obj.getWorldPosition(base);let normal=new ThreeVector3(0,1,0);if(prop.placementType==='wall'||isOpening(prop)){const room=project.rooms.find(r=>r.id===prop.roomId);const local=transform.position;if(room){const dx=Math.min(local.x,room.width-local.x),dz=Math.min(local.z,room.depth-local.z);normal=dx<dz?new ThreeVector3(1,0,0):new ThreeVector3(0,0,1)}}const plane=new Plane().setFromNormalAndCoplanarPoint(normal,base),point=new ThreeVector3();if(!event.ray.intersectPlane(plane,point))return;drag.current={pointerId:event.pointerId,plane,offset:base.clone().sub(point),origin:structuredClone(transform),moved:false};(event.target as HTMLElement|null)?.setPointerCapture?.(event.pointerId);setDraggingLocal(true);setDragging(true);onFeedback(`正在拖动 ${prop.name}`)};
 const pointerMove=(event:ThreeEvent<PointerEvent>)=>{const state=drag.current,obj=group.current;if(!state||!obj||event.pointerId!==state.pointerId)return;event.stopPropagation();const point=new ThreeVector3();if(!event.ray.intersectPlane(state.plane,point))return;const world=point.add(state.offset),local=obj.parent!.worldToLocal(world.clone());const next=structuredClone(transform);const snap=(v:number)=>snapping?Math.round(v/.25)*.25:v;if(prop.placementType==='wall'||isOpening(prop)){next.position.y=snap(local.y);const room=project.rooms.find(r=>r.id===prop.roomId),pose=transform.position;if(room&&Math.min(pose.x,room.width-pose.x)<Math.min(pose.z,room.depth-pose.z))next.position.z=snap(local.z);else next.position.x=snap(local.x)}else{next.position.x=snap(local.x);next.position.z=snap(local.z)}if(Math.hypot(next.position.x-state.origin.position.x,next.position.y-state.origin.position.y,next.position.z-state.origin.position.z)>.005)state.moved=true;obj.position.set(next.position.x,next.position.y,next.position.z);onPreview(prop.id,next);const error=transformError(project,{...prop,transform:next});onFeedback(error?`非法位置：${error}`:`目标 X ${next.position.x.toFixed(2)} · Y ${next.position.y.toFixed(2)} · Z ${next.position.z.toFixed(2)} m${snapping?' · 网格吸附':''}`)};
 const pointerUp=(event:ThreeEvent<PointerEvent>)=>{const state=drag.current;if(!state||event.pointerId!==state.pointerId)return;event.stopPropagation();(event.target as HTMLElement|null)?.releasePointerCapture?.(event.pointerId);const next=read(),hit=projectPointer.current?.(event.nativeEvent.clientX,event.nativeEvent.clientY,prop.id);const target=project.props.find(item=>item.id===hit?.targetId),targetAsset=project.assets.find(item=>item.id===target?.assetId);if(state.moved&&target&&target.id!==prop.id&&(targetAsset?.canContain||targetAsset?.canSupport||targetAsset?.canCover)){restore();finish();onMoveExisting(prop.id,hit!);return}if(state.moved&&prop.parentId&&hit?.roomId&&!hit.targetId&&next&&transformError(project,{...prop,transform:next})){restore();finish();onMoveExisting(prop.id,hit);return}if(state.moved&&next){const error=onCommit(prop.id,next);if(error){restore();onFeedback(`非法位置：${error}`)}else onFeedback('位置已保存，可撤销')}else restore();finish()};
 const recursive={project,selectedId,xray,openContainers,setOpenContainers,mode,space,snapping,containerView,shellOpacity,onSelect,onPreview,onCommit,onMoveExisting,projectPointer,setDragging,onFeedback,onModelError};
 const content=<group ref={group} position={[transform.position.x,transform.position.y,transform.position.z]} rotation={[(transform.pitch??0)*RAD,-transform.yaw*RAD,(transform.roll??0)*RAD]} rotation-order="YXZ" scale={prop.reveal&&!usesCover(prop)?[1,1,1]:[transform.scale.x,transform.scale.y,transform.scale.z]} userData={{instanceId:prop.id,roomId:prop.roomId}} onClick={(event:ThreeEvent<MouseEvent>)=>{event.stopPropagation();onSelect(prop.id,prop.roomId)}} onDoubleClick={(event:ThreeEvent<MouseEvent>)=>{event.stopPropagation();setOpenContainers(prop.id)}} onPointerOver={e=>{e.stopPropagation();setHovered(true)}} onPointerOut={e=>{e.stopPropagation();setHovered(false)}} onPointerDown={pointerDown} onPointerMove={pointerMove} onPointerUp={pointerUp} onPointerCancel={()=>{if(drag.current){restore();finish()}}}>
  {prop.reveal&&prop.hidden&&!xray&&!usesCover(prop)?(()=>{const pose=isPose?{position:{x:0,y:0,z:0},yaw:0}:panelPose(prop,revealAmount);return <group position={[pose.position.x,pose.position.y,pose.position.z]} rotation={[0,-pose.yaw*RAD,0]}><mesh position={[0,prop.bounds.height*prop.transform.scale.y/2,0]}><boxGeometry args={[prop.bounds.width*prop.transform.scale.x,prop.bounds.height*prop.transform.scale.y,project.rooms.find(r=>r.id===prop.roomId)?.wallThickness??.2]}/><meshStandardMaterial color={project.rooms.find(r=>r.id===prop.roomId)?.wallMaterialId==='metal'?'#5f6973':project.rooms.find(r=>r.id===prop.roomId)?.wallMaterialId==='brick'?'#66545c':'#82778a'}/></mesh></group>})():prop.reveal&&usesCover(prop)&&prop.hidden&&!xray?null:<AssetModel asset={asset} prop={prop} selected={selected||hovered} opened={opened} xray={xray} wallDepth={project.rooms.find(r=>r.id===prop.roomId)?.wallThickness??.2} shellOpacity={transparent?shellOpacity:section?0:1} onError={onModelError}/>}
  {!!containerView&&containerView.id===prop.parentId&&<Html center position={[0,prop.bounds.height*.5,0]} className="scene3d-object-label" style={{pointerEvents:'auto'}}><span data-instance-label={prop.id} onClick={event=>{event.stopPropagation();onSelect(prop.id,prop.roomId)}}>{prop.name}</span></Html>}
  {children.filter(child=>xray||opened||transparent||section||selectedId===child.id||!!selectedId&&descendants(project,child.id).some(item=>item.id===selectedId)||child.placementType==='surface'||!child.hidden&&child.placementType!=='inside').map(child=><group key={child.id} position={[0,0,opened&&child.placementType==='inside'&&['drawer','nightstand'].includes(prop.assetId)?prop.bounds.depth*.55:0]}><ModelNode prop={child} {...recursive}/></group>)}
 </group>;
 const reference=edit.reference?.props.find(p=>p.id===prop.id),refPose=reference?.reveal&&!usesCover(reference)?panelRoomPose(edit.reference!,reference,0):reference?.transform;
 const ghost=(draggingLocal||isPose)&&refPose?<mesh position={[refPose.position.x,refPose.position.y+prop.bounds.height*transform.scale.y/2,refPose.position.z]} rotation={[0,-refPose.yaw*RAD,0]} scale={[prop.bounds.width*transform.scale.x,prop.bounds.height*transform.scale.y,prop.bounds.depth*transform.scale.z]} raycast={()=>{}}><boxGeometry args={[1,1,1]}/><meshBasicMaterial color="#b7a9c7" wireframe transparent opacity={.55} depthTest={false}/></mesh>:null;
 if(edit.previewing||isPose&&mode==='scale'||!selected||mode==='direct'||mode==='select')return <>{ghost}{content}</>;
 return <>{ghost}<TransformControls mode={mode} space={space} translationSnap={snapping?.25:undefined} rotationSnap={snapping?Math.PI/12:undefined} scaleSnap={snapping?.1:undefined} showX={mode!=='rotate'||!isPose} showY showZ={mode!=='rotate'||!isPose} onObjectChange={()=>onPreview(prop.id,read())} onMouseUp={()=>{const next=read();if(!next)return;const error=onCommit(prop.id,next);if(error)restore();onPreview()}}>{content}</TransformControls></>;
}
function CameraRig({project,roomId,selectedId,focusId,preset,all,orthographic,controls}:{project:Project;roomId:string;selectedId?:string;focusId?:string;preset:string;all:boolean;orthographic:boolean;controls:React.RefObject<OrbitControlsImpl|null>}){
 const {camera}=useThree();
 useEffect(()=>{const room=project.rooms.find(r=>r.id===roomId)??project.rooms[0];if(!room)return;let target=new ThreeVector3();let span=Math.max(room.width,room.depth,room.height);
  const selected=project.props.find(p=>p.id===(focusId?.split(':')[0]??selectedId));
  if(selected){const v=worldPosition(project,selected);target.set(v.x,v.y+selected.bounds.height/2,v.z);span=Math.max(3,Math.min(9,span*.65))}
  else if(all){const minX=Math.min(...project.rooms.map(r=>origin(r).x)),maxX=Math.max(...project.rooms.map(r=>origin(r).x+r.width)),minZ=Math.min(...project.rooms.map(r=>origin(r).z)),maxZ=Math.max(...project.rooms.map(r=>origin(r).z+r.depth));target.set((minX+maxX)/2,0,(minZ+maxZ)/2);span=Math.max(maxX-minX,maxZ-minZ,5)}
  else{const at=origin(room);target.set(at.x+room.width/2,room.height*.35,at.z+room.depth/2)}
  const distance=Math.max(5,span*1.7),offset=preset==='top'?[.001,distance,.001]:preset==='front'?[0,distance*.35,distance]:preset==='side'?[distance,distance*.35,0]:[distance*.8,distance*.75,distance*.9];
  camera.position.set(target.x+offset[0],target.y+offset[1],target.z+offset[2]);if(orthographic&&'zoom'in camera){camera.zoom=Math.max(14,50/span);camera.updateProjectionMatrix()}camera.lookAt(target);controls.current?.target.copy(target);controls.current?.update();
 },[camera,project.rooms,roomId,focusId,preset,all,orthographic]);
 return null;
}
function RayBridge({project,projectPointer}:{project:Project;projectPointer:React.MutableRefObject<((x:number,y:number,ignoreId?:string)=>DropHit|undefined)|undefined>}){
 const {camera,gl,scene}=useThree();
 useEffect(()=>{
  const ray=new Raycaster(),mouse=new Vector2(),plane=new Plane(new ThreeVector3(0,1,0),0);
  projectPointer.current=(x,y,ignoreId)=>{
   const rect=gl.domElement.getBoundingClientRect();
   mouse.set((x-rect.left)/rect.width*2-1,-((y-rect.top)/rect.height*2-1));
   ray.setFromCamera(mouse,camera);
   const hits=ray.intersectObjects(scene.children,true);
   for(const hit of hits){
    let node:typeof hit.object|null=hit.object;
    let targetId:string|undefined,roomId:string|undefined,wallSide:string|undefined;
    while(node){targetId??=node.userData.instanceId;roomId??=node.userData.roomId;wallSide??=node.userData.wallSide;node=node.parent}
    if(targetId===ignoreId)continue;
    if(targetId||wallSide||hit.object.userData.kind==='floor')return{point:{x:hit.point.x,y:hit.point.y,z:hit.point.z},targetId,roomId,wallSide};
   }
   const point=new ThreeVector3();
   if(ray.ray.intersectPlane(plane,point)){
    const room=roomAtWorld(project,point.x,point.z);
    return{point:{x:point.x,y:0,z:point.z},roomId:room?.id};
   }
   return undefined;
  };
  return()=>{projectPointer.current=undefined};
 },[camera,gl,scene,project]);
 return null;
}

export default function Scene3D({project,roomId,selectedId,xray,dragAsset,onSelect,onAdd,onMoveExisting,onPreview,onCommit,focusId,poseDraft,referenceProject,previewing}:SceneProps){
 const {message}=App.useApp();const [mode,setMode]=useState<TransformMode>('direct'),[space,setSpace]=useState<'world'|'local'>('world'),[snapping,setSnapping]=useState(true),[all,setAll]=useState(false),[walls,setWalls]=useState(true),[cutaway,setCutaway]=useState(true),[shadows,setShadows]=useState(true),[orthographic,setOrthographic]=useState(false),[preset,setPreset]=useState('iso'),[quality,setQuality]=useState<'low'|'high'>('high'),[opened,setOpened]=useState<Set<string>>(new Set()),[ghost,setGhost]=useState<{assetId:string;hit:DropHit}>(),[error,setError]=useState(''),[dragging,setDragging]=useState(false),[dragFeedback,setDragFeedback]=useState(''),[containerView,setContainerView]=useState<{id:string;mode:'xray'|'open'|'section'}>(),[shellOpacity,setShellOpacity]=useState(.2);
 const controls=useRef<OrbitControlsImpl|null>(null),projectPointer=useRef<((x:number,y:number,ignoreId?:string)=>DropHit|undefined)>(undefined),viewport=useRef<HTMLDivElement>(null),dropHandled=useRef(false),dragPayload=useRef<{assetId?:string;instanceId?:string}>({});
 const visibleRooms=all?project.rooms:project.rooms.filter(r=>r.id===roomId);
 const currentRoom=project.rooms.find(r=>r.id===roomId);
 const selectedContainer=project.props.find(p=>p.id===selectedId&&(p.storageSlots?.length||project.assets.find(a=>a.id===p.assetId)?.canContain));
 const toggleOpen=(id:string)=>setOpened(previous=>{const next=new Set(previous);if(next.has(id))next.delete(id);else next.add(id);return next});
 const onModelError=(e:Error)=>{setError(`模型加载失败，已使用程序化模型：${e.message}`)};
 useEffect(()=>{
  const start=(e:DragEvent)=>{dragPayload.current={assetId:e.dataTransfer?.getData('assetId')||undefined,instanceId:e.dataTransfer?.getData('instanceId')||undefined};dropHandled.current=false};
  const end=(e:DragEvent)=>{
   if(dropHandled.current){dropHandled.current=false;dragPayload.current={};return}
   const rect=viewport.current?.getBoundingClientRect();
   if(!rect||e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom){dragPayload.current={};return}
   const hit=projectPointer.current?.(e.clientX,e.clientY),assetId=dragPayload.current.assetId||dragAsset,instanceId=dragPayload.current.instanceId;
   dragPayload.current={};setGhost(undefined);
   if(!hit){message.warning('无法确定放置位置，请将组件拖到房间地板');return}
   if(assetId)onAdd(assetId,hit);else if(instanceId)onMoveExisting(instanceId,hit);
  };
  document.addEventListener('dragstart',start);document.addEventListener('dragend',end);
  return()=>{document.removeEventListener('dragstart',start);document.removeEventListener('dragend',end)};
 },[dragAsset,onAdd,onMoveExisting,message]);
 useEffect(()=>{const key=(e:KeyboardEvent)=>{if((e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable="true"]'))return;const next={v:'select',g:'direct',w:'translate',e:'rotate',r:'scale'}[e.key.toLowerCase()] as TransformMode|undefined;if(next)setMode(next)};window.addEventListener('keydown',key);return()=>window.removeEventListener('keydown',key)},[]);
 const pointer=(e:React.DragEvent)=>projectPointer.current?.(e.clientX,e.clientY);
 return <div className="scene3d-editor" data-testid="scene3d-editor">

  <div className="scene3d-toolbar"><Segmented size="small" value={mode} onChange={v=>setMode(v as TransformMode)} options={[{label:'选择 V',value:'select'},{label:'直接拖动 G',value:'direct'},{label:'三轴移动 W',value:'translate'},{label:'旋转 E',value:'rotate'},{label:'缩放 R',value:'scale'}]}/><Tooltip title="世界坐标与对象局部坐标"><Button size="small" onClick={()=>setSpace(v=>v==='world'?'local':'world')}>{space==='world'?'世界':'局部'}</Button></Tooltip><Button size="small" onClick={()=>setSnapping(x=>!x)}>{snapping?'吸附开':'吸附关'}</Button><Button size="small" onClick={()=>setAll(x=>!x)}>{all?'当前房间':'全局观察'}</Button><Button size="small" onClick={()=>setOrthographic(x=>!x)}>{orthographic?'正交':'透视'}</Button><Button size="small" onClick={()=>setCutaway(x=>!x)}>{cutaway?'剖切墙':'完整墙'}</Button><Button size="small" onClick={()=>setWalls(x=>!x)}>{walls?'隐藏墙':'显示墙'}</Button><Button size="small" onClick={()=>setShadows(x=>!x)}>{shadows?'阴影开':'阴影关'}</Button><Button size="small" onClick={()=>setQuality(q=>q==='high'?'low':'high')}>{quality==='high'?'高画质':'省电'}</Button></div>
  <div className="scene3d-presets">{[['iso','等轴测'],['top','顶视'],['front','正视'],['side','侧视']].map(([value,label])=><Button key={value} size="small" type={preset===value?'primary':'default'} onClick={()=>setPreset(value)}>{label}</Button>)}<Button size="small" onClick={()=>{setPreset('iso');onSelect(undefined);}}>重置视角</Button><span>{currentRoom?.name??'无房间'} · {selectedId?project.props.find(p=>p.id===selectedId)?.name:'未选中'}</span></div>
  <div className="scene3d-container-tools"><Tooltip title={selectedContainer?'仅改变当前容器的编辑器观察状态':'先选择柜子、抽屉或保险箱'}><Segmented size="small" disabled={!selectedContainer} value={containerView?.id===selectedId?containerView?.mode:'normal'} onChange={value=>setContainerView(value==='normal'||!selectedId?undefined:{id:selectedId,mode:value as 'xray'|'open'|'section'})} options={[{label:'正常',value:'normal'},{label:'局部透视',value:'xray'},{label:'开合预览',value:'open'},{label:'剖面',value:'section'}]}/></Tooltip>{containerView?.id===selectedId&&containerView?.mode==='xray'&&<><span>外壳透明度</span><Slider min={0.05} max={0.8} step={0.05} value={shellOpacity} onChange={setShellOpacity} style={{width:100}}/><span>{Math.round(shellOpacity*100)}%</span></>}{selectedContainer&&<span>{childrenOf(project,selectedContainer.id).length} 件内部/表面物品 · {selectedContainer.storageSlots?.length??0} 个槽位</span>}</div>
  {error&&<div className="scene3d-error" role="alert">{error}<Button size="small" onClick={()=>setError('')}>关闭</Button></div>}
  <div ref={viewport} className="scene3d-viewport" onDragEnter={e=>e.preventDefault()} onDragOver={e=>{e.preventDefault();e.dataTransfer.dropEffect=e.dataTransfer.types.includes('instanceid')?'move':'copy';const assetId=e.dataTransfer.getData('assetId')||dragAsset;if(assetId){const hit=pointer(e);if(hit)setGhost({assetId,hit})}}} onDragLeave={()=>setGhost(undefined)} onDrop={e=>{e.preventDefault();dropHandled.current=true;const hit=pointer(e),assetId=e.dataTransfer.getData('assetId')||dragAsset,instanceId=e.dataTransfer.getData('instanceId');setGhost(undefined);if(!hit)return message.warning('无法确定放置位置，请将组件拖到房间地板');if(assetId)onAdd(assetId,hit);else if(instanceId)onMoveExisting(instanceId,hit)}}>
   <Canvas shadows={shadows&&quality==='high'} dpr={quality==='high'?[1,1.7]:1} onPointerMissed={()=>onSelect(undefined)} gl={{antialias:quality==='high',powerPreference:quality==='high'?'high-performance':'low-power'}}>
    {orthographic?<OrthographicCamera makeDefault position={[9,9,9]} zoom={35} near={.01} far={500}/>:<PerspectiveCamera makeDefault position={[9,9,9]} fov={50} near={.01} far={500}/>}
    <color attach="background" args={['#22202b']}/><ambientLight intensity={1.1}/><directionalLight position={[10,16,8]} intensity={2.1} castShadow={shadows&&quality==='high'} shadow-mapSize-width={quality==='high'?2048:512} shadow-mapSize-height={quality==='high'?2048:512}/><hemisphereLight args={['#b8c5dc','#322d35',1]}/>
    <OrbitControls makeDefault enabled={!dragging} ref={controls} enableDamping dampingFactor={.1} maxDistance={100} minDistance={1} enablePan mouseButtons={{LEFT:0,MIDDLE:1,RIGHT:2}}/>
    <CameraRig project={project} roomId={roomId} selectedId={selectedId} focusId={focusId} preset={preset} all={all} orthographic={orthographic} controls={controls}/><RayBridge project={project} projectPointer={projectPointer}/>
    <EditPose.Provider value={{draft:poseDraft,reference:referenceProject,previewing}}>{visibleRooms.map(room=>{const at=origin(room);return <group key={room.id} position={[at.x,0,at.z]}><RoomShell project={project} room={room} hideWalls={!walls} cutaway={cutaway} shadows={shadows}/>{project.props.filter(p=>p.roomId===room.id&&!p.parentId).map(prop=><ModelNode key={prop.id} project={project} prop={prop} selectedId={selectedId} xray={xray} openContainers={opened} setOpenContainers={toggleOpen} mode={mode} space={space} snapping={snapping} containerView={containerView} shellOpacity={shellOpacity} onSelect={onSelect} onPreview={onPreview} onCommit={onCommit} onMoveExisting={onMoveExisting} projectPointer={projectPointer} setDragging={setDragging} onFeedback={setDragFeedback} onModelError={onModelError}/>)}</group>})}
    {selectedId&&(()=>{const selected=project.props.find(prop=>prop.id===selectedId);if(!selected)return null;const at=worldPosition(project,selected);return <Html center position={[at.x,at.y+selected.bounds.height*.5,at.z]} className="scene3d-object-label" style={{pointerEvents:'none'}}><span data-instance-label={selected.id}>{selected.name}</span></Html>})()}
    {all&&<ConnectionBridges project={project}/>}
    {ghost&&(()=>{const asset=project.assets.find(a=>a.id===ghost.assetId),room=project.rooms.find(r=>r.id===ghost.hit.roomId)??currentRoom;if(!asset||!room)return null;const local=worldToRoom(room,ghost.hit.point),prop:Prop={id:'ghost',roomId:room.id,assetId:asset.id,type:asset.category,name:asset.name,bounds:asset.defaultBounds,transform:{position:{x:local.x,y:0,z:local.z},yaw:0,scale:{x:1,y:1,z:1}},placementType:'floor',description:'',visible:true,explorable:false,clueText:'',grantedItemIds:[]};return <group position={[ghost.hit.point.x,ghost.hit.point.y+.02,ghost.hit.point.z]}><group><AssetModel asset={asset} prop={prop} xray shellOpacity={.65}/></group></group>})()}
   </EditPose.Provider></Canvas>
  </div><div className="scene3d-status">{dragFeedback||'G 直接拖动对象 · V 选择 · W 三轴移动 / E 旋转 / R 缩放 · Esc 取消拖动。释放后保存一条历史记录。'}</div>
 </div>;
}





