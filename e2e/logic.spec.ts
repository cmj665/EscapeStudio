import {test,expect} from '@playwright/test';

test('房间平面图展示线索、答案和关联对象',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'谜题与机关'}).click();
 await expect(page.getByRole('heading',{name:'谜题与机关'})).toBeVisible();
 await expect(page.getByRole('tab',{name:'规则模拟'})).toHaveCount(0);
 await expect(page.locator('.logic-card')).toHaveCount(6);
 await page.locator('.logic-card').first().click();
 await expect(page.getByLabel('正确数字密码')).toHaveValue('0716');
 await page.getByRole('tab',{name:'房间通关逻辑'}).click();
 const step=page.locator('.logic-step').first();
 await expect(step).toContainText('07');
 await expect(step).toContainText('16');
 await expect(step).toContainText('0716');
 await step.locator('.evidence-chain').getByRole('button',{name:'日记',exact:true}).click();
 await expect(page.getByRole('button',{name:'定位日记',exact:true})).toHaveAttribute('aria-pressed','true');
 await step.getByRole('button',{name:'保险箱',exact:true}).first().click();
 await expect(page.getByRole('button',{name:'定位保险箱',exact:true})).toHaveAttribute('aria-pressed','true');
 await page.reload();await page.getByRole('tab',{name:'谜题管理'}).click();
 await expect(page.locator('.logic-card')).toHaveCount(6);
 expect(errors).toEqual([]);
});

test('新谜题动态表单、效果坐标、自动保存与三维定位',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'谜题与机关'}).click();
 await page.getByRole('button',{name:/数字密码/}).first().click();
 await page.getByLabel('谜题名称').fill('测试密码');
 await page.getByLabel('正确数字密码').fill('0070');
 await page.getByRole('button',{name:'＋ 添加效果'}).click();
 await page.locator('.logic-editor .logic-row').last().locator('.ant-select').first().click();
 await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option[title="移动对象"]').click();
 await page.getByLabel('目标X坐标').fill('2.5');
 await expect(page.locator('.save-status')).toHaveText('已保存到本机');
 await page.reload();await page.locator('.logic-card').filter({hasText:'测试密码'}).click();
 await expect(page.getByLabel('正确数字密码')).toHaveValue('0070');
 await expect(page.getByLabel('目标X坐标')).toHaveValue('2.5');
 await page.getByRole('link',{name:'定位到 3D 空间 →'}).click();
 await expect(page.getByTestId('scene3d-editor')).toBeVisible();
});

test('通关步骤可添加线索、编辑推理并刷新恢复',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'谜题与机关'}).click();
 await page.getByRole('tab',{name:'房间通关逻辑'}).click();
 const step=page.locator('.logic-step').first();
 await expect(step.locator('.evidence-chain')).toContainText('「07」 ＋ 挂画 「16」 → 按顺序拼接 → 0716');
 const original=step.locator('.clue-value').first();
 await original.evaluate(element => {
   const selection=window.getSelection()!;
   selection.setBaseAndExtent(element.firstChild!,1,element.firstChild!,2);
 });
 await original.dispatchEvent('mouseup');
 await expect(step.getByLabel('取用片段 日记')).toHaveValue('7');
 await expect(step.locator('.evidence-chain')).toContainText('日记 「7」');
 await expect(step.locator('.evidence-chain')).not.toContainText('0716');
 await step.locator('.ant-select').click();
 await page.locator('.ant-select-item-option').filter({hasText:'书桌'}).first().click();
 await step.getByRole('textbox',{name:/推理过程/}).fill('按日记和挂画的顺序拼接');
 await expect(page.locator('.save-status')).toHaveText('已保存到本机');
 await page.reload();
 await expect(step.getByLabel('取用片段 日记')).toHaveValue('7');
 await expect(step.locator('.evidence-source').first()).toContainText('07');
 await expect(step.locator('.evidence-chain').getByRole('button',{name:'书桌',exact:true})).toBeVisible();
 await expect(step.getByRole('textbox',{name:/推理过程/})).toHaveValue('按日记和挂画的顺序拼接');
 await page.getByRole('button',{name:'暗门钥匙',exact:true}).click();
 await expect(page.getByRole('button',{name:'定位暗门钥匙',exact:true})).toHaveAttribute('aria-pressed','true');
});

test('空间属性面板直接修改保险箱规则，谜题管理立即读取同一答案',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'空间设计'}).click();
 await page.getByRole('button',{name:'开始设计'}).click();
 await page.getByRole('button',{name:'单房间编辑'}).click();
 await page.locator('.tree-node').filter({has:page.locator('.tree-name').getByText('保险箱',{exact:true})}).locator('.tree-glyph').click();
 await expect(page.getByLabel('解锁方式').first()).toHaveText(/数字密码/);
 await page.getByLabel('机关数字密码').fill('2048');
 await expect(page.locator('.save-status')).toHaveText('已保存到本机');
 await page.getByRole('link',{name:'编辑完整谜题 →'}).click();
 await expect(page.getByLabel('正确数字密码')).toHaveValue('2048');
 await page.reload();
 await expect(page.getByLabel('正确数字密码')).toHaveValue('2048');
});

test('空间面板可把保险箱改为指定钥匙解锁并自动保存',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'空间设计'}).click();
 await page.getByRole('button',{name:'开始设计'}).click();
 await page.getByRole('button',{name:'单房间编辑'}).click();
 await page.locator('.tree-node').filter({has:page.locator('.tree-name').getByText('保险箱',{exact:true})}).locator('.tree-glyph').click();
 await page.getByLabel('解锁方式').first().click();
 await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option[title="指定钥匙"]').click();
 await page.getByLabel('机关钥匙实例').first().click();
 await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden) .ant-select-item-option').filter({hasText:'暗门钥匙'}).click();
 await expect(page.locator('.save-status')).toHaveText('已保存到本机');
 await page.getByRole('link',{name:'编辑完整谜题 →'}).click();
 await expect(page.getByLabel('谜题类型').first()).toHaveText(/钥匙解锁/);
 await page.reload();
 await expect(page.getByLabel('谜题类型').first()).toHaveText(/钥匙解锁/);
});

