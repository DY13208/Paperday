const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
;(async()=>{
 const dir=fs.mkdtempSync(path.resolve('build/pet-menu-'))
 const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 try{
 const p=await app.firstWindow()
 p.setDefaultTimeout(3500)
 p.on('pageerror',e=>console.log('ERROR',e.message))
 await p.waitForFunction(()=>!!window.petController)
 async function popup(){
  if(!await p.isVisible('.pet'))await p.evaluate(()=>window.petController.foldPreview())
  await p.waitForSelector('.pet')
  const ready=app.waitForEvent('window',{timeout:4500})
  await p.click('.pet',{button:'right'})
  const m=await ready
  m.setDefaultTimeout(3000)
  await m.waitForSelector('.pet-popup')
  await m.waitForTimeout(160)
  assert.equal(await m.locator('.pet-popup button>svg:first-child').count(),11)
  return m
 }
 async function choose(label){
  const m=await popup()
  await m.locator('[aria-label="'+label+'"]').click().catch(e=>{if(!m.isClosed())throw e})
  await p.waitForTimeout(130)
 }
 const light=await popup()
 await light.screenshot({path:'build/pet-light.png',scale:'css'})
 await light.keyboard.down('Escape').catch(()=>{})
 await p.waitForTimeout(160)
 assert(light.isClosed())
 await app.evaluate(({BrowserWindow,screen})=>{
  const a=screen.getPrimaryDisplay().workArea
  BrowserWindow.getAllWindows()[0].setPosition(a.x+a.width-108,a.y+a.height-106)
 })
 await p.evaluate(()=>setTheme(true))
 await choose('窗口置顶');await p.waitForTimeout(250)
 assert(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isAlwaysOnTop()))
 const dark=await popup()
 await dark.screenshot({path:'build/pet-dark.png',scale:'css'})
 assert.equal(await dark.getAttribute('[data-id=pin]','aria-checked'),'true')
 assert(await app.evaluate(({BrowserWindow,screen})=>{
  const b=BrowserWindow.getAllWindows().find(w=>w.getTitle()==='桌宠快捷菜单').getBounds()
  const a=screen.getDisplayMatching(b).workArea
  return b.x>=a.x&&b.y>=a.y&&b.x+b.width<=a.x+a.width&&b.y+b.height<=a.y+a.height
 }))
 await dark.click('[data-id=pin]').catch(e=>{if(!dark.isClosed())throw e})
 await p.waitForTimeout(200)
 await choose('新建待办');await p.waitForSelector('#composer textarea:focus')
 await choose('新建便签');await p.waitForSelector('.note input')
 await choose('查看日历');await p.waitForSelector('.calendar-view')
 await choose('会议录音');await p.waitForSelector('.capture-card')
 await choose('更换宠物');await p.waitForSelector('#pet-panel')
 await choose('展开 Paperday');await p.waitForSelector('main')
 await choose('隐藏到托盘');await p.waitForTimeout(250)
 assert(!await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].isVisible()))
 console.log('PASS custom pet menu')
 }finally{await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{});await app.close()}
})().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1})



