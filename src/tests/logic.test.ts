import {expect,it} from 'vitest';
import {createProject,duplicateProject} from '../domain/projects';
import {connect,logicIssues} from '../domain/logic';
import {conditionMet,initialRun,step as dispatchStep,advanceActions,type PlayEvent} from '../domain/puzzleEngine';
import {objectCapabilities} from '../domain/interactionCapabilities';
import {configureButtonTarget,configureLock,linkClue,lockPuzzle} from '../domain/simpleMechanism';

it('示例从两条线索到结局由项目定义驱动，运行不污染设计数据',()=>{
 const project=createProject(true),before=JSON.stringify(project),byName=(name:string)=>project.props.find(x=>x.name===name)!;
 let state=initialRun(project);const act=(event:PlayEvent)=>{const result=step(project,state,event);expect(result.ok,result.reason).toBe(true);state=result.state;return result};
 const diary=project.props.find(x=>x.assetId==='diary')!,painting=project.props.find(x=>x.assetId==='painting')!,safe=project.props.find(x=>x.assetId==='safe')!,door=byName('隐藏暗门'),key=byName('暗门钥匙'),cabinet=project.props.find(x=>x.assetId==='cabinet')!,box=project.props.find(x=>x.assetId==='fileBox')!,chest=project.props.find(x=>x.assetId==='chest')!;
 const num=project.puzzles.find(x=>x.answerConfig.type==='number')!,text=project.puzzles.find(x=>x.answerConfig.type==='text')!,combo=project.puzzles.find(x=>x.answerConfig.type==='items')!;
 expect(step(project,state,{type:'SubmitAnswer',puzzleId:num.id,answer:'716'}).ok).toBe(false);
 act({type:'ReadClue',targetId:diary.id});act({type:'Interact',targetId:painting.id});act({type:'SubmitAnswer',puzzleId:num.id,answer:'0716'});
 expect(state.unlockedIds).toContain(safe.id);expect(state.inventoryIds).not.toContain(key.id);
 act({type:'OpenContainer',targetId:safe.id});act({type:'PickUpItem',targetId:key.id});
 const wrongKey=byName('铜钥匙').id;const wrong=step(project,{...state,inventoryIds:[...state.inventoryIds,wrongKey]},{type:'UseItem',targetId:door.id,itemId:wrongKey});expect(wrong.ok).toBe(false);expect(wrong.state.unlockedIds).not.toContain(door.id);
 act({type:'UseItem',targetId:door.id,itemId:key.id});act({type:'OpenContainer',targetId:door.id});act({type:'EnterRoom',targetId:project.rooms[1].id});
 act({type:'OpenContainer',targetId:cabinet.id});act({type:'SubmitAnswer',puzzleId:text.id,answer:'orion'});act({type:'OpenContainer',targetId:box.id});
 for(const name of ['红色按钮','蓝色按钮','绿色按钮'])act({type:'ActivateMechanism',targetId:byName(name).id});
 expect(state.unlockedRoomIds).toContain(project.rooms[2].id);act({type:'EnterRoom',targetId:project.rooms[2].id});
 act({type:'OpenContainer',targetId:chest.id});act({type:'PickUpItem',targetId:byName('实验记录碎片').id});act({type:'PickUpItem',targetId:byName('实验芯片').id});
 act({type:'CombineItems',puzzleId:combo.id,itemIds:[byName('实验记录碎片').id,byName('实验芯片').id]});
 expect(state.completed).toBe(true);expect(state.inventoryIds).not.toContain(byName('实验芯片').id);expect(JSON.stringify(project)).toBe(before);
 const repeat=step(project,state,{type:'CombineItems',puzzleId:combo.id,itemIds:[]});expect(repeat.ok).toBe(false);
 expect(initialRun(project).completed).toBe(false);
});

it('AND/OR 条件、循环与钥匙死锁检查',()=>{
 const project=createProject(true),state=initialRun(project),a=project.props[0].id,b=project.props[1].id;
 expect(conditionMet({type:'All',children:[{type:'HasItem',targetId:a},{type:'HasItem',targetId:b}]},state)).toBe(false);
 expect(conditionMet({type:'Any',children:[{type:'HasItem',targetId:a},{type:'RoomVisited',targetId:project.rooms[0].id}]},state)).toBe(true);
 expect(connect(project,project.nodes[9].id,project.nodes[0].id).error).toBeTruthy();
 const forced={...project,edges:[...project.edges,{id:'forced',source:project.nodes[3].id,target:project.nodes[4].id,kind:'prerequisite' as const}]};
 expect(connect(forced,project.nodes[4].id,project.nodes[3].id,'prerequisite').error).toContain('循环');
 const keyPuzzle=project.puzzles.find(x=>x.answerConfig.type==='key')!;const keyId=keyPuzzle.answerConfig.type==='key'?keyPuzzle.answerConfig.keyId:'';
 const altered={...project,props:project.props.map(x=>x.id===keyId?{...x,parentId:keyPuzzle.propId,placementType:'inside' as const}:x)};
 expect(logicIssues(altered).some(x=>x.message.includes('唯一钥匙'))).toBe(true);
});
it('示例逻辑无基础错误，复制项目后钥匙与机关引用仍指向新实例',()=>{
 const project=createProject(true);expect(logicIssues(project).filter(x=>x.level==='error')).toEqual([]);
 const copy=duplicateProject(project),key=copy.puzzles.find(x=>x.answerConfig.type==='key')!,cfg=key.answerConfig;
 expect(cfg.type).toBe('key');if(cfg.type==='key')expect(copy.props.some(x=>x.id===cfg.keyId&&x.assetId==='key')).toBe(true);
 const mechanism=copy.puzzles.find(x=>x.answerConfig.type==='mechanism')!.answerConfig;
 if(mechanism.type==='mechanism')expect(mechanism.mechanismIds.every(id=>copy.props.some(x=>x.id===id))).toBe(true);
});

it('提示关系允许任意探索顺序和直接尝试密码；显式前置条件才阻止',()=>{
 const project=createProject(true),safe=project.props.find(x=>x.assetId==='safe')!,diary=project.props.find(x=>x.assetId==='diary')!,painting=project.props.find(x=>x.assetId==='painting')!,q=project.puzzles.find(x=>x.propId===safe.id)!;
 const initial=initialRun(project);
 expect(project.edges.filter(e=>e.target===project.nodes.find(n=>n.entityId===q.id)?.id).every(e=>e.kind==='hint')).toBe(true);
 expect(step(project,initial,{type:'SubmitAnswer',puzzleId:q.id,answer:'0716'}).state.unlockedIds).toContain(safe.id);
 const paintingFirst=step(project,initial,{type:'Interact',targetId:painting.id});expect(paintingFirst.ok).toBe(true);
 expect(step(project,paintingFirst.state,{type:'ReadClue',targetId:diary.id}).ok).toBe(true);
 const diaryFirst=step(project,initial,{type:'ReadClue',targetId:diary.id});expect(diaryFirst.ok).toBe(true);
 expect(step(project,diaryFirst.state,{type:'Interact',targetId:painting.id}).ok).toBe(true);
 const gated={...project,puzzles:project.puzzles.map(x=>x.id===q.id?{...x,conditions:{type:'ClueRead' as const,targetId:diary.id}}:x)};
 expect(step(gated,initial,{type:'SubmitAnswer',puzzleId:q.id,answer:'0716'}).ok).toBe(false);
 expect(step(gated,diaryFirst.state,{type:'SubmitAnswer',puzzleId:q.id,answer:'0716'}).ok).toBe(true);
 const forcedEdge={id:'hard',source:project.nodes.find(n=>n.entityId===diary.id)!.id,target:project.nodes.find(n=>n.entityId===q.id)!.id,kind:'prerequisite' as const};
 expect(step({...project,edges:[...project.edges,forcedEdge]},initial,{type:'SubmitAnswer',puzzleId:q.id,answer:'0716'}).ok).toBe(false);
});

it('空间属性面板的简单机关写入谜题模型，线索只产生提示关系',()=>{
 let project=createProject(true);const key=project.props.find(x=>x.name==='暗门钥匙')!,button=project.props.find(x=>x.name==='红色按钮')!,safe=project.props.find(x=>x.assetId==='safe')!,diary=project.props.find(x=>x.assetId==='diary')!;
 project=configureLock(project,safe.id,'key');expect(lockPuzzle(project,safe.id)?.answerConfig.type).toBe('key');
 const q=lockPuzzle(project,safe.id)!;project={...project,puzzles:project.puzzles.map(x=>x.id===q.id?{...x,answerConfig:{type:'key' as const,keyId:key.id}}:x)};
 expect(project.props.find(x=>x.id===safe.id)?.initialState).toBe('锁定');
 project=configureButtonTarget(project,button.id,safe.id);expect(project.puzzles.some(x=>x.propId===button.id&&x.effects?.some(e=>e.type==='UnlockObject'&&e.targetId===safe.id))).toBe(true);
 project=linkClue(project,diary.id,q.id);expect(project.edges.some(e=>e.kind==='hint'&&project.nodes.find(n=>n.id===e.source)?.entityId===diary.id&&project.nodes.find(n=>n.id===e.target)?.entityId===q.id)).toBe(true);
 expect(connect(project,project.nodes.find(n=>n.entityId===diary.id)!.id,project.nodes.find(n=>n.entityId===q.id)!.id,'hint').error).toBeTruthy();
});

it('对象能力根据类型和状态返回合法行为，规则引擎拒绝无关操作',()=>{
 const project=createProject(true),state=initialRun(project),diary=project.props.find(x=>x.assetId==='diary')!,safe=project.props.find(x=>x.assetId==='safe')!,button=project.props.find(x=>x.name==='红色按钮')!;
 const names=(id:string)=>objectCapabilities(project,state,project.props.find(x=>x.id===id)!).map(x=>x.action);
 expect(names(diary.id)).toContain('ReadClue');expect(names(diary.id)).not.toContain('OpenContainer');
 expect(names(button.id)).toContain('ActivateMechanism');expect(names(button.id)).not.toContain('ReadClue');
 expect(objectCapabilities(project,state,safe).find(x=>x.action==='OpenContainer')?.enabled).toBe(false);
 expect(objectCapabilities(project,state,safe).find(x=>x.action==='SubmitAnswer')?.enabled).toBe(true);
 expect(step(project,state,{type:'OpenContainer',targetId:diary.id}).ok).toBe(false);
 expect(step(project,state,{type:'ReadClue',targetId:button.id}).ok).toBe(false);
});

it('只有触发效果关系执行节点效果，普通提示关系不执行',()=>{
 const project=createProject(true),diary=project.props.find(x=>x.assetId==='diary')!,safe=project.props.find(x=>x.assetId==='safe')!,source=project.nodes.find(n=>n.entityId===diary.id)!;
 const action={id:'effect-node',projectId:project.id,type:'action' as const,gate:'ALL' as const,position:{x:600,y:120},effects:[{type:'UnlockObject' as const,targetId:safe.id}]};
 const base={...project,nodes:[...project.nodes,action]};
 const hint={...base,edges:[...base.edges,{id:'hint-test',source:source.id,target:action.id,kind:'hint' as const}]};
 const fired={...base,edges:[...base.edges,{id:'trigger-test',source:source.id,target:action.id,kind:'trigger' as const}]};
 expect(step(hint,initialRun(hint),{type:'ReadClue',targetId:diary.id}).state.unlockedIds).not.toContain(safe.id);
 expect(step(fired,initialRun(fired),{type:'ReadClue',targetId:diary.id}).state.unlockedIds).toContain(safe.id);
});

it('逻辑检查定位错误条件、不可达房间和失效机关效果',()=>{
 const project=createProject(true),safe=project.props.find(x=>x.assetId==='safe')!,q=project.puzzles.find(x=>x.propId===safe.id)!;
 const invalid={...project,puzzles:project.puzzles.map(x=>x.id===q.id?{...x,conditions:{type:'ClueRead' as const,targetId:project.rooms[0].id},effects:[{type:'UnlockObject' as const,targetId:'missing-object'}]}:x),props:project.props.map(x=>x.assetId==='passage'?{...x,targetRoomId:undefined}:x)};
 const issues=logicIssues(invalid);
 expect(issues.some(x=>x.entityId===q.id&&x.message.includes('条件目标'))).toBe(true);
 expect(issues.some(x=>x.entityId===q.id&&x.message.includes('效果引用'))).toBe(true);
 expect(issues.some(x=>x.entityId===project.rooms[2].id&&x.message.includes('无法从入口到达'))).toBe(true);
});

// These legacy scenarios assert the settled interaction result. Lifecycle timing is tested separately.
function step(...args:Parameters<typeof dispatchStep>){const result=dispatchStep(...args);for(let i=0;i<240&&result.state.pendingActions?.length;i++)result.state=advanceActions(args[0],result.state,50,args[3]);return result}
