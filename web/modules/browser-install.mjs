import {experienceIcon as icon} from './experience-ui.mjs';
import {installPluginMarketplaceStyles} from './plugin-marketplace-styles.mjs';
import {installBrowserInstallStyles} from './browser-install-styles.mjs';
import {BROWSER_PACKAGE, BROWSER_VERSION,isPackagedWorkspace} from './browser-release.mjs';
import {accountPluginLibrary} from './account-plugin-library.mjs';
import {inBrowserSidebar} from './browser-sidebar.mjs';

// Populate these only after the respective publisher has a public detail page.
export const BROWSER_STORES = Object.freeze({chrome: null, edge: null});
export const BROWSER_STORE_HOMES=Object.freeze({chrome:'https://chromewebstore.google.com/category/extensions',edge:'https://microsoftedge.microsoft.com/addons/Microsoft-Edge-Extensions-Home'});
export const isAndroid = (win=globalThis.window) => win?.Capacitor?.getPlatform?.()==='android' || /Android/i.test(win?.navigator?.userAgent || '');
export function loadedBrowserVersion(win=window){
  if(isPackagedWorkspace(win))return win.chrome?.runtime?.getManifest?.().version||null;
  return win.__mindstellarBrowserConnectedAt ? win.__mindstellarBrowserVersion||null : null;
}
const signal = 'mindstellar-browser-connection';
export function browserConnection(win=window) {
  if(isPackagedWorkspace(win))return 'connected';
  return inBrowserSidebar(win)||win.__mindstellarBrowserConnectedAt ? 'connected' : 'unconfirmed';
}
export function probeBrowserConnection(win=window) {
  if(isPackagedWorkspace(win))return;
  if(inBrowserSidebar(win))return;
  const lastResponse = win.__mindstellarBrowserConnectedAt;
  win.clearTimeout(win.__mindstellarBrowserProbeTimer);
  const ping=()=>win.document.dispatchEvent(new win.CustomEvent('mindstellar-academic-ping'));
  if(lastResponse)win.__mindstellarBrowserProbeTimer=win.setTimeout(()=>{
    if(lastResponse!==win.__mindstellarBrowserConnectedAt)return;
    win.__mindstellarBrowserProbeTimer=win.setTimeout(()=>{
      if(lastResponse!==win.__mindstellarBrowserConnectedAt)return;
      win.__mindstellarBrowserConnectedAt=0;
      win.__mindstellarBrowserVersion=null;
      win.dispatchEvent(new win.CustomEvent(signal));
    },3000);
    ping();
  },3000);
  ping();
}
export function initializeBrowserConnection(win=window) {
  if (win.__mindstellarBrowserProbe) return;
  win.__mindstellarBrowserProbe = true;
  win.document.addEventListener('mindstellar-academic-ready', event => {
    if (!event.detail?.browser) return;
    win.clearTimeout(win.__mindstellarBrowserProbeTimer);
    const wasConnected = browserConnection(win) === 'connected';
    const previous=win.__mindstellarBrowserVersion;
    win.__mindstellarBrowserVersion=/^\d+(?:\.\d+){0,3}$/.test(event.detail.version)?event.detail.version:null;
    win.__mindstellarBrowserConnectedAt = Date.now();
    if (!wasConnected||previous!==win.__mindstellarBrowserVersion) win.dispatchEvent(new win.CustomEvent(signal));
  });
  win.addEventListener('focus', () => probeBrowserConnection(win));
  probeBrowserConnection(win);
}
export function openBrowserInstall(win=window) {
  if (isAndroid(win)) return;
  initializeBrowserConnection(win);
  const doc=win.document;
  if(doc.getElementById('mindstellar-browser-install')?.open)return;
  installPluginMarketplaceStyles(doc);installBrowserInstallStyles(doc);
  const downloadUrl=isPackagedWorkspace(win)?new URL(BROWSER_PACKAGE,'https://mindstellar.pages.dev/').href:'./'+BROWSER_PACKAGE;
 const dialog=doc.createElement('dialog');dialog.id='mindstellar-browser-install';dialog.className='plugin-market-dialog';dialog.setAttribute('aria-labelledby','browser-install-title');
  dialog.innerHTML=`<header><div><h3 id="browser-install-title">安装知星Browser</h3><span class="plugin-market-muted">下载包 · ${BROWSER_VERSION}</span></div><button data-close title="关闭" aria-label="关闭">${icon('close')}</button></header>
  <div class="browser-choice"><label>目标浏览器<select aria-label="目标浏览器"><option value="chrome">Chrome</option><option value="edge">Edge</option></select></label><a data-store target="_blank" rel="noopener noreferrer"></a></div><p data-instructions></p>
  <ol class="browser-guide" aria-label="安装步骤">
  <li class="browser-step"><h4><span>1</span>下载并解压</h4><figure aria-label="ZIP 解压到文件夹示意图"><svg viewBox="0 0 220 112" role="img"><title>将下载的 ZIP 解压为独立文件夹</title><g fill="none" stroke="currentColor" stroke-width="1.5"><rect x="20" y="23" width="45" height="59" rx="5"/><path d="M42 23v33m-4-26h8m-8 7h8m-8 7h8m34 10h37m-8-7 7 7-7 7M139 41V29h25l8 12h29v41h-62Z"/></g><text x="30" y="73">ZIP</text><text x="140" y="98">扩展文件夹</text></svg></figure><p>解压到固定文件夹，保留里面的文件。</p><a data-download href="${downloadUrl}" target="_blank" rel="noopener" download>${icon('download')}下载测试安装包</a></li>
  <li class="browser-step"><h4><span>2</span>开启开发者模式</h4><figure data-manager-figure></figure><p>将下方地址粘贴到目标浏览器地址栏。</p><div class="browser-address"><input data-address readonly aria-label="扩展管理页地址"><button data-copy title="复制扩展管理页地址" aria-label="复制扩展管理页地址">${icon('copy')}</button></div><button data-open hidden></button></li>
  <li class="browser-step"><h4><span>3</span>加载扩展文件夹</h4><figure aria-label="选择解压后的扩展文件夹示意图"><svg viewBox="0 0 220 112" role="img"><title>加载解压缩的扩展并选择含 manifest.json 的文件夹</title><rect x="12" y="12" width="196" height="88" rx="5" fill="none" stroke="currentColor"/><rect class="guide-accent" x="23" y="24" width="130" height="24" rx="5"/><text class="guide-on-accent" x="32" y="40">加载解压缩的扩展</text><g fill="none" stroke="currentColor"><path d="M28 68V58h21l6 10h27v19H28Z"/><path d="m178 69 7 7 13-15"/></g><text x="92" y="78">manifest.json</text></svg></figure><p>选择第 1 步解压的文件夹，里面应有 manifest.json。完成后刷新知星页面。</p></li>
  </ol><p class="browser-guide-label">操作示意图 · 浏览器版本不同，按钮位置可能略有变化</p><div data-browser-account></div><p role="status" data-launch-status hidden></p><footer><span data-status role="status"></span><button data-check>${icon('refresh')}检查连接</button></footer>`;
  const field=selector=>dialog.querySelector(selector),select=field('select'),launch=field('[data-open]');
  let accountOwner=null,accountTicket=0,accountBusy=false,accountError='';
  async function addToAccount(){
    const ticket=accountTicket;accountBusy=true;accountError='';updateAccount();
    try{await accountPluginLibrary.add({id:'mindstellar-browser',name:'知星Browser',kind:'external-browser',enabled:true});}
    catch(error){if(ticket===accountTicket)accountError=/^[\u4e00-\u9fff]/.test(error?.message||'')?error.message:'未能加入我的插件，请稍后重试。';}
    finally{if(ticket===accountTicket){accountBusy=false;updateAccount();}}
  }
  function updateAccount(){
    const s=accountPluginLibrary.getSnapshot(),owner=s.signedIn&&s.status==='ready'?s.owner:null;
    if(owner!==accountOwner){accountOwner=owner;accountTicket++;accountBusy=false;accountError='';}
    const area=field('[data-browser-account]');area.replaceChildren();
    const saved=!!owner&&s.items.some(item=>item.id==='mindstellar-browser');
    field('[data-download]').innerHTML=icon('download')+(owner&&!saved?'下载并加入我的插件':'下载测试安装包');
    if(!owner)return;
    if(saved){const label=doc.createElement('p');label.textContent=browserConnection(win)==='connected'?'已加入我的插件 · 此浏览器已连接':'已加入我的插件 · 此浏览器待安装或授权';area.append(label);}
    else if(browserConnection(win)==='connected'){const button=doc.createElement('button');button.type='button';button.dataset.browserAccountAdd='';button.innerHTML=icon('plus')+'加入我的插件';button.disabled=accountBusy;button.onclick=addToAccount;area.append(button);}
    if(accountError){const message=doc.createElement('p');message.setAttribute('role','alert');message.textContent=accountError;area.append(message);}
  }
  const unsubscribeAccount=accountPluginLibrary.subscribe(updateAccount);
  field('[data-download]').onclick=()=>{const s=accountPluginLibrary.getSnapshot();if(accountOwner&&!accountBusy&&!s.items.some(item=>item.id==='mindstellar-browser'))void addToAccount();};
  const updateStatus=()=>{field('[data-status]').textContent=browserConnection(win)==='connected'?'已连接知星Browser':'尚未确认连接';updateAccount();};
  function updateBrowser(){
    const name=select.selectedOptions[0].textContent,store=BROWSER_STORES[select.value],address=select.value+'://extensions/';
    field('[data-instructions]').textContent=store?'可从商店安装，也可使用下方测试包。':'知星Browser 尚未上架，商店按钮仅打开官方商店首页。请按下方步骤安装测试包。';
    const link=field('[data-store]');link.href=store||BROWSER_STORE_HOMES[select.value];link.innerHTML=icon('puzzle')+(store?name+' 商店详情页':name+' 扩展商店');
    field('[data-address]').value=address;const x=select.value==='edge'?22:137;
    field('[data-manager-figure]').setAttribute('aria-label',name+' 扩展管理页示意图');
    field('[data-manager-figure]').innerHTML='<svg viewBox="0 0 220 112" role="img"><title>'+name+' 扩展管理页中开启开发者模式</title><rect x="12" y="12" width="196" height="88" rx="5" fill="none" stroke="currentColor"/><path d="M12 36h196" stroke="currentColor"/><text x="22" y="28">'+address+'</text><text x="'+x+'" y="57">开发者模式</text><rect class="guide-accent" x="'+x+'" y="66" width="42" height="20" rx="10"/><circle class="guide-on-accent" cx="'+(x+31)+'" cy="76" r="7"/></svg>';
    launch.hidden=typeof win.__mindstellarAcademic?.install!=='function';launch.innerHTML=icon('panel')+'打开 '+name+' 扩展管理页';field('[data-launch-status]').hidden=true;
  }
  field('[data-copy]').onclick=async()=>{
    const input=field('[data-address]'),resultText=field('[data-launch-status]');
    try{if(!win.navigator.clipboard?.writeText)throw Error();await win.navigator.clipboard.writeText(input.value);resultText.textContent='地址已复制，请在 '+select.selectedOptions[0].textContent+' 地址栏粘贴并打开。';}
    catch{input.focus();input.select();resultText.textContent='无法自动复制，地址已选中，请手动复制到目标浏览器地址栏。';}resultText.hidden=false;
  };
  launch.onclick=async()=>{
    launch.disabled=true;select.disabled=true;const resultText=field('[data-launch-status]');
    try{const result=await win.__mindstellarAcademic.install({browser:select.value});resultText.textContent=result?.ok?'扩展管理页已打开，请在浏览器中继续第 2、3 步。':'浏览器未能启动，请复制上方地址，在目标浏览器中手动打开。';}
    catch{resultText.textContent='浏览器未能启动，请复制上方地址，在目标浏览器中手动打开。';}
    finally{resultText.hidden=false;launch.disabled=false;select.disabled=false;}
  };
  select.onchange=updateBrowser;field('[data-check]').onclick=()=>probeBrowserConnection(win);field('[data-close]').onclick=()=>dialog.close();
  win.addEventListener(signal,updateStatus);dialog.addEventListener('close',()=>{win.removeEventListener(signal,updateStatus);unsubscribeAccount();dialog.remove();},{once:true});doc.body.append(dialog);updateBrowser();updateStatus();dialog.showModal();probeBrowserConnection(win);
}
