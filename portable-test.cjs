const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const root=fs.mkdtempSync(path.resolve('build/portable-')),file=path.join(root,'example.paperday')
const password='independent-test-密碼'
let app,p
const errors=[]
async function start(name){
 app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+path.join(root,name)]})
 p=await app.firstWindow()
 p.on('pageerror',e=>{errors.push(e);console.log(e.message)})
 p.setDefaultTimeout(4500)
 await p.waitForFunction(()=>!!window.portableBackup)
}
async function stop(){
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{})
 await app.close()
}
;(async()=>{
 await start('one')
 await app.evaluate(({dialog},file)=>{dialog.showSaveDialog=async()=>({filePath:file,canceled:false})},file)
 await p.evaluate(async()=>{
  db.tasks=[{g:0,text:'示例私密日程',s:0}]
  const id=crypto.randomUUID(),note={title:'私密图片',text:'图片',color:0,rich:{type:'doc',content:[{type:'image',attrs:{id}}]}}
  await RichNote.importImages({notes:[note],images:{[id]:document.createElement('canvas').toDataURL()}})
  db.notes=[note]
  save()
  showTools(true,true)
 })
 await p.click('[title="导出加密备份"]')
 await p.waitForSelector('.portable-card')
 await p.locator('.portable-card').screenshot({path:'build/portable-preview.png',scale:'css'})
 await p.fill('.portable-card input:first-of-type',password)
 await p.fill('.portable-card input:last-of-type','mismatched')
 const submit='.portable-card .apply'
 await p.click(submit)
 await p.waitForSelector('.portable-card :text("两次输入")')
 assert(!fs.existsSync(file))
 await p.fill('.portable-card input:last-of-type',password)
 await p.click(submit)
 await p.waitForSelector('.portable-card',{state:'detached'})
 const raw=fs.readFileSync(file,'utf8')
 for(const word of ['示例私密日程','私密图片',password,'data:image'])assert(!raw.includes(word))
 const box=require('./app/portable.cjs')
 await assert.rejects(box.decrypt('sync',password,JSON.parse(raw)))
 await stop()
 await start('two')
 const before=await p.evaluate(()=>db.tasks.length)
 await p.setInputFiles('#file',file)
 await p.fill('.portable-card input','incorrect-pass')
 await p.click(submit)
 await p.waitForSelector('.portable-card :text("密码错误")')
 assert.equal(before,await p.evaluate(()=>db.tasks.length))
 await p.fill('.portable-card input',password)
 await p.click(submit)
 await p.waitForSelector('.portable-card :text("确认合并")')
 assert.equal(before,await p.evaluate(()=>db.tasks.length))
 await p.click(submit)
 await p.waitForSelector('.portable-card',{state:'detached'})
 assert(await p.evaluate(async()=>db.tasks.some(t=>t.text==='示例私密日程')&&Object.keys(JSON.parse(await library.exportCopy()).images).length===1))
 const data=JSON.parse(raw)
 data.payload=(data.payload[0]==='B'?'A':'B')+data.payload.slice(1)
 const result=await p.evaluate(({password,raw})=>desktop.portable('open',{password,raw}),{password,raw:JSON.stringify(data)})
 assert(result.error)
 assert.deepEqual(errors,[])
 console.log('PASS encrypted file, separate profile recovery with image, wrong password, damaged file, preview, purpose separation')
})().catch(e=>{console.error(e);process.exitCode=1}).finally(stop)
