import {test,expect} from '@playwright/test';

test('运动目标 B 与初始布局 A 分离，预览和刷新保持配置',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'创建密室项目'}).click();
 await page.getByRole('link',{name:'空间设计'}).click();await page.getByRole('button',{name:'开始设计'}).click();
 await page.getByRole('combobox',{name:'全局新建房间'}).click();await page.getByText('自定义房间',{exact:true}).last().click();
 await page.getByRole("button", { name: "确认创建" }).click();
 await page.getByRole('button',{name:'单房间编辑'}).click();await page.getByRole('button',{name:'3D 编辑'}).click();
 await page.getByRole('button',{name:'添加床',exact:true}).click();
 const original=await page.getByLabel('X 坐标（米）').inputValue();
 await page.getByRole('switch',{name:'允许玩家移动'}).click();
 await page.getByLabel('运动目标 X').fill('4');await page.getByLabel('运动目标 X').press('Tab');
 await page.getByLabel('运动目标旋转').fill('90');await page.getByLabel('运动目标旋转').press('Tab');
 await page.getByRole('button',{name:'在 3D 编辑目标 B'}).click();
 await expect(page.getByLabel('X 坐标（米）')).toHaveValue(/^4(?:\.0+)?$/);
 await page.getByRole('button',{name:'退出目标编辑'}).click();
 await expect(page.getByLabel('X 坐标（米）')).toHaveValue(original);
 await page.getByRole('button',{name:'预览 A → B'}).click();
 await expect(page.getByLabel('X 坐标（米）')).toHaveValue(/^4(?:\.0+)?$/);
 await page.getByRole('button',{name:'退出目标编辑'}).click();
 await expect(page.getByLabel('X 坐标（米）')).toHaveValue(original);
 await expect(page.locator('.save-status')).toHaveText('已保存到本机');
 await page.reload();
 await page.getByRole('button',{name:'单房间编辑'}).click();
 await page.locator('.tree-node').filter({has:page.locator('.tree-name').getByText('床',{exact:true})}).locator('.tree-glyph').click();
 await expect(page.getByLabel('X 坐标（米）')).toHaveValue(original);
 await expect(page.getByLabel('运动目标 X')).toHaveValue('4');
 await expect(page.getByLabel('运动目标旋转')).toHaveValue('90');
});

test('在三维画布拖动目标 B 只更新运动配置',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'创建密室项目'}).click();
 await page.getByRole('link',{name:'空间设计'}).click();await page.getByRole('button',{name:'开始设计'}).click();
 await page.getByRole('combobox',{name:'全局新建房间'}).click();await page.getByText('自定义房间',{exact:true}).last().click();
 await page.getByRole("button", { name: "确认创建" }).click();
 await page.getByRole('button',{name:'单房间编辑'}).click();await page.getByRole('button',{name:'3D 编辑'}).click();
 await page.getByRole('button',{name:'添加床',exact:true}).click();
 const initialX=await page.getByLabel('X 坐标（米）').inputValue(),initialZ=await page.getByLabel('Z 坐标（米）').inputValue();
 await page.getByRole('switch',{name:'允许玩家移动'}).click();await page.getByRole('button',{name:'在 3D 编辑目标 B'}).click();
 await page.getByRole('button',{name:/顶\s*视/}).click();
 await page.getByRole('button',{name:'定位 床'}).click();
 const viewport=page.locator('.scene3d-viewport');await viewport.scrollIntoViewIfNeeded();await expect(viewport.locator('canvas')).toBeVisible();await page.waitForTimeout(350);const box=await viewport.boundingBox();expect(box).not.toBeNull();
 await page.mouse.move(box!.x+box!.width*.5,box!.y+box!.height*.5);await page.mouse.down();
 await expect(page.locator('.scene3d-status')).toContainText('正在拖动 床');
 await page.mouse.move(box!.x+box!.width*.5,box!.y+box!.height*.5+30,{steps:15});await page.mouse.up();
 await expect.poll(async()=>Math.hypot(Number(await page.getByLabel('运动目标 X').inputValue())-Number(initialX),Number(await page.getByLabel('运动目标 Z').inputValue())-Number(initialZ))).toBeGreaterThan(.1);
 await page.getByRole('button',{name:'退出目标编辑'}).click();
 await expect(page.getByLabel('X 坐标（米）')).toHaveValue(initialX);await expect(page.getByLabel('Z 坐标（米）')).toHaveValue(initialZ);
});
