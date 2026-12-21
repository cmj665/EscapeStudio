import {usesCover,runtimeCoverClear,panelHit,coverAtTarget,panelObstacle,coverConfigurationError} from './hiddenDoor';
import type {Project,Prop,Vector3} from './types';
import type {RunState,RuntimeAction} from './puzzleEngine';
import {activePose,initialPose,interpolatePose,eased,motionPathError} from './motion';
import {doorLeafHit,hasDoorLeaf} from './doorPhysics';
import {revealProgress} from './reveal';

/** Runtime poses are authoritative in both WebGL and list mode. */
function motionReached(s:RunState,a:RuntimeAction,prop?:Prop):boolean{
 const e=a.effect;
 if(!prop)return false;
 if(e.type==='MoveObject'){const p=s.positions[prop.id];return !!p&&Math.hypot(p.x-e.position.x,p.y-e.position.y,p.z-e.position.z)<1e-6&&Math.abs((((s.rotations?.[prop.id]??0)-(e.yaw??a.fromYaw??0)+540)%360)-180)<1e-6}
 if(e.type==='OpenObject'||e.type==='CloseObject')return s.doorProgress?.[prop.id]===(e.type==='OpenObject'?1:0);
 if(e.type==='RevealObject')return revealProgress(prop,s)>=1;
 return e.type==='HideObject'&&s.hiddenOverrides[prop.id]===true;
}
export function advanceRuntimeMotion(project:Project,s:RunState,a:RuntimeAction,deltaMs:number,apply:(s:RunState,e:RuntimeAction['effect'])=>void,playerWorld?:Vector3):boolean{
 const e=a.effect,clock=s.actionClock??0,prop='targetId'in e?project.props.find(p=>p.id===e.targetId):undefined;
 s.doorProgress??={};
   const duration=Math.max(0,e.timing?.durationMs??(prop?.reveal?.durationMs??prop?.motion?.durationMs??500));
   const fraction=duration===0?1:Math.min(1,(clock-(a.startedAt??clock))/duration);
   if(prop&&e.type==='MoveObject'){const obstruction=motionPathError(project,s,prop,{position:e.position,yaw:e.yaw??a.fromYaw??0},playerWorld);if(obstruction&&!obstruction.includes('玩家')){a.status='FAILED';a.failureReason=obstruction;s.log.push({event:'ActionFailed',message:obstruction});return false}if(obstruction){a.startedAt=(a.startedAt??clock)+deltaMs;s.log.push({event:'ActionBlocked',message:obstruction});return false}const pose=interpolatePose({position:a.fromPosition!,yaw:a.fromYaw!},{position:e.position,yaw:e.yaw??a.fromYaw!},eased(fraction,prop.motion?.easing));s.positions[prop.id]=pose.position;(s.rotations??={})[prop.id]=pose.yaw}
   if(prop&&(e.type==='OpenObject'||e.type==='CloseObject')){const from=a.fromAmount??0,to=e.type==='OpenObject'?1:0,next=from+(to-from)*fraction;if(playerWorld&&hasDoorLeaf(prop)&&Array.from({length:Math.max(2,Math.ceil(Math.abs(next-(s.doorProgress[prop.id]??from))*90)+1)},(_,i,)=>{const count=Math.max(1,Math.ceil(Math.abs(next-(s.doorProgress![prop.id]??from))*90));return (s.doorProgress![prop.id]??from)+(next-(s.doorProgress![prop.id]??from))*i/count}).some(amount=>doorLeafHit(project,prop,amount,playerWorld))){a.startedAt=(a.startedAt??clock)+deltaMs;return false}s.doorProgress[prop.id]=next;if(fraction===1)apply(s,e)}
   if(prop&&(e.type==='RevealObject'||e.type==='HideObject')){
    if(e.type==='HideObject'&&usesCover(prop)){
     const cover=project.props.find(p=>p.id===prop.reveal?.coverId);if(!cover){a.status='FAILED';a.failureReason='遮挡物引用失效';return false}
     const status=a.linkedActionId?s.actionLifecycle?.[a.linkedActionId]:undefined;if(status==='FAILED'||status==='CANCELLED'){a.status='FAILED';a.failureReason='遮挡物归位失败';return false}if(a.linkedActionId&&status!=='COMPLETED')return false;
     const actual=activePose(cover,s),target=a.restoreCoverPose??initialPose(cover);if(Math.hypot(actual.position.x-target.position.x,actual.position.y-target.position.y,actual.position.z-target.position.z)>.001||Math.abs(((actual.yaw-target.yaw+540)%360)-180)>.001)return false;
     const geometry={...project,props:project.props.map(p=>p.id===cover.id?{...p,transform:{...p.transform,position:actual.position,yaw:actual.yaw}}:p)},error=coverConfigurationError(geometry,prop);
     if(error){a.status='FAILED';a.failureReason=error;s.log.push({event:'ActionFailed',message:error});return false}
     (s.revealAmounts??={})[prop.id]=0;apply(s,e);return true;
    }
    if(e.type==='RevealObject'&&usesCover(prop)){
     const status=a.linkedActionId?s.actionLifecycle?.[a.linkedActionId]:undefined;
     if(status==='FAILED'||status==='CANCELLED'){a.status='FAILED';a.failureReason='关联遮挡物运动失败或取消';s.log.push({event:'ActionFailed',message:a.failureReason});return false}
     if(a.linkedActionId?status!=='COMPLETED':!coverAtTarget(project,s,prop))return false;
     if(!coverAtTarget(project,s,prop)||!runtimeCoverClear(project,s,prop)){a.status='FAILED';a.failureReason='遮挡物已移动但入口通行空间不足';s.log.push({event:'ActionFailed',message:a.failureReason});return false}
     (s.revealAmounts??={})[prop.id]=1;return true;
    }
    const from=a.fromAmount??(e.type==='RevealObject'?0:1),to=e.type==='RevealObject'?1:0;
    if(prop.reveal&&!usesCover(prop)){const previous=s.revealAmounts?.[prop.id]??from,next=from+(to-from)*fraction,count=Math.max(1,Math.ceil(Math.abs(next-previous)*90));for(let i=1;i<=count;i++){const amount=previous+(next-previous)*i/count,obstacle=panelObstacle(project,s,prop,amount);if(obstacle){a.status='FAILED';a.failureReason=obstacle;s.log.push({event:'ActionFailed',message:obstacle});return false}if(playerWorld&&panelHit(project,prop,amount,playerWorld)){a.startedAt=(a.startedAt??clock)+deltaMs;return false}}}

    (s.revealAmounts??={})[prop.id]=from+(to-from)*fraction;
    if(fraction===1)apply(s,e);
   }
   return fraction===1&&motionReached(s,a,prop);
}
