import type {Project,Prop,Room,Vector3} from '../../domain/types';
import {roomPose} from '../../domain/hierarchy';
import {origin} from '../../domain/map';
import {connectionKinds} from '../../domain/map';
import {placementError} from '../../domain/geometry';

/** 3D world axes stay X/right, Y/up, Z/depth; room origins live in XZ. */
export function worldPosition(project:Project,prop:Prop):Vector3{
  const room=project.rooms.find(r=>r.id===prop.roomId);
  if(!room)throw new Error('所属房间不存在');
  const pose=roomPose(project,doorMountedProp(room,prop)).position,at=origin(room);
  return{x:at.x+pose.x,y:pose.y,z:at.z+pose.z};
}
export function roomAtWorld(project:Project,x:number,z:number):Room|undefined{
  return project.rooms.find(room=>{const at=origin(room);return x>=at.x&&x<=at.x+room.width&&z>=at.z&&z<=at.z+room.depth});
}
export function worldToRoom(room:Room,point:Vector3):Vector3{
  const at=origin(room);return{x:point.x-at.x,y:point.y,z:point.z-at.z};
}
export function modelFit(source:Vector3,bounds:{width:number;height:number;depth:number}):Vector3{
  if([source.x,source.y,source.z].some(v=>!Number.isFinite(v)||v<=0))throw new Error('模型尺寸无效');
  return{x:bounds.width/source.x,y:bounds.height/source.y,z:bounds.depth/source.z};
}
export function transformError(project:Project,prop:Prop):string{
  const room=project.rooms.find(r=>r.id===prop.roomId);
  if(!room)return '所属房间不存在';
  if(isOpening(prop))return openingError(project,prop)??'';
  const t=prop.transform;
  if(![t.position.x,t.position.y,t.position.z,t.yaw,t.pitch??0,t.roll??0,t.scale.x,t.scale.y,t.scale.z].every(Number.isFinite)||Object.values(t.scale).some(v=>v<=0))return '三维变换包含无效数值或缩放比例';
  if(!prop.parentId)return placementError(room,prop,project.props.filter(x=>x.roomId===room.id&&!x.parentId&&x.id!==prop.id));
  const parent=project.props.find(x=>x.id===prop.parentId);
  if(!parent)return '父组件不存在';
  if(parent.roomId!==prop.roomId)return '父组件与物品不在同一房间';
  if(prop.placementType==='inside'){
    const slot=parent.storageSlots?.find(x=>x.id===prop.slotId);
    if(!slot)return '容器槽位不存在';
    const half={x:prop.bounds.width*t.scale.x/2,y:prop.bounds.height*t.scale.y/2,z:prop.bounds.depth*t.scale.z/2};
    if(Math.abs(t.position.x-slot.position.x)+half.x>slot.bounds.width/2||Math.abs(t.position.z-slot.position.z)+half.z>slot.bounds.depth/2||t.position.y<slot.position.y||t.position.y+half.y*2>slot.position.y+slot.bounds.height)return '物品超出容器槽位，请调整位置或尺寸';
  }
  const world=roomPose(project,prop).position;
  if(world.y<-.01||world.y+prop.bounds.height*t.scale.y>room.height+.01)return '物品超出房间高度';
  return '';
}

export type WallSide='left'|'right'|'back'|'front';
export const wallThickness=(room:Room)=>Math.max(.08,Math.min(.6,room.wallThickness??.2));
export const isOpening=(prop:Prop)=>connectionKinds.includes(prop.assetId as typeof connectionKinds[number]);
export function nearestWall(room:Room,point:Vector3){const options:[WallSide,number][]=[['left',Math.abs(point.x)],['right',Math.abs(room.width-point.x)],['back',Math.abs(point.z)],['front',Math.abs(room.depth-point.z)]];options.sort((a,b)=>a[1]-b[1]);const side=options[0][0];return{side,distance:options[0][1],offset:side==='left'||side==='right'?point.z:point.x}}
export function mountedOpening(room:Room,prop:Prop){if(!isOpening(prop)||prop.roomId!==room.id)return;const hit=prop.wallMount??nearestWall(room,prop.transform.position);if(!('distance'in hit)||hit.distance<=1.25)return{side:hit.side,offset:hit.offset,width:prop.bounds.width,height:prop.bounds.height}}
export function openingError(project:Project,prop:Prop):string|undefined{
 if(!isOpening(prop))return;const room=project.rooms.find(r=>r.id===prop.roomId);if(!room)return '门所属房间不存在';const mounted=mountedOpening(room,prop);if(!mounted)return '门必须安装在墙体上，请拖到房间边缘';const length=mounted.side==='left'||mounted.side==='right'?room.depth:room.width;
 if(mounted.offset-mounted.width/2<.2||mounted.offset+mounted.width/2>length-.2)return '门洞过于靠近墙角或超出墙体';if(mounted.height>room.height-.1)return '门洞高度超过墙体';
 for(const other of project.props){if(other.id===prop.id||other.roomId!==room.id)continue;const opening=mountedOpening(room,other);if(opening?.side===mounted.side&&Math.abs(opening.offset-mounted.offset)<(opening.width+mounted.width)/2+.08)return `门洞与「${other.name}」重叠`}
 return undefined;
}
export function snapOpening(room:Room,prop:Prop,sideOverride?:WallSide):Prop{const hit=nearestWall(room,prop.transform.position),side=sideOverride??hit.side,offset=side==='left'||side==='right'?prop.transform.position.z:prop.transform.position.x,point={...prop.transform.position};if(side==='left')point.x=0;if(side==='right')point.x=room.width;if(side==='back')point.z=0;if(side==='front')point.z=room.depth;return{...prop,placementType:'wall',collision:true,wallMount:{side,offset,hinge:prop.wallMount?.hinge??'left',swing:prop.wallMount?.swing??'in',maxAngle:prop.wallMount?.maxAngle??90,frameMaterial:prop.wallMount?.frameMaterial,leafMaterial:prop.wallMount?.leafMaterial},transform:{...prop.transform,position:point,yaw:side==='left'?-90:side==='right'?90:side==='back'?0:180}}}
/** Projects legacy near-wall doors onto the exact opening center without changing their instance ID. */
export function doorMountedProp(room:Room,prop:Prop):Prop{const opening=mountedOpening(room,prop);if(!opening)return prop;const point={...prop.transform.position};if(opening.side==='left')point.x=0;if(opening.side==='right')point.x=room.width;if(opening.side==='back')point.z=0;if(opening.side==='front')point.z=room.depth;if(opening.side==='left'||opening.side==='right')point.z=opening.offset;else point.x=opening.offset;const yaw=opening.side==='left'?-90:opening.side==='right'?90:opening.side==='back'?0:180;return{...prop,transform:{...prop.transform,position:point,yaw}}}
export function connectionExit(project:Project,prop:Prop,target:Room){if(prop.exitPosition)return prop.exitPosition;const source=project.rooms.find(r=>r.id===prop.roomId);if(!source)return;const a=origin(source),b=origin(target),mounted=doorMountedProp(source,prop).transform.position,world={x:a.x+mounted.x,z:a.z+mounted.z},clamp=(v:number,max:number)=>Math.max(.5,Math.min(max-.5,v));if(world.x<b.x)return{x:0,z:clamp(world.z-b.z,target.depth)};if(world.x>b.x+target.width)return{x:target.width,z:clamp(world.z-b.z,target.depth)};if(world.z<b.z)return{x:clamp(world.x-b.x,target.width),z:0};return{x:clamp(world.x-b.x,target.width),z:target.depth}}
/** Editor and player derive the same thick wall segments from opening instances. */
export function wallCuts(project:Project,room:Room,side:WallSide){
 const length=side==='left'||side==='right'?room.depth:room.width;
 const openings=project.props.flatMap(prop=>{const own=mountedOpening(room,prop);if(own?.side===side)return[{center:own.offset,width:own.width,height:Math.min(room.height,own.height)}];const exit=prop.targetRoomId===room.id?connectionExit(project,prop,room):undefined;if(exit){const q={x:exit.x,y:0,z:exit.z},hit=nearestWall(room,q);if(hit.side===side&&hit.distance<1.25)return[{center:hit.offset,width:prop.bounds.width,height:Math.min(room.height,prop.bounds.height)}]}return[]});
 const intervals=openings.map(o=>({...o,start:Math.max(0,o.center-o.width/2),end:Math.min(length,o.center+o.width/2)})).sort((a,b)=>a.start-b.start);
 const pieces:{start:number;end:number;bottom:number;top:number}[]=[];let cursor=0;
 for(const gate of intervals){if(gate.start>cursor)pieces.push({start:cursor,end:gate.start,bottom:0,top:room.height});if(gate.height<room.height)pieces.push({start:gate.start,end:gate.end,bottom:gate.height,top:room.height});cursor=Math.max(cursor,gate.end)}
 if(cursor<length)pieces.push({start:cursor,end:length,bottom:0,top:room.height});return pieces;
}
