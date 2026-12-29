const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('panel',{
 ready:()=>ipcRenderer.send('assist-ready'),
 choose:(action,data)=>ipcRenderer.send('assist-choice',action,data),
 onShow:fn=>ipcRenderer.on('show-panel',(_,data)=>fn(data)),
 onSaved:fn=>ipcRenderer.on('saved',(_,ok)=>fn(ok))
})
