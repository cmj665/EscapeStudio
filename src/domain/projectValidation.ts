import type {Condition, Effect, Project} from './types';
import {analyzeReachability} from './reachability';
import {validateSettings} from './projects';
import {puzzleIssues, logicIssues} from './logic';
import {openingError} from '../features/scene3d/sceneMath';
import {connectionKinds,origin} from './map';
import {hiddenDoorIssues,panelHit,pointHitsPose,usesCover} from './hiddenDoor';
import {initialRun} from './puzzleEngine';
import {motionPathError} from './motion';
import {resetEffectError} from './mechanismReset';
import {corridors} from './corridors';
import {playerCanStand, playerPosition} from './playerRuntime';

export type Severity = 'ERROR'|'WARNING'|'INFO';
export type Category = '基础信息'|'空间结构'|'对象引用'|'谜题逻辑'|'机关配置';
export interface ValidationIssue {
  id:string; rule:string; severity:Severity; category:Category; title:string;
  reason:string; suggestion:string; roomId?:string; propId?:string; puzzleId?:string;
  nodeId?:string; field?:string; evidence?:string[];
}
type Context = Pick<ValidationIssue,'roomId'|'propId'|'puzzleId'|'nodeId'|'field'|'evidence'>;
export function validateProject(project:Project) {
  const issues:ValidationIssue[]=[];
  let checks=0, passed=0;
  const check=(rule:string,category:Category,severity:Severity,title:string,reason:string|undefined,suggestion:string,context:Context={})=>{
    checks++;
    if(!reason){passed++;return;}
    issues.push({id:[rule,context.roomId,context.propId,context.puzzleId,context.nodeId,context.field,issues.length].join(':'),rule,category,severity,title,reason,suggestion,...context});
  };
  const propIds=new Set(project.props.map(p=>p.id)), roomIds=new Set(project.rooms.map(r=>r.id));
  const puzzleIds=new Set(project.puzzles.map(p=>p.id)), nodeIds=new Set(project.nodes.map(n=>n.id));
  const state=initialRun(project);
  const settingErrors=validateSettings(project);
  for(const [field,reason] of Object.entries(settingErrors)) check('settings','基础信息','INFO','完善基本信息',reason,'在基本设置中补全对应字段',{field});
  check('background','基础信息','INFO','补充故事背景',!project.settings.background.trim()?'故事背景尚未填写':undefined,'补充故事背景',{field:'background'});
  check('duration','基础信息','INFO','预计时长',project.settings.duration<=0?'预计游玩时长未设置':undefined,'填写预计时长',{field:'duration'});
  const entry=project.entryRoomId??project.rooms[0]?.id;
  check('entry','基础信息','ERROR','初始房间无效',!entry||!roomIds.has(entry)?'没有有效的玩家入口房间':undefined,'选择有效入口房间',{field:'entryRoomId'});
  const mandatoryRooms=new Set(project.puzzles.map(q=>q.roomId));
  const geometric=new Set(entry?[entry]:[]);
  for(let i=0;i<project.rooms.length;i++)for(const p of project.props.filter(p=>p.targetRoomId&&connectionKinds.includes(p.assetId as typeof connectionKinds[number]))) {
    if(geometric.has(p.roomId))geometric.add(p.targetRoomId!);
    if(p.bidirectional!==false&&geometric.has(p.targetRoomId!))geometric.add(p.roomId);
  }
  const seenRooms=new Set<string>();
  for(const room of project.rooms){
    const ctx={roomId:room.id};
    check('room-id','空间结构','ERROR','重复房间ID',seenRooms.has(room.id)?'房间 ID 重复':undefined,'核对房间实例',ctx);seenRooms.add(room.id);
    const valid=[room.width,room.depth,room.height].every(n=>Number.isFinite(n)&&n>0);
    check('room-size','空间结构','ERROR','房间尺寸无效',valid?undefined:'尺寸必须为有限正数','修正房间尺寸',ctx);
    const spawn=room.spawn;
    const spawnValid=valid&&[spawn.x,spawn.y,spawn.z,spawn.yaw].every(Number.isFinite)&&spawn.x>=.24&&spawn.z>=.24&&spawn.x<=room.width-.24&&spawn.z<=room.depth-.24;
    check('spawn','空间结构','ERROR','出生点越界',spawnValid?undefined:'出生点不在有效房间空间内','调整出生点',{...ctx,field:'spawn'});
    if(spawnValid)check('spawn-collision','空间结构','WARNING','出生点可能被遮挡',playerCanStand(project,state,room,playerPosition(room))?undefined:'包围盒检测发现出生点与物体重叠','检查实际空间并移动出生点',{...ctx,field:'spawn'});
    check('isolated','空间结构','WARNING','房间缺少连接',geometric.has(room.id)?undefined:mandatoryRooms.has(room.id)?'包含谜题的房间从入口几何不可达':'房间没有从入口可达的几何连接','检查门体及通道连接',ctx);
  }
  const checkEffect=(effect:Effect,ctx:Context,reset=false)=>{
    if('targetId'in effect){
      const id=effect.targetId;
      const valid=effect.type==='UnlockRoom'?roomIds.has(id):effect.type==='AdvanceStory'?project.chapters.some(c=>c.id===id):propIds.has(id);
      check('effect-reference','机关配置','ERROR','动作目标失效',valid?undefined:'目标实例不存在：'+id,'重新选择合法动作目标',ctx);
      if(valid&&reset)check('reset-effect','机关配置','ERROR','复位动作不合法',resetEffectError(project,effect),'调整复位动作列表',ctx);
      if(valid&&['OpenObject','CloseObject','MoveObject'].includes(effect.type)) {
        const p=project.props.find(p=>p.id===id)!;
        check('effect-capability','机关配置','WARNING','动作与对象能力可能不匹配',
          effect.type==='MoveObject'?(p.parentId||p.targetRoomId?'运动目标为子对象或入口':undefined):
          resetEffectError(project,effect),'核对动作与对象属性',ctx);
      }
    }
    if(effect.type==='MoveObject')check('effect-pose','机关配置','ERROR','动作姿态无效',[...Object.values(effect.position),effect.yaw??0].every(Number.isFinite)?undefined:'移动坐标或角度无效','修正动作目标姿态',ctx);
    if(effect.timing)check('timing','机关配置','ERROR','动作计时无效',[effect.timing.delayMs,effect.timing.durationMs].every(n=>Number.isFinite(n)&&n>=0)?undefined:'时长或延迟必须为非负有限数值','修正动作计时',ctx);
  };
  const seen=new Set<string>();
  for(const p of project.props){
    const ctx={propId:p.id,roomId:roomIds.has(p.roomId)?p.roomId:undefined};
    check('duplicate','对象引用','ERROR','重复实例ID',seen.has(p.id)?'重复使用实例 ID '+p.id:undefined,'核对重复对象实例',ctx); seen.add(p.id);
    check('asset','对象引用','ERROR','素材引用失效',project.assets.some(a=>a.id===p.assetId)?undefined:'素材不存在：'+p.assetId,'重新选择有效素材',ctx);
    check('room-ref','对象引用','ERROR','所属房间不存在',roomIds.has(p.roomId)?undefined:'房间引用失效：'+p.roomId,'重新分配所属房间',ctx);
    check('target-room','空间结构','ERROR','通道目标房间失效',p.targetRoomId&&(!roomIds.has(p.targetRoomId)||p.targetRoomId===p.roomId)?'目标房间不存在或与源房间相同':undefined,'重新选择目标房间',{...ctx,field:'targetRoomId'});
    const lineage=new Set([p.id]); let parent=p.parentId; let hierarchyError:string|undefined;
    while(parent){
      if(lineage.has(parent)){hierarchyError='容器父子关系存在循环：'+[...lineage,parent].join(' → '); break;}
      lineage.add(parent);
      const obj=project.props.find(x=>x.id===parent);
      if(!obj||obj.roomId!==p.roomId){hierarchyError='父对象不存在或不在同一房间';break;}
      parent=obj.parentId;
    }
    check('hierarchy','对象引用','ERROR','容器层级异常',hierarchyError,'修正父对象引用',{...ctx,field:'parentId'});
    if(p.parentId&&p.placementType==='inside'){
      const slot=project.props.find(x=>x.id===p.parentId)?.storageSlots?.find(s=>s.id===p.slotId);
      check('slot','对象引用','ERROR','容器槽位异常',!slot?'槽位引用不存在':project.props.filter(x=>x.parentId===p.parentId&&x.slotId===p.slotId).length>slot.capacity?'槽位超过容量':undefined,'调整容器槽位及容量',ctx);
    }
    for(const field of ['coveredPropId','containedInPropId','controlsPropId','unlocksPropId','supportPropId'] as const)check('object-ref','对象引用','ERROR','对象关联失效',p[field]&&!propIds.has(p[field]!)?'引用对象不存在：'+p[field]:undefined,'修正关联对象',{...ctx,field});
    if(p.puzzleId)check('puzzle-ref','对象引用','ERROR','谜题引用失效',puzzleIds.has(p.puzzleId)?undefined:'关联谜题不存在','重新绑定谜题',ctx);
    const room=project.rooms.find(r=>r.id===p.roomId);
    if(room&&connectionKinds.includes(p.assetId as typeof connectionKinds[number])) {
      check('wall','空间结构','WARNING','门洞安装冲突',openingError(project,p),'检查墙面绑定、门洞位置及尺寸',ctx);
      check('connection','空间结构','WARNING','入口缺少目的地',p.targetRoomId?undefined:'门或通道没有目标房间','核对连接用途和目标房间',ctx);
    }
    const finite=[...Object.values(p.transform.position),...Object.values(p.transform.scale),p.transform.yaw,...Object.values(p.bounds),p.transform.pitch??0,p.transform.roll??0].every(Number.isFinite)&&[...Object.values(p.transform.scale),...Object.values(p.bounds)].every(n=>n>0);
    check('pose-a','对象引用','ERROR','初始姿态无效',finite?undefined:'姿态包含无效数值','修正初始姿态',ctx);
    if(p.motion){
      const m=p.motion, valid=[...Object.values(m.target.position),m.target.yaw,m.durationMs].every(Number.isFinite)&&m.durationMs>=0;
      check('pose-b','机关配置','ERROR','目标姿态无效',valid?undefined:'目标姿态或时长无效','修正 B 姿态',ctx);
      const target=m.trigger.sourceId;
      check('trigger','机关配置','ERROR','触发器引用失效',m.trigger.type!=='direct'&&(!target||!(m.trigger.type==='puzzle'?puzzleIds:propIds).has(target))?'触发源不存在':'','重新选择触发源',ctx);
      if(valid&&room&&!hierarchyError&&Math.hypot(m.target.position.x-p.transform.position.x,m.target.position.y-p.transform.position.y,m.target.position.z-p.transform.position.z)<1000&&Math.abs(m.target.yaw-p.transform.yaw)<36000)check('motion-path','机关配置','WARNING','家具运动可能受阻',motionPathError(project,state,p,m.target),'检查 B 姿态和运动路径',ctx);
    }
    if(p.reveal&&room){
      const cover=project.props.find(x=>x.id===p.reveal?.coverId);
      if(usesCover(p)&&cover)check('cover-structure','机关配置','ERROR','遮挡实例关系非法',cover.id===p.id||cover.parentId||cover.roomId!==p.roomId||cover.reveal||cover.targetRoomId?'遮挡物必须为同房间真实根家具，且不能形成入口循环':undefined,'重新选择遮挡实例',ctx);
      check('reveal-timing','机关配置','ERROR','显现时长无效',!Number.isFinite(p.reveal.durationMs)||p.reveal.durationMs<0?'显现时长必须为非负有限数值':undefined,'修改显现时间',ctx);
      const path=corridors(project).find(c=>c.id===p.id);
      if(path){
        const at=origin(room);
        const blocked=Array.from({length:25},(_,i)=>i/24).some(t=>{
          const point={x:path.from.x+(path.to.x-path.from.x)*t,y:1.65,z:path.from.z+(path.to.z-path.from.z)*t};
          if(!usesCover(p))return panelHit(project,p,1,point);
          if(!cover?.motion)return false;
          return pointHitsPose(cover.motion.target,cover.bounds.width*cover.transform.scale.x,cover.bounds.depth*cover.transform.scale.z,{...point,x:point.x-at.x,z:point.z-at.z});
        });
        check('cover-corridor','空间结构','WARNING','暗门目标姿态可能阻挡通道',blocked?'B 姿态与通道中心采样点发生近似碰撞':undefined,'调整 B 姿态并进行真实步行测试',ctx);
      }
      check('cover-ref','机关配置','ERROR','遮挡物引用失效',['bookcase','custom'].includes(p.reveal.mode??'')&&(!p.reveal.coverId||!propIds.has(p.reveal.coverId))?'暗门没有有效遮挡实例':undefined,'重新关联遮挡物',ctx);
      for(const reason of hiddenDoorIssues(project,p))check('hidden-pose','机关配置','WARNING','暗门姿态或遮挡异常',reason,'检查 A/B 姿态及通行空间',ctx);
    }
    if(p.reset&&p.reset.mode!=='once'){
      check('reset-risk','机关配置','WARNING','复位路径需要验证','复位可能关闭后续通行路径，实际安全取决于玩家位置及门状态','在玩家测试验证复位和替代出口',ctx);
      if(p.reset.mode==='auto')check('reset-delay','机关配置','ERROR','自动复位计时无效',p.reset.delayMs!==undefined&&(!Number.isFinite(p.reset.delayMs)||p.reset.delayMs<0)?'等待时间非法':undefined,'修正等待时间',ctx);
      for(const [index,effect] of (p.reset.effects??[]).entries())checkEffect(effect,{...ctx,field:'reset.effects.'+index},true);
    }
  }
  for(const q of project.puzzles){
    const ctx={puzzleId:q.id,roomId:q.roomId,propId:q.propId};
    for(const issue of puzzleIssues(project,q))check('puzzle-config','谜题逻辑',issue.message==='缺少谜题名称'||issue.message==='未配置完成效果'?'WARNING':'ERROR','谜题配置异常',issue.message,'检查谜题配置',ctx);
    for(const [index,e] of (q.effects??[]).entries())checkEffect(e,{...ctx,field:'effects.'+index});
    for(const r of q.rewards)check('reward-ref','谜题逻辑','ERROR','奖励引用失效',(r.type==='item'?propIds.has(r.targetId):r.type==='room'?roomIds.has(r.targetId):project.chapters.some(c=>c.id===r.targetId))?undefined:'奖励目标不存在','重新选择奖励',ctx);
  }
  for(const n of project.nodes){
    const typeMap={room:project.rooms,chapter:project.chapters,puzzle:project.puzzles,interaction:project.props,explore:project.props};
    const targets=typeMap[n.type as keyof typeof typeMap];
    if(targets)check('node-entity','谜题逻辑','ERROR','节点引用失效',!targets.some(x=>x.id===n.entityId)?'节点关联实体不存在':undefined,'重新绑定节点',{nodeId:n.id});
    for(const [index,e] of (n.effects??[]).entries())checkEffect(e,{nodeId:n.id,field:'effects.'+index});
  }
  for(const issue of logicIssues(project).filter(i=>i.entityId&&nodeIds.has(i.entityId)||i.message==='关系引用失效')){
    const edge=project.edges.find(e=>e.id===issue.entityId);
    check('flow-ref','谜题逻辑','ERROR','关系配置异常',issue.message,'修正关系节点或引用',{nodeId:edge?.target??issue.entityId});
  }
  const hasGoal=project.nodes.some(n=>n.type==='end'||n.effects?.some(e=>e.type==='CompleteGame'))||project.puzzles.some(q=>q.effects?.some(e=>e.type==='CompleteGame'));
  check('goal','谜题逻辑','ERROR','缺少通关条件',hasGoal?undefined:'未配置通关效果或结束节点','在谜题管理中添加完成通关效果',{});
  const reachability=analyzeReachability(project);
  const unresolved=project.puzzles.filter(q=>!reachability.puzzles.includes(q.id));
  const status=reachability.status;
  if(hasGoal)check('goal-reachability','谜题逻辑',status==='unreachable'?'ERROR':'WARNING','通关条件未能推导',status==='reachable'?undefined:status==='unknown'?'动态状态或分析预算限制，当前无法确定通关':'初始正向事实推导达到稳定状态，仍没有通关效果','检查下列未满足谜题及入口条件',{evidence:unresolved.map(q=>q.name)});
  const blockedIds=new Set(unresolved.map(q=>q.id));
  const conditionDeps=(condition?:Condition):string[]=>{
    if(!condition)return [];
    if(condition.type==='All'||condition.type==='Any')return condition.children.flatMap(conditionDeps);
    return condition.type==='PuzzleSolved'?[condition.targetId]:[];
  };
  const predecessors=(id:string)=>{
    const q=project.puzzles.find(q=>q.id===id);
    const node=project.nodes.find(n=>n.type==='puzzle'&&n.entityId===id);
    return [...conditionDeps(q?.conditions),...project.edges.filter(e=>e.kind==='prerequisite'&&e.target===node?.id).flatMap(e=>{
      const source=project.nodes.find(n=>n.id===e.source);
      return source?.type==='puzzle'&&source.entityId?[source.entityId]:[];
    })].filter(id=>blockedIds.has(id));
  };
  const dependencyPath=(start:string):string[]|undefined=>{
    const visited=new Set<string>();
    const visit=(id:string,path:string[]):string[]|undefined=>{
      if(visited.has(id))return;
      visited.add(id);
      for(const previous of predecessors(id)){
        if(previous===start)return [...path,start];
        if(!path.includes(previous)){const cycle=visit(previous,[...path,previous]);if(cycle)return cycle;}
      }
    };
    return visit(start,[start]);
  };
  for(const q of unresolved){
    const ctx={puzzleId:q.id,roomId:q.roomId,propId:q.propId};
    const path=dependencyPath(q.id);
    if(path)check('blocked-cycle','谜题逻辑','WARNING','无法启动的循环依赖','循环中的前置谜题均未能从初始状态推导','提供有效的初始触发或合法 OR 替代路径',{...ctx,evidence:path});
    const cfg=q.answerConfig;
    const required=cfg.type==='key'?[cfg.keyId]:cfg.type==='items'?cfg.itemIds:[];
    const lacking=required.filter(id=>!reachability.items.includes(id));
    const switches=cfg.type==='mechanism'?cfg.mechanismIds:cfg.type==='sequence'?cfg.sequence:[];
    const unavailable=switches.filter(id=>!reachability.activated.includes(id));
    const key=cfg.type==='key'?project.props.find(p=>p.id===cfg.keyId):undefined;
    const roomMissing=!reachability.rooms.includes(q.roomId);
    const missingNames=(ids:string[])=>ids.map(id=>project.props.find(p=>p.id===id)?.name??id).join('、');
    const reason=lacking.length?'必要道具未获得：'+missingNames(lacking):unavailable.length?'机关尚无法触发：'+missingNames(unavailable):roomMissing?'谜题所在房间尚不可达':'初始事实推导未满足该谜题的前置或关联对象条件';
    check('puzzle-reachability','谜题逻辑','WARNING',key&&lacking.length&&key.parentId===q.propId?'钥匙自锁':path?'谜题依赖未满足':'谜题未能推导',reason,'检查获取途径、前置条件及替代路径',{...ctx,evidence:[...lacking,...unavailable,...predecessors(q.id)]});
  }
  for(const risk of reachability.risks)check('dynamic-risk','机关配置','WARNING','动态运行风险',risk,'使用真实玩家测试验证');
  return {issues,checks,passed,reachability};
}






