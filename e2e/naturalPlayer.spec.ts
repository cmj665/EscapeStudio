import {test,expect,type Page} from '@playwright/test';

const RAD=Math.PI/180;
const wrap=(degrees:number)=>((degrees+180)%360+360)%360-180;
async function pose(page:Page){const world=page.locator('.player-world');return{x:Number(await world.getAttribute('data-player-x')),z:Number(await world.getAttribute('data-player-z')),yaw:Number(await world.getAttribute('data-player-yaw')),pitch:Number(await world.getAttribute('data-player-pitch'))}}
async function hold(page:Page,key:string,ms:number){await page.keyboard.down(key);await page.waitForTimeout(Math.max(35,ms));await page.keyboard.up(key);await page.waitForTimeout(60)}
async function face(page:Page,x:number,z:number){for(let i=0;i<4;i++){const at=await pose(page),desired=Math.atan2(-(x-at.x),-(z-at.z))/RAD,delta=wrap(desired-at.yaw);if(Math.abs(delta)<4)return;await hold(page,delta>0?'j':'l',Math.min(1600,Math.abs(delta)*RAD/1.5*1000))}}
async function lookAt(page:Page,x:number,y:number,z:number){await face(page,x,z);for(let i=0;i<4;i++){const at=await pose(page),distance=Math.hypot(x-at.x,z-at.z),desired=Math.atan2(y-1.65,distance)/RAD,delta=desired-at.pitch;if(Math.abs(delta)<4)return;await hold(page,delta>0?'i':'k',Math.min(900,Math.abs(delta)*RAD/1.5*1000))}}
async function walkTo(page:Page,x:number,z:number){for(let i=0;i<12;i++){const at=await pose(page),distance=Math.hypot(x-at.x,z-at.z);if(distance<.35)return;await face(page,x,z);await hold(page,'w',Math.min(550,distance/2.3*1000));const after=await pose(page);if(Math.hypot(after.x-at.x,after.z-at.z)<.05)throw new Error(`行走被阻挡：${at.x},${at.z} → ${x},${z}`)}throw new Error(`未能到达 ${x},${z}`)}
async function target(page:Page,name:string,x:number,y:number,z:number){await lookAt(page,x,y,z);const focused=page.locator('.play-focus strong'),matches=async()=>(await focused.allTextContents()).includes(name);for(let i=0;i<5;i++){if(await matches())return;await hold(page,'k',30)}for(let i=0;i<11;i++){if(await matches())return;await hold(page,'i',30)}await expect(focused,`准星未命中 ${name}，当前姿态 ${JSON.stringify(await pose(page))}`).toHaveText(name)}
async function resume(page:Page){if(await page.getByRole('button',{name:'键盘模式'}).isVisible())await page.getByRole('button',{name:'键盘模式'}).click()}

async function waitForMotion(page:Page){await expect.poll(async()=>{const runtime=JSON.parse((await page.locator('.player-world').getAttribute('data-runtime'))!);return Object.values(runtime.actions??{}).every(status=>status==='COMPLETED')},{timeout:10000}).toBe(true)}

test('正常玩家从出生点步行完成三房间密室',async({page})=>{
 test.setTimeout(120000);
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();await page.getByRole('link',{name:'玩家测试'}).click();
 await page.getByRole('button',{name:'开始玩家测试'}).click();await resume(page);
 await page.keyboard.press('Tab');await expect(page.getByRole('dialog',{name:/背包/})).toBeVisible();await page.keyboard.press('Escape');await expect(page.getByRole('dialog',{name:/背包/})).toBeHidden();await expect(page.locator('.play-pause')).toHaveCount(0);
 await walkTo(page,4,1.25);await target(page,'保险箱',4,.45,2);
 await page.getByRole('button',{name:/输入密码/}).click();await page.getByLabel('谜题答案').fill('0716');await page.getByRole('button',{name:/确\s*认/}).click();await resume(page);
 await expect(page.locator('.play-pause')).toHaveCount(0);
 await target(page,'保险箱',4,.45,2);await page.getByRole('button',{name:/打开/}).click();await waitForMotion(page);
 await expect(page.locator('.play-pause')).toHaveCount(0);
 await walkTo(page,3,1.25);await walkTo(page,3,3.2);await walkTo(page,4,3.2);
 await target(page,'暗门钥匙',4.13,.4,2.13);await page.getByRole('button',{name:/拾取/}).click();
 await expect(page.locator('.play-pause')).toHaveCount(0);
 await walkTo(page,4,4.25);await walkTo(page,6.3,4.25);await target(page,'隐藏暗门',7,1.1,5);
 await page.getByRole('button',{name:/使用钥匙/}).click();await page.getByRole('combobox',{name:'背包钥匙'}).click();await page.getByText('暗门钥匙',{exact:true}).last().click();await page.getByRole('button',{name:/尝试解锁/}).click();await resume(page);
 await target(page,'隐藏暗门',7,1.1,5);await page.getByRole('button',{name:/打开/}).click();await waitForMotion(page);
 await walkTo(page,5.5,4.1);await walkTo(page,5.5,5);await walkTo(page,6.5,5);await page.screenshot({path:'artifacts/door-open.png'});await walkTo(page,8,5);await walkTo(page,9.6,5);
 await expect(page.getByText(/秘密档案室 ·/)).toBeVisible();await page.screenshot({path:'artifacts/door-passed.png'});
 await walkTo(page,8,5);await walkTo(page,6.5,5);await expect(page.getByText(/侦探书房 ·/)).toBeVisible();
 await walkTo(page,8,5);await walkTo(page,9.6,5);await expect(page.getByText(/秘密档案室 ·/)).toBeVisible();
 await lookAt(page,17,1.2,5);await page.screenshot({path:'artifacts/hidden-before.png'});await walkTo(page,12,1.25);await walkTo(page,12,3.1);await walkTo(page,11,3.1);
 await target(page,'档案柜',11,.9,2);await page.getByRole('button',{name:/打开/}).click();await waitForMotion(page);
 await target(page,'文件盒',11,.4,2);await page.getByRole('button',{name:/输入密码/}).click();await page.getByLabel('谜题答案').fill('ORION');await page.getByRole('button',{name:/确\s*认/}).click();await resume(page);
 await target(page,'文件盒',11,.4,2);await page.getByRole('button',{name:/打开/}).click();await waitForMotion(page);
 for(const [index,[name,x]] of ([['红色按钮',12],['蓝色按钮',13],['绿色按钮',14]] as const).entries()){await walkTo(page,x,4.15);await target(page,name,x,.2,5);await page.keyboard.press('e');await expect(page.locator('.play-bottom')).toContainText(index<2?`三色按钮顺序：${index+1}/3`:'实验室密道机关已完成')}
 await expect(page.locator('.play-pause')).toHaveCount(0);
 await expect(page.locator('.play-bottom')).toContainText('实验室密道机关已完成');
 await walkTo(page,14.2,3.1);await walkTo(page,16.3,3.1);await walkTo(page,16.3,4.15);await page.waitForTimeout(2100);await target(page,'实验室密道',17,1,5);await page.screenshot({path:'artifacts/hidden-revealed.png'});await page.getByRole('button',{name:/打开/}).click();await waitForMotion(page);
 await walkTo(page,16.7,5);await walkTo(page,16.7,6);await walkTo(page,16.7,7.2);await walkTo(page,16.7,8.3);await walkTo(page,16.7,9.6);
 await expect(page.getByText(/地下实验室 ·/)).toBeVisible();await page.screenshot({path:'artifacts/passage-passed.png'});
 await walkTo(page,9.55,10.2);await walkTo(page,9.55,12.2);await walkTo(page,12,12.2);await target(page,'实验芯片',12,.1,13);await page.getByRole('button',{name:/拾取/}).click();
 await walkTo(page,12,14.3);await walkTo(page,14,14.3);await target(page,'宝箱',14,.35,13);await page.getByRole('button',{name:/打开/}).click();await waitForMotion(page);await target(page,'实验记录碎片',14,.4,13);await page.getByRole('button',{name:/拾取/}).click();
 await page.getByRole('button',{name:/背包 Tab · 3 件/}).click();await page.getByRole('button',{name:'实验记录组合'}).click();const dialog=page.getByRole('dialog',{name:'组合物品'});await dialog.getByRole('checkbox',{name:'实验记录碎片'}).check();await dialog.getByRole('checkbox',{name:'实验芯片'}).check();await page.getByRole('button',{name:/尝试组合/}).click();
 await expect(page.getByRole('heading',{name:'测试通关'})).toBeVisible();
});

 test('普通门正常开门、步行穿越与原路返回',async({page})=>{
 test.setTimeout(90000);
 await page.goto('/projects');await page.getByRole('button',{name:'使用示例项目'}).click();await page.getByRole('link',{name:'玩家测试'}).click();await page.getByRole('button',{name:'开始玩家测试'}).click();await resume(page);
 await walkTo(page,3,1.25);await walkTo(page,3,3.2);await walkTo(page,5.4,3);await target(page,'普通门',7,1,3);
 await page.screenshot({path:'artifacts/ordinary-closed.png'});
 await page.getByRole('button',{name:/打开/}).click();await waitForMotion(page);await page.waitForTimeout(600);await page.screenshot({path:'artifacts/ordinary-open.png'});
 await walkTo(page,6.4,3);await walkTo(page,8,3);await walkTo(page,9.6,3);await expect(page.getByText(/秘密档案室 ·/)).toBeVisible();await page.screenshot({path:'artifacts/ordinary-passed.png'});
 await walkTo(page,8,3);await walkTo(page,6.4,3);await expect(page.getByText(/侦探书房 ·/)).toBeVisible();await expect(page.locator('.play-pause')).toHaveCount(0);
 });






