import {test,expect} from '@playwright/test';
test('机关动作执行方式、复制排序与刷新保存',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();await page.getByRole('link',{name:'空间设计'}).click();await page.getByRole('button',{name:'开始设计'}).click();await page.getByRole('button',{name:'单房间编辑'}).click();
 const select=async()=>page.locator('.tree-node').filter({has:page.locator('.tree-name').getByText('保险箱',{exact:true})}).locator('.tree-glyph').click();await select();
 await page.getByLabel('动作执行方式 1',{exact:true}).first().click();await page.getByText('等待上一组完成',{exact:true}).last().click();
 await page.getByRole('button',{name:'复制动作',exact:true}).first().click();await page.getByRole('button',{name:/下\s*移/}).first().click();
 await expect(page.locator('.save-status')).toHaveText('已保存到本机');await page.reload();await page.getByRole('button',{name:'单房间编辑'}).click();await select();await expect(page.getByLabel('动作执行方式 1',{exact:true}).first()).toContainText('等待上一组完成');
 await page.screenshot({path:'artifacts/action-list.png',fullPage:true});
});




test('真实WebGL连续执行家具运动、暗门显现和开门，背包暂停后恢复',async({page})=>{
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();
 const ids=await page.evaluate(async()=>{
  const path='/src/store/useWorkspace.ts';const {useWorkspace}=await import(path);
  const p=structuredClone(useWorkspace.getState().projects[0]);
  const q=p.puzzles.find((x:any)=>x.answerConfig.type==='number'),desk=p.props.find((x:any)=>x.assetId==='desk'),door=p.props.find((x:any)=>x.assetId==='secretDoor');
  door.hidden=true;door.initialState='closed';door.reveal={mode:'slide',durationMs:1000,distance:1,easing:'linear'};
  q.effects=[{type:'MoveObject',targetId:desk.id,position:{...desk.transform.position,x:desk.transform.position.x+.2},timing:{mode:'after',delayMs:0,durationMs:1500}},{type:'RevealObject',targetId:door.id,timing:{mode:'after',delayMs:0,durationMs:1000}},{type:'UnlockObject',targetId:door.id,timing:{mode:'after',delayMs:0,durationMs:0}},{type:'OpenObject',targetId:door.id,timing:{mode:'after',delayMs:0,durationMs:1000}}];
  useWorkspace.getState().put(p);await useWorkspace.getState().flush();return {desk:desk.id,door:door.id};
 });
 await page.getByRole('link',{name:'玩家测试'}).click();await page.getByLabel('设计者调试模式').check();await page.getByRole('button',{name:'开始玩家测试'}).click();
 await page.getByRole('button',{name:'设计者调试',exact:true}).click();await page.getByRole('combobox',{name:'调试定位对象'}).click();await page.getByText('保险箱',{exact:true}).last().click();await page.getByRole('button',{name:'键盘模式'}).click();
 await page.getByRole('button',{name:/输入密码/}).click();await page.getByLabel('谜题答案').fill('0716');await page.getByRole('button',{name:/确\s*认/}).click();
 await expect(page.locator('.player-canvas canvas')).toBeVisible();
 const runtime=async()=>JSON.parse((await page.locator('.player-world').getAttribute('data-runtime'))!);
 await expect.poll(async()=>Object.values((await runtime()).actions).includes('RUNNING')).toBe(true);
 await page.keyboard.press('Tab');await expect(page.getByRole('dialog',{name:/背包/})).toBeVisible();const frozen=await runtime();await page.waitForTimeout(500);expect(await runtime()).toEqual(frozen);await page.keyboard.press('Escape');
 await expect.poll(async()=>(await runtime()).doors[ids.door],{timeout:15000}).toBe(1);
 const done=await runtime();expect(done.reveals[ids.door]).toBe(1);expect(done.positions[ids.desk]).toBeDefined();expect(Object.values(done.actions).every(x=>x==='COMPLETED')).toBe(true);
 await page.screenshot({path:'artifacts/action-runtime-webgl.png'});
});
