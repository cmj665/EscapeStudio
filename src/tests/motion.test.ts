import {expect,it} from 'vitest';
import {createProject} from '../domain/projects';
import {assets,makeProp,makeRoom} from '../domain/scene';
import {initialRun,step as dispatchStep,advanceActions} from '../domain/puzzleEngine';
import {propPosition} from '../domain/playerRuntime';
import {initialPose,interpolatePose,motionPathError} from '../domain/motion';
import {objectCapabilities} from '../domain/interactionCapabilities';

it('直接运动写入运行姿态，复位不修改设计姿态，子物品随父级旋转',()=>{
 const project=createProject(),room=makeRoom(project.id,4);room.width=8;room.depth=8;project.rooms=[room];project.entryRoomId=room.id;
 const desk=makeProp(room.id,assets.find(a=>a.id==='desk')!,2,2),note=makeProp(room.id,assets.find(a=>a.id==='note')!,0,0);
 desk.movable=true;desk.motion={target:{position:{x:4,y:0,z:2},yaw:90},durationMs:1200,easing:'linear',reversible:true,trigger:{type:'direct'}};
 note.parentId=desk.id;note.placementType='surface';note.transform.position={x:.3,y:desk.bounds.height,z:0};project.props=[desk,note];
 const before=propPosition(project,initialRun(project),note),moved=step(project,initialRun(project),{type:'MoveObject',targetId:desk.id});
 expect(moved.ok,moved.reason).toBe(true);expect(moved.state.positions[desk.id]).toEqual({x:4,y:0,z:2});expect(moved.state.rotations?.[desk.id]).toBe(90);
 const after=propPosition(project,moved.state,note);expect(after.x).not.toBeCloseTo(before.x+2);expect(after.z).not.toBeCloseTo(before.z);
 expect(desk.transform.position.x).toBe(2);
 const reset=step(project,moved.state,{type:'MoveObject',targetId:desk.id});expect(reset.ok,reset.reason).toBe(true);expect(reset.state.positions[desk.id]).toEqual(initialPose(desk).position);expect(reset.state.rotations?.[desk.id]).toBe(0);
 expect(interpolatePose(initialPose(desk),desk.motion.target,.5).yaw).toBe(45);
});

it('按钮触发运动，路径越界时拒绝运动效果',()=>{
 const project=createProject(),room=makeRoom(project.id,4);room.width=8;room.depth=8;project.rooms=[room];project.entryRoomId=room.id;
 const shelf=makeProp(room.id,assets.find(a=>a.id==='shelf')!,2,2),button=makeProp(room.id,assets.find(a=>a.id==='button')!,5,5);
 shelf.movable=true;shelf.motion={target:{position:{x:4,y:0,z:2},yaw:0},durationMs:500,easing:'easeInOut',reversible:false,trigger:{type:'mechanism',sourceId:button.id}};project.props=[shelf,button];
 const activated=step(project,initialRun(project),{type:'ActivateMechanism',targetId:button.id});expect(activated.ok).toBe(true);expect(activated.state.positions[shelf.id]?.x).toBe(4);
 expect(motionPathError(project,initialRun(project),shelf,shelf.motion.target,{x:3,y:1.65,z:2})).toContain('碰到玩家');
 expect(objectCapabilities(project,initialRun(project),button).find(c=>c.enabled)?.action).toBe('ActivateMechanism');
 const invalid={...shelf.motion,target:{position:{x:99,y:0,z:2},yaw:0}};shelf.motion=invalid;
 expect(motionPathError(project,initialRun(project),shelf,invalid.target)).toContain('运动路径');
 const blocked=step(project,initialRun(project),{type:'ActivateMechanism',targetId:button.id});expect(blocked.state.positions[shelf.id]).toBeUndefined();expect(blocked.state.log.some(x=>x.message.includes('未移动'))).toBe(true);
});

it('指定背包物品只触发绑定家具，错误物品与重复使用不会复制实例',()=>{
 const project=createProject(),room=makeRoom(project.id,4);room.width=8;room.depth=8;project.rooms=[room];project.entryRoomId=room.id;
 const shelf=makeProp(room.id,assets.find(a=>a.id==='shelf')!,2,2),key=makeProp(room.id,assets.find(a=>a.id==='key')!,5,5),note=makeProp(room.id,assets.find(a=>a.id==='note')!,6,5);
 shelf.movable=true;shelf.motion={target:{position:{x:3,y:0,z:2},yaw:45},durationMs:700,easing:'linear',reversible:false,trigger:{type:'item',sourceId:key.id}};project.props=[shelf,key,note];
 const start=initialRun(project);start.inventoryIds=[key.id,note.id];
 expect(objectCapabilities(project,start,shelf).some(c=>c.action==='UseItem'&&c.enabled)).toBe(true);
 const wrong=step(project,start,{type:'UseItem',targetId:shelf.id,itemId:note.id});expect(wrong.ok).toBe(false);expect(wrong.state.positions[shelf.id]).toBeUndefined();
 const used=step(project,start,{type:'UseItem',targetId:shelf.id,itemId:key.id});expect(used.ok,used.reason).toBe(true);expect(used.state.positions[shelf.id].x).toBe(3);expect(used.state.rotations?.[shelf.id]).toBe(45);expect(project.props).toHaveLength(3);
});

// These legacy scenarios assert the settled interaction result. Lifecycle timing is tested separately.
function step(...args:Parameters<typeof dispatchStep>){const result=dispatchStep(...args);for(let i=0;i<240&&result.state.pendingActions?.length;i++)result.state=advanceActions(args[0],result.state,50,args[3]);return result}
