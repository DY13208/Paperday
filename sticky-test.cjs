const {_electron}=require('playwright-core'),path=require('path'),fs=require('fs'),assert=require('node:assert/strict')
const dir=fs.mkdtempSync(path.resolve('build/sticky-'))
let app,p
async function start(){
 app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir],timeout:7000})
 p=await app.firstWindow()
 p.setDefaultTimeout(2600)
 p.on('pageerror',console.error)
 await p.waitForSelector('nav')
}
async function waitPaper(){
 for(let i=0;i<80;i++){
  const w=app.windows().find(w=>w.url().endsWith('paper.html'))
  if(w){w.setDefaultTimeout(2500);await w.waitForSelector('.grip');return w}
  await p.waitForTimeout(60)
 }
 throw Error('No window')
}
const click=(w,name)=>w.getByRole('button',{name,exact:true}).first().click()
const bounds=()=>app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.webContents.getURL().endsWith('paper.html')).getBounds())
;(async()=>{
 try{
 await start()
 await click(p,'便签')
 await p.locator('.copy').click({button:'right'})
 await p.click('#menu button')
 let w=await waitPaper()
 await w.waitForFunction(()=>document.querySelector('input').value.length>0)
 await w.screenshot({path:'build/desktop-note.png'})
 await w.fill('input','独立窗口');await w.fill('textarea','内容同步')
 await p.waitForSelector('text=内容同步')
 await click(p,'独立窗口')
 await p.fill('textarea','主窗口修改')
 await w.waitForFunction(()=>document.querySelector('textarea').value==='主窗口修改')
 await click(w,'便签外观');await click(w,'樱粉');await click(w,'完成')
 await p.click('[title=工具菜单]');await p.click('#menu [title=收起为小猫]')
 await p.waitForSelector('.folded')
 const b=await bounds()
 await w.mouse.move(170,23);await w.mouse.down();await w.mouse.move(210,77);await w.mouse.up()
 await w.waitForTimeout(200)
 const moved=await bounds()
 console.log(b,moved);assert.equal(moved.x,b.x+40)
 await w.mouse.move(317,315);await w.mouse.down();await w.mouse.move(289,284);await w.mouse.up()
 await w.waitForTimeout(250)
 const r=await bounds();console.log('resized',r);assert(r.width<b.width&&r.height<b.height)
 await p.click('.pet');await p.waitForSelector('main')
 await app.close();await start()
 w=await waitPaper()
 await w.waitForFunction(()=>document.querySelector('textarea').value==='主窗口修改')
 assert.deepEqual(await bounds(),r)
 await w.locator('.grip').dblclick()
 await w.waitForEvent('close',{timeout:1800}).catch(()=>assert(w.isClosed()))
 await click(p,'便签');await click(p,'贴到桌面')
 w=await waitPaper()
 await w.locator('textarea').click({button:'right'})
 await w.click('.paper-menu button:first-child')
 await p.waitForSelector('[title="贴到桌面"]')
 await click(p,'贴到桌面');w=await waitPaper()
 await click(p,'独立窗口');await click(p,'删除便签')
 await p.waitForTimeout(200);assert(w.isClosed())
 await click(p,'撤销');w=await waitPaper()
 await click(p,'新建便签');await click(p,'贴到桌面');await p.waitForTimeout(450)
 assert.equal(app.windows().length,3)
 console.log('Independent notes passed')
 }finally{await app?.close()}
})()


