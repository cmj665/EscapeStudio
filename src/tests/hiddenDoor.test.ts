import {expect,it} from 'vitest';
import {createHiddenDoorExample} from '../domain/hiddenDoorExample';
import {advanceActions,initialRun,step} from '../domain/puzzleEngine';
import {coverConfigurationError,hiddenDoorIssues,panelHit,panelRoomPose,panelLocalPose} from '../domain/hiddenDoor';
import {revealProgress} from '../domain/reveal';
import {playerCanStandWorld,propPosition,testEntryIssues} from '../domain/playerRuntime';
import {motionPathError} from '../domain/motion';
import {duplicateProject} from '../domain/projects';
import {removeInstance} from '../domain/hierarchy';
import {assets,makeProp,referencesToProp} from '../domain/scene';

for(const mode of ['slide','leaf','bookcase','custom'] as const){
 it(`${mode} 初始遮挡，统一回执完成后显现，不修改设计实例`,()=>{
  const p=createHiddenDoorExample(mode),original=structuredClone(p),door=p.props[0],button=p.props[1];
  expect(hiddenDoorIssues(p,door)).toEqual([]);
  const initial=initialRun(p);expect(revealProgress(door,initial)).toBe(0);expect(playerCanStandWorld(p,initial,{x:9,y:1.65,z:4})).toBe(false);
  let s=step(p,initial,{type:'ActivateMechanism',targetId:button.id}).state;s=advanceActions(p,s,50);s=advanceActions(p,s,50);s=advanceActions(p,s,500);
  expect(revealProgress(door,s)).toBeLessThan(1);expect(s.openedIds).not.toContain(door.id);
  for(let i=0;i<60;i++)s=advanceActions(p,s,50);
  expect(revealProgress(door,s)).toBe(1);expect(Object.values(s.actionLifecycle??{}).every(x=>x==='COMPLETED')).toBe(true);expect(p).toEqual(original);
  if(mode==='bookcase'||mode==='custom'){expect(s.positions[p.props[2].id]).toEqual(p.props[2].motion!.target.position);expect(propPosition(p,s,p.props[3]).z-propPosition(p,initial,p.props[3]).z).toBeCloseTo(2.2)}
 });
}
it('书架运行中玩家阻挡，超过计划时间也不显现，离开后继续',()=>{
 const p=createHiddenDoorExample(),door=p.props[0],button=p.props[1],cover=p.props[2];
 let s=step(p,initialRun(p),{type:'ActivateMechanism',targetId:button.id}).state;s=advanceActions(p,s,50);s=advanceActions(p,s,50);s=advanceActions(p,s,300);
 const at={...s.positions[cover.id]};s=advanceActions(p,s,5000,{x:7.55,y:1.65,z:5.5});expect(s.positions[cover.id]).toEqual(at);expect(revealProgress(door,s)).toBe(0);expect(s.openedIds).not.toContain(door.id);
 for(let i=0;i<60;i++)s=advanceActions(p,s,50);expect(revealProgress(door,s)).toBe(1);
});
it('显式匹配的家具动作与自动联动共用一个执行实例',()=>{
 const p=createHiddenDoorExample(),door=p.props[0],cover=p.props[2],q=p.puzzles[0];q.effects!.unshift({type:'MoveObject',targetId:cover.id,position:cover.motion!.target.position,yaw:90});
 let s=step(p,initialRun(p),{type:'ActivateMechanism',targetId:p.props[1].id}).state;for(let i=0;i<100;i++)s=advanceActions(p,s,50);expect(revealProgress(door,s)).toBe(1);expect(s.log.filter(l=>l.event==='ActionCompleted'&&l.message==='MoveObject')).toHaveLength(1);
});
it('无效、自身、跨房间、循环引用、过小和未移开遮挡物均给出明确反馈',()=>{
 const p=createHiddenDoorExample(),door=p.props[0],cover=p.props[2];door.reveal!.coverId=door.id;expect(coverConfigurationError(p,door)).toBeTruthy();door.reveal!.coverId=cover.id;
 cover.reveal={mode:'custom',coverId:door.id,durationMs:500,distance:1,easing:'linear'};expect(coverConfigurationError(p,door)).toBeTruthy();delete cover.reveal;
 cover.bounds.height=.5;expect(coverConfigurationError(p,door)).toContain('高度');cover.bounds.height=2.3;cover.motion!.target.position={...cover.transform.position};expect(coverConfigurationError(p,door)).toContain('阻挡');
 cover.motion!.target.position={x:40,y:0,z:4};expect(motionPathError(p,initialRun(p),cover,cover.motion!.target)).toContain('边界');
});
it('共享墙坐标的面板姿态可往返转换，移动中碰撞跟随真实面板',()=>{
 const p=createHiddenDoorExample('slide'),door=p.props[0],a=panelRoomPose(p,door,0),b=panelRoomPose(p,door,1);expect(panelLocalPose(p,door,b).position.x).toBeCloseTo(2);expect(panelHit(p,door,0,{x:a.position.x,y:1,z:a.position.z})).toBe(true);expect(panelHit(p,door,1,{x:a.position.x,y:1,z:a.position.z})).toBe(false);
});
it('后续显式B运动会被显现依赖复用，冲突目标会失败而不会开放入口',()=>{
 const p=createHiddenDoorExample(),door=p.props[0],cover=p.props[2];p.puzzles[0].effects!.push({type:'MoveObject',targetId:cover.id,position:cover.motion!.target.position,yaw:90});
 let s=step(p,initialRun(p),{type:'ActivateMechanism',targetId:p.props[1].id}).state;for(let i=0;i<100;i++)s=advanceActions(p,s,50);expect(revealProgress(door,s)).toBe(1);expect(s.log.filter(l=>l.event==='ActionCompleted'&&l.message==='MoveObject')).toHaveLength(1);
 p.puzzles[0].effects![p.puzzles[0].effects!.length-1]={type:'MoveObject',targetId:cover.id,position:{x:6,y:0,z:4},yaw:0};
 s=step(p,initialRun(p),{type:'ActivateMechanism',targetId:p.props[1].id}).state;for(let i=0;i<100;i++)s=advanceActions(p,s,50);expect(Object.values(s.actionLifecycle??{})).toContain('FAILED');
});
it('面板遇玩家阻挡和暂停保持进度，恢复后才完成',()=>{
 const p=createHiddenDoorExample('leaf'),door=p.props[0],initial=initialRun(p),point=panelRoomPose(p,door,.5).position;
 let s=step(p,initial,{type:'ActivateMechanism',targetId:p.props[1].id}).state;s=advanceActions(p,s,50);s=advanceActions(p,s,5000,{...point,y:1.65});expect(revealProgress(door,s)).toBe(0);expect(advanceActions(p,s,0)).toBe(s);
 for(let i=0;i<80;i++)s=advanceActions(p,s,50);expect(revealProgress(door,s)).toBe(1);
});
it('关联家具删除有引用提示，复制项目重新映射遮挡引用',()=>{
 const p=createHiddenDoorExample(),cover=p.props[2];expect(referencesToProp(p,cover.id).join(' ')).toContain('暗门遮挡联动');expect(removeInstance(p,cover.id,'cascade').error).toContain('仍引用');expect(p.props[0].targetRoomId).toBe(p.rooms[1].id);
 const copy=duplicateProject(p);expect(copy.props[0].reveal?.coverId).toBe(copy.props[2].id);expect(copy.props[2].id).not.toBe(cover.id);expect(copy.props[3].parentId).toBe(copy.props[2].id);
});
it('旋转遮挡物时嵌套容器及内部钥匙使用原层级跟随',()=>{
 const p=createHiddenDoorExample(),cover=p.props[2];cover.motion!.target={position:{x:6.8,y:0,z:6.2},yaw:180};
 const box=makeProp(cover.roomId,assets.find(a=>a.id==='box')!,0,0),key=makeProp(cover.roomId,assets.find(a=>a.id==='key')!,0,0);box.parentId=cover.id;box.placementType='surface';box.transform.position={x:0,y:.8,z:0};key.parentId=box.id;key.placementType='inside';key.transform.position={x:.1,y:.1,z:.1};p.props.push(box,key);
 let s=step(p,initialRun(p),{type:'ActivateMechanism',targetId:p.props[1].id}).state;for(let i=0;i<100;i++)s=advanceActions(p,s,50);const point=propPosition(p,s,key);expect(point.x).toBeCloseTo(6.7);expect(point.z).toBeCloseTo(6.1);expect(p.props).toHaveLength(6);expect(key.parentId).toBe(box.id);
});
it('自动打开仍等待遮挡物实际完成，无效配置在玩家入口给出反馈',()=>{
 const p=createHiddenDoorExample(),door=p.props[0];door.reveal!.afterReveal='open';expect(testEntryIssues(p).errors).toEqual([]);
 let s=step(p,initialRun(p),{type:'ActivateMechanism',targetId:p.props[1].id}).state;for(let i=0;i<15;i++)s=advanceActions(p,s,50);expect(s.openedIds).not.toContain(door.id);for(let i=0;i<100;i++)s=advanceActions(p,s,50);expect(s.openedIds).toContain(door.id);
 door.reveal!.coverId='missing';expect(testEntryIssues(p).errors.join(' ')).toContain('关联遮挡物不存在');
});
