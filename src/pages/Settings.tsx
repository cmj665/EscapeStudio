import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {
  App,
  Button,
  Checkbox,
  Input,
  InputNumber,
  Select,
  Slider,
  Switch,
  Segmented,
  Tag,
} from "antd";
import type { Project, Settings } from "../domain/types";
import { themeLabel, validateSettings } from "../domain/projects";
import { useEffect } from "react";
import { useLearning } from "../store/useLearning";
import { useHistory, editableTarget } from "../store/useHistory";
import { useWorkspace } from "../store/useWorkspace";
const themes = ["悬疑", "恐怖", "科幻", "奇幻", "历史", "自定义"];
export function SettingsPage() {
  const { id } = useParams();
  const [params]=useSearchParams();
  useEffect(()=>{const field=params.get("field");if(field){const target=document.getElementById(field)??document.querySelector("[data-field="+CSS.escape(field)+"]");target?.scrollIntoView({block:"center"});if(target instanceof HTMLElement)target.focus();}},[params]);
  const store = useWorkspace();
  const p = store.projects.find((x) => x.id === id)!;
  const s = p.settings;
  const selected = s.theme.split("、").filter(Boolean);
  const history = useHistory();
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (editableTarget(e.target) || !(e.ctrlKey || e.metaKey) || e.key.toLowerCase() !== "z") return;
      e.preventDefault();
      if (e.shiftKey) history.redo(p.id);
      else history.undo(p.id);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [history, p.id]);
  const errors = validateSettings(p);
  const nav = useNavigate();
  const { message } = App.useApp();
  const patch = (v: Partial<Project>) =>
    history.commit(p.id, current => ({ ...current, ...v }));
  const field = <K extends keyof Settings>(k: K, v: Settings[K]) =>
    patch({ settings: { ...s, [k]: v } });
  const number = (
    key:
      | "minPlayers"
      | "maxPlayers"
      | "plannedRooms"
      | "area"
      | "budget"
      | "npcCount",
    label: string,
  ) => (
    <Field name={key} label={label} error={errors[key]}>
      <InputNumber
        id={key}
        aria-label={label}
        value={s[key]}
        onChange={(v) => field(key, v as number)}
        style={{ width: "100%" }}
      />
    </Field>
  );
  const finish = async () => {
    const first = Object.keys(errors)[0];
    if (first) {
      const target = document.getElementById(first) ?? document.querySelector<HTMLElement>('[data-field="theme"] button');
      target?.focus();
      target
        ?.scrollIntoView({ block: "center", behavior: "smooth" });
      message.error("请先修正表单中的错误；草稿仍会保存。");
      return;
    }
    if (await store.flush()) {
      message.success("基本设置已保存");
      useLearning.getState().recordWalkthrough(p.id, "settings-saved");
      nav(`/projects/${id}/overview`);
    }
  };
  return (
    <main className="settings-page">
      <div className="eyebrow">01 / DEFINE YOUR EXPERIENCE</div>
      <h1>为故事，定下基调。</h1>
      <p className="muted">从一个灵感开始，定义玩家即将踏入的世界。</p>
      <div className="anchorbar">
        {["基本信息", "体验设置", "空间与预算", "NPC 与特殊体验"].map(
          (x, i) => (
            <a key={x} href={`#section-${i}`}>
              {String(i + 1).padStart(2, "0")} {x}
            </a>
          ),
        )}
      </div>
      <div className="settings-layout">
        <div>
          <section className="panel" id="section-0">
            <h2>
              01 <span>基本信息</span>
            </h2>
            <Field name="name" label="密室名称 *" error={errors.name}>
              <Input
                id="name"
                placeholder="为你的故事起一个名字"
                value={p.name}
                maxLength={80}
                onChange={(e) => patch({ name: e.target.value })}
              />
            </Field>
            <Field name="theme" label="主题类型 *（可多选）" error={errors.theme}>
              <div className="theme-grid">
                {themes.map((t, i) => (
                  <button
                    type="button"
                    className={`theme-option ${selected.includes(t) ? "selected" : ""}`}
                    aria-pressed={selected.includes(t)}
                    key={t}
                    onClick={() => {
                      field("theme", (selected.includes(t)
                        ? selected.filter(value => value !== t)
                        : [...selected, t]).join("、"));
                      useLearning.getState().recordWalkthrough(p.id, "theme", t);
                    }}
                  >
                    <span>{["⌕", "♟", "◎", "✧", "♜", "✎"][i]}</span>
                    {t}
                  </button>
                ))}
              </div>
            </Field>
            {selected.includes("自定义") && (
              <Field
                name="customTheme"
                label="自定义主题 *"
                error={errors.customTheme}
              >
                <Input
                  id="customTheme"
                  value={s.customTheme}
                  onChange={(e) => field("customTheme", e.target.value)}
                />
              </Field>
            )}
            <Field label="项目简介">
              <Input.TextArea
                aria-label="项目简介"
                rows={2}
                value={s.summary}
                onChange={(e) => field("summary", e.target.value)}
                placeholder="一句话介绍你的密室"
              />
            </Field>
            <Field name="background" label="故事背景">
              <Input.TextArea
                aria-label="故事背景"
                rows={4}
                value={s.background}
                onChange={(e) => field("background", e.target.value)}
                placeholder="玩家为何来到这里？他们要寻找什么？"
              />
            </Field>
            <Field label="主题封面">
              <div className="upload">
                {p.cover && <img src={p.cover} alt="项目封面预览" />}
                <input
                  aria-label="上传主题封面"
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    if (!f) return;
                    if (
                      !["image/png", "image/jpeg", "image/webp"].includes(
                        f.type,
                      ) ||
                      f.size > 5 * 1024 * 1024
                    ) {
                      message.error(
                        "请选择不超过 5MB 的 PNG、JPEG 或 WebP 图片",
                      );
                      e.target.value = "";
                      return;
                    }
                    try {
                      const image = await createImageBitmap(f);
                      image.close();
                      const reader = new FileReader();
                      reader.onload = () =>
                        patch({ cover: String(reader.result) });
                      reader.onerror = () => message.error("封面读取失败");
                      reader.readAsDataURL(f);
                    } catch {
                      message.error("图片内容无法读取");
                    }
                    e.target.value = "";
                  }}
                />
                <small>PNG / JPEG / WebP · 最大 5MB · 建议 16:9</small>
                {p.cover && (
                  <Button onClick={() => patch({ cover: undefined })}>
                    移除封面
                  </Button>
                )}
              </div>
            </Field>
          </section>
          <section className="panel" id="section-1">
            <h2>
              02 <span>体验设置</span>
            </h2>
            <div className="two-cols">
              {number("minPlayers", "最少人数 *")}
              {number("maxPlayers", "最多人数 *")}
            </div>
            <Field name="duration" label={`预计时长 · ${s.duration} 分钟`}>
              <Slider
                aria-label="预计时长"
                min={15}
                max={120}
                marks={{ 15: "15 分钟", 60: "60 分钟", 120: "120 分钟" }}
                value={s.duration}
                onChange={(v) => field("duration", v)}
              />
            </Field>
            <Field name="difficulty" label="解谜难度">
              <Segmented
                options={["新手", "普通", "困难", "专家"]}
                value={s.difficulty}
                onChange={(v) => field("difficulty", v)}
              />
              <p className="muted">
                {
                  {
                    新手: "线索直接，适合初次体验的玩家。",
                    普通: "兼顾推理与探索，适合普通玩家。",
                    困难: "多层线索，考验团队沟通。",
                    专家: "高强度推理，面向经验丰富的团队。",
                  }[s.difficulty]
                }
              </p>
            </Field>
            <div className="two-cols">
              <Field label="恐怖程度">
                <Select
                  aria-label="恐怖程度"
                  value={s.horror}
                  onChange={(v) => field("horror", v)}
                  options={["无恐怖", "微恐", "轻恐", "中恐", "重恐"].map(
                    (label, value) => ({ label, value }),
                  )}
                />
              </Field>
              <Field label="适宜年龄">
                <Select
                  aria-label="适宜年龄"
                  value={s.age}
                  onChange={(v) => field("age", v)}
                  options={["全年龄", "12+", "16+", "18+"].map((value) => ({
                    value,
                    label: value,
                  }))}
                />
              </Field>
            </div>
          </section>
          <section className="panel" id="section-2">
            <h2>
              03 <span>空间与预算</span>
            </h2>
            <div className="two-cols">
              {number("plannedRooms", "计划房间数 *")}
              {number("area", "场地面积（平方米）*")}
              {number("budget", "道具预算（元）*")}
            </div>
          </section>
          <section className="panel" id="section-3">
            <h2>
              04 <span>NPC 与特殊体验</span>
            </h2>
            <Field label="是否需要真人 NPC">
              <Switch
                aria-label="需要真人NPC"
                checked={s.npc}
                onChange={(v) => field("npc", v)}
                checkedChildren="需要"
                unCheckedChildren="不需要"
              />
            </Field>
            {s.npc && (
              <div className="inset">
                {number("npcCount", "NPC 数量 *")}
                <Field label="NPC 角色描述">
                  <Input.TextArea
                    aria-label="NPC 角色描述"
                    value={s.npcDescription}
                    onChange={(e) => field("npcDescription", e.target.value)}
                  />
                </Field>
                <Field label="参与方式">
                  <Checkbox.Group
                    options={["剧情引导", "线索提供", "氛围互动", "追逐演绎"]}
                    value={s.npcModes}
                    onChange={(v) => field("npcModes", v as string[])}
                  />
                </Field>
              </div>
            )}
            {(selected.includes("恐怖") || s.horror >= 3) && (
              <Field label="恐怖元素">
                <Checkbox.Group
                  options={["黑暗", "音效", "突然惊吓", "追逐"]}
                  value={s.horrorElements}
                  onChange={(v) => field("horrorElements", v as string[])}
                />
              </Field>
            )}
            <Field label="无障碍需求">
              <Checkbox.Group
                options={["轮椅通行", "字幕提示", "避免闪光", "减少攀爬"]}
                value={s.accessibility}
                onChange={(v) => field("accessibility", v as string[])}
              />
            </Field>
            <Field label="注意事项">
              <Input.TextArea
                aria-label="注意事项"
                value={s.notes}
                onChange={(e) => field("notes", e.target.value)}
              />
            </Field>
          </section>
        </div>
        <aside className="summary panel">
          <div className="eyebrow">LIVE BRIEF</div>
          <h2>你的密室构想</h2>
          <Tag>
            {themeLabel(s)}
          </Tag>
          <h3>{p.name || "等待命名的故事"}</h3>
          <p>{s.summary || "每一个细节，都将成为故事的一部分。"}</p>
          <dl>
            <dt>玩家人数</dt>
            <dd>
              {s.minPlayers ?? "—"}–{s.maxPlayers ?? "—"} 人
            </dd>
            <dt>体验时长</dt>
            <dd>{s.duration} 分钟</dd>
            <dt>解谜难度</dt>
            <dd>{s.difficulty}</dd>
            <dt>计划空间</dt>
            <dd>
              {s.plannedRooms ?? "—"} 个房间 / {s.area ?? "—"} m²
            </dd>
            <dt>道具预算</dt>
            <dd>¥ {s.budget ?? "—"}</dd>
            <dt>真人 NPC</dt>
            <dd>{s.npc ? `${s.npcCount ?? "—"} 位` : "不需要"}</dd>
          </dl>
          <div className="summary-note">
            {Object.keys(errors).length
              ? `! 还有 ${Object.keys(errors).length} 项设置需要完善`
              : "✓ 基本设置已完整"}
          </div>
          <p className="muted">
            草稿自动保存在本机。隐藏字段保留输入，再次展开可继续编辑。
          </p>
        </aside>
      </div>
      <div className="form-footer" data-tour-fixed-bottom>
        <span className="muted">{store.status}</span>
        <Button
          onClick={async () => {
            if (await store.flush()) message.success("草稿已保存");
          }}
        >
          保存草稿
        </Button>
        <Button data-tour-id="settings-save" type="primary" onClick={finish}>
          完成设置，查看概览 →
        </Button>
      </div>
    </main>
  );
}
function Field({
  label,
  name,
  error,
  children,
}: {
  label: string;
  name?: string;
  error?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={error ? "field invalid" : "field"} data-field={name} data-tour-id={name ? "settings-" + name : undefined}>
      <label htmlFor={name}>{label}</label>
      {children}
      {error && (
        <div className="field-error" role="alert">
          ! {error}
        </div>
      )}
    </div>
  );
}
