const {contextBridge,ipcRenderer}=require('electron');
contextBridge.exposeInMainWorld('__mindstellarFlow',{
 request:input=>ipcRenderer.invoke('mindstellar:flow-component',input)
});
// Do not expose ipcRenderer, arbitrary channels, Node, DOM objects or credential reads.
contextBridge.exposeInMainWorld('__mindstellarDesktopIpc',{
 request:message=>ipcRenderer.invoke('mindstellar:advisor',message)
});
contextBridge.exposeInMainWorld('__mindstellarPermissions',{
 platform:'windows',status:()=>ipcRenderer.invoke('mindstellar:notification-status'),open:()=>ipcRenderer.invoke('mindstellar:notification-settings'),microphoneSettings:()=>ipcRenderer.invoke('mindstellar:microphone-settings')
});
contextBridge.exposeInMainWorld('__mindstellarDirectory',{
 request:message=>ipcRenderer.invoke('mindstellar:directory',message)
});
contextBridge.exposeInMainWorld('__mindstellarPluginFiles',{
 read:id=>ipcRenderer.invoke('mindstellar:plugin-file',id)
});
contextBridge.exposeInMainWorld('__mindstellarAcademic',{
 install:input=>ipcRenderer.invoke('mindstellar:academic-install',input),
 open:input=>ipcRenderer.invoke('mindstellar:academic-open',input),
 read:input=>ipcRenderer.invoke('mindstellar:academic-read',input)
});
