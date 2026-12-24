import { test, expect } from "@playwright/test";
test.use({ viewport: { width: 1600, height: 1000 } });
test("设计报告、项目检查摘要、列表测试记录、重启及历史对比", async ({
  page,
}) => {
  await page.addInitScript(() => {
    const native = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (type, ...args) {
      if (type === "webgl" || type === "webgl2") return null;
      return native.apply(this, [type, ...args] as Parameters<typeof native>);
    };
  });
  await page.goto("/projects");
  await page.getByRole("button", { name: "使用示例项目" }).click();
  await page.getByRole("link", { name: "项目检查" }).click();
  await page.getByRole("button", { name: "开始检查" }).click();
  await page.getByRole("link", { name: "设计与测试报告" }).click();
  await expect(page.getByText("项目检查摘要")).toBeVisible();
  await expect(page.getByText("当前版本", { exact: true })).toBeVisible();
  await page.screenshot({ path: "artifacts/report-design.png" });
  await page
    .getByText("空间结构", { exact: true })
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: "artifacts/report-space.png" });
  await page
    .getByText("道具清单", { exact: true })
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: "artifacts/report-items.png" });
  await page
    .getByText("谜题设计摘要", { exact: true })
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: "artifacts/report-puzzles.png" });
  await page
    .getByText("机关设计摘要", { exact: true })
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: "artifacts/report-mechanisms.png" });
  await page.getByRole("link", { name: "玩家测试" }).click();
  await page.getByRole("button", { name: "开始玩家测试" }).click();
  await page.getByRole("button", { name: "键盘模式" }).click();
  await page.getByRole("button", { name: "保险箱", exact: true }).click();
  await page.getByRole("button", { name: /输入密码/ }).click();
  for (let i = 0; i < 2; i++) {
    await page.getByLabel("谜题答案").fill("0000");
    await page.getByRole("button", { name: /确\s*认/ }).click();
  }
  await page.getByLabel("谜题答案").fill("0716");
  await page.getByRole("button", { name: /确\s*认/ }).click();
  await page.getByRole("button", { name: "暂停 Esc" }).click();
  await page.getByRole("button", { name: "重新开始" }).click();
  await page.getByRole("button", { name: "结束测试并查看报告" }).click();
  await expect(page.getByText("测试概览", { exact: true })).toBeVisible();
  await expect(
    page.getByText("主动结束", { exact: true }).first(),
  ).toBeVisible();
  await page
    .getByText("测试概览", { exact: true })
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: "artifacts/report-ended.png" });
  await page.reload();
  await expect(page.getByText("测试历史", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "查看报告", exact: true }),
  ).toHaveCount(2);
  await page
    .getByRole("button", { name: "查看报告", exact: true })
    .nth(1)
    .click();
  await expect(
    page
      .getByText("保险箱密码谜题 多次错误尝试")
      .or(page.getByText(/多次错误尝试/))
      .first(),
  ).toBeVisible();
  await page
    .getByText("关键操作时间轴", { exact: true })
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: "artifacts/report-timeline.png" });
  await page
    .getByText("体验观察与修复引导", { exact: true })
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: "artifacts/report-observations.png" });
  await page
    .locator(".ant-card")
    .filter({ has: page.getByText("测试历史", { exact: true }) })
    .getByRole("checkbox")
    .nth(0)
    .check();
  await page
    .locator(".ant-card")
    .filter({ has: page.getByText("测试历史", { exact: true }) })
    .getByRole("checkbox")
    .nth(1)
    .check();
  await expect(page.getByText("测试对比", { exact: true })).toBeVisible();
  await page
    .getByText("测试对比", { exact: true })
    .evaluate((el) => el.scrollIntoView({ block: "start" }));
  await page.screenshot({ path: "artifacts/report-compare.png" });
  await page
    .getByRole("button", { name: "删除记录", exact: true })
    .first()
    .click();
  await page.getByRole("button", { name: "确认删除" }).click();
  await expect(
    page.getByRole("button", { name: "查看报告", exact: true }),
  ).toHaveCount(1);
  await page.getByRole("link", { name: "基本设置" }).click();
  await page.locator("#name").fill("修改后的密室");
  await page.getByRole("link", { name: "设计与测试报告" }).click();
  await expect(
    page.getByText("修改后的密室", { exact: true }).first(),
  ).toBeVisible();
  await page.getByRole("tab", { name: "玩家测试报告" }).click();
  await expect(page.getByText(/历史版本/)).toBeVisible();
  await expect(
    page.getByText("消失的第七封信", { exact: true }).first(),
  ).toBeVisible();
  await page
    .locator(".report-observation")
    .filter({ hasText: "多次错误尝试" })
    .getByRole("link", { name: "定位谜题" })
    .first()
    .click();
  await expect(page.locator(".logic-card.selected")).toBeVisible();
  await page.getByRole("link", { name: "所有项目" }).click();
  await page.getByRole("button", { name: "使用示例项目" }).click();
  await page.getByRole("link", { name: "设计与测试报告" }).click();
  await page.getByRole("tab", { name: "玩家测试报告" }).click();
  await expect(page.getByText(/暂无符合条件的测试记录/)).toBeVisible();
  await page.getByRole("link", { name: "开始玩家测试" }).first().click();
  await page.getByRole("button", { name: "开始玩家测试" }).click();
  await page.waitForTimeout(500);
  await page.reload();
  await page.getByRole("link", { name: /返回空间设计/ }).click();
  const guide = page.getByRole("dialog", { name: "2D 空间编辑入门" });
  await expect(guide).toBeVisible();
  await guide.getByRole("button", { name: "开始设计" }).click();
  await expect(guide).toBeHidden();
  await page.getByRole("link", { name: "设计与测试报告" }).click();
  await page.getByRole("tab", { name: "玩家测试报告" }).click();
  await expect(
    page.getByText("异常中断", { exact: true }).first(),
  ).toBeVisible();
});
