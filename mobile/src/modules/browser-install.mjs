import {experienceIcon as icon} from './experience-ui.mjs';
import {installPluginMarketplaceStyles} from './plugin-marketplace-styles.mjs';

// Store detail URLs are deliberately absent until a publisher has an approved listing.
export const BROWSER_STORES = Object.freeze({chrome: null, edge: null});
export const isAndroid = (win=globalThis.window) => win?.Capacitor?.getPlatform?.()==='android' || /Android/i.test(win?.navigator?.userAgent||'');
export function browserConnection(win=window){return win.__mindstellarBrowserConnectedAt && Date.now()-win.__mindstellarBrowserConnectedAt<15000?'connected':'unconfirmed';}
export function initializeBrowserConnection(win=window){
 if(win.__mindstellarBrowserProbe)return;
 win.__mindstellarBrowserProbe=true;
 win.document.addEventListener('mindstellar-academic-ready',event=>{
  if(!event.detail?.browser)return;
  win.__mindstellarBrowserConnectedAt=Date.now();
  win.dispatchEvent(new win.CustomEvent('mindstellar-browser-connection'));
 });
 win.addEventListener('focus',()=>win.document.dispatchEvent(new win.CustomEvent('mindstellar-academic-ping')));
 win.document.dispatchEvent(new win.CustomEvent('mindstellar-academic-ping'));
}
export function openBrowserInstall(win=window){
 if(isAndroid(win))return;
 initializeBrowserConnection(win);
 const doc=win.document;installPluginMarketplaceStyles(doc);doc.getElementById('mindstellar-browser-install')?.remove();
 const dialog=doc.createElement('dialog');dialog.id='mindstellar-browser-install';dialog.className='plugin-market-dialog';
 dialog.innerHTML=`<style>#mindstellar-browser-install label{display:grid;gap:8px}#mindstellar-browser-install select{font:inherit;padding:10px;border:1px solid var(--border);border-radius:10px;color:var(--text);background:var(--bg-card)}#mindstellar-browser-install a{color:var(--accent);display:inline-flex;gap:7px;align-items:center}#mindstellar-browser-install a svg{width:20px;height:20px}</style><header><h3>知星Browser</h3><button data-close title="关闭" aria-label="关闭">${icon('close')}</button></header><label>目标浏览器<select aria-label="目标浏览器"><option value="chrome">Chrome</option><option value="edge">Edge</option></select></label><p data-status role="status"></p><p>外部商店尚未上架。测试版需下载、解压，再在所选浏览器的扩展管理页开启开发者模式并加载文件夹。</p><a href="./downloads/mindstellar-browser-2.0.0.zip" download>${icon('download')}下载测试安装包</a><p data-instructions></p><button data-open hidden>${icon('download')}打开所选浏览器</button><button data-check>${icon('refresh')}检查连接</button>`;
 const update=()=>{dialog.querySelector('[data-status]').textContent=browserConnection(win)==='connected'?'已连接知星Browser':'尚未确认连接';dialog.querySelector('[data-instructions]').textContent=dialog.querySelector('select').value==='edge'?'在 Edge 地址栏打开 edge://extensions。':'在 Chrome 地址栏打开 chrome://extensions。';};
 const launch=dialog.querySelector('[data-open]');launch.hidden=!win.__mindstellarAcademic?.install;
 launch.onclick=async()=>{launch.disabled=true;try{const result=await win.__mindstellarAcademic.install({browser:dialog.querySelector('select').value});dialog.querySelector('[data-status]').textContent=result.ok?'已打开扩展管理页，请确认加载测试包。':result.message||'浏览器未能启动，请检查安装后重试。';}catch{dialog.querySelector('[data-status]').textContent='浏览器未能启动，请检查安装后重试。';}finally{launch.disabled=false;}};
 dialog.querySelector('select').onchange=update;
 dialog.querySelector('[data-close]').onclick=()=>{dialog.close();dialog.remove();};
 dialog.querySelector('[data-check]').onclick=()=>{win.document.dispatchEvent(new win.CustomEvent('mindstellar-academic-ping'));setTimeout(update,350);};
 doc.body.append(dialog);update();dialog.showModal();
}
