const path=require('path')
const SIZES={speech:{width:260,height:96},reminder:{width:320,height:196},dock:{width:300,height:250}}
const clamp=(n,min,max)=>Math.min(Math.max(min,n),Math.max(min,max))

// Choose a side next to the pet and keep the whole bubble inside the work area.
function placeBubble(pet,area,size,gap=4){
 const width=Math.min(size.width,area.width),height=Math.min(size.height,area.height)
 const right=area.x+area.width,bottom=area.y+area.height
 const space={
  right:right-(pet.x+pet.width),
  left:pet.x-area.x,
  above:pet.y-area.y,
  below:bottom-(pet.y+pet.height)
 }
 let side
 if(space.right>=width+gap)side='right'
 else if(space.left>=width+gap)side='left'
 else if(space.above>=height+gap)side='above'
 else if(space.below>=height+gap)side='below'
 else side=space.right>=space.left?'right':'left'
 let x,y
 if(side==='right'||side==='left'){
  x=side==='right'?pet.x+pet.width+gap:pet.x-width-gap
  y=pet.y+pet.height/2-height/2
 }else{
  x=pet.x+pet.width/2-width/2
  y=side==='above'?pet.y-height-gap:pet.y+pet.height+gap
 }
 x=Math.round(clamp(x,area.x,right-width))
 y=Math.round(clamp(y,area.y,bottom-height))
 const anchor=side==='right'||side==='left'?clamp(pet.y+pet.height/2-y,18,height-18):clamp(pet.x+pet.width/2-x,18,width-18)
 return {x,y,width,height,side,anchor:Math.round(anchor)}
}
function cornerBubble(area,size){
 const width=Math.min(size.width,area.width),height=Math.min(size.height,area.height)
 return {x:area.x+area.width-width-8,y:area.y+area.height-height-8,width,height,side:'corner',anchor:0}
}
const text=(v,n)=>typeof v==='string'?v.slice(0,n):''
function sanitize(data){
 if(!data||typeof data!=='object'||!SIZES[data.mode])return null
 const out={mode:data.mode,id:text(data.id,64),dark:!!data.dark,title:text(data.title,300),text:text(data.text,300),meta:text(data.meta,80),tag:text(data.tag,20),tone:text(data.tone,20),name:text(data.name,60),ttl:Math.max(0,Math.min(15000,Number(data.ttl)||0))}
 if(data.mode==='reminder'){out.overdue=!!data.overdue;out.more=Math.max(0,Number(data.more)||0)}
 if(data.mode==='dock'){
  out.avatar=typeof data.avatar==='string'&&data.avatar.startsWith('data:image/')&&data.avatar.length<600000?data.avatar:''
  out.mood=Number(data.mood)||0;out.satiety=Number(data.satiety)||0
  out.snacks=Array.isArray(data.snacks)?data.snacks.slice(0,8).map(s=>({id:text(s?.id,20),icon:text(s?.icon,8),name:text(s?.name,12)})):[]
 }
 return out
}

function setupPetBubble(owner,folded){
 const {app,BrowserWindow,ipcMain,screen,powerMonitor}=require('electron')
 let win=null,ready=false,state=null,timer=null,size=SIZES.speech,placement=null,quitting=false
 const toOwner=(action,data)=>{if(!owner.isDestroyed()&&!owner.webContents.isDestroyed())owner.webContents.send('pet-bubble:event',action,data)}
 const fromOwner=e=>e.sender===owner.webContents
 const fromBubble=e=>win&&!win.isDestroyed()&&e.sender===win.webContents
 function ensure(){
  if(win&&!win.isDestroyed())return win
  ready=false
  const w=win=new BrowserWindow({...SIZES.speech,show:false,frame:false,transparent:true,backgroundColor:'#00000000',hasShadow:false,thickFrame:false,roundedCorners:false,resizable:false,maximizable:false,minimizable:false,fullscreenable:false,skipTaskbar:true,alwaysOnTop:true,
   webPreferences:{preload:path.join(__dirname,'pet-bubble-preload.cjs'),sandbox:true,contextIsolation:true,backgroundThrottling:false}})
  w.setAlwaysOnTop(true,'pop-up-menu')
  w.setVisibleOnAllWorkspaces(true,{visibleOnFullScreen:true})
  w.setContentProtection(true)
  w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  w.webContents.on('will-navigate',e=>e.preventDefault())
  w.on('blur',()=>{if(state?.mode==='dock'&&!w.dragging)close(true)})
  w.on('closed',()=>{if(win===w){win=null;ready=false}})
  w.loadFile(path.join(__dirname,'pet-bubble.html')).catch(()=>{if(!w.isDestroyed())w.destroy()})
  return w
 }
 function position(){
  if(!win||win.isDestroyed()||!state||owner.isDestroyed())return
  const pet=owner.getBounds(),area=screen.getDisplayMatching(pet).workArea
  const near=folded()&&owner.isVisible()&&!owner.isMinimized()
  placement=near?placeBubble(pet,area,size):cornerBubble(area,size)
  const {x,y,width,height,side,anchor}=placement
  win.setBounds({x,y,width,height})
  if(ready)win.webContents.send('pet-bubble:place',{side,anchor})
 }
 function show(){
  if(!state||!win||!ready)return
  position()
  win.webContents.send('pet-bubble:show',{...state,side:placement.side,anchor:placement.anchor})
  if(state.mode==='dock'){win.show();win.focus()}
  else win.showInactive()
 }
 function close(notify){
  clearTimeout(timer);timer=null
  const old=state;state=null
  if(win&&!win.isDestroyed()){win.dragging=false;win.hide()}
  if(notify&&old)toOwner('closed',{id:old.id,mode:old.mode})
 }
 function open(data){
  if(quitting)return
  clearTimeout(timer);timer=null
  const changed=state?.mode!==data.mode
  state=data
  if(changed||!win)size=SIZES[data.mode]
  ensure()
  show()
  if(data.ttl)timer=setTimeout(()=>close(true),data.ttl)
 }
 ipcMain.on('pet-bubble:show',(e,data)=>{
  if(!fromOwner(e))return
  const clean=sanitize(data)
  if(clean)open(clean)
 })
 ipcMain.on('pet-bubble:hide',(e,id)=>{if(fromOwner(e)&&(!id||state?.id===id))close(false)})
 ipcMain.handle('pet-bubble:idle',e=>fromOwner(e)?powerMonitor.getSystemIdleTime():0)
 ipcMain.on('pet-bubble:ready',e=>{if(fromBubble(e)){ready=true;show()}})
 ipcMain.on('pet-bubble:size',(e,h)=>{
  if(!fromBubble(e)||!state||!Number.isFinite(h))return
  const height=clamp(Math.ceil(h),60,360)
  if(Math.abs(height-size.height)<2)return
  size={width:SIZES[state.mode].width,height};position()
 })
 ipcMain.on('pet-bubble:action',(e,action,payload)=>{
  if(!fromBubble(e)||!state)return
  const id=state.id
  if(action==='drag'){win.dragging=!!payload;toOwner('drag',{active:!!payload});return}
  if(action==='dragover'){
   const c=screen.getCursorScreenPoint(),b=owner.getBounds()
   toOwner('dragover',{over:c.x>=b.x&&c.y>=b.y&&c.x<b.x+b.width&&c.y<b.y+b.height});return
  }
  if(action==='drop'){
   win.dragging=false;toOwner('drag',{active:false})
   const c=screen.getCursorScreenPoint(),b=owner.getBounds()
   if(c.x>=b.x-8&&c.y>=b.y-8&&c.x<b.x+b.width+8&&c.y<b.y+b.height+8)toOwner('feed',{id,snack:text(payload,20)})
   return
  }
  if(action==='feed'){toOwner('feed',{id,snack:text(payload,20)});return}
  if(action==='pet'){toOwner('pet',{id});return}
  if(['done','later','dismiss'].includes(action)){const mode=state.mode;close(false);toOwner(action,{id,mode})}
 })
 for(const ev of ['move','resize','show','restore'])owner.on(ev,()=>{if(state)position()})
 owner.on('hide',()=>{if(state&&state.mode!=='reminder')close(true);else if(state)position()})
 owner.on('minimize',()=>{if(state)position()})
 const destroy=()=>{quitting=true;clearTimeout(timer);state=null;if(win&&!win.isDestroyed())win.destroy();win=null}
 owner.on('closed',destroy)
 app.on('will-quit',destroy)
 owner.webContents.on('render-process-gone',()=>close(false))
}
module.exports=setupPetBubble
module.exports.placeBubble=placeBubble
module.exports.sanitize=sanitize
