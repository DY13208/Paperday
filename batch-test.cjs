const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
;(async()=>{
 const dir=fs.mkdtempSync(path.resolve('build/batch-'))
 const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 try{
 const p=await app.firstWindow(),errors=[]
 p.setDefaultTimeout(9000)
 p.on('pageerror',e=>{console.error(e.message);errors.push(e)})
 const click=t=>p.locator('[title="'+t+'"]:visible').first().click()
 const batch=t=>p.locator('.batch-dock [title="'+t+'"]').click()
 const undo=()=>p.click('#toast button')
 const shot=async name=>{await p.mouse.move(0,0);await p.waitForTimeout(300);await p.screenshot({path:'build/batch-'+name+'.png',scale:'css'})}
 const state=()=>p.evaluate(()=>JSON.stringify(db.tasks))
 await p.waitForSelector('.batch-start')
 await p.evaluate(()=>{
  const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return dayKey(d)}
  db.tasks=[
   {text:'整理项目反馈',day:day(0),s:0,g:0,subtasks:[{text:'确认交接',done:true}]},
   {text:'取快递和买水果',day:day(0),s:0,g:1},
   {text:'项目设计评审',day:day(1),s:0,g:0,time:'14:00',repeat:'weekly',lead:10},
   {text:'读完设计心理学',s:0,g:2},
   {text:'已归档',s:2,g:0}]
  save();render()
 })
 const before=await state()
 await p.click('.bucket-title')
 await click('多选')
 const rows=p.locator('.batch-task')
 await rows.first().click()
 await rows.nth(2).click({modifiers:['Shift']})
 assert.equal(await p.locator('.batch-task[aria-checked=true]').count(),3)
 await shot('selection')
 await batch('完成')
 assert.equal(await p.evaluate(()=>db.tasks.filter(t=>t.s===2).length),4)
 assert.equal(await p.evaluate(()=>db.tasks.length),6)
 await undo()
 assert.deepEqual(JSON.parse(await state()),JSON.parse(before))
 assert(await p.locator('.bucket-items').first().isHidden())
 await click('多选');await p.click('.bucket-title')
 assert.equal(await p.locator('.batch-task[aria-checked=true]').count(),2)
 await batch('分类')
 await p.click('#menu [title="学习"]')
 assert.deepEqual(await p.evaluate(()=>db.tasks.map(t=>t.g)),[2,2,0,2,0])
 await undo()
 await click('搜索');await p.fill('#bar input','项目');await click('多选')
 await p.keyboard.press('Control+a')
 assert.equal(await p.locator('.batch-task[aria-checked=true]').count(),2)
 await batch('日期')
 await p.locator('button.cal-cell:not(.active-day)').last().click()
 await p.waitForSelector('.calendar-modal',{state:'detached'})
 assert(await p.evaluate(()=>db.tasks[0].day===db.tasks[2].day&&db.tasks[2].time==='14:00'&&db.tasks[2].repeat==='weekly'&&db.tasks[2].lead===10))
 await undo()
 await click('多选');await click('全选');await batch('删除')
 await click('移入回收站')
 await p.waitForSelector('.calendar-modal',{state:'detached'})
 assert.equal(await p.evaluate(()=>db.bin.length),2)
 await undo()
 assert.deepEqual(JSON.parse(await state()),JSON.parse(before))
 await click('退出搜索')
 await p.evaluate(()=>setTheme(true))
 await click('多选');await click('全选');await shot('night');await p.keyboard.press('Escape')
 await p.waitForSelector('#composer')
 await click('已完成');await click('多选');await click('全选');await batch('恢复')
 assert.equal(await p.evaluate(()=>db.tasks.filter(t=>t.s===2).length),0)
 await undo()
 assert.deepEqual(JSON.parse(await state()),JSON.parse(before))
 await click('待办')
 await p.evaluate(()=>{taskFilter=0;render()})
 await click('多选');await click('全选')
 assert.equal(await rows.count(),2)
 await batch('日期');await click('取消日期')
 await p.waitForSelector('[title="确认移除"]')
 await click('确认移除');await p.waitForSelector('.calendar-modal',{state:'detached'})
 assert(await p.evaluate(()=>db.tasks[1].day&&!db.tasks[2].day&&!db.tasks[2].repeat&&!db.tasks[2].time))
 await undo()
 assert.deepEqual(JSON.parse(await state()),JSON.parse(before))
 assert.equal(errors.length,0)
 console.log('PASS range, date group, repeat + undo, category, search scope, date + reminder, trash, dark mode, cancel')
 }finally{
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{})
 await app.close()
 }
})().catch(e=>{console.error(e.stack.slice(0,640));process.exitCode=1})




