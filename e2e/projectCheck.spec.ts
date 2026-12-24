import {test,expect} from '@playwright/test';
test.use({viewport:{width:1600,height:1000}});
test('正常项目检查、问题筛选、真实对象定位、修复及过期结果',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 await page.getByRole('link',{name:'项目检查'}).click();await page.getByRole('button',{name:'开始检查'}).click();
 await expect(page.getByText('未发现明确错误')).toBeVisible();
 await page.screenshot({path:'artifacts/check-normal.png'});
 const id=await page.evaluate(async()=>{const modulePath='/src/store/useWorkspace.ts';const {useWorkspace}=await import(modulePath);const p=structuredClone(useWorkspace.getState().projects[0]);const door=p.props.find((x:any)=>x.name==='普通门');door.targetRoomId='missing';useWorkspace.getState().put(p);await useWorkspace.getState().flush();return p.id});
 await expect(page.getByText(/项目已修改，检查结果可能过期/)).toBeVisible();
 await page.getByRole('button',{name:'重新检查'}).click();
 await page.screenshot({path:'artifacts/check-problems.png'});
 await page.getByLabel('严重程度筛选').selectOption('ERROR');await page.getByLabel('问题分类筛选').selectOption('空间结构');await expect(page.locator('.check-item')).toHaveCount(1);
 await page.locator('.check-item').filter({hasText:'通道目标房间失效'}).click();
 await expect(page.locator('.check-detail')).toContainText('目标房间不存在');
 await page.screenshot({path:'artifacts/check-detail.png'});
 await page.getByRole('button',{name:'定位问题'}).click();
 await expect(page.getByLabel('道具名称')).toHaveValue('普通门');
 await expect(page.locator('.scene3d-viewport canvas')).toBeVisible();await page.waitForTimeout(800);await page.screenshot({path:'artifacts/check-locate.png'});
 await page.getByLabel('门目标房间').first().click();await page.locator('.ant-select-dropdown:not(.ant-select-dropdown-hidden)').getByText('秘密档案室',{exact:true}).click();
 await page.getByRole('link',{name:'项目检查'}).click();
 await expect(page.getByText(/项目已修改，检查结果可能过期/)).toBeVisible();
 await page.getByRole('button',{name:'重新检查'}).click();
 await expect(page.getByText('未发现明确错误')).toBeVisible();
 await expect(page.locator('.check-item').filter({hasText:'通道目标房间失效'})).toHaveCount(0);
 await page.screenshot({path:'artifacts/check-repaired.png'});
 expect(page.url()).toContain(id);
});
test('循环依赖诊断与谜题定位',async({page})=>{
 await page.goto('/projects');await expect(page.getByRole('button',{name:'使用示例项目'})).toBeVisible();
 const id=await page.evaluate(async()=>{const pPath='/src/domain/projects.ts',sPath='/src/store/useWorkspace.ts';const {createProject}=await import(pPath),{useWorkspace}=await import(sPath);const p=createProject(true);const a=p.nodes.find((n:any)=>n.entityId===p.puzzles[0].id),b=p.nodes.find((n:any)=>n.entityId===p.puzzles[1].id);p.edges.push({id:'cycle1',source:a.id,target:b.id,kind:'prerequisite'},{id:'cycle2',source:b.id,target:a.id,kind:'prerequisite'});useWorkspace.getState().put(p);await useWorkspace.getState().flush();return p.id});
 await page.goto('/projects/'+id+'/check');await page.getByRole('button',{name:'开始检查'}).click();
 await page.locator('.check-item').filter({hasText:'无法启动的循环依赖'}).first().click();
 await expect(page.locator('.check-detail')).toContainText('判断依据');
 await page.screenshot({path:'artifacts/check-cycle.png'});
 await page.getByRole('button',{name:'定位问题'}).click();
 await expect(page).toHaveURL(/logic\?tab=puzzles&puzzle=/);
 await expect(page.locator('.logic-card.selected')).toBeVisible();
});




