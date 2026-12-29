const {_electron}=require('playwright-core'),fs=require('fs'),path=require('path'),assert=require('node:assert/strict')
// Fixture: https://github.com/k2-fsa/sherpa-onnx/releases/download/speaker-segmentation-models/0-four-speakers-zh.wav
;(async()=>{
 const dir=fs.mkdtempSync(path.resolve('build/speaker-test-'))
 const app=await _electron.launch({executablePath:path.resolve('dist/Paperday/Paperday.exe'),args:['--user-data-dir='+dir]})
 try{
 const p=await app.firstWindow()
 p.on('pageerror',e=>console.error(e.message))
 p.setDefaultTimeout(8000)
 const click=name=>p.getByRole('button',{name,exact:true}).first().click()
 await p.waitForSelector('form textarea')
 await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows()[0].setSize(495,815))
 await p.click('form textarea');await click('记录')
 await p.waitForSelector('text=还没有录制内容',{state:'attached'})
 await p.evaluate(wav=>new Promise((resolve,reject)=>{
  const req=indexedDB.open('paperday-meetings',1)
  req.onsuccess=()=>{
   const tx=req.result.transaction(['sessions','chunks'],'readwrite')
   const blob=new Blob([Uint8Array.from(atob(wav),s=>s.charCodeAt(0))],{type:'audio/wav'})
   tx.objectStore('sessions').put({id:'a',name:'四人对话',kind:'voice',created:Date.now(),complete:true,duration:56860,size:blob.size,type:blob.type},'a')
   tx.objectStore('chunks').put(blob,['a',0])
   tx.oncomplete=()=>resolve();tx.onerror=()=>reject(tx.error)
  }
 }),fs.readFileSync('build/0-four-speakers-zh.wav').toString('base64'))
 await click('录音');await click('记录');await click('四人对话');await click('本机转写')
 await p.waitForSelector('.speaker-tag',{state:'attached',timeout:90000})
 await click('转写原文')
 const tags=p.locator('.speaker-tag')
 const labels=await tags.allTextContents()
 console.log(await p.locator(".minute-turn").allTextContents());assert.equal(new Set(labels).size,4)
 await p.screenshot({path:'build/four-speakers.png',scale:'css'})
 await tags.first().click()
 await p.fill('.speaker-name','小王');await p.press('.speaker-name','Enter')
 await click('返回记录');await click('四人对话');await click('转写原文')
 assert.deepEqual(await tags.allTextContents(),labels.map(x=>x===labels[0]?'小王':x))
 console.log('PASS four speakers and saved rename')
 }finally{await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{});await app.close()}
})().catch(e=>{console.error(e.message.slice(0,500));process.exitCode=1})
