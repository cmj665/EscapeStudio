import {Button,Input,InputNumber,Select} from 'antd';
import type {Effect,Project} from '../domain/types';
import {resetActionTypes,resetEffectError} from '../domain/mechanismReset';

const labels:Partial<Record<Effect['type'],string>>={UnlockObject:'解锁对象',LockObject:'锁定对象',UnlockPassage:'解锁通道',OpenObject:'打开对象',CloseObject:'关闭对象',RevealObject:'显示对象',HideObject:'恢复隐藏',ActivateMechanism:'启用机关状态',DeactivateMechanism:'恢复未启用状态',UnlockRoom:'解锁房间',GrantItem:'给予物品',MoveObject:'移动对象',ShowMessage:'显示消息',CompleteGame:'完成通关'};
const normalTypes:Effect['type'][]=['UnlockObject','OpenObject','RevealObject','UnlockRoom','GrantItem','MoveObject','ShowMessage','CompleteGame'];
function fresh(type:Effect['type']):Effect{return type==='ShowMessage'?{type,message:''}:type==='CompleteGame'?{type}:type==='MoveObject'?{type,targetId:'',position:{x:0,y:0,z:0}}:{type,targetId:''} as Effect}

/** Shared by forward and reset lists, including the original copy/reorder and timing controls. */
export function EffectListEditor({project,effects,onChange,reset=false}:{project:Project;effects:Effect[];onChange:(effects:Effect[])=>void;reset?:boolean}){
 const prefix=reset?'复位':'',update=(index:number,effect:Effect)=>onChange(effects.map((e,i)=>i===index?effect:e));
 return <div className="effect-list-editor">{effects.map((effect,i)=>{
  const prop='targetId'in effect?project.props.find(p=>p.id===effect.targetId):undefined;
  const timing=effect.timing??{mode:'after' as const,delayMs:0,durationMs:prop?.motion?.durationMs??prop?.reveal?.durationMs??500};
  const targetOptions=reset?project.props.filter(p=>!resetEffectError(project,{...effect,targetId:p.id} as Effect)):[...project.props,...project.rooms];
  return <div className="mechanism-effect" key={i}>
   <Select aria-label={`${prefix}效果类型 ${i+1}`} value={effect.type} options={(reset?[...resetActionTypes]:[...new Set([...normalTypes,effect.type])]).map(value=>({value,label:labels[value]??value}))} onChange={type=>update(i,fresh(type))}/>
   {'targetId'in effect&&<Select aria-label={`${prefix}效果目标 ${i+1}`} showSearch optionFilterProp="label" value={effect.targetId||undefined} options={targetOptions.map(p=>({value:p.id,label:p.name}))} onChange={targetId=>{const target=project.props.find(p=>p.id===targetId);update(i,effect.type==='MoveObject'&&target?{...effect,targetId,position:target.transform.position,yaw:target.transform.yaw}:{...effect,targetId})}}/>}
   {effect.type==='ShowMessage'&&<Input aria-label={`${prefix}效果消息 ${i+1}`} value={effect.message} onChange={e=>update(i,{...effect,message:e.target.value})}/>}
   {effect.type==='MoveObject'&&<>{(['x','y','z'] as const).map(axis=><InputNumber key={axis} aria-label={`${prefix}效果目标${axis.toUpperCase()}坐标`} value={effect.position[axis]} onChange={v=>update(i,{...effect,position:{...effect.position,[axis]:v??0}})}/>)}<InputNumber aria-label={`${prefix}效果目标旋转 ${i+1}`} value={effect.yaw??prop?.transform.yaw??0} onChange={v=>update(i,{...effect,yaw:v??0})}/></>}
   <label>执行方式<Select aria-label={`${prefix}动作执行方式 ${i+1}`} value={effect.timing?.mode??(reset?'after':'legacy')} options={[...(!reset?[{value:'legacy',label:'立即执行（旧规则）'}]:[]),{value:'after',label:'等待上一组完成'},{value:'parallel',label:'与上一组同时'}]} onChange={mode=>update(i,{...effect,timing:mode==='legacy'?undefined:{...timing,mode:mode as 'after'|'parallel'}})}/></label>
   {(reset||effect.timing)&&<><label>延迟毫秒<InputNumber aria-label={`${prefix}动作延迟 ${i+1}`} min={0} value={timing.delayMs} onChange={v=>update(i,{...effect,timing:{...timing,delayMs:v??0}})}/></label><label>持续毫秒<InputNumber aria-label={`${prefix}动作时长 ${i+1}`} min={0} value={timing.durationMs} onChange={v=>update(i,{...effect,timing:{...timing,durationMs:v??0}})}/></label></>}
   <Button size="small" disabled={i===0} onClick={()=>{const list=[...effects];[list[i-1],list[i]]=[list[i],list[i-1]];onChange(list)}}>{reset?'上移复位动作':'上移'}</Button><Button size="small" disabled={i===effects.length-1} onClick={()=>{const list=[...effects];[list[i+1],list[i]]=[list[i],list[i+1]];onChange(list)}}>{reset?'下移复位动作':'下移'}</Button>
   <Button size="small" onClick={()=>{const list=[...effects];list.splice(i+1,0,structuredClone(effect));onChange(list)}}>{reset?'复制复位动作':'复制动作'}</Button><Button danger size="small" onClick={()=>onChange(effects.filter((_,j)=>j!==i))}>{reset?'删除复位动作':'删除'}</Button>
  </div>;
 })}<Button onClick={()=>onChange([...effects,fresh(reset?'DeactivateMechanism':'ShowMessage')])}>{reset?'＋ 添加复位动作':'＋ 添加效果'}</Button></div>;
}
