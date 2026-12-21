import type {Project,Prop,Vector3} from './types';
import type {RunState} from './puzzleEngine';
import {activePose,eased,interpolatePose,type MotionPose} from './motion';
import {doorMountedProp,mountedOpening,wallThickness} from '../features/scene3d/sceneMath';
import {origin} from './map';
import {corridors,corridorDistance} from './corridors';

export const usesCover=(p:Prop)=>['bookcase','custom'].includes(p.reveal?.mode??'slide');
export function panelPoses(p:Prop):{a:MotionPose;b:MotionPose}{
 const w=p.bounds.width*p.transform.scale.x;
 return {a:p.reveal?.initial??{position:{x:0,y:0,z:0},yaw:0},b:p.reveal?.target??(p.reveal?.mode==='leaf'?{position:{x:-w/2,y:0,z:w/2},yaw:90}:{position:{x:(p.reveal?.direction==='left'?-1:1)*(p.reveal?.distance??w+.2),y:0,z:0},yaw:0})};
}
export function panelPose(p:Prop,amount:number){const {a,b}=panelPoses(p);return interpolatePose(a,b,eased(amount,p.reveal?.easing))}
export function pointHitsPose(pose:MotionPose,width:number,depth:number,point:Vector3,radius=.24){
 const angle=pose.yaw*Math.PI/180,dx=point.x-pose.position.x,dz=point.z-pose.position.z,x=dx*Math.cos(angle)+dz*Math.sin(angle),z=-dx*Math.sin(angle)+dz*Math.cos(angle);
 return (x-Math.max(-width/2,Math.min(width/2,x)))**2+(z-Math.max(-depth/2,Math.min(depth/2,z)))**2<=radius**2;
}
/** Panel poses are opening-local. The opening itself remains fixed on the shared wall mount. */
export function panelRoomPose(project:Project,p:Prop,amount:number):MotionPose{
 const room=project.rooms.find(r=>r.id===p.roomId)!,base=doorMountedProp(room,p).transform,local=panelPose(p,amount),yaw=base.yaw*Math.PI/180;
 return {position:{x:base.position.x+local.position.x*Math.cos(yaw)-local.position.z*Math.sin(yaw),y:base.position.y+local.position.y,z:base.position.z+local.position.x*Math.sin(yaw)+local.position.z*Math.cos(yaw)},yaw:base.yaw+local.yaw};
}
export function panelLocalPose(project:Project,p:Prop,pose:MotionPose):MotionPose{
 const room=project.rooms.find(r=>r.id===p.roomId)!,base=doorMountedProp(room,p).transform,yaw=base.yaw*Math.PI/180,dx=pose.position.x-base.position.x,dz=pose.position.z-base.position.z;
 return {position:{x:dx*Math.cos(yaw)+dz*Math.sin(yaw),y:pose.position.y-base.position.y,z:-dx*Math.sin(yaw)+dz*Math.cos(yaw)},yaw:pose.yaw-base.yaw};
}
export function panelHit(project:Project,p:Prop,amount:number,world:Vector3,radius=.24){
 const room=project.rooms.find(r=>r.id===p.roomId);if(!room)return false;const at=origin(room);
 return pointHitsPose(panelRoomPose(project,p,amount),p.bounds.width*p.transform.scale.x,wallThickness(room),{...world,x:world.x-at.x,z:world.z-at.z},radius);
}
function entrancePoints(project:Project,p:Prop){
 const room=project.rooms.find(r=>r.id===p.roomId)!,base=doorMountedProp(room,p).transform,yaw=base.yaw*Math.PI/180;
 // The central walking lane includes the approach, threshold and corridor seam.
 return [-.3,0,.3].map(z=>({x:base.position.x-z*Math.sin(yaw),y:0,z:base.position.z+z*Math.cos(yaw)}));
}
export function coverClearsEntrance(project:Project,door:Prop,cover:Prop,pose:MotionPose){return entrancePoints(project,door).every(point=>!pointHitsPose(pose,cover.bounds.width*cover.transform.scale.x,cover.bounds.depth*cover.transform.scale.z,point,.25))}
export function coverConfigurationError(project:Project,door:Prop):string|undefined{
 const cover=project.props.find(p=>p.id===door.reveal?.coverId);
 if(!cover)return '关联遮挡物不存在，请重新选择真实实例';
 if(cover.id===door.id||cover.parentId||cover.roomId!==door.roomId||cover.reveal||cover.targetRoomId)return '遮挡物必须是同房间的根家具，不能引用入口自身或形成循环依赖';
 if(door.reveal?.mode==='bookcase'&&!['bookshelf','shelf'].includes(cover.assetId))return '书架遮挡方式必须引用真实书架';
 if(cover.visible===false||cover.hidden||cover.collision===false)return '遮挡物必须初始可见并参与碰撞';
 const room=project.rooms.find(r=>r.id===door.roomId);if(!room)return '所属房间不存在';
 const base=doorMountedProp(room,door).transform,w=door.bounds.width*door.transform.scale.x;
 if(cover.transform.position.y>.02||cover.transform.position.y+cover.bounds.height*cover.transform.scale.y<door.bounds.height*door.transform.scale.y-.02)return '遮挡物高度不足以完整遮挡入口';
 const yaw=base.yaw*Math.PI/180;
 for(const x of [-w/2,0,w/2]){const point={x:base.position.x+x*Math.cos(yaw),y:0,z:base.position.z+x*Math.sin(yaw)};const normalDistance=Math.abs(-(cover.transform.position.x-base.position.x)*Math.sin(yaw)+(cover.transform.position.z-base.position.z)*Math.cos(yaw));if(normalDistance>cover.bounds.depth*cover.transform.scale.z/2+.65||!pointHitsPose({position:cover.transform.position,yaw:cover.transform.yaw},cover.bounds.width*cover.transform.scale.x,cover.bounds.depth*cover.transform.scale.z+.95,point,0))return 'A姿态遮挡面积或位置不足，入口未被完整覆盖'}
 if(!cover.motion)return '遮挡物尚未设置目标B姿态';
 if(!coverClearsEntrance(project,door,cover,cover.motion.target))return '目标B姿态仍阻挡入口，请移开遮挡物';
 return undefined;
}
export function hiddenDoorIssues(project:Project,door:Prop):string[]{
 if(!door.reveal)return [];
 if(usesCover(door)){const error=coverConfigurationError(project,door);return error?[error]:[]}
 const room=project.rooms.find(r=>r.id===door.roomId);if(!room)return ['所属房间不存在'];
 const {a,b}=panelPoses(door),values=[...Object.values(a.position),a.yaw,...Object.values(b.position),b.yaw];
 if(values.some(v=>!Number.isFinite(v)))return ['面板姿态包含无效数值'];
 const issues:string[]=[],w=door.bounds.width*door.transform.scale.x;
 if(Math.abs(a.position.x)>.01||Math.abs(a.position.y)>.01||Math.abs(a.position.z)>.01||Math.abs(a.yaw)>.01)issues.push('A姿态必须覆盖墙洞，当前偏移或旋转会露出入口');
 const mount=mountedOpening(room,door),target=panelRoomPose(project,door,1),size=w/2;
 if(mount){const along=['left','right'].includes(mount.side)?target.position.z:target.position.x,length=['left','right'].includes(mount.side)?room.depth:room.width;if(along-size<-.01||along+size>length+.01)issues.push('目标B姿态沿墙越界')}
 if(b.position.y<0||b.position.y+door.bounds.height*door.transform.scale.y>room.height+.01)issues.push('目标B姿态高度越界');
 const yaw=target.yaw*Math.PI/180,at=origin(room),margin=wallThickness(room),path=corridors(project).find(path=>path.id===door.id);
 for(const x of [-w/2,w/2])for(const z of [-margin/2,margin/2]){const world={x:at.x+target.position.x+x*Math.cos(yaw)-z*Math.sin(yaw),y:0,z:at.z+target.position.z+x*Math.sin(yaw)+z*Math.cos(yaw)};
  const inRoom=project.rooms.filter(r=>r.id===room.id||r.id===door.targetRoomId).some(r=>{const o=origin(r);return world.x>=o.x-margin&&world.x<=o.x+r.width+margin&&world.z>=o.z-margin&&world.z<=o.z+r.depth+margin});
  const inCorridor=path&&corridorDistance(world,path).distance<=path.width/2+margin&&corridorDistance(world,path).overhang<=margin;
  if(!inRoom&&!inCorridor&&!issues.includes('目标B姿态超出房间和关联通道'))issues.push('目标B姿态超出房间和关联通道');
 }
 if(entrancePoints(project,door).some(point=>pointHitsPose(target,w,wallThickness(room),point,.25)))issues.push('目标B姿态仍阻挡入口');
 return issues;
}
export function runtimeCoverClear(project:Project,state:RunState,door:Prop){
 const cover=project.props.find(p=>p.id===door.reveal?.coverId);if(!cover)return false;
 return project.props.filter(p=>p.roomId===door.roomId&&p.id!==door.id&&!p.parentId&&p.collision!==false&&!state.inventoryIds.includes(p.id)&&!((state.hiddenOverrides[p.id]??p.hidden)&&!state.discoveredIds.includes(p.id))).every(p=>coverClearsEntrance(project,door,p,activePose(p,state)));
}
export function coverAtTarget(project:Project,state:RunState,door:Prop){const cover=project.props.find(p=>p.id===door.reveal?.coverId);if(!cover?.motion)return false;const actual=activePose(cover,state),target=cover.motion.target;return Math.hypot(actual.position.x-target.position.x,actual.position.y-target.position.y,actual.position.z-target.position.z)<.001&&Math.abs(((actual.yaw-target.yaw+540)%360)-180)<.001}
function rectanglesOverlap(a:MotionPose,aw:number,ad:number,b:MotionPose,bw:number,bd:number){
 const axes=(yaw:number)=>{const t=yaw*Math.PI/180;return [[Math.cos(t),Math.sin(t)],[-Math.sin(t),Math.cos(t)]]};
 const aa=axes(a.yaw),ba=axes(b.yaw),dx=b.position.x-a.position.x,dz=b.position.z-a.position.z;
 return [...aa,...ba].every(([x,z])=>Math.abs(dx*x+dz*z)<aw/2*Math.abs(aa[0][0]*x+aa[0][1]*z)+ad/2*Math.abs(aa[1][0]*x+aa[1][1]*z)+bw/2*Math.abs(ba[0][0]*x+ba[0][1]*z)+bd/2*Math.abs(ba[1][0]*x+ba[1][1]*z)-.005);
}
export function panelObstacle(project:Project,state:RunState,door:Prop,amount:number):string|undefined{
 const room=project.rooms.find(r=>r.id===door.roomId)!;const pose=panelRoomPose(project,door,amount);
 for(const other of project.props){if(other.id===door.id||other.roomId!==door.roomId||other.parentId||other.targetRoomId||other.collision===false||state.inventoryIds.includes(other.id)||(state.hiddenOverrides[other.id]??other.hidden))continue;
  const otherPose=activePose(other,state);if(otherPose.position.y>=pose.position.y+door.bounds.height*door.transform.scale.y||otherPose.position.y+other.bounds.height*other.transform.scale.y<=pose.position.y)continue;
  if(rectanglesOverlap(pose,door.bounds.width*door.transform.scale.x,wallThickness(room),otherPose,other.bounds.width*other.transform.scale.x,other.bounds.depth*other.transform.scale.z))return `隐藏面板运动被「${other.name}」阻挡`;
 }
}
