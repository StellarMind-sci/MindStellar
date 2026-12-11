import test from 'node:test';import assert from 'node:assert/strict';
import {createAccountPluginRestore} from '../modules/plugin-account-restore.mjs';
const tick=()=>new Promise(r=>setTimeout(r,10));
function fixture({autoRestore=false,local=[],install}={}){
 let snapshot={supported:true,signedIn:true,status:'ready',owner:'alice',autoRestore,items:[{id:'official-one',name:'Official',kind:'official',enabled:false},{id:'thirdparty',name:'Thirdparty',kind:'sandbox',enabled:true},{id:'mindstellar-browser',name:'Browser',kind:'external-browser',enabled:true}]};const listeners=new Set(),calls=[],packages=local.map(id=>({manifest:{id}}));
 const library={getSnapshot:()=>structuredClone(snapshot),subscribe:f=>{listeners.add(f);return()=>listeners.delete(f);}};
 const restore=createAccountPluginRestore({library,catalog:[{id:'official-one',version:'1.0.0'}],store:{list:async()=>packages},install:async(id,options)=>{calls.push({id,...options});if(install)await install(id,options);else packages.push({manifest:{id}});}});
 return {restore,calls,packages,change:patch=>{snapshot={...snapshot,...patch};for(const f of listeners)f();}};
}
test('account intent does not restore until explicitly opted in; thirdparty and browser never execute',async()=>{const f=fixture();await tick();assert.equal(f.calls.length,0);f.change({autoRestore:true});await tick();assert.equal(f.calls.length,1);assert.equal(f.calls[0].id,'official-one');assert.equal(f.calls[0].enabled,false);await assert.rejects(f.restore.restore('thirdparty'));f.restore.dispose();});
test('manual restore works without automatic opt-in and does not replace existing local choices',async()=>{const f=fixture({local:['official-one']});assert.deepEqual(await f.restore.restore('official-one'),{existing:true});assert.equal(f.calls.length,0);f.packages.length=0;await f.restore.restore('official-one');assert.equal(f.calls.length,1);f.restore.dispose();});
test('account switching aborts in-flight restore and never restores previous account into new account',async()=>{let release;const f=fixture({install:(_id,{signal})=>new Promise((resolve,reject)=>{release=resolve;signal.addEventListener('abort',()=>reject(new DOMException('cancel','AbortError')));})});const pending=f.restore.restore('official-one');await tick();f.change({owner:'bob',items:[]});await assert.rejects(pending,{name:'AbortError'});assert.equal(f.calls[0].signal.aborted,true);release();await tick();assert.equal(f.calls.length,1);f.restore.dispose();});
test('turning off auto-restore aborts pending automatic work and refresh does not retry uninstalled local packages',async()=>{const f=fixture({autoRestore:true});await tick();assert.equal(f.calls.length,1);f.packages.length=0;f.change({});await tick();assert.equal(f.calls.length,1);f.change({autoRestore:false});f.restore.dispose();});
test('removing an account item during a restore cancels it',async()=>{const f=fixture({install:(_id,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('cancel','AbortError'))))});const pending=f.restore.restore('official-one');await tick();f.change({items:[]});await assert.rejects(pending,{name:'AbortError'});f.restore.dispose();});

test('signing out cancels pending restore and a new opt-in retries a cancelled automatic install',async()=>{
 const f=fixture({install:(_id,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('cancel','AbortError'))))});
 const pending=f.restore.restore('official-one');await tick();f.change({signedIn:false,owner:null,status:'signed-out',items:[]});await assert.rejects(pending,{name:'AbortError'});assert.equal(f.calls[0].signal.aborted,true);f.restore.dispose();
 const g=fixture({autoRestore:true,install:(_id,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('cancel','AbortError'))))});
 await tick();g.change({autoRestore:false});await tick();assert.equal(g.calls[0].signal.aborted,true);g.change({autoRestore:true});await tick();assert.equal(g.calls.length,2);g.restore.dispose();await tick();
});

test('new account with the same plugin waits for old cancellation then restores its own preference',async()=>{
 const f=fixture({autoRestore:true,install:(_id,{signal})=>new Promise((resolve,reject)=>signal.addEventListener('abort',()=>reject(new DOMException('cancel','AbortError'))))});
 await tick();f.change({owner:'bob',items:[{id:'official-one',kind:'official',enabled:true}]});await tick();
 assert.equal(f.calls[0].signal.aborted,true);assert.equal(f.calls.length,2);assert.equal(f.calls[1].enabled,true);f.restore.dispose();await tick();
});
