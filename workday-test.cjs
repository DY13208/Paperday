const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict'),http=require('http')
const dir=fs.mkdtempSync(path.resolve('build/workday-'))
let app,p
const errors=[],requests=[]
const server=http.createServer(async(req,res)=>{
 let raw=''
 req.setEncoding('utf8')
 for await(const s of req)raw+=s
 const body=JSON.parse(raw)
 requests.push(body)
 res.setHeader('Content-Type','application/json')
 res.end(JSON.stringify({choices:[{message:{content:'工作进展：已完成拍摄方案。'}}]}))
})
async function start(){
 app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 p=await app.firstWindow();p.setDefaultTimeout(3800)
 p.on('pageerror',e=>{console.log(e.message);errors.push(e)})
 await p.waitForSelector('.today-strip')
}
async function stop(){
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{})
 await app.close()
}
const click=t=>p.locator('[title="'+t+'"]:visible').first().click()
const shot=async n=>{await p.mouse.move(0,0);await p.waitForTimeout(350);await p.screenshot({path:'build/work-'+n+'.png',scale:'css'})}
;(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 try{
 await start()
 await p.evaluate(async port=>{
  localStorage.setItem('meeting-model-v1',JSON.stringify({provider:'Ollama',model:'local-test',base:'http://127.0.0.1:'+port+'/v1'}))
  const today=dayKey(new Date()),y=localDay(today)
  y.setDate(y.getDate()-1)
  db.tasks=[{text:'确认产品页面配色',g:0,s:0,day:today},{text:'整理访谈中的用户反馈',g:0,s:0,day:today},{text:'给阳台的绿植浇水',g:1,s:0,day:dayKey(y)},{text:'拍摄方案',s:0,g:0,day:today},{text:'旧任务',s:2,g:0}]
  changeStatus(db.tasks[3],2)
  db.notes=[{title:'灵感',text:'私人笔记',color:0,updatedAt:Date.now()}]
  save();render()
  await meeting.searchRecords()
  await new Promise(resolve=>{
   const req=indexedDB.open('paperday-meetings',1)
   req.onsuccess=()=>{
    const tx=req.result.transaction('sessions','readwrite')
    tx.objectStore('sessions').put({id:'a',created:Date.now(),name:'产品设计评审',summary:'确定上线计划',transcript:'私密原文'},'a')
    tx.oncomplete=resolve
   }
  })
 },server.address().port)
 await shot('home')
 await click('今日工作台');await p.waitForSelector('.work-record')
 await click('专注于确认产品页面配色');await shot('today')
 await click('开始专注');await click('暂停')
 const left=await p.textContent('.focus-clock')
 await stop();await start()
 await click('今日工作台')
 assert.equal(await p.textContent('.focus-clock'),left)
 await click('继续');await click('收起为桌宠')
 await p.waitForSelector('.folded .pet[data-mood=focus] .focus-badge')
 await shot('pet')
 await p.evaluate(()=>desktop.control('expand'))
 await p.waitForSelector('.today-strip')
 await stop()
 await start()
 await p.evaluate(()=>{
  const state=JSON.parse(localStorage.getItem('paperday-focus-v1'))
  state.run.since=Date.now()-state.run.rest-500
  localStorage.setItem('paperday-focus-v1',JSON.stringify(state))
 })
 await p.reload();await p.waitForSelector('.today-strip')
 assert.match(await p.innerText('.today-strip'),/25 分钟/)
 await click('今日工作台');await p.waitForSelector('.work-record')
 await click('日报')
 const value=()=>p.inputValue('.work-text')
 assert.match(await value(),/拍摄方案/);assert.doesNotMatch(await value(),/旧任务|私人笔记|确定上线计划/)
 await p.locator('.work-checks input').last().check()
 await shot('report')
 await click('AI 整理')
 await p.waitForFunction(()=>document.querySelector('.work-text').value.startsWith('工作进展'),null,{timeout:3500})
 assert.match(requests[0].messages[0].content,/日报/)
 assert.match(requests[0].messages[1].content,/确定上线计划/)
 assert.doesNotMatch(requests[0].messages[1].content,/私密原文|私人笔记/)
 await click('周报');await p.locator('.work-checks input').first().check()
 await click('AI 整理')
 await p.waitForFunction(()=>document.querySelector('.work-text').value.startsWith('工作进展'),null,{timeout:3500})
 assert.match(requests[1].messages[0].content,/周报/)
 assert.match(requests[1].messages[1].content,/私人笔记/)
 await click('存为便签')
 await p.waitForSelector('.ProseMirror')
 assert.match(await p.innerText('.ProseMirror'),/工作进展/)
 assert.equal(errors.length,0)
 console.log('PASS workday, focus pause and restart, pet, simulated expiry, report prompts and opt-in data, save as note')
 }finally{server.close();if(app)await stop()}
})().catch(e=>{console.error(e.stack.slice(0,700));process.exitCode=1})
