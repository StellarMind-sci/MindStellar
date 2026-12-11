import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {parsePluginPackage} from '../../modules/plugin-packages.mjs';

// Shared HTTP publication fixture: real browser clients/host/store/validator, synthetic
// account identities and server catalog. This is not evidence of deployed SQL/RLS.
export async function startCommunityMarketFixture(){
 const rows=new Map(),requests=[],modelReplies=[],modelRequests=[];
 const html=`<!doctype html><html lang="zh"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>:root{--sans:system-ui;--bg:#f5f6f8;--bg-card:#fff;--soft-surface:#fffdf8;--soft-line:#ddd;--bg-elev:#edf0f5;--text:#253047;--text-muted:#627088;--border:#dce1e9;--accent:#3f63c7;--accent-ink:#3457b5;font:16px/1.5 system-ui}*{box-sizing:border-box}body{margin:0;padding:16px;background:var(--bg);color:var(--text)}main{max-width:1050px;margin:auto}.page{display:none}.page.active{display:block}</style><main id="market" class="page active"></main><script type="module">
 import {initializePluginHost} from '/modules/plugin-host.mjs';
 import {createCommunityPlugins,createCommunityContext} from '/modules/community-plugins.mjs';
 import {accountPluginLibrary} from '/modules/account-plugin-library.mjs';
 window.actor=new URL(location.href).searchParams.get('actor')||null;
 window.state=JSON.parse(localStorage.getItem('market-state')||'{"settings":{"plugins":{}},"tasks":[],"sessions":[],"sp":0}');
 const listeners=new Set(),prefs=new Map();window.toastMessages=[];
 const accountState=()=>({status:actor?'signed-in':'signed-out',user:actor?{id:actor}:null});
 const accountManager={getState:accountState,subscribe:fn=>{listeners.add(fn);return()=>listeners.delete(fn)},async pluginLibraryRequest(owner,action,payload){
  if(owner!==actor)throw Error('账号已切换');const data=prefs.get(owner)||{items:[],autoRestore:false};prefs.set(owner,data);
  if(action==='add')data.items=[...data.items.filter(x=>x.id!==payload.id),payload];
  if(action==='remove')data.items=data.items.filter(x=>x.id!==payload.id);
  if(action==='enabled')data.items.find(x=>x.id===payload.id).enabled=payload.enabled;
  if(action==='autoRestore')data.autoRestore=payload.enabled;return structuredClone(data);
 }};accountPluginLibrary.bind(accountManager);
 window.setActor=value=>{actor=value;for(const fn of listeners)fn(accountState())};
 const communityPlugins=createCommunityPlugins({getContext(authenticated){
  const owner=actor;if(authenticated&&!owner)throw {code:'community_login_required'};
  const client={auth:{getSession:async()=>({data:{session:actor?{user:{id:actor}}:null}})},rpc(name,args){
   let signal;const query={abortSignal(value){signal=value;return query},then(resolve,reject){return fetch('/qa/'+name,{method:'POST',headers:{'Content-Type':'application/json','X-Test-Actor':owner||''},body:JSON.stringify(args),signal}).then(response=>response.json()).then(resolve,reject)}};return query;
  }};
  return createCommunityContext({client,owner,assertCurrent:()=>{if(actor!==owner)throw {code:'session_changed'}}});
 }});
 const navigate=id=>{document.querySelectorAll('.page').forEach(el=>el.classList.toggle('active',el.id==='page-'+id||(id==='market'&&el.id==='market')));};
 window.api={getState:()=>state,commit:async(fn,{guard}={})=>{guard?.();const draft=structuredClone(state);fn(draft);guard?.();state=draft;localStorage.setItem('market-state',JSON.stringify(state));window.dispatchEvent(new Event('mindstellar-state-changed'));return true;},workspace:{navigate,settings:()=>navigate('market')},toast:message=>toastMessages.push(message),refresh:()=>{},refreshSettings:()=>{}};
 window.MindStellarExperience={account:{communityPlugins},navigation:{refresh(){}}};
 window.host=initializePluginHost(api);MindStellarExperience.plugins=host;
 await host.start();await host.render(document.querySelector('#market'));window.ready=true;
 </script></html>`;
 const metadata=(row,owner)=>({...row.pkg.manifest,sha256:row.sha256,bytes:Buffer.byteLength(row.text),publishedAt:row.publishedAt,updatedAt:row.updatedAt,published:row.published,isOwner:row.owner===owner});
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://localhost');
  try{
   if(url.pathname==='/'){res.setHeader('Content-Type','text/html;charset=utf-8');res.end(html);return;}
   if(url.pathname==='/api/runtime'){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:{personalBackend:true,csrfToken:'fixture-token'}}));return;}
   if(url.pathname==='/api/advisor'){
    let text='';for await(const chunk of req)text+=chunk;const body=JSON.parse(text);let data={};
    if(body.action==='chat'){modelRequests.push(body.payload);const reply=modelReplies.shift();if(reply===undefined){res.writeHead(503);res.end(JSON.stringify({ok:false,error:'provider_failed'}));return;}data={text:reply,toolCalls:[]};}
    res.setHeader('Content-Type','application/json');res.end(JSON.stringify({ok:true,data}));return;
   }
   if(/^\/modules\/[a-zA-Z0-9-]+\.mjs$/.test(url.pathname)||/^\/plugins\/[a-z-]+\.mindplugin$/.test(url.pathname)){
    res.setHeader('Content-Type',url.pathname.endsWith('.mjs')?'text/javascript':'application/json');res.end(await readFile(new URL('../..'+url.pathname,import.meta.url)));return;
   }
   if(url.pathname.startsWith('/qa/community_plugin_')){
    let text='';for await(const chunk of req)text+=chunk;const args=JSON.parse(text),owner=req.headers['x-test-actor']||null,name=url.pathname.slice(4);requests.push({name,owner,args});
    const fail=code=>{throw {code,message:code}};let data;
    if(name==='community_plugin_catalog'){
     if(args.p_mine&&!owner)fail('community_login_required');
     const items=[...rows.values()].filter(row=>args.p_mine?row.owner===owner:row.published).filter(row=>row.pkg.manifest.id>args.p_after).sort((a,b)=>a.pkg.manifest.id.localeCompare(b.pkg.manifest.id));
     const page=items.slice(0,args.p_limit);data={items:page.map(row=>metadata(row,owner)),nextCursor:items.length>page.length?page.at(-1).pkg.manifest.id:''};
    }else if(name==='community_plugin_publish'){
     if(!owner)fail('community_login_required');if(args.p_confirm_public!==true)fail('community_confirmation_required');
     const pkg=parsePluginPackage(args.p_package_text),sha256=createHash('sha256').update(args.p_package_text).digest('hex'),existing=rows.get(pkg.manifest.id);
     if(sha256!==args.p_sha256)fail('community_integrity_mismatch');
     if(existing&&existing.owner!==owner)fail('community_identity_taken');
     if(existing&&existing.sha256!==args.p_expected_sha256)fail('community_conflict');
     const now=new Date().toISOString(),row={pkg,text:args.p_package_text,owner,sha256,published:true,publishedAt:existing?.publishedAt||now,updatedAt:now};rows.set(pkg.manifest.id,row);data=metadata(row,owner);
    }else{
     const row=rows.get(args.p_id);if(!row)fail('community_not_found');
     if(name==='community_plugin_withdraw'){
      if(row.owner!==owner)fail('community_not_owner');if(row.sha256!==args.p_expected_sha256)fail('community_conflict');row.published=false;row.updatedAt=new Date().toISOString();data=metadata(row,owner);
     }else if(name==='community_plugin_download'){
      if(!row.published)fail('community_not_found');if(row.sha256!==args.p_expected_sha256)fail('community_conflict');data={packageText:row.text,sha256:row.sha256};
     }else fail('community_invalid_request');
    }
    res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data,error:null}));return;
   }
   res.writeHead(404).end();
  }catch(error){res.setHeader('Content-Type','application/json');res.end(JSON.stringify({data:null,error:{code:error.code||'community_invalid_request',message:error.message||'community_invalid_request'}}));}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));
 return {server,rows,requests,modelReplies,modelRequests,url:'http://127.0.0.1:'+server.address().port,close:()=>new Promise(resolve=>server.close(resolve))};
}
