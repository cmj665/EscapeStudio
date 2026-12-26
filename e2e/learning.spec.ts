import { test, expect } from "@playwright/test";

test("首次欢迎、跨页导览、刷新恢复、窄窗口和重新学习", async ({ page }) => {
  await page.goto("/projects");
  await expect(
    page.getByRole("heading", { name: "欢迎来到密室工坊" }),
  ).toBeVisible();
  await page.screenshot({ path: "artifacts/phase7-welcome.png" });
  await page.getByRole("button", { name: "创建第一个项目" }).click();
  await page.getByRole("region", { name: "逐步操作引导" }).getByRole("button", { name: "暂停" }).click();
  await page.getByRole("button", { name: "帮助中心" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "开始导览" }).first().click();
  const tour = page.getByRole("region", { name: "交互式导览" });
  await expect(tour).toBeVisible();
  await expect(tour.getByText("项目基本信息", { exact: true })).toBeVisible();
  await page.screenshot({ path: "artifacts/phase7-first-project.png" });
  await tour.getByRole("button", { name: "下一步" }).click();
  await expect(page).toHaveURL(/\/rooms$/);
  await expect(tour.getByText("空间工作台", { exact: true })).toBeVisible();
  await expect(page.locator(".save-status")).toHaveText("已保存到本机");
  await page.reload();
  await expect(tour.getByText("空间工作台", { exact: true })).toBeVisible();
  await page.setViewportSize({ width: 900, height: 650 });
  const box = await tour.boundingBox();
  expect(box!.x).toBeGreaterThanOrEqual(0);
  expect(box!.y + box!.height).toBeLessThanOrEqual(650);
  await tour.getByRole("button", { name: "暂停导览" }).click();
  await expect(tour).toHaveCount(0);
  await page.getByRole("button", { name: "帮助中心" }).click();
  await page.screenshot({ path: "artifacts/phase7-help.png" });
  await page.getByRole("button", { name: "继续上次导览" }).click();
  await expect(tour).toBeVisible();
  await expect(page.getByRole("dialog")).toBeHidden();
  await page.keyboard.press("Escape");
  await expect(tour).toHaveCount(0);
  await page.getByRole("link", { name: "所有项目" }).click();
  await expect(page.getByText("欢迎来到密室工坊")).toHaveCount(0);
  await page.reload();
  await expect(page.getByText("欢迎来到密室工坊")).toHaveCount(0);
});

test("跳过欢迎后不打扰，教学项目真实拖拽及容器数据推进", async ({ page }) => {
  test.setTimeout(120000);
  page.setDefaultTimeout(12000);
  await page.setViewportSize({ width: 1600, height: 1300 });
  await page.goto("/projects");
  await page.getByRole("button", { name: "稍后再说" }).click();
  await page.reload();
  await expect(page.getByText("欢迎来到密室工坊")).toHaveCount(0);
  await page.getByRole("button", { name: "帮助中心" }).click();
  await page.getByRole("button", { name: "开始新的教学项目" }).click();
  const lesson = page.getByRole("region", { name: "交互式教学任务" });
  await expect(lesson.getByText("1/10 已完成", { exact: false })).toBeVisible();
  await page.screenshot({ path: "artifacts/phase7-lesson-tasks.png" });
  await page.getByRole("link", { name: "空间设计" }).click();
  await page.getByRole("combobox", { name: "全局新建房间" }).click();
  await page.getByText("侦探书房", { exact: true }).last().click();
  await page.getByRole("button", { name: "确认创建" }).click();
  await expect(lesson.getByText("2/10 已完成", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "单房间编辑" }).click();
  await page.getByRole("button", { name: "收起任务" }).click();
  await page.getByRole("button", { name: "3D 编辑" }).click();
  await page.getByRole("button", { name: /顶\s*视/ }).click();
  const viewport = page.locator(".scene3d-viewport"),
    source = page.locator(".asset-card").filter({ hasText: "书桌" }).first();
  await source.scrollIntoViewIfNeeded();
  const start = await source.boundingBox(),
    end = await viewport.boundingBox();
  expect(start).not.toBeNull();
  expect(end).not.toBeNull();
  await page.mouse.move(
    start!.x + start!.width / 2,
    start!.y + start!.height / 2,
  );
  await page.mouse.down();
  await page.mouse.move(
    start!.x + start!.width / 2 + 8,
    start!.y + start!.height / 2 + 8,
    { steps: 4 },
  );
  await page.mouse.move(end!.x + end!.width / 2, end!.y + end!.height / 2, {
    steps: 20,
  });
  await page.waitForTimeout(200);
  await page.mouse.up();
  await expect(page.getByLabel("道具名称")).toHaveValue("书桌");
  await expect(lesson.getByText("3/10 已完成", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "添加书架" }).click();
  await expect(lesson.getByText("4/10 已完成", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "添加上锁抽屉" }).click();
  await page.getByRole("button", { name: "添加新物品" }).click();
  await page.getByRole("button", { name: "创建并放置" }).click();
  await expect(lesson.getByText("5/10 已完成", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "展开任务" }).click();
  await page.screenshot({ path: "artifacts/phase7-lesson-progress.png" });
  await expect(page.locator(".save-status")).toHaveText("已保存到本机");
  await page.reload();
  await expect(lesson.getByText("5/10 已完成", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "单房间编辑" }).click();
  await page.getByRole("button", { name: "收起任务" }).click();
  await page.getByRole("button", { name: "添加日记" }).click();
  await page.getByLabel("阅读内容").fill("密码为 1234");
  await expect(lesson.getByText("6/10 已完成", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "添加保险箱" }).click();
  await page.getByLabel("解锁方式", { exact: true }).first().click();
  await page.getByText("数字密码", { exact: true }).last().click();
  await page.getByLabel("机关数字密码").fill("1234");
  await expect(lesson.getByText("7/10 已完成", { exact: false })).toBeVisible();
  await page.getByRole("button", { name: "全局地图" }).click();
  await page.getByRole("combobox", { name: "全局新建房间" }).click();
  await page.getByText("自定义房间", { exact: true }).last().click();
  await page.getByRole("button", { name: "确认创建" }).click();
  await page.getByRole("button", { name: "单房间编辑" }).click();
  await page.locator(".room-card").filter({ hasText: "侦探书房" }).click();
  const number = async (label: string, value: string) => {
    const field = page.getByLabel(label, { exact: true });
    await field.fill(value);
    await field.press("Tab");
  };
  await page.locator(".tree-name").getByText("书架", { exact: true }).click();
  await number("Z 坐标（米）", "3");
  await number("X 坐标（米）", "6.35");
  await number("旋转角度", "90");
  await expect(page.getByLabel("旋转角度", { exact: true })).toHaveValue("90");
  await expect(page.getByLabel("X 坐标（米）", { exact: true })).toHaveValue(
    "6.35",
  );
  await page.getByRole("button", { name: "添加按钮", exact: true }).click();
  await page.getByRole("button", { name: "添加暗门", exact: true }).click();
  await page.getByLabel("暗门所属墙体", { exact: true }).first().click();
  await page.getByText("右墙", { exact: true }).last().click();
  await number("Z 坐标（米）", "3");
  await page.getByLabel("暗门目标房间", { exact: true }).first().click();
  await page.getByText("自定义房间", { exact: true }).last().click();
  await page.getByLabel("入口显现方式", { exact: true }).first().click();
  await page.getByText("书架遮挡", { exact: true }).last().click();
  await page.getByLabel("暗门遮挡物", { exact: true }).first().click();
  await page.getByText("书架 · 侦探书房", { exact: true }).last().click();
  await number("遮挡物 B Z", "5");
  await page.getByLabel("暗门触发机关", { exact: true }).first().click();
  await page.getByText("按钮 · 侦探书房", { exact: true }).last().click();
  await expect(lesson.getByText("8/10 已完成", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "项目检查" }).click();
  await page.getByRole("button", { name: "开始检查" }).click();
  await expect(lesson.getByText("9/10 已完成", { exact: false })).toBeVisible();
  await page.getByRole("link", { name: "玩家测试" }).click();
  await page.getByRole("button", { name: "开始玩家测试" }).click();
  await page.getByRole("button", { name: /进入视角/ }).click();
  await expect
    .poll(() => page.evaluate(() => document.pointerLockElement?.tagName))
    .toBe("CANVAS");
  await page.keyboard.down("w");
  await page.waitForTimeout(1600);
  await page.keyboard.up("w");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "结束测试并查看报告" }).click();
  await expect(
    lesson.getByText("10/10 已完成", { exact: false }),
  ).toBeVisible();
  await page.screenshot({ path: "artifacts/phase7-lesson-completed.png" });
  const originalLessonId = page.url().split("/")[4];
  await page.getByRole("link", { name: "所有项目" }).click();
  await page.getByRole("button", { name: "导出项目", exact: true }).click();
  await page.getByLabel(/轻量项目数据/).check();
  const [download] = await Promise.all([
    page.waitForEvent("download"),
    (async () => {
      await page.getByRole("button", { name: "生成并下载" }).click();
      await page.getByRole("button", { name: "确认继续备份" }).click();
    })(),
  ]);
  await download.saveAs("artifacts/phase7-lesson.escape.json");
  await page
    .getByRole("button", { name: /关\s*闭/ })
    .last()
    .click();
  await page.getByRole("button", { name: "导入项目", exact: true }).click();
  await page
    .locator("input[type=file]")
    .setInputFiles("artifacts/phase7-lesson.escape.json");
  await page.getByRole("button", { name: "下一步：导入配置" }).click();
  await page.getByRole("button", { name: "确认导入新项目" }).click();
  await expect(page.getByText("项目导入成功", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "打开项目", exact: true }).click();
  expect(page.url()).not.toContain(originalLessonId);
  await expect(lesson).toHaveCount(0);
  await page.getByRole("button", { name: "帮助中心" }).click();
  await page.getByRole("button", { name: "继续教学项目" }).click();
  expect(page.url()).toContain(originalLessonId);
  await expect(
    lesson.getByText("10/10 已完成", { exact: false }),
  ).toBeVisible();
  await page.getByRole("link", { name: "所有项目" }).click();
  await page.getByRole("button", { name: "使用示例项目" }).click();
  await expect(
    page.getByRole("region", { name: "交互式教学任务" }),
  ).toHaveCount(0);
  await page.getByRole("link", { name: "空间设计" }).click();
  await page.getByRole("button", { name: "页面导览" }).click();
  const tour = page.getByRole("region", { name: "交互式导览" });
  await tour.getByRole("button", { name: "下一步" }).click();
  await expect(tour.getByText("素材库", { exact: true })).toBeVisible();
  await expect(page.locator(".scene3d-viewport canvas")).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "artifacts/phase7-space-tour.png" });
  await tour.getByRole("button", { name: "下一步" }).click();
  await expect(tour.getByText("场景对象树", { exact: true })).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "artifacts/phase7-hierarchy-tour.png" });
  await tour.getByRole("button", { name: "下一步" }).click();
  await expect(
    tour.getByText("空间画布与 3D 操作", { exact: true }),
  ).toBeVisible();
  await page.waitForTimeout(300);
  await page.screenshot({ path: "artifacts/phase7-3d-tour.png" });
  await tour.getByRole("button", { name: "关闭导览" }).click();
  await page.getByRole("link", { name: "谜题与机关" }).click();
  await page.getByRole("button", { name: "页面导览" }).click();
  await expect(tour.getByText("谜题设计", { exact: true })).toBeVisible();
  await page.screenshot({ path: "artifacts/phase7-logic-tour.png" });
  await tour.getByRole("button", { name: "关闭导览" }).click();
  await page.getByRole("button", { name: "帮助中心" }).click();
  await page
    .getByRole("dialog")
    .getByText("机关编辑器", { exact: true })
    .locator("..")
    .getByRole("button", { name: "开始导览" })
    .click();
  await tour.getByRole("button", { name: "下一步" }).click();
  await expect(tour.getByText("机关触发与动作", { exact: true })).toBeVisible();
  await page.screenshot({ path: "artifacts/phase7-mechanism-tour.png" });
  await tour.getByRole("button", { name: "关闭导览" }).click();
});
