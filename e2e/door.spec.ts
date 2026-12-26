import {test,expect} from '@playwright/test';

test('新门吸附外围墙，门洞属性与墙厚保存恢复',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'创建密室项目'}).click();
 await page.getByRole('link',{name:'空间设计'}).click();await page.getByRole('button',{name:'开始设计'}).click();
 await page.getByRole('combobox',{name:'全局新建房间'}).click();await page.getByText('自定义房间',{exact:true}).last().click();
 await page.getByRole("button", { name: "确认创建" }).click();
 await page.getByRole('button',{name:'单房间编辑'}).click();
 await page.getByLabel('墙体厚度').fill('0.28');
 await page.getByRole('button',{name:'添加普通门'}).click();
 await page.getByText('高级属性与业务关联').click();
 await expect(page.getByRole('heading',{name:'门洞与安装'})).toBeVisible();
 await expect(page.getByRole('combobox',{name:'门安装墙面'})).toBeVisible();
 await page.getByLabel('门最大开启角度').fill('110');
 await expect(page.locator('.save-status')).toHaveText('已保存到本机');
 await page.reload();await page.getByRole('button',{name:'单房间编辑'}).click();
 await expect(page.getByLabel('墙体厚度')).toHaveValue('0.28');
 await page.locator('.tree-node').filter({hasText:'普通门'}).first().click();await page.getByText('高级属性与业务关联').click();
 await expect(page.getByLabel('门最大开启角度')).toHaveValue('110');
});
