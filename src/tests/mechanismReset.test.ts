import {expect,it} from 'vitest';
import {createHiddenDoorExample} from '../domain/hiddenDoorExample';
import {advanceActions,initialRun,step,type RunState} from '../domain/puzzleEngine';
import type {Project} from '../domain/types';
import {defaultResetEffects} from '../domain/mechanismReset';
import {revealProgress} from '../domain/reveal';
import {propPosition,playerVisible} from '../domain/playerRuntime';
import {doorLeafHit} from '../domain/doorPhysics';
import {duplicateProject} from '../domain/projects';
import {assets,makeProp,referencesToProp} from '../domain/scene';
import {removeInstance} from '../domain/hierarchy';

const trigger=(p:Project,s:RunState)=>step(p,s,{type:'ActivateMechanism',targetId:p.props[1].id});
const status=(p:Project,s:RunState)=>s.mechanisms?.[p.puzzles[0].id]?.status;
function until(p:Project,s:RunState,wanted:string,player?:{x:number;y:number;z:number}){for(let i=0;i<300&&status(p,s)!==wanted;i++)s=advanceActions(p,s,50,player);expect(status(p,s),JSON.stringify(s.log.slice(-5))).toBe(wanted);return s}
function opened(p:Project,s:RunState){s=step(p,s,{type:'OpenContainer',targetId:p.props[0].id}).state;for(let i=0;i<100&&s.pendingActions?.length;i++)s=advanceActions(p,s,50);expect(s.openedIds).toContain(p.props[0].id);return s}

it('显式单次机关只在实际成功后永久使用，重复操作不会重复动作',()=>{
 const p=createHiddenDoorExample();p.props[1].reset={mode:'once'};let s=trigger(p,initialRun(p)).state;expect(s.solvedIds).not.toContain(p.puzzles[0].id);s=until(p,s,'READY');const count=Object.keys(s.actionLifecycle!).length;
 const again=trigger(p,s);expect(again.message).toBe('机关已启动');expect(Object.keys(again.state.actionLifecycle!)).toHaveLength(count);expect(again.state.pendingActions).toHaveLength(0);
});
it('正向失败后允许重新尝试，不错误标记永久使用',()=>{
 const p=createHiddenDoorExample();p.props[1].reset={mode:'once'};p.puzzles[0].effects=[{type:'MoveObject',targetId:p.props[2].id,position:{x:30,y:0,z:6}}];
 let s=until(p,trigger(p,initialRun(p)).state,'FAILED');expect(s.solvedIds).not.toContain(p.puzzles[0].id);p.puzzles[0].effects=[{type:'RevealObject',targetId:p.props[0].id}];s=until(p,trigger(p,s).state,'READY');expect(s.solvedIds).toContain(p.puzzles[0].id);
});
for(const mode of ['slide','leaf','bookcase','custom'] as const)it(`${mode} 手动复位使用实际回执，恢复初始状态后可再次正向触发`,()=>{
 const p=createHiddenDoorExample(mode),original=structuredClone(p),door=p.props[0];let s=until(p,trigger(p,initialRun(p)).state,'READY');s=opened(p,s);const before=structuredClone(s.positions),start=trigger(p,s).state;
 expect(status(p,start)).toBe('RESETTING');const running=advanceActions(p,start,50);expect(revealProgress(door,running)).toBe(1);if(p.props[2])expect(running.positions).toEqual(before);
 const ids=running.pendingActions!.map(a=>a.id);const duplicate=trigger(p,running).state;expect(duplicate.pendingActions!.map(a=>a.id)).toEqual(ids);
 s=until(p,duplicate,'RESET');expect(revealProgress(door,s)).toBe(0);expect(s.openedIds).not.toContain(door.id);expect(s.solvedIds).toContain(p.puzzles[0].id);if(p.props[2])expect(s.positions[p.props[2].id]).toEqual(p.props[2].transform.position);
 s=until(p,trigger(p,s).state,'READY');expect(revealProgress(door,s)).toBe(1);expect(p).toEqual(original);
});
it('自动计时从正向所有实际动作成功后开始，零时间暂停，延迟结束只创建一次复位批次',()=>{
 const p=createHiddenDoorExample();p.props[1].reset={mode:'auto',delayMs:1000};let s=trigger(p,initialRun(p)).state;s=advanceActions(p,s,50);s=advanceActions(p,s,500);expect(status(p,s)).toBe('FORWARD');expect(s.mechanisms![p.puzzles[0].id].resetAt).toBeUndefined();
 s=until(p,s,'WAITING');expect(s.mechanisms![p.puzzles[0].id].resetAt).toBe(s.actionClock!+1000);expect(advanceActions(p,s,0)).toBe(s);s=advanceActions(p,s,999);expect(status(p,s)).toBe('WAITING');s=advanceActions(p,s,1);expect(status(p,s)).toBe('RESETTING');const batch=s.mechanisms![p.puzzles[0].id].runId;s=advanceActions(p,s,50);expect(s.mechanisms![p.puzzles[0].id].runId).toBe(batch);s=until(p,s,'RESET');
});
it('遮挡家具受玩家阻挡时持续等待，不创建重复任务，安全后继续并保持子物品层级',()=>{
 const p=createHiddenDoorExample(),cover=p.props[2],book=p.props[3];let s=until(p,trigger(p,initialRun(p)).state,'READY');const before=propPosition(p,s,book);s=trigger(p,s).state;s=advanceActions(p,s,5000,{x:7.55,y:1.65,z:5.3});expect(status(p,s)).toBe('BLOCKED');expect(s.positions[cover.id]).toEqual(cover.motion!.target.position);const ids=s.pendingActions!.map(a=>a.id);
 for(let i=0;i<30;i++)s=advanceActions(p,s,50,{x:7.55,y:1.65,z:5.3});expect(s.pendingActions!.map(a=>a.id)).toEqual(ids);s=until(p,s,'RESET',{x:5,y:1.65,z:4});expect(propPosition(p,s,book).z-before.z).toBeCloseTo(-2.2);expect(book.parentId).toBe(cover.id);
});
it('通道内阻止复位，离开后自动继续，不传送玩家',()=>{
 const p=createHiddenDoorExample();p.props[1].reset={mode:'auto',delayMs:10000};let s=opened(p,until(p,trigger(p,initialRun(p)).state,'WAITING'));const m=s.mechanisms![p.puzzles[0].id];s=advanceActions(p,s,m.resetAt!-s.actionClock!,{x:9,y:1.65,z:4});expect(status(p,s)).toBe('BLOCKED');expect(s.mechanisms![p.puzzles[0].id].reason).toContain('通道');expect(s.openedIds).toContain(p.props[0].id);s=until(p,s,'RESET',{x:6,y:1.65,z:4});expect(s.currentRoomId).toBe(p.entryRoomId);
});
it('目标房间无其他合法出口时阻止复位，有其他出口才允许',()=>{
 const p=createHiddenDoorExample();p.props[1].reset={mode:'auto',delayMs:10000};let s=opened(p,until(p,trigger(p,initialRun(p)).state,'WAITING'));s.currentRoomId=p.rooms[1].id;s=advanceActions(p,s,s.mechanisms![p.puzzles[0].id].resetAt!-s.actionClock!,{x:11,y:1.65,z:4});expect(status(p,s)).toBe('BLOCKED');expect(s.mechanisms![p.puzzles[0].id].reason).toContain('全部合法路径');
 const escape={...p.props[0],id:crypto.randomUUID(),roomId:p.rooms[1].id,targetRoomId:p.rooms[0].id,hidden:false,reveal:undefined,assetId:'door',wallMount:{side:'left' as const,offset:6,hinge:'left' as const,swing:'in' as const,maxAngle:90},transform:{...p.props[0].transform,position:{x:0,y:0,z:6}},exitPosition:{x:8,z:6}};p.props.push(escape);s.openedIds.push(escape.id);s=until(p,s,'RESET',{x:11,y:1.65,z:4});expect(s.currentRoomId).toBe(p.rooms[1].id);expect(s.openedIds).toContain(escape.id);
});
it('普通门扇关闭扫掠范围有玩家时不推进角度',()=>{
 const p=createHiddenDoorExample('slide'),door=p.props[0];door.assetId='door';door.hidden=false;delete door.reveal;p.puzzles[0].effects=[{type:'OpenObject',targetId:door.id}];let s=until(p,trigger(p,initialRun(p)).state,'READY');
 let point:{x:number;y:number;z:number}|undefined;for(let x=6.5;x<7.7&&!point;x+=.05)for(let z=3;z<5;z+=.05){const candidate={x,y:1.65,z};if(doorLeafHit(p,door,.5,candidate)&&!doorLeafHit(p,door,1,candidate)){point=candidate;break}}expect(point).toBeDefined();s=advanceActions(p,trigger(p,s).state,5000,point);expect(status(p,s)).toBe('BLOCKED');expect(s.doorProgress![door.id]).toBe(1);s=until(p,s,'RESET',{x:5,y:1.65,z:6});expect(s.doorProgress![door.id]).toBe(0);
});
it('复位不收回背包、不重复发放奖励、不撤销永久进度，非法复位可安全失败',()=>{
 const p=createHiddenDoorExample();p.puzzles[0].effects!.push({type:'GrantItem',targetId:p.props[3].id});let s=until(p,trigger(p,initialRun(p)).state,'READY');s.readIds.push('kept');s=until(p,trigger(p,s).state,'RESET');expect(s.inventoryIds).toContain(p.props[3].id);expect(s.readIds).toContain('kept');expect(s.solvedIds).toContain(p.puzzles[0].id);s=until(p,trigger(p,s).state,'READY');expect(s.inventoryIds.filter(id=>id===p.props[3].id)).toHaveLength(1);expect(s.mechanisms![p.puzzles[0].id].rewardKeys).toHaveLength(1);
 p.props[1].reset!.effects=[{type:'GrantItem',targetId:p.props[3].id}];s.mechanisms![p.puzzles[0].id].resetPlan=p.props[1].reset!.effects;s=until(p,trigger(p,s).state,'FAILED');expect(s.inventoryIds).toContain(p.props[3].id);expect(s.pendingActions).toHaveLength(0);
});
it('整个测试重置清理计时和任务，旧会话不能影响新会话',()=>{
 const p=createHiddenDoorExample();p.props[1].reset={mode:'auto',delayMs:1000};const old=until(p,trigger(p,initialRun(p)).state,'WAITING'),fresh=initialRun(p);fresh.mechanisms=old.mechanisms;const next=advanceActions(p,fresh,5000);expect(next.mechanisms).toEqual({});expect(next.pendingActions).toHaveLength(0);expect(next.positions).toEqual({});expect(next.sessionId).not.toBe(old.sessionId);
});
it('默认动作不反向发放或消耗物品，旧项目不启用新行为，复制保留配置引用',()=>{
 const p=createHiddenDoorExample();p.props[1].reset!.effects=[{type:'MoveObject',targetId:p.props[2].id,position:p.props[2].transform.position,yaw:90}];const copy=duplicateProject(p);expect(copy.props[1].reset!.effects![0]).toMatchObject({targetId:copy.props[2].id});
 p.puzzles[0].effects!.push({type:'GrantItem',targetId:p.props[3].id},{type:'ConsumeItem',targetId:p.props[3].id},{type:'CompleteGame'});expect(defaultResetEffects(p,p.puzzles[0]).some(e=>['GrantItem','ConsumeItem','CompleteGame'].includes(e.type))).toBe(false);
 delete p.props[1].reset;const s=trigger(p,initialRun(p)).state;expect(s.mechanisms).toEqual({});expect(s.solvedIds).toContain(p.puzzles[0].id);
});
it('已消耗物品保持从场景移除，复位和再次触发不会使其重新出现',()=>{
 const p=createHiddenDoorExample(),book=p.props[3];p.puzzles[0].effects!.push({type:'ConsumeItem',targetId:book.id});const initial=initialRun(p);initial.inventoryIds.push(book.id);
 let s=until(p,trigger(p,initial).state,'READY');expect(s.consumedIds).toContain(book.id);expect(playerVisible(p,s,book)).toBe(false);s=until(p,trigger(p,s).state,'RESET');expect(s.consumedIds).toContain(book.id);expect(playerVisible(p,s,book)).toBe(false);s=until(p,trigger(p,s).state,'READY');expect(s.consumedIds).toEqual([book.id]);expect(initialRun(p).consumedIds).toEqual([]);
});
it('安全取消不会自动堆叠新任务，条件解除后可手动重新复位',()=>{
 const p=createHiddenDoorExample();p.props[1].reset={mode:'auto',delayMs:0,blocked:'cancel'};let s=until(p,trigger(p,initialRun(p)).state,'WAITING');s=advanceActions(p,s,50,{x:7.55,y:1.65,z:5.3});expect(status(p,s)).toBe('FAILED');expect(s.pendingActions).toHaveLength(0);const runId=s.mechanisms![p.puzzles[0].id].runId;s=advanceActions(p,s,10000,{x:5,y:1.65,z:4});expect(s.mechanisms![p.puzzles[0].id].runId).toBe(runId);s=until(p,trigger(p,s).state,'RESET');
});
it('实际坐标已在目标房间时，即使房间标签尚未更新也不能困住玩家',()=>{
 const p=createHiddenDoorExample();p.props[1].reset={mode:'auto',delayMs:10000};let s=opened(p,until(p,trigger(p,initialRun(p)).state,'WAITING'));expect(s.currentRoomId).toBe(p.entryRoomId);s=advanceActions(p,s,s.mechanisms![p.puzzles[0].id].resetAt!-s.actionClock!,{x:11,y:1.65,z:4});expect(status(p,s)).toBe('BLOCKED');expect(s.openedIds).toContain(p.props[0].id);
});
it('非法目标在任何复位运动之前失败，并保留已经完成的正向姿态',()=>{
 const p=createHiddenDoorExample();p.props[1].reset!.effects=[{type:'MoveObject',targetId:p.props[2].id,position:{x:100,y:0,z:4},yaw:90}];let s=until(p,trigger(p,initialRun(p)).state,'READY');const before=structuredClone(s.positions);s=until(p,trigger(p,s).state,'FAILED');expect(s.positions).toEqual(before);expect(s.pendingActions).toHaveLength(0);expect(s.mechanisms![p.puzzles[0].id].reason).toContain('边界');expect(s.solvedIds).toContain(p.puzzles[0].id);
});
it('触发前已经启用的机关状态保留，自动等待参数非法时不会产生任务',()=>{
 const p=createHiddenDoorExample(),initial=initialRun(p);initial.activatedIds.push(p.props[1].id);let s=until(p,trigger(p,initial).state,'READY');s=until(p,trigger(p,s).state,'RESET');expect(s.activatedIds).toContain(p.props[1].id);
 p.props[1].reset={mode:'auto',delayMs:-10};const invalid=trigger(p,initialRun(p));expect(invalid.ok).toBe(false);expect(invalid.reason).toContain('等待时间');expect(invalid.state.pendingActions).toHaveLength(0);
});
it('仅被复位列表引用的对象也不能被静默删除，复制会重新映射真实目标ID',()=>{
 const p=createHiddenDoorExample(),cabinet=makeProp(p.rooms[0].id,assets.find(a=>a.id==='cabinet')!,2,6);p.props.push(cabinet);p.props[1].reset!.effects=[{type:'MoveObject',targetId:cabinet.id,position:cabinet.transform.position,yaw:0}];expect(referencesToProp(p,cabinet.id).join(' ')).toContain('机关复位');expect(removeInstance(p,cabinet.id,'cascade').error).toContain('仍引用');const copy=duplicateProject(p);expect(copy.props[1].reset!.effects![0]).toMatchObject({targetId:copy.props.at(-1)!.id});
});
it('恢复初始可见状态不会套用正向自动开门，也不会撤销其他机关的启用状态',()=>{
 const p=createHiddenDoorExample('slide'),door=p.props[0];door.hidden=false;door.reveal!.afterReveal='open';p.puzzles[0].effects=[{type:'HideObject',targetId:door.id}];const initial=initialRun(p);initial.activatedIds.push('unrelated');let s=until(p,trigger(p,initial).state,'READY');expect(revealProgress(door,s)).toBe(0);s=until(p,trigger(p,s).state,'RESET');expect(revealProgress(door,s)).toBe(1);expect(s.openedIds).not.toContain(door.id);expect(s.activatedIds).toContain('unrelated');
});
