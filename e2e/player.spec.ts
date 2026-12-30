import {test,expect} from '@playwright/test';

test('示例项目进入独立第一人称测试并可重置退出',async({page})=>{
 const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'玩家测试'}).click();
 await expect(page.getByRole('heading',{name:'进入你设计的密室'})).toBeVisible();
 await page.getByRole('button',{name:'开始玩家测试'}).click();
 await expect(page.locator('.player-canvas')).toBeVisible();
 await expect(page.locator('.crosshair')).toBeVisible();
 await expect(page.getByText('准备进入房间')).toBeVisible();
 await page.getByRole('button',{name:'重新开始'}).click();
 await expect(page.getByText('准备进入房间')).toBeVisible();
 await page.getByRole('button',{name:'退出并返回设计'}).click();
 await expect(page.getByRole('heading',{name:'空间布局工作台'})).toBeVisible();
 expect(errors).toEqual([]);
});

test('第一人称WASD移动并可暂停查看位置',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'玩家测试'}).click();
 await page.getByLabel('设计者调试模式').check();
 await page.getByRole('button',{name:'开始玩家测试'}).click();
 if(await page.getByRole('button',{name:'键盘模式'}).isVisible())await page.getByRole('button',{name:'键盘模式'}).click();
 await expect(page.getByText('测试已暂停')).not.toBeVisible();
 await page.waitForTimeout(300);
 await page.keyboard.down('s');await page.waitForTimeout(500);await page.keyboard.up('s');
 await expect(page.getByText('测试已暂停')).not.toBeVisible();
 await page.keyboard.press('Escape');
 await page.getByRole('button',{name:'设计者调试'}).click();
 const location=page.getByText(/位置：/);await expect(location).toBeVisible();
 const match=(await location.textContent())?.match(/位置：([\d.-]+), ([\d.-]+), ([\d.-]+)/);
 expect(match).not.toBeNull();expect(Number(match![3])).toBeLessThan(1.2);
});

test('Pointer Lock 鼠标转向并由 Esc 释放',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'玩家测试'}).click();await page.getByLabel('设计者调试模式').check();
 await page.getByRole('button',{name:'开始玩家测试'}).click();
 await page.getByRole('button',{name:/进入视角/}).click();
 await expect.poll(()=>page.evaluate(()=>document.pointerLockElement?.tagName)).toBe('CANVAS');
 await page.mouse.move(420,220);await page.mouse.move(520,260);
 if(Number(await page.locator('.player-world').getAttribute('data-player-yaw'))===180)await page.evaluate(()=>{const event=new MouseEvent('mousemove');Object.defineProperty(event,'movementX',{value:80});Object.defineProperty(event,'movementY',{value:25});document.dispatchEvent(event)});
 await expect.poll(async()=>Number(await page.locator('.player-world').getAttribute('data-player-yaw'))).not.toBe(180);
 await page.keyboard.press('Escape');
 await expect.poll(()=>page.evaluate(()=>document.pointerLockElement)).toBeNull();
 await page.getByRole('button',{name:'设计者调试'}).click();
 const view=await page.getByText(/视角：水平/).textContent();
 expect(view).toMatch(/俯仰/);
 expect(Number(view?.match(/水平\s*([\d.-]+)/)?.[1])).not.toBe(180);
});

test('密码弹窗释放指针但不打开暂停菜单，关闭后继续操作',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();await page.getByRole('link',{name:'玩家测试'}).click();await page.getByLabel('设计者调试模式').check();await page.getByRole('button',{name:'开始玩家测试'}).click();
 await page.getByRole('button',{name:'设计者调试'}).click();await page.getByRole('combobox',{name:'调试定位对象'}).click();await page.getByText('保险箱',{exact:true}).last().click();
 await page.getByRole('button',{name:/进入视角/}).click();await expect.poll(()=>page.evaluate(()=>document.pointerLockElement?.tagName)).toBe('CANVAS');
 await page.keyboard.press('e');await expect(page.getByRole('dialog',{name:/第七封信保险箱/})).toBeVisible();await expect(page.locator('.play-pause')).toHaveCount(0);await expect.poll(()=>page.evaluate(()=>document.pointerLockElement)).toBeNull();
 await page.getByLabel('谜题答案').fill('0716');await page.getByRole('button',{name:/确\s*认/}).click();await expect(page.getByRole('dialog',{name:/第七封信保险箱/})).toBeHidden();await expect(page.locator('.play-pause')).toHaveCount(0);
 await page.keyboard.press('e');await expect(page.locator('.play-bottom')).toContainText('操作完成');await expect(page.locator('.play-pause')).toHaveCount(0);
});

test('正常出生点行走接近保险箱并直接尝试密码',async({page})=>{
 test.setTimeout(60000);
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'玩家测试'}).click();await page.getByRole('button',{name:'开始玩家测试'}).click();
 if(await page.getByRole('button',{name:'键盘模式'}).isVisible())await page.getByRole('button',{name:'键盘模式'}).click();await page.waitForTimeout(250);
 await page.keyboard.down('a');await page.waitForTimeout(1200);await page.keyboard.up('a');
 await page.keyboard.down('w');await page.waitForTimeout(350);await page.keyboard.up('w');
 await page.keyboard.down('k');await page.waitForTimeout(650);await page.keyboard.up('k');
 await expect(page.locator('.play-focus strong')).toHaveText('保险箱');
 await page.getByRole('button',{name:/输入密码/}).click();await page.getByLabel('谜题答案').fill('0716');await page.getByRole('button',{name:/确\s*认/}).click();
 await expect(page.getByText('第七封信保险箱已完成').first()).toBeVisible();
});

test('不同配置的空白项目使用同一玩家场景入口',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'创建密室项目'}).click();
 await page.getByRole('link',{name:'空间设计'}).click();await page.getByRole('button',{name:'开始设计'}).click();
 await page.getByRole('combobox',{name:'全局新建房间'}).click();await page.getByText('自定义房间',{exact:true}).last().click();
 await page.getByRole("button", { name: "确认创建" }).click();
 await page.getByRole('link',{name:'玩家测试'}).click();
 await expect(page.getByText(/尚未配置通关效果/)).toBeVisible();
 await page.getByRole('button',{name:'开始玩家测试'}).click();
 await expect(page.locator('.player-canvas')).toBeVisible();
 await expect(page.getByText('自定义房间 · 00:00')).toBeVisible();
});

test('无 WebGL 时同一玩家入口提供可访问列表测试',async({page})=>{
 await page.addInitScript(()=>{const native=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){if(type==='webgl'||type==='webgl2')return null;return native.apply(this,[type,...args] as Parameters<typeof native>)};});
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'玩家测试'}).click();
 await expect(page.getByText(/可访问列表视图/)).toBeVisible();
 await page.getByRole('button',{name:'开始玩家测试'}).click();
 if(await page.getByRole('button',{name:'键盘模式'}).isVisible())await page.getByRole('button',{name:'键盘模式'}).click();
 await expect(page.getByRole('heading',{name:/可访问列表测试/})).toBeVisible();
 await page.getByRole('button',{name:'保险箱'}).click();
 await expect(page.getByRole('button',{name:/输入密码/})).toBeVisible();
});

test('调试定位辅助下的玩家视角三房间通关链路',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'玩家测试'}).click();await page.getByLabel('设计者调试模式').check();
 await page.getByRole('button',{name:'开始玩家测试'}).click();
 await page.getByRole('button',{name:'设计者调试'}).click();
 await page.getByRole('combobox',{name:'调试定位对象'}).click();
 await page.getByText('保险箱',{exact:true}).last().click();
 if(await page.getByRole('button',{name:'键盘模式'}).isVisible())await page.getByRole('button',{name:'键盘模式'}).click();
 await expect(page.getByRole('button',{name:/输入密码/})).toBeVisible();
 await page.getByRole('button',{name:/输入密码/}).click();
 await page.getByLabel('谜题答案').fill('0000');
 await page.getByRole('button',{name:/确\s*认/}).click();
 await expect(page.getByLabel('谜题答案')).toBeVisible();
 await page.getByLabel('谜题答案').fill('0716');
 await page.getByRole('button',{name:/确\s*认/}).click();
 await expect(page.getByText('第七封信保险箱已完成').first()).toBeVisible();
 if(await page.getByRole('button',{name:'键盘模式'}).isVisible())await page.getByRole('button',{name:'键盘模式'}).click();
 await page.getByRole('button',{name:/打开/}).click();
 await expect(page.getByRole('button',{name:/拾取/})).toBeVisible();
 await page.getByRole('button',{name:'暂停 Esc'}).click();
 await page.getByRole('button',{name:'设计者调试'}).click();
 await expect(page.getByRole('dialog',{name:/设计者调试/})).toBeVisible();
 await page.waitForTimeout(350);
 await page.locator('.ant-drawer-body .ant-select').last().click();
 await page.getByRole('combobox',{name:'调试定位对象'}).fill('暗门钥匙');
 await page.getByText('暗门钥匙',{exact:true}).last().click();
 if(await page.getByRole('button',{name:'键盘模式'}).isVisible())await page.getByRole('button',{name:'键盘模式'}).click();
 await expect(page.getByRole('button',{name:/拾取/})).toBeVisible();
 await page.getByRole('button',{name:/拾取/}).click();
 await expect(page.getByRole('button',{name:/背包 Tab · 1 件/})).toBeVisible();
 await page.getByRole('button',{name:'暂停 Esc'}).click();
 await page.getByRole('button',{name:'设计者调试'}).click();
 await page.getByRole('combobox',{name:'调试定位对象'}).fill('隐藏暗门');
 await page.getByText('隐藏暗门',{exact:true}).last().click();
 if(await page.getByRole('button',{name:'键盘模式'}).isVisible())await page.getByRole('button',{name:'键盘模式'}).click();
 await expect(page.getByRole('button',{name:/使用/})).toBeVisible();
 await page.getByRole('button',{name:/使用/}).click();
 if(await page.getByRole('combobox',{name:'背包钥匙'}).isVisible()){
  await page.getByRole('combobox',{name:'背包钥匙'}).click();
  await page.getByText('暗门钥匙',{exact:true}).last().click();
  await page.getByRole('button',{name:/尝试解锁/}).click();
 }
 if(await page.getByRole('button',{name:'键盘模式'}).isVisible())await page.getByRole('button',{name:'键盘模式'}).click();
 await page.getByRole('button',{name:/打开/}).click();
 await page.getByRole('button',{name:/通过/}).click();
 await expect(page.getByText(/秘密档案室 ·/)).toBeVisible();
 const locate=async(name:string)=>{
  await page.getByRole('button',{name:'暂停 Esc'}).click();
  await page.getByRole('button',{name:'设计者调试'}).click();
  await expect(page.getByRole('dialog',{name:/设计者调试/})).toBeVisible();
  await page.getByRole('combobox',{name:'调试定位对象'}).fill(name);
  await page.getByText(name,{exact:true}).last().click();
  if(await page.getByRole('button',{name:'键盘模式'}).isVisible())await page.getByRole('button',{name:'键盘模式'}).click();
 };
 await locate('档案柜');
 await page.getByRole('button',{name:/打开/}).click();
 await locate('文件盒');
 await page.getByRole('button',{name:/输入密码/}).click();
 await page.getByLabel('谜题答案').fill('ORION');
 await page.getByRole('button',{name:/确\s*认/}).click();
 if(await page.getByRole('button',{name:'键盘模式'}).isVisible())await page.getByRole('button',{name:'键盘模式'}).click();
 await page.getByRole('button',{name:/打开/}).click();
 for(const name of ['红色按钮','蓝色按钮','绿色按钮']){
  await locate(name);
  await page.getByRole('button',{name:/按下/}).click();
 }
 await locate('实验室密道');
 await page.getByRole('button',{name:/打开/}).click();
 await page.getByRole('button',{name:/通过/}).click();
 await expect(page.getByText(/地下实验室 ·/)).toBeVisible();
 await locate('宝箱');
 await page.getByRole('button',{name:/打开/}).click();
 await locate('实验记录碎片');
 await page.getByRole('button',{name:/拾取/}).click();
 await locate('实验芯片');
 await page.getByRole('button',{name:/拾取/}).click();
 await page.getByRole('button',{name:/背包 Tab · 3 件/}).click();
 await page.getByRole('button',{name:'实验记录组合'}).click();
 const combination=page.getByRole('dialog',{name:'组合物品'});
 await combination.getByRole('checkbox',{name:'实验记录碎片'}).check();
 await combination.getByRole('checkbox',{name:'实验芯片'}).check();
 await page.getByRole('button',{name:/尝试组合/}).click();
 await expect(page.getByRole('heading',{name:'局部或调试测试结束'})).toBeVisible();
});

