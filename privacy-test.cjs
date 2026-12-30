const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const dir=fs.mkdtempSync(path.resolve('build/privacy-')),secret='test-only-928374',next='new-test-only-password'
let app,p,gate
const errors=[]
const wait=ms=>new Promise(r=>setTimeout(r,ms))
const launch=async()=>{
 console.log('begin start');app=await _electron.launch({timeout:9000,executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 app.on('window',w=>{w.on('pageerror',e=>{console.log('ERR',e.message);errors.push(e)});w.setDefaultTimeout(5000)})
}
async function page(name){
 for(let i=0;i<100;i++){
  const w=app.windows().find(w=>w.url().endsWith('/'+name+'.html'))
  if(w){await w.waitForLoadState('load',{timeout:5000});return w}
  await wait(100)
 }
 throw Error(name+' timeout '+app.windows().map(w=>w.url()))
}
async function stop(){
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{})
 await app.close();console.log('stopped')
}
async function unlock(pw){
 gate=await page('unlock');console.log('gate')
 console.log('fill');await gate.fill('input',pw)
 await gate.click('#unlock').catch(e=>{if(!gate.isClosed())throw e})
}
async function seed(){
 const text='test-private-132582'
 db.tasks=[{text,g:0,s:0}];db.notes=[{id:crypto.randomUUID(),title:text,text,color:0,desk:true}]
 save()
 localStorage.setItem('paperday-focus-v1',JSON.stringify({history:[],title:text}))
 const id=crypto.randomUUID()
 const images={[id]:document.createElement('canvas').toDataURL()}
 await RichNote.importImages({notes:[{rich:{content:[{type:'image',attrs:{id}}]}}],images})
 const dbm=await new Promise((ok,no)=>{const r=indexedDB.open('paperday-meetings',1);r.onsuccess=()=>ok(r.result);r.onerror=no})
 await new Promise((ok,no)=>{
  const tx=dbm.transaction(['sessions','chunks'],'readwrite')
  tx.objectStore('sessions').put({id:'a',created:Date.now(),title:text},'a')
  tx.objectStore('chunks').put(new Blob([text]),['a',0])
  tx.oncomplete=ok;tx.onabort=no
 })
 dbm.close()
 return id
}
async function verify(id){
 const text='test-private-132582'
 const store=await new Promise(ok=>{const r=indexedDB.open('paperday-meetings');r.onsuccess=()=>ok(r.result)})
 const get=(s,k)=>new Promise(ok=>{const r=store.transaction(s).objectStore(s).get(k);r.onsuccess=()=>ok(r.result)})
 const part=await get('chunks',['a',0])
 const [chunk]=await privateData.chunks('a',[part])
 return [db.tasks[0].text===text,(await meeting.searchRecords()).some(r=>r.title===text),
  (await chunk.text())===text,!!(await RichNote.exportImages([id]))[id],
  (await part.text())!==text,!!(await get('sessions','a')).pd1,localStorage.getItem(key)===null]
}
;(async()=>{
 await launch();console.log('launch')
 p=await page('index')
 await p.waitForFunction(()=>!!window.meeting);const id=await p.evaluate(seed)
 await page('paper')
 await wait(1650)
 await p.evaluate(()=>toolItems.find(x=>x.title==='隐私与加密').click())
 await p.waitForSelector('.privacy-card')
 await p.locator('.privacy-card').screenshot({path:'build/privacy-settings.png',scale:'css'})
 await p.fill('[placeholder^=新密码]',secret)
 await p.fill('[placeholder^=再次]',secret)
 await p.evaluate(()=>window.confirm=()=>true)
 const obstacle=path.join(dir,'daily-backups','2024-01-01.json.new')
 fs.writeFileSync(path.join(dir,'daily-backups','2024-01-01.json'),JSON.stringify({tasks:[],notes:[]}))
 fs.mkdirSync(obstacle)
 await p.click('.privacy-card .apply')
 gate=await page('unlock')
 await gate.waitForSelector('#unlock:text("重试")')
 await stop()
 fs.rmdirSync(obstacle)
 await launch()
 await unlock(secret)
 console.log('resuming interrupted migration')
 p=await page('index')
 assert.deepEqual(await p.evaluate(verify,id),Array(7).fill(true))
 const file=path.join(dir,'daily-backups','latest.json')
 assert(!fs.readFileSync(file,'utf8').includes('test-private'))
 assert(!fs.readFileSync(path.join(dir,'private-v1','paperday-v1.bin')).includes(Buffer.from('test-private')))
 assert((await p.evaluate(()=>desktop.storage('read','latest.json'))).includes('test-private'))
 await page('paper')
 await p.keyboard.press('Control+Shift+L')
 gate=await page('unlock');console.log('gate')
 await gate.waitForSelector('#unlock')
 await gate.screenshot({path:'build/privacy-lock.png',scale:'css'})
 assert(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().every(w=>!w.isVisible()||w.webContents.getURL().endsWith('/unlock.html'))))
 await unlock('not-the-password')
 await gate.waitForSelector('#msg:text("密码错误")')
 await unlock(secret)
 await wait(500)
 assert(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().some(w=>w.isVisible()&&w.webContents.getURL().endsWith('/paper.html'))))
 await p.evaluate(()=>petController.foldPreview())
 await p.waitForSelector('.pet')
 await p.click('.pet',{button:'right'})
 await wait(450)
 const menu=app.windows().find(w=>w.url().includes('pet-menu.html'))
 await menu.click('[data-id=lock]').catch(e=>{if(!menu.isClosed())throw e})
 await unlock(secret)
 await p.click('.pet')
 await p.waitForSelector('main')
 console.log('PASS pet lock')
 await p.evaluate(()=>{
  window.meetingAI=null
  navigator.mediaDevices.getUserMedia=async()=>{
   const ctx=new AudioContext(),dest=ctx.createMediaStreamDestination()
   const osc=ctx.createOscillator();osc.connect(dest);osc.start()
   window.testAudio=ctx
   return dest.stream
  }
 })
 await p.click('.record-shortcut')
 await p.click('.mic-start')
 await p.waitForSelector('.live-card')
 await p.waitForTimeout(1100)
 await p.keyboard.press('Control+Shift+L')
 gate=await page('unlock')
 await wait(2200)
 await unlock(secret)
 await p.waitForTimeout(500)
 await p.getByRole('button',{name:'结束录制',exact:true}).click()
 await p.waitForFunction(async()=> (await meeting.searchRecords()).some(r=>r.complete&&r.duration>3000))
 console.log('PASS generated audio recorded during lock')
 const change=await p.evaluate(([password,next])=>vaultBridge.privacy('change',{password,next,idle:5}),[secret,next])
 assert(change.ok)
 await stop();await launch();console.log('launch')
 gate=await page('unlock');console.log('gate')
 assert(!app.windows().some(w=>w.url().endsWith('/index.html')))
 await unlock(secret)
 await gate.waitForSelector('#msg:text("密码错误")')
 console.log('unlock2');await unlock(next)
 p=await page('index')
 await p.waitForFunction(()=>window.meeting)
 assert.deepEqual(await p.evaluate(verify,id),Array(7).fill(true))
 console.log('OS');await app.evaluate(({powerMonitor})=>{powerMonitor.emit('lock-screen')})
 console.log('unlock2');await unlock(next)
 await wait(500)
 console.log('disable');await p.evaluate(password=>{desktop.syncNotes([]);vaultBridge.privacy('disable',{password})},next)
 await wait(1300)
 p=await page('index')
 assert.deepEqual(await p.evaluate(verify,id),[true,true,true,true,false,false,false])
 assert(!fs.existsSync(path.join(dir,'private-v1','vault.json')))
 assert.deepEqual(errors,[])
 console.log('PASS migration, backup, media, images, password rotation, desktop windows, cold start, OS lock and disable')
})().catch(async e=>{console.error(e);if(app)for(const w of app.windows())console.log(w.url().split('/').pop(),await w.locator('#msg,.privacy-card [role=status]').allTextContents().catch(()=>[]));process.exitCode=1}).finally(async()=>{if(app)await stop()})




