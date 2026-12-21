import type {Project,Prop,Vector3} from './types';
import type {RunState} from './puzzleEngine';
import {placementError} from './geometry';
import {origin} from './map';

export type MotionPose={position:Vector3;yaw:number};
export function initialPose(prop:Prop):MotionPose{return{position:{...prop.transform.position},yaw:prop.transform.yaw}}
export function targetPose(prop:Prop):MotionPose|undefined{return prop.motion?.target??(prop.runtimeMoveTarget?{position:prop.runtimeMoveTarget,yaw:prop.transform.yaw}:undefined)}
export function activePose(prop:Prop,state:RunState):MotionPose{return{position:state.positions[prop.id]??prop.transform.position,yaw:state.rotations?.[prop.id]??prop.transform.yaw}}
export function eased(t:number,kind:'linear'|'easeInOut'='easeInOut'){const x=Math.max(0,Math.min(1,t));return kind==='linear'?x:x*x*(3-2*x)}
export function interpolatePose(a:MotionPose,b:MotionPose,t:number):MotionPose{const d=((b.yaw-a.yaw+540)%360)-180;return{position:{x:a.position.x+(b.position.x-a.position.x)*t,y:a.position.y+(b.position.y-a.position.y)*t,z:a.position.z+(b.position.z-a.position.z)*t},yaw:a.yaw+d*t}}
export function motionPathError(project:Project,state:RunState,prop:Prop,destination:MotionPose,playerWorld?:Vector3):string|undefined{
 if(state.inventoryIds.includes(prop.id)||state.consumedIds?.includes(prop.id))return '运动对象已经离开场景';
 if(prop.parentId)return '当前仅支持根家具或机关运动';
 const room=project.rooms.find(r=>r.id===prop.roomId);if(!room)return '所属房间不存在';
 if(![destination.position.x,destination.position.y,destination.position.z,destination.yaw].every(Number.isFinite))return '目标姿态包含无效数值';
 const others=project.props.filter(x=>x.roomId===room.id&&!x.parentId&&x.id!==prop.id&&x.reveal?.coverId!==prop.id&&!state.inventoryIds.includes(x.id)&&x.collision!==false).map(x=>({...x,transform:{...x.transform,position:state.positions[x.id]??x.transform.position,yaw:state.rotations?.[x.id]??x.transform.yaw}}));
 const start=activePose(prop,state);
 const distance=Math.hypot(destination.position.x-start.position.x,destination.position.y-start.position.y,destination.position.z-start.position.z),samples=Math.max(4,Math.ceil(distance/.08),Math.ceil(Math.abs(destination.yaw-start.yaw)/5));
 for(let index=1;index<=samples;index++){const fraction=index/samples;
  const pose=interpolatePose(start,destination,fraction),candidate={...prop,transform:{...prop.transform,position:pose.position,yaw:pose.yaw}};
  const error=placementError(room,candidate,others,prop.placementType==='wall'&&project.props.some(p=>p.reveal?.coverId===prop.id)?(room.wallThickness??.2):0);if(error)return `运动路径 ${Math.round(fraction*100)}% 处：${error}`;
  if(playerWorld){const at=origin(room),dx=playerWorld.x-at.x-pose.position.x,dz=playerWorld.z-at.z-pose.position.z,angle=pose.yaw*Math.PI/180,lx=dx*Math.cos(angle)+dz*Math.sin(angle),lz=-dx*Math.sin(angle)+dz*Math.cos(angle),halfW=prop.bounds.width*prop.transform.scale.x/2,halfD=prop.bounds.depth*prop.transform.scale.z/2,nearestX=Math.max(-halfW,Math.min(halfW,lx)),nearestZ=Math.max(-halfD,Math.min(halfD,lz));if((lx-nearestX)**2+(lz-nearestZ)**2<.24**2)return `运动路径 ${Math.round(fraction*100)}% 处会碰到玩家，请先远离家具`}
 }
 return undefined;
}
