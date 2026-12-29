const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
;(async()=>{
 const dir=fs.mkdtempSync(path.resolve('build/board-'))
 const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 try{
 const p=await app.firstWindow()
 p.setDefaultTimeout(3600)
 p.on('pageerror',e=>console.log('error',e.message))
 const click=title=>p.locator('[title="'+title+'"]').first().click()
 const shot=async name=>{await p.mouse.move(0,0);await p.waitForTimeout(510);await p.screenshot({path:'build/board-'+name+'.png',scale:'css'})}
 await p.waitForSelector('.bucket-title')
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(480,756))
 await p.evaluate(()=>{
  const day=n=>{const d=new Date();d.setDate(d.getDate()+n);return dayKey(d)}
  db.tasks=[
   {text:'准备项目周会',g:0,s:0,day:day(0),time:'23:59',repeat:'weekly'},
   {text:'给阳台的薄荷浇水',g:1,s:0,day:day(0)},
   {text:'提交上周的报销单',g:0,s:0,day:day(-1),priority:2},
   {text:'去图书馆还书',g:2,s:0,day:day(1)},
   {text:'整理旅行清单',g:7,s:0,day:day(5)},
   {text:'续费会员',g:3,s:0,day:day(8)},
   {text:'整理相册',g:1,s:0}]
  save();render()
 })
 assert.deepEqual(await p.locator('.task-bucket').evaluateAll(ns=>ns.map(n=>n.dataset.bucket)),['today','late','tomorrow','week','later','none'])
 await click('更多操作');await click('优先级与子任务')
 await p.click('[data-rank="3"]')
 const f=p.locator('.new-sub input')
 await f.fill('汇总各组进度');await f.press('Enter')
 await f.fill('确认下周的交付时间');await f.press('Enter')
 await p.locator('.detail-line .box').first().click()
 await shot('details')
 await click('保存详情');await p.waitForSelector('.child-task')
 await shot('home')
 await p.locator('.child-task').last().click()
 assert.equal(await p.innerText('.child-toggle span'),'2 / 2')
 await click('今天');assert(!await p.locator('.child-task').first().isVisible())
 await click('今天')
 await click('搜索');await p.fill('#bar input','交付');assert.equal(await p.locator('.row').count(),1);await click('退出搜索')
 const drag=async(a,b)=>{
  await a.hover()
  await a.dragTo(b)
  await p.waitForTimeout(200)
 }
 await drag(p.locator('.drag-task').first(),p.locator('.task-unit').nth(1))
 assert.equal(await p.evaluate(()=>db.tasks[0].g),1)
 await drag(p.locator('.bucket-title').first(),p.locator('.bucket-title').nth(1))
 assert.equal(await p.locator('.task-bucket').first().getAttribute('data-bucket'),'late')
 await click('视图与排序');await click('优先级从高到低')
 assert.equal(await p.locator('[data-bucket=today] .grow').first().getAttribute('title'),'准备项目周会')
 await click('视图与排序');await click('普通列表')
 assert.equal(await p.locator('.bucket-title').count(),0)
 await p.reload();await p.waitForSelector('.row')
 assert.equal(await p.locator('.bucket-title').count(),0)
 assert.equal(await p.locator('.child-task[aria-pressed=true]').count(),2)
 await click('视图与排序');await click('日期分组')
 await p.evaluate(()=>setTheme(true))
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(370,470))
 await shot('dark')
 await p.locator('[data-bucket=today] .box').first().click()
 assert(await p.evaluate(()=>db.tasks[0].subtasks.every(c=>!c.done)&&db.tasks.find(t=>t.s===2).subtasks.every(c=>c.done)))
 await click('撤销')
 assert.equal(await p.evaluate(()=>db.tasks.length),7)
 console.log('PASS grouping, search, priority, child tasks, drag, view persistence, repeats and undo')
 }finally{await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{});await app.close()}
})().catch(e=>{console.error(e.stack.slice(0,650));process.exitCode=1})
