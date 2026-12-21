import {it,expect} from 'vitest';
import {createProject} from '../domain/projects';
import {advanceActions,initialRun,step} from '../domain/puzzleEngine';
it('并行组完成后开始下一组，运行队列不写入项目',()=>{
 const p=createProject(true),q=p.puzzles.find(x=>x.answerConfig.type==='number')!,target=q.propId!;
 q.effects=[{type:'UnlockObject',targetId:target,timing:{mode:'after',delayMs:100,durationMs:500}},{type:'RevealObject',targetId:target,timing:{mode:'parallel',delayMs:200,durationMs:600}},{type:'OpenObject',targetId:target,timing:{mode:'after',delayMs:0,durationMs:0}}];
 const original=structuredClone(p),s=step(p,initialRun(p),{type:'SubmitAnswer',puzzleId:q.id,answer:'0716'}).state;
 expect(s.pendingActions?.map(a=>a.at)).toEqual([100,200,800]);
 const first=advanceActions(p,s,100);expect(first.unlockedIds).toContain(target);expect(first.openedIds).not.toContain(target);
 const running=advanceActions(p,first,700);expect(running.openedIds).not.toContain(target);const done=advanceActions(p,advanceActions(p,running,600),50);expect(done.openedIds).toContain(target);expect(p).toEqual(original);
});
it('动作失败后中止同批后续效果',()=>{
 const p=createProject(true),s=initialRun(p);s.pendingActions=[{effect:{type:'OpenObject',targetId:'missing'},at:0,batch:'a'},{effect:{type:'CompleteGame'},at:100,batch:'a'}];
 const next=advanceActions(p,s,100);expect(next.completed).toBe(false);expect(next.pendingActions).toEqual([]);expect(next.log.at(-1)?.event).toBe('ActionFailed');
});
it('家具未到B姿态时后续动作保持等待，实际到位后推进',()=>{
 const p=createProject(true),s=initialRun(p),desk=p.props.find(x=>x.assetId==='desk')!;
 const end={...desk.transform.position,x:desk.transform.position.x+.2};
 s.pendingActions=[{id:'move',batch:'b',group:0,at:0,status:'PENDING',effect:{type:'MoveObject',targetId:desk.id,position:end,timing:{mode:'after',delayMs:0,durationMs:1000}}},{id:'unlock',batch:'b',group:1,at:0,status:'PENDING',effect:{type:'UnlockObject',targetId:desk.id,timing:{mode:'after',delayMs:0,durationMs:0}}}];
 const mid=advanceActions(p,s,500);expect(mid.actionLifecycle?.move).toBe('RUNNING');expect(mid.unlockedIds).not.toContain(desk.id);
 const done=advanceActions(p,mid,1000);expect(done.positions[desk.id]).toEqual(end);expect(done.actionLifecycle?.move).toBe('COMPLETED');
 expect(advanceActions(p,done,1).unlockedIds).toContain(desk.id);
});
it('门扇未到目标角度与暗门未显现完毕时不执行后续动作',()=>{
 const p=createProject(true),s=initialRun(p),door=p.props.find(x=>x.assetId==='secretDoor')!;
 s.unlockedIds.push(door.id);s.hiddenOverrides[door.id]=false;s.openedIds=s.openedIds.filter(id=>id!==door.id);s.doorProgress={[door.id]:0};
 s.pendingActions=[{id:'door',batch:'d',group:0,at:0,status:'PENDING',effect:{type:'OpenObject',targetId:door.id,timing:{mode:'after',delayMs:0,durationMs:1000}}},{id:'after',batch:'d',group:1,at:0,status:'PENDING',effect:{type:'UnlockRoom',targetId:door.targetRoomId!,timing:{mode:'after',delayMs:0,durationMs:0}}}];
 const mid=advanceActions(p,s,500);expect(mid.doorProgress?.[door.id]).toBe(0);expect(mid.unlockedRoomIds).not.toContain(door.targetRoomId);
 const end=advanceActions(p,mid,1000);expect(end.doorProgress?.[door.id]).toBe(1);expect(end.openedIds).toContain(door.id);expect(end.unlockedRoomIds).not.toContain(door.targetRoomId);
 expect(advanceActions(p,end,1).unlockedRoomIds).toContain(door.targetRoomId);
});
it('新会话不继承旧动作，暂停通过零时间保持进度',()=>{
 const p=createProject(true),s=initialRun(p),door=p.props.find(x=>x.assetId==='secretDoor')!;
 s.unlockedIds.push(door.id);s.pendingActions=[{id:'door',batch:'d',group:0,at:0,status:'PENDING',effect:{type:'OpenObject',targetId:door.id,timing:{mode:'after',delayMs:0,durationMs:1000}}}];
 const running=advanceActions(p,advanceActions(p,s,100),300),paused=advanceActions(p,running,0);
 expect(paused.doorProgress?.[door.id]).toBe(running.doorProgress?.[door.id]);
 expect(initialRun(p).sessionId).not.toBe(s.sessionId);expect(initialRun(p).pendingActions).toEqual([]);
});



it('并行组部分完成仍等待，全完成后才执行下一组',()=>{
 const p=createProject(true),s=initialRun(p),door=p.props.find(x=>x.assetId==='secretDoor')!;
 s.unlockedIds.push(door.id);s.hiddenOverrides[door.id]=false;s.openedIds=[];s.doorProgress={[door.id]:0};
 s.pendingActions=[{id:'fast',batch:'p',group:0,at:0,status:'PENDING',effect:{type:'UnlockObject',targetId:door.id}},{id:'slow',batch:'p',group:0,at:0,status:'PENDING',effect:{type:'OpenObject',targetId:door.id,timing:{mode:'parallel',delayMs:0,durationMs:1000}}},{id:'end',batch:'p',group:1,at:0,status:'PENDING',effect:{type:'CompleteGame'}}];
 let r=advanceActions(p,s,50);expect(r.actionLifecycle?.fast).toBe('COMPLETED');expect(r.completed).toBe(false);
 r=advanceActions(p,r,500);expect(r.doorProgress?.[door.id]).toBe(.5);expect(r.completed).toBe(false);
 r=advanceActions(p,r,500);expect(r.actionLifecycle?.slow).toBe('COMPLETED');expect(r.completed).toBe(false);
 expect(advanceActions(p,r,50).completed).toBe(true);
});
it('家具启动后玩家进入运动路径，超过计划时长也不能完成',()=>{
 const p=createProject(true),s=initialRun(p),desk=p.props.find(x=>x.assetId==='desk')!,end={...desk.transform.position,x:desk.transform.position.x+.2};
 s.pendingActions=[{id:'move',batch:'b',group:0,at:0,status:'PENDING',effect:{type:'MoveObject',targetId:desk.id,position:end,timing:{mode:'after',delayMs:0,durationMs:1000}}},{id:'end',batch:'b',group:1,at:0,status:'PENDING',effect:{type:'CompleteGame'}}];
 const running=advanceActions(p,s,50),room=p.rooms.find(r=>r.id===desk.roomId)!;
 const blocked=advanceActions(p,running,3000,{x:(room.origin?.x??0)+end.x,y:1.65,z:(room.origin?.z??0)+end.z});
 expect(blocked.actionLifecycle?.move).toBe('RUNNING');expect(blocked.positions[desk.id]).toEqual(running.positions[desk.id]);expect(blocked.completed).toBe(false);
 const resumed=advanceActions(p,blocked,1000);expect(resumed.actionLifecycle?.move).toBe('COMPLETED');expect(advanceActions(p,resumed,50).completed).toBe(true);
});
it('旧会话动作不能改变新会话，零时长动作可立即完成',()=>{
 const p=createProject(true),old=initialRun(p),fresh=initialRun(p);
 fresh.pendingActions=[{id:'old',sessionId:old.sessionId,batch:'old',at:0,status:'RUNNING',effect:{type:'CompleteGame'}}];
 const r=advanceActions(p,fresh,50);expect(r.completed).toBe(false);expect(r.actionLifecycle?.old).toBe('CANCELLED');expect(r.pendingActions).toEqual([]);
});

it('显现和隐藏使用实际共享进度，零时长立即回执',()=>{
 const p=createProject(true),s=initialRun(p),door=p.props.find(x=>x.assetId==='secretDoor')!;door.hidden=true;door.reveal={mode:'slide',durationMs:5000,distance:1,easing:'linear'};
 s.pendingActions=[{id:'reveal',batch:'r',group:0,at:0,status:'PENDING',effect:{type:'RevealObject',targetId:door.id,timing:{mode:'after',delayMs:0,durationMs:1000}}},{id:'hide',batch:'r',group:1,at:0,status:'PENDING',effect:{type:'HideObject',targetId:door.id,timing:{mode:'after',delayMs:0,durationMs:1000}}}];
 let r=advanceActions(p,s,50);r=advanceActions(p,r,500);expect(r.revealAmounts?.[door.id]).toBe(.5);expect(r.actionLifecycle?.reveal).toBe('RUNNING');
 r=advanceActions(p,r,500);expect(r.actionLifecycle?.reveal).toBe('COMPLETED');r=advanceActions(p,r,50);r=advanceActions(p,r,500);expect(r.revealAmounts?.[door.id]).toBe(.5);expect(r.hiddenOverrides[door.id]).toBe(false);r=advanceActions(p,r,500);expect(r.hiddenOverrides[door.id]).toBe(true);expect(r.actionLifecycle?.hide).toBe('COMPLETED');
 r.pendingActions=[{id:'zero',batch:'z',at:0,status:'PENDING',effect:{type:'RevealObject',targetId:door.id,timing:{mode:'after',delayMs:0,durationMs:0}}}];expect(advanceActions(p,r,50).actionLifecycle?.zero).toBe('COMPLETED');
});
it('同组失败会取消已经开始的同伴并保留安全当前姿态',()=>{
 const p=createProject(true),s=initialRun(p),door=p.props.find(x=>x.assetId==='secretDoor')!;s.unlockedIds.push(door.id);s.openedIds=[];s.hiddenOverrides[door.id]=false;
 s.pendingActions=[{id:'door',batch:'f',group:0,at:0,status:'PENDING',effect:{type:'OpenObject',targetId:door.id,timing:{mode:'parallel',delayMs:0,durationMs:1000}}},{id:'bad',batch:'f',group:0,at:0,status:'PENDING',effect:{type:'OpenObject',targetId:'missing'}},{id:'end',batch:'f',group:1,at:0,status:'PENDING',effect:{type:'CompleteGame'}}];
 const r=advanceActions(p,s,50);expect(r.actionLifecycle).toMatchObject({door:'CANCELLED',bad:'FAILED',end:'CANCELLED'});expect(r.pendingActions).toEqual([]);expect(advanceActions(p,r,5000).completed).toBe(false);
});

it('直接家具动作与A姿态恢复也进入同一队列，重复触发不会叠加',()=>{
 const p=createProject(true),desk=p.props.find(x=>x.assetId==='desk')!;desk.movable=true;desk.motion={target:{position:{...desk.transform.position,x:desk.transform.position.x+.2},yaw:desk.transform.yaw},durationMs:500,easing:'linear',reversible:true,trigger:{type:'direct'}};
 const started=step(p,initialRun(p),{type:'MoveObject',targetId:desk.id});expect(started.state.positions[desk.id]).toBeUndefined();expect(started.state.pendingActions).toHaveLength(1);
 const duplicate=step(p,started.state,{type:'MoveObject',targetId:desk.id});expect(duplicate.ok).toBe(false);expect(duplicate.state.pendingActions).toHaveLength(1);
 const done=advanceActions(p,advanceActions(p,started.state,50),500);expect(done.positions[desk.id]).toEqual(desk.motion.target.position);
 const reverse=step(p,done,{type:'MoveObject',targetId:desk.id});expect(reverse.ok).toBe(true);const back=advanceActions(p,advanceActions(p,reverse.state,50),500);expect(back.positions[desk.id]).toEqual(desk.transform.position);
});
it('下一组延迟从实际完成后计时，列表执行不需要渲染器',()=>{
 const p=createProject(true),s=initialRun(p),desk=p.props.find(x=>x.assetId==='desk')!;
 s.pendingActions=[{id:'m',batch:'delay',group:0,at:0,status:'PENDING',effect:{type:'MoveObject',targetId:desk.id,position:{...desk.transform.position,x:desk.transform.position.x+.2},timing:{mode:'after',delayMs:0,durationMs:500}}},{id:'end',batch:'delay',group:1,at:0,status:'PENDING',effect:{type:'CompleteGame',timing:{mode:'after',delayMs:200,durationMs:0}}}];
 let r=advanceActions(p,s,50);r=advanceActions(p,r,500);r=advanceActions(p,r,50);expect(r.completed).toBe(false);r=advanceActions(p,r,199);expect(r.completed).toBe(false);expect(advanceActions(p,r,1).completed).toBe(true);
});
