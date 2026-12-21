import type {AnswerConfig,FlowNode,Project,Prop,Puzzle} from './types';

export type SimpleLockMode='none'|'number'|'text'|'key'|'mechanism';
const simple=(p:Puzzle)=>['number','text','key','mechanism'].includes(p.answerConfig.type);
export const lockPuzzle=(project:Project,propId:string)=>project.puzzles.find(q=>q.propId===propId&&simple(q));
export const lockMode=(project:Project,propId:string):SimpleLockMode=>lockPuzzle(project,propId)?.answerConfig.type as SimpleLockMode|undefined??'none';
const defaultAnswer=(mode:Exclude<SimpleLockMode,'none'>):AnswerConfig=>mode==='number'?{type:'number',answer:'',length:4}:mode==='text'?{type:'text',answer:'',ignoreCase:true,trim:true}:mode==='key'?{type:'key',keyId:''}:{type:'mechanism',mode:'ALL',mechanismIds:[]};
export function configureLock(project:Project,propId:string,mode:SimpleLockMode):Project{
 const prop=project.props.find(x=>x.id===propId);if(!prop)return project;
 const existing=lockPuzzle(project,propId);
 if(mode==='none'){
  const nodeIds=new Set(existing?project.nodes.filter(n=>n.type==='puzzle'&&n.entityId===existing.id).map(n=>n.id):[]);
  return {...project,props:project.props.map(x=>x.id===propId?{...x,initialState:'关闭',storageSlots:x.storageSlots?.map(s=>({...s,initialLocked:false,initialState:s.initialState==='locked'?'closed':s.initialState}))}:x),puzzles:existing?project.puzzles.filter(x=>x.id!==existing.id):project.puzzles,nodes:project.nodes.filter(n=>!nodeIds.has(n.id)),edges:project.edges.filter(e=>!nodeIds.has(e.source)&&!nodeIds.has(e.target))};
 }
 const effects:NonNullable<Puzzle['effects']>=[{type:'UnlockObject',targetId:propId}];
 if(prop.targetRoomId)effects.push({type:'UnlockRoom',targetId:prop.targetRoomId});
 const q:Puzzle=existing?{...existing,answerConfig:existing.answerConfig.type===mode?existing.answerConfig:defaultAnswer(mode),effects:existing.effects?.length?existing.effects:effects}:{id:crypto.randomUUID(),roomId:prop.roomId,propId,name:`${prop.name}解锁`,description:'',answerConfig:defaultAnswer(mode),hints:[],difficulty:'普通',estimatedMinutes:3,successFeedback:'已解锁',failureFeedback:'解锁失败，请检查线索',rewards:[],effects};
 return {...project,props:project.props.map(x=>x.id===propId?{...x,initialState:'锁定'}:x),puzzles:existing?project.puzzles.map(x=>x.id===existing.id?q:x):[...project.puzzles,q]};
}
export function updateLinkedPuzzle(project:Project,puzzleId:string,patch:Partial<Puzzle>):Project{return {...project,puzzles:project.puzzles.map(q=>q.id===puzzleId?{...q,...patch}:q)}}
export function buttonEffectPuzzle(project:Project,buttonId:string){return project.puzzles.find(q=>q.propId===buttonId&&q.answerConfig.type==='mechanism'&&q.answerConfig.mechanismIds.includes(buttonId))}
export function linkHiddenDoorTrigger(project:Project,buttonId:string,doorId:string):Project{
 const button=project.props.find(p=>p.id===buttonId),door=project.props.find(p=>p.id===doorId);if(!button||!door)return project;
 const existing=buttonEffectPuzzle(project,buttonId);if(existing?.effects?.some(e=>e.type==='RevealObject'&&e.targetId===doorId))return project;
 const effect={type:'RevealObject' as const,targetId:doorId};
 const puzzle:Puzzle=existing?{...existing,effects:[...(existing.effects??[]),effect]}:{id:crypto.randomUUID(),roomId:button.roomId,propId:buttonId,name:`${button.name}显现${door.name}`,description:'',answerConfig:{type:'mechanism',mode:'ALL',mechanismIds:[buttonId]},effects:[effect],hints:[],difficulty:'普通',estimatedMinutes:1,successFeedback:'暗门显现动作已启动',failureFeedback:'机关未触发',rewards:[]};
 return {...project,puzzles:existing?project.puzzles.map(q=>q.id===existing.id?puzzle:q):[...project.puzzles,puzzle]};
}
export function configureButtonTarget(project:Project,buttonId:string,targetId:string):Project{
 const button=project.props.find(x=>x.id===buttonId),target=project.props.find(x=>x.id===targetId);if(!button||!target)return project;
 const existing=buttonEffectPuzzle(project,buttonId);
 const effects:NonNullable<Puzzle['effects']>=[{type:'UnlockObject',targetId}];if(target.targetRoomId)effects.push({type:'UnlockRoom',targetId:target.targetRoomId});
 const q:Puzzle=existing?{...existing,effects}:{id:crypto.randomUUID(),roomId:button.roomId,propId:buttonId,name:`${button.name}控制${target.name}`,description:'',answerConfig:{type:'mechanism',mode:'ALL',mechanismIds:[buttonId]},hints:[],difficulty:'普通',estimatedMinutes:1,successFeedback:`${target.name}已解锁`,failureFeedback:'机关未触发',rewards:[],effects};
 return {...project,puzzles:existing?project.puzzles.map(x=>x.id===existing.id?q:x):[...project.puzzles,q],props:project.props.map(x=>x.id===targetId?{...x,initialState:'锁定'}:x)};
}
export function cluePuzzleId(project:Project,propId:string):string|undefined{const node=project.nodes.find(n=>['explore','interaction'].includes(n.type)&&n.entityId===propId);if(!node)return;const edge=project.edges.find(e=>e.source===node.id&&(e.kind??'hint')==='hint');return project.nodes.find(n=>n.id===edge?.target)?.entityId}
export function linkClue(project:Project,propId:string,puzzleId?:string):Project{
 let nodes=[...project.nodes],edges=[...project.edges];let source=nodes.find(n=>['explore','interaction'].includes(n.type)&&n.entityId===propId);
 if(!source){source={id:crypto.randomUUID(),projectId:project.id,type:'explore',entityId:propId,gate:'ALL',position:{x:100,y:100+nodes.length*90}};nodes.push(source)}
 edges=edges.filter(e=>e.source!==source!.id||(e.kind??'hint')!=='hint');
 if(puzzleId){let target=nodes.find(n=>n.type==='puzzle'&&n.entityId===puzzleId);if(!target){target={id:crypto.randomUUID(),projectId:project.id,type:'puzzle',entityId:puzzleId,gate:'ALL',position:{x:420,y:100+nodes.length*90}};nodes.push(target)}edges.push({id:crypto.randomUUID(),source:source.id,target:target.id,kind:'hint'})}
 return {...project,nodes,edges};
}
export const lockable=(prop:Prop)=>['safe','chest','box','fileBox','drawer','nightstand','cabinet','storageCabinet','wardrobe','door','secretDoor','hiddenEntrance','passage','corridor'].includes(prop.assetId);
