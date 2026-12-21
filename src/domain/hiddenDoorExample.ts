import {createProject,uid} from './projects';
import {assets,makeProp,makeRoom} from './scene';
import type {Prop} from './types';

/** An editable project fixture using the same instances, effects and motion configuration as any project. */
export function createHiddenDoorExample(mode:NonNullable<Prop['reveal']>['mode']='bookcase'){
 const p=createProject();p.name='书架后的秘密 · 暗门联动示例';p.settings.summary='找到墙边按钮，移开书架，进入隐藏档案室。';
 const room={...makeRoom(p.id,0),name:'藏书室',width:8,depth:8,height:3,origin:{x:0,z:0},spawn:{x:4,y:0,z:4,yaw:90}},target={...makeRoom(p.id,1),name:'隐藏档案室',width:8,depth:8,height:3,origin:{x:10,z:0},spawn:{x:1,y:0,z:4,yaw:90}};
 const make=(assetId:string,x:number,z:number)=>makeProp(room.id,assets.find(a=>a.id===assetId)!,x,z);
 const door=make('passage',8,4);door.name='书架后的暗门';door.bounds={width:1.2,height:2.1,depth:.2};door.placementType='wall';door.transform.yaw=90;door.wallMount={side:'right',offset:4,hinge:'left',swing:'in',maxAngle:90};door.targetRoomId=target.id;door.exitPosition={x:0,z:4};door.hidden=true;door.initialState='closed';door.reveal={mode,durationMs:1800,distance:2,easing:'easeInOut',afterReveal:'manual'};
 const button=make('button',5,3);button.name='藏书室按钮';button.reset={mode:'toggle',blocked:'wait'};
 const cover=make(mode==='custom'?'wardrobe':'shelf',7.55,4);cover.name=mode==='custom'?'遮挡档案柜':'遮挡书架';cover.bounds={width:1.6,height:2.3,depth:.5};cover.hidden=false;cover.collision=true;cover.transform.yaw=90;cover.movable=true;cover.motion={target:{position:{x:7.55,y:0,z:6.2},yaw:90},durationMs:1800,easing:'easeInOut',reversible:false,trigger:{type:'puzzle'}};
 const book=make('book',0,0);book.name='书架上的线索书';book.parentId=cover.id;book.placementType='surface';book.transform.position={x:.25,y:1.25,z:.12};book.pickup=false;book.clueText='按钮会让书架让开入口。';
 const withCover=mode==='bookcase'||mode==='custom';if(withCover)door.reveal.coverId=cover.id;
 const puzzleId=uid();cover.motion.trigger.sourceId=puzzleId;
 p.rooms=[room,target];p.entryRoomId=room.id;p.props=withCover?[door,button,cover,book]:[door,button];
 p.puzzles=[{id:puzzleId,roomId:room.id,propId:button.id,name:'藏书室暗门机关',description:'按下按钮移开遮挡物。',answerConfig:{type:'mechanism',mode:'ALL',mechanismIds:[button.id]},effects:[{type:'RevealObject',targetId:door.id},{type:'UnlockPassage',targetId:door.id},{type:'UnlockRoom',targetId:target.id}],hints:[],difficulty:'简单',estimatedMinutes:2,successFeedback:'藏书室暗门机关已启动',failureFeedback:'请检查遮挡物配置',rewards:[]}];
 p.story={world:'藏书室通往隐藏档案室。',playerRole:'探索者',finalGoal:'进入隐藏档案室',npcRoles:''};return p;
}
