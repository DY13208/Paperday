const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
const dir=fs.mkdtempSync(path.resolve('build/real-screen-'))
;(async()=>{
 const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 try{
 const p=await app.firstWindow()
 p.setDefaultTimeout(6000)
 const d=await app.evaluate(async({BrowserWindow,screen})=>{
  const owner=BrowserWindow.getAllWindows()[0],display=screen.getPrimaryDisplay(),b=display.bounds
  global.owner=owner
  const backdrop=global.backdrop=new BrowserWindow({...b,frame:false,skipTaskbar:true,backgroundColor:'#14675c',alwaysOnTop:true,webPreferences:{backgroundThrottling:false}})
  await backdrop.loadURL('data:text/html;charset=utf-8,'+encodeURIComponent('<body style="background:#14675c;color:white;font:32px monospace;margin:0"><div style="padding:40px">Paperday / Screen test<br><span></span></div><script>setInterval(()=>{document.querySelector("span").textContent=(performance.now()/1000).toFixed(1)+" s";document.body.style.background=Math.floor(performance.now()/500)%2?"#14675c":"#263d7f"},80)</script>'))
  backdrop.setFullScreen(true)
  owner.setPosition(b.x+b.width-owner.getBounds().width-10,b.y+10);owner.setAlwaysOnTop(true,'screen-saver');owner.focus()
  return {...b,id:String(display.id)}
 })
 const click=name=>p.getByRole('button',{name,exact:true}).first().click()
 await p.click('form textarea');await click('视频')
 await p.locator('.rec-options input').first().uncheck()
 assert.equal(await p.locator('.rec-options input:checked').count(),0)
 await click('开始视频录制')
 await p.click('.source[data-display-id="'+d.id+'"]')
 await p.waitForSelector('.live-preview').catch(async e=>{throw Error('live preview: '+await p.innerText('.record-error'))})
 console.log('real screen recording started')
 const waiting=app.waitForEvent('window',{timeout:5500})
 await click('最小化')
 const mini=await waiting;mini.setDefaultTimeout(4000)
 await mini.waitForSelector('#stop')
 const info=await app.evaluate(({BrowserWindow,screen})=>{
  const w=global.bar=BrowserWindow.getAllWindows().find(w=>w.getTitle().includes('录制控制'))
  const b=screen.getPrimaryDisplay().bounds
  w.setPosition(b.x+60,b.y+200)
  return [owner.isMinimized(),w.isContentProtected(),w.isVisible()]
 })
 console.log('minimized, protected, visible',info)
 assert(info.every(Boolean))
 const wait=ms=>new Promise(r=>setTimeout(r,ms))
 await wait(4100)
 console.log('protected until',await mini.innerText('time'))
 await app.evaluate(()=>{if(!owner.isMinimized())throw Error('restored');bar.setContentProtection(false)})
 await wait(2200)
 console.log('control until',await mini.innerText('time'))
 await app.evaluate(()=>bar.setContentProtection(true))
 await wait(2800)
 assert(await app.evaluate(()=>owner.isMinimized()&&bar.isVisible()))
 await mini.click('#stop')
 await p.waitForSelector('#record-status .grow:has(svg)',{state:'attached'})
 await app.evaluate(()=>{owner.restore();owner.focus()})
 await p.click('#record-status .grow')
 await p.waitForSelector('video.playback')
 const data=await p.evaluate(async d=>{
  const v=document.querySelector('video.playback'),c=document.createElement('canvas'),ctx=c.getContext('2d',{willReadFrequently:true})
  v.muted=true
  const rows=[],images={}
  await v.play()
  c.width=246;c.height=52
  return new Promise((resolve,reject)=>{
   const t=setTimeout(()=>reject(Error('decode timeout')),18000)
   function sample(_,m){
    const x=v.videoWidth/d.width,y=v.videoHeight/d.height
    ctx.drawImage(v,60*x,200*y,246*x,52*y,0,0,246,52)
    const a=ctx.getImageData(0,0,246,52).data
    let red=0,white=0,green=0,blue=0
    for(let i=0;i<a.length;i+=4){
     if(a[i]>160&&a[i+1]<135)red++
     if(a[i]>190&&a[i+1]>190)white++
     if(a[i]<70&&a[i+1]>85)green++
     if(a[i]<70&&a[i+2]>110)blue++
    }
    const time=m.mediaTime
    rows.push([time,red,white,green,blue])
    if(time>1.5&&time<3&&!images.protected)images.protected=c.toDataURL()
    if(red>300&&white>3000&&!images.control)images.control=c.toDataURL()
    v.requestVideoFrameCallback(sample)
   }
   v.requestVideoFrameCallback(sample)
   v.onended=()=>{clearTimeout(t);resolve({rows,images})}
  })
 },d)
 for(const [key,url] of Object.entries(data.images))fs.writeFileSync('build/actual-'+key+'.png',Buffer.from(url.split(',')[1],'base64'))
 fs.writeFileSync('build/screen-analysis.json',JSON.stringify(data.rows))
 console.log('frames',data.rows.length,'seconds',data.rows.at(-1)?.[0])
 console.log(data.rows.filter((r,i,a)=>i===0||Math.floor(a[i-1][0]*2)!==Math.floor(r[0]*2)).map(r=>r.map(v=>Math.round(v*10)/10).join(' ')).join('\n'))
 assert(data.rows.at(-1)[0]>8)
 assert(data.rows.some(([t,r,w])=>r>300&&w>3000))
 for(const rows of [data.rows.filter(([t])=>t>=1&&t<3.8),data.rows.filter(([t])=>t>=7.5)]){
  assert(rows.length>4&&rows.every(([,r,w,g,b])=>r<100&&w<200&&g+b>12000))
  assert(rows.some(r=>r[3]>12000)&&rows.some(r=>r[4]>12000))
 }
 console.log('PASS')
 }finally{
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{})
 await app.close().catch(()=>{})
 fs.rmSync(dir,{recursive:true,force:true,maxRetries:3})
 }
})().catch(e=>{console.error(e.message.slice(0,400),e.stack.split('\n').slice(-2));process.exitCode=1})
