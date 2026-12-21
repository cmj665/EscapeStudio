import { test, expect } from "@playwright/test";
test("创建、动态校验、保存刷新与复制删除", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/projects");
  await page.getByRole("button", { name: "创建密室项目" }).click();
  await page.getByLabel("密室名称 *", { exact: true }).fill("测试密室");
  await page.screenshot({ path: "test-results/settings.png", fullPage: true });
  await page.getByRole("switch", { name: "需要真人NPC" }).click();
  await expect(page.getByLabel("NPC 数量 *", { exact: true })).toBeVisible();
  await page.getByRole("switch", { name: "需要真人NPC" }).click();
  await expect(page.getByLabel("NPC 数量 *", { exact: true })).toHaveCount(0);
  await page.getByLabel("最多人数 *", { exact: true }).fill("2");
  await expect(page.getByText("最多人数不能小于最少人数")).toBeVisible();
  await page.getByRole("button", { name: "完成设置，查看概览" }).click();
  await expect(page).toHaveURL(/settings/);
  await page.getByLabel("最多人数 *", { exact: true }).fill("6");
  await page.getByRole("button", { name: "保存草稿", exact: true }).click();
  await expect(page.getByText("草稿已保存", { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByLabel("密室名称 *", { exact: true })).toHaveValue(
    "测试密室",
  );
  await page.getByRole("button", { name: "完成设置，查看概览" }).click();
  await expect(page).toHaveURL(/overview/);
  await page.getByRole("link", { name: "所有项目" }).click();
  await page
    .getByRole("button", { name: "复制 测试密室", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "测试密室 · 副本" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "删除 测试密室 · 副本", exact: true })
    .click();
  await page.getByRole("button", { name: "确认删除" }).click();
  await expect(
    page.getByRole("heading", { name: "测试密室 · 副本" }),
  ).toHaveCount(0);
  expect(errors).toEqual([]);
});
test("条件主题、NPC 草稿保留和搜索空状态", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "使用示例项目" }).click();
  await page.getByRole("button", { name: "自定义", exact: false }).click();
  await expect(page.getByLabel("自定义主题 *", { exact: true })).toBeVisible();
  await page.getByLabel("自定义主题 *", { exact: true }).fill("海底遗迹");
  await page.getByRole("button", { name: "恐怖", exact: false }).click();
  await expect(page.getByText("恐怖元素", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "自定义", exact: false }).click();
  await expect(page.getByLabel("自定义主题 *", { exact: true })).toHaveValue(
    "海底遗迹",
  );
  await page.getByRole("switch", { name: "需要真人NPC" }).click();
  await page.getByLabel("NPC 角色描述").fill("守门人");
  await page.getByRole("switch", { name: "需要真人NPC" }).click();
  await page.getByRole("switch", { name: "需要真人NPC" }).click();
  await expect(page.getByLabel("NPC 角色描述")).toHaveValue("守门人");
  await page.getByRole("button", { name: "保存草稿", exact: true }).click();
  await expect(page.getByText("草稿已保存", { exact: true })).toBeVisible();
  await page.getByRole("link", { name: "所有项目" }).click();
  await page.getByLabel("搜索项目").fill("不存在的项目");
  await expect(page.getByText("没有匹配的项目")).toBeVisible();
});

