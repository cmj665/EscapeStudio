import {test,expect,type Page} from '@playwright/test';
import {runtime,pose,look,walk,pressMechanism} from './support/resetNavigation';
test.use({viewport:{width:1600,height:1000}});

async function fixture(page:Page,options:{mode?:string;delay?:number;otherExit?:boolean;rewards?:boolean;hiddenMode?:string;normalDoor?:boolean}={}){
 await page.goto('/projects');await expect(page.getByRole('button',{name:'使用书架暗门示例'})).toBeVisible();
 return page.evaluate(async options=>{const source='/src/domain/hiddenDoorExample.ts',store='/src/store/useWorkspace.ts',scene='/src/domain/scene.ts';const {createHiddenDoorExample}=await import(source),{useWorkspace}=await import(store),{assets,makeProp}=await import(scene),p=createHiddenDoorExample(options.hiddenMode??'bookcase');
  const door=p.props[0],button=p.props[1];button.reset={mode:options.mode??'toggle',delayMs:options.delay??3000,blocked:'wait'};door.reveal.afterReveal='open';if(options.normalDoor){door.assetId='door';door.name='安全复位门';door.hidden=false;delete door.reveal;p.props=[door,button];p.puzzles[0].effects=[{type:'OpenObject',targetId:door.id},{type:'UnlockRoom',targetId:p.rooms[1].id}]}
  let keyId:string|undefined;
  if(options.rewards){const key=makeProp(p.rooms[0].id,assets.find((a:any)=>a.id==='key'),4.4,4.6);key.name='可保留的钥匙';key.pickup=true;key.collision=false;key.hidden=false;p.props.push(key);keyId=key.id;p.puzzles[0].effects.push({type:'GrantItem',targetId:p.props[3].id})}
  if(options.otherExit){const extra=makeProp(p.rooms[1].id,assets.find((a:any)=>a.id==='door'),0,6);extra.name='安全返回门';extra.hidden=false;extra.initialState='open';extra.placementType='wall';extra.transform.yaw=-90;extra.wallMount={side:'left',offset:6,hinge:'left',swing:'in',maxAngle:90};extra.targetRoomId=p.rooms[0].id;extra.exitPosition={x:8,z:6};p.props.push(extra)}
  useWorkspace.getState().put(p);await useWorkspace.getState().flush();return {id:p.id,puzzle:p.puzzles[0].id,door:door.id,cover:p.props[2]?.id,entry:p.rooms[0].id,target:p.rooms[1].id,key:keyId};
 },options);
}
type IDs=Awaited<ReturnType<typeof fixture>>;
async function m(page:Page,ids:IDs){return (await runtime(page)).mechanisms?.[ids.puzzle]}
async function waitFor(page:Page,ids:IDs,status:string,timeout=20000){await expect.poll(async()=>(await m(page,ids))?.status,{timeout}).toBe(status)}
async function start(page:Page,ids:IDs){await page.goto(`/projects/${ids.id}/test`);await page.getByRole('button',{name:'开始玩家测试'}).click();await page.getByRole('button',{name:'键盘模式'}).click();await expect(page.locator('.player-canvas canvas')).toBeVisible()}
async function design(page:Page,id:string){return page.evaluate(async id=>{const path='/src/store/useWorkspace.ts';const {useWorkspace}=await import(path);return JSON.stringify(useWorkspace.getState().projects.find((p:any)=>p.id===id))},id)}

test('真实WebGL手动复位、实际归位、再次触发及背包奖励隔离',async({page})=>{
 test.setTimeout(90000);const ids=await fixture(page,{rewards:true});const original=await design(page,ids.id);await start(page,ids);
 await look(page,4.4,.1,4.6);await expect(page.locator('.play-focus strong')).toHaveText('可保留的钥匙');await page.getByRole('button',{name:/拾取/}).click();await expect(page.getByRole('button',{name:/背包 Tab · 1 件/})).toBeVisible();
 await pressMechanism(page);await waitFor(page,ids,'FORWARD');const runId=(await m(page,ids)).runId;await page.keyboard.press('e');expect((await m(page,ids)).runId).toBe(runId);await waitFor(page,ids,'READY');expect((await runtime(page)).doors[ids.door]).toBe(1);await expect(page.getByRole('button',{name:/背包 Tab · 2 件/})).toBeVisible();
 await look(page,7.55,1.2,4);await page.screenshot({path:'artifacts/reset-forward-complete.png'});await pressMechanism(page);await waitFor(page,ids,'RESETTING');expect((await runtime(page)).reveals[ids.door]).toBe(1);
 await page.keyboard.press('e');await look(page,7.55,1.2,5);await expect.poll(async()=>(await runtime(page)).positions[ids.cover].z).toBeLessThan(6);await page.screenshot({path:'artifacts/reset-manual-moving.png'});await waitFor(page,ids,'RESET');
 expect((await runtime(page)).positions[ids.cover].z).toBe(4);expect((await runtime(page)).reveals[ids.door]).toBe(0);expect((await runtime(page)).doors[ids.door]).toBe(0);await expect(page.getByRole('button',{name:/背包 Tab · 2 件/})).toBeVisible();await page.screenshot({path:'artifacts/reset-initial-restored.png'});
 await pressMechanism(page);await waitFor(page,ids,'READY');await expect(page.getByRole('button',{name:/背包 Tab · 2 件/})).toBeVisible();expect((await m(page,ids)).rewardKeys).toHaveLength(1);await look(page,7.55,1.2,4);await page.screenshot({path:'artifacts/reset-triggered-again.png'});expect(await design(page,ids.id)).toBe(original);
});

test('真实WebGL自动复位从完成后计时，背包冻结运动和等待，整测重置清理任务',async({page})=>{
 const ids=await fixture(page,{mode:'auto',delay:1500});await start(page,ids);await pressMechanism(page);await waitFor(page,ids,'FORWARD');await page.keyboard.press('Tab');await expect(page.getByRole('dialog',{name:/背包/})).toBeVisible();const frozen=await runtime(page);await page.waitForTimeout(300);expect(await runtime(page)).toEqual(frozen);await page.keyboard.press('Escape');
 await waitFor(page,ids,'WAITING');let state=await runtime(page);expect(state.doors[ids.door]).toBe(1);expect(state.mechanisms[ids.puzzle].resetAt-state.clock).toBeGreaterThan(1000);const before=await pose(page);await page.keyboard.press('Tab');state=await runtime(page);await page.waitForTimeout(400);expect(await runtime(page)).toEqual(state);await page.screenshot({path:'artifacts/reset-auto-paused.png'});await page.keyboard.press('Escape');await waitFor(page,ids,'RESET');expect(await pose(page)).toEqual(before);await page.screenshot({path:'artifacts/reset-auto-complete.png'});
 await pressMechanism(page);await waitFor(page,ids,'WAITING');const session=(await runtime(page)).sessionId;await page.getByRole('button',{name:'暂停 Esc',exact:true}).click();await page.getByRole('button',{name:'重新开始',exact:true}).click();expect((await runtime(page)).sessionId).not.toBe(session);expect((await runtime(page)).mechanisms).toEqual({});await page.getByRole('button',{name:'键盘模式'}).click();await page.waitForTimeout(1800);expect((await runtime(page)).mechanisms).toEqual({});expect((await runtime(page)).reveals?.[ids.door]).toBeUndefined();
});

test('真实WebGL家具危险区域阻止自动复位，离开后安全继续',async({page})=>{
 test.setTimeout(90000);const ids=await fixture(page,{mode:'auto',delay:6000});await start(page,ids);await pressMechanism(page);await waitFor(page,ids,'WAITING');await walk(page,6.5,5.1);await walk(page,7.25,5.1);const position=await pose(page);await waitFor(page,ids,'BLOCKED');
 await expect(page.locator('.mechanism-status')).toContainText('玩家');expect((await runtime(page)).positions[ids.cover].z).toBe(6.2);const batch=(await m(page,ids)).runId,idsBefore=(await runtime(page)).pending.map((a:any)=>a.id);await page.waitForTimeout(500);expect((await m(page,ids)).runId).toBe(batch);expect((await runtime(page)).pending.map((a:any)=>a.id)).toEqual(idsBefore);expect((await pose(page)).x).toBe(position.x);await page.screenshot({path:'artifacts/reset-furniture-blocked.png'});
 await walk(page,6,5.1);await waitFor(page,ids,'RESET');expect((await pose(page)).x).toBeGreaterThan(5.5);expect((await runtime(page)).reveals[ids.door]).toBe(0);await page.screenshot({path:'artifacts/reset-safety-released.png'});
});

test('真实WebGL通道内及无其他出口的目标房间阻止复位，返回后继续',async({page})=>{
 test.setTimeout(120000);const ids=await fixture(page,{mode:'auto',delay:10000});await start(page,ids);await pressMechanism(page);await waitFor(page,ids,'WAITING');await walk(page,6.5,4);await walk(page,8.5,4);await waitFor(page,ids,'BLOCKED');await expect(page.locator('.mechanism-status')).toContainText('通道');expect((await runtime(page)).doors[ids.door]).toBe(1);await page.screenshot({path:'artifacts/reset-corridor-blocked.png'});
 await walk(page,11,4);await expect(page.getByText(/隐藏档案室 ·/)).toBeVisible();await expect(page.locator('.mechanism-status')).toContainText('全部合法路径');await page.screenshot({path:'artifacts/reset-target-room-blocked.png'});expect((await runtime(page)).reveals[ids.door]).toBe(1);
 await walk(page,9,4);await walk(page,6,4);await waitFor(page,ids,'RESET');await expect(page.getByText(/藏书室 ·/)).toBeVisible();
});

test('真实WebGL目标房间存在其他合法出口时允许复位，并可自然返回',async({page})=>{
 test.setTimeout(120000);const ids=await fixture(page,{mode:'auto',delay:10000,otherExit:true});await start(page,ids);await pressMechanism(page);await waitFor(page,ids,'WAITING');await walk(page,6.5,4);await walk(page,11,4);await waitFor(page,ids,'RESET');await expect(page.getByText(/隐藏档案室 ·/)).toBeVisible();expect((await runtime(page)).reveals[ids.door]).toBe(0);await page.screenshot({path:'artifacts/reset-alternate-exit.png'});
 await walk(page,11,6);await walk(page,9,6);await walk(page,6.5,6);await expect(page.getByText(/藏书室 ·/)).toBeVisible();
});

test('复位配置共用动作列表，保存刷新撤销重做及无副作用反向预览',async({page})=>{
 const ids=await fixture(page);await page.goto(`/projects/${ids.id}/rooms`);await page.getByRole('button',{name:'开始设计'}).click();await page.getByRole('button',{name:'单房间编辑'}).click();await page.getByRole('button',{name:'3D 编辑',exact:true}).click();
 const select=async()=>page.locator('.tree-node').filter({has:page.locator('.tree-name').getByText('藏书室按钮',{exact:true})}).locator('.tree-glyph').click();await select();
 await page.getByLabel('机关复位方式',{exact:true}).first().click();await page.getByText('延时自动复位',{exact:true}).last().click();await page.getByLabel('自动复位等待时间').fill('1200');await page.getByLabel('自动复位等待时间').press('Tab');await page.getByLabel('机关复位方式',{exact:true}).first().click();await page.getByText('单次触发',{exact:true}).last().click();await expect(page.getByLabel('自动复位等待时间')).toHaveCount(0);await expect(page.getByRole('button',{name:'复制复位动作',exact:true})).toHaveCount(0);await page.getByRole('button',{name:/撤销/}).first().click();await expect(page.getByLabel('自动复位等待时间')).toHaveValue('1200');
 await page.getByRole('button',{name:'复制复位动作',exact:true}).first().click();await page.getByRole('button',{name:'上移复位动作',exact:true}).nth(2).click();await expect(page.getByLabel('复位效果类型 2',{exact:true}).first()).toContainText('恢复隐藏');await page.getByRole('button',{name:/撤销/}).first().click();await expect(page.getByLabel('复位效果类型 2',{exact:true}).first()).toContainText('关闭对象');await page.getByRole('button',{name:/重做/}).first().click();await expect(page.getByLabel('复位效果类型 2',{exact:true}).first()).toContainText('恢复隐藏');
 await page.locator('.mechanism-reset-editor').screenshot({path:'artifacts/reset-config.png'});await expect(page.locator('.save-status')).toHaveText('已保存到本机');await page.reload();await page.getByRole('button',{name:'单房间编辑'}).click();await select();await expect(page.getByLabel('自动复位等待时间')).toHaveValue('1200');const original=await design(page,ids.id);
 await page.getByRole('button',{name:'预览复位方向 B → A'}).click();await expect(page.locator('.motion-mode')).toHaveText('动画预览');if(await page.getByRole('button',{name:'隐藏墙',exact:true}).isVisible())await page.getByRole('button',{name:'隐藏墙',exact:true}).click();await page.locator('.scene3d-editor').screenshot({path:'artifacts/reset-editor-preview.png'});await page.getByRole('button',{name:'停止预览',exact:true}).click();expect(await design(page,ids.id)).toBe(original);
});

for(const hiddenMode of ['slide','leaf','custom'])test(`${hiddenMode} 真实WebGL反向复位后重新遮挡入口，并可再次触发`,async({page})=>{
 const ids=await fixture(page,{hiddenMode});await start(page,ids);await pressMechanism(page);await waitFor(page,ids,'READY');expect((await runtime(page)).reveals[ids.door]).toBe(1);await pressMechanism(page);await waitFor(page,ids,'RESET');expect((await runtime(page)).reveals[ids.door]).toBe(0);expect((await runtime(page)).doors[ids.door]).toBe(0);await look(page,8,1.2,4);await page.screenshot({path:`artifacts/reset-${hiddenMode}-restored.png`});await pressMechanism(page);await waitFor(page,ids,'READY');
});

test('真实WebGL单次成功后重复操作不创建新的运行周期',async({page})=>{
 const ids=await fixture(page,{mode:'once'});await start(page,ids);await pressMechanism(page);await waitFor(page,ids,'READY');const before=(await m(page,ids)).runId;await page.keyboard.press('e');await expect(page.locator('.play-bottom')).toContainText('机关已启动');expect((await m(page,ids)).runId).toBe(before);expect((await runtime(page)).pending).toHaveLength(0);
});

test('真实WebGL玩家处于门扇扫掠区时安全等待，离开后才关闭',async({page})=>{
 test.setTimeout(90000);const ids=await fixture(page,{normalDoor:true,mode:'auto',delay:6000});await start(page,ids);await pressMechanism(page);await waitFor(page,ids,'WAITING');await walk(page,6.5,4.3);await walk(page,7.45,4.3);await walk(page,7.45,3.85);await waitFor(page,ids,'BLOCKED');await expect(page.locator('.mechanism-status')).toContainText('门扇');expect((await runtime(page)).doors[ids.door]).toBe(1);const before=await pose(page);await page.waitForTimeout(300);expect((await pose(page)).x).toBe(before.x);await page.screenshot({path:'artifacts/reset-door-safety-blocked.png'});await walk(page,6,4.3);await waitFor(page,ids,'RESET');expect((await runtime(page)).doors[ids.door]).toBe(0);
});
