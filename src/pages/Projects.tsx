import {createHiddenDoorExample} from '../domain/hiddenDoorExample';
import {createRiverExample} from '../domain/riverExample';
import { ExportDialog,ImportDialog } from "./Delivery";
import { Welcome,HelpCenter } from './Learning';
import { useLearning } from '../store/useLearning';
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Input, Modal, Progress, Tag } from "antd";
import {
  PlusOutlined,
  SearchOutlined,
  CopyOutlined,
  DeleteOutlined,
} from "@ant-design/icons";
import {
  createProject,
  duplicateProject,
  progress,
  validateSettings,
} from "../domain/projects";
import { useWorkspace } from "../store/useWorkspace";
export function Projects() {
  const s = useWorkspace();
  const nav = useNavigate();
  const [query, setQuery] = useState("");
  const [importing,setImporting]=useState(false),[exporting,setExporting]=useState<string>();
  const [deleting, setDeleting] = useState<string>();
  const create = async (example = false, guided = false) => {
    const p = createProject(example);
    s.put(p);
    const learning=useLearning.getState();learning.welcome();
    if (!example && guided && !learning.firstWalkthroughStarted) {
      localStorage.setItem('escape-rooms-help', 'dismissed');
      learning.startWalkthrough(p.id, true);
      await s.flush();
    }
    nav(`/projects/${p.id}/settings`);
  };
  const projects = s.projects.filter((p) =>
    `${p.name} ${p.settings.theme}`.toLowerCase().includes(query.toLowerCase()),
  );
  return (
    <div className="projects">
      <header className="topbar">
        <div className="brand">
          ◈{" "}
          <span>
            密室工坊<small>ESCAPE STUDIO</small>
          </span>
        </div>
        <span className="muted">
          创作工作台 <span className="divider">/</span> 本地工作区
        </span>
        <div><Tag>本地创作版</Tag><HelpCenter/></div>
      </header>
      <main>
        <Welcome onCreate={()=>create(false,true)} onExample={()=>create(true)}/>
        <section className="hero">
          <div>
            <div className="eyebrow">YOUR NEXT GREAT ESCAPE STARTS HERE</div>
            <h1>让想象，有迹可循。</h1>
            <p>构思故事，搭建空间，串联谜题。创造属于你的密室世界。</p>
            <Button
              type="primary"
              size="large"
              icon={<PlusOutlined />}
              onClick={() => create()}
            >
              创建密室项目
            </Button>
            <Button size="large" onClick={() => {
              const project = createRiverExample();
              s.put(project);
              nav(`/projects/${project.id}/rooms`);
            }}>河边的错误 · 五房间示例</Button>
            <Button size="large" onClick={() => create(true)}>
              使用示例项目 ↗
            </Button>
            <Button size="large" onClick={()=>{useLearning.getState().welcome();setImporting(true)}}>导入项目</Button><Button size="large" onClick={()=>{const project=createHiddenDoorExample();s.put(project);nav(`/projects/${project.id}/rooms`)}}>使用书架暗门示例</Button>
          </div>
          <div className="blueprint" aria-hidden="true">
            <div className="plan-room r1">01 / IDEA</div>
            <div className="plan-room r2">02 / SPACE</div>
            <div className="plan-room r3">03 / STORY</div>
            <span>ESCAPE STUDIO / CREATIVE WORKSPACE</span>
          </div>
        </section>
        <div className="section-bar">
          <div>
            <h2>
              我的项目{" "}
              <span className="muted">
                {s.projects.length.toString().padStart(2, "0")}
              </span>
            </h2>
            <p className="muted">每个好故事，都从一个未解之谜开始。</p>
          </div>
          <Input
            aria-label="搜索项目"
            placeholder="搜索项目名称或主题"
            prefix={<SearchOutlined />}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            style={{ width: 280 }}
          />
        </div>
        {projects.length === 0 ? (
          <div className="empty">
            <h2>{query ? "没有匹配的项目" : "你的第一间密室，等待被创造"}</h2>
            <p>从基础设置开始，为故事定下主题与体验目标。</p>
            <Button onClick={() => (query ? setQuery("") : create())}>
              {query ? "清空搜索" : "新建项目"}
            </Button>
          </div>
        ) : (
          <div className="project-grid">
            {projects.map((p) => (
              <article className="project-card" key={p.id}>
                <div
                  className="cover"
                  style={
                    p.cover ? { backgroundImage: `url(${p.cover})` } : undefined
                  }
                >
                  {!p.cover && <span>◈</span>}
                  <Tag>
                    {p.settings.theme === "自定义"
                      ? p.settings.customTheme
                      : p.settings.theme}
                  </Tag>
                </div>
                <div className="card-body">
                  <h3>{p.name || "未命名项目"}</h3>
                  <p className="muted">
                    {p.settings.minPlayers}–{p.settings.maxPlayers} 人 ·{" "}
                    {p.settings.duration} 分钟 · {p.settings.difficulty}
                  </p>
                  <p>
                    {p.rooms.length} 个房间 <span className="divider">/</span>{" "}
                    {p.puzzles.length} 个谜题
                  </p>
                  <div className="progress-label">
                    <span>设计进度</span>
                    <span>{progress(p)}%</span>
                  </div>
                  <Progress
                    percent={progress(p)}
                    showInfo={false}
                    strokeColor="#b798ec"
                  />
                  <p className="next">
                    ↗{" "}
                    {Object.keys(validateSettings(p)).length
                      ? "完善基本设置"
                      : p.chapters.length ? '继续布置空间与剧情' : '下一步：构思剧情'}
                  </p>
                  <div className="card-actions"><Button onClick={()=>setExporting(p.id)}>导出项目</Button>
                    <Button
                      type="primary"
                      onClick={() => nav(`/projects/${p.id}/overview`)}
                    >
                      继续设计
                    </Button>
                    <Button
                      aria-label={`复制 ${p.name}`}
                      icon={<CopyOutlined />}
                      onClick={() => s.put(duplicateProject(p))}
                    />
                    <Button
                      aria-label={`删除 ${p.name}`}
                      icon={<DeleteOutlined />}
                      onClick={() => setDeleting(p.id)}
                    />
                  </div>
                  <small className="muted">
                    编辑于 {new Date(p.updatedAt).toLocaleString("zh-CN")}
                  </small>
                </div>
              </article>
            ))}
          </div>
        )}
        <footer>
          数据保存在当前浏览器 · {s.status} · 清除浏览器数据会移除项目
        </footer>
      </main>
      {importing&&<ImportDialog onClose={()=>setImporting(false)}/>}
      {exporting&&s.projects.find(p=>p.id===exporting)&&<ExportDialog project={s.projects.find(p=>p.id===exporting)!} onClose={()=>setExporting(undefined)}/>}
      <Modal
        open={!!deleting}
        title="删除这个密室项目？"
        okText="确认删除"
        cancelText="取消"
        okButtonProps={{ danger: true }}
        onCancel={() => setDeleting(undefined)}
        onOk={() => {
          s.remove(deleting!);
          setDeleting(undefined);
        }}
      >
        将删除项目及关联设计数据，此操作无法撤销。
      </Modal>
    </div>
  );
}
