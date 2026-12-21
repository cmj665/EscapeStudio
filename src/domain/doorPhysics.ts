import type {Project,Prop,Vector3} from './types';
import {doorMountedProp} from '../features/scene3d/sceneMath';
import {origin} from './map';
export const hasDoorLeaf=(p:Prop)=>p.reveal?.mode!=='leaf'&&['door','secretDoor','hiddenEntrance'].includes(p.assetId);
export function doorFrameHit(project:Project,p:Prop,point:Vector3,radius=.24){
 const room=project.rooms.find(r=>r.id===p.roomId);if(!room||!hasDoorLeaf(p))return false;
 const t=doorMountedProp(room,p).transform,at=origin(room),angle=t.yaw*Math.PI/180,dx=point.x-at.x-t.position.x,dz=point.z-at.z-t.position.z;
 const x=dx*Math.cos(angle)+dz*Math.sin(angle),z=-dx*Math.sin(angle)+dz*Math.cos(angle),w=p.bounds.width*p.transform.scale.x;
 return [-1,1].some(side=>{const u=x-side*.46*w,hw=.04*w,hd=(room.wallThickness??.2)/2;return (u-Math.max(-hw,Math.min(hw,u)))**2+(z-Math.max(-hd,Math.min(hd,z)))**2<radius**2});
}
/** Same hinge, leaf width and opening angle as the procedural door model. */
export function doorLeafHit(project:Project,p:Prop,amount:number,point:Vector3,radius=.24){
 const room=project.rooms.find(r=>r.id===p.roomId);if(!room||!hasDoorLeaf(p))return false;
 const mounted=doorMountedProp(room,p),at=origin(room),yaw=-mounted.transform.yaw*Math.PI/180;
 const w=p.bounds.width*p.transform.scale.x,d=p.bounds.depth*p.transform.scale.z;
 const hinge=p.wallMount?.hinge==='right'?1:-1,swing=p.wallMount?.swing==='out'?-1:1;
 const angle=hinge*swing*amount*(p.wallMount?.maxAngle??90)*Math.PI/180;
 const hx=hinge*.42*w,cx=hx-Math.cos(angle)*hinge*.42*w,cz=Math.sin(angle)*hinge*.42*w;
 const x=point.x-at.x-mounted.transform.position.x,z=point.z-at.z-mounted.transform.position.z;
 const lx=x*Math.cos(yaw)-z*Math.sin(yaw)-cx,lz=x*Math.sin(yaw)+z*Math.cos(yaw)-cz;
 const u=lx*Math.cos(angle)-lz*Math.sin(angle),v=lx*Math.sin(angle)+lz*Math.cos(angle);
 const hw=.42*w,hd=Math.max(.06,Math.min(.75,.08/(p.bounds.depth||.18)))*d/2;
 return (u-Math.max(-hw,Math.min(hw,u)))**2+(v-Math.max(-hd,Math.min(hd,v)))**2<radius**2;
}
