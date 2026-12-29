const {BrowserWindow,ipcMain,screen}=require('electron')
const path=require('path')
module.exports=(owner,folded,busy,run)=>{
 let menu,petState={hasDue:false,state:'auto'}
 const EXTRA=['feed','remind','state-auto','state-focus','state-work','state-slack','state-sleep']
 ipcMain.on('pet-menu-state',(e,s)=>{
  if(e.sender!==owner.webContents)return
  petState={hasDue:!!s?.hasDue,state:['auto','focus','work','slack','sleep'].includes(s?.state)?s.state:'auto'}
 })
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
  const popup=menu=new BrowserWindow({
   parent:owner,frame:false,transparent:true,show:false,skipTaskbar:true,
   hasShadow:false,resizable:false,minimizable:false,maximizable:false,fullscreenable:false,
   alwaysOnTop:owner.isAlwaysOnTop(),width:236,height:Math.min(560,area.height),
   webPreferences:{preload:path.join(__dirname,'pet-menu-preload.cjs'),sandbox:true,contextIsolation:true}
  })
  popup.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  popup.webContents.on('will-navigate',event=>event.preventDefault())
  popup.on('blur',()=>{if(menu===popup)dismiss()})
  popup.on('closed',()=>{if(menu===popup)menu=null})
  const query={dark:dark?'1':'0',pin:owner.isAlwaysOnTop()?'1':'0',busy:busy()?'1':'0',due:petState.hasDue?'1':'0',state:petState.state}
  popup.loadFile(path.join(__dirname,'pet-menu.html'),{query}).then(async()=>{
   if(menu!==popup||!folded())return
   const measured=await popup.webContents.executeJavaScript("(p=>p.scrollHeight+p.offsetHeight-p.clientHeight+26)(document.querySelector('.pet-popup'))").catch(()=>560)
   if(menu!==popup||!folded())return
   const width=236,height=Math.min(Math.max(300,measured),area.height)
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
  if(folded()&&EXTRA.includes(id))return owner.webContents.send('pet-bubble:event','menu',{action:id})
  if(!folded()||!['expand','task','note','calendar','voice','pets','pin','hide','quit'].includes(id))return
  if(id==='voice'&&busy())return
  run(id)
 })
}
