const {_electron,chromium}=require('playwright-core'),path=require('path'),fs=require('fs'),assert=require('node:assert/strict')
const dir=fs.mkdtempSync(path.resolve('build/records-')),web=process.argv.includes('--web')
;(async()=>{
 const app=web?await chromium.launch({channel:'msedge'}):await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 try{
 const p=web?await app.newPage({viewport:{width:375,height:450}}):await app.firstWindow()
 p.setDefaultTimeout(3200);const errors=[];p.on('pageerror',e=>{console.log(e.message);errors.push(e.message)})
 if(web)await p.goto(require('url').pathToFileURL(path.resolve('dist/Paperday.html')).href)
 const click=name=>(console.log(name),p.getByRole('button',{name,exact:true}).first().click())
 const shot=async n=>{await p.waitForTimeout(350);await p.screenshot({path:'build/'+n+(web?'-web':'')+'.png',scale:'css'})}
 await p.waitForSelector('#composer textarea')
 await p.evaluate(()=>{
  const media=navigator.mediaDevices
  const fake=async opt=>{
   const stream=new MediaStream()
   if(opt.audio){
    const ctx=new AudioContext(),dest=ctx.createMediaStreamDestination(),osc=ctx.createOscillator(),amp=ctx.createGain()
    osc.connect(amp);amp.connect(dest);amp.gain.value=.09;osc.start();stream.addTrack(dest.stream.getAudioTracks()[0])
    window.fakeCtx=ctx
   }
   if(opt.video){
    const canvas=document.createElement('canvas');canvas.width=640;canvas.height=360;const ctx=canvas.getContext('2d')
    const timer=setInterval(()=>{ctx.fillStyle='#203151';ctx.fillRect(0,0,640,360);ctx.fillStyle='#fff';ctx.font='30px sans-serif';ctx.fillText('Paperday  ·  '+new Date().toLocaleTimeString(),140,166)},80)
    stream.addTrack(canvas.captureStream(10).getVideoTracks()[0])
   }
   return stream
  }
  media.getUserMedia=fake
  window.fakeDisplay=()=>media.getDisplayMedia=fake
 })
 await p.fill('form textarea','周一项目例会');await shot('record-tabs')
 await click('选择待办日期')
 await p.click('.pick-day [data-day$="-17"]')
 await p.waitForSelector('.task-schedule span')
 await shot('chosen-date')
 await click('选择待办日期');await click('取消日期')
 await p.waitForSelector('.task-schedule span',{state:'detached'})
 await click('录音');await shot('record-ready')
 await click('开始录音');await p.waitForSelector('.live-card')
 await p.waitForTimeout(2100);await shot('record-live')
 const collapse=async()=>{
  const waiting=web?null:app.waitForEvent('window',{timeout:4000})
  await click('收起录制')
  const mini=web?p:await waiting
  mini.setDefaultTimeout(4000)
  await mini.waitForSelector('[title="暂停录制"]:visible')
  if(!web){
   await mini.screenshot({path:'build/record-mini.png',scale:'css'})
   assert(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().some(w=>w.getTitle().includes('录制控制')&&w.isAlwaysOnTop()&&w.isContentProtected())))
  }
  return mini
 }
 const mini=await collapse()
 await p.waitForFunction(()=>document.body.classList.contains('folded'))
 assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.getTitle().includes('纸间')).getBounds().width),108)
 await mini.click('[title="暂停录制"]:visible')
 await mini.waitForSelector('[title="继续录制"]:visible')
 await mini.click('[title="继续录制"]:visible')
 await mini.click('[title="展开录制"]:visible')
 await p.waitForSelector('.live-card')
 await p.waitForFunction(()=>!document.body.classList.contains('folded'))
 assert.equal(await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().find(w=>w.getTitle().includes('纸间')).getBounds().width),496)
 await click('暂停录制');await click('继续录制');await click('结束录制')
 await p.waitForSelector('#record-status .grow:has(svg)');await shot('record-result')
 await p.click('#record-status .grow')
 await p.waitForSelector(web?'audio':'.voice-play')
 await p.evaluate(async()=>{const a=document.querySelector('audio');a.muted=true;await a.play();a.pause()})
 await p.fill('.meeting-tasks','整理项目进度\n周五前交付设计稿');await click('返回记录');await p.locator('.record-row').first().click();assert.equal(await p.inputValue('.meeting-tasks'),'整理项目进度\n周五前交付设计稿');await shot('record-review')
 await click('添加到待办');assert.equal(await p.locator('.replay-task').count(),2)
 assert.equal(await p.inputValue('form textarea'),'周一项目例会')
 await p.click('form textarea');await click('视频');await shot('record-video')
 if(!web){
  await app.evaluate(({desktopCapturer})=>{desktopCapturer.getSources=async()=>[{id:'window:123:1',name:'模拟会议',thumbnail:{toDataURL:()=>''}}]})
  await click('开始视频录制')
  await p.waitForSelector('.source');await click('取消')
 }
 await p.evaluate(()=>window.fakeDisplay())
 await p.evaluate(()=>{window.processMeeting=async({media,update})=>{
  if(!media.size)throw Error()
  update('测试整理进度',58)
  await new Promise(resolve=>setTimeout(resolve,300))
  return ['测试草稿']
 }})
 await click('开始视频录制');if(!web)await p.click('.source');await p.waitForSelector('.live-preview');await p.waitForTimeout(800);await shot('record-screen')
 const videoMini=await collapse();await videoMini.click('[title="结束录制"]:visible');await p.waitForSelector('#record-status .grow:has(svg)')
 await p.click('#record-status .grow');await p.waitForSelector('video.playback');assert.equal(await p.inputValue('.meeting-tasks'),'测试草稿')
 await p.evaluate(async()=>{const v=document.querySelector('video.playback');v.muted=true;await v.play();v.pause()})
 await click('视频');await click('摄像头');await click('开始视频录制');await p.waitForSelector('.live-preview')
 await click('放弃录制');await click('放弃录制');await p.waitForFunction(()=>!meeting.busy())
 await p.reload();await p.click('.replay-task');await p.waitForSelector(web?'audio':'.voice-play')
 await click('返回记录');await p.waitForSelector('.record-row')
 assert.equal(await p.locator('.record-row').count(),2)
 await p.locator('.record-row').last().click();await click('删除录制');await click('删除录制')
 await p.waitForSelector('.record-row');assert.equal(await p.locator('.record-row').count(),1)
 assert.deepEqual(errors,[]);console.log('Recording passed')
 }catch(e){console.error(e.message.slice(0,900));process.exitCode=1}finally{if(!web)await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{});await app.close().catch(()=>{})}
})()


