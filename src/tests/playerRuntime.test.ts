import {describe,it,expect} from 'vitest';
import {createProject} from '../domain/projects';
import {initialRun} from '../domain/puzzleEngine';
import {playerCanStand,playerCanStandWorld,playerPosition,playerVisible,propPosition,testEntryIssues} from '../domain/playerRuntime';
import {corridors} from '../domain/corridors';
import {step as dispatchStep,advanceActions} from '../domain/puzzleEngine';
import {assets,makeProp,makeRoom} from '../domain/scene';
import {objectCapabilities} from '../domain/interactionCapabilities';

it('主示例显现后的面板不能停在实验室连接通道的行走区域',()=>{
 const project=createProject(true),door=project.props.find(p=>p.name==='实验室密道')!,state=initialRun(project),path=corridors(project).find(c=>c.id===door.id)!;
 state.hiddenOverrides[door.id]=false;state.revealAmounts={[door.id]:1};state.openedIds.push(door.id);state.unlockedIds.push(door.id);
 for(let i=0;i<=40;i++)for(const offset of [-.3,0,.3]){
  const t=i/40,world={x:path.from.x+(path.to.x-path.from.x)*t+offset,y:1.65,z:path.from.z+(path.to.z-path.from.z)*t};
  expect(playerCanStandWorld(project,state,world),`通道采样 ${world.x},${world.z}`).toBe(true);
 }
});

describe('玩家空间运行',()=>{
 it('读取真实项目出生点并保持运行状态与设计数据分离',()=>{
  const project=createProject(true),room=project.rooms[0],state=initialRun(project),at=playerPosition(room);
  expect(testEntryIssues(project).errors).toEqual([]);
  expect(playerCanStand(project,state,room,at)).toBe(true);
  expect(playerCanStand(project,state,room,{...at,z:at.z-.2})).toBe(true);
  expect(state.positions).toEqual({});
 });
 it('封闭容器中的钥匙不可见；打开后按同一实例ID拾取且不修改项目',()=>{
  const project=createProject(true),safe=project.props.find(p=>p.assetId==='safe')!,key=project.props.find(p=>p.assetId==='key'&&p.parentId===safe.id)!;
  const original=structuredClone(project),state=initialRun(project);
  expect(playerVisible(project,state,key)).toBe(false);
  const solved=step(project,state,{type:'SubmitAnswer',puzzleId:project.puzzles.find(p=>p.propId===safe.id)!.id,answer:'0716'});
  expect(solved.ok).toBe(true);
  const opened=step(project,solved.state,{type:'OpenContainer',targetId:safe.id});
  expect(opened.ok).toBe(true);expect(playerVisible(project,opened.state,key)).toBe(true);
  const picked=step(project,opened.state,{type:'PickUpItem',targetId:key.id});
  expect(picked.ok).toBe(true);expect(picked.state.inventoryIds).toContain(key.id);expect(playerVisible(project,picked.state,key)).toBe(false);
  expect(project).toEqual(original);
 });
 it('不同项目的旋转家具碰撞和出生点检查由同一房间数据计算',()=>{
  const project=createProject(),room=makeRoom(project.id,4);room.width=6;room.depth=6;room.spawn={x:3,y:0,z:3,yaw:0};project.rooms=[room];project.entryRoomId=room.id;
  const desk=makeProp(room.id,assets.find(a=>a.id==='desk')!,3,4);desk.transform.yaw=45;project.props=[desk];
  const state=initialRun(project);
  expect(playerCanStand(project,state,room,{x:3,y:1.65,z:4})).toBe(false);
  expect(playerCanStand(project,state,room,{x:3,y:1.65,z:3})).toBe(true);
  expect(playerCanStand(project,state,room,{x:6,y:1.65,z:3})).toBe(false);
  expect(testEntryIssues(project).errors).toEqual([]);
  room.spawn.x=7;expect(testEntryIssues(project).errors).toContain(`「${room.name}」的出生点无效，请在空间设计中调整`);
 });
 it('玩家移动家具只修改运行快照，子物品跟随且非法目标被拒绝',()=>{
  const project=createProject(),room=makeRoom(project.id,4);project.rooms=[room];project.entryRoomId=room.id;
  const desk=makeProp(room.id,assets.find(a=>a.id==='desk')!,2,2),note=makeProp(room.id,assets.find(a=>a.id==='note')!,0,0);
  desk.movable=true;note.parentId=desk.id;note.placementType='surface';note.transform.position={x:0,y:desk.bounds.height,z:0};project.props=[desk,note];
  const before=propPosition(project,initialRun(project),note),result=step(project,initialRun(project),{type:'MoveObject',targetId:desk.id,position:{x:3,y:0,z:2}});
  expect(result.ok).toBe(true);expect(result.state.positions[desk.id].x).toBe(3);
  expect(propPosition(project,result.state,note).x).toBeCloseTo(before.x+1);
  expect(desk.transform.position.x).toBe(2);
  const invalid=step(project,result.state,{type:'MoveObject',targetId:desk.id,position:{x:99,y:0,z:2}});
  expect(invalid.ok).toBe(false);expect(invalid.state.positions[desk.id].x).toBe(3);
 });
 it('无谜题的普通房门打开后可进入目标房间',()=>{
  const project=createProject(),first=makeRoom(project.id,4),second=makeRoom(project.id,4);
  project.rooms=[first,second];project.entryRoomId=first.id;
  const door=makeProp(first.id,assets.find(a=>a.id==='door')!,2,2);door.targetRoomId=second.id;project.props=[door];
  const opened=step(project,initialRun(project),{type:'OpenContainer',targetId:door.id});
  expect(opened.ok).toBe(true);
  expect(objectCapabilities(project,opened.state,door).find(c=>c.action==='EnterRoom')?.enabled).toBe(true);
  expect(step(project,opened.state,{type:'EnterRoom',targetId:second.id}).ok).toBe(true);
 });
 it('通道空间读取真实房间原点，锁定时阻挡，开启后允许行走和双向返回',()=>{
  const project=createProject(true),path=corridors(project).find(c=>c.hidden)!;expect(path).toBeDefined();
  const midpoint={x:(path.from.x+path.to.x)/2,y:1.65,z:(path.from.z+path.to.z)/2},state=initialRun(project);
  expect(playerCanStandWorld(project,state,midpoint)).toBe(false);
  state.openedIds.push(path.id);state.unlockedRoomIds.push(path.targetId);
  expect(playerCanStandWorld(project,state,midpoint)).toBe(false);state.hiddenOverrides[path.id]=false;
  expect(playerCanStandWorld(project,state,midpoint)).toBe(true);
  const next=step(project,state,{type:'EnterRoom',targetId:path.targetId});expect(next.ok,next.reason).toBe(true);
  expect(step(project,next.state,{type:'EnterRoom',targetId:path.sourceId}).ok).toBe(true);
 });
});


// These legacy scenarios assert the settled interaction result. Lifecycle timing is tested separately.
function step(...args:Parameters<typeof dispatchStep>){const result=dispatchStep(...args);for(let i=0;i<240&&result.state.pendingActions?.length;i++)result.state=advanceActions(args[0],result.state,50,args[3]);return result}
