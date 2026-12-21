import type {Effect,Project,Puzzle,Vector3} from './types';
import type {RunState} from './puzzleEngine';
import {activePose,motionPathError,type MotionPose} from './motion';
import {usesCover,coverClearsEntrance,panelHit,panelObstacle} from './hiddenDoor';
import {revealProgress} from './reveal';
import {corridors,corridorDistance} from './corridors';
import {origin} from './map';
import {doorLeafHit,hasDoorLeaf} from './doorPhysics';

export type MechanismStatus='INITIAL'|'FORWARD'|'READY'|'WAITING'|'RESETTING'|'BLOCKED'|'RESET'|'FAILED';
export interface ObjectSnapshot extends MotionPose {opened:boolean;hidden:boolean;activated:boolean}
export interface MechanismRuntime {sessionId?:string;propId:string;puzzleId:string;runId:string;status:MechanismStatus;direction:'forward'|'reset';snapshot:Record<string,ObjectSnapshot>;resetPlan:Effect[];rewardKeys:string[];resetAt?:number;reason?:string}
export const rewardKey=(effect:Effect)=>['GrantItem','ConsumeItem','CompleteGame','AdvanceStory'].includes(effect.type)?`${effect.type}:${'targetId'in effect?effect.targetId:''}`:undefined;
export function resetConfig(project:Project,puzzle:Puzzle){return project.props.find(p=>p.id===puzzle.propId)?.reset}
export function captureMechanism(project:Project,state:RunState,puzzle:Puzzle,effects:Effect[],beforeEvent?:RunState):Record<string,ObjectSnapshot>{
 const ids=new Set(effects.flatMap(e=>'targetId'in e?[e.targetId]:[]));if(puzzle.propId)ids.add(puzzle.propId);
 for(const id of [...ids]){const prop=project.props.find(p=>p.id===id);if(prop?.reveal?.coverId)ids.add(prop.reveal.coverId)}
 return Object.fromEntries([...ids].flatMap(id=>{const prop=project.props.find(p=>p.id===id);if(!prop)return [];return [[id,{...activePose(prop,state),opened:state.openedIds.includes(id),hidden:revealProgress(prop,state)<1,activated:id===puzzle.propId?(beforeEvent?.activatedIds.includes(id)??false):state.activatedIds.includes(id)}]]}));
}
/** Defaults invert scene state only. Progress, inventory and rewards are never reversed. */
export function defaultResetEffects(project:Project,puzzle:Puzzle,snapshot?:Record<string,ObjectSnapshot>):Effect[]{
 const effects=puzzle.effects??[],before=(id:string)=>snapshot?.[id],result:Effect[]=[],hiddenIds=new Set(effects.flatMap(e=>e.type==='RevealObject'?[e.targetId]:[]));
 const closed=new Set<string>();
 for(const effect of effects){if(!('targetId'in effect))continue;const prop=project.props.find(p=>p.id===effect.targetId);if(!prop)continue;
  if((effect.type==='OpenObject'||effect.type==='RevealObject'&&(['door','secretDoor','hiddenEntrance','passage','corridor'].includes(prop.assetId)||!!prop.storageSlots?.length))&&!(before(prop.id)?.opened??['open','开启'].includes(prop.initialState??''))&&!closed.has(prop.id)){result.push({type:'CloseObject',targetId:prop.id});closed.add(prop.id)}
 }
 for(const effect of [...effects].reverse()){
  if(!('targetId'in effect))continue;const prop=project.props.find(p=>p.id===effect.targetId);if(!prop)continue;
  if(effect.type==='RevealObject'&&(before(prop.id)?.hidden??prop.hidden??false))result.push({type:'HideObject',targetId:prop.id});
  if(effect.type==='HideObject'&&!(before(prop.id)?.hidden??prop.hidden??false))result.push({type:'RevealObject',targetId:prop.id});
  if(effect.type==='MoveObject'&&!project.props.some(door=>hiddenIds.has(door.id)&&door.reveal?.coverId===prop.id))result.push({type:'MoveObject',targetId:prop.id,position:before(prop.id)?.position??prop.transform.position,yaw:before(prop.id)?.yaw??prop.transform.yaw});
  if(effect.type==='CloseObject'&&(before(prop.id)?.opened??['open','开启'].includes(prop.initialState??'')))result.push({type:'OpenObject',targetId:prop.id});
  if(effect.type==='ActivateMechanism'&&!(before(prop.id)?.activated??false))result.push({type:'DeactivateMechanism',targetId:prop.id});
  if(effect.type==='DeactivateMechanism'&&(before(prop.id)?.activated??false))result.push({type:'ActivateMechanism',targetId:prop.id});
 }
 if(puzzle.propId&&!snapshot?.[puzzle.propId]?.activated&&!result.some(e=>e.type==='DeactivateMechanism'&&e.targetId===puzzle.propId))result.push({type:'DeactivateMechanism',targetId:puzzle.propId});
 return result;
}
export const resetActionTypes=['MoveObject','OpenObject','CloseObject','RevealObject','HideObject','ActivateMechanism','DeactivateMechanism','LockObject','UnlockObject','UnlockPassage'] as const;
export function resetEffectError(project:Project,e:Effect):string|undefined{
 if(!resetActionTypes.some(type=>type===e.type)||!('targetId'in e))return '复位只允许场景动作，不能发放、消耗物品或撤销永久解谜进度';
 const prop=project.props.find(p=>p.id===e.targetId);if(!prop)return '复位动作目标引用失效';
 if(['OpenObject','CloseObject'].includes(e.type)&&!['door','secretDoor','hiddenEntrance','passage','corridor','cabinet','storageCabinet','wardrobe','safe','chest','box','fileBox','drawer','nightstand'].includes(prop.assetId)&&!prop.storageSlots?.length)return '目标不支持开关动作';
 if(['RevealObject','HideObject'].includes(e.type)&&!prop.reveal&&!prop.hidden&&!project.puzzles.some(q=>q.effects?.some(effect=>'targetId'in effect&&effect.targetId===prop.id&&['RevealObject','HideObject'].includes(effect.type))))return '目标没有可复位的隐藏配置';
 if(e.type==='MoveObject'&&![e.position.x,e.position.y,e.position.z,e.yaw??prop.transform.yaw].every(Number.isFinite))return '复位目标姿态包含无效数值';
 if(e.type==='MoveObject'&&(prop.parentId||prop.targetRoomId))return '复位运动目标必须是根家具，入口应通过隐藏动作复位';
 if(e.timing&&(!Number.isFinite(e.timing.durationMs)||!Number.isFinite(e.timing.delayMs)||e.timing.durationMs<0||e.timing.delayMs<0))return '复位时长和延迟必须是非负有限数值';
}
function closingConnections(project:Project,m:MechanismRuntime){
 const ids=new Set(m.resetPlan.flatMap(e=>'targetId'in e&&['CloseObject','HideObject','LockObject'].includes(e.type)?[e.targetId]:[]));
 for(const e of m.resetPlan)if(e.type==='MoveObject')for(const door of project.props.filter(p=>p.reveal?.coverId===e.targetId)){const cover=project.props.find(p=>p.id===e.targetId)!;if(!coverClearsEntrance(project,door,cover,{position:e.position,yaw:e.yaw??cover.transform.yaw}))ids.add(door.id)}
 return ids;
}
/** Directed connection reachability is intentionally conservative and never teleports the player. */
export function resetSafetyReason(project:Project,state:RunState,m:MechanismRuntime,player?:Vector3):{reason:string;invalid?:boolean}|undefined{
 for(const [index,effect] of m.resetPlan.entries()){if(effect.type==='HideObject'&&state.openedIds.includes(effect.targetId)&&!m.resetPlan.slice(0,index).some(e=>e.type==='CloseObject'&&e.targetId===effect.targetId))return {reason:'隐藏已打开的入口前，请先配置安全关闭动作',invalid:true};const error=resetEffectError(project,effect);if(error)return {reason:error,invalid:true}}
 const closing=closingConnections(project,m),paths=corridors(project);
 if(player&&paths.some(path=>closing.has(path.id)&&corridorDistance(player,path).overhang<=.25&&corridorDistance(player,path).distance<=path.width/2+.24))return {reason:'玩家位于即将封闭的通道或入口，请先返回安全房间'};
 const physicalRoom=player?project.rooms.find(room=>{const at=origin(room);return player.x>at.x&&player.x<at.x+room.width&&player.z>at.z&&player.z<at.z+room.depth}):undefined;
 const start=physicalRoom?.id??state.currentRoomId,entry=project.entryRoomId??project.rooms[0]?.id;
 if(closing.size&&entry&&start!==entry){
  const reached=new Set([start]),queue=[start];
  while(queue.length){const roomId=queue.shift()!;for(const link of project.props.filter(p=>p.targetRoomId&&!closing.has(p.id))){
   if(link.visible===false||revealProgress(link,state)<1)continue;
   const free=!project.puzzles.some(q=>q.propId===link.id)&&!['locked','锁定'].includes(link.initialState??''),unlocked=free||state.unlockedIds.includes(link.id)||state.unlockedRoomIds.includes(link.targetRoomId!);
   if(!unlocked)continue;
   const open=state.openedIds.includes(link.id),forward=roomId===link.roomId&&(open||link.interactive!==false&&(free||state.unlockedIds.includes(link.id))),backward=roomId===link.targetRoomId&&link.bidirectional!==false&&open;
   const next=forward?link.targetRoomId:backward?link.roomId:undefined;if(next&&!reached.has(next)){reached.add(next);queue.push(next)}
  }}
  if(!reached.has(entry))return {reason:'复位会切断玩家返回入口房间的全部合法路径，请先返回或打开其他出口'};
 }
 for(const effect of m.resetPlan){if(!('targetId'in effect))continue;const prop=project.props.find(p=>p.id===effect.targetId)!;
  let motion:MotionPose|undefined;
  if(effect.type==='MoveObject')motion={position:effect.position,yaw:effect.yaw??prop.transform.yaw};
  if(effect.type==='HideObject'&&usesCover(prop)){const cover=project.props.find(p=>p.id===prop.reveal?.coverId);if(!cover)return {reason:'暗门遮挡物引用失效',invalid:true};const pose=m.snapshot[cover.id]??{position:cover.transform.position,yaw:cover.transform.yaw};const error=motionPathError(project,state,cover,pose,player);if(error)return {reason:error,invalid:!error.includes('玩家')}}
  if(motion){const error=motionPathError(project,state,prop,motion,player);if(error)return {reason:error,invalid:!error.includes('玩家')}}
  if(effect.type==='CloseObject'&&hasDoorLeaf(prop)&&player){const amount=state.doorProgress?.[prop.id]??(state.openedIds.includes(prop.id)?1:0);for(let i=0;i<=90;i++)if(doorLeafHit(project,prop,amount*(1-i/90),player))return {reason:'玩家位于门扇关闭的扫掠区域，请先远离门扇'}}
  if(effect.type==='HideObject'&&prop.reveal&&!usesCover(prop)){const from=revealProgress(prop,state);for(let i=0;i<=90;i++){const amount=from*(1-i/90),obstacle=panelObstacle(project,state,prop,amount);if(obstacle)return {reason:obstacle,invalid:true};if(player&&panelHit(project,prop,amount,player))return {reason:'玩家位于隐藏面板返回区域，请先远离面板'}}}
 }
}
