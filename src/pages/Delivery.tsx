import { themeLabel } from "../domain/projects";
import { useEffect, useState } from "react";
import {
  Alert,
  Button,
  Checkbox,
  Input,
  Modal,
  Radio,
  Space,
  Steps,
  Tag,
  Upload,
} from "antd";
import { Link, useNavigate, useParams } from "react-router-dom";
import type { Project } from "../domain/types";
import type { TestRecord } from "../domain/testReport";
import {
  exportExchange,
  importExchange,
  verifyImportedImages,
  remapImported,
} from "../domain/projectExchange";
import { MAX_PACKAGE } from "../domain/exchangeZip";
import { validateProject } from "../domain/projectValidation";
import { designVersion, designReport } from "../domain/designReport";
import {
  designDocument,
  testDocument,
  openPrintDocument,
} from "../domain/reportDocument";
import {
  loadTestRecords,
  saveImportedHistory,
  deleteProjectTestRecords,
} from "../services/testHistory";
import { useWorkspace } from "../store/useWorkspace";
import "./delivery.css";

function download(bytes: Uint8Array, name: string, mime: string) {
  const url = URL.createObjectURL(
    new Blob([new Uint8Array(bytes)], { type: mime }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
const errorText = (error: unknown) =>
  error instanceof Error ? error.message : String(error);
function Counts({ result }: { result: ReturnType<typeof validateProject> }) {
  return (
    <Space wrap>
      {(["ERROR", "WARNING", "INFO"] as const).map((level, i) => (
        <Tag key={level} color={["red", "orange", "blue"][i]}>
          {["错误", "警告", "建议"][i]}{" "}
          {result.issues.filter((x) => x.severity === level).length}
        </Tag>
      ))}
    </Space>
  );
}
function useHistory(projectId: string) {
  const [records, setRecords] = useState<TestRecord[]>([]),
    [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    loadTestRecords(projectId)
      .then((data) => {
        if (active) setRecords(data.filter((r) => r.result !== "running"));
      })
      .catch((e) => {
        if (active) setError(errorText(e));
      });
    return () => {
      active = false;
    };
  }, [projectId]);
  return { records, error };
}
export function ExportDialog({
  project,
  onClose,
}: {
  project: Project;
  onClose: () => void;
}) {
  const [format, setFormat] = useState<"json" | "zip">("zip"),
    [includeHistory, setIncludeHistory] = useState(false),
    [includeDesign, setIncludeDesign] = useState(false),
    [includeTest, setIncludeTest] = useState(false),
    [runCheck, setRunCheck] = useState(true),
    [name, setName] = useState(project.name || "未命名项目"),
    [progress, setProgress] = useState(""),
    [error, setError] = useState(""),
    [result, setResult] = useState<ReturnType<typeof validateProject>>(),
    [prepared, setPrepared] =
      useState<Awaited<ReturnType<typeof exportExchange>>>(),
    [done, setDone] = useState(false);
  const { records, error: historyError } = useHistory(project.id),
    [sessionId, setSessionId] = useState("");
  const selected = records.find((r) => r.id === sessionId) ?? records[0];
  const busy = !!progress;
  const save = (pack: Awaited<ReturnType<typeof exportExchange>>) => {
    const safe =
      name.trim().replace(/[<>:"/\\|?*\x00-\x1f]/g, "_") || "密室项目";
    download(
      pack.bytes,
      safe.replace(/\.escape\.(json|zip)$/i, "") + ".escape." + format,
      format === "zip" ? "application/zip" : "application/json",
    );
    setDone(true);
  };
  async function prepare() {
    setError("");
    setPrepared(undefined);
    setDone(false);
    setProgress("校验项目数据");
    try {
      const check = runCheck ? validateProject(project) : undefined;
      setResult(check);
      const reportFiles: Record<string, string> = {};
      if (includeDesign) reportFiles["design.html"] = designDocument(project);
      if (includeTest) {
        if (!selected) throw Error("请选择真实测试会话");
        reportFiles["test.html"] = testDocument(selected);
      }
      const history = includeHistory
        ? await loadTestRecords(project.id)
        : undefined;
      const pack = await exportExchange(
        project,
        { format, history, reports: reportFiles },
        setProgress,
      );
      setPrepared(pack);
      if (
        !pack.manifest.missing.length &&
        !check?.issues.some((i) => i.severity === "ERROR")
      )
        save(pack);
    } catch (e) {
      setError(errorText(e));
    } finally {
      setProgress("");
    }
  }
  const change = () => {
    setPrepared(undefined);
    setDone(false);
  };
  return (
    <Modal
      open
      title="项目导出配置"
      width={690}
      onCancel={onClose}
      closable={!busy}
      maskClosable={!busy}
      footer={
        <Space>
          <Button disabled={busy} onClick={onClose}>
            关闭
          </Button>
          {prepared && !done ? (
            <Button type="primary" danger onClick={() => save(prepared)}>
              确认继续备份
            </Button>
          ) : (
            <Button type="primary" loading={busy} onClick={prepare}>
              生成并下载
            </Button>
          )}
        </Space>
      }
    >
      <div className="delivery-form">
        <Radio.Group
          value={format}
          onChange={(e) => {
            setFormat(e.target.value);
            change();
          }}
        >
          <Space direction="vertical">
            <Radio value="zip">完整资源包 (.escape.zip)</Radio>
            <Radio value="json">轻量项目数据 (.escape.json)</Radio>
          </Space>
        </Radio.Group>
        <Alert
          type="info"
          message={
            format === "zip"
              ? "包含项目数据与可读取的本地资源；可附带独立 HTML 报告。"
              : "内嵌图片保留在项目数据中，无法携带的临时资源将提示；附加报告以 HTML 文本包含在 JSON 中。"
          }
        />
        <Checkbox
          checked={includeHistory}
          onChange={(e) => {
            setIncludeHistory(e.target.checked);
            change();
          }}
        >
          包含玩家测试历史
        </Checkbox>
        <Checkbox
          checked={includeDesign}
          onChange={(e) => {
            setIncludeDesign(e.target.checked);
            change();
          }}
        >
          附带密室设计报告（HTML）
        </Checkbox>
        <Checkbox
          disabled={!records.length}
          checked={includeTest}
          onChange={(e) => {
            setIncludeTest(e.target.checked);
            change();
          }}
        >
          附带玩家测试报告（HTML）
        </Checkbox>
        {includeTest && (
          <label>
            测试会话
            <select
              aria-label="导出测试会话"
              value={selected?.id ?? ""}
              onChange={(e) => {
                setSessionId(e.target.value);
                change();
              }}
            >
              {records.map((r) => (
                <option key={r.id} value={r.id}>
                  {new Date(r.startedAt).toLocaleString()} · {r.result}
                </option>
              ))}
            </select>
          </label>
        )}
        <Checkbox
          checked={runCheck}
          onChange={(e) => {
            setRunCheck(e.target.checked);
            change();
          }}
        >
          执行导出前项目检查
        </Checkbox>
        <label>
          文件名称
          <Input
            aria-label="导出文件名称"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <p>
          最近玩家测试{" "}
          {records[0]
            ? new Date(records[0].startedAt).toLocaleString() +
              " · " +
              records[0].result
            : "尚未测试"}
          。
          {records.some((r) => r.version === designVersion(project))
            ? "当前设计版本已有测试记录。"
            : "当前设计版本暂无测试记录。"}
        </p>
        {historyError && <Alert type="warning" message={historyError} />}
        {result && (
          <div className="delivery-check">
            <strong>导出前项目检查</strong>
            <Counts result={result} />
            <Link to={"/projects/" + project.id + "/check"} onClick={onClose}>
              查看并定位问题
            </Link>
            {result.issues.some((i) => i.severity === "ERROR") && (
              <p>设计存在错误，可以确认继续生成备份。</p>
            )}
          </div>
        )}
        {prepared && (
          <div>
            <p>
              已整理 {prepared.manifest.resources.length} 个资源文件，缺失{" "}
              {prepared.manifest.missing.length} 个。
            </p>
            {prepared.manifest.missing.map((m, i) => (
              <Alert
                key={i}
                type="warning"
                message={
                  (m.ref.assetId ?? "项目") +
                  " / " +
                  m.ref.field +
                  "：" +
                  m.reason
                }
              />
            ))}
          </div>
        )}
        {progress && <Alert type="info" message={progress} />}
        {error && <Alert type="error" message={error} />}
        {done && <Alert type="success" message="文件已生成并提交浏览器下载" />}
      </div>
    </Modal>
  );
}
export function ImportDialog({ onClose }: { onClose: () => void }) {
  const nav = useNavigate(),
    [file, setFile] = useState<File>(),
    [preview, setPreview] = useState<ReturnType<typeof importExchange>>(),
    [name, setName] = useState(""),
    [restore, setRestore] = useState(false),
    [stage, setStage] = useState(0),
    [progress, setProgress] = useState(""),
    [error, setError] = useState(""),
    [imported, setImported] = useState("");
  const busy = !!progress;
  async function parse(f: File) {
    setError("");
    setPreview(undefined);
    setFile(f);
    setStage(1);
    setProgress("读取、解析及校验文件");
    try {
      if (f.size > MAX_PACKAGE) throw Error("文件不能超过 64 MiB");
      const format = f.name.toLowerCase().endsWith(".escape.zip")
        ? "zip"
        : f.name.toLowerCase().endsWith(".escape.json") ||
            f.name.toLowerCase().endsWith(".json")
          ? "json"
          : undefined;
      if (!format) throw Error("请选择 .escape.json 或 .escape.zip 文件");
      const parsed = importExchange(
        new Uint8Array(await f.arrayBuffer()),
        format,
      );
      await verifyImportedImages(parsed.project);
      setPreview(parsed);
      setName(parsed.project.name);
      setRestore(false);
      setStage(2);
    } catch (e) {
      setError(errorText(e));
      setStage(0);
    } finally {
      setProgress("");
    }
  }
  async function commit() {
    if (!preview || busy) return;
    setError("");
    setProgress("准备新项目及历史引用");
    setStage(4);
    const data = remapImported(
      preview.project,
      restore ? preview.history : [],
      name,
    );
    let historySaved = false;
    try {
      await saveImportedHistory(data.history);
      historySaved = true;
      await useWorkspace.getState().importProject(data.project);
      setImported(data.project.id);
      setStage(5);
    } catch (e) {
      try {
        if (historySaved) await deleteProjectTestRecords(data.project.id);
      } catch {
        setError("测试历史暂存清理失败，请重试");
      }
      setError(errorText(e));
      setStage(3);
    } finally {
      setProgress("");
    }
  }
  return (
    <Modal
      open
      title="导入项目"
      width={740}
      onCancel={onClose}
      closable={!busy}
      maskClosable={!busy}
      footer={
        <Space>
          {stage === 2 && (
            <Button type="primary" onClick={() => setStage(3)}>
              下一步：导入配置
            </Button>
          )}
          {stage === 3 && (
            <>
              <Button onClick={() => setStage(2)}>返回预览</Button>
              <Button type="primary" loading={busy} onClick={commit}>
                确认导入新项目
              </Button>
            </>
          )}
          {stage === 5 && (
            <>
              <Button
                onClick={() => {
                  onClose();
                  nav("/projects/" + imported + "/check");
                }}
              >
                执行项目检查
              </Button>
              <Button
                type="primary"
                onClick={() => {
                  onClose();
                  nav("/projects/" + imported + "/overview");
                }}
              >
                打开项目
              </Button>
            </>
          )}
          <Button onClick={onClose} disabled={busy}>
            {stage === 5 ? "返回项目管理" : "取消"}
          </Button>
        </Space>
      }
    >
      <Steps
        size="small"
        current={stage}
        items={[
          "选择文件",
          "解析校验",
          "项目预览",
          "导入配置",
          "执行导入",
          "导入完成",
        ].map((title) => ({ title }))}
      />
      <div className="delivery-form">
        {stage < 2 && (
          <Upload.Dragger
            accept=".json,.zip"
            multiple={false}
            showUploadList={false}
            disabled={busy}
            beforeUpload={(f) => {
              void parse(f);
              return false;
            }}
          >
            <p>点击或拖拽 .escape.json / .escape.zip</p>
            <p>单个文件上限 64 MiB</p>
          </Upload.Dragger>
        )}
        {file && (
          <p>
            {file.name} · {(file.size / 1024).toFixed(1)} KB ·{" "}
            {file.type || "项目交换文件"}
          </p>
        )}
        {preview && stage === 2 && (
          <>
            <h3>导入项目预览</h3>
            {preview.project.cover && (
              <img
                className="delivery-cover"
                src={preview.project.cover}
                alt="导入项目封面"
              />
            )}
            <strong>{preview.project.name || "未命名项目"}</strong>
            <p>
              主题 {themeLabel(preview.project.settings)} · 房间{" "}
              {preview.project.rooms.length} · 道具{" "}
              {preview.project.props.length} · 谜题{" "}
              {preview.project.puzzles.length} · 机关{" "}
              {designReport(preview.project).stats["机关"]}
            </p>
            <p>
              资源文件 {preview.manifest.resources.length} · 测试历史{" "}
              {preview.history.length} 条 ·{" "}
              {preview.legacy
                ? "旧 schema 2 数据已迁移"
                : "交换版本 1 / 数据版本 2"}
            </p>
            <Counts result={preview.check} />
            {preview.manifest.missing.map((m, i) => (
              <Alert
                key={i}
                type="warning"
                message={"缺失资源：" + m.ref.field + " " + m.reason}
              />
            ))}
            <Alert
              type="info"
              message="当前为只读预览，确认导入后才保存到本机。"
            />
          </>
        )}
        {stage === 3 && preview && (
          <>
            <Alert
              type="info"
              message="导入为独立新项目。原有实例引用将完整重新映射。"
            />
            <label>
              导入后的项目名称
              <Input
                aria-label="导入后的项目名称"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <Checkbox
              disabled={!preview.history.length}
              checked={restore}
              onChange={(e) => setRestore(e.target.checked)}
            >
              恢复附带测试历史（{preview.history.length} 条）
            </Checkbox>
          </>
        )}
        {progress && <Alert type="info" message={progress} />}
        {error && <Alert type="error" message={error} />}
        {stage === 5 && (
          <Alert
            showIcon
            type="success"
            message="项目导入成功"
            description="项目和已选择的测试历史已保存到独立的新项目。"
          />
        )}
      </div>
    </Modal>
  );
}
export function Delivery() {
  const { id } = useParams(),
    project = useWorkspace((s) => s.projects.find((p) => p.id === id)),
    [exporting, setExporting] = useState(false),
    [recordId, setRecordId] = useState(""),
    [error, setError] = useState("");
  const { records } = useHistory(id ?? "");
  if (!project) return null;
  const selected = records.find((r) => r.id === recordId) ?? records[0];
  const print = (html: () => string) => {
    try {
      setError("");
      openPrintDocument(html());
    } catch (e) {
      setError(errorText(e));
    }
  };
  return (
    <main className="delivery">
      <h1>项目交付</h1>
      <p>{project.name}</p>
      <section className="panel">
        <h2>交付准备</h2>
        <Counts result={validateProject(project)} />
        <p>
          最近测试 {records[0] ? records[0].result : "尚未测试"} ·{" "}
          {records.some((r) => r.version === designVersion(project))
            ? "当前设计版本已测试"
            : "当前设计版本暂无测试记录"}
        </p>
        <Space>
          <Link to={"/projects/" + id + "/check"}>项目检查</Link>
          <Link to={"/projects/" + id + "/reports"}>设计与测试报告</Link>
        </Space>
      </section>
      <section className="panel">
        <h2>项目文件</h2>
        <p>轻量数据或完整资源包，默认不包含玩家测试历史。</p>
        <Button type="primary" onClick={() => setExporting(true)}>
          导出项目
        </Button>
      </section>
      <section className="panel">
        <h2>报告 PDF 交付</h2>
        <p>打开浅色完整报告，在浏览器打印窗口选择“另存为 PDF”。</p>
        <Space wrap>
          <Button onClick={() => print(() => designDocument(project))}>
            密室设计报告 PDF
          </Button>
          <select
            aria-label="选择历史报告"
            value={selected?.id ?? ""}
            onChange={(e) => setRecordId(e.target.value)}
          >
            {records.map((r) => (
              <option key={r.id} value={r.id}>
                {new Date(r.startedAt).toLocaleString()} · {r.result}
              </option>
            ))}
          </select>
          <Button
            disabled={!selected}
            onClick={() => print(() => testDocument(selected!))}
          >
            玩家测试报告 PDF
          </Button>
        </Space>
        {error && <Alert type="error" message={error} />}
      </section>
      {exporting && (
        <ExportDialog project={project} onClose={() => setExporting(false)} />
      )}
    </main>
  );
}
