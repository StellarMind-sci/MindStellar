import test from 'node:test';
import assert from 'node:assert/strict';
import {createPluginLifecycle} from '../modules/plugin-lifecycle.mjs';
import {sha256Text} from '../modules/plugin-packages.mjs';
const packageOf=(id='skill-tree',kind='official')=>({manifest:{schemaVersion:1,id,name:'Sample',version:'1.0.0',description:'',tags:kind==='official'?['官方']:['学习'],kind,entry:kind==='official'?'entry.js':'index.html'},files:{[kind==='official'?'entry.js':'index.html']:kind==='official'?'/* test plugin */':'<h1>Example</h1>'}});
async function fixture(){
 let state={sp:13,sessions:[{id:'kept'}],settings:{plugins:{}},pluginData:{demo:{count:8}}};const packages=new Map(),events=[];let failCommit=false,failPut=false,failRemove=false,failActivate=false;
 const api={getState:()=>state,commit:async mutate=>{if(failCommit)throw Error('state storage failed');const next=structuredClone(state);mutate(next);state=next;}};
 const pkg=packageOf(),catalog=[{...pkg.manifest,url:'plugins/skill-tree.mindplugin',sha256:await sha256Text(JSON.stringify(pkg))}];
 const store={get:async id=>structuredClone(packages.get(id)||null),list:async()=>[...packages.values()].map(x=>structuredClone(x)),put:async p=>{if(failPut)throw Error('quota');packages.set(p.manifest.id,structuredClone(p));return p;},remove:async id=>{if(failRemove)throw Error('cannot delete');packages.delete(id);}};
 const newManager=(overrides={})=>createPluginLifecycle(api,{catalog,store,download:async()=>{events.push('download');return structuredClone(pkg);},activate:async p=>{events.push('activate:'+p.manifest.id);if(failActivate)throw Error('activation failed');return {id:p.manifest.id};},deactivate:async(id,r,reason)=>{events.push('deactivate:'+id+':'+reason);},beforeUninstall:async()=>{events.push('cleanup');},...overrides});
 const manager=newManager();
 return {manager,newManager,api,state:()=>state,packages,events,store,pkg,setFailure:(type,value)=>{if(type==='state')failCommit=value;if(type==='put')failPut=value;if(type==='remove')failRemove=value;if(type==='activate')failActivate=value;}};
}
test('install downloads and stores real code; uninstall disposes and removes only code, reinstall preserves data',async()=>{
 const f=await fixture();await f.manager.install('skill-tree');assert.equal(f.packages.size,1);assert.equal(f.state().settings.plugins['skill-tree'].status,'installed');assert.ok(f.manager.hasRuntime('skill-tree'));
 await f.manager.uninstall('skill-tree');assert.equal(f.packages.size,0);assert.equal(f.manager.hasRuntime('skill-tree'),false);assert.equal(f.state().sp,13);assert.equal(f.state().sessions[0].id,'kept');assert.equal(f.state().pluginData.demo.count,8);assert.ok(f.events.some(x=>x.startsWith('deactivate:')));
 await f.manager.install('skill-tree');assert.equal(f.state().sp,13);assert.equal(f.events.filter(x=>x==='download').length,2);
});
test('download/storage/activation failure never publishes fake installation',async()=>{
 for(const type of ['put','state','activate']){const f=await fixture();f.setFailure(type,true);await assert.rejects(()=>f.manager.install('skill-tree'));assert.notEqual(f.state().settings.plugins['skill-tree']?.status,'installed');assert.equal(f.packages.size,0);assert.equal(f.manager.hasRuntime('skill-tree'),false);assert.equal(f.state().sp,13);}
});
test('concurrent installation is deduplicated and stored tampering is rejected before execution',async()=>{
 const f=await fixture();await Promise.all([f.manager.install('skill-tree'),f.manager.install('skill-tree')]);assert.equal(f.events.filter(x=>x==='download').length,1);assert.equal(f.events.filter(x=>x.startsWith('activate:')).length,1);
 await f.manager.dispose();f.packages.get('skill-tree').files['entry.js']='bad';await assert.rejects(()=>f.newManager().ensure('skill-tree'),/校验/);assert.equal(f.events.filter(x=>x.startsWith('activate:')).length,1);
});
test('legacy installed state hydrates code; disabled and uninstalled packages do not execute',async()=>{
 const f=await fixture();await f.api.commit(d=>{d.settings.plugins['skill-tree']={status:'installed',enabled:true};});await f.manager.reconcile();assert.equal(f.events[0],'download');assert.ok(f.manager.hasRuntime('skill-tree'));
 await f.api.commit(d=>{d.settings.plugins['skill-tree'].enabled=false;});await f.manager.reconcile();assert.equal(f.manager.hasRuntime('skill-tree'),false);assert.equal(f.packages.size,1);
});
test('thirdparty import cannot replace official identity and uninstall persists across restart',async()=>{
 const f=await fixture();await assert.rejects(()=>f.manager.importPackage(JSON.stringify(f.pkg)),/官方/);
 const other=packageOf('demo','sandbox');await f.manager.importPackage(JSON.stringify(other));assert.equal(f.packages.has('demo'),true);assert.equal(f.state().settings.plugins.demo.status,'installed');await f.manager.uninstall('demo');await f.manager.reconcile();assert.equal(f.packages.has('demo'),false);assert.equal(f.manager.hasRuntime('demo'),false);
});
test('explicit reinstall repairs cached official code without deleting retained state',async()=>{
 const f=await fixture();await f.manager.install('skill-tree');await f.manager.dispose();f.packages.get('skill-tree').files['entry.js']='corrupt';
 const manager=f.newManager();await assert.rejects(()=>manager.ensure('skill-tree'),/校验/);await manager.install('skill-tree');assert.equal(f.events.filter(x=>x==='download').length,2);assert.ok(manager.hasRuntime('skill-tree'));assert.equal(f.state().sp,13);
});
test('cancel during package persistence rolls code back before publishing installed state',async()=>{
 const f=await fixture(),controller=new AbortController(),put=f.store.put;
 f.store.put=async value=>{await put(value);controller.abort();};
 await assert.rejects(()=>f.manager.install('skill-tree',{signal:controller.signal}),{name:'AbortError'});assert.equal(f.packages.size,0);assert.notEqual(f.state().settings.plugins['skill-tree']?.status,'installed');assert.equal(f.manager.hasRuntime('skill-tree'),false);
});
test('disposing during legacy package download cannot create a late runtime',async()=>{
 const f=await fixture();let release,started;const downloading=new Promise(resolve=>started=resolve);
 const manager=f.newManager({download:()=>{started();return new Promise(resolve=>release=()=>resolve(structuredClone(f.pkg)));}});
 await f.api.commit(d=>{d.settings.plugins['skill-tree']={status:'installed',enabled:true};});const pending=manager.reconcile();await downloading;
 const disposing=manager.dispose();release();await Promise.all([pending,disposing]);assert.equal(manager.hasRuntime('skill-tree'),false);assert.equal(f.events.filter(x=>x.startsWith('activate:')).length,0);
 await assert.rejects(()=>manager.install('skill-tree'),{name:'AbortError'});
});

test('disable unloads executable code while retaining package and data, and enable restores it',async()=>{
 const f=await fixture();await f.manager.install('skill-tree');await f.manager.setEnabled('skill-tree',false);
 assert.equal(f.manager.hasRuntime('skill-tree'),false);assert.equal(f.packages.size,1);assert.equal(f.state().settings.plugins['skill-tree'].enabled,false);assert.equal(f.state().sp,13);
 await f.manager.setEnabled('skill-tree',true);assert.equal(f.manager.hasRuntime('skill-tree'),true);assert.equal(f.events.filter(x=>x==='download').length,1);
});

test('a new official release refreshes retained older code before activation and leaves data intact',async()=>{
 const f=await fixture();await f.manager.install('skill-tree');await f.manager.dispose();
 f.packages.get('skill-tree').manifest.version='0.9.0';
 await f.api.commit(d=>{d.settings.plugins['skill-tree'].version='0.9.0';});
 const manager=f.newManager();await manager.ensure('skill-tree');assert.equal(f.events.filter(x=>x==='download').length,2);assert.equal(f.packages.get('skill-tree').manifest.version,f.pkg.manifest.version);assert.equal(f.state().sp,13);assert.ok(manager.hasRuntime('skill-tree'));
 assert.equal(f.state().settings.plugins['skill-tree'].version,f.pkg.manifest.version);
});

test('restoring a disabled preference stores official code without activating it or granting permissions',async()=>{const f=await fixture();await f.manager.install('skill-tree',{enabled:false});assert.equal(f.packages.size,1);assert.equal(f.state().settings.plugins['skill-tree'].enabled,false);assert.equal(f.manager.hasRuntime('skill-tree'),false);assert.equal(f.events.some(x=>x.startsWith('activate:')),false);});

test('manual third-party import honors a disabled account default and updates keep device enablement',async()=>{
 const f=await fixture(),file=JSON.stringify(packageOf('study-notes','sandbox'));
 await f.manager.importPackage(file,{enabled:false});
 await f.api.commit(draft=>{draft.settings.plugins['study-notes'].ownStorage=false;});
 await f.manager.importPackage(file,{enabled:true});
 assert.equal(f.state().settings.plugins['study-notes'].enabled,false);
 assert.equal(f.state().settings.plugins['study-notes'].ownStorage,false);
 assert.equal(f.manager.hasRuntime('study-notes'),false);
 assert(!f.events.some(x=>x.startsWith('activate:')));
 await f.manager.uninstall('study-notes');
 await f.manager.importPackage(file);
 assert.equal(f.state().settings.plugins['study-notes'].ownStorage,false);
});

test('account cancellation during asynchronous activation rolls back local install',async()=>{const f=await fixture(),controller=new AbortController();let release,entered;const started=new Promise(r=>entered=r);const manager=f.newManager({activate:async()=>{entered();await new Promise(r=>release=r);return {};}});const pending=manager.install('skill-tree',{signal:controller.signal});await started;controller.abort();release();await assert.rejects(pending,{name:'AbortError'});assert.equal(manager.hasRuntime('skill-tree'),false);assert.equal(f.packages.size,0);assert.equal(f.state().settings.plugins['skill-tree'],undefined);});
