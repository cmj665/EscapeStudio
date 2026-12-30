import {usesCover,panelPose} from '../../domain/hiddenDoor';
import {revealProgress} from '../../domain/reveal';
import {createContext,useContext,useEffect,useLayoutEffect,useRef} from 'react';
import {Canvas,useFrame,useThree} from '@react-three/fiber';
import {Group,Raycaster,Vector2,Vector3 as ThreeVector3} from 'three';
import type {Project,Prop,Room} from '../../domain/types';
import type {RunState} from '../../domain/puzzleEngine';
import {origin} from '../../domain/map';
import {corridors} from '../../domain/corridors';
import {playerCanStand,playerCanStandWorld,playerPosition,playerVisible,propPosition,safePlayerSpawn} from '../../domain/playerRuntime';
import {AssetModel} from '../scene3d/Models';
import {wallCuts,wallThickness,doorMountedProp,isOpening} from '../scene3d/sceneMath';
import {corridorLight,roomAmbience} from '../../domain/playFeedback';

const DoorProgress=createContext<Record<string,number>>({});
const RAD=Math.PI/180;
function RoomGeometry({project,room,state}:{project:Project;room:Room;state:RunState}){
 const architecture={...project,props:project.props.filter(p=>p.reveal||!((state.hiddenOverrides[p.id]??p.hidden)&&!state.discoveredIds.includes(p.id)))};
 const floor={wood:'#514439',stone:'#45414a',concrete:'#464b50'}[room.floorMaterialId??'stone']??'#45414a';
 const wall={plaster:'#82778a',brick:'#66545c',metal:'#5f6973'}[room.wallMaterialId??'plaster']??'#82778a';
 return <group>
  <mesh rotation={[-Math.PI/2,0,0]} position={[room.width/2,-.03,room.depth/2]} receiveShadow userData={{blocker:true}}><planeGeometry args={[room.width,room.depth]}/><meshStandardMaterial color={floor}/></mesh>
  {(['left','right','back','front'] as const).flatMap(side=>wallCuts(architecture,room,side).map((part,i)=>{const span=part.end-part.start,height=part.top-part.bottom,along=(part.start+part.end)/2;if(span<=0||height<=0)return null;return <mesh key={`${side}-${i}`} position={[side==='left'?0:side==='right'?room.width:along,(part.top+part.bottom)/2,side==='back'?0:side==='front'?room.depth:along]} userData={{blocker:true}}><boxGeometry args={side==='left'||side==='right'?[wallThickness(room),height,span]:[span,height,wallThickness(room)]}/><meshStandardMaterial color={wall}/></mesh>}))}
 </group>;
}
function RuntimeProp({project,state,prop,focusId,paused}:{project:Project;state:RunState;prop:Prop;focusId?:string;paused:boolean}){
 const reveal=revealProgress(prop,state);
 const progress=useContext(DoorProgress);
 const controlledDoor=state.doorProgress?.[prop.id];
 const t=doorMountedProp(project.rooms.find(r=>r.id===prop.roomId)!,prop).transform,opened=state.openedIds.includes(prop.id),asset=project.assets.find(a=>a.id===prop.assetId),visible=playerVisible(project,{...state,currentRoomId:prop.roomId},prop);
 const group=useRef<Group>(null),runtime=state.positions[prop.id]??t.position,runtimeYaw=state.rotations?.[prop.id]??t.yaw;
 const openAmount=controlledDoor??(opened?1:0);
 useLayoutEffect(()=>{group.current?.position.set(runtime.x,runtime.y,runtime.z);if(group.current)group.current.rotation.y=-runtimeYaw*RAD;progress[prop.id]=openAmount},[runtime.x,runtime.y,runtime.z,runtimeYaw,openAmount,visible,prop.id,progress]);
 const hiddenPanel=prop.reveal&&isOpening(prop)&&!usesCover(prop);
 const panel=hiddenPanel?(()=>{const room=project.rooms.find(r=>r.id===prop.roomId)!,pose=panelPose(prop,reveal),wall={plaster:'#82778a',brick:'#66545c',metal:'#5f6973'}[room.wallMaterialId??'plaster']??'#82778a';return <group position={[t.position.x,t.position.y,t.position.z]} rotation={[0,-t.yaw*RAD,0]}><group position={[pose.position.x,pose.position.y,pose.position.z]} rotation={[0,-pose.yaw*RAD,0]}><mesh position={[0,prop.bounds.height*prop.transform.scale.y/2,0]} userData={{blocker:true}}><boxGeometry args={[prop.bounds.width*prop.transform.scale.x,prop.bounds.height*prop.transform.scale.y,wallThickness(room)]}/><meshStandardMaterial color={wall}/></mesh></group>{reveal>=1&&prop.reveal?.mode==='leaf'&&<mesh userData={{instanceId:prop.id}} position={[0,prop.bounds.height/2,0]}><boxGeometry args={[prop.bounds.width,prop.bounds.height,.02]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>}</group>})():null;
 if(prop.reveal&&isOpening(prop)&&(reveal<1||prop.reveal.mode==='leaf'))return panel;
 if(!visible)return null;
 const children=project.props.filter(p=>p.parentId===prop.id);
 return <>{panel}<group ref={group} userData={{instanceId:prop.id}} rotation={[(t.pitch??0)*RAD,-t.yaw*RAD,(t.roll??0)*RAD]} rotation-order="YXZ" scale={[t.scale.x,t.scale.y,t.scale.z]}>
  <AssetModel asset={asset} prop={prop} opened={opened} openAmount={openAmount} wallDepth={project.rooms.find(r=>r.id===prop.roomId)?.wallThickness??.2} selected={focusId===prop.id&&!isOpening(prop)}/>
  {isOpening(prop)&&<mesh position={[0,prop.bounds.height*.5,0]}><boxGeometry args={[prop.bounds.width*.78,prop.bounds.height*.85,.025]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>}
  {['button','lever','rotary','pressurePlate','key','fragment','note','letter','photo','map','waterRecord','infoBoard','ticket','codeCard'].includes(prop.assetId)&&<mesh position={[0,Math.max(.18,prop.bounds.height*.5),0]}><sphereGeometry args={[Math.max(.25,Math.min(.4,Math.max(prop.bounds.width,prop.bounds.depth)*.65)),8,6]}/><meshBasicMaterial transparent opacity={0} depthWrite={false}/></mesh>}
  {children.filter(child=>child.placementType!=='inside'||openAmount>.65).map(child=><group key={child.id} position={[0,0,child.placementType==='inside'&&['drawer','nightstand'].includes(prop.assetId)?prop.bounds.depth*.55*openAmount:0]}><RuntimeProp project={project} state={state} prop={child} focusId={focusId} paused={paused}/></group>)}
 </group></>;
}
function FirstPerson({project,state,room,paused,modalOpen,focusTargetId,moveSpeed,mouseSensitivity,shake,onFocus,onInteract,onPause,onPosition,onLook,onEnterRoom}:{project:Project;state:RunState;room:Room;paused:boolean;modalOpen:boolean;focusTargetId?:string;moveSpeed:number;mouseSensitivity:number;shake?:{until:number;strength:number};onFocus:(id?:string)=>void;onInteract:()=>void;onPause:()=>void;onPosition:(position:{x:number;y:number;z:number})=>void;onLook:(angles:{yaw:number;pitch:number})=>void;onEnterRoom:(id:string)=>void}){
 const progress=useContext(DoorProgress);
 const {camera,gl,scene}=useThree(),keys=useRef(new Set<string>()),ray=useRef(new Raycaster()),lastFocus=useRef<string|undefined>(undefined),lastPos=useRef('');
 const callbacks=useRef({onFocus,onInteract,onPause,onPosition,onLook});callbacks.current={onFocus,onInteract,onPause,onPosition,onLook};
 useEffect(()=>{if(paused||modalOpen)keys.current.clear()},[paused,modalOpen]);
 useEffect(()=>{const at=safePlayerSpawn(project,state,room)??playerPosition(room);camera.position.set(at.x,at.y,at.z);camera.rotation.order='YXZ';camera.rotation.set(0,Math.PI-room.spawn.yaw*RAD,0);callbacks.current.onPosition(at);lastFocus.current=undefined;callbacks.current.onFocus(undefined);callbacks.current.onLook({yaw:camera.rotation.y/RAD,pitch:0})},[camera]);
 useEffect(()=>{if(!focusTargetId)return;const prop=project.props.find(p=>p.id===focusTargetId&&p.roomId===room.id);if(!prop)return;const at=propPosition(project,state,prop);for(const [dx,dz] of [[0,1.5],[-1.5,0],[1.5,0],[0,-1.5]] as const){const candidate={x:at.x+dx,y:1.65,z:at.z+dz};if(playerCanStand(project,state,room,candidate)){camera.position.set(candidate.x,candidate.y,candidate.z);camera.lookAt(at.x,at.y+Math.min(prop.bounds.height*.5,1.4),at.z);break}}},[focusTargetId,room.id,camera]);
 useEffect(()=>{
  const down=(e:KeyboardEvent)=>{if(modalOpen)return;if((e.target as HTMLElement)?.closest('input,textarea,select,[contenteditable="true"]'))return;if(e.code==='Escape'){callbacks.current.onPause();return}if(e.code==='KeyE'&&!e.repeat&&!paused){e.preventDefault();callbacks.current.onInteract()}keys.current.add(e.code)};
  const up=(e:KeyboardEvent)=>keys.current.delete(e.code);
  const blur=()=>{keys.current.clear();callbacks.current.onPause()};
  const mouse=(e:MouseEvent)=>{if(document.pointerLockElement!==gl.domElement||paused||modalOpen)return;camera.rotation.y-=e.movementX*mouseSensitivity;camera.rotation.x=Math.max(-Math.PI*.47,Math.min(Math.PI*.47,camera.rotation.x-e.movementY*mouseSensitivity));callbacks.current.onLook({yaw:camera.rotation.y/RAD,pitch:camera.rotation.x/RAD})};
  const lock=()=>{if(document.pointerLockElement!==gl.domElement&&!modalOpen)callbacks.current.onPause()};
  window.addEventListener('keydown',down);window.addEventListener('keyup',up);window.addEventListener('blur',blur);document.addEventListener('mousemove',mouse);document.addEventListener('pointerlockchange',lock);
  return()=>{window.removeEventListener('keydown',down);window.removeEventListener('keyup',up);window.removeEventListener('blur',blur);document.removeEventListener('mousemove',mouse);document.removeEventListener('pointerlockchange',lock)};
 },[camera,gl,paused,modalOpen,mouseSensitivity]);
 useFrame((_,delta)=>{
  if(paused||modalOpen)return;
  const lookYaw=Number(keys.current.has('KeyJ'))-Number(keys.current.has('KeyL')),lookPitch=Number(keys.current.has('KeyI'))-Number(keys.current.has('KeyK'));
  if(lookYaw||lookPitch){camera.rotation.y+=lookYaw*Math.min(delta,.05)*1.5;camera.rotation.x=Math.max(-Math.PI*.47,Math.min(Math.PI*.47,camera.rotation.x+lookPitch*Math.min(delta,.05)*1.5));callbacks.current.onLook({yaw:camera.rotation.y/RAD,pitch:camera.rotation.x/RAD})}
  const direction=new ThreeVector3(),forward=Number(keys.current.has('KeyW')||keys.current.has('ArrowUp'))-Number(keys.current.has('KeyS')||keys.current.has('ArrowDown')),side=Number(keys.current.has('KeyD')||keys.current.has('ArrowRight'))-Number(keys.current.has('KeyA')||keys.current.has('ArrowLeft'));
  if(forward||side){direction.set(side,0,-forward).normalize().applyAxisAngle(new ThreeVector3(0,1,0),camera.rotation.y).multiplyScalar(Math.min(delta,.05)*moveSpeed*(keys.current.has('ShiftLeft')?1.65:1));const next=camera.position.clone().add(direction);if(playerCanStandWorld(project,state,{x:next.x,y:next.y,z:camera.position.z},progress))camera.position.x=next.x;if(playerCanStandWorld(project,state,{x:camera.position.x,y:next.y,z:next.z},progress))camera.position.z=next.z}
  const entered=project.rooms.find(other=>other.id!==state.currentRoomId&&playerCanStand(project,state,other,{x:camera.position.x,y:camera.position.y,z:camera.position.z}));if(entered)onEnterRoom(entered.id);
  const pos=`${camera.position.x.toFixed(2)},${camera.position.z.toFixed(2)}`;if(pos!==lastPos.current){lastPos.current=pos;callbacks.current.onPosition({x:camera.position.x,y:camera.position.y,z:camera.position.z})}
  ray.current.setFromCamera(new Vector2(0,0),camera);ray.current.far=2.7;
  let id:string|undefined;for(const hit of ray.current.intersectObjects(scene.children,true)){let node:typeof hit.object|null=hit.object;while(node&&!node.userData.instanceId&&!node.userData.blocker)node=node.parent;if(node?.userData.blocker)break;if(node?.userData.instanceId){const hitId=node.userData.instanceId as string,prop=project.props.find(p=>p.id===hitId);if(prop?.parentId&&project.puzzles.some(q=>q.propId===prop.parentId&&q.answerConfig.type==='sequence'&&q.answerConfig.presentation==='cards'&&q.answerConfig.sequence.includes(hitId))){id=prop.parentId;break}if(!id)id=hitId;if(prop?.parentId===id&&state.openedIds.includes(id)&&playerVisible(project,state,prop)){const parent=project.props.find(p=>p.id===id)!;const at=propPosition(project,state,parent),yaw=parent.transform.yaw*RAD,front=(-Math.sin(yaw))*(camera.position.x-at.x)+Math.cos(yaw)*(camera.position.z-at.z);if(front>0){id=hitId;break}}}}
  if(id&&state.openedIds.includes(id)){const parent=project.props.find(p=>p.id===id);if(parent){const at=propPosition(project,state,parent),yaw=parent.transform.yaw*RAD,front=(-Math.sin(yaw))*(camera.position.x-at.x)+Math.cos(yaw)*(camera.position.z-at.z);if(front>0){let best=.025;for(const child of project.props.filter(p=>p.parentId===id&&playerVisible(project,state,p))){const pos=propPosition(project,state,child),point=new ThreeVector3(pos.x,pos.y+child.bounds.height*.5,pos.z);if(point.distanceTo(camera.position)>2.7)continue;point.project(camera);const score=point.x*point.x+point.y*point.y;if(score<best){best=score;id=child.id}}}}}
  if(lastFocus.current!==id){lastFocus.current=id;callbacks.current.onFocus(id)}
  if(shake&&performance.now()<shake.until){const remain=(shake.until-performance.now())/280;camera.rotation.z=Math.sin(performance.now()/28)*0.035*remain*shake.strength}else camera.rotation.z=0;
 });
 return null;
}
export function PlayerScene({project,state,room,paused,modalOpen,focusTargetId,highlightId,moveSpeed,mouseSensitivity,shake,lightPulse,onFocus,onInteract,onPause,onPosition,onLook,onEnterRoom}:{project:Project;state:RunState;room:Room;paused:boolean;modalOpen:boolean;focusTargetId?:string;highlightId?:string;moveSpeed:number;mouseSensitivity:number;shake?:{until:number;strength:number};lightPulse?:number;onFocus:(id?:string)=>void;onInteract:()=>void;onPause:()=>void;onPosition:(position:{x:number;y:number;z:number})=>void;onLook:(angles:{yaw:number;pitch:number})=>void;onEnterRoom:(id:string)=>void}){
 const paths=corridors(project),progress=useRef<Record<string,number>>({}),ambience=roomAmbience(project,state,room)+(lightPulse??0);
 return <Canvas className="player-canvas" camera={{fov:70,near:.03,far:100}} shadows dpr={[1,1.5]} onPointerMissed={()=>{}}>
  <DoorProgress.Provider value={progress.current}><color attach="background" args={['#201d29']}/><ambientLight intensity={1.1*ambience}/><hemisphereLight args={['#b8c5dc','#322d35',.8*ambience]}/><directionalLight position={[8,10,5]} intensity={1.7*ambience} castShadow/>
  {project.rooms.map(other=>{const at=origin(other);return <group key={other.id} position={[at.x,0,at.z]}><RoomGeometry project={project} room={other} state={state}/>{project.props.filter(p=>p.roomId===other.id&&!p.parentId).map(prop=><RuntimeProp key={prop.id} project={project} state={state} prop={prop} focusId={highlightId} paused={paused||modalOpen}/>)}</group>})}
  {paths.map(path=>{const dx=path.to.x-path.from.x,dz=path.to.z-path.from.z,length=Math.hypot(dx,dz),angle=Math.atan2(dx,dz),x=(path.from.x+path.to.x)/2,z=(path.from.z+path.to.z)/2,opened=!path.hidden||state.openedIds.includes(path.id);return <group key={path.id} position={[x,0,z]} rotation={[0,angle,0]} visible={opened}><mesh position={[0,-.025,0]}><boxGeometry args={[path.width,.05,length]}/><meshStandardMaterial color="#615967"/></mesh>{[-1,1].map(side=><mesh key={side} position={[side*path.width/2,path.height/2,0]}><boxGeometry args={[.14,path.height,length]}/><meshStandardMaterial color="#706879"/></mesh>)}<mesh position={[0,path.height,0]}><boxGeometry args={[path.width,.12,length]}/><meshStandardMaterial color="#595160"/></mesh><pointLight position={[0,path.height-.35,0]} intensity={corridorLight(opened)} distance={Math.max(3,length)}/></group>})}
  <FirstPerson project={project} state={state} room={room} paused={paused} modalOpen={modalOpen} focusTargetId={focusTargetId} moveSpeed={moveSpeed} mouseSensitivity={mouseSensitivity} shake={shake} onFocus={onFocus} onInteract={onInteract} onPause={onPause} onPosition={onPosition} onLook={onLook} onEnterRoom={onEnterRoom}/>
 </DoorProgress.Provider></Canvas>;
}


