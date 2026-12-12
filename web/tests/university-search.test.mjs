import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {searchUniversities} from '../modules/university-search.mjs';
const config={url:'https://example.supabase.co',publishableKey:'sb_publishable_test'};
const row={school_code:'4111010003',name:'清华大学',aliases:[],province:'北京市',manual_confirmed:true,university_directory_entries:[{id:'entry',kind:'login',url:'https://example.edu.cn',verification_status:'source_recorded',manual_confirmed:false,tested:false,sources:[{license:'MIT'}]}]};
test('cloud search is anonymous read-only and preserves verification/provenance without calling localhost',async()=>{
 const calls=[];const result=await searchUniversities('清华大学',{config,localApi:false,fetch:async(url,options)=>{calls.push({url,options});return new Response(JSON.stringify([row]),{headers:{'Content-Range':'0-0/1'}});}});
 assert.equal(calls.length,1);assert.equal(result.source,'cloud');assert.equal(result.total,1);assert.equal(result.items[0].code,'4111010003');assert.equal(result.items[0].manualConfirmed,true);assert.equal(result.items[0].endpoints[0].verificationStatus,'source_recorded');assert.equal(result.items[0].endpoints[0].sources[0].license,'MIT');
 assert.equal(calls[0].options.credentials,'omit');assert.equal(calls[0].options.headers.Authorization,undefined);assert.equal(calls[0].options.method,undefined);assert.match(new URL(calls[0].url).searchParams.get('or'),/清华大学/);
});
test('cloud outage falls back to full local snapshot and retries cloud next time',async()=>{
 const snapshot=JSON.parse(await readFile(new URL('../assets/university-directory.json',import.meta.url),'utf8'));let cloud=0,local=0;
 const request=async url=>{if(url.startsWith('https:')){cloud++;return new Response('offline',{status:503});}assert.equal(url,'./assets/university-directory.json');local++;return new Response(JSON.stringify(snapshot));};
 const a=await searchUniversities('清华大学',{config,localApi:false,fetch:request});const b=await searchUniversities('浙江省',{config,localApi:false,fetch:request});
 assert.equal(a.source,'snapshot');assert.equal(a.items[0].name,'清华大学');assert.ok(b.total>100);assert.equal(cloud,2);assert.equal(local,1);
});
test('missing public config uses local API and secret credentials are never sent',async()=>{
 const result=await searchUniversities('',{config:{...config,publishableKey:'sb_secret_forbidden'},fetch:async(url,options)=>{assert.match(url,/^\/api\/universities/);assert.equal(options.headers,undefined);return new Response(JSON.stringify({items:[],total:0}));}});
 assert.equal(result.source,'local');
});
test('production public cloud query returns real non-AHNU universities',{skip:process.env.UNIVERSITY_LIVE!=='1',timeout:30000},async()=>{
 const context={window:{}};vm.runInNewContext(await readFile(new URL('../scripts/account-config.js',import.meta.url),'utf8'),context);
 for(const query of ['清华大学','4111010001','浙江省']){
  const result=await searchUniversities(query,{config:context.window.MindStellarAccountConfig,localApi:false});assert.equal(result.source,'cloud');assert.ok(result.total>0);assert.ok(result.items.every(s=>s.name!=='安徽师范大学'));
 }
});
