const empty = () => ({supported: false, signedIn: false, status: 'unavailable', owner: null, items: [], autoRestore: false});
const invalid = () => new Error('插件清单信息无效，请刷新后重试。');
function validateId(id) {
  if (typeof id !== 'string' || id.length > 64 || !/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/.test(id)
    || ['constructor', 'prototype'].includes(id)) throw invalid();
  return id;
}
function boolean(value) {
  if (typeof value !== 'boolean') throw invalid();
  return value;
}
function metadata(item) {
  const id = validateId(item?.id);
  if (typeof item.name !== 'string' || !item.name.trim() || item.name.length > 120
    || !['official', 'sandbox', 'external-browser'].includes(item.kind)) throw invalid();
  return {id, name: item.name, kind: item.kind, enabled: boolean(item.enabled)};
}

export function createAccountPluginLibrary({storage=globalThis.localStorage}={}) {
  let state = empty();
  let manager = null, generation = 0, readNumber = 0, activeReads=0, writes = Promise.resolve(), detach;
  const listeners = new Set();
  const getSnapshot = () => ({...state, items: state.items.map(item => ({...item}))});
  function emit(patch) {
    state = {...state, ...patch};
    for (const fn of listeners) fn(getSnapshot());
  }
  function sameAccount(ticket, owner) {
    return generation === ticket && state.owner === owner && owner !== null;
  }
  const prefix=owner=>'mindstellar.plugins.pending/'+encodeURIComponent(owner)+'/';
  let deliveries=Promise.resolve();
  async function deliver(owner,ticket){
    if(!storage)return;
    const keys=Array.from({length:storage.length},(_,i)=>storage.key(i)).filter(k=>k?.startsWith(prefix(owner)));
    for(const key of keys){
      if(!sameAccount(ticket,owner))return;
      const raw=storage.getItem(key);
      if(!raw)continue;
      const {id,item}=JSON.parse(raw);
      validateId(id);
      if(item){
        const plugin=metadata(item);
        if(plugin.kind!=='official'||plugin.id!==id)throw invalid();
        await manager.pluginLibraryRequest(owner,'add',plugin);
        if(!sameAccount(ticket,owner)||raw!==storage.getItem(key))continue;
        await manager.pluginLibraryRequest(owner,'enabled',{id,enabled:plugin.enabled});
      }else await manager.pluginLibraryRequest(owner,'remove',{id});
      if(storage.getItem(key)===raw)storage.removeItem(key);
    }
  }
  function drain(owner,ticket){
    const work=()=>deliver(owner,ticket);
    const run=()=>globalThis.navigator?.locks&&storage
      ?globalThis.navigator.locks.request(prefix(owner),work):work();
    deliveries=deliveries.catch(()=>{}).then(run);
    return deliveries;
  }
  async function refresh() {
    if (!state.owner) return getSnapshot();
    const owner = state.owner, ticket = generation, read = ++readNumber;
    activeReads++;
    try {
      await drain(owner,ticket);
      if(!sameAccount(ticket,owner))return getSnapshot();
      const data = await manager.pluginLibraryRequest(owner, 'list');
      if (sameAccount(ticket, owner) && read === readNumber)
        emit({items: data.items.map(metadata), autoRestore: data.autoRestore === true, status: 'ready'});
    } catch {
      if (sameAccount(ticket, owner) && read === readNumber) emit({status: 'error', autoRestore: false});
    }finally{activeReads--;}
    return getSnapshot();
  }
  function bind(account, events = globalThis.window) {
    detach?.();
    manager = account?.pluginLibraryRequest ? account : null;
    function changed(next = manager?.getState()) {
      const owner = ['signed-in','offline'].includes(next?.status) ? next.user?.id || null : null;
      if (owner === state.owner && state.supported === !!manager) return;
      ++generation;
      writes = Promise.resolve();
      emit({...empty(), supported: !!manager, signedIn: !!owner, owner,
        status: owner ? 'loading' : manager ? 'signed-out' : 'unavailable'});
      if (owner) void refresh();
    }
    const off = manager?.subscribe(changed);
    const wake = () => { if (state.owner) void refresh(); };
    const notified=event=>{if(event.key==='mindstellar.plugins.changed'||event.type==='mindstellar-plugin-library-changed')wake();};
    const poll=manager&&events?.setInterval?.(()=>{if(!activeReads&&events.navigator?.onLine!==false&&events.document?.visibilityState!=='hidden')wake();},8000);
    events?.addEventListener('online', wake);
    events?.addEventListener('focus', wake);
    events?.addEventListener('storage',notified);
    events?.addEventListener('mindstellar-plugin-library-changed',notified);
    const release = () => {
      if (detach !== release) return;
      off?.();
      events?.removeEventListener('online', wake);
      events?.removeEventListener('focus', wake);
      events?.removeEventListener('storage',notified);
      events?.removeEventListener('mindstellar-plugin-library-changed',notified);
      if(poll)events.clearInterval(poll);
      detach = manager = null;
      ++generation;
      emit(empty());
    };
    detach = release;
    changed();
    return release;
  }
  function mutate(action, payload) {
    const ticket = generation, owner = state.owner;
    const work = writes.then(async () => {
      if (!sameAccount(ticket, owner)) throw new Error('请确认当前登录账号后重试。');
      try { await manager.pluginLibraryRequest(owner, action, payload); }
      catch {
        if (!sameAccount(ticket, owner)) throw new Error('账号已切换，请重新操作。');
        throw new Error('未能确认插件清单已同步，请检查网络并刷新清单。');
      }
      if (!sameAccount(ticket, owner)) throw new Error('账号已切换，请重新操作。');
      const confirmed = await refresh();
      if (!sameAccount(ticket, owner)) throw new Error('账号已切换，请重新操作。');
      if (confirmed.status !== 'ready') throw new Error('更改已提交，请刷新确认最新插件清单。');
    });
    writes = work.catch(() => {});
    return work;
  }
  return {
    getSnapshot, refresh, bind,
    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },
    async saveOfficial(owner,id,item){
      if(!owner||owner!==state.owner)throw new Error('账号已切换，请重新操作。');
      validateId(id);
      const value=item?metadata(item):null;
      if(value&&(value.id!==id||value.kind!=='official'))throw invalid();
      storage.setItem(prefix(owner)+id,JSON.stringify({id,item:value,revision:crypto.randomUUID()}));
      return refresh();
    },
    add: item => mutate('add', metadata(item)),
    remove: id => mutate('remove', {id: validateId(id)}),
    setDefaultEnabled: (id, enabled) => mutate('enabled', {id: validateId(id), enabled: boolean(enabled)}),
    setAutoRestore: enabled => mutate('autoRestore', {enabled: boolean(enabled)})
  };
}

// The importer and workspace are bundled separately and run in the same page.
const libraryKey = Symbol.for('mindstellar.accountPluginLibrary.v1');
export const accountPluginLibrary = globalThis[libraryKey] ??= createAccountPluginLibrary();
