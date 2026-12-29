const {desktopCapturer,ipcMain}=require('electron')
module.exports=win=>{
 const main=win.webContents
 let options=[],selected=null,timer
 function forget(){options=[];selected=null;clearTimeout(timer)}
 ipcMain.handle('screen-list',async event=>{
  if(event.sender!==main)return []
  forget()
  const sources=await desktopCapturer.getSources({types:['window','screen'],thumbnailSize:{width:200,height:120}})
  if(main.isDestroyed())return []
  options=sources.filter(s=>s.id!==win.getMediaSourceId())
  timer=setTimeout(forget,180000)
  return options.map(s=>({id:s.id,displayId:s.id.startsWith('screen:')?s.display_id:null,name:s.name,thumb:s.thumbnail.toDataURL()}))
 })
 ipcMain.on('screen-answer',(event,id)=>{
  if(event.sender!==main)return
  const choice=options.find(s=>s.id===id)
  forget()
  if(choice){selected=choice;timer=setTimeout(forget,5000)}
 })
 main.session.setDisplayMediaRequestHandler((request,callback)=>{
  const video=selected
  forget()
  if(!video||!request.videoRequested||!request.userGesture||request.frame!==main.mainFrame){
   try{callback({})}catch{}
   return
  }
  const result={video}
  if(request.audioRequested&&process.platform==='win32')result.audio='loopback'
  callback(result)
 })
 main.on('did-start-navigation',forget)
 win.on('closed',forget)
}

