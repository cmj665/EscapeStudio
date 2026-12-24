import { lazy,Suspense,useEffect } from "react";
import {
  Link as RouterLink,
  NavLink,
  Navigate,
  Route,
  Routes,
  useParams,
} from "react-router-dom";
import { Alert, Button, Spin } from "antd";
import { useWorkspace } from "./store/useWorkspace";
import { HelpCenter,LessonPanel,TourOverlay } from './pages/Learning';
import { WalkthroughOverlay } from "./pages/Walkthrough";
import { Projects } from "./pages/Projects";
import { SettingsPage } from "./pages/Settings";
import { Delivery } from "./pages/Delivery";
import { Reports } from "./pages/Reports";
import { ProjectCheck } from "./pages/ProjectCheck";
import { Overview } from "./pages/Overview";
import { Story } from './pages/Story';
import { Rooms } from './pages/Rooms';
const LogicStudio=lazy(()=>import('./pages/LogicStudio').then(module=>({default:module.LogicStudio})));
const PlayerTest=lazy(()=>import('./pages/PlayerTest').then(module=>({default:module.PlayerTest})));
import { downloadProjects } from "./services/storage";
function Link(props: React.ComponentProps<typeof RouterLink>) {
  return <NavLink {...props} end />;
}
export function Workspace({ children }: { children: React.ReactNode }) {
  const { id } = useParams();
  const p = useWorkspace((s) => s.projects.find((x) => x.id === id));
  const status = useWorkspace((s) => s.status);
  if (!p)
    return (
      <main>
        <h1>项目不存在</h1>
        <Link to="/projects">返回工作台</Link>
      </main>
    );
  return (
    <div className="workspace">
      <aside className="sidebar">
        <Link className="brand" to="/projects">
          ◈{" "}
          <span>
            密室工坊<small>ESCAPE STUDIO</small>
          </span>
        </Link>
        <Link to="/projects" className="back">
          ← 所有项目
        </Link>
        <div className="nav-label">创作工作区</div>
        <Link to={`/projects/${id}/overview`}>◉ 项目概览</Link>
        <Link to={`/projects/${id}/settings`}>基本设置</Link>
        <Link to={`/projects/${id}/story`}>剧情设计</Link>
        <Link to={`/projects/${id}/rooms`}>空间设计</Link>
        <Link to={`/projects/${id}/logic`}>谜题与机关</Link>
        <Link to={`/projects/${id}/test`}>玩家测试</Link>
        <Link to={`/projects/${id}/check`}>项目检查</Link><Link to={`/projects/${id}/reports`}>设计与测试报告</Link><Link to={`/projects/${id}/delivery`}>项目交付</Link>
        <div className="sidebar-foot">
          LOCAL WORKSPACE
          <br />
          创意，从一个房间开始。
        </div>
      </aside>
      <section className="workbody">
        <header className="workspace-header">
          <span>
            {p.name || "未命名项目"}{" "}
            <span className="muted"> / 创作工作区</span>
          </span>
          <div><span className="save-status">{status}</span><HelpCenter project={p}/></div>
        </header>
        <LessonPanel project={p}/>
        {children}
      </section>
    </div>
  );
}
export function App() {
  const s = useWorkspace();
  useEffect(() => {
    void useWorkspace.getState().init();
    const handler = (e: BeforeUnloadEvent) => {
      if (
        ["等待保存", "保存中…", "保存失败"].includes(
          useWorkspace.getState().status,
        )
      ) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, []);
  return (
    <>
      {s.error && (
        <Alert
          type="error"
          showIcon
          message={s.status}
          description={s.error}
          action={
            <>
              <Button onClick={() => (s.ready ? s.flush() : s.init())}>
                重试
              </Button>
              {s.ready && (
                <Button onClick={() => downloadProjects(s.projects)}>
                  导出内存草稿
                </Button>
              )}
            </>
          }
        />
      )}
      {!s.ready ? (
        <main>
          <Spin />
          <p>正在打开本地工作区…</p>
        </main>
      ) : (
        <Routes>
          <Route path="/projects" element={<Projects />} />
          <Route
            path="/projects/:id/settings"
            element={
              <Workspace>
                <SettingsPage />
              </Workspace>
            }
          />
          <Route
            path="/projects/:id/overview"
            element={
              <Workspace>
                <Overview />
              </Workspace>
            }
          />
          <Route path="/" element={<Navigate to="/projects" replace />} />
          <Route path="/projects/:id/story" element={<Workspace><Story/></Workspace>}/>
          <Route path="/projects/:id/rooms" element={<Workspace><Rooms key="rooms-2d"/></Workspace>}/>
          <Route path="/projects/:id/scene3d" element={<Workspace><Rooms key="rooms-3d" initialView="3d"/></Workspace>}/>
          <Route path="/projects/:id/logic" element={<Workspace><Suspense fallback={<Spin/>}><LogicStudio/></Suspense></Workspace>}/>
          <Route path="/projects/:id/delivery" element={<Workspace><Delivery/></Workspace>}/>
          <Route path="/projects/:id/reports" element={<Workspace><Reports/></Workspace>}/>
          <Route path="/projects/:id/check" element={<Workspace><ProjectCheck/></Workspace>}/>
          <Route path="/projects/:id/test" element={<Suspense fallback={<main><Spin/> 正在加载玩家测试…</main>}><PlayerTest/></Suspense>}/>
          <Route
            path="*"
            element={
              <main>
                <h1>此页面不存在</h1>
                <Link to="/projects">返回工作台</Link>
              </main>
            }
          />
        </Routes>
      )}
      <TourOverlay/>
      <WalkthroughOverlay/>
    </>
  );
}
