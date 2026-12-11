import {normalizeReminders} from './reminders-domain.mjs';

const PREFIX = 'mindstellar-index-';
const LEGACY_FILE = /^mindstellar-(?:index|revision)-[0-9a-z-]+\.json$/;
export const CURRENT = '知星数据.json';
export const PREVIOUS = '知星数据（上一版）.json';
export const STAGED = '知星数据（暂存）.json';
export const isRollingFile = name => [CURRENT, PREVIOUS, STAGED].includes(name);
export const DIRECTORY_FILE = /^(?:mindstellar-(?:index|revision)-[0-9a-z-]+|知星数据(?:（上一版）|（暂存）)?)\.json$/u;
export function unwrapDirectoryBackup(value) {
  if (!value || !Object.hasOwn(value, '实时数据')) return value;
  if (value.实时数据 !== true || value.格式版本 !== 1 ||
      typeof value.保存时间 !== 'string' || !Number.isFinite(Date.parse(value.保存时间)) ||
      !value.数据 || typeof value.数据 !== 'object' || Array.isArray(value.数据)) {
    throw Error('实时数据备份格式无效，请选择有效副本。');
  }
  return value.数据;
}
const wrap = (data, time) => JSON.stringify({实时数据:true, 格式版本:1, 保存时间:time, 数据:data}, null, 2) + '\n';
const permissionError = error => /NotAllowed|Security|EACCES|EPERM|permission/i.test(error?.name+' '+error?.code);
const canonical = value => Array.isArray(value) ? value.map(canonical) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key=>[key,canonical(value[key])])) : value;
const MAX_BYTES = 30 * 1024 * 1024;
export function directoryError(error) {
  if (error?.directoryMessage) return error;
  const code = error?.name + ' ' + error?.code;
  const message = /NotAllowed|Security|EACCES|EPERM|permission/i.test(code) ? '目录访问权限已失效，请点击重试重新授权，或重新选择目录。'
    : /Quota|ENOSPC|space/i.test(code) ? '目录空间不足，请释放空间后重试，或选择其他目录。'
    : '目录读写未完成，现有数据和上次有效备份仍保留。请检查目录连接、可用空间与权限后重试，或重新选择目录。';
  return Object.assign(new Error(message, {cause:error}), {directoryMessage:true});
}
export async function directoryHash(text) {
  return [...new Uint8Array(await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)))].map(v=>v.toString(16).padStart(2,'0')).join('');
}
export async function stateFingerprint(state) {
  // The reminder scheduler updates this checkpoint on startup/ticks. Keep it in
  // the verified backup bytes, but do not treat it as a user-data conflict.
  const comparable={...state};
  comparable.reminders={...(state.reminders??normalizeReminders())};
  delete comparable.reminders.lastTick;
  return directoryHash(JSON.stringify(canonical(comparable)));
}
async function verify(adapter, name, validate) {
  const index = JSON.parse(await adapter.read(name));
  if(index.schema !== 'mindstellar.directory.v1' || !LEGACY_FILE.test(index.revision) || !index.revision.startsWith('mindstellar-revision-') || !/^[a-f0-9]{64}$/.test(index.hash) || !Number.isFinite(Date.parse(index.createdAt))) throw Error('invalid index');
  const text = await adapter.read(index.revision);
  if(new TextEncoder().encode(text).length > MAX_BYTES || await directoryHash(text) !== index.hash) throw Error('invalid revision');
  validate(text);
  return {...index, index:name, text, legacy:true};
}
async function readSlot(adapter, name, validate) {
  const storedText=await adapter.read(name);
  if(new TextEncoder().encode(storedText).length>MAX_BYTES)throw Error('too large');
  const wrapper=JSON.parse(storedText), data=unwrapDirectoryBackup(wrapper);
  if(data===wrapper)throw Error('missing wrapper');
  const text=JSON.stringify(data);
  validate(text);
  return {revision:name,index:name,createdAt:wrapper.保存时间,hash:await directoryHash(storedText),text,storedText};
}

export async function readDirectoryHistory(adapter, validate) {
  const names=await adapter.list(), result=[];
  for(const name of names) {
    try {
      if(name===CURRENT||name===PREVIOUS)result.push(await readSlot(adapter,name,validate));
      else if(LEGACY_FILE.test(name)&&name.startsWith(PREFIX))result.push(await verify(adapter,name,validate));
    }catch(error){if(permissionError(error))throw error;}
  }
  return result.sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)||
    Number(Boolean(a.legacy))-Number(Boolean(b.legacy))||b.index.localeCompare(a.index));
}

export function createLocalDirectoryService({
  getState,validate,restore,isPristine=()=>false,persist=async()=>{},onStatus=()=>{},debounceMs=1200,maxWaitMs=5000
}={}) {
  let adapter=null, baseline=null, tail=Promise.resolve(), debounce, maximum, disposed=false, requiresResolution=false;
  let status={directory:'',phase:'unconfigured',lastSuccess:null,dataSaved:null,error:''};
  const emit=next=>{status={...status,...next};onStatus({...status});};
  const clear=()=>{clearTimeout(debounce);clearTimeout(maximum);debounce=maximum=undefined;};
  const exclusive=fn=>{
    const pending=tail.then(()=>globalThis.navigator?.locks?.request
      ? navigator.locks.request('mindstellar-rolling-directory',fn) : fn());
    tail=pending.catch(()=>{});
    return pending;
  };
  const diff=latest=>{
    baseline=latest?.hash??null;
    requiresResolution=true;
    emit({phase:'different',lastSuccess:latest?.createdAt??null,error:''});
  };
  async function writeVerified(target,name,content) {
    await target.write(name,content);
    const verified=await readSlot(target,name,validate);
    if(verified.storedText!==content)throw Error('readback mismatch');
    return verified;
  }
  async function commit(target,history) {
    const text=JSON.stringify(getState()), data=JSON.parse(text);
    validate(text);
    const [latest]=history;
    const same=latest&&await stateFingerprint(data)===await stateFingerprint(JSON.parse(latest.text));
    if(latest?.revision===CURRENT&&same)return latest;
    const time=new Date(Math.max(Date.now(),(Date.parse(latest?.createdAt)||0)+1)).toISOString();
    const content=wrap(data,time);
    if(new TextEncoder().encode(content).length>MAX_BYTES)throw Error('too large');
    emit({phase:'saving',error:''});
    await writeVerified(target,STAGED,content);
    const prior=same&&latest?.legacy ? history[1]??latest : latest;
    if(prior&&prior.revision!==PREVIOUS) {
      await writeVerified(target,PREVIOUS,prior.storedText??wrap(JSON.parse(prior.text),prior.createdAt));
    }
    let verified;
    if(target.promote) {
      await target.promote(content);
      verified=await readSlot(target,CURRENT,validate);
      if(verified.storedText!==content)throw Error('readback mismatch');
    } else {
      verified=await writeVerified(target,CURRENT,content);
      await target.remove(STAGED).catch(()=>{});
    }
    return verified;
  }
  function saved(latest) {
    baseline=latest?.hash??null;requiresResolution=false;
    emit({phase:latest?'updated':'ready',lastSuccess:latest?.createdAt??null,error:''});
  }
  function connect(target) {return exclusive(async()=>{
    adapter=target;baseline=null;requiresResolution=true;emit({directory:target.label,phase:'checking',error:''});
    try {
      const initial=structuredClone(getState()), initialHash=await stateFingerprint(initial);
      const history=await readDirectoryHistory(target,validate),[latest]=history;
      baseline=latest?.hash??null;
      if(!latest){saved(null);if(status.dataSaved)changed();return;}
      const snapshot=structuredClone(getState());
      const currentHash=await stateFingerprint(snapshot);
      if(currentHash!==await stateFingerprint(JSON.parse(latest.text))) {
        if(!restore||currentHash!==initialHash||!await isPristine(initial)){diff(latest);return;}
        await restore(latest.text,snapshot);
      }
      saved(latest.legacy ? await commit(target,history) : latest);
    }catch(error){emit({phase:'error',error:directoryError(error).message});}
  });}
  function switchDirectory(target) {
    clear();return exclusive(async()=>{
      const previous={...status};
      try {
        const history=await readDirectoryHistory(target,validate),[latest]=history;
        const matches=!latest||await stateFingerprint(getState())===await stateFingerprint(JSON.parse(latest.text));
        const verified=matches?await commit(target,history):latest;
        await persist(target);adapter=target;
        emit({directory:target.label});
        if(matches)saved(verified);else diff(latest);
      }catch(error){emit({...previous,phase:'error',error:directoryError(error).message});throw directoryError(error);}
    });
  }
  function flush({automatic=false,resolveConflict=false}={}) {
    clear();return exclusive(async()=>{
      if(!adapter||disposed||(automatic&&requiresResolution))return;
      try {
        const history=await readDirectoryHistory(adapter,validate),[latest]=history;
        const external=(latest?.hash??null)!==baseline;
        const matches=latest&&await stateFingerprint(getState())===await stateFingerprint(JSON.parse(latest.text));
        if((external||requiresResolution)&&!matches&&(automatic||!resolveConflict||external)){diff(latest);return;}
        saved(await commit(adapter,history));
      }catch(error){emit({phase:'error',error:directoryError(error).message});throw directoryError(error);}
    });
  }
  function changed() {
    if(disposed)return;
    emit({dataSaved:new Date().toISOString(),...(adapter?{phase:requiresResolution?(status.phase==='checking'?'checking':'different'):'pending'}:{})});
    if(!adapter||requiresResolution)return;
    clearTimeout(debounce);debounce=setTimeout(()=>void flush({automatic:true}).catch(()=>{}),debounceMs);
    if(!maximum)maximum=setTimeout(()=>void flush({automatic:true}).catch(()=>{}),maxWaitMs);
  }
  async function legacyPreview() {
    const target=adapter;
    if(!target)return null;
    const history=await readDirectoryHistory(target,validate),[latest]=history;
    if(latest?.revision!==CURRENT||latest.hash!==baseline||requiresResolution)return null;
    return {target,items:history.filter(item=>item.legacy).map(({index,revision,hash})=>({index,revision,hash}))};
  }
  function cleanLegacy(preview) {
    return exclusive(async()=>{
      const fresh=await legacyPreview();
      if(!fresh||fresh.target!==preview.target||JSON.stringify(fresh.items)!==JSON.stringify(preview.items)) {
        throw Object.assign(Error('目录内容已变化，请重新预览后确认。'),{directoryMessage:true});
      }
      for(const {index} of fresh.items)await fresh.target.remove(index);
      for(const revision of new Set(fresh.items.map(item=>item.revision)))await fresh.target.remove(revision);
    });
  }
  return {connect,switchDirectory,flush,changed,legacyPreview,cleanLegacy,status:()=>({...status}),
    history:async(target=adapter)=>target?readDirectoryHistory(target,validate):[],
    authorize:()=>adapter?.authorize?.(),dispose(){disposed=true;clear();}};
}
