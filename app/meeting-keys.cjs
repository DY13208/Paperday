const {app,safeStorage,ipcMain}=require('electron')
const fs=require('fs'),path=require('path'),{createHash}=require('crypto')
function location({provider,base}){
 const url=new URL(base)
 if(!provider||url.username||url.password||url.search||url.hash||!(url.protocol==='https:'||url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))throw Error()
 const id=JSON.stringify([provider,url.href.replace(/\/+$/,'')])
 const file=path.join(app.getPath('userData'),'meeting-keys',createHash('sha256').update(id).digest('hex')+'.bin')
 return {id,file}
}
function available(){
 return ['win32','darwin'].includes(process.platform)&&safeStorage.isEncryptionAvailable()
}
function read(config){
 const {id,file}=location(config)
 if(!fs.existsSync(file))return ''
 if(!available())throw Error()
 const entry=JSON.parse(safeStorage.decryptString(fs.readFileSync(file)))
 if(entry.id!==id||!entry.token)throw Error()
 return entry.token
}
module.exports=trusted=>{
 ipcMain.handle('meeting-key',(event,action,config,token)=>{
  if(!trusted(event))return {error:'窗口无权限'}
  try{
   const {id,file}=location(config)
   if(action==='save'){
    if(!available())return {error:'系统加密不可用，无法记住密钥'}
    if(typeof token!=='string'||!token.trim()||token.length>2048||/[\r\n]/.test(token))return {error:'密钥格式不正确'}
    const data=safeStorage.encryptString(JSON.stringify({id,token}))
    fs.mkdirSync(path.dirname(file),{recursive:true,mode:0o700})
    fs.writeFileSync(file+'.tmp',data,{mode:0o600})
    fs.renameSync(file+'.tmp',file)
   }else if(action==='forget'){
    fs.rmSync(file,{force:true});fs.rmSync(file+'.tmp',{force:true})
   }
   return {saved:fs.existsSync(file)}
  }catch{return {error:'无法访问本机密钥，请检查系统权限'}}
 })
 return read
}
