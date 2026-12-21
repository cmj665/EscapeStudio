import { test, expect } from "@playwright/test";

test("同一素材多实例、容器移入与刷新保持唯一实例数据", async ({ page }) => {
  await page.setViewportSize({ width: 1600, height: 1300 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/projects");
  await page.getByRole("button", { name: "使用示例项目" }).click();
  await page.getByRole("link", { name: "空间设计" }).click();
  await page.getByRole("button", { name: "开始设计" }).click();
  await page.getByRole("button", { name: "单房间编辑" }).click();
  await expect(page.getByRole("heading", { name: "场景对象树" })).toBeVisible();
  await page.getByRole("button", { name: "添加保险箱" }).click();
  await expect(
    page.locator(".tree-node").filter({ hasText: "保险箱" }),
  ).toHaveCount(2);
  const read = () =>
    page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((resolve, reject) => {
        const req = indexedDB.open("escape-studio-v2");
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      const projects = await new Promise<any[]>((resolve, reject) => {
        const tx = db.transaction("workspace", "readonly");
        const req = tx.objectStore("workspace").get("projects");
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
      db.close();
      return projects[0].props.map((x: any) => ({
        id: x.id,
        assetId: x.assetId,
        parentId: x.parentId,
        roomId: x.roomId,
      }));
    });
  await expect
    .poll(async () => (await read()).filter((x) => x.assetId === "safe").length)
    .toBe(2);
  const before = await read();
  const newSafe = before.filter((x) => x.assetId === "safe")[1];
  await page.locator(".tree-node").filter({ hasText: "保险箱" }).last().click();
  await page.getByRole("button", { name: "添加新物品" }).click();
  await page.getByRole("button", { name: "创建并放置" }).click();
  const knownKeyIds = new Set(
    before.filter((x) => x.assetId === "key").map((x) => x.id),
  );
  await expect
    .poll(async () => (await read()).filter((x) => x.assetId === "key").length)
    .toBe(knownKeyIds.size + 1);
  const withNew = await read();
  const newKey = withNew.find(
    (x) => x.assetId === "key" && !knownKeyIds.has(x.id),
  )!;
  expect(newKey.parentId).toBe(newSafe.id);
  const originalSafe = before.filter((x) => x.assetId === "safe")[0];
  await page
    .locator(`[data-instance-id="${newKey.id}"]`)
    .scrollIntoViewIfNeeded();
  const hit = await page
    .locator(`[data-instance-id="${newKey.id}"]`)
    .evaluate((el) => {
      const r = el.getBoundingClientRect();
      return document
        .elementFromPoint(r.x + 30, r.y + 15)
        ?.closest("[data-instance-id]")
        ?.getAttribute("data-instance-id");
    });
  expect(hit).toBe(newKey.id);
  await page
    .locator(`[data-instance-id="${newKey.id}"]`)
    .dragTo(page.locator(`[data-instance-id="${originalSafe.id}"]`), {
      sourcePosition: { x: 30, y: 15 },
      targetPosition: { x: 70, y: 15 },
    });
  await expect(page.locator(".ant-modal [data-target-id]")).toHaveAttribute(
    "data-target-id",
    originalSafe.id,
  );
  await expect(page.locator(".ant-modal [data-moving-id]")).toHaveAttribute(
    "data-moving-id",
    newKey.id,
  );
  await page.getByRole("button", { name: "移动原实例" }).click();
  await expect(page.getByText("已移动原有实例，ID 保持不变")).toBeVisible();
  await expect
    .poll(async () => (await read()).find((x) => x.id === newKey.id)?.parentId)
    .toBe(originalSafe.id);
  expect((await read()).filter((x) => x.id === newKey.id)).toHaveLength(1);
  await page.reload();
  await page.getByRole("button", { name: "单房间编辑" }).click();
  await expect(
    page.locator(".tree-node").filter({ hasText: "保险箱" }),
  ).toHaveCount(2);
  const after = await read();
  expect(after.find((x) => x.id === newKey.id)?.parentId).toBe(originalSafe.id);
  expect(errors).toEqual([]);
});

