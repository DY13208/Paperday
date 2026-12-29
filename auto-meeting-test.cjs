const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
if(!fs.existsSync('build/meeting-sample.wav'))require('child_process').execFileSync('powershell.exe',['-NoProfile','-Command',`Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SelectVoice('Microsoft Huihui Desktop'); $s.SetOutputToWaveFile("$PWD/build/meeting-sample.wav"); $s.Speak('请小王明天下午三点之前提交项目报告。小李负责整理会议记录。'); $s.Dispose()`])
let calls=0
const server=require('http').createServer((req,res)=>{
 let body=''
 req.on('data',b=>body+=b)
 req.on('end',()=>{
  assert.equal(req.url,'/v1/chat/completions')
  assert.equal(req.headers.authorization,'Bearer fake-meeting-key')
  const {messages,model}=JSON.parse(body)
  assert.equal(model,'local-meeting')
  assert(messages[1].content.includes('项目报告'))
  calls++
  const result={title:'项目汇报与会议分工',conclusions:['项目报告需在明天下午三点前提交。','本次会议记录由小李负责整理。'],topics:[{title:'汇报安排',points:['小王提交项目报告，时间已确定。']},{title:'会议归档',points:['小李整理记录，未指定完成时间。']}],table:[['事项','负责人','截止时间'],['项目报告','小王','明天 15 点'],['会议记录','小李','未提及']],summary:'小王负责提交项目报告，小李负责整理会议记录。',tasks:['小王明天下午三点前提交项目报告','小李整理会议记录']}
  setTimeout(()=>res.end(JSON.stringify({choices:[{message:{content:JSON.stringify(result)}}]})),300)
 })
})
const dir=fs.mkdtempSync(path.resolve('build/ai-test-'))
;(async()=>{
 const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 try{
 const p=await app.firstWindow()
 p.setDefaultTimeout(12000)
 p.on('pageerror',e=>console.log('error',e.message))
 app.process().stderr.on('data',chunk=>console.log(String(chunk).slice(0,250)))
 const click=name=>p.getByRole('button',{name,exact:true}).first().click()
 await p.waitForSelector('form textarea')
 await p.evaluate(async wav=>{
  const ctx=new AudioContext()
  const audio=await ctx.decodeAudioData(Uint8Array.from(atob(wav),c=>c.charCodeAt(0)).buffer)
  navigator.mediaDevices.getUserMedia=async opts=>{
   await ctx.resume()
   const src=ctx.createBufferSource(),dest=ctx.createMediaStreamDestination()
   src.buffer=audio;src.connect(dest);src.start(ctx.currentTime+.4)
   const stream=dest.stream
   if(opts.video){
    const c=document.createElement('canvas');c.width=640;c.height=360
    const g=c.getContext('2d')
    const draw=()=>g.fillRect(0,0,c.width,c.height);draw();setInterval(draw,100)
    stream.addTrack(c.captureStream(10).getVideoTracks()[0])
   }
   return stream
  }
 },fs.readFileSync('build/meeting-sample.wav').toString('base64'))

 await new Promise(r=>server.listen(0,'127.0.0.1',r))
 await p.evaluate(async base=>{
  const config={provider:'自定义 · OpenAI 兼容',base,model:'local-meeting'}
  await desktop.meetingKey('save',config,'fake-meeting-key')
  localStorage.setItem('meeting-model-v1',JSON.stringify(config))
  navigator.mediaDevices.getDisplayMedia=()=>navigator.mediaDevices.getUserMedia({video:true})
 },'http://127.0.0.1:'+server.address().port+'/v1')
 await app.evaluate(({desktopCapturer})=>{desktopCapturer.getSources=async()=>[{id:'window:123:1',name:'模拟会议',thumbnail:{toDataURL:()=>''}}]})
 const count=()=>p.evaluate(()=>db.tasks.length)
 const n=await count()
 await p.click('form textarea');await click('录音')
 await p.waitForTimeout(300);await p.screenshot({path:'build/meeting-auto.png',scale:'css'})
 assert.equal(await p.getByRole('button',{name:'AI 整理',exact:true}).getAttribute('aria-pressed'),'true')
 await click('开始录音');await p.waitForSelector('.live-card')
 await p.waitForTimeout(8200);await click('结束录制')
 await p.waitForSelector('.meeting-brief:visible')
 await p.waitForTimeout(300)
 await p.screenshot({path:'build/meeting-confirm.png',scale:'css'})
 assert.equal(calls,1);assert.equal(await count(),n)
 assert((await p.inputValue('.meeting-tasks')).includes('小王明天'))
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(370,390))
 await p.waitForTimeout(250)
 await p.screenshot({path:'build/minutes-small.png',scale:'css'})
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(496,688))
 await p.waitForTimeout(250)
 await click('AI 总结')
 await p.waitForSelector('.minute-key')
 await p.screenshot({path:'build/minutes-report.png',scale:'css'})
 await click('总结图')
 await p.waitForSelector('.poster-scroll canvas')
 const png=await p.evaluate(()=>document.querySelector('.poster-scroll canvas').toDataURL())
 fs.writeFileSync('build/minutes-sample.png',Buffer.from(png.split(',')[1],'base64'))
 await app.evaluate(({dialog},target)=>{dialog.showSaveDialog=async()=>({canceled:false,filePath:target})},path.resolve('build/minutes-export.png'))
 await click('保存 PNG')
 await p.waitForSelector('.minute-preview small:has-text("已保存 PNG")')
 assert(fs.readFileSync('build/minutes-sample.png').equals(fs.readFileSync('build/minutes-export.png')))
 await click('关闭总结图')
 await click('转写原文')
 await p.screenshot({path:'build/minutes-transcript.png',scale:'css'})
 await p.evaluate(()=>document.querySelector('audio').muted=true)
 await p.locator('.minute-stamp').last().click()
 assert(await p.evaluate(()=>document.querySelector('audio').currentTime>0))
 await click('待办草稿')
 await click('确认添加');assert.equal(await count(),n+2)
 await p.click('form textarea');await click('视频')
 await p.locator('.rec-options input').first().uncheck()
 await click('开始视频录制');await p.click('.source')
 await p.waitForSelector('.live-preview');await p.waitForTimeout(8200)
 await click('结束录制');await p.waitForSelector('.meeting-brief:visible')
 assert.equal(calls,2);assert.equal(await count(),n+2)
 console.log('PASS voice, screen, encrypted credential, no tasks before confirmation')
 await click('录音');await click('仅保存')
 await click('开始录音');await p.waitForSelector('.live-card');await p.waitForTimeout(1300)
 await click('结束录制');await p.waitForSelector('#record-status button.grow')
 assert.equal(calls,2)
 console.log('PASS save only')
 }finally{server.close();await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{});await app.close()}
})().catch(e=>{console.error(e.message.slice(0,600));process.exitCode=1})

