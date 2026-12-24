import {linkHiddenDoorTrigger} from '../domain/simpleMechanism';
import {placementError} from '../domain/geometry';
import {useLearning} from '../store/useLearning';
import {Alert,App,Button,InputNumber,Select} from 'antd';
import type {Project,Prop} from '../domain/types';
import {coverClearsEntrance,hiddenDoorIssues,panelPoses,usesCover} from '../domain/hiddenDoor';
import {initialRun} from '../domain/puzzleEngine';
import {motionPathError} from '../domain/motion';
import {snapOpening} from '../features/scene3d/sceneMath';

export function HiddenDoorEditor({project,prop,commit,onLocate,onEditPanel}:{project:Project;prop:Prop;commit:(fn:(p:Project)=>Project)=>void;onLocate?:(id:string)=>void;onEditPanel?:(initial?:boolean)=>void}){
 const {message} = App.useApp();
 const reveal=prop.reveal??{mode:'slide' as const,durationMs:1800,distance:prop.bounds.width+.2,easing:'easeInOut' as const};
 const update=(patch:Partial<Prop>)=>commit(p=>({...p,props:p.props.map(item=>item.id===prop.id?{...item,...patch}:item)}));
 const change=(patch:Partial<typeof reveal>)=>update({reveal:{...reveal,...patch}});
 const cover=project.props.find(item=>item.id===reveal.coverId),room=project.rooms.find(r=>r.id===prop.roomId)!;
 const issue=hiddenDoorIssues(project,{...prop,reveal})[0]??(cover?.motion?motionPathError(project,initialRun(project),cover,cover.motion.target):undefined);
 const updateCover=(patch:Partial<NonNullable<Prop['motion']>>)=>{if(!cover)return;const motion=cover.motion??{target:{position:{...cover.transform.position},yaw:cover.transform.yaw},durationMs:reveal.durationMs,easing:reveal.easing,reversible:false,trigger:{type:'puzzle' as const}};commit(p=>({...p,props:p.props.map(item=>item.id===cover.id?{...item,movable:true,motion:{...motion,...patch}}:item)}))};
 const alignCover = () => {
  if (!cover) return;
  const mount = snapOpening(room, prop, prop.wallMount?.side);
  const yaw = mount.transform.yaw, radians = yaw * Math.PI / 180;
  const inset = cover.bounds.depth * cover.transform.scale.z / 2 + .22;
  const position = { x: mount.transform.position.x - Math.sin(radians) * inset, y: 0,
    z: mount.transform.position.z + Math.cos(radians) * inset };
  const next = { ...cover, transform: { ...cover.transform, position, yaw } };
  const error = placementError(room, next, project.props.filter(item => item.roomId === room.id && item.id !== prop.id && !item.parentId));
  if (error) { message.warning(error); return; }
  commit(p => ({ ...p, props: p.props.map(item => item.id === cover.id ? next : item) }));
  useLearning.getState().recordWalkthrough(project.id, 'cover-aligned', cover.id);
 };
 const suggestTarget = () => {
  if (!cover) return;
  const { position, yaw } = cover.transform;
  const radians = yaw * Math.PI / 180;
  const distance = (prop.bounds.width * prop.transform.scale.x + cover.bounds.width * cover.transform.scale.x) / 2 + .65;
  const state = initialRun(project);
  const targets = [distance, -distance].map(shift => ({
    position: { ...position, x: position.x + Math.cos(radians) * shift, z: position.z + Math.sin(radians) * shift },
    yaw,
  }));
  const target = targets.find(pose => coverClearsEntrance(project, prop, cover, pose) &&
    !motionPathError(project, state, cover, pose));
  if (!target) { message.warning('门洞两侧没有足够空间，请移开障碍物或手动填写 B 姿态坐标。'); return; }
  updateCover({ target });
 };
 const poseFields=(which:'initial'|'target')=>{const pose=which==='initial'?panelPoses({...prop,reveal}).a:panelPoses({...prop,reveal}).b,label=which==='initial'?'面板 A':'面板 B';return <fieldset><legend>{label} · 相对固定墙洞</legend><div className="property-grid">{(['x','y','z'] as const).map(axis=><label key={axis}>{axis.toUpperCase()} 米<InputNumber aria-label={`${label} ${axis.toUpperCase()}`} value={pose.position[axis]} step={.1} onChange={v=>change({[which]:{...pose,position:{...pose.position,[axis]:v??0}}})}/></label>)}<label>旋转（度）<InputNumber aria-label={`${label} 旋转`} value={pose.yaw} onChange={v=>change({[which]:{...pose,yaw:v??0}})}/></label></div></fieldset>};
 return <section className="hidden-door-editor"><h4>暗门隐藏与联动</h4>
  <label>初始隐藏<Select aria-label="入口初始隐藏" value={!!prop.hidden} options={[{value:true,label:'隐藏入口'},{value:false,label:'已显现'}]} onChange={hidden=>update({hidden})}/></label>
  <label data-tour-id='door-mode'>隐藏方式<Select aria-label="入口显现方式" value={reveal.mode??'slide'} options={[{value:'slide',label:'墙体滑动'},{value:'bookcase',label:'书架遮挡'},{value:'leaf',label:'隐藏门扇'},{value:'custom',label:'自定义遮挡物'}]} onChange={mode=>change({mode,coverId:undefined,initial:undefined,target:undefined})}/></label>
  <label>所属墙体<Select aria-label="暗门所属墙体" value={prop.wallMount?.side} placeholder="沿用最近墙体" options={[{value:'left',label:'左墙'},{value:'right',label:'右墙'},{value:'back',label:'后墙'},{value:'front',label:'前墙'}]} onChange={side=>{const next=snapOpening(room,prop,side);update({transform:next.transform,wallMount:next.wallMount})}}/></label>
  <label data-tour-id='door-room'>目标房间<Select aria-label="暗门目标房间" value={prop.targetRoomId} options={project.rooms.filter(r=>r.id!==prop.roomId).map(r=>({value:r.id,label:r.name}))} onChange={targetRoomId=>update({targetRoomId})}/></label>
  <label>初始锁定<Select aria-label="入口初始锁定" value={['locked','锁定'].includes(prop.initialState??'')} options={[{value:true,label:'初始锁定'},{value:false,label:'初始未锁定'}]} onChange={locked=>update({initialState:locked?'locked':'closed'})}/></label>
  {usesCover({...prop,reveal})?<>
   <label data-tour-id='door-cover'>关联遮挡物<Select allowClear aria-label="暗门遮挡物" showSearch optionFilterProp="label" value={reveal.coverId} options={project.props.filter(item=>item.id!==prop.id&&!item.parentId&&!item.reveal&&!item.targetRoomId&&item.roomId===prop.roomId&&(reveal.mode==='bookcase'?['shelf','bookshelf'].includes(item.assetId):item.collision!==false&&item.bounds.height*item.transform.scale.y>=prop.bounds.height*prop.transform.scale.y)).map(item=>({value:item.id,label:`${item.name} · ${project.rooms.find(r=>r.id===item.roomId)?.name}`}))} onChange={coverId=>change({coverId})}/></label>
   {cover&&<><Button data-tour-id='door-align' onClick={alignCover}>将书架对齐门洞</Button><p>A姿态沿用「{cover.name}」的真实场景布局。B姿态沿用该家具的运动配置，显现动作自动等待家具实际到位。</p><p>A · X {cover.transform.position.x} · Y {cover.transform.position.y} · Z {cover.transform.position.z} · 旋转 {cover.transform.yaw}°</p><Button onClick={()=>onLocate?.(cover.id)}>定位并编辑遮挡物 A/B</Button><fieldset data-tour-id='door-b'><legend>遮挡物 B · 共用家具目标姿态</legend><Button onClick={suggestTarget}>设置沿墙移开的 B 姿态</Button><div className="property-grid">{(['x','y','z'] as const).map(axis=><label key={axis}>{axis.toUpperCase()} 米<InputNumber aria-label={`遮挡物 B ${axis.toUpperCase()}`} value={cover.motion?.target.position[axis]??cover.transform.position[axis]} onChange={v=>updateCover({target:{position:{...(cover.motion?.target.position??cover.transform.position),[axis]:v??0},yaw:cover.motion?.target.yaw??cover.transform.yaw}})}/></label>)}<label>旋转（度）<InputNumber aria-label="遮挡物 B 旋转" value={cover.motion?.target.yaw??cover.transform.yaw} onChange={v=>updateCover({target:{position:cover.motion?.target.position??cover.transform.position,yaw:v??0}})}/></label></div></fieldset><label data-tour-id='door-duration'>运动时长（毫秒）<InputNumber aria-label="遮挡运动时长" min={0} value={cover.motion?.durationMs??reveal.durationMs} onChange={v=>updateCover({durationMs:v??1800})}/></label><label>运动缓动<Select aria-label="遮挡运动缓动" value={cover.motion?.easing??reveal.easing} options={[{value:'linear',label:'匀速'},{value:'easeInOut',label:'缓入缓出'}]} onChange={easing=>updateCover({easing})}/></label><p>目标 B · X {cover.motion?.target.position.x??'未配置'} · Z {cover.motion?.target.position.z??'未配置'} · 旋转 {cover.motion?.target.yaw??'未配置'}°</p></>}
  </>:<>
   {poseFields('initial')}{poseFields('target')}
   <Button onClick={()=>onEditPanel?.(true)}>画布编辑面板 A</Button><Button onClick={()=>onEditPanel?.(false)}>画布编辑面板 B</Button><Button onClick={()=>change({target:structuredClone(panelPoses({...prop,reveal}).a)})}>从面板 A 复制到 B</Button>
   <label>沿墙移动方向<Select aria-label="面板移动方向" value={reveal.direction??'right'} options={[{value:'left',label:'向左'},{value:'right',label:'向右'}]} onChange={direction=>change({direction,target:undefined})}/></label>
   <label>滑动距离（米）<InputNumber aria-label="面板滑动距离" value={reveal.distance} onChange={distance=>change({distance:distance??1,target:undefined})}/></label>
   <label>显现时长（毫秒）<InputNumber aria-label="显现时长" min={0} max={30000} value={reveal.durationMs} onChange={v=>change({durationMs:v??1800})}/></label><label>缓动方式<Select aria-label="显现缓动" value={reveal.easing} options={[{value:'linear',label:'匀速'},{value:'easeInOut',label:'缓入缓出'}]} onChange={easing=>change({easing})}/></label>
  </>}
  <label>显现后的行为<Select aria-label="显现后的行为" value={reveal.afterReveal??'manual'} options={[{value:'manual',label:'显现后手动打开'},{value:'open',label:'显现成功后自动打开'}]} onChange={afterReveal=>change({afterReveal})}/></label>
  <label data-tour-id='door-trigger'>添加触发机关<Select<string> aria-label="暗门触发机关" placeholder="选择按钮或拉杆，保留已有奖励" value={undefined} options={project.props.filter(item=>['button','lever','rotary','pressurePlate'].includes(item.assetId)).map(item=>({value:item.id,label:`${item.name} · ${project.rooms.find(r=>r.id===item.roomId)?.name}`}))} onChange={source=>commit(p=>linkHiddenDoorTrigger(p,source,prop.id))}/></label>
  <p>触发条件由现有机关或谜题的“显示对象”效果决定。</p>{project.puzzles.filter(q=>q.effects?.some(e=>e.type==='RevealObject'&&e.targetId===prop.id)).map(q=><p key={q.id}>{q.name}{q.propId&&<Button size="small" onClick={()=>onLocate?.(q.propId!)}>定位触发对象</Button>}</p>)}
  {issue&&<Alert type="warning" showIcon role="alert" message={issue}/>}
 </section>;
}
