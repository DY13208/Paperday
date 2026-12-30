const {randomBytes,randomUUID}=require('node:crypto')
const fs=require('node:fs/promises')
const {seal,open,wrapping}=require('./crypto-box.cjs')
const limit=128*1024*1024
const format=purpose=>'paperday-'+purpose+'-encrypted-v1'
const validPassword=p=>typeof p==='string'&&p.trim().length>=8&&p.length<=256
async function encrypt(purpose,password,text){
 if(!validPassword(password)||typeof text!=='string')throw Error()
 const salt=randomBytes(16).toString('base64'),key=await wrapping(password,salt)
 try{
  const type=format(purpose)
  return JSON.stringify({format:type,salt,payload:seal(key,type,Buffer.from(text)).toString('base64')})
 }finally{key.fill(0)}
}
async function decrypt(purpose,password,box){
 const type=format(purpose)
 if(!validPassword(password)||box?.format!==type||typeof box.salt!=='string'||!/^[A-Za-z0-9+/]{22}==$/.test(box.salt)||
  typeof box.payload!=='string'||Object.keys(box).length!==3)throw Error()
 const bytes=Buffer.from(box.payload,'base64')
 if(bytes.length<28||bytes.toString('base64')!==box.payload||Buffer.from(box.salt,'base64').toString('base64')!==box.salt)throw Error()
 const key=await wrapping(password,box.salt)
 try{return open(key,type,bytes).toString('utf8')}finally{key.fill(0)}
}
function install(win){
 const {ipcMain,dialog}=require('electron')
 ipcMain.handle('portable-backup',async(e,action,{password,raw})=>{
  if(e.sender!==win.webContents||e.senderFrame!==win.webContents.mainFrame)return
  if(!validPassword(password))return {error:'请输入 8 至 256 位备份密码'}
  if(typeof raw!=='string'||Buffer.byteLength(raw)>limit)return {error:'备份超过 128 MB'}
  try{
   if(action==='open')return {raw:await decrypt('backup',password,JSON.parse(raw))}
   if(action!=='save')throw Error()
   const content=await encrypt('backup',password,raw)
   if(Buffer.byteLength(content)>limit)return {error:'加密后超过 128 MB，请减少便签图片'}
   const {canceled,filePath}=await dialog.showSaveDialog(win,{title:'保存加密备份',defaultPath:'Paperday-'+new Date().toISOString().slice(0,10)+'.paperday',filters:[{name:'Paperday 加密备份',extensions:['paperday']}]})
   if(canceled||!filePath)return {canceled:true}
   const tmp=filePath+'.'+randomUUID()+'.tmp'
   try{
    await fs.writeFile(tmp,content,{flag:'wx',mode:0o600,flush:true})
    await fs.rename(tmp,filePath)
   }catch(err){await fs.unlink(tmp).catch(()=>{});throw err}
   return {ok:true}
  }catch{return {error:action==='open'?'备份密码错误或文件已损坏':'无法保存备份，请检查目录权限和可用空间'}}
 })
}
module.exports={install,validPassword,encrypt,decrypt,format}
