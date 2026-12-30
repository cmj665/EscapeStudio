import {ClueImageEditor} from './ClueImage';
import {EffectListEditor} from './EffectListEditor';
import {MechanismResetEditor} from './MechanismResetEditor';
import {HiddenDoorEditor} from './HiddenDoorEditor';
import {Link,useParams} from 'react-router-dom';
import {Alert,App,Button,Input,InputNumber,Select} from 'antd';
import type {Condition,Project,Prop,Puzzle} from '../domain/types';
import {buttonEffectPuzzle,cluePuzzleId,configureButtonTarget,configureLock,linkClue,lockMode,lockPuzzle,lockable,updateLinkedPuzzle,type SimpleLockMode} from '../domain/simpleMechanism';
import {conditionTargetOptions} from '../domain/logic';

type Commit=(fn:(project:Project)=>Project)=>void;
const clueAssets=new Set(['diary','letter','book','photo','map','note','codeCard','ticket','waterRecord','infoBoard']);
const switchAssets=new Set(['button','lever','pressurePlate','rotary']);
const conditionOptions=[{value:'ClueRead',label:'已阅读线索'},{value:'HasItem',label:'已持有物品'},{value:'PuzzleSolved',label:'已完成谜题'},{value:'MechanismActivated',label:'已触发机关'}];

function RuleFields({project,puzzle,commit}:{project:Project;puzzle:Puzzle;commit:Commit}){
 const change=(patch:Partial<Puzzle>)=>commit(p=>updateLinkedPuzzle(p,puzzle.id,patch));
 const condition=puzzle.conditions&&'targetId'in puzzle.conditions?puzzle.conditions:undefined;
 return <div className="mechanism-rules"><h4>显式前置条件</h4><Select aria-label="机关前置条件" allowClear placeholder="无条件，自由尝试" value={condition?.type} options={conditionOptions} onChange={type=>change({conditions:type?{type,targetId:''} as Condition:undefined})}/>{condition&&<Select aria-label="机关前置条件对象" showSearch optionFilterProp="label" value={condition.targetId||undefined} options={conditionTargetOptions(project,condition.type)} onChange={targetId=>change({conditions:{...condition,targetId}})}/>}{puzzle.conditions&&!condition&&<p className="micro">多个条件请到谜题管理中编辑。</p>}
 <h4>触发后效果</h4><EffectListEditor project={project} effects={puzzle.effects??[]} onChange={effects=>change({effects})}/></div>;
}

export function PropMechanismEditor({project,prop,commit,onLocate,onEditPanel,onPreviewReset}:{project:Project;prop:Prop;commit:Commit;onLocate?:(id:string)=>void;onEditPanel?:(initial?:boolean)=>void;onPreviewReset?:(id:string)=>void}){
 const {id=''}=useParams(),{modal}=App.useApp(),linked=lockPuzzle(project,prop.id),buttonRule=buttonEffectPuzzle(project,prop.id),cluePuzzle=cluePuzzleId(project,prop.id),mode=lockMode(project,prop.id);
 const setMode=(next:SimpleLockMode)=>{if(next==='none'&&linked){modal.confirm({title:'移除解锁规则？',content:'此操作会删除该对象的简单谜题及其关系节点，可撤销。',okText:'移除',onOk:()=>commit(p=>configureLock(p,prop.id,next))})}else commit(p=>configureLock(p,prop.id,next))};
 const updateProp=(patch:Partial<Prop>)=>commit(p=>({...p,props:p.props.map(x=>x.id===prop.id?{...x,...patch}:x)}));
 return <section className="prop-mechanism"><h3>交互与机关</h3>
 {['secretDoor','hiddenEntrance','passage'].includes(prop.assetId)&&<HiddenDoorEditor project={project} prop={prop} commit={commit} onLocate={onLocate} onEditPanel={onEditPanel}/>}
 {lockable(prop)&&<>{!linked&&(prop.initialState==='锁定'||prop.initialState==='locked'||prop.storageSlots?.some(s=>s.initialLocked))&&<Alert type="warning" showIcon message="此对象保留了旧锁定状态，但尚无可执行解锁规则" action={<Button size="small" onClick={()=>commit(p=>configureLock(p,prop.id,'none'))}>解除旧锁定</Button>}/>}<label>初始开合状态<Select aria-label="初始开合状态" value={prop.initialState==='open'||prop.initialState==='开启'?'开启':prop.initialState==='locked'||prop.initialState==='锁定'?'锁定':'关闭'} options={['开启','关闭','锁定'].map(value=>({value,label:value}))} onChange={initialState=>updateProp({initialState})}/></label><label>解锁方式<Select aria-label="解锁方式" value={mode} options={[{value:'none',label:'无需解锁'},{value:'number',label:'数字密码'},{value:'text',label:'文字密码'},{value:'key',label:'指定钥匙'},{value:'mechanism',label:'指定机关触发'}]} onChange={setMode}/></label>
 {linked?.answerConfig.type==='number'&&<><label>密码长度<InputNumber aria-label="机关密码长度" min={1} max={12} value={linked.answerConfig.length??4} onChange={length=>commit(p=>updateLinkedPuzzle(p,linked.id,{answerConfig:{...linked.answerConfig,length:length??4} as Puzzle['answerConfig']}))}/></label><label>正确数字密码<Input aria-label="机关数字密码" inputMode="numeric" value={linked.answerConfig.answer} onChange={e=>commit(p=>updateLinkedPuzzle(p,linked.id,{answerConfig:{...linked.answerConfig,answer:e.target.value.replace(/\D/g,'')} as Puzzle['answerConfig']}))}/></label></>}
 {linked?.answerConfig.type==='text'&&<label>正确文字密码<Input aria-label="机关文字密码" value={linked.answerConfig.answer} onChange={e=>commit(p=>updateLinkedPuzzle(p,linked.id,{answerConfig:{...linked.answerConfig,answer:e.target.value} as Puzzle['answerConfig']}))}/></label>}
 {linked?.answerConfig.type==='key'&&<label>指定钥匙或物品实例<Select aria-label="机关钥匙实例" showSearch optionFilterProp="label" value={linked.answerConfig.keyId||undefined} options={project.props.filter(x=>x.assetId==='key'||x.pickup).map(x=>({value:x.id,label:`${x.name} · ${project.rooms.find(r=>r.id===x.roomId)?.name}`}))} onChange={keyId=>commit(p=>updateLinkedPuzzle(p,linked.id,{answerConfig:{type:'key',keyId,consume:linked.answerConfig.type==='key'?linked.answerConfig.consume:false}}))}/></label>}
 {linked?.answerConfig.type==='mechanism'&&<label>触发机关<Select mode="multiple" aria-label="机关触发实例" value={linked.answerConfig.mechanismIds} options={project.props.filter(x=>switchAssets.has(x.assetId)).map(x=>({value:x.id,label:x.name}))} onChange={mechanismIds=>commit(p=>updateLinkedPuzzle(p,linked.id,{answerConfig:{type:'mechanism',mode:linked.answerConfig.type==='mechanism'?linked.answerConfig.mode:'ALL',mechanismIds}}))}/></label>}
 {linked&&<><RuleFields project={project} puzzle={linked} commit={commit}/><p className="micro">规则存储在谜题中，此面板与谜题管理共用同一条数据。</p><Link to={`/projects/${id}/logic?tab=puzzles&prop=${prop.id}`}>编辑完整谜题 →</Link></>}
 </>}
 {prop.assetId==='key'&&<><h4>对应锁具</h4><Select aria-label="钥匙对应锁具" allowClear placeholder="选择要开启的对象" value={project.puzzles.find(q=>q.answerConfig.type==='key'&&q.answerConfig.keyId===prop.id)?.propId} options={project.props.filter(x=>lockable(x)&&x.id!==prop.id).map(x=>({value:x.id,label:x.name}))} onChange={targetId=>{if(!targetId)return;commit(p=>{const next=configureLock(p,targetId,'key'),q=lockPuzzle(next,targetId);return q?updateLinkedPuzzle(next,q.id,{answerConfig:{type:'key',keyId:prop.id}}):next})}}/><p className="micro">按钥匙实例 ID 匹配，同类钥匙可有不同用途。</p></>}
 {switchAssets.has(prop.assetId)&&<><h4>触发目标</h4><Select aria-label="机关触发目标" showSearch optionFilterProp="label" value={buttonRule?.effects?.flatMap(e=>e.type==='UnlockObject'?[e.targetId]:[])[0]} options={project.props.filter(x=>x.id!==prop.id).map(x=>({value:x.id,label:x.name}))} onChange={targetId=>commit(p=>configureButtonTarget(p,prop.id,targetId))}/>{buttonRule&&<RuleFields project={project} puzzle={buttonRule} commit={commit}/>}</>}
 {switchAssets.has(prop.assetId)&&buttonRule&&<MechanismResetEditor project={project} prop={prop} puzzle={buttonRule} commit={commit} onPreview={onPreviewReset}/>}
 {clueAssets.has(prop.assetId)&&<><h4>阅读线索</h4><ClueImageEditor key={prop.id} prop={prop} onChange={updateProp}/><label data-tour-id="prop-clue">线索内容<Input.TextArea aria-label="阅读内容" value={prop.clueText} onChange={e=>updateProp({clueText:e.target.value})}/></label><label>背面内容<Input.TextArea aria-label="背面内容" value={prop.clueBackText??''} onChange={e=>updateProp({clueBackText:e.target.value||undefined})} placeholder="玩家翻到背面后看到的文字"/></label>{['diary','book','letter'].includes(prop.assetId)&&<label>夹层内容<Input.TextArea aria-label="夹层内容" value={prop.clueInnerText??''} onChange={e=>updateProp({clueInnerText:e.target.value||undefined})} placeholder="玩家打开夹层后看到的文字"/></label>}<label>提示谜题<Select aria-label="线索提示谜题" allowClear value={cluePuzzle} options={project.puzzles.map(q=>({value:q.id,label:q.name}))} onChange={puzzleId=>commit(p=>linkClue(p,prop.id,puzzleId))}/></label><p className="micro">提示关系不会阻止玩家直接尝试谜题。试玩时可以旋转、缩放并翻看背面。</p></>}
 </section>;
}


