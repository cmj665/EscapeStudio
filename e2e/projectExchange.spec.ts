import { test, expect, type Page } from "@playwright/test";
import { readFileSync } from "node:fs";
async function upload(page: Page, name: string, buffer: Buffer) {
  await page.getByRole("button", { name: "导入项目", exact: true }).click();
  await page
    .locator("input[type=file]")
    .setInputFiles({
      name,
      mimeType: name.endsWith(".zip") ? "application/zip" : "application/json",
      buffer,
    });
}
async function confirm(page: Page) {
  await page.getByRole("button", { name: "下一步：导入配置" }).click();
  await page.getByRole("button", { name: "确认导入新项目" }).click();
}
test("轻量导出和同环境导入，非法文件拒绝及保存失败回滚", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "使用示例项目" }).click();
  const oldId = page.url().split("/")[4];
  await page.getByRole("link", { name: "所有项目" }).click();
  await page.getByRole("button", { name: "导出项目", exact: true }).click();
  await page.getByLabel(/轻量项目数据/).check();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    page.getByRole("button", { name: "生成并下载" }).click(),
  ]);
  await download.saveAs("artifacts/phase6c-example.escape.json");
  const raw = readFileSync("artifacts/phase6c-example.escape.json");
  expect(JSON.parse(raw.toString()).history).toBeUndefined();
  await page
    .getByRole("button", { name: /关\s*闭/ })
    .last()
    .click();
  await upload(page, "invalid.escape.json", Buffer.from("{bad"));
  await expect(page.getByText("JSON 文件损坏或编码无效")).toBeVisible();
  await page.getByRole("button", { name: /取\s*消/ }).click();
  await expect(page.locator(".project-card")).toHaveCount(1);
  await upload(page, "backup.escape.json", raw);
  await expect(page.getByText("导入项目预览", { exact: true })).toBeVisible();
  await page.evaluate(() => {
    const original = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (value, key) {
      if (
        this.name === "workspace" &&
        key === "projects" &&
        Array.isArray(value) &&
        value.length > 1
      )
        throw Error("专项模拟保存失败");
      return original.call(this, value, key);
    };
  });
  await confirm(page);
  await expect(page.getByText(/专项模拟保存失败/)).toBeVisible();
  await page.getByRole("button", { name: /取\s*消/ }).click();
  await expect(page.locator(".project-card")).toHaveCount(1);
  await page.reload();
  await expect(page.locator(".project-card")).toHaveCount(1);
  await upload(page, "backup.escape.json", raw);
  await expect(page.getByText("导入项目预览", { exact: true })).toBeVisible();
  await confirm(page);
  await expect(page.getByText("项目导入成功", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "返回项目管理" }).click();
  await expect(page.locator(".project-card")).toHaveCount(2);
  const ids = await page.evaluate(async () => {
    const path = "/src/store/useWorkspace.ts";
    const { useWorkspace } = await import(path);
    return useWorkspace
      .getState()
      .projects.map((p: any) => ({
        id: p.id,
        props: p.props.map((o: any) => o.id),
      }));
  });
  expect(ids.some((p: any) => p.id === oldId)).toBe(true);
  expect(new Set(ids.flatMap((p: any) => p.props)).size).toBe(
    ids.reduce((n: number, p: any) => n + p.props.length, 0),
  );
});
test("四种隐藏方式及真实 Blob 资源跨存储恢复", async ({ page, browser }) => {
  test.setTimeout(90000);
  await page.goto("/projects");
  const base = new URL(page.url()).origin;
  const fixtures = await page.evaluate(async () => {
    const fixturePath = "/src/domain/hiddenDoorExample.ts",
      exchangePath = "/src/domain/projectExchange.ts";
    const { createHiddenDoorExample } = await import(fixturePath),
      { exportExchange } = await import(exchangePath);
    const canvas = document.createElement("canvas");
    canvas.width = 20;
    canvas.height = 20;
    canvas.getContext("2d")!.fillRect(0, 0, 20, 20);
    const blob = await new Promise<Blob>((resolve) =>
      canvas.toBlob((b) => resolve(b!), "image/png"),
    );
    const resource = URL.createObjectURL(blob);
    try {
      const result = [];
      for (const mode of ["slide", "leaf", "bookcase", "custom"]) {
        const p = createHiddenDoorExample(mode);
        p.cover = resource;
        const used = p.assets.find((a: any) => a.id === p.props[0].assetId);
        used.preview = resource;
        const exported = await exportExchange(p, { format: "zip" });
        result.push({
          mode,
          bytes: Array.from(exported.bytes),
          resources: exported.manifest.resources.length,
        });
      }
      return result;
    } finally {
      URL.revokeObjectURL(resource);
    }
  });
  const fresh = await browser.newContext();
  try {
    const target = await fresh.newPage();
    await target.goto(base + "/projects");
    await expect(target.locator(".project-card")).toHaveCount(0);
    for (const f of fixtures) {
      expect(f.resources).toBe(1);
      await upload(target, f.mode + ".escape.zip", Buffer.from(f.bytes));
      await expect(target.getByAltText("导入项目封面")).toHaveAttribute(
        "src",
        /^data:image\/png;base64,/,
      );
      await confirm(target);
      await expect(
        target.getByText("项目导入成功", { exact: true }),
      ).toBeVisible();
      await target.getByRole("button", { name: "返回项目管理" }).click();
    }
    await target.reload();
    await expect(target.locator(".project-card")).toHaveCount(4);
    const actual = await target.evaluate(async () => {
      const path = "/src/store/useWorkspace.ts";
      const { useWorkspace } = await import(path);
      return useWorkspace
        .getState()
        .projects.map((p: any) => ({
          mode: p.props[0].reveal.mode,
          cover: p.cover,
          preview: p.assets.find((a: any) => a.id === p.props[0].assetId)
            .preview,
          coverValid:
            !p.props[0].reveal.coverId ||
            p.props.some((o: any) => o.id === p.props[0].reveal.coverId),
          motionValid:
            !p.props[2]?.motion ||
            p.props[2].motion.trigger.sourceId === p.puzzles[0].id,
          reset: p.props[1].reset?.mode,
        }));
    });
    expect(actual.map((p: any) => p.mode).sort()).toEqual([
      "bookcase",
      "custom",
      "leaf",
      "slide",
    ]);
    for (const p of actual) {
      expect(p.cover).toMatch(/^data:image\/png;base64,/);
      expect(p.preview).toBe(p.cover);
      expect(p.coverValid).toBe(true);
      expect(p.motionValid).toBe(true);
      expect(p.reset).toBe("toggle");
    }
    await target.screenshot({
      path: "artifacts/phase6c-four-modes-restored.png",
    });
  } finally {
    await fresh.close();
  }
});
