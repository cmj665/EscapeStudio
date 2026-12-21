import {it,expect} from 'vitest';
import {createProject} from '../domain/projects';
import {assets,makeProp,makeRoom} from '../domain/scene';
import {doorLeafHit} from '../domain/doorPhysics';
import {revealProgress} from '../domain/reveal';
import {initialRun} from '../domain/puzzleEngine';
import {advanceActions} from '../domain/puzzleEngine';
it('门扇关闭封住门洞，开启后保留旋转门扇碰撞',()=>{
 const p=createProject(),r=makeRoom(p.id,4);r.origin={x:0,z:0};p.rooms=[r];
 const d=makeProp(r.id,assets.find(a=>a.id==='door')!,3,0);d.bounds={width:1.4,height:2.4,depth:.2};p.props=[d];
 expect(doorLeafHit(p,d,0,{x:3,y:1.65,z:0})).toBe(true);
 expect(doorLeafHit(p,d,1,{x:3,y:1.65,z:0})).toBe(false);
 expect(doorLeafHit(p,d,1,{x:3-.42*1.4,y:1.65,z:.42*1.4})).toBe(true);
 expect(doorLeafHit(p,d,.5,{x:3,y:1.65,z:0})).toBe(false);
});
it('无待执行动作时显现动画仍按玩家时钟推进',()=>{
 const p=createProject(true),d=p.props.find(x=>x.assetId==='passage')!,s=initialRun(p);
 s.hiddenOverrides[d.id]=false;s.revealStarted={[d.id]:0};
 let next=s;for(let i=0;i<40;i++)next=advanceActions(p,next,50);
 expect(next.actionClock).toBe(1800);
 expect(revealProgress(d,next)).toBe(1);
});
it('显现进度独立于解锁和开门，重置恢复隐藏',()=>{
 const p=createProject(true),d=p.props.find(x=>x.assetId==='passage')!,s=initialRun(p);d.hidden=true;d.reveal={durationMs:1000,distance:2,easing:'linear'};
 expect(revealProgress(d,s,1000)).toBe(0);s.hiddenOverrides[d.id]=false;s.revealStarted={[d.id]:1000};s.actionClock=1500;
 expect(revealProgress(d,s,1500)).toBe(.5);s.actionClock=2000;expect(revealProgress(d,s,2000)).toBe(1);
 expect(s.openedIds).not.toContain(d.id);expect(revealProgress(d,initialRun(p),2000)).toBe(0);
});

