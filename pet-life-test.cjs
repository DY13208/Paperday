const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
;(async()=>{
 const dir=fs.mkdtempSync(path.resolve('build/life-'))
 const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 try{
 const p=await app.firstWindow()
 p.setDefaultTimeout(4200)
 const errors=[]
 p.on('pageerror',e=>{errors.push(e);console.log(e.message)})
 await p.waitForFunction(()=>!!window.petLife)
 assert.deepEqual(await p.evaluate(()=>{
  localStorage.removeItem('pet-chat')
  const t={s:0,g:0,text:'测试',day:dayKey(new Date()),repeat:'daily'}
  db.tasks.unshift(t)
  const undo=changeStatus(t,2),a=db.petPoints
  undo()
  const b=db.petPoints
  changeStatus(t,2)
  const next=db.tasks[0]
  changeStatus(t,0);changeStatus(t,2)
  const c=db.petPoints
  changeStatus(next,2)
  save()
  return [a,b,c,db.petPoints]
 }),[5,0,5,10])
 await p.evaluate(()=>toolItems.find(b=>b.title==='桌面宠物').click())
 await p.waitForSelector('.life-face')
 await p.dragAndDrop('.life-row [draggable=true]','.life-face')
 assert.equal(await p.evaluate(()=>db.petPoints),12)
 await p.click('[data-mode=sleep]')
 await p.waitForSelector('.life-face[data-mood=sleep]')
 await p.waitForTimeout(400)
 await p.locator('#pet-panel').screenshot({path:'build/life-panel.png',scale:'css'})
 await p.setInputFiles('.life-row input','app/brand-mark.png')
 await p.waitForFunction(()=>petController.getActive().slug.startsWith('custom-')&&document.querySelector('.pet-stage canvas'))
 await p.click('#petPreviewFold')
 await p.waitForSelector('.pet')
 const bubbleReady=app.waitForEvent('window',{timeout:4000})
 await p.click('.pet',{modifiers:['Shift']})
 const bubble=await bubbleReady
 await bubble.waitForSelector('#subject:text("摸摸")',{timeout:3000})
 for(const id of ['feed','feed','feed','pat']){
  const ready=app.waitForEvent('window',{timeout:4000})
  await p.click('.pet',{button:'right'})
  const m=await ready
  await m.waitForSelector('[data-id='+id+']',{timeout:2500})
  await m.waitForTimeout(150)
  await m.click('[data-id='+id+']').catch(e=>{if(!m.isClosed())throw e})
  await p.waitForTimeout(250)
  assert(await p.isVisible('.pet'))
 }
 assert.equal(await p.evaluate(()=>db.petPoints),16)
 await p.click('.pet')
 await p.waitForSelector('main')
 await p.reload()
 await p.waitForSelector('.pet-stage canvas',{state:'attached'})
 assert.deepEqual(await p.evaluate(()=>[db.petPoints,db.petMode,db.petMeal.count]),[16,'sleep',3])
 await p.evaluate(()=>toolItems.find(b=>b.title==='桌面宠物').click())
 await p.waitForSelector('.life-face')
 const png=await p.evaluate(()=>{
  const c=document.createElement('canvas')
  c.width=1536;c.height=1040
  const ctx=c.getContext('2d')
  for(let i=0;i<40;i++)ctx.fillRect(i%8*192+40,Math.floor(i/8)*208+40,40+i,50)
  return c.toDataURL().split(',')[1]
 })
 await p.setInputFiles('.life-row input',{name:'sheet.png',mimeType:'image/png',buffer:Buffer.from(png,'base64')})
 await p.waitForFunction(()=>petController.getActive().name==='sheet')
 await p.evaluate(()=>petController.setActive('default'))
 assert.deepEqual(errors,[])
 console.log('PASS pet interactions, daily limit, recurring rewards, undo, menu, import, reload')
 }finally{await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{});await app.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

