import {captureMechanism,defaultResetEffects,resetConfig,resetSafetyReason,rewardKey,type MechanismRuntime} from './mechanismReset';
import type {ActionReceipt} from './testReport';
import type {MotionPose} from './motion';
import {usesCover,hiddenDoorIssues} from './hiddenDoor';
import {revealProgress} from './reveal';
import {doorLeafHit,hasDoorLeaf} from './doorPhysics';
import {advanceRuntimeMotion} from './runtimeMotion';
import type {Condition,Effect,Id,Project,Puzzle,Vector3} from './types';
import {accessReason,actionReason} from './interactionCapabilities';
import {activePose,initialPose,motionPathError,targetPose} from './motion';
import {safePlayerSpawn} from './playerRuntime';

export type PlayEvent={type:'SubmitSequence';puzzleId:Id;ids:Id[]}|{type:'Interact'|'OpenContainer'|'CloseContainer'|'ReadClue'|'PickUpItem'|'ActivateMechanism'|'MoveObject'|'EnterRoom';targetId:Id;position?:Vector3;yaw?:number}|{type:'UseItem';targetId:Id;itemId:Id}|{type:'SubmitAnswer';puzzleId:Id;answer:string}|{type:'CombineItems';puzzleId:Id;itemIds:Id[]};
export type ActionStatus='PENDING'|'RUNNING'|'COMPLETED'|'FAILED'|'CANCELLED';
export interface RuntimeAction {id?:Id;effect:Effect;at:number;batch:string;group?:number;status?:ActionStatus;sessionId?:Id;failureReason?:string;linkedActionId?:Id;restoreCoverPose?:MotionPose;readyAt?:number;startedAt?:number;fromPosition?:Vector3;fromYaw?:number;fromAmount?:number}
export interface RunState {consumedIds?:Id[];mechanisms?:Record<Id,MechanismRuntime>;sessionId?:Id;actionClock?:number;pendingActions?:RuntimeAction[];actionLifecycle?:Record<Id,ActionStatus>;doorProgress?:Record<Id,number>;revealAmounts?:Record<Id,number>;revealStarted?:Record<Id,number>;currentRoomId:Id;inventoryIds:Id[];discoveredIds:Id[];readIds:Id[];solvedIds:Id[];completedNodeIds:Id[];activatedIds:Id[];unlockedIds:Id[];openedIds:Id[];unlockedRoomIds:Id[];visitedRoomIds:Id[];hiddenOverrides:Record<Id,boolean>;positions:Record<Id,Vector3>;rotations?:Record<Id,number>;motionRevision?:Record<Id,number>;sequenceProgress:Record<Id,number>;storyId?:Id;completed:boolean;log:{event:string;message:string}[]}
export interface StepResult {ok:boolean;reason?:string;message:string;effects:Effect[];state:RunState}
const add=(list:Id[],id:Id)=>list.includes(id)?list:[...list,id];
export function initialRun(project:Project):RunState{const room=project.entryRoomId??project.rooms[0]?.id??'',opened=project.props.filter(p=>p.initialState==='open'||p.initialState==='开启').map(p=>p.id);return{sessionId:crypto.randomUUID(),actionClock:0,consumedIds:[],mechanisms:{},pendingActions:[],actionLifecycle:{},doorProgress:{},currentRoomId:room,inventoryIds:[],discoveredIds:[],readIds:[],solvedIds:[],completedNodeIds:project.nodes.filter(n=>n.type==='start').map(n=>n.id),activatedIds:[],unlockedIds:opened,openedIds:opened,unlockedRoomIds:room?[room]:[],visitedRoomIds:room?[room]:[],hiddenOverrides:{},positions:{},rotations:{},motionRevision:{},sequenceProgress:{},completed:false,log:[]}}
export function conditionMet(c:Condition|undefined,s:RunState):boolean{if(!c)return true;if(c.type==='All')return c.children.every(x=>conditionMet(x,s));if(c.type==='Any')return c.children.some(x=>conditionMet(x,s));const id=c.targetId;switch(c.type){case'HasItem':return s.inventoryIds.includes(id);case'ItemDiscovered':return s.discoveredIds.includes(id);case'ClueRead':return s.readIds.includes(id);case'PuzzleSolved':return s.solvedIds.includes(id);case'ObjectUnlocked':return s.unlockedIds.includes(id);case'ObjectOpened':return s.openedIds.includes(id);case'MechanismActivated':return s.activatedIds.includes(id);case'RoomVisited':return s.visitedRoomIds.includes(id);case'RoomUnlocked':return s.unlockedRoomIds.includes(id);case'StoryReached':return s.storyId===id}}
function apply(s:RunState,e:Effect){switch(e.type){case'UnlockObject':case'UnlockPassage':s.unlockedIds=add(s.unlockedIds,e.targetId);break;case'LockObject':s.unlockedIds=s.unlockedIds.filter(x=>x!==e.targetId);break;case'OpenObject':s.openedIds=add(s.openedIds,e.targetId);break;case'CloseObject':s.openedIds=s.openedIds.filter(x=>x!==e.targetId);break;case'RevealObject':if(s.hiddenOverrides[e.targetId]!==false)(s.revealStarted??={})[e.targetId]=s.actionClock??0;s.hiddenOverrides[e.targetId]=false;break;case'HideObject':s.hiddenOverrides[e.targetId]=true;s.discoveredIds=s.discoveredIds.filter(id=>id!==e.targetId);break;case'GrantItem':s.inventoryIds=add(s.inventoryIds,e.targetId);s.consumedIds=s.consumedIds?.filter(id=>id!==e.targetId);break;case'ConsumeItem':s.inventoryIds=s.inventoryIds.filter(x=>x!==e.targetId);s.consumedIds=add(s.consumedIds??[],e.targetId);break;case'ActivateMechanism':s.activatedIds=add(s.activatedIds,e.targetId);break;case'DeactivateMechanism':s.activatedIds=s.activatedIds.filter(x=>x!==e.targetId);break;case'UnlockRoom':s.unlockedRoomIds=add(s.unlockedRoomIds,e.targetId);break;case'AdvanceStory':s.storyId=e.targetId;break;case'MoveObject':if(e.position)s.positions[e.targetId]=e.position;if(e.yaw!==undefined)(s.rotations??={})[e.targetId]=e.yaw;(s.motionRevision??={})[e.targetId]=((s.motionRevision??{})[e.targetId]??0)+1;break;case'CompleteGame':s.completed=true;break;case'ShowMessage':break}}
const animatedEffect=(e:Effect)=>['MoveObject','OpenObject','CloseObject','RevealObject','HideObject'].includes(e.type);
function enqueueMotion(s:RunState,e:Effect){
 const target='targetId'in e?e.targetId:'';
 if(s.pendingActions?.some(a=>'targetId'in a.effect&&a.effect.targetId===target&&['PENDING','RUNNING'].includes(a.status??'PENDING')))return '对象已有执行中的动作';
 const id=crypto.randomUUID();(s.pendingActions??=[]).push({id,sessionId:s.sessionId,effect:e,at:s.actionClock??0,readyAt:s.actionClock??0,batch:id,group:0,status:'PENDING'});(s.actionLifecycle??={})[id]='PENDING';
}
function executeEffect(s:RunState,e:Effect){if(animatedEffect(e))enqueueMotion(s,e);else apply(s,e)}
function queueMechanism(project:Project,s:RunState,m:MechanismRuntime,effects:Effect[],direction:'forward'|'reset'){
 m.runId=crypto.randomUUID();m.direction=direction;m.status=direction==='forward'?'FORWARD':'RESETTING';m.reason=undefined;m.resetAt=undefined;
 const list=effects.filter(e=>direction==='reset'||!rewardKey(e)||!m.rewardKeys.includes(rewardKey(e)!));
 if(!list.length)list.push({type:'ShowMessage',message:'机关动作完成'});
 let group=-1;for(const effect of list){if(group<0||effect.timing?.mode!=='parallel')group++;const id=crypto.randomUUID(),prop='targetId'in effect?project.props.find(p=>p.id===effect.targetId):undefined;
  (s.pendingActions??=[]).push({id,sessionId:s.sessionId,batch:m.runId,group,at:s.actionClock??0,readyAt:group===0?s.actionClock:undefined,status:'PENDING',effect:structuredClone(effect),restoreCoverPose:effect.type==='HideObject'&&prop?.reveal?.coverId?m.snapshot[prop.reveal.coverId]:undefined});(s.actionLifecycle??={})[id]='PENDING';
 }
}
function startReset(project:Project,s:RunState,m:MechanismRuntime){queueMechanism(project,s,m,m.resetPlan,'reset')}
function completeMechanism(project:Project,s:RunState,m:MechanismRuntime){
 if(m.direction==='reset'){m.status='RESET';m.reason=undefined;s.log.push({event:'MechanismReset',message:'机关已安全复位，可以再次触发'});return}
 m.status=project.props.find(p=>p.id===m.propId)?.reset?.mode==='auto'?'WAITING':'READY';m.resetAt=m.status==='WAITING'?(s.actionClock??0)+Math.max(0,project.props.find(p=>p.id===m.propId)?.reset?.delayMs??3000):undefined;
 s.solvedIds=add(s.solvedIds,m.puzzleId);const node=project.nodes.find(n=>n.type==='puzzle'&&n.entityId===m.puzzleId);if(node)s.completedNodeIds=add(s.completedNodeIds,node.id);advanceGraph(project,s);
 s.log.push({event:'MechanismReady',message:m.status==='WAITING'?'正向动作实际完成，开始自动复位计时':'正向动作实际完成'});
}
function effectsOf(p:Puzzle):Effect[]{return p.effects?.length?p.effects:p.rewards.map(r=>r.type==='item'?{type:'GrantItem',targetId:r.targetId}:r.type==='room'?{type:'UnlockRoom',targetId:r.targetId}:{type:'AdvanceStory',targetId:r.targetId})}
function visible(project:Project,s:RunState,id:Id):string|undefined{const prop=project.props.find(x=>x.id===id);return prop?accessReason(project,s,prop):'场景对象不存在'}
function dependencyMet(project:Project,puzzleId:Id,s:RunState){const node=project.nodes.find(n=>n.type==='puzzle'&&n.entityId===puzzleId);if(!node)return true;const incoming=project.edges.filter(e=>e.target===node.id&&e.kind==='prerequisite');if(!incoming.length)return true;const checks=incoming.map(e=>s.completedNodeIds.includes(e.source));return node.gate==='ANY'?checks.some(Boolean):checks.every(Boolean)}
function advanceGraph(project:Project,s:RunState):Effect[]{const triggered:Effect[]=[];let changed=true,passes=0;while(changed&&passes++<project.nodes.length){changed=false;for(const node of project.nodes){if(s.completedNodeIds.includes(node.id)||['start','puzzle','interaction','explore'].includes(node.type))continue;const incoming=project.edges.filter(e=>e.target===node.id&&e.kind==='trigger');if(!incoming.length)continue;const ready=node.gate==='ANY'?incoming.some(e=>s.completedNodeIds.includes(e.source)):incoming.every(e=>s.completedNodeIds.includes(e.source));if(!ready||!conditionMet(node.condition,s))continue;s.completedNodeIds=add(s.completedNodeIds,node.id);changed=true;for(const effect of node.effects??[]){executeEffect(s,effect);triggered.push(effect)}if(node.type==='end')s.completed=true}}
 return triggered}
export function step(project:Project,current:RunState,event:PlayEvent,playerWorld?:Vector3):StepResult{
 const s:RunState=structuredClone(current);let message='操作完成',reason:string|undefined;const effects:Effect[]=[];
 const fail=(why:string)=>{reason=why;message=why};
 const move=(propId:Id,position?:Vector3,yaw?:number,reverse=false)=>{
  const prop=project.props.find(x=>x.id===propId);if(!prop)return '运动对象不存在';
  const configured=targetPose(prop),currentPose=activePose(prop,s),initial=initialPose(prop);
  const atTarget=configured&&Math.abs(currentPose.position.x-configured.position.x)<.001&&Math.abs(currentPose.position.z-configured.position.z)<.001&&Math.abs(currentPose.yaw-configured.yaw)<.001;
  const destination=reverse&&prop.motion?.reversible&&atTarget?initial:{position:position??configured?.position,yaw:yaw??configured?.yaw??currentPose.yaw};
  if(!destination.position)return '尚未配置目标姿态';
  const error=motionPathError(project,s,prop,{position:destination.position,yaw:destination.yaw},playerWorld);if(error)return error;
  const effect:Effect={type:'MoveObject',targetId:prop.id,position:destination.position,yaw:destination.yaw};const conflict=enqueueMotion(s,effect);if(conflict)return conflict;effects.push(effect);return undefined;
 };
 const fireConfigured=(type:'mechanism'|'puzzle'|'item',sourceId:Id,skip=new Set<Id>())=>{
  for(const prop of project.props.filter(x=>x.motion?.trigger.type===type&&x.motion.trigger.sourceId===sourceId&&!skip.has(x.id))){
   const error=move(prop.id,undefined,undefined,true);
   if(error)s.log.push({event:'MoveObject',message:`「${prop.name}」未移动：${error}`});
  }
 };
 const solve=(p:Puzzle,repeat=false)=>{
  const configuration=resetConfig(project,p);
  if(configuration&&['mechanism','sequence'].includes(p.answerConfig.type)&&p.propId){
   if(configuration.mode==='auto'&&configuration.delayMs!==undefined&&(!Number.isFinite(configuration.delayMs)||configuration.delayMs<0)){fail('自动复位等待时间无效');return}
   let m=s.mechanisms?.[p.id];
   if(m&&m.sessionId!==s.sessionId){delete s.mechanisms![p.id];m=undefined}
   if(m&&['FORWARD','RESETTING','BLOCKED'].includes(m.status)){message=m.status==='FORWARD'?'机关正在启动，请等待':m.reason??'机关正在复位，请等待';return}
   if(m?.status==='WAITING'){message='机关已启动，正在等待自动复位';return}
   if(m?.status==='READY'){
    if(configuration.mode==='once'){message='机关已启动';return}
    startReset(project,s,m);message='机关开始安全复位';return;
   }
   if(m?.status==='FAILED'&&m.direction==='reset'){startReset(project,s,m);message='正在重新尝试安全复位';return}
   if(!conditionMet(p.conditions,s)||!dependencyMet(project,p.id,s)){fail('前置条件尚未满足');return}
   const forward=structuredClone(effectsOf(p)),sources=p.answerConfig.type==='mechanism'?p.answerConfig.mechanismIds:p.answerConfig.type==='sequence'?p.answerConfig.sequence:[];
   for(const prop of project.props.filter(x=>x.motion&&(x.motion.trigger.type==='puzzle'&&x.motion.trigger.sourceId===p.id||x.motion.trigger.type==='mechanism'&&sources.includes(x.motion.trigger.sourceId??''))))if(!forward.some(e=>e.type==='MoveObject'&&e.targetId===prop.id)&&!project.props.some(door=>door.reveal?.coverId===prop.id&&forward.some(e=>e.type==='RevealObject'&&e.targetId===door.id)))forward.push({type:'MoveObject',targetId:prop.id,position:prop.motion!.target.position,yaw:prop.motion!.target.yaw});
   if(!m){m={sessionId:s.sessionId,propId:p.propId,puzzleId:p.id,runId:'',status:'INITIAL',direction:'forward',snapshot:captureMechanism(project,s,p,forward,current),resetPlan:[],rewardKeys:[]};(s.mechanisms??={})[p.id]=m}
   m.resetPlan=structuredClone(configuration.effects??defaultResetEffects(project,{...p,effects:forward},m.snapshot));
   queueMechanism(project,s,m,forward,'forward');message=p.successFeedback||'机关动作已启动';return;
  }
  if(s.solvedIds.includes(p.id)&&!repeat){message='谜题已完成，奖励不会重复发放';return}
  if(p.propId&&p.answerConfig.type!=='mechanism'&&visible(project,s,p.propId)){fail('关联对象当前不可接触');return}
  if(!conditionMet(p.conditions,s)||!dependencyMet(project,p.id,s)){fail('前置条件尚未满足');return}
  s.solvedIds=add(s.solvedIds,p.id);
  const ruleEffects=effectsOf(p);
  if(ruleEffects.some(e=>e.timing||animatedEffect(e))){
   if(s.pendingActions?.some(a=>a.batch===p.id)){message='机关仍在执行';return}
   let groupStart=s.actionClock??0,groupEnd=groupStart;
   const queued=ruleEffects.map((effect,index)=>{const timing=effect.timing??{delayMs:0,durationMs:0,mode:'after'};if(index&&timing.mode==='after')groupStart=groupEnd;const at=groupStart+Math.max(0,timing.delayMs);groupEnd=Math.max(groupEnd,at+Math.max(0,timing.durationMs));return{effect,at,batch:p.id}});
   s.actionLifecycle??={};s.pendingActions=[...(s.pendingActions??[]),...queued.map((a,index)=>({...a,readyAt:ruleEffects.slice(0,index+1).filter((x,j)=>j===0||x.timing?.mode!=='parallel').length===1?s.actionClock:undefined,sessionId:s.sessionId,id:crypto.randomUUID(),group:ruleEffects.slice(0,index+1).filter((x,j)=>j===0||x.timing?.mode!=='parallel').length-1,status:'PENDING' as const}))];for(const a of s.pendingActions)s.actionLifecycle[a.id!]=a.status??'PENDING';message=p.successFeedback||'机关动作已启动';return;
  }
  for(const effect of ruleEffects){if(effect.type==='MoveObject'){const error=move(effect.targetId,effect.position,effect.yaw);if(error)s.log.push({event:'MoveObject',message:error})}else{apply(s,effect);effects.push(effect)}}
  const node=project.nodes.find(n=>n.type==='puzzle'&&n.entityId===p.id);if(node)s.completedNodeIds=add(s.completedNodeIds,node.id);
  fireConfigured('puzzle',p.id,new Set(ruleEffects.filter(e=>e.type==='MoveObject').map(e=>e.targetId)));message=p.successFeedback||'谜题完成';
 };
 if(event.type==='EnterRoom'){
  const links=project.props.filter(x=>x.roomId===s.currentRoomId&&x.targetRoomId===event.targetId||x.bidirectional!==false&&x.targetRoomId===s.currentRoomId&&x.roomId===event.targetId);
  const usable=links.find(x=>!['door','secretDoor','hiddenEntrance'].includes(x.assetId)||s.openedIds.includes(x.id));
  const free=usable&&!project.puzzles.some(q=>q.propId===usable.id)&&usable.initialState!=='锁定'&&usable.initialState!=='locked';
  if(!project.rooms.some(r=>r.id===event.targetId))fail('房间不存在');
  else if(event.targetId!==s.currentRoomId&&!links.length)fail('当前房间没有通往目标房间的连接');
  else if(event.targetId!==s.currentRoomId&&!usable)fail('请先打开通往目标房间的门');
  else if(!s.unlockedRoomIds.includes(event.targetId)&&!free)fail('房间尚未解锁');
  else if(!safePlayerSpawn(project,s,project.rooms.find(r=>r.id===event.targetId)!))fail('目标房间出生点及周围空间被阻挡，请先调整房间布局')
  else{s.currentRoomId=event.targetId;s.visitedRoomIds=add(s.visitedRoomIds,event.targetId);message='已进入房间'}
 }else if(event.type==='SubmitSequence'){
  const puzzle=project.puzzles.find(q=>q.id===event.puzzleId);
  if(!puzzle||puzzle.answerConfig.type!=='sequence'||puzzle.answerConfig.presentation!=='cards')fail('顺序谜题不存在');
  else if(!puzzle.propId||visible(project,s,puzzle.propId))fail('当前无法操作展示板');
  else if(event.ids.length!==puzzle.answerConfig.sequence.length||puzzle.answerConfig.sequence.some((id,i)=>event.ids[i]!==id))fail(puzzle.failureFeedback||'顺序错误');
  else if(event.ids.some(id=>visible(project,s,id)))fail('事件卡片不可用');
  else solve(puzzle);
 }else if(event.type==='SubmitAnswer'){
  const p=project.puzzles.find(x=>x.id===event.puzzleId);
  if(!p)fail('谜题不存在');else if(p.answerConfig.type!=='number'&&p.answerConfig.type!=='text')fail('此谜题不接受文字输入');
  else{const cfg=p.answerConfig,answer=cfg.type==='text'&&cfg.trim?event.answer.trim():event.answer,expected=cfg.type==='text'&&cfg.trim?cfg.answer.trim():cfg.answer;const correct=cfg.type==='text'&&cfg.ignoreCase?answer.toLocaleLowerCase()===expected.toLocaleLowerCase():answer===expected;if(!correct)fail(p.failureFeedback||'答案不正确');else solve(p)}
 }else if(event.type==='UseItem'){
  const p=project.puzzles.find(x=>x.propId===event.targetId&&x.answerConfig.type==='key');
  const target=project.props.find(x=>x.id===event.targetId);
  if(!p&&target?.movable&&target.motion?.trigger.type==='item'){
   const error=actionReason(project,s,target,'UseItem');
   if(error)fail(error);else if(!s.inventoryIds.includes(event.itemId))fail('背包中没有这件物品');else if(target.motion.trigger.sourceId!==event.itemId)fail('物品不匹配');else{const movementError=move(target.id,undefined,undefined,true);if(movementError)fail(movementError);else message='物品触发了机关运动'}
  }
  else if(!p)fail('该对象没有钥匙谜题');else if(visible(project,s,event.targetId))fail('锁具当前不可接触');else if(!s.inventoryIds.includes(event.itemId))fail('背包中没有这件物品');else if(p.answerConfig.type==='key'&&p.answerConfig.keyId!==event.itemId)fail(p.failureFeedback||'物品不匹配');
  else{solve(p);if(!reason){if(p.answerConfig.type==='key'&&p.answerConfig.consume){s.inventoryIds=s.inventoryIds.filter(x=>x!==event.itemId);s.consumedIds=add(s.consumedIds??[],event.itemId)}fireConfigured('item',event.itemId)}}
 }else if(event.type==='CombineItems'){
  const p=project.puzzles.find(x=>x.id===event.puzzleId);
  if(!p||p.answerConfig.type!=='items')fail('组合谜题不存在');else{const cfg=p.answerConfig;if(!event.itemIds.every(id=>s.inventoryIds.includes(id)))fail('缺少组合材料');else if(cfg.ordered?JSON.stringify(event.itemIds)!==JSON.stringify(cfg.itemIds):event.itemIds.length!==cfg.itemIds.length||!event.itemIds.every(id=>cfg.itemIds.includes(id)))fail(p.failureFeedback||'组合方式不正确');else{solve(p);if(!reason&&cfg.consume){s.inventoryIds=s.inventoryIds.filter(id=>!cfg.itemIds.includes(id));s.consumedIds=[...new Set([...(s.consumedIds??[]),...cfg.itemIds])]}}}
 }else if(event.type==='ActivateMechanism'){
  const prop=project.props.find(x=>x.id===event.targetId),err=prop?actionReason(project,s,prop,'ActivateMechanism'):'场景对象不存在';
  if(err)fail(err);else{s.activatedIds=add(s.activatedIds,event.targetId);
   for(const p of project.puzzles){const cfg=p.answerConfig;if(cfg.type==='sequence'&&cfg.sequence.includes(event.targetId)&&(!s.solvedIds.includes(p.id)||!!resetConfig(project,p))){const managed=s.mechanisms?.[p.id];if(managed&&!['INITIAL','RESET'].includes(managed.status)&&!(managed.status==='FAILED'&&managed.direction==='forward')){solve(p,true);continue}const index=(s.sequenceProgress[p.id]??0)>=cfg.sequence.length?0:s.sequenceProgress[p.id]??0;if(cfg.sequence[index]===event.targetId){s.sequenceProgress[p.id]=index+1;if(index+1===cfg.sequence.length)solve(p);else message=`${p.name}：${index+1}/${cfg.sequence.length} 步`}else{if(cfg.resetOnError!==false)s.sequenceProgress[p.id]=0;fail(p.failureFeedback||'操作顺序错误')}}if(cfg.type==='mechanism'&&cfg.mechanismIds.includes(event.targetId)&&(cfg.repeatable||!s.solvedIds.includes(p.id)||!!resetConfig(project,p))){const passed=cfg.mode==='ALL'?cfg.mechanismIds.every(id=>s.activatedIds.includes(id)):cfg.mechanismIds.some(id=>s.activatedIds.includes(id));if(passed)solve(p,cfg.repeatable)}}
   if(!reason&&!project.puzzles.some(p=>resetConfig(project,p)&&(p.answerConfig.type==='mechanism'&&p.answerConfig.mechanismIds.includes(event.targetId)||p.answerConfig.type==='sequence'&&p.answerConfig.sequence.includes(event.targetId))))fireConfigured('mechanism',event.targetId);
  }
 }else{
  const prop=project.props.find(x=>x.id===event.targetId),moveLocked=prop&&event.type==='MoveObject'&&(prop.initialState==='locked'||prop.initialState==='锁定'||project.puzzles.some(q=>q.propId===prop.id))&&!s.unlockedIds.includes(prop.id),err=prop?(event.type==='MoveObject'&&event.position?moveLocked?'请先解锁该对象':visible(project,s,prop.id):actionReason(project,s,prop,event.type)):'场景对象不存在';
  if(err)fail(err);else if(prop)switch(event.type){
   case'Interact':s.discoveredIds=add(s.discoveredIds,prop.id);if(prop.coveredPropId)s.discoveredIds=add(s.discoveredIds,prop.coveredPropId);for(const child of project.props.filter(x=>x.parentId===prop.id&&x.placementType==='behind'))s.discoveredIds=add(s.discoveredIds,child.id);break;
   case'OpenContainer':{const conflict=enqueueMotion(s,{type:'OpenObject',targetId:prop.id});if(conflict)fail(conflict)}for(const child of project.props.filter(x=>x.parentId===prop.id))s.discoveredIds=add(s.discoveredIds,child.id);break;
   case'CloseContainer':if(playerWorld&&hasDoorLeaf(prop)&&Array.from({length:21},(_,i)=>i/20).some(a=>doorLeafHit(project,prop,a,playerWorld)))fail('玩家位于门扇运动范围，请离开后关门');else{const conflict=enqueueMotion(s,{type:'CloseObject',targetId:prop.id});if(conflict)fail(conflict)}break;
   case'ReadClue':s.readIds=add(s.readIds,prop.id);break;
   case'PickUpItem':s.inventoryIds=add(s.inventoryIds,prop.id);s.discoveredIds=add(s.discoveredIds,prop.id);break;
   case'MoveObject':if(!prop.movable)fail('该对象不可移动');else{const error=move(prop.id,event.position,event.yaw,true);if(error)fail(error);else message='对象已移至目标姿态'}break;
  }
 }
 if(!reason&&'targetId'in event){for(const node of project.nodes.filter(n=>['interaction','explore'].includes(n.type)&&n.entityId===event.targetId))s.completedNodeIds=add(s.completedNodeIds,node.id)}
 if(!reason)effects.push(...advanceGraph(project,s));
 s.log.push({event:event.type,message});return{ok:!reason,reason,message,effects,state:s};
}

/** Advances animation and scheduling from one player clock, including the accessible list view. */
export function advanceActions(project:Project,current:RunState,deltaMs:number,playerWorld?:Vector3,onReceipt?:(receipt:ActionReceipt)=>void):RunState{
 const active=Object.values(current.mechanisms??{}).some(m=>m.status==='WAITING')||current.pendingActions?.length||project.props.some(p=>p.reveal&&current.revealStarted?.[p.id]!==undefined&&(current.actionClock??0)-current.revealStarted[p.id]<p.reveal.durationMs);
 if(!active||deltaMs<=0)return current;
 const s=structuredClone(current);s.pendingActions??=[];s.actionLifecycle??={};s.doorProgress??={};s.actionClock=(s.actionClock??0)+Math.max(0,deltaMs);
 for(const a of s.pendingActions){a.id??=crypto.randomUUID();a.status??='PENDING';if(a.sessionId&&a.sessionId!==s.sessionId){a.status='CANCELLED';s.actionLifecycle[a.id]='CANCELLED'}}
 s.pendingActions=s.pendingActions.filter(a=>a.status!=='CANCELLED');
 for(const [key,m] of Object.entries(s.mechanisms??{}))if(m.sessionId!==s.sessionId){delete s.mechanisms![key];for(const a of s.pendingActions.filter(a=>a.batch===m.runId)){a.status='CANCELLED';s.actionLifecycle[a.id!]='CANCELLED'}}
 for(const m of Object.values(s.mechanisms??{}))if(m.sessionId===s.sessionId&&m.status==='WAITING'&&(s.actionClock??0)>=(m.resetAt??Infinity))startReset(project,s,m);
 const clock=s.actionClock,failed=new Set<string>(),completed=new Set<string>();
 const report=(actions:RuntimeAction[])=>{if(!onReceipt)return;for(const action of actions){const status=s.actionLifecycle?.[action.id!];if((status==='COMPLETED'||status==='FAILED')&&current.actionLifecycle?.[action.id!]!==status)onReceipt({action,status,clock,reason:action.failureReason??Object.values(s.mechanisms??{}).find(m=>m.runId===action.batch)?.reason});}};
 for(const batch of new Set(s.pendingActions.map(a=>a.batch))){
  const actions:RuntimeAction[]=s.pendingActions.filter((a:RuntimeAction)=>a.batch===batch),group=Math.min(...actions.map(a=>a.group??0));
  const managed=Object.values(s.mechanisms??{}).find(m=>m.runId===batch&&m.sessionId===s.sessionId);
  if(managed?.direction==='reset'){
   const unsafe=resetSafetyReason(project,s,managed,playerWorld);
   if(unsafe){const cancel=unsafe.invalid||project.props.find(p=>p.id===managed.propId)?.reset?.blocked==='cancel';if(managed.reason!==unsafe.reason)s.log.push({event:cancel?'ResetFailed':'ResetBlocked',message:unsafe.reason});managed.reason=unsafe.reason;managed.status=cancel?'FAILED':'BLOCKED';
    if(cancel){for(const a of actions){a.status='CANCELLED';s.actionLifecycle[a.id!]='CANCELLED'}if(unsafe.invalid&&actions[0]){actions[0].status='FAILED';s.actionLifecycle[actions[0].id!]='FAILED'}s.pendingActions=s.pendingActions.filter(a=>a.batch!==batch)}else for(const a of actions){if(a.startedAt!==undefined)a.startedAt+=deltaMs;if(a.readyAt!==undefined)a.readyAt+=deltaMs}
    report(actions);continue;
   }
   managed.status='RESETTING';managed.reason=undefined;
  }

  for(const a of actions.filter(a=>(a.group??0)===group)){
   a.readyAt??=(group===0?(a.effect.timing?0:a.at):clock);a.sessionId??=s.sessionId;
   if(a.sessionId!==s.sessionId){a.status="CANCELLED";s.actionLifecycle[a.id!]="CANCELLED";continue}
   const id=a.id??(a.id=crypto.randomUUID()),e=a.effect,prop='targetId'in e?project.props.find(p=>p.id===e.targetId):undefined;
   if(a.status==='PENDING'||!a.status){if(clock<(a.readyAt??0)+(e.timing?.delayMs??0))continue;
    if(managed?.direction==='reset'&&prop&&e.type==='HideObject'&&(s.openedIds.includes(prop.id)||(s.doorProgress?.[prop.id]??0)>0))continue;
    let error:string|undefined;
    if('targetId'in e&&!prop&&!project.rooms.some(r=>r.id===e.targetId)&&!project.chapters.some(c=>c.id===e.targetId))error='动作目标引用失效';
    if(prop&&s.pendingActions.some(other=>other!==a&&other.status==='RUNNING'&&'targetId'in other.effect&&(other.effect.targetId===prop.id||['RevealObject','HideObject'].includes(other.effect.type)&&project.props.find(p=>'targetId'in other.effect&&p.id===other.effect.targetId)?.reveal?.coverId===prop.id&&other.linkedActionId!==a.id)))error='对象已有执行中的动作';
    if(prop&&e.type==='MoveObject')error=motionPathError(project,s,prop,{position:e.position,yaw:e.yaw??prop.transform.yaw},playerWorld);
    if(prop&&e.type==='OpenObject')error=actionReason(project,s,prop,'OpenContainer');
    if(prop&&e.type==='RevealObject'&&prop.reveal&&(usesCover(prop)||prop.reveal.initial||prop.reveal.target))error=hiddenDoorIssues(project,prop)[0];
    if(error){a.failureReason=error;a.status='FAILED';s.actionLifecycle[id]='FAILED';s.log.push({event:'ActionFailed',message:error});failed.add(batch);break}
    a.status='RUNNING';a.startedAt=clock;a.fromPosition=prop?{...(s.positions[prop.id]??prop.transform.position)}:undefined;a.fromYaw=prop?(s.rotations?.[prop.id]??prop.transform.yaw):undefined;a.fromAmount=prop?s.doorProgress[prop.id]??(s.openedIds.includes(prop.id)?1:0):undefined;s.actionLifecycle[id]='RUNNING';
    if(!['MoveObject','OpenObject','CloseObject','RevealObject','HideObject'].includes(e.type)){const key=rewardKey(e);if(!managed||!key||!managed.rewardKeys.includes(key))apply(s,e);if(managed&&key&&!managed.rewardKeys.includes(key))managed.rewardKeys.push(key);a.status='COMPLETED';s.actionLifecycle[id]='COMPLETED';completed.add(batch);continue}
    if(prop&&(e.type==='RevealObject'||e.type==='HideObject')){
     a.fromAmount=revealProgress(prop,s);if(e.type==='RevealObject'){(s.revealAmounts??={})[prop.id]=a.fromAmount;apply(s,e)}
     if(usesCover(prop)){
      const cover=project.props.find(p=>p.id===prop.reveal?.coverId);
      if(!cover?.motion){a.failureReason='遮挡物或目标姿态引用失效';a.status='FAILED';s.actionLifecycle[id]='FAILED';failed.add(batch);break}
      const target=e.type==='RevealObject'?cover.motion.target:a.restoreCoverPose??initialPose(cover);if(e.type==='HideObject')a.restoreCoverPose=target;
      const existing=s.pendingActions.find(other=>other!==a&&other.effect.type==='MoveObject'&&other.effect.targetId===cover.id);
      if(existing&&existing.effect.type==='MoveObject'&&(Math.hypot(existing.effect.position.x-target.position.x,existing.effect.position.z-target.position.z,existing.effect.position.y-target.position.y)>.001||Math.abs((((existing.effect.yaw??cover.transform.yaw)-target.yaw+540)%360)-180)>.001)){a.failureReason='遮挡物已有冲突的显式运动';a.status='FAILED';s.actionLifecycle[id]='FAILED';failed.add(batch);s.log.push({event:'ActionFailed',message:a.failureReason});break}
      const actual=activePose(cover,s),atPose=Math.hypot(actual.position.x-target.position.x,actual.position.y-target.position.y,actual.position.z-target.position.z)<.001&&Math.abs(((actual.yaw-target.yaw+540)%360)-180)<.001;
      if(existing){a.linkedActionId=existing.id;if(existing.batch===batch&&(existing.group??0)>group){existing.group=group;existing.readyAt=clock}}
      else if(!atPose){const linkedId=crypto.randomUUID();a.linkedActionId=linkedId;s.pendingActions.push({id:linkedId,sessionId:s.sessionId,batch,group,at:clock,readyAt:clock,status:'PENDING',effect:{type:'MoveObject',targetId:cover.id,position:target.position,yaw:target.yaw,timing:{mode:'parallel',delayMs:0,durationMs:e.timing?.durationMs??cover.motion.durationMs}}});s.actionLifecycle[linkedId]='PENDING'}
     }
    }
   }
   if(a.status!=='RUNNING')continue;
   if(advanceRuntimeMotion(project,s,a,deltaMs,apply,playerWorld)){a.status='COMPLETED';s.actionLifecycle[id]='COMPLETED';completed.add(batch);s.log.push({event:'ActionCompleted',message:e.type});if(managed?.direction!=='reset'&&prop&&e.type==='RevealObject'&&prop.reveal?.afterReveal==='open'&&!s.pendingActions.some(other=>other.effect.type==='OpenObject'&&other.effect.targetId===prop.id)){const openId=crypto.randomUUID();s.pendingActions.push({id:openId,sessionId:s.sessionId,batch,group:group+1,at:clock,status:'PENDING',effect:{type:'OpenObject',targetId:prop.id}});s.actionLifecycle[openId]='PENDING'}}
   if(a.failureReason){s.actionLifecycle[id]='FAILED';failed.add(batch);break}
  }
  report(actions);
  if(failed.has(batch)){if(managed){managed.status='FAILED';managed.reason=actions.find(a=>a.failureReason)?.failureReason??'关联动作失败';managed.resetAt=undefined}for(const a of s.pendingActions.filter(x=>x.batch===batch&&(x.status==='PENDING'||x.status==='RUNNING'))){a.status='CANCELLED';s.actionLifecycle[a.id!]='CANCELLED'}s.pendingActions=s.pendingActions.filter(a=>a.batch!==batch);s.log.push({event:'ActionFailed',message:'同批后续动作已取消'});continue}
  if(completed.has(batch)&&!s.pendingActions.some(a=>a.batch===batch&&a.status==='PENDING'||a.batch===batch&&a.status==='RUNNING')){if(managed){completeMechanism(project,s,managed);continue}const node=project.nodes.find(n=>n.type==='puzzle'&&n.entityId===batch);if(node)s.completedNodeIds=add(s.completedNodeIds,node.id);advanceGraph(project,s)}
 }
 s.pendingActions=s.pendingActions.filter(a=>a.status!=='COMPLETED'&&a.status!=='CANCELLED');
 return s;
}
