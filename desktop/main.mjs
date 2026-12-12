import {app,BrowserWindow,ipcMain,shell,Notification,dialog} from 'electron';
import {createLocalDirectoryHost,createLocalDirectoryIpcHandler} from '../web/server/local-directory-host.mjs';
import {createPluginFilesHandler} from './modules/plugin-files.mjs';
import path from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createAdvisorConnection} from '../web/modules/ai-advisor-connection.mjs';
import {createChatGptAuth} from './modules/chatgpt-auth.mjs';
import {createDpapiVault} from './modules/vault.mjs';
import {secureProviderFetch} from './modules/network.mjs';
import {createAdvisorIpcHandler} from './modules/ipc-boundary.mjs';
import {createPersonalServer} from './modules/personal-server.mjs';
import {createAcademicBrowser} from './modules/academic-browser.mjs';
import {createFlowExtensionInstaller} from '../web/server/flow-extension-install.mjs';
import {createFlowController} from '../web/server/flow-component-service.mjs';

const directory=path.dirname(fileURLToPath(import.meta.url)),entry=path.resolve(directory,'../web/知星MindStellar-v1.0.html'),entryUrl=pathToFileURL(entry).href;
const qaArgument=process.argv.find(value=>value.startsWith('--mindstellar-qa-profile='));
if(qaArgument){const profile=path.resolve(qaArgument.slice('--mindstellar-qa-profile='.length)),qaRoot=app.isPackaged?path.join(path.dirname(process.execPath),'qa-profiles'):path.resolve(directory,'../tmp');if(path.dirname(profile)!==qaRoot||!path.basename(profile).startsWith('desktop-qa-'))throw new Error('qa_profile_outside_workspace');app.setPath('userData',profile);}
let window,connection,personalServer,quitting=false;
if(process.platform!=='win32')throw new Error('MindStellar desktop currently targets Windows.');
if(!app.requestSingleInstanceLock())app.quit();
else{
 app.on('second-instance',()=>{window?.restore();window?.show();window?.focus();});
 await app.whenReady();app.setName('知星 MindStellar');
 const dataDir=path.join(app.getPath('userData'),'advisor');
 const auth=createChatGptAuth({vault:createDpapiVault({dataDir:path.join(dataDir,'oauth')}),fetch:secureProviderFetch,openBrowser:url=>shell.openExternal(url),onAuthenticated:()=>{window?.restore();window?.show();window?.focus();}});
 connection=createAdvisorConnection({vault:createDpapiVault({dataDir}),auth,fetch:secureProviderFetch,persistent:true,runtime:'desktop',notify:async({title,text})=>{if(!Notification.isSupported())return {status:'unsupported'};const notice=new Notification({title,body:text});notice.on('click',()=>{window?.show();window?.focus();});notice.show();return {status:'requested'};}});
 const sharedConnection={async request(message){const result=await connection.request(message);return message.action==='status'?{...result,webEntryUrl:personalServer?.entryUrl}:result;}};
 personalServer=await createPersonalServer({connection:sharedConnection,webRoot:path.resolve(directory,'../web')});
 window=new BrowserWindow({show:!qaArgument,width:1180,height:820,minWidth:620,minHeight:520,title:'知星 MindStellar',icon:path.join(directory,'../web/assets/brand/mindstellar-logo-transparent.png'),autoHideMenuBar:true,backgroundColor:'#f6f4ef',webPreferences:{preload:path.join(directory,'preload.cjs'),contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}});
 const external=url=>{try{const value=new URL(url);if((value.protocol==='https:'||value.href===personalServer.entryUrl||(value.protocol==='mailto:'&&value.pathname==='xyf15055433729@163.com'))&&!value.username&&!value.password)return shell.openExternal(value.href);}catch{}return Promise.resolve();};
 const knowledgeUrl=pathToFileURL(path.resolve(directory,'../web/knowledge-base.html')).href;
 let knowledgeWindow;
 window.webContents.setWindowOpenHandler(({url})=>{
  if(url!==knowledgeUrl){external(url);return {action:'deny'};}
  if(knowledgeWindow&&!knowledgeWindow.isDestroyed()){if(!qaArgument)knowledgeWindow.show();knowledgeWindow.focus();return {action:'deny'};}
  // A separately created window has neither an opener nor the model IPC preload.
  const child=new BrowserWindow({show:!qaArgument,width:1100,height:800,autoHideMenuBar:true,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true,webSecurity:true}});knowledgeWindow=child;
  child.webContents.setWindowOpenHandler(({url})=>{external(url);return {action:'deny'};});child.webContents.on('will-attach-webview',event=>event.preventDefault());
  child.webContents.on('will-navigate',(event,url)=>{if(url===knowledgeUrl)return;event.preventDefault();const target=new URL(url);target.hash='';if(target.href===entryUrl||target.href===new URL('./',entryUrl).href){if(!qaArgument)window?.show();window?.focus();child.close();}else external(url);});
  child.loadFile(path.resolve(directory,'../web/knowledge-base.html')).catch(error=>{if(error.code==='ERR_ABORTED'||child.isDestroyed())return;console.error('knowledge_window_load_failed',error.code);child.close();});return {action:'deny'};
 });
 window.webContents.on('will-navigate',(event,url)=>{const target=new URL(url);if(target.protocol!=='file:'||target.pathname!==new URL(entryUrl).pathname){event.preventDefault();external(url);}});
 window.webContents.on('will-attach-webview',event=>event.preventDefault());
 ipcMain.handle('mindstellar:advisor',createAdvisorIpcHandler({connection:sharedConnection,webContents:window.webContents,entryUrl,notificationsAvailable:()=>Notification.isSupported()}));
 const localDirectory=createLocalDirectoryHost({dataDir:app.getPath('userData'),picker:async()=>{const result=await dialog.showOpenDialog(window,{title:'选择知星数据目录',properties:['openDirectory','createDirectory']});return result.canceled?null:result.filePaths[0];}});
 ipcMain.handle('mindstellar:directory',createLocalDirectoryIpcHandler({host:localDirectory,webContents:window.webContents,entryUrl}));
 ipcMain.handle('mindstellar:plugin-file',createPluginFilesHandler({webContents:window.webContents,entryUrl,pluginsRoot:path.resolve(directory,'../web/plugins')}));
 const trustedAcademic=event=>event.sender===window.webContents&&event.senderFrame===window.webContents.mainFrame&&event.senderFrame?.url===entryUrl;
 const flow=await createFlowController({settingsFile:path.join(app.getPath('userData'),'flow-permissions.json'),executable:app.isPackaged?path.join(process.resourcesPath,'MindStellar-flow.exe'):undefined});
 ipcMain.handle('mindstellar:flow-component',async(event,input)=>{
  if(!trustedAcademic(event))throw Error('请从知星客户端使用监测组件。');
  return flow.request('app://mindstellar-windows',input);
 });
 ipcMain.handle('mindstellar:notification-status',event=>{if(!trustedAcademic(event))throw Error('untrusted_frame');return {state:Notification.isSupported()?'managed':'unsupported'};});
 ipcMain.handle('mindstellar:microphone-settings',event=>{if(!trustedAcademic(event))throw Error('untrusted_frame');return shell.openExternal('ms-settings:privacy-microphone');});
 ipcMain.handle('mindstellar:notification-settings',event=>{if(!trustedAcademic(event))throw Error('untrusted_frame');return shell.openExternal('ms-settings:notifications');});
 const academicBrowser=createAcademicBrowser({});
 ipcMain.handle('mindstellar:academic-read',async(event,input)=>{
  if(!trustedAcademic(event))throw Error('academic_origin_denied');
  const result=await academicBrowser.read(input);if(!window.isDestroyed()){window.show();window.focus();}return result;
 });
 ipcMain.handle('mindstellar:academic-open',(event,input)=>{if(!trustedAcademic(event))throw Error('academic_origin_denied');return academicBrowser.open(input);});
 const installBrowser=createFlowExtensionInstaller({webRoot:app.isPackaged?path.join(process.resourcesPath,'app.asar.unpacked','web'):path.resolve(directory,'../web')});
 ipcMain.handle('mindstellar:academic-install',async(event,input)=>{if(!trustedAcademic(event))throw Error('academic_origin_denied');try{return {ok:true,...await installBrowser({browser:input?.browser})};}catch{return {ok:false,code:'install_unavailable',message:'无法打开测试安装入口，请确认浏览器已安装，或下载扩展包后手动加载。'};}});
 app.on('before-quit',()=>academicBrowser.close());
 await window.loadFile(entry);
 window.on('closed',()=>app.quit());
 app.on('window-all-closed',()=>app.quit());
 app.on('before-quit',event=>{if(quitting)return;event.preventDefault();quitting=true;Promise.all([flow.close(),personalServer.close()]).then(()=>connection.close()).finally(()=>app.quit());});
}
