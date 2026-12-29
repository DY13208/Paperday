const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
if(!fs.existsSync('build/meeting-sample.wav'))require('child_process').execFileSync('powershell.exe',['-NoProfile','-Command',`Add-Type -AssemblyName System.Speech; $s=New-Object System.Speech.Synthesis.SpeechSynthesizer; $s.SelectVoice('Microsoft Huihui Desktop'); $s.SetOutputToWaveFile("$PWD/build/meeting-sample.wav"); $s.Speak('请小王明天下午三点之前提交项目报告。小李负责整理会议记录。'); $s.Dispose()`])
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
 await p.click('form textarea')
 await click('录音')
 await p.check('.ai-auto input')
 await click('开始录音')
 await p.waitForSelector('.live-card')
 await p.waitForTimeout(8800)
 await click('结束录制')
 await p.waitForSelector('#record-status button.grow')
 console.log(await p.innerText('#record-status'))
 await p.click('#record-status button.grow')
 await p.waitForSelector('.ai-box')
 const text=await p.inputValue('.meeting-tasks')
 console.log('transcript',await p.textContent('.ai-transcript'),'tasks',text)
 assert(text.includes('报告'))
 await click('转写原文');await click('待办草稿');await p.waitForTimeout(380)
 await p.screenshot({path:'build/offline-meeting.png',scale:'css'})
 await p.evaluate(()=>document.querySelector('audio').muted=true)
 await click('播放录音');await p.waitForTimeout(220);await click('暂停播放')
 await click('播放速度')
 assert.equal(await p.evaluate(()=>document.querySelector('audio').playbackRate),1.25)
 await p.evaluate(()=>{const bar=document.querySelector('.voice-track input');bar.value=3500;bar.dispatchEvent(new Event('input'))})
 await p.waitForTimeout(400)
 console.log('seek result',await p.evaluate(()=>document.querySelector('audio').currentTime))
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(370,390))
 await p.evaluate(()=>(document.body.classList.add('night'),document.querySelector('main').classList.add('light')))
 await p.waitForTimeout(300)
 await p.screenshot({path:'build/ai-night-review.png',scale:'css'})
 await click('AI 整理')
 await p.waitForTimeout(250)
 await p.screenshot({path:'build/ai-night-settings.png',scale:'css'})
 await click('关闭设置')
 await p.evaluate(()=>(document.body.classList.remove('night'),document.querySelector('main').classList.remove('light')))
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(496,688))
 await p.waitForTimeout(300)
 const server=require('http').createServer((req,res)=>{
  let body=''
  req.on('data',c=>body+=c)
  req.on('end',()=>{
   if(req.url==='/v1/models')return res.end(JSON.stringify({data:[{id:'test-model'},{id:'another-model'}]}))
   const payload=JSON.parse(body)
   assert.equal(payload.model,'another-model');assert(payload.messages[1].content.includes('项目报告'))
   res.end(JSON.stringify({choices:[{message:{content:JSON.stringify({summary:'测试摘要',tasks:['测试待办']})}}]}))
  })
 })
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve))
 try{
 await click('AI 整理')
 await p.screenshot({path:'build/ai-default.png',scale:'css'});await click('供应商');await p.getByRole('option',{name:'自定义 · OpenAI 兼容',exact:true}).click()
 await p.fill('[aria-label="接口地址"]','http://127.0.0.1:'+server.address().port+'/v1')
 await click('读取模型')
 await click('可用模型')
 await p.screenshot({path:'build/model-list.png',scale:'css'})
 await p.getByRole('option',{name:'another-model',exact:true}).click()
 await p.screenshot({path:'build/ai-settings.png',scale:'css'})
 await click('发送转写稿并整理')
 await p.waitForSelector('.ai-summary:visible')
 assert.equal(await p.inputValue('.meeting-tasks'),'测试待办')
 }finally{server.close()}
 await click('AI 整理');await click('发送转写稿并整理')
 await p.waitForSelector('.ai-feedback:has-text("连接失败")')
 assert.equal(await p.inputValue('.meeting-tasks'),'测试待办')
 console.log('Provider switch, mock response and offline recovery passed')

 await click('视频');await click('摄像头');await click('开始视频录制')
 await p.waitForSelector('.live-preview');await p.waitForTimeout(8800)
 await p.locator('.live-preview').screenshot({path:'build/camera-test.png'})
 await click('结束录制');await p.click('#record-status button.grow')
 const video=await p.inputValue('.meeting-tasks')
 console.log('video tasks',video);assert(video.includes('报告'));assert((await p.innerText('.ai-feedback')).includes('已保留本机候选'))
 }finally{await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{});await app.close()}
})().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1})





