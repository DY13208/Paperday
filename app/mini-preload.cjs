const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('mini',{
 send:action=>ipcRenderer.send('mini-command',action),
 listen:fn=>ipcRenderer.on('mini-update',(_,data)=>fn(data))
})
