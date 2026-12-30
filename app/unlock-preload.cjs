const {contextBridge,ipcRenderer}=require('electron')

contextBridge.exposeInMainWorld('vaultBridge',{
 record:(...args)=>ipcRenderer.sendSync('private-record',...args),
 media:(...args)=>ipcRenderer.invoke('private-media',...args),
 privacy:(...args)=>ipcRenderer.invoke('privacy',...args),
 onPause:fn=>ipcRenderer.on('privacy-pause',fn)
})
