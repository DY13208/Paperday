const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('paperHost',{
 send:(action,value)=>ipcRenderer.send('paper-action',action,value),
 listen:fn=>{ipcRenderer.on('paper',(_,data)=>fn(data))}
})
