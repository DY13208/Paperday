const {contextBridge,ipcRenderer}=require('electron')
contextBridge.exposeInMainWorld('choosePetItem',id=>ipcRenderer.send('pet-menu-select',id))
