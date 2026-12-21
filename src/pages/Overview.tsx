import { Link, useParams } from "react-router-dom";
import { Progress, Tag } from "antd";
import { useWorkspace } from "../store/useWorkspace";
import { progress, validateSettings } from "../domain/projects";
export function Overview() {
  const { id } = useParams();
  const p = useWorkspace((s) => s.projects.find((x) => x.id === id))!;
  const valid = !Object.keys(validateSettings(p)).length;
  return (
    <main>
      <div className="eyebrow">PROJECT OVERVIEW</div>
      <h1>{p.name || "未命名项目"}</h1>
      <p className="muted">
        {p.settings.summary || "为你的密室写下第一段构想。"}
      </p>
      <section className="panel">
        <Tag>{valid ? "基本设置已完善" : "基本设置待完善"}</Tag>
        <h2>你的创作旅程</h2>
        <Progress percent={progress(p)} />
        <p>
          进度来自项目的设计里程碑。剧情、入口房间和机关规则可以分别完善；玩家测试与发布将在后续开放。
        </p>
        <Link to={`/projects/${id}/settings`}>
          {valid ? "查看和调整基本设置" : "继续填写基本设置"} →
        </Link>
      </section>
      <section className="panel">
        <h2>继续创作</h2>
        <p>编辑章节、关联房间，再用 2D 画布布置道具。所有内容自动保存在本机。</p>
        <p><Link to={`/projects/${id}/story`}>编辑剧情 →</Link>　<Link to={`/projects/${id}/rooms`}>布置空间 →</Link>　<Link to={`/projects/${id}/logic`}>配置谜题与机关 →</Link></p>
        <p className="muted">
          示例项目包含三个可编辑房间、剧情章节和机关谜题；第一人称玩家测试仍在开发中。
        </p>
      </section>
    </main>
  );
}
