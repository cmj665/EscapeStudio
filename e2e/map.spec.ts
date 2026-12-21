import { test, expect } from "@playwright/test";
test("全局地图创建隐藏密道，刷新后连接与房间一致", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/projects");
  await page.getByRole("button", { name: "使用示例项目" }).click();
  await page.getByRole("link", { name: "空间设计" }).click();
  await page.getByRole("button", { name: "开始设计" }).click();
  await expect(page.getByText("完整密室地图")).toBeVisible();
  await expect(page.locator(".map-link-card")).toHaveCount(3);
  await page.getByRole('spinbutton',{name:'地图 X'}).fill('9');
  await expect(page.getByText(/与「秘密档案室」重叠/).first()).toBeVisible();
  await page.getByRole('spinbutton',{name:'地图 X'}).fill('1');
  await expect(page.getByRole('spinbutton',{name:'地图 X'})).toHaveValue('1.00');
  await page.getByRole("combobox", { name: "连接起始房间" }).click();
  await page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({hasText:'侦探书房'}).last().click();
  await page.getByRole("combobox", { name: "连接目标房间" }).click();
  await page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({hasText:'地下实验室'}).last().click();
  await page.locator('.map-side .ant-select[aria-label="连接类型"]').click();
  await page.locator('.ant-select-dropdown:visible .ant-select-item-option').filter({hasText:'密道'}).last().click();
  await page.getByRole("button", { name: "添加房间连接" }).click();
  await expect(page.locator(".map-link-card")).toHaveCount(4);
  await page.screenshot({path:'test-results/global-map.png',fullPage:true});
  await page.getByLabel("连接开启条件").fill("找到隐藏按钮");
  await expect(
    page.getByText("目前没有重叠、失效连接或不可达房间"),
  ).toBeVisible();
  await expect(page.locator(".save-status")).toHaveText("已保存到本机");
  await page.reload();
  await expect(page.locator(".map-link-card")).toHaveCount(4);
  expect(errors).toEqual([]);
});

