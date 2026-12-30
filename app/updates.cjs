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
 const available=newer&&release.assets?.some(a=>a.name===filename&&a.browser_download_url===url&&a.state==='uploaded')
 return {state:newer?'new':'current',latest,notes:String(release.body||'').slice(0,1800),download:available?url:null}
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
function install(win){
 const {app,shell,ipcMain}=require('electron')
 const arch=process.platform==='darwin'&&app.runningUnderARM64Translation?'arm64':process.arch
 const info={version:app.getVersion(),platform:process.platform,arch}
 let last,inFlight
 ipcMain.handle('paperday-update',async(e,action)=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)return
  if(action==='info')return info
  if(action==='releases'||action==='download'&&last?.download){
   try{await shell.openExternal(action==='download'?last.download:releases);return true}catch{return false}
  }
  if(action!=='check')return
  if(!inFlight)inFlight=check(info.version,info.platform,arch).catch(()=>({state:'error'})).finally(()=>{inFlight=null})
  last=await inFlight
  return last
 })
}
module.exports={install,check,inspect}
