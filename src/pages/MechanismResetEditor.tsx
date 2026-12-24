import {initialRun} from '../domain/puzzleEngine';
import {motionPathError} from '../domain/motion';
import {Alert,Button,InputNumber,Select} from 'antd';
import type {Project,Prop,Puzzle} from '../domain/types';
import {defaultResetEffects,resetEffectError} from '../domain/mechanismReset';
import {EffectListEditor} from './EffectListEditor';

export function MechanismResetEditor({project,prop,puzzle,commit,onPreview}:{project:Project;prop:Prop;puzzle:Puzzle;commit:(fn:(p:Project)=>Project)=>void;onPreview?:(id:string)=>void}){
 const config=prop.reset,mode=config?.mode??'legacy',effects=config?.effects??defaultResetEffects(project,puzzle);
 const update=(patch:Partial<NonNullable<Prop['reset']>>)=>commit(p=>({...p,props:p.props.map(item=>item.id===prop.id?{...item,reset:{mode:config?.mode??'once',...config,...patch}}:item)}));
 const error=effects.map(e=>{const basic=resetEffectError(project,e);if(basic||e.type!=='MoveObject')return basic;const target=project.props.find(p=>p.id===e.targetId);if(!target)return '复位目标不存在';const state=initialRun(project),forward=puzzle.effects?.find(effect=>effect.type==='MoveObject'&&effect.targetId===target.id),pose=target.motion?.target??(forward?.type==='MoveObject'?{position:forward.position,yaw:forward.yaw??target.transform.yaw}:undefined);if(pose){state.positions[target.id]=pose.position;state.rotations![target.id]=pose.yaw}return motionPathError(project,state,target,{position:e.position,yaw:e.yaw??target.transform.yaw})}).find(Boolean);
 const preview=effects.flatMap(e=>{if(!('targetId'in e))return [];const target=project.props.find(p=>p.id===e.targetId);if(!target)return [];if(e.type==='HideObject'&&target.reveal)return [target];if(e.type==='MoveObject'&&target.motion)return [target];return []})[0];
 return <section className="mechanism-reset-editor"><h4>机关安全复位</h4>
  <label data-tour-id="mechanism-reset-mode">复位方式<Select aria-label="机关复位方式" value={mode} options={[{value:'legacy',label:'沿用旧规则'},{value:'once',label:'单次触发'},{value:'toggle',label:'再次操作时复位'},{value:'auto',label:'延时自动复位'}]} onChange={value=>value==='legacy'?commit(p=>({...p,props:p.props.map(item=>item.id===prop.id?{...item,reset:undefined}:item)})):update({mode:value as 'once'|'toggle'|'auto'})}/></label>
  {mode==='legacy'&&<p>未配置复位的旧项目保持原有触发行为。</p>}
  {mode==='once'&&<p>全部正向动作实际成功后才标记为已使用，执行失败可以重新尝试。</p>}
  {['toggle','auto'].includes(mode)&&<>
   {mode==='auto'&&<label>正向完成后的等待时间（毫秒）<InputNumber aria-label="自动复位等待时间" min={0} max={600000} step={100} value={config?.delayMs??3000} onChange={v=>update({delayMs:v??3000})}/></label>}
   <p>{mode==='auto'?'自动计时从正向动作全部实际成功完成后开始。暂停、阅读、密码及背包弹窗期间计时停止。':'正向执行完成后，再次操作开始安全复位；复位成功后可重新触发。'}</p>
   <label>安全阻挡处理<Select aria-label="复位阻挡处理" value={config?.blocked??'wait'} options={[{value:'wait',label:'等待安全后继续'},{value:'cancel',label:'安全取消本次复位，可手动重试'}]} onChange={blocked=>update({blocked})}/></label>
   <p>复位前及运动中检查玩家、门扇、家具、隐藏面板、整段通道，以及返回入口房间的合法路径。危险条件未解除时不会强制关闭或传送玩家。</p>
   <h4>复位动作列表</h4><p>{config?.effects?'使用下方显式动作配置。':'默认按触发前场景状态生成，下面展示创作 A 布局的默认方向。编辑后保存为显式配置。'}物品、背包、已完成谜题与永久奖励不会被自动撤销或重复发放。状态动作在修改成功后立即完成，动画时长仅用于运动动作。</p>
   <EffectListEditor project={project} effects={effects} reset onChange={effects=>update({effects})}/>
   <Button onClick={()=>update({effects:undefined})}>恢复自动生成复位动作</Button>
   {preview&&<Button onClick={()=>onPreview?.(preview.id)}>预览复位方向 B → A</Button>}
   {error&&<Alert type="error" showIcon role="alert" message={error}/>}
  </>}
 </section>;
}
