const {_electron}=require('playwright-core'),fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict')
const {version}=require('./app/package.json'),{inspect,check}=require('./app/updates.cjs')
const {execFileSync}=require('node:child_process')
const root=fs.mkdtempSync(path.resolve('build/install-')),dir=path.join(root,'Paperday')
const run=(exe,...args)=>execFileSync(exe,['/S',...args],{timeout:120000,windowsHide:true})
;(async()=>{
 for(const [platform,arch,suffix] of [['win32','x64','Windows-x64-Setup.exe'],['darwin','arm64','Mac-arm64.dmg'],['darwin','x64','Mac-x64.dmg']]){
  const name='Paperday-1.10.0-'+suffix
  const url='https://github.com/DY13208/Paperday/releases/download/v1.10.0/'+name
  const data={tag_name:'v1.10.0',assets:[{state:'uploaded',name,browser_download_url:url}]}
  assert.equal(inspect(data,'1.9.9',platform,arch).download,url)
  assert.equal(inspect(data,'1.10.0',platform,arch).state,'current')
  data.assets[0].browser_download_url='https://example.com/'
  assert.equal(inspect(data,version,platform,arch).download,null)
 }
 assert.equal((await check(version,'win32','x64',async()=>({status:429}))).state,'limited')
 const setup=path.resolve('dist/Paperday-'+version+'-Windows-x64-Setup.exe')
 run(setup,'/ISOLATED','/D='+dir)
 assert(fs.existsSync(path.join(dir,'.isolated-test')))
 console.log('PASS isolated installation')
 const app=await _electron.launch({executablePath:path.join(dir,'Paperday.exe'),args:['--user-data-dir='+path.join(root,'profile')]})
 try{
  const p=await app.firstWindow()
  await p.waitForFunction(()=>!!window.petLife)
  await p.evaluate(()=>showTools(true))
  await p.click('#menu [title=检查更新]')
  await p.waitForSelector('.update-card .apply:enabled',{timeout:17500})
  assert.equal((await p.evaluate(()=>desktop.update('info'))).version,version)
  console.log(await p.innerText('.update-card .dav-info'))
  await p.locator('.update-card').screenshot({path:'build/check-update.png',scale:'css'})
  await p.check('.update-card input')
  assert.equal(await p.evaluate(()=>localStorage.getItem('paperday-check-update')),'yes')
 }finally{await app.evaluate(({BrowserWindow})=>BrowserWindow.getAllWindows().forEach(w=>w.destroy())).catch(()=>{});await app.close()}
 fs.writeFileSync(path.join(dir,'unrelated.txt'),'keep')
 run(setup,'/ISOLATED','/D='+dir)
 run(path.join(dir,'Uninstall.exe'))
 for(let i=0;i<100&&fs.existsSync(path.join(dir,'Paperday.exe'));i++)await new Promise(r=>setTimeout(r,150))
 assert(!fs.existsSync(path.join(dir,'Paperday.exe')))
 assert(fs.existsSync(path.join(dir,'unrelated.txt')))
 assert(fs.existsSync(path.join(root,'profile')))
 console.log('PASS launch, update UI, reinstall, uninstall, preserve unrelated files')
})().catch(e=>{console.error(e);process.exitCode=1})
