const {app,ipcMain,safeStorage}=require('electron')
const fs=require('fs'),path=require('path'),{createHash}=require('crypto')
const box=require('./portable.cjs')
const limit=33*1024*1024,plainLimit=24*1024*1024
const fail=message=>{throw Object.assign(Error(message),{public:true})}
function endpoint(raw){
 let url
 try{url=new URL(raw.trim())}catch{fail('请输入完整的 WebDAV 目录地址')}
 const local=['localhost','127.0.0.1','[::1]'].includes(url.hostname)
 if(!(url.protocol==='https:'||local&&url.protocol==='http:')||url.username||url.password||url.search||url.hash)
  fail('请使用 HTTPS 目录地址，账号和密码请单独填写')
 url.pathname=url.pathname.replace(/\/*$/,'/')+'paperday-sync-v1.json'
 return url.href
}
async function read(response){
 if(Number(response.headers.get('content-length'))>limit)fail('云端文件超过 33 MB')
 let size=0
 const chunks=[]
 for await(const chunk of response.body){
  size+=chunk.length
  if(size>limit)fail('云端文件超过 33 MB')
  chunks.push(chunk)
 }
 return Buffer.concat(chunks).toString('utf8')
}
module.exports=win=>{
 const file=path.join(app.getPath('userData'),'dav-login.bin')
 const available=()=>safeStorage.isEncryptionAvailable()&&['win32','darwin'].includes(process.platform)
 function saved(){
  if(!fs.existsSync(file)||!available())return {}
  try{return JSON.parse(safeStorage.decryptString(fs.readFileSync(file)))}catch{return {}}
 }
 ipcMain.handle('paperday-dav',async(e,action,data={})=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)return
  try{
   if(action==='forget'){fs.rmSync(file,{force:true});return {ok:true}}
   const old=saved()
   if(action==='config')return {address:old.address,user:old.user,available:available()}
   if(!['get','put'].includes(action))fail('不支持的操作')
   const {address,user,password,remember,etag,raw}=data
   const url=endpoint(address)
   if(!user||/[:\r\n]/.test(user))fail('请填写有效账号')
   const secret=password||(old.address===address&&old.user===user&&old.password)
   if(!secret)fail('请输入应用密码')
   const id=createHash('sha256').update(JSON.stringify([url,user])).digest('hex')
   const pin=path.join(app.getPath('userData'),'dav-encrypted',id)
   function rememberEncrypted(){
    fs.mkdirSync(path.dirname(pin),{recursive:true})
    fs.writeFileSync(pin,'v1',{mode:0o600})
   }
   if(!box.validPassword(data.passphrase))fail('请填写至少 8 位的同步密码')
   if(data.passphrase===secret)fail('同步密码不能与网盘应用密码相同')
   const headers={Authorization:'Basic '+Buffer.from(user+':'+secret).toString('base64'),'Cache-Control':'no-cache'}
   const put=action==='put'
   let payload
   if(put){
    if(typeof raw!=='string'||Buffer.byteLength(raw)>plainLimit)fail('同步文件超过 24 MB，请减少便签图片')
    if(etag===null)headers['If-None-Match']='*'
    else if(typeof etag==='string'&&/^"[^"\r\n]+"$/.test(etag))headers['If-Match']=etag
    else fail('服务器没有返回强 ETag，已停止写入以防覆盖')
    payload=await box.encrypt('sync',data.passphrase,raw)
    headers['Content-Type']='application/json; charset=utf-8'
   }
   const controller=new AbortController()
   const timer=setTimeout(()=>controller.abort(),30000)
   try{
    const res=await fetch(url,{method:put?'PUT':'GET',headers,body:payload,redirect:'manual',signal:controller.signal})
    const empty=!put&&res.status===404
    if(!empty&&!(put?[200,201,204]:[200]).includes(res.status)){
     const msg={401:'账号或应用密码错误',403:'账号没有访问权限',409:'请先在服务器创建目标目录',412:'云端内容已变化，请重新预览',423:'云端文件正在使用，请稍后再试',507:'云端空间不足'}
     fail(msg[res.status]||(res.status>=300&&res.status<400?'请填写重定向后的最终地址':'服务器返回 HTTP '+res.status))
    }
    let body=empty||put?null:await read(res)
    let upgrade=false
    if(!empty&&!put){
     let document
     try{document=JSON.parse(body)}catch{fail('同步文件格式错误，已停止合并')}
     if(document?.format===box.format('sync')){
      try{body=await box.decrypt('sync',data.passphrase,document)}
      catch{fail('同步密码错误或云端密文已损坏，未写入')}
      rememberEncrypted()
     }else if(document?.format==='paperday-sync-v1'){
      if(fs.existsSync(pin))fail('此目录曾启用加密，已拒绝读取明文替换文件')
      upgrade=true
     }else fail('同步文件格式错误，已停止合并')
     if(Buffer.byteLength(body)>plainLimit)fail('同步文件超过 24 MB')
    }
    if(put)rememberEncrypted()
    if(put||empty)await res.body?.cancel()
    if(!put&&remember&&available()){
     const tmp=file+'.tmp'
     fs.writeFileSync(tmp,safeStorage.encryptString(JSON.stringify({address,user,password:secret})),{mode:0o600})
     fs.renameSync(tmp,file)
    }
    return {id,upgrade,raw:body,etag:empty?null:res.headers.get('etag')||''}
   }finally{clearTimeout(timer)}
  }catch(err){return {error:err.public?err.message:err.name==='AbortError'?'连接超时，请稍后再试':'连接失败，请检查网络、证书和目录地址'}}
 })
}
