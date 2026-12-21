import {expect,it} from 'vitest';
import {createProject} from '../domain/projects';
import {assets,makeProp,makeRoom} from '../domain/scene';
import {moveExisting,roomPose} from '../domain/hierarchy';
import {modelFit,roomAtWorld,transformError,worldPosition,worldToRoom} from '../features/scene3d/sceneMath';

const setup=()=>{const project=createProject(),room=makeRoom(project.id);project.rooms=[room];return{project,room}};
const asset=(id:string)=>assets.find(a=>a.id===id)!;

it('3D 世界位置由唯一实例层级和房间原点派生，2D 坐标可逆',()=>{
 let {project,room}=setup();room.origin={x:11,z:7};
 const desk=makeProp(room.id,asset('desk'),2,3),key=makeProp(room.id,asset('key'),4,4);
 project.props=[desk,key];project=moveExisting(project,key.id,desk.id,'surface').project!;
 project.props[0]={...desk,transform:{...desk.transform,yaw:90,scale:{x:2,y:1.5,z:1},position:{x:2,y:0,z:3}}};
 const child=project.props[1],pose=roomPose(project,child),world=worldPosition(project,child);
 expect(pose.position.y).toBeCloseTo(desk.bounds.height*1.5);
 expect(world).toEqual({x:11+pose.position.x,y:pose.position.y,z:7+pose.position.z});
 expect(worldToRoom(room,world)).toEqual(pose.position);
 expect(roomAtWorld(project,world.x,world.z)?.id).toBe(room.id);
 expect(project.props).toHaveLength(2);
});

it('3D 变换校验拒绝越界与非法缩放，容器物品使用局部槽位坐标',()=>{
 let {project,room}=setup();const safe=makeProp(room.id,asset('safe'),2,2),key=makeProp(room.id,asset('key'),4,4);
 project.props=[safe,key];
 expect(transformError(project,{...key,transform:{...key.transform,position:{x:100,y:0,z:1}}})).toContain('边界');
 expect(transformError(project,{...key,transform:{...key.transform,scale:{x:0,y:1,z:1}}})).toContain('缩放');
 project=moveExisting(project,key.id,safe.id,'inside','main').project!;
 const nested=project.props.find(p=>p.id===key.id)!;
 expect(transformError(project,nested)).toBe('');
 expect(transformError(project,{...nested,transform:{...nested.transform,position:{x:8,y:0,z:0}}})).toContain('槽位');
});

it('外部 GLB 模型按实体尺寸适配，尺寸无效则触发程序化模型降级',()=>{
 expect(modelFit({x:2,y:4,z:1},{width:1,height:2,depth:3})).toEqual({x:.5,y:.5,z:3});
 expect(()=>modelFit({x:0,y:2,z:1},{width:1,height:1,depth:1})).toThrow('模型尺寸无效');
});
