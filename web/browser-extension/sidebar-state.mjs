export const channel = 'mindstellar-sidebar/v1';
export const caps = ['read','operate'];
export function publicUrl(value) {
  try {
    const url = new URL(value);
    if (['http:','https:'].includes(url.protocol) && !url.username && !url.password) return url;
  } catch {}
  return null;
}
export const grantKey = (origin,capability) => 'sidebar-grant/'+capability+'/'+origin;
export const onceKey = (session,origin,capability) => 'sidebar-once/'+session+'/'+capability+'/'+origin;
export const hostPattern = origin => {const url=new URL(origin);return url.protocol+'//'+url.hostname+'/*';};
const hostKey = pattern=>'sidebar-managed-host/'+pattern;
export async function rememberHost(chrome,origin){
  await chrome.storage.local.set({[hostKey(hostPattern(origin))]:true});
}
export async function releaseUnusedHosts(chrome){
  const [data,session]=await Promise.all([chrome.storage.local.get(null),chrome.storage.session.get(null)]);
  if(data.modules?.flow)return;
  const needed=new Set();
  for(const [key,value] of Object.entries({...data,...session})){
    const match=/^sidebar-(?:grant\/|once\/[^/]+\/)(?:read|operate)\/(https?:\/\/.+)$/.exec(key);
    if(value===true&&match)needed.add(hostPattern(match[1]));
  }
  for(const key of Object.keys(data).filter(key=>key.startsWith('sidebar-managed-host/'))){
    const pattern=key.slice('sidebar-managed-host/'.length);
    if(needed.has(pattern))continue;
    await chrome.permissions.remove({origins:[pattern]}).catch(()=>{});
    await chrome.storage.local.remove(key);
  }
}
export async function listPermissions(chrome,currentOrigin=null) {
  const [always,once] = await Promise.all([chrome.storage.local.get(null),chrome.storage.session.get(null)]);
  const rows = new Map();
  for (const [key,value] of [...Object.entries(once),...Object.entries(always)]) {
    if (value !== true) continue;
    const match = /^(?:sidebar-grant\/|sidebar-once\/[^/]+\/)(read|operate)\/(https?:\/\/.+)$/.exec(key);
    if (!match) continue;
    const [,capability,origin] = match;
    const row = rows.get(origin) || {origin,read:null,operate:null};
    row[capability] = key.startsWith('sidebar-grant/') ? 'always' : 'once';
    rows.set(origin,row);
  }
  return {grants:[...rows.values()],currentOrigin};
}
export async function revoke(chrome,origin,capability) {
  if (publicUrl(origin)?.origin !== origin || (capability && !caps.includes(capability))) throw Error('请选择要撤销的网站权限');
  const names = capability ? [capability] : caps;
  const keys = Object.keys(await chrome.storage.session.get(null)).filter(key=>key.startsWith('sidebar-once/') && names.some(cap=>key.endsWith('/'+cap+'/'+origin)));
  await Promise.all([chrome.storage.local.remove(names.map(cap=>grantKey(origin,cap))),chrome.storage.session.remove(keys)]);
  await releaseUnusedHosts(chrome);
  return {revoked:true};
}
export async function endSession(chrome,session) {
  const keys = Object.keys(await chrome.storage.session.get(null)).filter(key=>key.startsWith('sidebar-once/'+session+'/')||key.startsWith('sidebar-once/'+session+'.'));
  await chrome.storage.session.remove(keys);
  await releaseUnusedHosts(chrome);
}
