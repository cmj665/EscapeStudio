import {test,expect,type Page} from '@playwright/test';
test.use({viewport:{width:1600,height:1000}});

async function fixture(page:Page,mode='bookcase'){
 await page.goto('/projects');await expect(page.getByRole('button',{name:'使用书架暗门示例'})).toBeVisible();
 return page.evaluate(async mode=>{const source='/src/domain/hiddenDoorExample.ts',store='/src/store/useWorkspace.ts';const {createHiddenDoorExample}=await import(source),{useWorkspace}=await import(store),p=createHiddenDoorExample(mode);useWorkspace.getState().put(p);await useWorkspace.getState().flush();return {id:p.id,room:p.rooms[0].id,door:p.props[0].id,cover:p.props[2]?.id}},mode);
}
async function readDesign(page:Page,id:string){return page.evaluate(async id=>{const source='/src/store/useWorkspace.ts';const {useWorkspace}=await import(source);return JSON.stringify(useWorkspace.getState().projects.find((p:any)=>p.id===id))},id)}
async function selectTree(page:Page,name:string){await page.locator('.tree-node').filter({has:page.locator('.tree-name').getByText(name,{exact:true})}).locator('.tree-glyph').click()}
async function editPage(page:Page,id:string,door:string){await page.goto(`/projects/${id}/rooms`);await page.getByRole('button',{name:'开始设计'}).click();await page.getByRole('button',{name:'单房间编辑'}).click();await selectTree(page,door);await page.getByRole('button',{name:'3D 编辑',exact:true}).click();await expect(page.locator('.scene3d-viewport canvas')).toBeVisible()}
async function hold(page:Page,key:string,ms:number){await page.keyboard.down(key);await page.waitForTimeout(Math.max(30,ms));await page.keyboard.up(key);await page.waitForTimeout(60)}
async function at(page:Page){const w=page.locator('.player-world');return{x:Number(await w.getAttribute('data-player-x')),z:Number(await w.getAttribute('data-player-z')),yaw:Number(await w.getAttribute('data-player-yaw')),pitch:Number(await w.getAttribute('data-player-pitch'))}}
async function look(page:Page,x:number,y:number,z:number){for(let i=0;i<5;i++){const p=await at(page),yaw=Math.atan2(-(x-p.x),-(z-p.z))*180/Math.PI,dy=((yaw-p.yaw+540)%360)-180;if(Math.abs(dy)>3)await hold(page,dy>0?'j':'l',Math.min(1600,Math.abs(dy)*Math.PI/180/1.5*1000));const pitch=Math.atan2(y-1.65,Math.hypot(x-p.x,z-p.z))*180/Math.PI,dp=pitch-(await at(page)).pitch;if(Math.abs(dp)>3)await hold(page,dp>0?'i':'k',Math.min(900,Math.abs(dp)*Math.PI/180/1.5*1000));if(Math.abs(dy)<3&&Math.abs(dp)<3)return}}
async function walk(page:Page,x:number,z:number){for(let i=0;i<20;i++){const p=await at(page),d=Math.hypot(x-p.x,z-p.z);if(d<.3)return;await look(page,x,1.65,z);await hold(page,'w',Math.min(400,d/2.3*1000))}throw Error('未能自然步行到达目标')}
async function runtime(page:Page){return JSON.parse((await page.locator('.player-world').getAttribute('data-runtime'))!)}

for(const mode of ['slide','leaf','bookcase','custom']){
 test(`${mode} 真实WebGL初始遮挡、显现完成及自然进入通道`,async({page})=>{
  test.setTimeout(90000);const ids=await fixture(page,mode);
  await editPage(page,ids.id,'书架后的暗门');await page.locator('.hidden-door-editor').screenshot({path:`artifacts/hidden-${mode}-properties.png`});
  const original=await readDesign(page,ids.id);await page.getByRole('link',{name:'玩家测试'}).click();await page.getByRole('button',{name:'开始玩家测试'}).click();await page.getByRole('button',{name:'键盘模式'}).click();
  await expect(page.locator('.player-canvas canvas')).toBeVisible();await look(page,8,1.2,4);await expect(page.locator('.play-focus')).not.toContainText('书架后的暗门');await page.screenshot({path:`artifacts/hidden-${mode}-initial.png`});
  await look(page,5,.2,3);await expect(page.locator('.play-focus strong')).toHaveText('藏书室按钮');await page.keyboard.press('e');
  await expect.poll(async()=>Object.values((await runtime(page)).actions).includes('RUNNING')).toBe(true);
  expect((await runtime(page)).reveals[ids.door]??0).toBeLessThan(1);
  await expect.poll(async()=>(await runtime(page)).reveals[ids.door],{timeout:15000}).toBe(1);
  if(mode==='bookcase'||mode==='custom')expect((await runtime(page)).positions[ids.cover!].z).toBeCloseTo(6.2);
  await walk(page,6.5,4);await look(page,8,1,4);await expect(page.locator('.play-focus strong')).toHaveText('书架后的暗门');await page.screenshot({path:`artifacts/hidden-${mode}-revealed.png`});
  await page.getByRole('button',{name:/打开/}).click();await expect.poll(async()=>(await runtime(page)).doors[ids.door],{timeout:10000}).toBe(1);
  await walk(page,8.4,4);await page.screenshot({path:`artifacts/hidden-${mode}-corridor.png`});await walk(page,11,4);await expect(page.getByText(/隐藏档案室 ·/)).toBeVisible();await page.screenshot({path:`artifacts/hidden-${mode}-entered.png`});expect(await readDesign(page,ids.id)).toBe(original);
 });
}

test('书架B姿态编辑、双向预览、暂停拖动进度、撤销重做和刷新',async({page})=>{
 const ids=await fixture(page);await editPage(page,ids.id,'书架后的暗门');
 const selector=page.locator('.ant-select').filter({has:page.getByRole('combobox',{name:'暗门遮挡物'})}).first();await selector.hover();await selector.locator('.ant-select-clear').click();await expect(page.locator('.hidden-door-editor')).toContainText('关联遮挡物不存在');await page.getByRole('button',{name:/撤销/}).first().click();await expect(selector).toContainText('遮挡书架');await page.getByRole('button',{name:/重做/}).first().click();await expect(page.locator('.hidden-door-editor')).toContainText('关联遮挡物不存在');await page.getByRole('button',{name:/撤销/}).first().click();
 await page.getByLabel('遮挡运动时长').fill('2200');await page.getByLabel('遮挡运动时长').press('Tab');await page.getByRole('button',{name:'定位并编辑遮挡物 A/B'}).click();await expect(page.getByLabel('运动时长')).toHaveValue('2200');await page.getByRole('button',{name:'隐藏墙',exact:true}).click();
 const aZ=await page.getByLabel('Z 坐标（米）').inputValue();await page.getByLabel('运动目标 Z').fill('6.4');await page.getByLabel('运动目标 Z').press('Tab');
 await page.getByRole('button',{name:'在 3D 编辑目标 B'}).click();await expect(page.getByLabel('Z 坐标（米）')).toHaveValue(/^6\.40?$/);await page.locator('.scene3d-editor').screenshot({path:'artifacts/hidden-bookcase-target-b.png'});
 await page.getByRole('button',{name:'退出目标编辑'}).click();await expect(page.getByLabel('Z 坐标（米）')).toHaveValue(aZ);
 await page.getByRole('button',{name:/撤销/}).first().click();await expect(page.getByLabel('运动目标 Z')).toHaveValue('6.2');await page.getByRole('button',{name:/重做/}).first().click();await expect(page.getByLabel('运动目标 Z')).toHaveValue('6.4');
 const before=await readDesign(page,ids.id);
 await page.getByRole('button',{name:'预览 A → B'}).click();await page.getByRole('button',{name:'暂停预览'}).click();const frozen=await page.getByLabel('Z 坐标（米）').inputValue();await page.waitForTimeout(200);await expect(page.getByLabel('Z 坐标（米）')).toHaveValue(frozen);const timeline=page.locator('.motion-preview-controls .ant-slider');await timeline.scrollIntoViewIfNeeded();const timelineBox=(await timeline.boundingBox())!;await page.mouse.click(timelineBox.x+timelineBox.width*.5,timelineBox.y+timelineBox.height*.5);await page.locator('.scene3d-editor').screenshot({path:'artifacts/hidden-bookcase-preview-forward.png'});
 await page.getByRole('button',{name:'继续预览'}).click();await expect(page.getByLabel('Z 坐标（米）')).toHaveValue(/^6\.40?$/);await page.getByRole('button',{name:'预览 B → A'}).click();await page.getByRole('button',{name:'暂停预览'}).click();
 await page.getByRole('slider',{name:'动画进度'}).focus();await page.keyboard.press('Home');await expect(page.getByLabel('Z 坐标（米）')).toHaveValue(aZ);await page.locator('.scene3d-editor').screenshot({path:'artifacts/hidden-bookcase-preview-reverse.png'});
 await page.getByRole('button',{name:'停止预览'}).click();await expect(page.getByLabel('Z 坐标（米）')).toHaveValue(aZ);expect(await readDesign(page,ids.id)).toBe(before);
 await expect(page.locator('.save-status')).toHaveText('已保存到本机');await page.reload();await page.getByRole('button',{name:'单房间编辑'}).click();await selectTree(page,'遮挡书架');await expect(page.getByLabel('运动目标 Z')).toHaveValue('6.4');await expect(page.getByLabel('Z 坐标（米）')).toHaveValue(aZ);
});

test('真实书架在WebGL画布直接拖动B姿态，A与子物品实例保持不变',async({page})=>{
 const ids=await fixture(page);await editPage(page,ids.id,'书架后的暗门');await page.getByRole('button',{name:'定位并编辑遮挡物 A/B'}).click();
 await page.getByRole('button',{name:'隐藏墙',exact:true}).click();const aX=await page.getByLabel('X 坐标（米）').inputValue(),aZ=await page.getByLabel('Z 坐标（米）').inputValue();await page.getByRole('button',{name:'在 3D 编辑目标 B'}).click();await page.getByRole('button',{name:/顶\s*视/}).click();await page.getByRole('button',{name:'定位 遮挡书架',exact:true}).click();
 const viewport=page.locator('.scene3d-viewport');await viewport.scrollIntoViewIfNeeded();await page.waitForTimeout(350);const box=(await viewport.boundingBox())!;
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);await page.mouse.down();await expect(page.locator('.scene3d-status')).toContainText('正在拖动 遮挡书架');await page.mouse.move(box.x+box.width/2,box.y+box.height/2+22,{steps:15});await page.mouse.up();
 await expect.poll(async()=>Math.abs(Number(await page.getByLabel('运动目标 Z').inputValue())-6.2)).toBeGreaterThan(.1);const targetZ=await page.getByLabel('运动目标 Z').inputValue();await page.getByLabel('X 坐标（米）').fill('7');await page.getByLabel('X 坐标（米）').press('Tab');await expect(page.getByLabel('运动目标 Z')).toHaveValue(targetZ);await page.getByLabel('旋转角度',{exact:true}).fill('75');await page.getByLabel('旋转角度',{exact:true}).press('Tab');await expect(page.getByLabel('运动目标 Z')).toHaveValue(targetZ);await expect(page.getByLabel('运动目标旋转')).toHaveValue('75');await page.locator('.scene3d-editor').screenshot({path:'artifacts/hidden-bookcase-drag-target-b.png'});
 await page.getByRole('button',{name:'退出目标编辑'}).click();await expect(page.getByLabel('X 坐标（米）')).toHaveValue(aX);await expect(page.getByLabel('Z 坐标（米）')).toHaveValue(aZ);
 const design=JSON.parse((await readDesign(page,ids.id))!);expect(design.props.filter((p:any)=>p.assetId==='shelf')).toHaveLength(1);expect(design.props.find((p:any)=>p.name==='书架上的线索书').parentId).toBe(ids.cover);
});

test('隐藏方式与遮挡引用可撤销重做，面板B姿态保存刷新保持墙洞A',async({page})=>{
 
 const ids=await fixture(page);await editPage(page,ids.id,'书架后的暗门');
 await page.getByLabel('入口显现方式',{exact:true}).first().click();await page.getByText('墙体滑动',{exact:true}).last().click();await expect(page.getByLabel('面板 B X')).toBeVisible();
 await page.getByRole('button',{name:/撤销/}).first().click();await expect(page.getByRole('combobox',{name:'暗门遮挡物'})).toBeVisible();await page.getByRole('button',{name:/重做/}).first().click();
 const originalA=await page.getByLabel('面板 A X').inputValue();await page.getByLabel('面板 B X').fill('2.2');await page.getByLabel('面板 B X').press('Tab');await page.getByRole('button',{name:'画布编辑面板 B'}).click();await page.locator('.scene3d-editor').screenshot({path:'artifacts/hidden-panel-target-b.png'});await page.getByRole('button',{name:'停止预览'}).click();await expect(page.getByLabel('面板 A X')).toHaveValue(originalA);
 await expect(page.locator('.save-status')).toHaveText('已保存到本机');await page.reload();await page.getByRole('button',{name:'单房间编辑'}).click();await selectTree(page,'书架后的暗门');await expect(page.getByLabel('面板 B X')).toHaveValue('2.2');await expect(page.getByLabel('面板 A X')).toHaveValue(originalA);
});
