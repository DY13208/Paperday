const {app,BrowserWindow,ipcMain,screen,globalShortcut}=require('electron')
const path=require('path'),fs=require('fs')
module.exports=(owner,folded,vault)=>{
 const file=path.join(app.getPath('userData'),'capture-key.json')
 let key='CommandOrControl+Shift+Space',registered='',quick,bubble,state
 const trusted=e=>e.sender===owner.webContents&&e.senderFrame===owner.webContents.mainFrame
 const send=(type,data)=>{if(!owner.isDestroyed())owner.webContents.send('assist-event',type,data)}
 function create(kind,width,height){
  const w=new BrowserWindow({width,height,show:false,transparent:true,frame:false,hasShadow:false,skipTaskbar:true,alwaysOnTop:true,resizable:false,maximizable:false,minimizable:false,fullscreenable:false,webPreferences:{preload:path.join(__dirname,'assist-preload.cjs'),sandbox:true,contextIsolation:true}})
  w.setContentProtection(true)
  w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  w.webContents.on('will-navigate',e=>e.preventDefault())
  w.on('close',()=>{if(w===bubble&&state)send('dismiss',state.id)})
  w.on('closed',()=>{if(w===quick)quick=null;if(w===bubble)bubble=null})
  w.loadFile(path.join(__dirname,'assist.html'),{query:{kind}}).catch(()=>{if(!w.isDestroyed())w.destroy()})
  return w
 }
 function openQuick(){
  if(vault.show())return
  if(!quick){quick=create('quick',466,278);return}
  send('quick')
 }
 function showQuick(data){
  if(!quick)return
  const a=screen.getDisplayNearestPoint(screen.getCursorScreenPoint()).workArea
  const [w,h]=quick.getSize()
  quick.setPosition(Math.round(a.x+(a.width-w)/2),Math.round(a.y+Math.max(0,(a.height-h)*.37)))
  quick.webContents.send('show-panel',data)
  quick.show();quick.focus()
 }
 function place(){
  if(!bubble)return
  const p=owner.getBounds(),a=screen.getDisplayMatching(p).workArea
  const x=a.x+a.width-338,y=a.y+a.height-200
  const near=folded()&&owner.isVisible()&&!owner.isMinimized()
  bubble.setPosition(Math.max(a.x,near?(p.x+p.width<=x?p.x+p.width:p.x-338):x),Math.max(a.y,near?Math.min(y,p.y-42):y))
 }
 function showBubble(data){
  state=data
  if(!data){bubble?.hide();return}
  if(!bubble)bubble=create('bubble',338,200)
  if(!bubble.ready)return
  place()
  bubble.webContents.send('show-panel',data)
  bubble.showInactive()
 }
 for(const name of ['move','hide','show','minimize','restore','resize'])owner.on(name,()=>{if(state)place()})
 ipcMain.on('assist-ready',e=>{
  if(e.sender===bubble?.webContents){bubble.ready=true;if(state)showBubble(state)}
  if(e.sender===quick?.webContents){quick.ready=true;send('quick')}
 })
 ipcMain.on('assist-choice',(e,action,data)=>{
  if(e.sender===quick?.webContents){
   if(action==='resize'&&Number.isInteger(data)){
    const b=quick.getBounds(),a=screen.getDisplayMatching(b).workArea
    const height=Math.min(a.height,Math.max(180,Math.min(data,640)))
    if(height!==b.height)quick.setBounds({...b,height,y:Math.max(a.y,Math.min(b.y,a.y+a.height-height))})
   }
   if(action==='draft')quick.hasDraft=!!data
   if(action==='dismiss')quick.hide()
   if(action==='save')send('save',data)
  }else if(e.sender===bubble?.webContents&&state&&data===state.id){
   if(['done','later','dismiss'].includes(action))send(action,data)
  }
 })
 ipcMain.on('assist-panel',(e,action,data)=>{
  if(!trusted(e))return
  if(action==='bubble')showBubble(data)
  if(action==='quick'&&quick?.ready)showQuick(data)
  if(action==='saved'&&quick){quick.webContents.send('saved',data);if(data)quick.hide()}
 })
 try{key=JSON.parse(fs.readFileSync(file,'utf8')).key}catch{}
 const valid=k=>typeof k==='string'&&(!k||/^(CommandOrControl\+)?(Alt\+)?(Shift\+)?(Space|[A-Z0-9]|F(?:[1-9]|1[0-2]))$/.test(k)&&(/CommandOrControl|Alt/.test(k)||/^F/.test(k)))
 const register=k=>{try{return !k||globalShortcut.register(k,openQuick)}catch{return false}}
 if(!valid(key))key='CommandOrControl+Shift+Space'
 if(register(key))registered=key
 ipcMain.handle('capture-key',(e,next)=>{
  if(!trusted(e))return
  let error=''
  if(next!==undefined){
   if(!valid(next))error='请使用组合键或 F1 至 F12'
   else if(next!==registered&&!register(next))error='快捷键被占用或系统不支持，请换一个'
   else{
    try{
     fs.writeFileSync(file,JSON.stringify({key:next}))
     if(registered&&registered!==next)globalShortcut.unregister(registered)
     registered=key=next
    }catch{if(next&&registered!==next)globalShortcut.unregister(next);error='无法保存快捷键'}
   }
  }
  return {key,mac:process.platform==='darwin',error:error||(key!==registered?'快捷键不可用，请更换组合键':'')}
 })
 owner.hasQuickDraft=()=>!!quick?.hasDraft
 app.on('will-quit',()=>{if(registered)globalShortcut.unregister(registered);quick?.destroy();bubble?.destroy()})
}

