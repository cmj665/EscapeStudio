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
  await page.getByText("自定义房间", { exact: true }).last().click();
  await page.getByRole("button", { name: "确认创建" }).click();
  await page.getByRole('button',{name:'单房间编辑'}).click();
  await page.getByRole("button", { name: "添加书桌" }).click();
  await page.getByLabel("X 坐标（米）").fill("100");
  await expect(page.getByText(/超出「自定义房间」边界/).first()).toBeVisible();
  await page.getByRole("button", { name: "↶ 撤销" }).click();
  await expect(page.getByText("房间属性", { exact: true })).toBeVisible();
});



test("地图平移、同名房间连线与自定义物件跨视图", async ({page}) => {
  await page.setViewportSize({width: 1600, height: 1050});
  await page.goto("/projects");
  page.setDefaultTimeout(6500);
  const button = (name: string) => page.getByRole("button", {name});
  await button("创建密室项目").click();
  await page.getByRole("link", {name: "空间设计"}).click();
  await button("开始设计").click();
  for (let i = 0; i < 2; i++) {
    await page.getByRole("combobox", {name: "全局新建房间"}).click();
    await page.getByText("自定义房间", {exact: true}).last().click();
    await page.getByLabel("新房间名称").fill("书房");
    await button("确认创建").click();
    await expect(page.getByRole("dialog")).toBeHidden();
  }
  const map = page.locator(".map-stage canvas").first();
  await map.scrollIntoViewIfNeeded();
  const box = (await map.boundingBox())!;
  const move = (x: number, y: number) => page.mouse.move(box.x + x, box.y + y);
  await move(360, 360);
  await page.mouse.down();
  await move(400, 400);
  await page.mouse.up();
  await button("在地图上连线").click();
  // 初始画布原点 (65,80)，每米 36 像素，平移后连接两间房的中点。
  await page.mouse.click(box.x + 321, box.y + 228);
  await page.mouse.click(box.x + 573, box.y + 228);
  await expect(page.locator(".map-link-card")).toContainText("书房（1）");
  await page.keyboard.press("Control+z");
  await expect(page.locator(".map-link-card")).toHaveCount(0);
  await button("单房间编辑").click();
  await button("＋ 自定义物件").click();
  await page.getByLabel("物件名称").fill("玻璃珠");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("基础形状")).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await page.getByText("球体", {exact:true}).last().click();
  await button("保存到素材库").click();
  await expect(page.getByRole("dialog")).toBeHidden();
  await button("添加玻璃珠").click();
  await expect(page.getByLabel("道具名称")).toHaveValue("玻璃珠");
  await button("3D 编辑").click();
  await expect(page.locator(".scene3d-object-label")).toContainText("玻璃珠");
  await button("2D 平面").click();
  await expect(page.getByLabel("道具名称")).toHaveValue("玻璃珠");
});
