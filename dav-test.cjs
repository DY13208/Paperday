const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict')
;(async()=>{
 const pass='test-dav-independent',box=require('./app/portable.cjs')
 let raw,version=0,puts=0
 const server=http.createServer(async(req,res)=>{
  const end=(n,data='')=>{res.writeHead(n,{'ETag':'"'+version+'"'});res.end(data)}
  if(!['demo','other'].some(u=>req.headers.authorization==='Basic '+Buffer.from(u+':test-only').toString('base64')))return end(401)
  if(req.url!=='/dav/paperday-sync-v1.json')return end(409)
  if(req.method==='GET')return raw?end(200,raw):end(404)
  if(raw?req.headers['if-match']!=='"'+version+'"':req.headers['if-none-match']!=='*')return end(412)
  req.setEncoding('utf8')
  raw=''
  for await(const data of req)raw+=data
  puts++;version++;end(201)
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 const url='http://127.0.0.1:'+server.address().port+'/dav/'
 const dir=fs.mkdtempSync(path.resolve('build/dav-'))
 const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 try{
 const p=await app.firstWindow(),errors=[]
 p.setDefaultTimeout(3200)
 p.on('pageerror',e=>{errors.push(e);console.log(e.message)})
 await p.waitForFunction(()=>!!window.paperDav)
 await p.evaluate(async()=>{
  db.tasks.unshift({g:0,text:'测试日程',s:0,recording:'private.webm',day:'2030-03-07',time:'10:00'})
  const id=crypto.randomUUID()
  const note={title:'测试',text:'图片笔记',color:1,rich:{type:'doc',content:[{type:'paragraph',content:[{type:'text',text:'图片笔记'}]},{type:'image',attrs:{id}}]}}
  await RichNote.importImages({notes:[note],images:{[id]:document.createElement('canvas').toDataURL()}})
  db.notes.unshift(note)
  save()
 })
 const apply='.dav-card .apply'
 async function open(){
  await p.evaluate(()=>showTools(true,true))
  await p.click('[title="WebDAV 同步"]')
  await p.waitForSelector(apply)
  await p.fill('[placeholder^=独立密码]',pass)
 }
 async function plan(){
  await p.click(apply)
  await p.waitForSelector('.dav-card .apply:text("确认同步")')
 }
 async function confirm(){
  if(await p.isVisible('[placeholder^=再次输入同步]'))await p.fill('[placeholder^=再次输入同步]',pass)
  await p.click(apply)
  await p.waitForSelector('.dav-card',{state:'detached'})
 }
 await open()
 await p.fill('.dav-card input[type=url]',url)
 await p.fill('.dav-card input[type=text]','demo')
 await p.fill('.dav-card input[type=password] >> nth=0','wrong')
 await p.click(apply)
 await p.waitForSelector('.dav-info:text("账号或应用密码错误")')
 await p.fill('.dav-card input[type=password] >> nth=0','test-only')
 await p.check('.dav-card input[type=checkbox]')
 await plan()
 assert.equal(puts,0)
 await p.locator('.dav-card').screenshot({path:'build/dav-preview.png',scale:'css'})
 await confirm()
 assert.equal(puts,1)
 assert.equal(JSON.parse(raw).format,box.format('sync'))
 for(const text of ['测试日程','图片笔记','private.webm','test-only',pass,'data:image'])assert(!raw.includes(text))
 const original=JSON.parse(await box.decrypt('sync',pass,JSON.parse(raw)))
 assert.equal(original.tasks.length,1)
 assert(!raw.includes('private.webm'))
 assert.equal(Object.keys(original.images).length,1)
 const first=await p.evaluate(()=>JSON.stringify(db))
 await p.evaluate(()=>{db={categories:baseCategories(),tasks:[{text:'第二台电脑',s:0,g:1}],notes:[]};save();go(0)})
 await open();await plan();await confirm()
 assert.deepEqual(await p.evaluate(()=>[db.tasks.length,db.notes.length]),[2,1])
 await p.evaluate(()=>{db.tasks[1].s=2;db.notes[0].title='远端修改';save()})
 await open();await plan();await confirm()
 await p.evaluate(s=>{db=JSON.parse(s);db.notes[0].title='本地修改';save();go(0)},first)
 await open();await plan()
 assert.match(await p.textContent('.dav-info'),/1 处冲突/)
 version++
 await p.click(apply)
 await p.waitForSelector('.dav-info:text("云端内容已变化")')
 await plan();await confirm()
 assert.deepEqual(await p.evaluate(()=>[db.tasks[0].s,db.notes.filter(n=>!n.demo).length]),[2,2])
 await open();await plan()
 assert.match(await p.textContent('.dav-info'),/上传 0 项 · 接收 0 项/)
 await confirm()
 await open()
 const orig=raw
 await p.fill('[placeholder^=独立密码]','wrong-password')
 await p.click(apply)
 await p.waitForSelector('.dav-info:text("同步密码错误")')
 assert.equal(raw,orig)
 await p.fill('[placeholder^=独立密码]',pass)
 raw=JSON.stringify(original)
 await p.click(apply)
 await p.waitForSelector('.dav-info:text("已拒绝")')
 raw=orig
 raw='invalid'
 await p.click(apply)
 await p.waitForSelector('.dav-info:text("格式错误")')
 assert.equal(raw,'invalid')
 raw=orig
 await plan()
 await p.evaluate(()=>{db.tasks[0].text='预览后修改';save()})
 await p.click(apply)
 await p.waitForSelector('.dav-info:text("本机内容发生变化")')
 assert.equal(raw,orig)
 await p.click('.dav-card button:text("清除登录信息")')
 await p.waitForFunction(async()=>!(await desktop.dav('config')).address)
 await p.fill('.dav-card input[type=text]','other')
 await p.fill('.dav-card input[type=password] >> nth=0','test-only')
 raw=JSON.stringify(original)
 const before=raw
 await plan()
 assert.equal(raw,before)
 assert.match(await p.textContent('.dav-info'),/旧明文/)
 await confirm()
 assert.equal(JSON.parse(raw).format,box.format('sync'))
 assert.deepEqual(errors,[])
 console.log('PASS DAV authentication, preview, create, merge, updates, conflicting edits, 412, idempotence and forget')
 }catch(e){console.error(await app.firstWindow().then(p=>p.locator('.dav-info').allTextContents()));throw e}
 finally{server.close();await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{});await app.close()}
})().catch(e=>{console.error(e);process.exitCode=1})
