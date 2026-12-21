import { test, expect } from "@playwright/test";
test("示例剧情、房间、道具属性、历史与刷新", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/projects");
  await page.getByRole("button", { name: "使用示例项目" }).click();
  await page.getByRole("link", { name: "剧情设计" }).click();
  await expect(
    page.getByRole("heading", { name: "故事剧情编辑器" }),
  ).toBeVisible();
  await expect(page.locator(".chapter-card")).toHaveCount(4);
  await page.locator('.chapter-card').first().dragTo(page.locator('.chapter-card').nth(2));
  await expect(page.locator('.chapter-card').nth(2)).toContainText('序章：神秘来信');
  await page.getByRole("button", { name: "＋ 新增" }).click();
  await page.getByLabel("章节标题").fill("新章节");
  await page.getByLabel("玩家可见剧情文本").fill("玩家看到了新线索。");
  await page.getByRole("link", { name: "空间设计" }).click();
  await page.getByRole("button", { name: "开始设计" }).click();
  await expect(page.getByText('完整密室地图')).toBeVisible();
  await page.getByRole('button',{name:'单房间编辑'}).click();
  await expect(page.locator('.room-card').filter({hasText:'侦探书房'})).toBeVisible();
  await page.getByRole("button", { name: "添加椅子" }).click();
  await expect(page.getByText("道具属性", { exact: true })).toBeVisible();
  await page.getByLabel("道具名称").fill("新椅子");
  await page.getByRole("button", { name: "↻ 旋转 90°" }).click();
  await expect(page.getByLabel("旋转角度")).toHaveValue("90");
  await page.getByRole("button", { name: "↶ 撤销" }).click();
  await expect(page.getByLabel("旋转角度")).toHaveValue("0");
  await page.getByRole("button", { name: "↷ 重做" }).click();
  await expect(page.getByLabel("旋转角度")).toHaveValue("90");
  await page.locator('.asset-card').filter({hasText:'椅子'}).dragTo(page.locator('.stage-shell'),{targetPosition:{x:380,y:220}});
  await expect(page.getByText('已放置椅子').first()).toBeVisible();
  await expect(page.locator('.save-status')).toHaveText('已保存到本机');
  await page.reload();
  await page.getByRole('button',{name:'单房间编辑'}).click();
  await expect(page.locator('.room-card').filter({hasText:'侦探书房'})).toBeVisible();
  await page.getByRole("link", { name: "剧情设计" }).click();
  await expect(page.getByText("新章节", { exact: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
test("空项目创建房间、放置与越界反馈", async ({ page }) => {
  await page.goto("/projects");
  await page.getByRole("button", { name: "创建密室项目" }).click();
  await page.getByRole("link", { name: "空间设计" }).click();
  await page.getByRole("button", { name: "开始设计" }).click();
  await page.getByRole("combobox", { name: "全局新建房间" }).click();
  await page.getByText("空白房间", { exact: true }).last().click();
  await page.getByRole('button',{name:'单房间编辑'}).click();
  await page.getByRole("button", { name: "添加书桌" }).click();
  await page.getByLabel("X 坐标（米）").fill("100");
  await expect(page.getByText(/超出「空白房间」边界/).first()).toBeVisible();
  await page.getByRole("button", { name: "↶ 撤销" }).click();
  await expect(page.getByText("房间属性", { exact: true })).toBeVisible();
});


