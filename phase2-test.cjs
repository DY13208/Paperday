const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),http=require('http'),assert=require('node:assert/strict')
const calls=[],errors=[]
let scenario=''
const server=http.createServer(async(req,res)=>{
 let raw='';req.setEncoding('utf8')
 for await(const chunk of req)raw+=chunk
 const body=JSON.parse(raw),[sys,user]=body.messages
 calls.push(body)
 if(scenario==='reject'){res.writeHead(400);res.end();return}
 if(scenario==='wait'){res.on('close',()=>{scenario='cancelled'});return}
 let reply='已整理的文字'
 if(sys.content.includes('子任务'))reply={tasks:['已有步骤','梳理本周里程碑','核对交付时间','整理进度并同步给团队']}
 if(sys.content.includes('识别截图'))reply={tasks:[{text:'预约会议室',day:'2038-08-06',time:'09:30'},{text:'准备演示文档'}]}
 if(sys.content.includes('从便签'))reply={tasks:[{text:'准备相机'},{text:'带好野餐垫'}]}
 if(sys.content.includes('会议原文回答'))reply={answer:'团队约定在周五前交付设计稿。',quotes:['周五前交付设计稿','这条引用不存在']}
 if(sys.content.includes('翻译便签'))reply='A day at the lake'
 res.setHeader('Content-Type','application/json')
 res.end(JSON.stringify({choices:[{message:{content:typeof reply==='string'?reply:JSON.stringify(reply)}}]}))
})
;(async()=>{
 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 const dir=fs.mkdtempSync(path.resolve('build/assistant-'))
 const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 try{
 const p=await app.firstWindow()
 p.setDefaultTimeout(4800)
 p.on('pageerror',e=>{errors.push(e);console.log(e.message)})
 const click=t=>p.locator('[title="'+t+'"]:visible').first().click()
 const ai=t=>p.locator('.helper-panel [title="'+t+'"]').first().click()
 const shot=async n=>{await p.mouse.move(0,0);await p.waitForTimeout(350);await p.screenshot({path:'build/phase2-'+n+'.png',scale:'css'})}
 await p.waitForSelector('.task-unit')
 await p.evaluate(port=>{
  localStorage.setItem('meeting-model-v1',JSON.stringify({provider:'Ollama',model:'local-test',base:'http://127.0.0.1:'+port+'/v1'}))
  db.tasks=[{text:'安排下周项目计划',g:0,s:0,subtasks:[{text:'已有步骤',done:true}]}]
  save();render()
 },server.address().port)
 await click('更多操作');await click('AI 拆解任务')
 assert.equal(calls.length,0)
 await ai('生成子任务');await p.waitForSelector('.helper-task')
 await shot('split')
 assert.equal(await p.locator('.helper-task').count(),3)
 await p.locator('.helper-task input[type=checkbox]').last().uncheck()
 await ai('确认追加')
 assert.deepEqual(await p.evaluate(()=>db.tasks[0].subtasks.map(t=>t.done)),[true,false,false])
 await p.click('#toast button');assert.equal(await p.evaluate(()=>db.tasks[0].subtasks.length),1)
 await p.click('nav [data-tab="3"]');await click('周末去湖边')
 await click('AI 便签助手');await shot('note')
 await ai('润色');await p.click('.helper-main')
 await p.waitForSelector('[aria-label="生成结果"]');await ai('返回')
 await ai('总结');await p.click('.helper-main')
 await p.waitForSelector('[aria-label="生成结果"]');await ai('返回')
 await ai('翻译');await p.click('.helper-main')
 await p.waitForSelector('[aria-label="生成结果"]')
 await ai('另存便签')
 assert(await p.evaluate(()=>db.notes[0].text==='A day at the lake'&&db.notes[1].title==='周末去湖边'))
 await click('全部便签');await click('周末去湖边');await click('AI 便签助手');await ai('提取待办');await p.click('.helper-main')
 await ai('确认添加');assert.equal(await p.evaluate(()=>db.tasks.length),3)
 await p.evaluate(src=>{
  const d=new DataTransfer()
  d.items.add(new File([Uint8Array.from(atob(src),c=>c.charCodeAt(0))],'note.png',{type:'image/png'}))
  document.querySelector('#composer textarea').dispatchEvent(new ClipboardEvent('paste',{clipboardData:d,bubbles:true,cancelable:true}))
 },fs.readFileSync('build/phase2-note.png').toString('base64'))
 await p.waitForSelector('.helper-preview img')
 assert.equal(calls.length,5)
 scenario='reject'
 await ai('识别截图')
 await p.waitForFunction(()=>document.querySelector('.helper-status').textContent.includes('图片请求被拒绝'),null,{timeout:3500})
 scenario='wait'
 await ai('识别截图')
 for(let i=0;i<30&&calls.length<7;i++)await p.waitForTimeout(50)
 await ai('停止生成')
 for(let i=0;i<30&&scenario!=='cancelled';i++)await p.waitForTimeout(50)
 assert.equal(scenario,'cancelled')
 assert.equal(await p.evaluate(()=>db.tasks.length),3)
 scenario=''
 await ai('识别截图');await p.waitForSelector('.helper-task')
 assert(calls.at(-1).messages[1].content[1].image_url.url.startsWith('data:image/png;base64,'))
 await shot('screen')
 await p.click('.helper-categories [title="学习"]')
 await p.locator('.helper-task textarea').first().fill('预约二楼会议室')
 await ai('确认添加')
 assert(await p.evaluate(()=>db.tasks[0].g===2&&db.tasks[0].text==='预约二楼会议室'&&db.tasks[0].day==='2038-08-06'&&db.tasks[0].time==='09:30'))
 await p.evaluate(async()=>{
  setTheme(true)
  const last=new Date();last.setDate(last.getDate()-(last.getDay()+6)%7-2)
  db.tasks.push({text:'上周确认预算',completedAt:last.getTime(),s:2,g:0})
  save()
  await meeting.searchRecords()
  await new Promise(resolve=>{
   const req=indexedDB.open('paperday-meetings',1)
   req.onsuccess=()=>{
    const tx=req.result.transaction(['sessions','chunks'],'readwrite')
    const audio=new Blob([new Uint8Array(100)],{type:'audio/webm'})
    const m={id:'a',name:'项目会议',kind:'voice',type:audio.type,transcript:'沟通结论：周五前交付设计稿。',duration:3000,created:Date.now(),size:100,complete:true}
    tx.objectStore('sessions').put(m,'a');tx.objectStore('chunks').put(audio,['a',0])
    tx.oncomplete=resolve
   }
  })
 })
 await click('今日工作台');await click('周报');await click('上周')
 assert.match(await p.inputValue('.work-text'),/上周确认预算/)
 await click('本周');assert.doesNotMatch(await p.inputValue('.work-text'),/上周确认预算/)
 await click('关闭工作台')
 await p.evaluate(()=>meeting.open('a'))
 await click('会议问答')
 await p.fill('.helper-question','设计稿什么时候交付？')
 await ai('发送问题');await p.waitForSelector('blockquote')
 assert.equal(await p.locator('blockquote').count(),1)
 await shot('ask')
 await ai('追问');await p.fill('.helper-question','负责人是谁？')
 await ai('发送问题');await p.waitForSelector('blockquote')
 assert.match(calls.at(-1).messages[1].content,/上一轮回答/)
 assert.equal(errors.length,0)
 console.log('PASS task split, dedupe, undo, polish, digest, translation, notes, extraction, screenshot, last week, Q&A and quote checking')
 }finally{
 server.close()
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{})
 await app.close()
 }
})().catch(e=>{console.error(e.stack.slice(0,680));process.exitCode=1})
