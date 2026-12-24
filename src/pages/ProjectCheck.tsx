import {useLearning} from '../store/useLearning';
import {useState} from 'react';
import {Alert, Button, Tag} from 'antd';
import {useNavigate,useParams} from 'react-router-dom';
import {useWorkspace} from '../store/useWorkspace';
import {validateProject,type ValidationIssue} from '../domain/projectValidation';
import type {Project} from '../domain/types';
import './projectCheck.css';

const cache=new Map<string,{project:Project;result:ReturnType<typeof validateProject>;time:string}>();
export const getProjectCheckRecord=(id:string)=>cache.get(id);
const labels={ERROR:'错误',WARNING:'警告',INFO:'建议'};
const colors={ERROR:'red',WARNING:'orange',INFO:'blue'};
export function ProjectCheck(){const {id=''}=useParams();return <ProjectCheckContent key={id} id={id}/>;}
function ProjectCheckContent({id}:{id:string}){
 const navigate=useNavigate();
 const project=useWorkspace(s=>s.projects.find(p=>p.id===id))!;
 const [record,setRecord]=useState(()=>cache.get(id));
 const [severity,setSeverity]=useState('全部'),[category,setCategory]=useState('全部');
 const [selected,setSelected]=useState<string>();
 const stale=!!record&&record.project!==project;
 const result=record?.result;
 const list=result?.issues.filter(i=>(severity==='全部'||i.severity===severity)&&(category==='全部'||i.category===category))??[];
 const detail=list.find(i=>i.id===selected)??list[0];
 const name=(i:ValidationIssue)=>project.props.find(p=>p.id===i.propId)?.name??project.puzzles.find(p=>p.id===i.puzzleId)?.name??'—';
 const locate=(i:ValidationIssue)=>{
   const base='/projects/'+id;
   const prop=project.props.find(p=>p.id===i.propId);
   const room=project.rooms.find(r=>r.id===(prop?.roomId??i.roomId));
   if(i.field==='entryRoomId')navigate(base+'/scene3d?room='+encodeURIComponent(project.rooms[0]?.id??''));
   else if(i.category==='基础信息')navigate(base+'/settings?field='+encodeURIComponent(i.field??''));
   else if(i.puzzleId)navigate(base+'/logic?tab=puzzles&puzzle='+encodeURIComponent(i.puzzleId));
   else if(i.nodeId||i.category==='谜题逻辑')navigate(base+'/logic?tab=flow&node='+encodeURIComponent(i.nodeId??''));
   else if(room)navigate(base+'/scene3d?room='+encodeURIComponent(room.id)+'&prop='+encodeURIComponent(prop?.id??'')+'&field='+encodeURIComponent(i.field??''));
   else if(i.rule==='dynamic-risk')navigate(base+'/test');
   else navigate(base+'/rooms');
 };
 const run=()=>{const next={project,result:validateProject(project),time:new Date().toLocaleString()};cache.set(id,next);setRecord(next);setSelected(undefined);useLearning.getState().check(id,project.updatedAt)};
 return <main className="project-check">
  <header className="check-heading"><div><h1>项目检查</h1><p>{project.name} · {record?'最近检查 '+record.time:'尚未检查'}</p></div><Button data-tour-id="check-run" type="primary" onClick={run}>{record?'重新检查':'开始检查'}</Button></header>
  {stale&&<Alert type="warning" showIcon message="项目已修改，检查结果可能过期，请重新检查。"/>}
  <div className="check-summary" data-tour-id={result ? "check-summary" : undefined}>{(['ERROR','WARNING','INFO'] as const).map(s=><button key={s} onClick={()=>setSeverity(s)}><span>{labels[s]}</span><strong>{result?result.issues.filter(i=>i.severity===s).length:'—'}</strong></button>)}<button onClick={()=>{setSeverity('全部');setCategory('全部')}}><span>已通过检查项</span><strong>{result?.passed??'—'}</strong></button></div>
  {!result?<Alert type="info" message="开始检查当前项目的配置、连接、引用及谜题可达性。"/>:<>
   <Alert type={stale?'warning':result.issues.some(i=>i.severity==='ERROR')?'error':'success'} showIcon message={stale?'历史结果（已过期）':result.issues.some(i=>i.severity==='ERROR')?'发现需要处理的错误':'未发现明确错误'} description={'静态模型通关状态：'+({reachable:'模型中可达',unreachable:'未能推导（稳定状态）',unknown:'无法确定'}[result.reachability.status])+'。静态检查不能替代真实 WebGL 玩家测试。'}/>
   <div className="check-filters">
    <select aria-label="严重程度筛选" value={severity} onChange={e=>setSeverity(e.target.value)}>{['全部','ERROR','WARNING','INFO'].map(value=><option key={value} value={value}>{value==='全部'?'全部问题':labels[value as keyof typeof labels]}</option>)}</select>
    <select aria-label="问题分类筛选" value={category} onChange={e=>setCategory(e.target.value)}>{['全部','基础信息','空间结构','对象引用','谜题逻辑','机关配置'].map(value=><option key={value} value={value}>{value==='全部'?'全部分类':value}</option>)}</select>
   </div>
   <div className="check-panels"><section className="check-list"><h2>问题列表（{list.length}）</h2>{list.length===0?<p>当前筛选没有问题。</p>:list.map(i=><button className={'check-item '+(detail?.id===i.id?'selected':'')} key={i.id} onClick={()=>setSelected(i.id)}><Tag color={colors[i.severity]}>{labels[i.severity]}</Tag><strong>{i.title}</strong><small>{i.category} · {project.rooms.find(r=>r.id===i.roomId)?.name??'项目'} · {name(i)}</small></button>)}</section>
   <section className="check-detail"><h2>问题详情</h2>{detail?<><Tag color={colors[detail.severity]}>{labels[detail.severity]}</Tag><h3>{detail.title}</h3><p>{detail.reason}</p><dl><dt>关联对象</dt><dd>{name(detail)}</dd><dt>配置字段</dt><dd>{detail.field??'相关配置'}</dd><dt>检查规则</dt><dd>{detail.rule}</dd></dl>{!!detail.evidence?.length&&<><h3>判断依据</h3><ul>{detail.evidence.map((e,i)=><li key={i}>{project.props.find(p=>p.id===e)?.name??project.puzzles.find(p=>p.id===e||p.id===project.nodes.find(n=>n.id===e)?.entityId)?.name??e}</li>)}</ul></>}<h3>修复建议</h3><p>{detail.suggestion}</p><Button type="primary" onClick={()=>locate(detail)}>定位问题</Button></>:<p>选择问题查看原因和修复建议。</p>}</section></div>
   <p className="check-reach">模型推导：{result.reachability.rooms.length}/{project.rooms.length} 个房间 · {result.reachability.puzzles.length}/{project.puzzles.length} 个谜题 · {result.reachability.items.length} 件可获物品 · {result.reachability.rounds} 轮</p>
  </>}
 </main>;
}
