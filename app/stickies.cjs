const {app,BrowserWindow,ipcMain,screen}=require('electron')
const fs=require('fs'),path=require('path')
module.exports=function(main,fit,createGesture,folded){
 const windows=new Map(),limit={width:264,height:215}
 const file=path.join(app.getPath('userData'),'paper-positions.json')
 let positions={},quitting=false
 try{positions=JSON.parse(fs.readFileSync(file,'utf8'))}catch{}
 function remember(item){
  positions[item.data.id]={...item.win.getBounds(),height:item.fullHeight||item.win.getBounds().height,folded:!!item.fullHeight,top:item.win.isAlwaysOnTop()}
  try{fs.writeFileSync(file,JSON.stringify(positions))}catch{}
 }
 function patch(item,change){
  if(!quitting&&!main.isDestroyed())main.webContents.send('note-edit',item.data.id,change)
 }
 function roll(item){
  const w=item.win,b=w.getBounds()
  if(item.fullHeight){
   w.setMinimumSize(limit.width,limit.height)
   w.setBounds(fit({...b,height:item.fullHeight},false,limit))
   item.fullHeight=0
  }else{
   item.fullHeight=b.height
   w.setMinimumSize(limit.width,110)
   w.setBounds({...b,height:110})
  }
  item.gesture=createGesture(w,item.fullHeight?{width:limit.width,height:110}:limit,()=>false)
  remember(item)
 }
 ipcMain.on('paper-feedback',(event,id,text)=>{
  if(event.sender===main.webContents)windows.get(id)?.win.webContents.send('paper',{feedback:text})
 })
 function open(data,point){
  const b=main.getBounds(),a=screen.getDisplayMatching(b).workArea
  const offset=windows.size%7*26
  const p=positions[data.id]||{x:(b.x>=a.x+350?b.x-344:b.x+b.width+2)+offset,y:b.y+offset,width:340,height:338}
  if(point?.id===data.id&&[point.x,point.y].every(Number.isFinite)){
   p.x=Math.round(point.x-p.width/2);p.y=Math.round(point.y-20)
  }
  const w=new BrowserWindow({...fit(p,false,limit),minWidth:limit.width,minHeight:limit.height,show:false,frame:false,transparent:true,hasShadow:false,maximizable:false,skipTaskbar:true,alwaysOnTop:!!p.top,icon:path.join(__dirname,'icon.png'),webPreferences:{preload:path.join(__dirname,'paper-preload.cjs'),sandbox:true}})
  const item={data,win:w,gesture:createGesture(w,limit,()=>false)}
  windows.set(data.id,item)
  w.webContents.setWindowOpenHandler(()=>({action:'deny'}))
  w.webContents.on('will-navigate',e=>e.preventDefault())
  w.webContents.once('did-finish-load',()=>{
   if(w.isDestroyed())return
   if(p.folded)roll(item)
   item.ready=true
   w.webContents.send('paper',{...item.data,top:w.isAlwaysOnTop(),folded:!!item.fullHeight})
   w.showInactive()
  })
  w.on('close',()=>{
   if(item.preview&&!main.isDestroyed())main.webContents.send('paper-return',false)
   remember(item)
   if(!quitting&&windows.delete(data.id))patch(item,{desk:false})
  })
  w.loadFile('paper.html')
 }
 main.on('close',event=>{
  if(event.defaultPrevented)return
  quitting=true
  for(const item of windows.values()){remember(item);item.win.destroy()}
  windows.clear()
 })
 ipcMain.on('sync-notes',(event,notes,source,point)=>{
  if(quitting||event.sender!==main.webContents)return
  for(const [id,item] of windows){
   if(!notes.some(n=>n.id===id)){
    windows.delete(id)
    remember(item);item.win.destroy()
   }
  }
  for(const n of notes){
   const item=windows.get(n.id)
   if(!item){open(n,point);continue}
   const changed=item.data.night!==n.night||item.data.title!==n.title||item.data.text!==n.text||JSON.stringify(item.data.rich)!==JSON.stringify(n.rich)||item.data.color!==n.color||JSON.stringify(item.data.look)!==JSON.stringify(n.look)
   item.data=n
   if(changed&&item.ready&&source!==n.id)item.win.webContents.send('paper',n)
  }
 })
 ipcMain.on('paper-action',(event,action,value)=>{
  const item=[...windows.values()].find(i=>i.win.webContents===event.sender)
  if(!item)return
  const w=item.win
  if(action==='gesture'){
   const [phase,x,y,drop]=value
   item.gesture(phase,x,y)
   if(phase==='move')item.start={x,y}
   if(item.start){
    const b=main.getBounds()
    const inside=main.isVisible()&&!main.isMinimized()&&!folded()&&
     x>b.x+32&&x<b.x+b.width-32&&y>b.y+32&&y<b.y+b.height-32
    const ready=inside&&Math.hypot(x-item.start.x,y-item.start.y)>24
    const preview=!!ready&&phase==='update'
    if(preview!==!!item.preview){item.preview=preview;main.webContents.send('paper-return',preview)}
    if(phase==='end'){
     item.start=null
     if(drop&&ready){w.close();return}
    }
   }
   if(phase==='end')remember(item)
  }
  if(action==='fold'){roll(item);w.webContents.send('paper',{folded:!!item.fullHeight})}
  if(action==='convert')patch(item,{convert:true})
  if(action==='content'&&typeof value?.text==='string'&&value.rich?.type==='doc'){
   item.data.text=value.text;item.data.rich=value.rich
   patch(item,{text:value.text,rich:value.rich})
  }
  if(action==='return')w.close()
  if(action==='top'){
   w.setAlwaysOnTop(!w.isAlwaysOnTop())
   remember(item)
   w.webContents.send('paper',{top:w.isAlwaysOnTop()})
  }
  if(action==='look'&&value&&/^#[0-9a-f]{6}$/i.test(value.bg)&&Number.isInteger(value.alpha)&&value.alpha>=0&&value.alpha<=100&&Number.isInteger(value.size)&&value.size>=12&&value.size<=32){
   item.data.look=value;patch(item,{look:value})
  }
  if((action==='text'||action==='title')&&typeof value==='string'||action==='color'&&[0,1,2,3].includes(value)){
   item.data[action]=value;patch(item,{[action]:value})
  }
 })
}
