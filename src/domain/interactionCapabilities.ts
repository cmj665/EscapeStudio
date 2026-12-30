import {revealProgress} from './reveal';
import {mechanismActionLabel} from './spatialMechanism';
import type {Project,Prop} from './types';
import type {RunState} from './puzzleEngine';

export type ObjectAction='Interact'|'OpenContainer'|'CloseContainer'|'ReadClue'|'PickUpItem'|'ActivateMechanism'|'UseItem'|'SubmitAnswer'|'EnterRoom'|'MoveObject';
export interface ObjectCapability {action:ObjectAction;label:string;enabled:boolean;reason?:string}
const readable=new Set(['diary','letter','book','photo','map','note','codeCard','ticket','waterRecord','infoBoard']);
const mechanism=new Set(['button','lever','pressurePlate','rotary']);
const openings=new Set(['safe','chest','box','fileBox','drawer','nightstand','cabinet','storageCabinet','wardrobe','door','secretDoor','hiddenEntrance','passage','corridor']);
const doors=new Set(['door','secretDoor','hiddenEntrance','passage','corridor','stairs']);

export function accessReason(project:Project,state:RunState,prop:Prop):string|undefined{
 if(state.consumedIds?.includes(prop.id))return '物品已经消耗';
 if(prop.reveal&&revealProgress(prop,state)<1)return '入口尚未显现完成';
 if(prop.roomId!==state.currentRoomId)return '对象不在当前房间';
 if((state.hiddenOverrides[prop.id]??prop.hidden)&&!state.discoveredIds.includes(prop.id))return '对象尚未发现';
 let child:Prop=prop;
 while(child.parentId){const parent=project.props.find(x=>x.id===child.parentId);if(!parent)return '容器引用无效';if((state.hiddenOverrides[parent.id]??parent.hidden)&&!state.discoveredIds.includes(parent.id))return `请先发现「${parent.name}」`;if(child.placementType==='inside'&&!state.openedIds.includes(parent.id))return `请先打开「${parent.name}」`;child=parent}
 return undefined;
}

export function objectCapabilities(project:Project,state:RunState,prop:Prop):ObjectCapability[]{
 const blocked=accessReason(project,state,prop),puzzle=project.puzzles.find(q=>q.propId===prop.id&&['number','text','key','mechanism'].includes(q.answerConfig.type)),result:ObjectCapability[]=[];
 const add=(action:ObjectAction,label:string,reason?:string)=>result.push({action,label,enabled:!blocked&&!reason,reason:blocked??reason});
 if(readable.has(prop.assetId)&&prop.readable!==false)add('ReadClue','阅读');
 if(prop.pickup)add('PickUpItem','拾取',state.inventoryIds.includes(prop.id)?'已在背包中':undefined);
 if(prop.movable&&(!prop.motion||prop.motion.trigger.type==='direct')){const locked=(prop.initialState==='locked'||prop.initialState==='锁定'||!!puzzle)&&!state.unlockedIds.includes(prop.id);add('MoveObject',state.motionRevision?.[prop.id]&&prop.motion?.reversible?'移回原位':'移开',locked?'请先解锁该对象':prop.motion?.target||prop.runtimeMoveTarget?undefined:'尚未配置玩家移动的目标姿态')}
 const cardBoard=project.puzzles.find(q=>q.answerConfig.type==='sequence'&&q.answerConfig.presentation==='cards'&&q.propId===prop.id);
 const card=project.puzzles.some(q=>q.answerConfig.type==='sequence'&&q.answerConfig.presentation==='cards'&&q.answerConfig.sequence.includes(prop.id));
 if(cardBoard)add('Interact','排列事件',state.solvedIds.includes(cardBoard.id)?'已还原时间线':undefined);
 if(!card&&mechanism.has(prop.assetId))add('ActivateMechanism',mechanismActionLabel(prop));
 if(openings.has(prop.assetId)||prop.storageSlots?.length){
  const locked=(prop.initialState==='locked'||prop.initialState==='锁定'||prop.storageSlots?.some(s=>s.initialLocked)||!!puzzle)&&!state.unlockedIds.includes(prop.id);
  add('OpenContainer','打开',state.openedIds.includes(prop.id)?'已经打开':locked?'尚未解锁':undefined);
  if(state.openedIds.includes(prop.id))add('CloseContainer','关闭');
 }
 if(puzzle?.answerConfig.type==='number'||puzzle?.answerConfig.type==='text')add('SubmitAnswer','输入密码',state.solvedIds.includes(puzzle.id)?'已解锁':undefined);
 if(puzzle?.answerConfig.type==='key'){
  const {keyId}=puzzle.answerConfig;
  const tool=project.props.find(p=>p.id===keyId);
  add('UseItem',tool?.assetId==='key'?'使用钥匙':'使用物品',state.solvedIds.includes(puzzle.id)?'已解锁':undefined);
 }
 else if(prop.movable&&prop.motion?.trigger.type==='item')add('UseItem','使用指定物品',prop.motion.trigger.sourceId?undefined:'尚未选择触发物品');
 if(doors.has(prop.assetId)&&prop.targetRoomId){
  const freeConnection=!puzzle&&prop.initialState!=='locked'&&prop.initialState!=='锁定';
  add('EnterRoom','通过',!state.openedIds.includes(prop.id)?'请先打开':!state.unlockedRoomIds.includes(prop.targetRoomId)&&!freeConnection?'目标房间尚未解锁':undefined);
 }
 if(!cardBoard&&(prop.explorable||prop.assetId==='painting'||prop.coveredPropId)&&!mechanism.has(prop.assetId)&&!openings.has(prop.assetId))add('Interact',prop.assetId==='painting'?'翻看':'查看');
 return result;
}

export function actionReason(project:Project,state:RunState,prop:Prop,action:ObjectAction):string|undefined{
 const capability=objectCapabilities(project,state,prop).find(c=>c.action===action);
 return capability?capability.reason:accessReason(project,state,prop)??'此对象不支持该操作';
}
