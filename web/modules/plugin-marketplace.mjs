import {accountPluginLibrary} from './account-plugin-library.mjs';
import {createAccountPluginRestore} from './plugin-account-restore.mjs';
import {createCommunityDirectory} from './community-plugin-directory.mjs';
import {installAccountPluginMarketStyles} from './plugin-account-market-styles.mjs';
import {BROWSER_VERSION} from './browser-release.mjs';
import {probeBrowserConnection,openBrowserInstall,initializeBrowserConnection,browserConnection,loadedBrowserVersion,isAndroid} from './browser-install.mjs';
import {experienceIcon, escapeExperience as escape} from './experience-ui.mjs';
import {parsePluginPackage, PluginPackageError, PLUGIN_PACKAGE_MAX_BYTES} from './plugin-packages.mjs';
import {installPluginMarketplaceStyles} from './plugin-marketplace-styles.mjs';
import {captureListMotion,dismissInteractionLayer} from './interaction-motion.mjs';

export function filterPluginCatalog(items, {search = '', tag = '', status = 'all'} = {}) {
  const query = search.trim().toLocaleLowerCase();
  return items.filter(item => (!query || [item.name, item.description, ...item.tags].join(' ').toLocaleLowerCase().includes(query)) && (!tag || item.tags.includes(tag)) && (status === 'all' || (status === 'installed' ? item.installed : !item.installed)));
}
const byteLabel = bytes => bytes >= 1024 * 1024 ? `${(bytes / 1024 / 1024).toFixed(1)} MB` : `${Math.ceil(bytes / 1024)} KB`;
export function pluginMarketplaceError(error) {
  if (error?.name === 'AbortError') return '安装已取消。';
  if (error instanceof PluginPackageError) return error.message;
  if (/插件校验失败/.test(error?.message || '')) return '插件校验失败，请重新安装。已有数据会保留。';
  if (/请先安装并启用插件/.test(error?.message || '')) return '插件已停用，请在功能设置中启用后再打开。';
  if (/插件状态未保存/.test(error?.message || '')) return '插件状态未保存，请检查本地存储空间后重试。';
  if (/插件包不在本机/.test(error?.message || '')) return '本机缺少插件文件，请重新导入。已有数据会保留。';
  if (/无法安全撤销凭据/.test(error?.message || '')) return '未能撤销连接凭据，请恢复应用连接后重试卸载。';
  if(error?.accountLibrary&&/^[\u4e00-\u9fff]/.test(error.message||''))return error.message;
  if ((error?.code?.startsWith('community_') || error?.code==='session_changed') && /^[\u4e00-\u9fff]/.test(error.message||'')) return error.message;
  return '操作未完成，请检查网络或本地存储后重试。';
}
const userError = pluginMarketplaceError;

export function initializePluginMarketplace(api, {catalog = [], store, install, uninstall, setEnabled, open, importPackage, hasRuntime, startPluginCreation, communityService, library=accountPluginLibrary,sharedOfficial=false}) {
  const document = api.document || globalThis.document;
  const window = document.defaultView || globalThis.window;
  const icon = experienceIcon;
  initializeBrowserConnection(window);
  let host, root, list, banner, dialog, disposed = false, packages = [], loaded = false, generation = 0;
  let search = '', tag = '', status = 'all', scope = 'public', error = '';
  const busy = new Map();
  const errors = new Map();
  let accountMessage='',accountOwner=null,accountEpoch=0,pendingImport=null;const accountBusy=new Set();
  const accountSnapshot=()=>library.getSnapshot();
  const accountReady=s=>s?.supported&&s.signedIn&&s.status==='ready';
  const currentOwner=()=>accountReady(accountSnapshot())?accountSnapshot().owner:null;
  const community=communityService||(()=>window.MindStellarExperience?.account?.communityPlugins);
  const signedOwner=()=>accountSnapshot().owner||null;
  const publications=createCommunityDirectory({service:community,owner:signedOwner,changed:()=>{paintFilters();paintList();paintDirectory();}});
  const compatible=item=>!item.platforms||item.platforms.includes(isAndroid(window)?'android':'web');
  const restore=createAccountPluginRestore({library,catalog,store,install,compatible,automatic:!sharedOfficial,onChange:result=>{if(result?.error)accountMessage=userError(result.error);paintAccount();paintList();}});
  const unsubscribeLibrary=library.subscribe(()=>{const next=signedOwner();if(next!==accountOwner){accountOwner=next;accountEpoch++;accountMessage='';accountBusy.clear();publications.reset();closeDialog();if(root)void publications.load(scope);}paintAccount();paintList();});
  const signalListener = () => { refresh(); };
  window?.addEventListener('mindstellar-state-changed', signalListener);
  window?.addEventListener('mindstellar-browser-connection', signalListener);

  function items() {
    const installed = new Map(packages.map(pkg => [pkg.manifest.id, pkg]));
    const result = catalog.map(item => ({...item, tags: [...new Set(['官方', ...(item.tags || [])])], kind: 'official', installed: installed.has(item.id), updateAvailable:installed.has(item.id)&&installed.get(item.id).manifest.version!==item.version}));
    if(!isAndroid(window)){
      const installed=browserConnection(window)==='connected';
      result.push({id:'mindstellar-browser',name:'知星Browser',version:installed?(loadedBrowserVersion(window)||'版本未知'):BROWSER_VERSION,description:'侧栏工作区、网页操作与教务课表读取',tags:['浏览器扩展','教务'],kind:'external-browser',installed});
    }
    const remote=publications.page(scope).rows;
    if(scope==='personal'){
      for(const pkg of packages)if(pkg.manifest.kind==='sandbox')result.push({...pkg.manifest,icon:'puzzle',installed:true,publication:remote.get(pkg.manifest.id)});
      for(const row of remote.values())if(row.published&&!installed.has(row.id))result.push({...row,kind:'sandbox',icon:'puzzle',installed:false,publication:row});
      return result.filter(item=>item.installed||item.publication);
    }
    for(const row of remote.values())if(row.published&&!result.some(item=>item.id===row.id))
      result.push({...row,kind:'sandbox',icon:'puzzle',installed:installed.has(row.id),publication:row});
    return result;
  }
  function paintDirectory(){
    if(!root||disposed)return;
    const page=publications.page(scope),area=root.querySelector('[data-market-directory]');
    area.replaceChildren();
    if(!community()&&scope==='public'){
      area.textContent='此环境暂无法连接社区目录。';
    }else if(page.status==='error'||page.status==='loading'){
      area.textContent=page.status==='error'?'社区目录未能加载。':'正在读取社区目录…';
    }
    if(community() && (scope==='public'||signedOwner()) && page.status!=='loading'){
      const more=!!page.after&&page.status!=='error';
      const button=document.createElement('button');button.type='button';
      button.dataset.directoryLoad=more?'more':'reload';
      button.title=more?'加载更多插件':'刷新社区目录';button.setAttribute('aria-label',button.title);
      button.innerHTML=icon(more?'plus':'refresh')+(more?'加载更多':'');
      area.append(button);
    }
    const create=root.querySelector('[data-market-create]');
    const available=packages.some(p=>p.manifest.id==='ai-advisor')&&api.getState?.()?.settings?.plugins?.['ai-advisor']?.enabled!==false;
    create.setAttribute('aria-disabled',String(!available));
  }
  function changeScope(next){
    scope=next;tag='';search='';status='all';
    root.querySelector('[data-market-search]').value='';
    root.querySelectorAll('[data-market-scope]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.marketScope===scope)));
    root.querySelectorAll('[data-status]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.status===status)));
    root.querySelector('[data-account-library]').hidden=scope!=='personal';
    paintFilters();paintList();paintDirectory();void publications.load(scope,{reload:true});
  }
  function accountSaveMarkup(item){
    const s=accountSnapshot();if(!accountReady(s)||s.items.some(x=>x.id===item.id)||!item.installed||item.kind==='external-browser')return '';
    return `<button type="button" class="plugin-account-save" data-action="account-add" data-id="${escape(item.id)}" ${accountBusy.has(item.id)?'disabled':''}>${icon('plus')}加入我的插件</button>`;
  }
  async function remember(item){
    const s=accountSnapshot();if(!item||!accountReady(s)||s.items.some(x=>x.id===item.id))return;
    try{await library.add({id:item.id,name:item.name,kind:item.kind||'sandbox',enabled:item.kind==='external-browser'?true:api.getState?.()?.settings?.plugins?.[item.id]?.enabled!==false});}
    catch(cause){const failure=Error('本机插件已保留，但未能加入我的插件。'+(/^[\u4e00-\u9fff]/.test(cause?.message||'')?cause.message:'请稍后重试。'));failure.accountLibrary=true;throw failure;}
  }
  async function accountOperation(key,callback){
    if(accountBusy.has(key))return;const owner=currentOwner(),ticket=accountEpoch;if(!owner)return;
    accountBusy.add(key);accountMessage='';paintAccount();paintList();
    try{await callback();}
    catch(failure){if(ticket===accountEpoch&&owner===currentOwner()&&failure.name!=='AbortError')accountMessage=/^[\u4e00-\u9fff]/.test(failure?.message||'')?failure.message:'账号清单未保存，请稍后重试。';}
    finally{if(ticket===accountEpoch&&owner===currentOwner()){accountBusy.delete(key);await refresh();paintAccount();}}
  }
  function paintAccount(){
    const area=root?.querySelector('[data-account-library]');if(!area||disposed)return;
    const s=accountSnapshot();area.className='plugin-account-library';
    const focus=area.contains(document.activeElement)?{action:document.activeElement.dataset.libraryAction,id:document.activeElement.dataset.libraryId}:null;
    if(!s.supported){area.innerHTML='<h3>我的插件</h3><p>此环境暂不支持账号清单，本机插件仍可使用。</p>';return;}
    if(!s.signedIn){area.innerHTML='<h3>我的插件</h3><p>登录后可在其他设备恢复官方插件。本机插件保持不变。</p>';return;}
    const ready=accountReady(s),shown=ready?s.items.filter(item=>!isAndroid(window)||item.kind!=='external-browser'):[];
    area.innerHTML=`<header><h3>我的插件</h3><button type="button" data-library-action="refresh" title="刷新账号清单" aria-label="刷新账号清单" ${accountBusy.has('__refresh')?'disabled':''}>${icon('refresh')}</button></header>
      <p>${ready?(sharedOfficial?'兼容的官方插件会自动恢复，启停随账号同步。权限需在本机授权。':'清单与默认启用偏好随账号保存；本机权限单独授权。'):s.status==='loading'?'正在加载账号清单…':'清单暂不可用，请刷新重试。'}</p>
      ${sharedOfficial?'':`<div class="plugin-account-options"><label><input type="checkbox" data-library-action="auto" ${s.autoRestore?'checked':''} ${!ready||accountBusy.has('__auto')?'disabled':''}>自动恢复兼容的官方插件</label></div>`}
      ${ready?shown.map(item=>{
        const local=packages.find(p=>p.manifest.id===item.id),setting=api.getState?.()?.settings?.plugins?.[item.id];
        const restoring=restore.isRestoring(item.id),compatibleOfficial=restore.isCompatible(item);
        const localLabel=item.kind==='external-browser'?(browserConnection(window)==='connected'?'本站已授权 · 此浏览器已连接':'已加入我的插件 · 此浏览器待安装或授权'):!loaded?'正在检查本机':local?(setting?.enabled===false?'本机已停用':hasRuntime?(hasRuntime(item.id)?'本机运行中':'本机待启动'):'本机已安装'):(item.kind==='sandbox'?'需在本机导入原插件文件':compatibleOfficial?'本机未安装':'此设备暂无兼容版本');
        const action=item.kind==='external-browser'?`<button data-library-action="browser" data-library-id="${escape(item.id)}">${icon('puzzle')}安装指引</button>`:local?'':item.kind==='sandbox'?`<button data-library-action="import" data-library-id="${escape(item.id)}">${icon('upload')}导入文件</button>`:compatibleOfficial?`<button data-library-action="restore" data-library-id="${escape(item.id)}" ${restoring||!loaded?'disabled':''}>${icon('download')}${restoring?'正在恢复…':'恢复到此设备'}</button>`:'';
        const preference=item.kind==='external-browser'?'':`<label class="plugin-account-preference"><input type="checkbox" data-library-action="default" data-library-id="${escape(item.id)}" ${item.enabled?'checked':''} ${accountBusy.has(item.id)||restoring?'disabled':''}>${sharedOfficial&&item.kind==='official'?'启用':'默认启用'}</label>`;
        const storageStatus=local&&item.kind==='sandbox'?(setting?.ownStorage===false?' · 本机插件存储已关闭':' · 本机插件存储已允许'):'';
        return `<div class="plugin-account-row"><div><strong>${escape(item.name)}</strong><small>${escape(localLabel+storageStatus)}</small></div><div class="plugin-account-actions">${preference}${action}<button data-library-action="remove" data-library-id="${escape(item.id)}" ${accountBusy.has(item.id)?'disabled':''} title="${sharedOfficial&&item.kind==='official'?'从账号和已同步设备移除':'从账号清单移除，保留本机插件'}" aria-label="从账号清单移除${escape(item.name)}">${icon('trash')}</button></div></div>`;
      }).join('')||'<p>清单为空。可从下方插件加入账号。</p>':''}<p data-account-message role="status">${escape(accountMessage)}</p>`;
    area.onclick=event=>{
      const button=event.target.closest('button[data-library-action]');if(!button||button.disabled)return;
      const {libraryAction:action,libraryId:id}=button.dataset;
      if(action==='refresh'){const owner=s.owner;library.refresh().catch(failure=>{if(owner===accountSnapshot().owner){accountMessage=failure.message||'刷新失败，请重试。';paintAccount();}});}
      if(action==='restore')accountOperation(id,()=>restore.restore(id));
      if(action==='remove'){
       if(sharedOfficial&&s.items.some(x=>x.id===id&&x.kind==='official')&&items().some(x=>x.id===id&&x.installed))confirmUninstall(id);
       else accountOperation(id,()=>library.remove(id));
      }
      if(action==='browser')openBrowserInstall(window);
      if(action==='import')chooseFile(id);
    };
    area.onchange=event=>{
      const input=event.target;if(!input.matches('input[data-library-action]'))return;
      const enabled=input.checked;
      if(input.dataset.libraryAction==='auto')accountOperation('__auto',()=>library.setAutoRestore(enabled));
      if(input.dataset.libraryAction==='default')accountOperation(input.dataset.libraryId,()=>library.setDefaultEnabled(input.dataset.libraryId,enabled));
    };
    if(focus?.action)[...area.querySelectorAll('[data-library-action]')].find(el=>el.dataset.libraryAction===focus.action&&el.dataset.libraryId===focus.id)?.focus({preventScroll:true});
  }

  function showError(message) { error = message; paintBanner(); }
  function paintBanner() {
    if (!banner) return;
    banner.hidden = !error;
    banner.querySelector('[data-market-message]').textContent = error;
  }
  function operationLabel(id) {
    const operation = busy.get(id);
    if (!operation) return restore.isRestoring(id)?'正在恢复…':'';
    if (operation.kind !== 'install') return operation.kind === 'uninstall' ? '正在卸载…' : operation.kind==='toggle'?'正在更新…':'正在打开…';
    if (!operation.progress) return '准备下载…';
    const {loaded, total, percent} = operation.progress;
    if (percent === 100) return '正在校验与保存…';
    return `${byteLabel(loaded)}${total ? ` / ${byteLabel(total)}` : ''}${percent !== null && percent !== undefined ? ` · ${percent}%` : ''}`;
  }
  function progressMarkup(id) {
    const progress = busy.get(id)?.progress;
    return `<div class="plugin-market-progress"><span data-progress-label>${escape(operationLabel(id))}</span><progress max="100" ${progress?.percent != null ? `value="${progress.percent}"` : ''} aria-label="插件下载进度"></progress></div>`;
  }
  function tagsMarkup(tags) { return tags.map(value => `<span class="plugin-market-tag${value === '官方' ? ' is-official' : ''}">${escape(value)}</span>`).join(''); }
  function communityCard(item){
    const row=item.publication, local=item.installed;
    const button=(action,glyph,label,primary=false)=>`<button type="button" data-id="${escape(item.id)}" data-action="${action}" class="${primary?'plugin-market-primary':''}">${icon(glyph)}${label}</button>`;
    const actions=[];
    const access=scope==='public'?'公开插件':row?.published?'已公开':local?'本机个人插件':'已撤下';
    if(scope==='personal'&&local){
      const enabled=api.getState?.()?.settings?.plugins?.[item.id]?.enabled!==false;
      actions.push(button('uninstall','trash','卸载'));
      if(setEnabled)actions.push(button('toggle',enabled?'pause':'play',enabled?'停用':'启用'));
      if(enabled)actions.push(button('open','play','打开',true));
    }
    const knownPublic=publications.page('public').rows.get(item.id);
    if(scope==='personal'&&local&&community()&&(row?.isOwner||!knownPublic||knownPublic.isOwner))
      actions.push(button('community-publish','upload',row?.published?'更新公开版本':'公开发布'));
    if(row?.published&&row.isOwner)actions.push(button('community-withdraw','remove','撤下'));
    if(row?.published&&!local)actions.push(button('community-install','download','安装',true));
    if(scope==='public'&&local)actions.push(button('view-personal','puzzle','查看本机插件'));
    const message=errors.get(item.id);
    return `<article class="plugin-market-card" data-plugin-id="${escape(item.id)}"><div class="plugin-market-card-heading"><div class="plugin-market-glyph">${icon('puzzle')}</div><div><h3>${escape(item.name)}</h3><span class="plugin-market-version">v${escape(item.version)} · ${access}</span></div></div><p class="plugin-market-description">${escape(item.description)}</p><div class="plugin-market-tags">${tagsMarkup(['第三方',...item.tags.filter(t=>t!=='第三方')])}</div>${message?`<p class="plugin-market-error" role="alert">${escape(message)}</p>`:''}<div class="plugin-market-actions">${busy.has(item.id)?'<span role="status">正在处理…</span>':actions.join('')}</div>${scope==='personal'?accountSaveMarkup(item):''}</article>`;
  }
  function communityAction(action,id){
    const item=items().find(value=>value.id===id);
    if(!item||item.kind!=='sandbox')return;
    const source=community(), owner=signedOwner(), epoch=accountEpoch;
    if(!source){showError('此环境暂无法连接社区目录。');return;}
    if(action!=='community-install'&&!owner){showError('请先登录知星账号，再公开发布插件。');return;}
    const guard=()=>!disposed&&epoch===accountEpoch&&owner===signedOwner();
    const check=()=>{if(!guard())throw new DOMException('账号已切换','AbortError');};
    const row=item.publication;
    const title=action==='community-install'?'安装社区插件':action==='community-withdraw'?'撤下公开插件':row?.published?'更新公开版本':'公开发布插件';
    const note=action==='community-install'?'此第三方插件将在隔离窗口中运行。':action==='community-withdraw'?'撤下后，其他用户将无法从公开市场安装。本机已安装的副本仍可使用。':'所有人都能下载这个插件包及其中的源代码。请确认你有权分享，且文件中没有私人内容或密钥。';
    makeDialog(title,`<h3>${escape(item.name)}</h3><p>v${escape(item.version)} · ${escape(item.id)}</p><p>${escape(note)}</p>`,title,action==='community-install'?'download':action==='community-withdraw'?'remove':'upload',async()=>{
      check();
      if(action==='community-install'){
        const pkg=await source.download(id,{expectedSha256:row.sha256});
        check();
        const pref=accountSnapshot().items.find(value=>value.id===id&&value.kind==='sandbox');
        await importPackage(JSON.stringify(pkg),{createOnly:true,guard,enabled:pref?.enabled!==false});
        if(guard())await remember({...pkg.manifest,kind:'sandbox'});
      }else if(action==='community-withdraw'){
        await source.withdraw(id,{expectedSha256:row.sha256});
      }else{
        const pkg=await store.get(id);check();
        if(!pkg||pkg.manifest.kind!=='sandbox'||pkg.manifest.version!==item.version)
          throw new PluginPackageError('changed','本机插件已更改，请重新确认版本。');
        await source.publish(pkg,{confirmPublic:true,expectedSha256:row?.sha256});
      }
      if(!guard())return;
      await refresh();await publications.load(scope,{reload:true});
    });
  }
  function paintFilters() {
    if (!root) return;
    const focusedTag = document.activeElement?.getAttribute('data-tag');
    const tags = [...new Set(items().flatMap(item => item.tags))];
    if (tag && !tags.includes(tag)) tag = '';
    root.querySelector('[data-market-tags]').innerHTML = [['', '全部标签'], ...tags.map(value => [value, value])].map(([value, title]) => `<button type="button" data-tag="${escape(value)}" aria-pressed="${tag === value}">${escape(title)}</button>`).join('');
    if (focusedTag !== null) [...root.querySelectorAll('[data-tag]')].find(button => button.dataset.tag === focusedTag)?.focus({preventScroll: true});
  }
  function paintList() {
    if (!list || disposed) return;
    const finishMotion=captureListMotion(list,'[data-plugin-id]','data-plugin-id');
    const active = document.activeElement;
    const focusAction = list.contains(active) ? {action: active.dataset.action, id: active.dataset.id} : null;
    const shown = filterPluginCatalog(items(), {search, tag, status});
    const state = api.getState?.()?.settings?.plugins || {};
    list.innerHTML = !loaded ? '<p class="plugin-market-empty" role="status">正在读取插件…</p>' : shown.map(item => {
      if(item.kind==='sandbox')return communityCard(item);
      if(item.kind==='external-browser')return `<article class="plugin-market-card" data-plugin-id="mindstellar-browser"><div class="plugin-market-card-heading"><div class="plugin-market-glyph">${icon('puzzle')}</div><div><h3>知星 Browser</h3><span class="plugin-market-version">外部浏览器扩展 · ${item.version} · ${item.installed?'已连接':'未确认连接'}</span></div></div><p class="plugin-market-description">${item.description}</p><div class="plugin-market-tags">${tagsMarkup(item.tags)}</div><p>外部商店尚未上架</p><div class="plugin-market-actions"><button data-action="browser-install" class="plugin-market-primary">${icon(item.installed?'puzzle':'download')}${item.installed?'安装指引':'安装'}</button></div>${accountSaveMarkup(item)}</article>`;
      const operation = busy.get(item.id)||(restore.isRestoring(item.id)?{kind:'restore'}:null);
      const installed = item.installed;
      const runtime = state[item.id];
      const toggle=setEnabled?`<button type="button" data-action="toggle" data-id="${escape(item.id)}" title="${runtime?.enabled===false?'启用':'停用'}${escape(item.name)}" aria-label="${runtime?.enabled===false?'启用':'停用'}${escape(item.name)}">${icon(runtime?.enabled===false?'play':'pause')}${runtime?.enabled===false?'启用':'停用'}</button>`:'';
      const stateLabel = installed ? runtime?.enabled === false ? '本机已停用' : hasRuntime ? hasRuntime(item.id)?'本机运行中':'本机待启动' : '本机已安装' : runtime?.status === 'installed' ? '待重新安装' : '未安装';
      const repair = installed && item.kind === 'official' && errors.has(item.id) ? `<button type="button" data-action="install" data-id="${escape(item.id)}" title="重新安装，保留已有数据">${icon('refresh')}重新安装</button>` : '';
      return `<article class="plugin-market-card" data-plugin-id="${escape(item.id)}"><div class="plugin-market-card-heading"><div class="plugin-market-glyph">${icon(item.icon || 'shield')}</div><div><h3>${escape(item.name)}</h3><span class="plugin-market-version">v${escape(item.version)} · ${stateLabel}</span></div></div><p class="plugin-market-description">${escape(item.description)}</p><div class="plugin-market-tags">${tagsMarkup(item.tags)}${item.kind === 'sandbox' ? '<span class="plugin-market-tag">第三方</span>' : ''}</div>${errors.has(item.id) ? `<p class="plugin-market-error" role="alert">${escape(errors.get(item.id))}</p>` : ''}<div class="plugin-market-actions">${operation ? `${operation.kind === 'install' ? progressMarkup(item.id) : `<span role="status" class="plugin-market-muted">${operationLabel(item.id)}</span>`}${operation.kind === 'install' ? `<button type="button" data-action="cancel" data-id="${escape(item.id)}" title="取消安装">${icon('close')}取消</button>` : ''}` : installed ? `<button type="button" class="plugin-market-icon" data-action="uninstall" data-id="${escape(item.id)}" title="卸载${escape(item.name)}" aria-label="卸载${escape(item.name)}">${icon('trash')}</button>${item.updateAvailable?`<button type="button" data-action="install" data-id="${escape(item.id)}">${icon('refresh')}更新</button>`:repair}${toggle}<button type="button" class="plugin-market-primary" ${runtime?.enabled===false?'disabled':''} data-action="open" data-id="${escape(item.id)}">${icon('play')}打开</button>` : `<button type="button" class="plugin-market-primary" data-action="install" data-id="${escape(item.id)}">${icon('download')}${accountReady(accountSnapshot())&&!accountSnapshot().items.some(x=>x.id===item.id)?'安装并加入我的插件':'安装'}</button>`}</div>${accountSaveMarkup(item)}</article>`;
    }).join('') || '<p class="plugin-market-empty">没有匹配的插件，试试其他关键词或标签。</p>';
    root.querySelector('[data-market-count]').textContent = loaded ? `${shown.length} 个插件` : '';
    if (focusAction?.action) [...list.querySelectorAll('[data-action]')].find(button => button.dataset.action === focusAction.action && button.dataset.id === focusAction.id)?.focus({preventScroll: true});
    finishMotion();
  }
  async function refresh() {
    if (disposed) return;
    const ticket = ++generation;
    try {
      const next = await store.list();
      if (disposed || ticket !== generation) return;
      packages = next;
      loaded = true;
      paintFilters(); paintList();paintAccount();paintDirectory();
    } catch (failure) { if (!disposed && ticket === generation) { loaded = true; showError(userError(failure)); paintList(); } }
  }
  function reportProgress(id, progress) {
    const operation = busy.get(id);
    if (!operation) return;
    operation.progress = progress;
    if (!list || disposed) return;
    const card = [...list.querySelectorAll('[data-plugin-id]')].find(card => card.dataset.pluginId === id);
    if (!card) return;
    const label = card.querySelector('[data-progress-label]');
    if (label) label.textContent = operationLabel(id);
    const meter = card.querySelector('progress');
    if (meter && progress.percent != null) meter.value = progress.percent;
    else meter?.removeAttribute('value');
  }
  async function run(id, kind, callback) {
    if (busy.has(id)) return;
    const controller = new AbortController();
    busy.set(id, {kind, controller}); errors.delete(id); paintList();
    try { await callback(controller); }
    catch (failure) { errors.set(id, userError(failure)); }
    finally { busy.delete(id); await refresh(); }
  }
  function closeDialog() { if (dialog) { const node=dialog;dialog=undefined;dismissInteractionLayer(node); } }
  function makeDialog(title, content, confirmTitle, confirmIcon, onConfirm) {
    closeDialog();
    document.querySelectorAll('dialog[data-motion-exit]').forEach(node=>node.remove());
    const previousFocus = document.activeElement;
    const node = document.createElement('dialog');
    dialog = node; node.className = 'plugin-market-dialog';
    node.setAttribute('aria-labelledby', 'plugin-market-dialog-title');
    node.innerHTML = `<header><h3 id="plugin-market-dialog-title">${escape(title)}</h3><button type="button" class="plugin-market-icon" data-dialog-close title="关闭" aria-label="关闭">${icon('close')}</button></header>${content}<p class="plugin-market-error" data-dialog-error role="alert"></p><footer><button type="button" data-dialog-cancel>${icon('close')}取消</button><button type="button" class="plugin-market-primary" data-dialog-confirm>${icon(confirmIcon)}${escape(confirmTitle)}</button></footer>`;
    node.querySelector('[data-dialog-close]').onclick = closeDialog;
    node.querySelector('[data-dialog-cancel]').onclick = closeDialog;
    node.addEventListener('cancel',event=>{event.preventDefault();closeDialog();});
    node.addEventListener('close', () => { if(node.dataset.motionExit===undefined)dismissInteractionLayer(node);if (dialog === node) dialog = undefined; if (!dialog && previousFocus?.isConnected) previousFocus.focus({preventScroll: true}); }, {once: true});
    node.addEventListener('click', event => { if (event.target === node) { const box = node.getBoundingClientRect(); if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) closeDialog(); } });
    node.querySelector('[data-dialog-confirm]').onclick = async () => {
      const button = node.querySelector('[data-dialog-confirm]');
      if (button.disabled) return;
      button.disabled = true;
      node.querySelector('[data-dialog-error]').textContent = '';
      try { await onConfirm(); if (dialog === node) closeDialog(); }
      catch (failure) { node.querySelector('[data-dialog-error]').textContent = userError(failure); }
      finally { button.disabled = false; }
    };
    document.body.append(node); node.showModal(); node.querySelector('[data-dialog-cancel]').focus();
  }
  function confirmUninstall(id) {
    const item = items().find(item => item.id === id);
    if (!item || busy.has(id)) return;
    const consequence = id === 'ai-advisor' ? '保存的连接凭据会撤销，定时任务和自主行动会停止。聊天、自定义设置和学习数据保留。' : '已有学习记录和插件数据会保留，重新安装后可继续使用。';
    const removal=sharedOfficial&&signedOwner()&&item.kind==='official'?'从账号和已同步设备移除插件。':'删除此设备上的插件代码。';
    makeDialog(`卸载${item.name}`, `<p>${removal}${consequence}</p>`, '卸载', 'trash', async () => {
      busy.set(id, {kind: 'uninstall'}); errors.delete(id); paintList();
      try { await uninstall(id); }
      finally { busy.delete(id); await refresh(); }
    });
  }
  function chooseFile(expectedId=null) {
    pendingImport={expectedId,epoch:accountEpoch};
    root.querySelector('[data-market-file]').click();
  }
  async function previewFile(file) {
    const choice=pendingImport||{epoch:accountEpoch};
    pendingImport=null;
    if (!file) return;
    try {
      if (!/\.mindplugin$/i.test(file.name)) throw new PluginPackageError('invalid_extension', '请选择 .mindplugin 插件文件。');
      if (file.size > PLUGIN_PACKAGE_MAX_BYTES) throw new PluginPackageError('too_large', '插件包超过 32 MB，请选择较小的文件。');
      const text = await file.text();
      const {manifest} = parsePluginPackage(text);
      if (disposed||choice.epoch!==accountEpoch) return;
      if (choice.expectedId && manifest.id!==choice.expectedId)
        throw new PluginPackageError('id_mismatch','所选文件属于其他插件，请选择该插件的原始文件。');
      const exists = packages.some(pkg => pkg.manifest.id === manifest.id);
      makeDialog(exists ? '更新第三方插件' : '导入第三方插件', `<h3>${escape(manifest.name)}</h3><dl><dt>版本</dt><dd>${escape(manifest.version)}</dd><dt>来源</dt><dd>本地文件 · 第三方</dd><dt>大小</dt><dd>${byteLabel(file.size)}</dd></dl><p>${escape(manifest.description)}</p><div class="plugin-market-tags">${tagsMarkup(manifest.tags)}</div><p class="plugin-market-muted">此插件将在隔离窗口中运行，只能保存自己的数据，不能读取学习记录或其他插件数据。请仅安装你信任的来源。${exists ? '同名插件的代码将被替换，已有数据会保留。' : ''}</p>`, exists ? '更新插件' : accountReady(accountSnapshot())?'安装并加入我的插件':'安装插件', 'download', async () => {
        const owner=currentOwner(),ticket=accountEpoch;
        const preference=accountSnapshot().items.find(item=>item.kind==='sandbox'&&item.id===manifest.id);
        await importPackage(text,{enabled:preference?.enabled!==false});
        await refresh();
        if(ticket===accountEpoch)changeScope('personal');
        if(owner&&ticket===accountEpoch&&owner===currentOwner())await remember({...manifest,kind:'sandbox'});
      });
    } catch (failure) { showError(userError(failure)); }
  }
  function render(target) {
    if (disposed || !target) return;
    host = target;
    probeBrowserConnection(window);
    installPluginMarketplaceStyles(document);installAccountPluginMarketStyles(document);
    if (root?.parentElement !== host) {
      host.innerHTML = `<section class="plugin-marketplace" aria-label="插件市场"><header class="plugin-market-heading"><h2>插件市场</h2><div class="plugin-market-heading-actions"><button type="button" data-market-create>${icon('sparkles')}AI 制作插件</button><button type="button" data-market-import title="导入 .mindplugin 插件">${icon('upload')}导入插件</button></div><input type="file" data-market-file accept=".mindplugin" hidden></header><div class="plugin-market-scope" role="group" aria-label="市场范围">${[['public','公开市场'],['personal','个人插件']].map(([value,label])=>`<button type="button" data-market-scope="${value}" aria-pressed="${value===scope}">${label}</button>`).join('')}</div><section data-account-library ${scope==='personal'?'':'hidden'}></section><div class="plugin-market-tools"><label class="plugin-market-search">${icon('search')}<input type="search" data-market-search aria-label="搜索插件名称、介绍或标签" placeholder="搜索插件或标签" value="${escape(search)}"></label><div class="plugin-market-filters" data-market-status role="group" aria-label="安装状态">${[['all', '全部'], ['installed', '已安装']].map(([value, label]) => `<button type="button" data-status="${value}" aria-pressed="${status === value}">${label}</button>`).join('')}</div></div><div class="plugin-market-filters" data-market-tags role="group" aria-label="插件标签"></div><div class="plugin-market-banner" hidden role="alert"><p class="plugin-market-error" data-market-message></p><button type="button" data-market-dismiss class="plugin-market-icon" aria-label="关闭提示" title="关闭提示">${icon('close')}</button></div><div class="plugin-market-summary"><span class="plugin-market-muted" data-market-count aria-live="polite"></span><span class="plugin-market-directory" data-market-directory role="status"></span></div><div class="plugin-market-list" data-market-list></div></section>`;
      root = host.querySelector('.plugin-marketplace'); list = root.querySelector('[data-market-list]'); banner = root.querySelector('.plugin-market-banner');
      root.querySelector('[data-market-search]').oninput = event => { search = event.target.value; paintList(); };
      root.querySelector('[data-market-import]').onclick = () => chooseFile();
      root.querySelector('[data-market-file]').onchange = event => { const file = event.target.files[0]; event.target.value = ''; previewFile(file); };
      root.querySelector('[data-market-dismiss]').onclick = () => showError('');
      root.onclick = event => {
        const button = event.target.closest('button');
        if (!button || !root.contains(button)) return;
        if(button.hasAttribute('data-market-scope')){changeScope(button.dataset.marketScope);return;}
        if(button.hasAttribute('data-directory-load')){void publications.load(scope,button.dataset.directoryLoad==='more'?{more:true}:{reload:true});return;}
        if(button.hasAttribute('data-market-create')){
          if(!packages.some(p=>p.manifest.id==='ai-advisor')){showError('请先安装 AI 顾问插件。也可以使用其他 Agent 平台制作 .mindplugin 文件，再点「导入插件」。');return;}
          if(api.getState?.()?.settings?.plugins?.['ai-advisor']?.enabled===false){showError('请先启用已安装的 AI 顾问插件，再开始制作。');return;}
          if(!startPluginCreation){showError('请更新 AI 顾问插件后重试。');return;}
          button.disabled=true;showError('');
          Promise.resolve().then(startPluginCreation).catch(failure=>showError(userError(failure))).finally(()=>{button.disabled=false;});
          return;
        }
        if (button.hasAttribute('data-tag')) { tag = button.dataset.tag; paintFilters(); paintList(); }
        if (button.hasAttribute('data-status')) { status = button.dataset.status; root.querySelectorAll('[data-status]').forEach(control => control.setAttribute('aria-pressed', control.dataset.status === status)); paintList(); }
        const {action, id} = button.dataset;
        if(action?.startsWith('community-')){communityAction(action,id);return;}
        if(action==='view-personal'){changeScope('personal');return;}
        if(action==='browser-install')openBrowserInstall(window);
        if (action === 'account-add') accountOperation(id,()=>remember(items().find(item=>item.id===id)));
        if (action === 'install') run(id, 'install', async controller => {const owner=currentOwner(),ticket=accountEpoch,item=catalog.find(p=>p.id===id);await install(id, {enabled:api.getState().settings?.plugins?.[id]?.status!=='installed'||api.getState().settings.plugins[id].enabled!==false,signal: controller.signal, onProgress: progress => reportProgress(id, progress)});if(!sharedOfficial&&owner&&ticket===accountEpoch&&owner===currentOwner())await remember({...item,kind:'official'});});
        if (action === 'cancel') busy.get(id)?.controller?.abort();
        if (action === 'open') run(id, 'open', () => open(id));
        if (action === 'uninstall') confirmUninstall(id);
        if (action === 'toggle' && setEnabled) run(id,'toggle',()=>setEnabled(id,api.getState().settings.plugins[id]?.enabled===false));
      };
    }
    paintFilters(); paintBanner(); paintList();paintAccount();paintDirectory();void publications.load(scope);
    return refresh();
  }
  function dispose() {
    disposed = true; generation++;unsubscribeLibrary();restore.dispose();
    window?.removeEventListener('mindstellar-state-changed', signalListener);
    window?.removeEventListener('mindstellar-browser-connection', signalListener);
    for (const operation of busy.values()) operation.controller?.abort();
    publications.reset();busy.clear(); closeDialog(); root?.remove(); host = root = list = banner = undefined;
  }
  async function focusCard(id){
    if(!root)return;
    if(scope!=='public'||search||tag||status!=='all')changeScope('public');
    if(!loaded)await refresh();
    const card=[...list.querySelectorAll('[data-plugin-id]')].find(item=>item.dataset.pluginId===id);
    card?.scrollIntoView({block:'center'});card?.querySelector('.plugin-market-primary:not(:disabled),[data-action=toggle]')?.focus({preventScroll:true});
  }
  return {render, refresh, focusCard, dispose};
}
