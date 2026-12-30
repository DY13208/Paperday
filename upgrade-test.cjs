const { _electron }=require('playwright-core'),fs=require('node:fs'),path=require('node:path')
const {execFileSync}=require('node:child_process'),assert=require('node:assert/strict')
const {verifyManifest}=require('./app/update-download.cjs')
const {inspect}=require('./app/updates.cjs')
const root=fs.mkdtempSync(path.resolve('build/upgrade-')),dir=path.join(root,'Paperday Test'),profile=path.join(root,'test profile'),exe=path.join(dir,'Paperday.exe')
const version=require('./app/package.json').version
const name='Paperday-'+version+'-Windows-x64-Setup.exe',manifest='Paperday-'+version+'-updates.json'
const raw=fs.readFileSync('dist/'+manifest,'utf8')
const checksums=JSON.parse(raw).checksums.trim().split('\n')
const base='https://github.com/DY13208/Paperday/releases/download/v'+version+'/'
const assets=checksums.map(line=>{
 const [hash,file]=line.split('  ')
 return {name:file,state:'uploaded',digest:'sha256:'+hash,size:fs.statSync('dist/'+file).size,browser_download_url:base+file}
})
assets.push({name:manifest,state:'uploaded',size:raw.length,browser_download_url:base+manifest})
const release={tag_name:'v'+version,assets,body:'自动下载、静默安装和重启升级。'}
const wait=ms=>new Promise(r=>setTimeout(r,ms))
async function until(test){
 for(let i=0;i<120;i++){if(test())return;await wait(500)}
 throw Error('Timed out waiting for upgraded application')
}
const windows=(stop=false)=>execFileSync('pwsh',['-NoProfile','-Command',
 '$apps=Get-CimInstance Win32_Process -Filter "Name=\'Paperday.exe\'" |Where-Object {$_.ExecutablePath -eq $env:TEST_EXE -and $_.CommandLine.Contains($env:TEST_PROFILE) -and $_.CommandLine -notmatch "--type="};$apps |ForEach-Object {Write-Output $_.ProcessId;'+(stop?'Stop-Process -Id $_.ProcessId':'')+'}'],{env:{...process.env,TEST_EXE:exe,TEST_PROFILE:profile},windowsHide:true}).toString().trim()
;(async()=>{
 const item=inspect(release,'1.1.0','win32','x64')
 for(const [os,arch] of [['win32','x64'],['darwin','x64'],['darwin','arm64']])verifyManifest(raw,inspect(release,'1.1.0',os,arch))
 assert.throws(()=>verifyManifest(raw.replace('Setup','Other'),item))
 assert.throws(()=>verifyManifest(raw,{...item,hash:'0'.repeat(64)}))
 fs.cpSync('dist/Paperday',dir,{recursive:true})
 const packageFile=path.join(dir,'resources/app/package.json')
 fs.writeFileSync(packageFile,JSON.stringify({...require('./app/package.json'),version:'1.1.0'}))
 const app=await _electron.launch({executablePath:exe,args:['--user-data-dir='+profile]})
 const oldPid=app.process().pid
 let closed=false
 app.on('close',()=>closed=true)
 try{
  const p=await app.firstWindow()
  p.setDefaultTimeout(18000)
  p.on('pageerror',e=>console.log(e.message))
  await p.waitForFunction(()=>!!window.petLife)
  await p.evaluate(()=>{db.tasks.unshift({g:0,s:0,text:'保留资料验证'});save()})
  await app.evaluate((_,{release,base,manifest,raw,name,file})=>{
   const fs=process.getBuiltinModule('fs')
   global.fetch=async(url,opts)=>{
    if(String(url)==='https://api.github.com/repos/DY13208/Paperday/releases/latest')return Response.json(release)
    if(String(url)===base+manifest)return new Response(raw)
    if(String(url)!==base+name)throw Error('unexpected request')
    const stream=fs.createReadStream(file,{highWaterMark:1024*1024,signal:opts.signal})
    async function* parts(){for await(const c of stream){await new Promise(r=>setTimeout(r,14));yield c}}
    return new Response(parts())
   }
  },{release,base,manifest,raw,name,file:path.resolve('dist',name)})
  const open=async()=>{await p.click('[title=工具菜单]');await p.click('#menu [title=检查更新]')}
  const primary='.update-card .apply'
  await open()
  await p.waitForSelector(primary+':text("取消下载")')
  await p.click(primary)
  await p.waitForSelector('.update-card :text("已取消下载")')
  await p.click(primary)
  await p.waitForFunction(()=>document.querySelector('.update-card progress').position>.2)
  await p.locator('.update-card').screenshot({path:'build/update-progress.png',scale:'css'})
  await p.click('.update-card .close-btn')
  await p.waitForSelector('.update-card',{state:'detached'})
  await open()
  await p.waitForSelector(primary+':text("重启升级")')
  await p.evaluate(()=>desktop.control('record-start'))
  await p.click(primary)
  await p.waitForSelector('.update-panel :text("请先结束录制")')
  await p.evaluate(()=>desktop.control('record-end'))
  await p.click(primary)
  await p.waitForSelector('.update-panel :text("静默解压")')
  await p.locator('.update-card').screenshot({path:'build/update-staging.png',scale:'css'})
  console.log('PASS signature, cancel/retry, progress, reopen, recording guard')
  const marker=path.join(profile,'update-stage.json')
  await until(()=>!fs.existsSync(marker)&&fs.existsSync(packageFile)&&JSON.parse(fs.readFileSync(packageFile)).version===version)
  closed=true
  const pid=windows()
  assert(pid&&Number(pid)!==oldPid,'new PID expected')
  console.log('PASS silent upgrade and new process',oldPid,'->',pid)
  await wait(1500)
  windows(true)
  await wait(1200)
  const again=await _electron.launch({executablePath:exe,args:['--user-data-dir='+profile]})
  try{
   const page=await again.firstWindow()
   await page.waitForFunction(()=>!!window.petLife)
   assert.equal(await page.evaluate(()=>db.tasks[0].text),'保留资料验证')
   assert.equal(await page.evaluate(async()=>(await desktop.update('info')).version),version)
   console.log('PASS retained user data and version',version)
  }finally{await again.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy()));await again.close()}
 }finally{
  if(!closed){
   const p=app.windows()[0]
   if(p)console.log(await p.locator('.update-panel').allTextContents().catch(()=>[]))
   await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{})
   await app.close().catch(()=>{})
  }else windows(true)
 }
})().then(()=>process.exit(0),e=>{console.error(e);process.exit(1)})
