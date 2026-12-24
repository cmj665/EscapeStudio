import { expect, test, type Locator, type Page } from "@playwright/test";
import { look, walk } from "./support/resetNavigation";

test.use({ viewport: { width: 1550, height: 950 } });
const target = (page: Page, id: string) =>
  page.locator(`[data-tour-id="${id}"]`);
async function drag(
  page: Page,
  source: Locator,
  destination: Locator,
  offset?: { x: number; y: number },
  screenshot?: string,
) {
  await destination.scrollIntoViewIfNeeded();
  await source.scrollIntoViewIfNeeded();
  const from = (await source.boundingBox())!,
    to = (await destination.boundingBox())!;
  const x = from.x + 25,
    y = from.y + 28;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 12, y + 8, { steps: 4 });
  await page.mouse.move(
    to.x + (offset?.x ?? to.width / 2),
    to.y + (offset?.y ?? to.height / 2),
    { steps: 18 },
  );
  if (screenshot) await shot(page, screenshot);
  await page.mouse.up();
}
async function shot(page: Page, name: string) {
  await page
    .locator(".coach-card")
    .evaluateAll((nodes) =>
      Promise.all(
        nodes.flatMap((node) =>
          node.getAnimations().map((a) => a.finished.catch(() => {})),
        ),
      ),
    );
  if (["05-room-modal", "07-container"].includes(name)) {
    const content = page.getByRole("dialog").locator(".ant-modal-content");
    await expect
      .poll(() =>
        content.evaluate((node) => {
          for (
            let parent: Element | null = node;
            parent;
            parent = parent.parentElement
          ) {
            if (
              Number(getComputedStyle(parent).opacity) < 0.99 ||
              parent
                .getAnimations()
                .some((animation) => animation.playState === "running")
            )
              return false;
          }
          return true;
        }),
      )
      .toBe(true);
  }
  await page.screenshot({ path: `artifacts/phase712-${name}.png` });
}

async function select(page: Page, control: Locator, option: string) {
  const isCombo = (await control.getAttribute("role")) === "combobox";
  const combo = isCombo ? control : control.getByRole("combobox");
  const selectBox = isCombo
    ? control.locator(
        'xpath=ancestor::*[contains(concat(" ", normalize-space(@class), " "), " ant-select ")][1]',
      )
    : control;
  await selectBox.click();
  await expect(combo).toHaveAttribute("aria-expanded", "true");
  const listId = await combo.getAttribute("aria-controls");
  await page
    .locator(".ant-select-dropdown")
    .filter({ has: page.locator(`[id="${listId}"]`) })
    .locator(".ant-select-item-option")
    .filter({ hasText: option })
    .first()
    .click();
}

test("逐步引导串联设置、空间、谜题、暗门、检查与第一人称 HUD", async ({
  page,
}) => {
  test.setTimeout(160000);
  page.setDefaultTimeout(12000);
  const coach = page.getByRole("region", { name: "逐步操作引导" });
  const at = async (id: string) =>
    expect(coach).toHaveAttribute("data-step", id);
  const propXZ = async () => ({
    x: Number(
      await page
        .getByRole("spinbutton", { name: "X 坐标（米）", exact: true })
        .inputValue(),
    ),
    z: Number(
      await page
        .getByRole("spinbutton", { name: "Z 坐标（米）", exact: true })
        .inputValue(),
    ),
  });
  const next = async (id: string) => {
    await at(id);
    if (
      [
        "name",
        "customTheme",
        "background",
        "goal",
        "puzzle-name",
        "puzzle-answer",
        "puzzle-success",
        "diary-clue",
        "room-name",
      ].includes(id)
    ) {
      const targets: Record<string, string> = {
        name: "settings-name",
        customTheme: "settings-customTheme",
        background: "settings-background",
        goal: "story-goal",
        "puzzle-name": "puzzle-name",
        "puzzle-answer": "puzzle-answer",
        "puzzle-success": "puzzle-success",
        "diary-clue": "prop-clue",
        "room-name": "room-name",
      };
      const input = target(page, targets[id]).locator("input,textarea").first();
      await input.focus();
      await input.press("Tab");
    } else await coach.getByRole("button", { name: "下一步" }).click();
  };
  await page.goto("/projects");
  await page.getByRole("button", { name: "创建第一个项目" }).click();
  await at("name");
  await expect(coach.getByRole("button", { name: "下一步" })).toHaveCount(0);
  await shot(page, "01-name");
  await page.getByLabel("密室名称").fill("侦探失踪之谜");
  await next("name");
  await at("theme");
  await shot(page, "02-theme");
  await page.getByRole("button", { name: "自定义" }).click();
  await at("customTheme");
  await expect(page.locator(".save-status")).toHaveText("已保存到本机");
  await page.reload();
  await at("customTheme");
  await shot(page, "03-custom-theme");
  await page.setViewportSize({ width: 900, height: 650 });
  await expect
    .poll(async () => {
      const box = await coach.boundingBox();
      return (
        !!box &&
        box.x >= 0 &&
        box.y >= 0 &&
        box.x + box.width <= 900 &&
        box.y + box.height <= 650
      );
    })
    .toBe(true);
  await shot(page, "03-narrow");
  await page.setViewportSize({ width: 1550, height: 950 });
  await page.getByLabel("自定义主题").fill("雨夜侦探");
  await next("customTheme");
  await at("difficulty");
  await coach.getByRole("button", { name: "上一步" }).click();
  await at("customTheme");
  await expect(page.getByLabel("自定义主题")).toHaveValue("雨夜侦探");
  await next("customTheme");
  await coach.getByRole("button", { name: "暂停", exact: true }).click();
  await expect(coach).toHaveCount(0);
  await page.getByRole("button", { name: "帮助中心" }).click();
  await page.getByRole("button", { name: "继续逐步引导" }).click();
  await next("difficulty");
  await next("players-min");
  await next("players-max");
  await page
    .getByRole("textbox", { name: "故事背景" })
    .fill("侦探在雨夜失踪，只留下了一本日记。");
  await next("background");
  await at("goal");
  await shot(page, "04-story");
  await page
    .getByRole("textbox", { name: "最终任务" })
    .fill("找到抽屉里的钥匙并调查暗门。");
  await next("goal");
  await at("save-settings");
  await target(page, "settings-save").click();
  await at("room-template");
  await select(
    page,
    page.getByRole("combobox", { name: "全局新建房间" }),
    "侦探书房",
  );
  await at("room-name");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByRole("dialog")).toHaveCSS("transform", "none");
  await shot(page, "05-room-modal");
  await page.reload();
  await at("room-name");
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.getByRole("textbox", { name: "新房间名称" }).fill("");
  await expect(coach.getByRole("button", { name: "下一步" })).toHaveCount(0);
  await page.getByRole("textbox", { name: "新房间名称" }).fill("侦探书房");
  await next("room-name");
  await next("room-size");
  await at("room-create");
  await target(page, "room-confirm").click();
  await at("room-open");
  await target(page, "room-open").click();
  await at("asset-desk");
  const desk = target(page, "asset-desk"),
    stage = page.locator(".stage-shell");
  await desk.scrollIntoViewIfNeeded();
  await shot(page, "06-furniture-source");
  await drag(page, desk, stage, { x: 300, y: 248 }, "06-furniture-drag");
  await at("desk-select");
  await page
    .locator('[data-tour-id^="node-"]')
    .filter({ hasText: /^书桌$/ })
    .click();
  await at("desk-move");
  await page
    .getByRole("spinbutton", { name: "旋转角度", exact: true })
    .fill("15");
  await next("desk-move");
  await at("asset-shelf");
  await page.getByRole("button", { name: "添加书架", exact: true }).click();
  await at("asset-drawer");
  await page.getByRole("button", { name: "添加上锁抽屉", exact: true }).click();
  await at("key-place");
  const drawerPosition = await propXZ();
  const key = target(page, "asset-key"),
    slot = page.locator('[data-tour-id^="slot-"][data-slot-id="main"]');
  await drag(page, key, slot, undefined, "07-key-drag");
  await at("key-confirm");
  await expect(page.getByRole("dialog")).toHaveCSS("transform", "none");
  await shot(page, "07-container");
  await target(page, "placement-confirm").click();
  await at("asset-diary");
  await page.getByRole("button", { name: "添加日记", exact: true }).click();
  await at("diary-clue");
  const diaryPosition = await propXZ();
  await page.getByRole("textbox", { name: "阅读内容" }).fill("密码是 0716。");
  await next("diary-clue");
  await at("puzzle-add");
  await target(page, "puzzle-add-number").click();
  await at("puzzle-name");
  await page.getByRole("textbox", { name: "谜题名称" }).fill("抽屉密码");
  await next("puzzle-name");
  await next("puzzle-type");
  await next("puzzle-room");
  await at("puzzle-object");
  await select(
    page,
    target(page, "puzzle-object").getByRole("combobox"),
    "上锁抽屉",
  );
  await at("puzzle-condition");
  await coach.getByRole("button", { name: "跳过", exact: true }).click();
  await at("puzzle-answer");
  await shot(page, "08-puzzle");
  await page.getByRole("textbox", { name: "正确数字密码" }).fill("071");
  await expect(coach.getByRole("button", { name: "下一步" })).toHaveCount(0);
  await page.getByRole("textbox", { name: "正确数字密码" }).fill("0716");
  await next("puzzle-answer");
  await next("puzzle-success");
  await at("puzzle-effect-add");
  await target(page, "puzzle-effect-add").click();
  await at("puzzle-effect-kind");
  await select(page, target(page, "puzzle-effect-kind"), "解锁对象");
  await at("puzzle-effect-target");
  await select(page, target(page, "puzzle-effect-target"), "上锁抽屉");
  await next("puzzle-save");
  await at("annex");
  await select(
    page,
    page.getByRole("combobox", { name: "全局新建房间" }),
    "秘密档案室",
  );
  await at("annex-confirm");
  await target(page, "room-confirm").click();
  await at("asset-button");
  await page.getByRole("button", { name: "添加按钮", exact: true }).click();
  await at("asset-secretDoor");
  await page.getByRole("button", { name: "添加暗门", exact: true }).click();
  await at("door-room");
  await select(
    page,
    page.getByRole("combobox", { name: "暗门目标房间" }),
    "秘密档案室",
  );
  await at("door-mode");
  await select(
    page,
    page.getByRole("combobox", { name: "入口显现方式" }),
    "书架遮挡",
  );
  await at("door-cover");
  await select(
    page,
    page.getByRole("combobox", { name: "暗门遮挡物" }),
    "书架",
  );
  await at("door-a");
  await target(page, "door-align").click();
  await at("door-b");
  await shot(page, "09-mechanism");
  await page.getByRole("button", { name: "设置沿墙移开的 B 姿态" }).click();
  await next("door-b");
  await next("door-duration");
  await at("door-trigger");
  await select(
    page,
    page.getByRole("combobox", { name: "暗门触发机关" }),
    "按钮",
  );
  await at("door-preview");
  await target(page, "door-preview").click();
  await next("door-preview");
  await at("door-reset");
  await target(page, "door-reset").click();
  await at("mechanism-reset-mode");
  await select(
    page,
    page.getByRole("combobox", { name: "机关复位方式" }),
    "单次触发",
  );
  await at("check-run");
  await shot(page, "10-check-button");
  await target(page, "check-run").click();
  await at("check-review");
  await shot(page, "10-check");
  await next("check-review");
  await at("player");
  await target(page, "player-start").click();
  await expect(
    page.getByRole("complementary", { name: "试玩操作教学" }),
  ).toBeVisible();
  await expect(coach).toHaveCount(0);
  await shot(page, "11-player-hud");
  await page.getByRole("button", { name: "进入视角 / 继续" }).click();
  await expect
    .poll(() => page.evaluate(() => !!document.pointerLockElement))
    .toBe(true);
  await page.keyboard.down("w");
  await expect(
    page.getByRole("complementary", { name: "试玩操作教学" }),
  ).toContainText("观察");
  await page.keyboard.up("w");
  await page.keyboard.down("j");
  await expect(
    page.getByRole("complementary", { name: "试玩操作教学" }),
  ).toContainText("交互");
  await page.keyboard.up("j");
  const hud = page.getByRole("complementary", { name: "试玩操作教学" });
  await walk(page, 1.9, 1.55);
  await look(page, diaryPosition.x, 0.04, diaryPosition.z);
  await expect(page.locator(".play-focus strong")).toHaveText("日记");
  await page.keyboard.press("e");
  await expect(page.getByRole("dialog")).toContainText("密码是 0716。");
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^关\s*闭$/ })
    .click();
  await expect(hud).toContainText("解谜");
  await look(page, drawerPosition.x, 0.34, drawerPosition.z);
  await expect(page.locator(".play-focus strong")).toHaveText("上锁抽屉");
  await page.keyboard.press("e");
  await page.getByRole("textbox", { name: "谜题答案" }).fill("0716");
  await page.getByRole("textbox", { name: "谜题答案" }).press("Enter");
  await expect(hud).toContainText("拾取");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const actions = page.locator(".play-actions");
  await expect(actions.getByRole("button", { name: /^打开/ })).toBeEnabled();
  await page.keyboard.press("e");
  const focused = page.locator(".play-focus strong");
  await expect(
    actions
      .getByRole("button", { name: /^关闭/ })
      .or(focused.filter({ hasText: /^钥匙$/ })),
  ).toBeVisible();
  await look(page, drawerPosition.x, 0.255, drawerPosition.z);
  await expect(page.locator(".play-focus strong")).toHaveText("钥匙");
  await page.keyboard.press("e");
  await expect(hud).toContainText("操作教学已完成");
  await shot(page, "12-player-practice-complete");
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "结束测试并查看报告" }).click();
  await expect(page).toHaveURL(/\/reports\?tab=tests/);
  await expect(coach).toHaveCount(0);
});
