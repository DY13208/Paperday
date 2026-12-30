const {app,ipcMain,shell}=require('electron')
const fs=require('fs'),path=require('path')
module.exports=(owner,vault)=>{
 const dir=path.join(app.getPath('userData'),'daily-backups')
 const trusted=e=>e.sender===owner.webContents&&e.senderFrame===owner.webContents.mainFrame
 const day=()=>{const d=new Date();return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')}
 const names=()=>fs.readdirSync(dir).filter(n=>/^\d{4}-\d\d-\d\d\.json$/.test(n)).sort().reverse()
 const file=name=>path.join(dir,name)
 const save=(name,raw)=>{
  const tmp=file(name+'.tmp')
  fs.writeFileSync(tmp,vault.pack(name,raw),{mode:0o600})
  fs.renameSync(tmp,file(name))
 }
 let pending,timer
 function flush(){
  clearTimeout(timer)
  if(!pending)return
  try{
   const today=day()+'.json'
   fs.mkdirSync(dir,{recursive:true})
   if(!fs.existsSync(file(today))){
    save(today,pending)
    for(const n of names().slice(30))fs.unlinkSync(file(n))
   }
   save('latest.json',pending)
   pending=null
  }catch{
   if(!owner.isDestroyed())owner.webContents.send('backup-error')
  }
 }
 app.on('will-quit',flush)
 ipcMain.on('daily-copy',(e,raw)=>{
  if(!trusted(e)||typeof raw!=='string')return
  pending=raw;clearTimeout(timer)
  if(!fs.existsSync(file(day()+'.json')))flush()
  else timer=setTimeout(flush,1400)
 })
 const loginOpts=process.platform==='win32'?{name:'Paperday',path:process.execPath}:{}
 ipcMain.handle('storage-settings',(e,action,arg)=>{
  if(!trusted(e))return
  if(action==='login'){
   if(typeof arg==='boolean')app.setLoginItemSettings({...loginOpts,openAtLogin:arg})
   const status=app.getLoginItemSettings(loginOpts)
   return {enabled:status.openAtLogin}
  }
  if(action==='sound'){shell.beep();return}
  fs.mkdirSync(dir,{recursive:true})
  if(action==='folder')return shell.openPath(dir)
  const files=names()
  if(fs.existsSync(file('latest.json')))files.unshift('latest.json')
  if(action==='list')return files.map(name=>({name,time:fs.statSync(file(name)).mtimeMs}))
  if(action==='read'&&files.includes(arg))return vault.unpack(arg,fs.readFileSync(file(arg),'utf8'))
 })
 return flush
}
