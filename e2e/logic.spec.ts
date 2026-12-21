import {test,expect} from '@playwright/test';

test('谜题与机关只保留管理和关系图，示例提示关系可见',async({page})=>{
 const errors:string[]=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'谜题与机关'}).click();
 await expect(page.getByRole('heading',{name:'谜题与机关'})).toBeVisible();
 await expect(page.getByRole('tab',{name:'规则模拟'})).toHaveCount(0);
 await expect(page.locator('.logic-card')).toHaveCount(6);
 await page.locator('.logic-card').first().click();
 await expect(page.getByLabel('正确数字密码')).toHaveValue('0716');
 await page.getByRole('tab',{name:'机关与逻辑关系'}).click();
 await expect(page.locator('.react-flow__node')).toHaveCount(10);
 await expect(page.locator('.react-flow__edge')).toHaveCount(2);
 await page.getByRole('checkbox',{name:'物品存放（只读）'}).check();
 expect(await page.locator('.react-flow__node').count()).toBeGreaterThan(10);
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

test('中文机关节点可拖入关系图并刷新恢复',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'谜题与机关'}).click();
 await page.getByRole('tab',{name:'机关与逻辑关系'}).click();
 await page.getByRole('button',{name:'＋ 机关效果'}).dragTo(page.locator('.react-flow'));
 await expect(page.locator('.react-flow__node')).toHaveCount(11);
 await expect(page.locator('.save-status')).toHaveText('已保存到本机');
 await page.reload();await expect(page.locator('.react-flow__node')).toHaveCount(11);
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

