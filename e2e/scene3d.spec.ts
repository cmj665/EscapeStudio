import {test,expect} from '@playwright/test';

test('空间设计内可切换 3D，刷新后仍可打开同一编辑器',async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/projects');
  await page.getByRole('button',{name:'使用示例项目'}).click();
  await page.getByRole('link',{name:'空间设计'}).click();
  await page.getByRole('button',{name:'开始设计'}).click();
  await page.getByRole('button',{name:'单房间编辑'}).click();
  await page.getByRole('button',{name:'3D 编辑'}).click();
  await expect(page.getByTestId('scene3d-editor')).toBeVisible();
  await expect(page.locator('.scene3d-viewport canvas')).toBeVisible();
  await page.reload();
  await page.getByRole('button',{name:'单房间编辑'}).click();
  await page.getByRole('button',{name:'3D 编辑'}).click();
  await expect(page.getByTestId('scene3d-editor')).toBeVisible();
  expect(errors).toEqual([]);
});

test('示例房间从真实项目数据切换到三维场景并返回二维',async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/projects');
  await page.getByRole('button',{name:'使用示例项目'}).click();
  await page.getByRole('link',{name:'空间设计'}).click();
  await page.getByRole('button',{name:'开始设计'}).click();
  await page.getByRole('button',{name:'单房间编辑'}).click();
  await page.getByRole('button',{name:'3D 编辑'}).click();
  await expect(page.getByTestId('scene3d-editor')).toBeVisible();
  await expect(page.locator('.scene3d-viewport canvas')).toBeVisible();
  await expect(page.getByRole('button',{name:'全局观察'})).toBeVisible();
  await page.screenshot({path:'test-results/scene3d.png',fullPage:true});
  await page.getByRole('button',{name:/顶\s*视/}).click();
  await page.getByRole('button',{name:'全局观察'}).click();
  await expect(page.getByRole('button',{name:'当前房间'})).toBeVisible();
  await page.getByRole('button',{name:'2D 平面'}).click();
  await expect(page.locator('.stage-shell canvas').first()).toBeVisible();
  expect(errors).toEqual([]);
});

test('三维属性编辑与二维画布共享实例并在刷新后恢复',async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/projects');
  await page.getByRole('button',{name:'使用示例项目'}).click();
  await page.getByRole('link',{name:'空间设计'}).click();
  await page.getByRole('button',{name:'开始设计'}).click();
  await page.getByRole('button',{name:'单房间编辑'}).click();
  await page.getByRole('button',{name:'3D 编辑'}).click();
  await page.getByRole('button',{name:'添加椅子'}).click();
  await page.getByLabel('道具名称').fill('三维测试椅');
  await page.getByLabel('俯仰 X（度）').fill('15');
  await expect(page.getByLabel('俯仰 X（度）')).toHaveValue('15');
  await page.getByRole('button',{name:'2D 平面'}).click();
  await expect(page.getByLabel('道具名称')).toHaveValue('三维测试椅');
  await expect(page.locator('.stage-shell canvas').first()).toBeVisible();
  await page.getByRole('button',{name:'3D 编辑'}).click();
  await expect(page.getByLabel('俯仰 X（度）')).toHaveValue('15');
  await expect(page.locator('.save-status')).toHaveText('已保存到本机');
  await page.reload();
  await page.getByRole('button',{name:'单房间编辑'}).click();
  await page.getByRole('button',{name:'3D 编辑'}).click();
  await page.locator('.tree-name').getByText('三维测试椅',{exact:true}).click();
  await expect(page.getByLabel('道具名称')).toHaveValue('三维测试椅');
  await expect(page.getByLabel('俯仰 X（度）')).toHaveValue('15');
  expect(errors).toEqual([]);
});

test('空房间可从素材库拖入三维场景并创建唯一实例',async({page})=>{
  const errors:string[]=[];page.on('pageerror',error=>errors.push(error.message));
  await page.goto('/projects');
  await page.getByRole('button',{name:'创建密室项目'}).click();
  await page.getByRole('link',{name:'空间设计'}).click();
  await page.getByRole('button',{name:'开始设计'}).click();
  await page.getByRole('combobox',{name:'全局新建房间'}).click();
  await page.getByText('自定义房间',{exact:true}).last().click();
  await page.getByRole("button", { name: "确认创建" }).click();
  await page.getByRole('button',{name:'单房间编辑'}).click();
  await page.getByRole('button',{name:'3D 编辑'}).click();
  await page.getByRole('button',{name:/顶\s*视/}).click();
  const viewport=page.locator('.scene3d-viewport');
  const source=page.locator('.asset-card').filter({hasText:'书桌'}).first();
  await source.scrollIntoViewIfNeeded();const start=await source.boundingBox();const end=await viewport.boundingBox();
  expect(start).not.toBeNull();expect(end).not.toBeNull();
  await page.mouse.move(start!.x+start!.width/2,start!.y+start!.height/2);
  await page.mouse.down();await page.mouse.move(start!.x+start!.width/2+8,start!.y+start!.height/2+8,{steps:4});
  await page.mouse.move(end!.x+end!.width/2,end!.y+end!.height/2,{steps:20});await page.waitForTimeout(200);await page.mouse.up();
  await expect(page.getByLabel('道具名称')).toHaveValue('书桌');
  await expect(page.getByRole('heading',{name:'场景对象树'})).toBeVisible();
  await expect(page.locator('.tree-name').getByText('书桌',{exact:true})).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('鼠标直接拖动床主体并在属性面板保存一次位移',async({page})=>{
  await page.goto('/projects');await page.getByRole('button',{name:'创建密室项目'}).click();
  await page.getByRole('link',{name:'空间设计'}).click();
  await page.getByRole('button',{name:'开始设计'}).click();
  await page.getByRole('combobox',{name:'全局新建房间'}).click();
  await page.getByText('自定义房间',{exact:true}).last().click();
  await page.getByRole("button", { name: "确认创建" }).click();
  await page.getByRole('button',{name:'单房间编辑'}).click();
  await page.getByRole('button',{name:'3D 编辑'}).click();
  await page.getByRole('button',{name:'添加床',exact:true}).click();
  await expect(page.getByLabel('道具名称')).toHaveValue('床');
  await expect(page.getByTestId('scene3d-editor')).toBeVisible();
  await page.getByRole('button',{name:/顶\s*视/}).click();
  const viewport=page.locator('.scene3d-viewport');await viewport.scrollIntoViewIfNeeded();
  const box=await viewport.boundingBox();expect(box).not.toBeNull();
  const x=page.getByLabel('X 坐标（米）'),before=await x.inputValue();
  await page.mouse.move(box!.x+box!.width*.5,box!.y+box!.height*.42);
  await page.mouse.down();
  await expect(page.locator('.scene3d-status')).toContainText('正在拖动 床');
  await page.mouse.move(box!.x+box!.width*.5,box!.y+box!.height*.42+30,{steps:15});
  await expect(page.locator('.scene3d-status')).toContainText(/目标|非法位置/);
  await page.mouse.up();
  await expect.poll(()=>x.inputValue()).not.toBe(before);
  await expect(page.locator('.save-status')).toHaveText('已保存到本机');
});

test('选中保险箱后只对该容器开启局部透视并选择内部钥匙',async({page})=>{
  await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
  await page.getByRole('link',{name:'空间设计'}).click();
  await page.getByRole('button',{name:'开始设计'}).click();
  await page.getByRole('button',{name:'单房间编辑'}).click();
  await page.getByRole('button',{name:'3D 编辑'}).click();
  await page.locator('.tree-node').filter({has:page.locator('.tree-name').getByText('保险箱',{exact:true})}).locator('.tree-glyph').click();
  await page.getByRole('radio',{name:'局部透视',exact:true}).focus();
  await page.keyboard.press('Space');
  await expect(page.getByRole('radio',{name:'局部透视',exact:true})).toBeChecked();
  await expect(page.locator('.scene3d-object-label').filter({hasText:'暗门钥匙'})).toBeVisible();
  await expect(page.locator('.scene3d-container-tools')).toContainText('20%');
  const label=page.locator('.scene3d-object-label').filter({hasText:'暗门钥匙'}),box=await label.boundingBox();expect(box).not.toBeNull();
  await page.mouse.click(box!.x+box!.width/2,box!.y+box!.height/2);
  await expect(page.getByLabel('道具名称')).toHaveValue('暗门钥匙');
});

