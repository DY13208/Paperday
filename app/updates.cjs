const repo='DY13208/Paperday'
const releases='https://github.com/'+repo+'/releases'
const api='https://api.github.com/repos/'+repo+'/releases'
const parse=v=>/^v?(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/.exec(v)?.slice(1).map(Number)
function inspect(release,version,platform,arch){
 const v=parse(release.tag_name),current=parse(version)
 if(!v||!current||release.draft||release.prerelease)throw Error('invalid release')
 const latest=v.join('.')
 const n=v.findIndex((a,i)=>a!==current[i])
 const newer=n!==-1&&v[n]>current[n]
 const filename=platform==='darwin'?'Paperday-'+latest+'-Mac-'+arch+'.dmg':'Paperday-'+latest+'-Windows-'+arch+'-Setup.exe'
 const url=releases+'/download/'+release.tag_name+'/'+filename
 const available=newer&&release.assets?.find(a=>a.name===filename&&a.browser_download_url===url&&a.state==='uploaded')
 const name='Paperday-'+latest+'-updates.json'
 const manifest=releases+'/download/'+release.tag_name+'/'+name
 const signed=available&&Number.isSafeInteger(available.size)&&available.size>0&&available.size<2**31&&
  /^sha256:[a-f0-9]{64}$/.test(available.digest)&&release.assets.some(a=>a.name===name&&a.browser_download_url===manifest&&a.state==='uploaded'&&a.size<=16384)
 return {state:newer?'new':'current',latest,notes:String(release.body||'').slice(0,1800),download:available?url:null,
  ...(signed?{filename,manifest,size:available.size,hash:available.digest.slice(7)}:{})}
}
async function check(version,platform,arch,request=fetch){
 const options={headers:{Accept:'application/vnd.github+json','User-Agent':'Paperday/'+version},redirect:'error',signal:AbortSignal.timeout(12000)}
 const r=await request(api+'/latest',options)
 if(r.status===404){
  const list=await request(api+'?per_page=1',options)
  if(list.ok){
   const items=await list.json()
   if(Array.isArray(items)&&items.every(x=>x.prerelease||x.draft))return {state:'empty'}
  }
 }
 if(r.status===403||r.status===429)return {state:'limited'}
 if(!r.ok)throw Error('unavailable')
 return inspect(await r.json(),version,platform,arch)
}
function install(win,hooks){
 const {app,shell,ipcMain}=require('electron')
 const fs=require('node:fs/promises'),path=require('node:path')
 const {download}=require('./update-download.cjs')
 const {prepare,cleanup}=require('./update-install.cjs')
 const arch=process.platform==='darwin'&&app.runningUnderARM64Translation?'arm64':process.arch
 const info={version:app.getVersion(),platform:process.platform,arch}
 const dir=path.join(app.getPath('userData'),'updates')
 let item,file,controller,state={state:'idle'}
 cleanup(app)
 fs.readdir(dir).then(names=>Promise.all(names.filter(n=>/^Paperday-[\d.]+-(Windows-x64-Setup\.exe|Mac-(arm64|x64)\.dmg)(\.[\da-f-]{36}\.part)?$/.test(n)&&
  (n.endsWith('.part')||n.startsWith('Paperday-'+info.version+'-'))).map(n=>fs.unlink(path.join(dir,n))))).catch(()=>{})
 function send(phase,attrs={}){
  state={...item,state:phase,...attrs}
  if(!win.isDestroyed()){
   win.webContents.send('update-progress',state)
   win.setProgressBar(phase==='downloading'?(state.received||0)/item.size:['verifying','installing'].includes(phase)?2:-1)
  }
  return state
 }
 async function start(){
  if(!item?.manifest||controller)return
  const control=controller=new AbortController()
  send('downloading',{received:0})
  try{
   file=await download(item,dir,control.signal,(received,total)=>{
    if(received===total)send('verifying')
    else send('downloading',{received})
   })
   if(!control.signal.aborted)send('ready')
   else send('cancelled')
  }catch(e){
   if(control.signal.aborted)send('cancelled')
   else send('failed',{message:e.display?e.message:e.code==='ENOSPC'?'可用磁盘空间不足':'下载失败，请检查网络或稍后重试'})
  }finally{controller=null}
 }
 ipcMain.handle('paperday-update',async(e,action)=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)return
  if(action==='info')return info
  if(action==='status')return state
  if(action==='releases'||action==='download'&&item?.download){
   try{await shell.openExternal(action==='download'?item.download:releases);return true}catch{return false}
  }
  if(action==='cancel'&&controller){controller.abort();return}
  if(['checking','downloading','verifying','installing'].includes(state.state))return state
  if(action==='restart'&&state.state==='ready'&&file){
   if(hooks.blocked())return send('ready',{message:'请先结束录制、等待保存或处理快速记录草稿'})
   send('installing',{message:'正在复核安装包…'})
   try{
    await prepare(app,item,file,message=>send('installing',{message}),hooks.blocked)
    hooks.quit()
   }catch(err){
    send('failed',{message:err.display?err.message:'安装准备失败，请检查磁盘空间和目录权限，或手动安装'})
   }
   return state
  }
  if(action==='start'&&item?.manifest){start();return state}
  if(!['check','auto'].includes(action))return state
  file=item=null
  send('checking')
  try{item=await check(info.version,info.platform,arch)}
  catch{return send('error')}
  if(action==='auto'&&item.manifest)start()
  else send(item.state)
  return state
 })
}
module.exports={install,check,inspect}
