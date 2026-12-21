import {Button,InputNumber,Select,Switch} from 'antd';
import type {Project,Prop} from '../domain/types';
import {initialPose,motionPathError,targetPose} from '../domain/motion';
import {initialRun} from '../domain/puzzleEngine';

type Motion=NonNullable<Prop['motion']>;
export function MotionEditor({project,prop,editing,onChange,onStart,onExit}:{project:Project;prop:Prop;editing:boolean;playing:boolean;onChange:(patch:Partial<Prop>)=>void;onStart:()=>void;onExit:()=>void;onPreview:()=>void}){
 const initial=initialPose(prop),motion:Motion=prop.motion??{target:targetPose(prop)??initial,durationMs:800,easing:'easeInOut',reversible:false,trigger:{type:'direct'}};
 const update=(patch:Partial<Motion>)=>onChange({motion:{...motion,...patch}});
 const setPosition=(axis:'x'|'y'|'z',value:number|null)=>update({target:{...motion.target,position:{...motion.target.position,[axis]:value??0}}});
 const sourceOptions=motion.trigger.type==='mechanism'?project.props.filter(p=>['button','lever','rotary','pressurePlate'].includes(p.assetId)).map(p=>({value:p.id,label:`${p.name} · ${project.rooms.find(r=>r.id===p.roomId)?.name??''}`})):motion.trigger.type==='puzzle'?project.puzzles.map(p=>({value:p.id,label:p.name})):motion.trigger.type==='item'?project.props.filter(p=>p.pickup).map(p=>({value:p.id,label:p.name})):[];
 const pathIssue=prop.movable?motionPathError(project,initialRun(project),prop,motion.target):undefined;
 return <section className="property-group motion-editor"><h3>玩家机关运动 · A / B 姿态</h3>
  <div className="switch-row">允许玩家运行时移动 <Switch aria-label="允许玩家移动" checked={!!prop.movable} onChange={checked=>onChange({movable:checked,motion:checked?motion:prop.motion})}/></div>
  {prop.movable&&<>
   <p className="muted">A 为当前设计布局：X {initial.position.x.toFixed(2)} · Z {initial.position.z.toFixed(2)} · 旋转 {initial.yaw}°。目标 B 只存运动配置，不改 A。</p>
   <div className="property-grid"><label>目标 X（米）<InputNumber aria-label="运动目标 X" value={motion.target.position.x} onChange={v=>setPosition('x',v)} style={{width:'100%'}}/></label><label>目标 Y（米）<InputNumber aria-label="运动目标 Y" value={motion.target.position.y} onChange={v=>setPosition('y',v)} style={{width:'100%'}}/></label><label>目标 Z（米）<InputNumber aria-label="运动目标 Z" value={motion.target.position.z} onChange={v=>setPosition('z',v)} style={{width:'100%'}}/></label><label>目标旋转（度）<InputNumber aria-label="运动目标旋转" value={motion.target.yaw} onChange={v=>update({target:{...motion.target,yaw:v??0}})} style={{width:'100%'}}/></label></div>
   <div className="property-grid"><label>时长（毫秒）<InputNumber aria-label="运动时长" min={100} max={10000} step={100} value={motion.durationMs} onChange={v=>update({durationMs:Math.max(100,v??800)})} style={{width:'100%'}}/></label><label>缓动方式<Select aria-label="运动缓动" value={motion.easing} options={[{value:'easeInOut',label:'缓入缓出'},{value:'linear',label:'匀速'}]} onChange={value=>update({easing:value})}/></label></div>
   <div className="switch-row">允许再次触发复位到 A <Switch aria-label="允许运动复位" checked={motion.reversible} onChange={reversible=>update({reversible})}/></div>
   <label>触发方式<Select aria-label="运动触发方式" value={motion.trigger.type} options={[{value:'direct',label:'玩家直接触发'},{value:'mechanism',label:'按钮或拉杆触发'},{value:'puzzle',label:'谜题完成触发'},{value:'item',label:'指定物品使用后触发'}]} onChange={type=>update({trigger:{type,sourceId:undefined}})}/></label>
   {motion.trigger.type!=='direct'&&<label>触发来源<Select aria-label="运动触发来源" showSearch optionFilterProp="label" value={motion.trigger.sourceId} options={sourceOptions} placeholder="请选择真实实例或谜题" onChange={sourceId=>update({trigger:{...motion.trigger,sourceId}})}/></label>}
   {pathIssue&&<p role="alert" className="motion-warning">目标运动路径需要修正：{pathIssue}</p>}
   <div className="quick-actions"><Button type={editing?'primary':'default'} onClick={onStart}>在 3D 编辑目标 B</Button><Button onClick={()=>update({target:initial})}>从 A 复制到 B</Button><Button onClick={onExit}>编辑初始 A 姿态</Button>{editing&&<Button onClick={onExit}>退出目标编辑</Button>}</div>
  </>}
 </section>;
}
