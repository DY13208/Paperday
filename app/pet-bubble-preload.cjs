const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('petBubble',{
 ready:()=>ipcRenderer.send('pet-bubble:ready'),
 size:h=>ipcRenderer.send('pet-bubble:size',h),
 action:(name,payload)=>ipcRenderer.send('pet-bubble:action',name,payload),
 onShow:fn=>ipcRenderer.on('pet-bubble:show',(_,data)=>fn(data)),
 onPlace:fn=>ipcRenderer.on('pet-bubble:place',(_,data)=>fn(data))
})
