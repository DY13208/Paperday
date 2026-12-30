const {BrowserWindow,ipcMain,screen}=require('electron')
const path=require('path')
module.exports=(owner,folded,busy,vault,run)=>{
 let menu
 const dismiss=()=>{
  const old=menu
  menu=null
  if(old&&!old.isDestroyed())old.destroy()
 }
 for(const event of ['hide','minimize','closed','move','resize'])owner.on(event,dismiss)
 ipcMain.on('pet-menu-open',(e,dark)=>{
  if(e.sender!==owner.webContents||!folded()||!owner.isVisible())return
  dismiss()
  const pet=owner.getBounds(),area=screen.getDisplayMatching(pet).workArea
  const heightLimit=vault.enabled()?495:460
  const popup=menu=new BrowserWindow({
   parent:owner,frame:false,transparent:true,show:false,skipTaskbar:true,
   hasShadow:false,resizable:false,minimizable:false,maximizable:false,fullscreenable:false,
   alwaysOnTop:owner.isAlwaysOnTop(),width:236,height:heightLimit,
   webPreferences:{preload:path.join(__dirname,'pet-menu-preload.cjs'),sandbox:true,contextIsolation:true}
  })
  popup.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  popup.webContents.on('will-navigate',event=>event.preventDefault())
  popup.on('blur',()=>{if(menu===popup)dismiss()})
  popup.on('closed',()=>{if(menu===popup)menu=null})
  const query={lock:vault.enabled()?'1':'0',dark:dark?'1':'0',pin:owner.isAlwaysOnTop()?'1':'0',busy:busy()?'1':'0'}
  popup.loadFile(path.join(__dirname,'pet-menu.html'),{query}).then(()=>{
   if(menu!==popup||!folded())return
   const width=236,height=Math.min(heightLimit,area.height)
   const right=area.x+area.width
   const x=pet.x+pet.width+width<=right?pet.x+pet.width:pet.x-width
   const y=Math.min(pet.y+12,area.y+area.height-height)
   popup.setBounds({x:Math.max(area.x,x),y:Math.max(area.y,y),width,height})
   popup.show();popup.focus()
  }).catch(()=>{if(menu===popup)dismiss()})
 })
 ipcMain.on('pet-menu-select',(e,id)=>{
  if(!menu||e.sender!==menu.webContents)return
  dismiss()
  if(id==='lock'&&folded()&&vault.enabled())return vault.lock()
  if(!folded()||!['pat','feed','expand','task','note','calendar','voice','pets','pin','hide','quit'].includes(id))return
  if(id==='voice'&&busy())return
  run(id)
 })
}
