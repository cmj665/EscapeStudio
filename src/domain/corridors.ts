import type {Project,Vector3} from './types';
import {connections,origin} from './map';
import {connectionExit,doorMountedProp,nearestWall} from '../features/scene3d/sceneMath';

export interface Corridor {id:string;sourceId:string;targetId:string;from:Vector3;to:Vector3;width:number;height:number;hidden:boolean;bidirectional:boolean}
export function corridors(project:Project):Corridor[]{return connections(project).flatMap(link=>{
 const source=project.rooms.find(r=>r.id===link.roomId),target=project.rooms.find(r=>r.id===link.targetRoomId);if(!source||!target)return[];const end=connectionExit(project,link,target);if(!end)return[];
 const start=doorMountedProp(source,link).transform.position,exit={x:end.x,y:0,z:end.z},side=nearestWall(target,exit).side;
 if(side==='left')exit.x=0;if(side==='right')exit.x=target.width;if(side==='back')exit.z=0;if(side==='front')exit.z=target.depth;
 const a=origin(source),b=origin(target);return[{id:link.id,sourceId:source.id,targetId:target.id,from:{x:a.x+start.x,y:0,z:a.z+start.z},to:{x:b.x+exit.x,y:0,z:b.z+exit.z},width:Math.max(1.2,link.bounds.width),height:Math.max(2.1,link.bounds.height),hidden:!!link.hidden,bidirectional:link.bidirectional!==false}]
})}
export function corridorDistance(point:Vector3,corridor:Corridor){const {from:a,to:b}=corridor,dx=b.x-a.x,dz=b.z-a.z,length=Math.hypot(dx,dz);if(length<.001)return{distance:Math.hypot(point.x-a.x,point.z-a.z),fraction:0,overhang:0};const along=((point.x-a.x)*dx+(point.z-a.z)*dz)/length;return{distance:Math.abs((point.x-a.x)*dz-(point.z-a.z)*dx)/length,fraction:along/length,overhang:Math.max(0,-along,along-length)}}
