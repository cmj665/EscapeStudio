import {resetEffectError} from './mechanismReset';
import {usesCover,panelHit,hiddenDoorIssues} from './hiddenDoor';
import {revealProgress} from './reveal';
import {doorFrameHit,doorLeafHit,hasDoorLeaf} from './doorPhysics';
import type {Project,Prop,Room,Vector3} from './types';
import type {RunState} from './puzzleEngine';
import {roomPose} from './hierarchy';
import {origin} from './map';
import {accessReason} from './interactionCapabilities';
import {doorMountedProp} from '../features/scene3d/sceneMath';
import {corridorDistance,corridors} from './corridors';

export const PLAYER_RADIUS=.24;
export const EYE_HEIGHT=1.65;
const isFiniteSpawn=(room:Room)=>[room.spawn.x,room.spawn.z,room.spawn.yaw].every(Number.isFinite)&&room.spawn.x>=PLAYER_RADIUS&&room.spawn.x<=room.width-PLAYER_RADIUS&&room.spawn.z>=PLAYER_RADIUS&&room.spawn.z<=room.depth-PLAYER_RADIUS;

export function playerPosition(room:Room):Vector3{const at=origin(room);return{x:at.x+room.spawn.x,y:EYE_HEIGHT,z:at.z+room.spawn.z}}
export function safePlayerSpawn(project:Project,state:RunState,room:Room):Vector3|undefined{
 const preferred=playerPosition(room);if(playerCanStand(project,state,room,preferred))return preferred;
 const at=origin(room);
 for(let radius=.35;radius<=3.2;radius+=.35)for(let angle=0;angle<Math.PI*2;angle+=Math.PI/8){const candidate={x:preferred.x+Math.cos(angle)*radius,y:EYE_HEIGHT,z:preferred.z+Math.sin(angle)*radius};if(candidate.x-at.x<PLAYER_RADIUS||candidate.z-at.z<PLAYER_RADIUS)continue;if(playerCanStand(project,state,room,candidate))return candidate}
 return undefined;
}

export function propPosition(project:Project,state:RunState,prop:Prop):Vector3{
 const spatial={...project,props:project.props.map(p=>state.positions[p.id]||state.rotations?.[p.id]!==undefined?{...p,transform:{...p.transform,position:state.positions[p.id]??p.transform.position,yaw:state.rotations?.[p.id]??p.transform.yaw}}:p)};
 const room=project.rooms.find(r=>r.id===prop.roomId),local=roomPose(spatial,room?doorMountedProp(room,spatial.props.find(p=>p.id===prop.id)??prop):prop).position;
 const at=room?origin(room):{x:0,z:0};return{x:at.x+local.x,y:local.y,z:at.z+local.z};
}

export function playerCanStand(project:Project,state:RunState,room:Room,world:Vector3,radius=PLAYER_RADIUS,animatedDoors=false):boolean{
 const at=origin(room),x=world.x-at.x,z=world.z-at.z;
 if(x<radius||z<radius||x>room.width-radius||z>room.depth-radius)return false;
 for(const prop of project.props){
  if(animatedDoors&&hasDoorLeaf(prop)||prop.roomId!==room.id||prop.parentId||prop.collision===false||prop.assetId==='pressurePlate'||(state.inventoryIds.includes(prop.id)||state.consumedIds?.includes(prop.id))||state.openedIds.includes(prop.id)&&['door','secretDoor','hiddenEntrance','passage','corridor'].includes(prop.assetId))continue;
  if((state.hiddenOverrides[prop.id]??prop.hidden)&&!state.discoveredIds.includes(prop.id))continue;
  const mounted=doorMountedProp(room,prop),pos=state.positions[prop.id]??roomPose(project,mounted).position,angle=(state.rotations?.[prop.id]??mounted.transform.yaw??0)*Math.PI/180,dx=x-pos.x,dz=z-pos.z;
  const lx=dx*Math.cos(angle)+dz*Math.sin(angle),lz=-dx*Math.sin(angle)+dz*Math.cos(angle);
  const halfW=prop.bounds.width*prop.transform.scale.x/2,halfD=prop.bounds.depth*prop.transform.scale.z/2;
  const nearestX=Math.max(-halfW,Math.min(halfW,lx)),nearestZ=Math.max(-halfD,Math.min(halfD,lz));
  if((lx-nearestX)**2+(lz-nearestZ)**2<radius**2)return false;
 }
 return true;
}
export function playerCanStandWorld(project:Project,state:RunState,world:Vector3,progress:Record<string,number>={}):boolean{
 if(project.props.some(p=>p.reveal&&!usesCover(p)&&panelHit(project,p,revealProgress(p,state),world)))return false;
 if(project.props.some(p=>hasDoorLeaf(p)&&(doorFrameHit(project,p,world)||doorLeafHit(project,p,progress[p.id]??(state.openedIds.includes(p.id)?1:0),world))))return false;
 if(project.rooms.some(room=>playerCanStand(project,state,room,world,PLAYER_RADIUS,true)))return true;
 return corridors(project).some(path=>{
  const link=project.props.find(p=>p.id===path.id)!;
  const hidden=(state.hiddenOverrides[link.id]??link.hidden)&&!state.discoveredIds.includes(link.id);
  const free=!project.puzzles.some(p=>p.propId===link.id)&&!['locked','锁定'].includes(link.initialState??'');
  return !hidden&&revealProgress(link,state)>=1&&(state.openedIds.includes(path.id)||(progress[path.id]??0)>.001)&&(free||state.unlockedIds.includes(link.id)||state.unlockedRoomIds.includes(path.targetId))&&corridorDistance(world,path).overhang<=PLAYER_RADIUS&&corridorDistance(world,path).distance<=path.width/2-PLAYER_RADIUS;
 });
}

export function playerVisible(project:Project,state:RunState,prop:Prop):boolean{
 if((state.inventoryIds.includes(prop.id)||state.consumedIds?.includes(prop.id))||prop.visible===false)return false;
 return !accessReason(project,state,prop);
}

export function testEntryIssues(project:Project,startRoomId?:string):{errors:string[];warnings:string[]}{
 const errors:string[]=[],warnings:string[]=[];
 const room=project.rooms.find(r=>r.id===(startRoomId??project.entryRoomId))??project.rooms[0];
 if(!room)errors.push('没有可测试的房间，请先创建房间');
 else if(!isFiniteSpawn(room))errors.push(`「${room.name}」的出生点无效，请在空间设计中调整`);
 if(project.props.some(p=>!project.rooms.some(r=>r.id===p.roomId)||p.parentId&&!project.props.some(parent=>parent.id===p.parentId)))errors.push('存在所属房间或父组件无效的对象引用');
 if(project.props.some(p=>p.targetRoomId&&!project.rooms.some(r=>r.id===p.targetRoomId)))errors.push('存在目标房间无效的门或通道');
 if(room&&isFiniteSpawn(room)){
  const initial={currentRoomId:room.id,inventoryIds:[],discoveredIds:[],readIds:[],solvedIds:[],completedNodeIds:[],activatedIds:[],unlockedIds:[],openedIds:[],unlockedRoomIds:[room.id],visitedRoomIds:[room.id],hiddenOverrides:{},positions:{},sequenceProgress:{},completed:false,log:[]} as RunState;
  if(!playerCanStand(project,initial,room,playerPosition(room)))errors.push(`「${room.name}」的出生点与家具重叠，请在空间设计中调整`);
 }
 for(const door of project.props.filter(p=>p.reveal&&(usesCover(p)||p.reveal.initial||p.reveal.target))){for(const issue of hiddenDoorIssues(project,door))errors.push(`「${door.name}」：${issue}`)}
 for(const source of project.props.filter(p=>p.reset&&p.reset.mode!=='once')){if(source.reset?.mode==='auto'&&source.reset.delayMs!==undefined&&(!Number.isFinite(source.reset.delayMs)||source.reset.delayMs<0))errors.push(`「${source.name}」自动复位等待时间无效`);for(const e of source.reset?.effects??[]){const issue=resetEffectError(project,e);if(issue)errors.push(`「${source.name}」${issue}`)}}
 if(![...project.puzzles,...project.nodes].some(p=>p.effects?.some(e=>e.type==='CompleteGame')))warnings.push('尚未配置通关效果；仍可进行局部探索测试');
 return{errors,warnings};
}
