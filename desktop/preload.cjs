const {contextBridge,ipcRenderer}=require('electron');
// Do not expose ipcRenderer, arbitrary channels, Node, DOM objects or credential reads.
contextBridge.exposeInMainWorld('__mindstellarDesktopIpc',{
 request:message=>ipcRenderer.invoke('mindstellar:advisor',message)
});
