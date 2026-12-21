import {expect,it} from 'vitest';
import {createProject} from '../domain/projects';
import {assets,makeProp,makeRoom} from '../domain/scene';
import {doorMountedProp,openingError,snapOpening,wallCuts,wallThickness} from '../features/scene3d/sceneMath';

it('同一厚墙可派生多个不重叠门洞，移动和删除门自动恢复墙段',()=>{
 const project=createProject(),room=makeRoom(project.id,0);room.width=8;room.depth=6;room.height=3;room.wallThickness=.28;project.rooms=[room];
 const asset=assets.find(a=>a.id==='door')!;
 const first=snapOpening(room,makeProp(room.id,asset,1.5,.12)),second=snapOpening(room,makeProp(room.id,asset,5,.12));
 project.props=[first,second];expect(wallThickness(room)).toBe(.28);expect(openingError(project,first)).toBeUndefined();
 const cuts=wallCuts(project,room,'back');expect(cuts.filter(c=>c.bottom===0)).toHaveLength(3);expect(cuts.filter(c=>c.bottom>0)).toHaveLength(2);
 const moved=snapOpening(room,{...first,transform:{...first.transform,position:{x:3,y:0,z:.1}}});project.props=[moved,second];
 expect(wallCuts(project,room,'back').some(c=>c.bottom===0&&c.start<=1.5&&c.end>=1.5)).toBe(true);
 project.props=[second];expect(wallCuts(project,room,'back').filter(c=>c.bottom>0)).toHaveLength(1);
});

it('门必须靠墙且不能与其他门洞重叠',()=>{
 const project=createProject(),room=makeRoom(project.id,0);room.width=8;room.depth=6;project.rooms=[room];const asset=assets.find(a=>a.id==='door')!;
 const first=snapOpening(room,makeProp(room.id,asset,2,.1));project.props=[first];
 const overlap=snapOpening(room,makeProp(room.id,asset,2.2,.1));expect(openingError(project,overlap)).toContain('重叠');
 const floating=makeProp(room.id,asset,4,3);expect(openingError(project,floating)).toContain('墙体');
});

it('旧门渲染姿态与墙洞中心完全一致且不改动持久化位置',()=>{
 const project=createProject(),room=makeRoom(project.id,0);room.width=6;room.depth=6;project.rooms=[room];
 const door=makeProp(room.id,assets.find(a=>a.id==='door')!,5.7,3);project.props=[door];
 const mounted=doorMountedProp(room,door);expect(mounted.transform.position.x).toBe(6);expect(mounted.transform.position.z).toBe(3);
 expect(door.transform.position.x).toBe(5.7);expect(wallCuts(project,room,'right').filter(piece=>piece.bottom>0)).toHaveLength(1);
});
