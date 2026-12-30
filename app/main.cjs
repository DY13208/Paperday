const {app,BrowserWindow,ipcMain,Menu,screen,Tray,nativeImage,nativeTheme}=require('electron')
const path=require('path'),fs=require('fs')
const minimum={width:370,height:390},small={width:108,height:106}
let vault,win,expanded,pinTimer,gesture,tray
let capturing=false,quitting=false,sessionEnding=false
const stateFile=path.join(app.getPath('userData'),'window.json')
const clamp=(n,min,max)=>Math.min(Math.max(min,n),Math.max(min,max))
function fit(bounds,compact=false,limit=minimum){
 const area=screen.getDisplayMatching(bounds).workArea
 const width=compact?small.width:clamp(bounds.width,limit.width,area.width)
 const height=compact?small.height:clamp(bounds.height,limit.height,area.height)
 return {width,height,x:clamp(bounds.x,area.x,area.x+area.width-width),y:clamp(bounds.y,area.y,area.y+area.height-height)}
}
function position(){
 try{
  const b=JSON.parse(fs.readFileSync(stateFile,'utf8'))
  if(['x','y','width','height'].every(k=>Number.isSafeInteger(b[k])))return fit(b)
 }catch{}
 return {width:496,height:Math.min(688,screen.getPrimaryDisplay().workArea.height)}
}
function fold(compact){
 if(compact===!!expanded)return
 gesture("end")
 const b=win.getBounds()
 if(compact){
  expanded=b
  win.setMinimumSize(small.width,small.height)
  win.setBounds(fit({...small,x:b.x+b.width-small.width,y:b.y},true))
  win.setMaximumSize(small.width,small.height)
 }else{
  const target=fit({...expanded,x:b.x+b.width-expanded.width,y:b.y})
  expanded=null
  win.setMaximumSize(16384,16384)
  win.setMinimumSize(minimum.width,minimum.height)
  win.setBounds(target)
 }
 win.webContents.send('folded',compact)
}
function createGesture(win,minimum,isSmall){
 let drag
 return function gesture(action,x,y){
 if(action==='end'){
  if(drag?.action==='move')win.setBounds(fit(win.getBounds(),isSmall(),minimum))
  drag=null;return
 }
 if(![x,y].every(Number.isFinite))return
 if(action==='move'||(!isSmall()&&/^(n|s|e|w|ne|nw|se|sw)$/.test(action))){
  drag={action,x,y,b:win.getBounds()};return
 }
 if(action!=='update'||!drag)return
 const {action:d,b}=drag,dx=Math.round(x-drag.x),dy=Math.round(y-drag.y)
 if(d==='move'){win.setPosition(b.x+dx,b.y+dy);return}
 const area=screen.getDisplayMatching(b).workArea
 const r={...b}
 if(d.includes('e'))r.width=clamp(b.width+dx,minimum.width,area.x+area.width-b.x)
 if(d.includes('s'))r.height=clamp(b.height+dy,minimum.height,area.y+area.height-b.y)
 if(d.includes('w')){
  r.width=clamp(b.width-dx,minimum.width,b.x+b.width-area.x)
  r.x=b.x+b.width-r.width
 }
 if(d.includes('n')){
  r.height=clamp(b.height-dy,minimum.height,b.y+b.height-area.y)
  r.y=b.y+b.height-r.height
 }
 win.setBounds(r)
 }
}
function saveBounds(){
 if(!win||win.isDestroyed())return
 const b=win.getBounds()
 const bounds=expanded?fit({...expanded,x:b.x+b.width-expanded.width,y:b.y}):b
 try{fs.writeFileSync(stateFile,JSON.stringify(bounds))}catch{}
}
function collapseToPet(){
 if(vault?.show())return
 if(!win||win.isDestroyed())return
 if(win.isMinimized())win.restore()
 fold(true)
 if(!win.isVisible())win.show()
}
function reveal(expand){
 if(vault?.show())return
 if(!win||win.isDestroyed())return
 if(win.isMinimized())win.restore()
 if(expand)fold(false)
 if(!win.isVisible())win.show()
 win.focus()
}
function busyNotice(){
 reveal(true)
 if(!win.webContents.isDestroyed())win.webContents.send('record-busy')
}
function requestQuit(){
 if(capturing){busyNotice();return}
 quitting=true
 app.quit()
}
// Tray icon: monochrome Silk Paper Ribbon. Black on a light Windows taskbar, white on a dark one.
// The taskbar theme is SystemUsesLightTheme (0 = dark taskbar, 1 = light), which can differ from the app theme.
function taskbarIsLight(){
 if(process.platform==='win32'){
  try{
   const out=require('child_process').execFileSync('reg.exe',['query','HKCU\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize','/v','SystemUsesLightTheme'],{encoding:'utf8',windowsHide:true,timeout:2000})
   const m=/SystemUsesLightTheme\s+REG_DWORD\s+0x([0-9a-fA-F]+)/.exec(out)
   if(m)return parseInt(m[1],16)!==0
  }catch{}
 }
 return !nativeTheme.shouldUseDarkColors
}
let trayTone=''
function trayImage(){
 const tone=taskbarIsLight()?'black':'white'
 trayTone=tone
 if(process.platform==='win32'){
  // An .ico keeps every DPI frame, and Windows picks the exact small-icon size (SM_CXSMICON).
  const ico=nativeImage.createFromPath(path.join(__dirname,'tray-'+tone+'.ico'))
  if(!ico.isEmpty())return ico
 }
 const image=nativeImage.createEmpty()
 for(const [scaleFactor,size] of [[1,16],[1.25,20],[1.5,24],[1.75,28],[2,32],[2.5,40],[3,48]]){
  const file=path.join(__dirname,'tray-'+tone+'-'+size+'.png')
  if(fs.existsSync(file))image.addRepresentation({scaleFactor,buffer:fs.readFileSync(file)})
 }
 if(!image.isEmpty())return image
 return nativeImage.createFromPath(path.join(__dirname,'tray-'+tone+'.png'))
}
function refreshTrayIcon(){
 if(!tray||tray.isDestroyed())return
 const tone=taskbarIsLight()?'black':'white'
 if(tone!==trayTone)tray.setImage(trayImage())
}
function trayMenu(){
 const folded=!!expanded
 return Menu.buildFromTemplate([
  ...(vault?.enabled()&&!vault.locked()?[{label:'立即锁定',click:()=>vault.lock()}]:[]),
  {label:'打开主窗口',click:()=>reveal(true)},
  {label:'收起为桌面宠物',enabled:!folded||!win.isVisible(),click:()=>collapseToPet()},
  {label:'隐藏到托盘',enabled:!!win&&!win.isDestroyed()&&win.isVisible(),click:()=>{
   if(!win||win.isDestroyed())return
   saveBounds()
   win.hide()
  }},
  {type:'separator'},
  {label:'退出 Paperday',click:()=>requestQuit()}
 ])
}
function createTray(){
 tray=new Tray(trayImage())
 tray.setToolTip('Paperday')
 tray.on('click',()=>{
  if(!win||win.isDestroyed())return
  // Hidden -> show expanded; pet -> expand; expanded -> collapse to pet. Never hides to the tray.
  if(!win.isVisible()||win.isMinimized()||expanded)reveal(true)
  else collapseToPet()
 })
 tray.on('right-click',()=>{if(tray&&!tray.isDestroyed())tray.popUpContextMenu(trayMenu())})
}
if(!app.requestSingleInstanceLock())app.quit()
else app.whenReady().then(()=>{
 Menu.setApplicationMenu(process.platform==='darwin'?Menu.buildFromTemplate([{role:'appMenu'},{role:'editMenu'},{role:'windowMenu'}]):null)
 win=new BrowserWindow({...position(),show:false,minWidth:minimum.width,minHeight:minimum.height,maximizable:false,frame:false,transparent:true,hasShadow:false,skipTaskbar:true,icon:path.join(__dirname,'icon.png'),webPreferences:{preload:path.join(__dirname,'preload.cjs'),sandbox:true,backgroundThrottling:false}})
 win.setSkipTaskbar(true)
 let flush
 vault=require('./vault.cjs')(win,{quitting:()=>quitting,quit:requestQuit,capturing:()=>capturing,flush:()=>flush?.()})
 flush=require('./storage.cjs')(win,vault)
 require('./updates.cjs').install(win,{blocked:()=>capturing||vault.locked()||quitting||win.hasQuickDraft?.(),quit:requestQuit})
 require('./portable.cjs').install(win)
 require('./dav.cjs')(win)
 require('./assist.cjs')(win,()=>!!expanded,vault)
 require('./pet-menu.cjs')(win,()=>!!expanded,()=>capturing,vault,action=>{
  if(action==='hide'){saveBounds();return win.hide()}
  if(action==='quit')return requestQuit()
  if(!['pin','pat','feed'].includes(action))reveal(true)
  if(action!=='expand')win.webContents.send('pet-action',action)
 })
 win.webContents.setWindowOpenHandler(()=>({action:'deny'}))
 win.webContents.on('will-navigate',e=>e.preventDefault())
 require('./mini.cjs')(win,()=>capturing,fold)
 win.on('close',event=>{
  saveBounds()
  if(quitting)return
  event.preventDefault()
  // × / close: collapse to the desktop pet and keep it on the desktop instead of hiding to the tray.
  collapseToPet()
 })
 app.on('before-quit',event=>{
  if(!sessionEnding&&capturing&&win&&!win.isDestroyed()){
   event.preventDefault()
   busyNotice()
   return
  }
  quitting=true
  saveBounds()
 })
 app.on('session-end',()=>{sessionEnding=true;quitting=true;saveBounds()})
 app.on('will-quit',()=>{if(tray&&!tray.isDestroyed())tray.destroy();tray=null})
 app.on('second-instance',()=>reveal(true))
 ipcMain.on('gesture',(e,...args)=>{if(e.sender===win.webContents)gesture(...args)})
 ipcMain.on('control',(e,c)=>{
 if(e.sender!==win.webContents)return
 if(c==='record-start')capturing=true
 if(c==='record-end')capturing=false
 if(c==='close')win.close()
 if(c==='min')win.minimize()
 if(c==='pin'||c==='free'){
  clearTimeout(pinTimer)
  const desired=c==='pin'
  function check(attempt){
   if(win.isDestroyed())return
   if(win.isAlwaysOnTop()!==desired&&attempt<2){
    win.setAlwaysOnTop(!desired)
    win.setAlwaysOnTop(desired)
    pinTimer=setTimeout(()=>check(attempt+1),160)
   }else win.webContents.send('pin-state',win.isAlwaysOnTop())
  }
  win.setAlwaysOnTop(desired)
  pinTimer=setTimeout(()=>check(0),140)
 }
 if(c==='fold'||c==='expand')fold(c==='fold')
 })
 gesture=createGesture(win,minimum,()=>!!expanded)
 require('./meeting-ai.cjs')(win)
 require('./screen-share.cjs')(win)
 require('./stickies.cjs')(win,fit,createGesture,()=>!!expanded)
 require('./pets.cjs')(win)
 win.webContents.on('render-process-gone',()=>{capturing=false})
 vault.start()
 createTray()
 nativeTheme.on('updated',refreshTrayIcon)
 if(process.platform==='win32')setInterval(refreshTrayIcon,3000).unref()
})
app.on('window-all-closed',()=>{if(quitting)app.quit()})
