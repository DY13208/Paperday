const {BrowserWindow,ipcMain,screen}=require('electron')
const path=require('path')
module.exports=(owner,busy,fold)=>{
 let bar,last,state,foldedByCapsule=false
 function restoreOwner(){
  if(owner.isDestroyed()){foldedByCapsule=false;return}
  if(foldedByCapsule){foldedByCapsule=false;fold(false)}
  if(owner.isMinimized())owner.restore()
  owner.show()
  owner.focus()
 }
 function destroy(){
  if(!bar)return
  last=bar.getBounds()
  const old=bar;bar=null;old.destroy()
  restoreOwner()
 }
 const forward=action=>{
  if(!owner.isDestroyed()){
   if(action==='expand'){
    if(owner.isMinimized())owner.restore()
    if(foldedByCapsule){foldedByCapsule=false;fold(false)}
    owner.show();owner.focus()
   }
   owner.webContents.send('mini-action',action)
  }
 }
 owner.on('minimize',()=>{if(busy()&&!bar)forward('minimized')})
 ipcMain.on('mini-state',(e,data)=>{
  if(e.sender!==owner.webContents)return
  if(!data||!busy()){destroy();return}
  state=data
  if(bar){bar.webContents.send('mini-update',state);return}
  const b=owner.getBounds(),a=screen.getDisplayMatching(b).workArea
  const width=246,height=52
  const x=b.x+b.width+width+10<=a.x+a.width?b.x+b.width+6:Math.max(a.x,b.x-width-6)
  const y=Math.min(a.y+a.height-height,Math.max(a.y,b.y+15))
  const pos=last&&screen.getAllDisplays().some(d=>last.x>=d.workArea.x&&last.x+width<=d.workArea.x+d.workArea.width&&last.y>=d.workArea.y&&last.y+height<=d.workArea.y+d.workArea.height)?last:{x,y}
  try{
   const w=bar=new BrowserWindow({...pos,width,height,show:false,frame:false,transparent:true,backgroundColor:'#00000000',hasShadow:false,thickFrame:false,roundedCorners:false,resizable:false,maximizable:false,minimizable:false,skipTaskbar:true,alwaysOnTop:true,webPreferences:{sandbox:true,backgroundThrottling:false,preload:path.join(__dirname,'mini-preload.cjs')}})
   w.setBackgroundColor('#00000000')
   w.setContentProtection(true)
   w.setAlwaysOnTop(true,'screen-saver')
   w.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true})
   w.on('closed',()=>{if(bar===w){bar=null;restoreOwner();forward('expand')}})
   w.loadFile(path.join(__dirname,'mini.html')).then(()=>{
    if(bar!==w)return
    w.webContents.send('mini-update',state)
    w.showInactive()
    if(!owner.isDestroyed()&&!owner.isMinimized()){
     fold(true)
     foldedByCapsule=true
    }
   }).catch(()=>{if(bar===w){destroy();forward('fallback')}})
  }catch{destroy();forward('fallback')}
 })
 ipcMain.on('mini-command',(e,action)=>{
  if(e.sender===bar?.webContents&&['toggle','stop','expand'].includes(action))forward(action)
 })
 owner.on('closed',destroy)
 owner.webContents.on('render-process-gone',destroy)
 owner.webContents.on('did-start-navigation',destroy)
}
