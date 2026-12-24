import {connectionKinds} from './map';
import type {Condition,Effect,FlowEdge,Project,Puzzle} from './types';

export type LogicIssue={level:'error'|'warning'|'suggestion';message:string;entityId?:string};
export type RelationKind=NonNullable<FlowEdge['kind']>;
export const relationNames:Record<RelationKind,string>={hint:'提供线索',prerequisite:'前置条件',trigger:'触发效果'};
export const hardRelation=(edge:FlowEdge)=>edge.kind==='prerequisite'||edge.kind==='trigger';

export function connect(project:Project,source:string,target:string,kind:RelationKind='hint'):{edge?:FlowEdge;error?:string}{
 if(source===target)return{error:'节点不能连接自身'};
 const start=project.nodes.find(n=>n.id===source),end=project.nodes.find(n=>n.id===target);
 if(!start||!end)return{error:'节点不存在'};
 if(project.edges.some(e=>e.source===source&&e.target===target&&(e.kind??'hint')===kind))return{error:'同类关系已经存在'};
 if(start.type==='end'||end.type==='start')return{error:'开始节点只能输出，结束节点只能输入'};
 if(kind!=='hint'){
  const seen=new Set<string>(),visit=(id:string):boolean=>{if(id===source)return true;if(seen.has(id))return false;seen.add(id);return project.edges.filter(e=>e.source===id&&hardRelation(e)).some(e=>visit(e.target))};
  if(visit(target))return{error:'这条强制关系会形成循环依赖'};
 }
 return{edge:{id:crypto.randomUUID(),source,target,kind}};
}
const refs=(c?:Condition):string[]=>!c?[]:c.type==='All'||c.type==='Any'?c.children.flatMap(refs):[c.targetId];
const leaves=(c?:Condition):Extract<Condition,{targetId:string}>[]=>!c?[]:c.type==='All'||c.type==='Any'?c.children.flatMap(leaves):[c];
export function conditionTargetOptions(p:Project,type:string){
 if(type==='PuzzleSolved')return p.puzzles.map(x=>({value:x.id,label:x.name}));
 if(type==='RoomVisited'||type==='RoomUnlocked')return p.rooms.map(x=>({value:x.id,label:x.name}));
 if(type==='StoryReached')return p.chapters.map(x=>({value:x.id,label:x.title}));
 const props=type==='ClueRead'?p.props.filter(x=>x.readable!==false&&['diary','letter','book','photo','map','note','codeCard'].includes(x.assetId)):type==='HasItem'?p.props.filter(x=>x.pickup):p.props;
 return props.map(x=>({value:x.id,label:x.name}));
}
const effectRefs=(e:Effect)=>'targetId'in e?[e.targetId]:[];
export function puzzleReferences(q:Puzzle,id:string){const cfg=q.answerConfig;return q.propId===id||refs(q.conditions).includes(id)||(q.effects??[]).some(e=>effectRefs(e).includes(id))||(cfg.type==='key'&&cfg.keyId===id)||(cfg.type==='items'&&cfg.itemIds.includes(id))||(cfg.type==='sequence'&&cfg.sequence.includes(id))||(cfg.type==='mechanism'&&cfg.mechanismIds.includes(id))}

export function puzzleIssues(p:Project,q:Puzzle):LogicIssue[]{const issues:LogicIssue[]=[],add=(message:string)=>issues.push({level:'error' as const,message,entityId:q.id});
 if(!q.name.trim())add('缺少谜题名称');
 if(!p.rooms.some(r=>r.id===q.roomId))add('所属房间不存在');
 if(q.propId&&!p.props.some(x=>x.id===q.propId))add('关联场景对象不存在');
 const cfg=q.answerConfig;
 if((cfg.type==='number'||cfg.type==='text')&&!cfg.answer)add('缺少正确答案');
 if(cfg.type==='number'&&(!/^\d+$/.test(cfg.answer)||cfg.length&&cfg.answer.length!==cfg.length))add('数字密码长度或格式不正确');
 if(cfg.type==='key'&&!p.props.some(x=>x.id===cfg.keyId&&(x.assetId==='key'||x.pickup)))add('所需钥匙或可拾取物品实例不存在');
 if(cfg.type==='items'&&(!cfg.itemIds.length||cfg.itemIds.some(id=>!p.props.some(x=>x.id===id))))add('组合物品引用无效');
 if(cfg.type==='sequence'&&(!cfg.sequence.length||cfg.sequence.some(id=>!p.props.some(x=>x.id===id))))add('顺序机关引用无效');
 if(cfg.type==='sequence'&&cfg.presentation==='cards'&&(!q.propId||cfg.options.length!==cfg.sequence.length||cfg.sequence.some(id=>!cfg.options.some(card=>card.id===id)||!p.props.some(x=>x.id===id&&x.parentId===q.propId))))add('展示板与事件卡片配置不一致');
 if(cfg.type==='mechanism'&&(!cfg.mechanismIds.length||cfg.mechanismIds.some(id=>!p.props.some(x=>x.id===id))))add('机关引用无效');
 if(!q.effects?.length&&!q.rewards.length)add('未配置完成效果');
 for(const condition of leaves(q.conditions))if(!conditionTargetOptions(p,condition.type).some(x=>x.value===condition.targetId))add(`条件目标不适用或引用失效：${condition.targetId}`);
 for(const effect of q.effects??[])for(const id of effectRefs(effect))if(![...p.props,...p.rooms,...p.chapters].some(x=>x.id===id))add(`效果引用失效：${id}`);
 return issues;
}

export function logicIssues(p:Project):LogicIssue[]{
 const issues=p.puzzles.flatMap(q=>puzzleIssues(p,q));
 if(!p.nodes.some(n=>n.type==='end')&&!p.puzzles.some(q=>q.effects?.some(e=>e.type==='CompleteGame')))issues.push({level:'error',message:'缺少通关目标'});
 for(const n of p.nodes){
  if(n.type==='puzzle'&&!p.puzzles.some(q=>q.id===n.entityId))issues.push({level:'error',message:'谜题节点引用失效',entityId:n.id});
  if((n.type==='interaction'||n.type==='explore')&&!p.props.some(x=>x.id===n.entityId))issues.push({level:'error',message:'交互节点引用失效',entityId:n.id});
  if(n.condition)for(const condition of leaves(n.condition))if(!conditionTargetOptions(p,condition.type).some(x=>x.value===condition.targetId))issues.push({level:'error',message:'节点条件目标不适用或引用失效',entityId:n.id});
  for(const effect of n.effects??[])for(const id of effectRefs(effect))if(![...p.props,...p.rooms,...p.chapters].some(x=>x.id===id))issues.push({level:'error',message:'节点效果目标失效',entityId:n.id});
 }
 for(const edge of p.edges){
  if(!p.nodes.some(n=>n.id===edge.source)||!p.nodes.some(n=>n.id===edge.target))issues.push({level:'error',message:'关系引用失效',entityId:edge.id});
  else if(hardRelation(edge)&&connect({...p,edges:p.edges.filter(e=>e.id!==edge.id)},edge.source,edge.target,edge.kind).error)issues.push({level:'error',message:'强制关系形成循环或方向无效',entityId:edge.id});
 }
 for(const q of p.puzzles)if(q.answerConfig.type==='key'){
  const keyId=q.answerConfig.keyId,key=p.props.find(x=>x.id===keyId);
  if(key&&key.parentId===q.propId&&key.placementType==='inside')issues.push({level:'error',message:'唯一钥匙位于需要它解锁的容器内',entityId:q.id});
  else if(key?.parentId&&key.placementType==='inside'){
   const parent=p.props.find(x=>x.id===key.parentId);
   if(parent?.initialState==='锁定'&&!p.puzzles.some(x=>x.propId===parent.id))issues.push({level:'warning',message:'必要钥匙位于锁定且没有解锁规则的容器内',entityId:key.id});
  }
 }
 const seen=new Set(p.entryRoomId?[p.entryRoomId]:[]),links=p.props.filter(x=>connectionKinds.includes(x.assetId as (typeof connectionKinds)[number])&&x.targetRoomId);
 let changed=true;while(changed){changed=false;for(const link of links){if(seen.has(link.roomId)&&!seen.has(link.targetRoomId!)){seen.add(link.targetRoomId!);changed=true}if(link.bidirectional!==false&&seen.has(link.targetRoomId!)&&!seen.has(link.roomId)){seen.add(link.roomId);changed=true}}}
 for(const room of p.rooms)if(!seen.has(room.id))issues.push({level:'warning',message:`房间「${room.name}」无法从入口到达`,entityId:room.id});
 if(!issues.length)issues.push({level:'suggestion',message:'未发现基础逻辑问题；仍建议进入玩家测试验证空间可通行性'});
 return issues;
}
