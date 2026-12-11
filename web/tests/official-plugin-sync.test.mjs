import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountPluginLibrary} from '../modules/account-plugin-library.mjs';
import {syncOfficialPlugins} from '../modules/official-plugin-sync.mjs';

const tick=()=>new Promise(resolve=>setImmediate(resolve));
function memory(){
 const rows=new Map();
 return {get length(){return rows.size;},key:i=>[...rows.keys()][i],getItem:k=>rows.get(k)??null,
  setItem:(k,v)=>rows.set(k,v),removeItem:k=>rows.delete(k)};
}
function device(cloud){
 const storage=memory(),settings={},library=createAccountPluginLibrary({storage});
 let online=true,owner='alice',listener;
 const catalog=[{id:'skill-tree',name:'技能树'},{id:'local-only',name:'设备插件'}];
 const manager={getState:()=>({status:'signed-in',user:{id:owner}}),subscribe:fn=>(listener=fn,()=>{}),
  async pluginLibraryRequest(id,action,payload){
   assert.equal(owner,id);
   if(!online)throw Error('offline');
   const rows=cloud.get(id)??new Map();cloud.set(id,rows);
   if(action==='add'&&!rows.has(payload.id))rows.set(payload.id,{...payload});
   if(action==='enabled')rows.get(payload.id).enabled=payload.enabled;
   if(action==='remove')rows.delete(payload.id);
   if(action==='list')return {items:[...rows.values()],autoRestore:false};
  }};
 const lifecycle={async install(id,{enabled}){settings[id]={status:'installed',enabled,grant:false};},
  async uninstall(id){delete settings[id];},async setEnabled(id,value){settings[id].enabled=value;}};
 const make=()=>syncOfficialPlugins({library,catalog,storage,lifecycle,setting:id=>settings[id],currentOwner:()=>owner});
 const release=library.bind(manager,null);let shared=make();
 return {settings,library,lifecycle,edit:(id,fn)=>shared.edit(id,fn),online:value=>{online=value;},
  change:id=>{owner=id;listener(manager.getState());},restart(){shared.dispose();shared=make();},dispose(){shared.dispose();release();}};
}

test('official installs, enabled state, offline updates and removals survive restart on two surfaces with separate permissions',async t=>{
 const cloud=new Map(),web=device(cloud),panel=device(cloud),id='skill-tree';
 t.after(()=>{web.dispose();panel.dispose();});
 await tick();
 panel.settings['local-only']={status:'installed',enabled:true};
 await web.edit(id,()=>web.lifecycle.install(id,{enabled:false}));
 web.settings[id].grant=true;
 await panel.library.refresh();await tick();
 assert.deepEqual(panel.settings[id],{status:'installed',enabled:false,grant:false});
 await panel.edit(id,()=>panel.lifecycle.setEnabled(id,true));await web.library.refresh();await tick();
 assert.deepEqual(web.settings[id],{status:'installed',enabled:true,grant:true});
 panel.online(false);
 await panel.edit(id,()=>panel.lifecycle.setEnabled(id,false));
 assert.equal(cloud.get('alice').get(id).enabled,true);
 panel.restart();panel.online(true);await panel.library.refresh();await web.library.refresh();await tick();
 assert.equal(web.settings[id].enabled,false);assert.equal(web.settings[id].grant,true);
 await web.edit(id,()=>web.lifecycle.uninstall(id));panel.restart();await panel.library.refresh();await tick();
 assert.equal(panel.settings[id],undefined);assert.equal(panel.settings['local-only'].status,'installed');
 assert.equal(cloud.get('alice').size,0);
});

test('queued offline intent belongs to its original account; third-party entries never restore executable code',async t=>{
 const cloud=new Map(),panel=device(cloud);t.after(()=>panel.dispose());await tick();
 panel.online(false);await panel.edit('skill-tree',()=>panel.lifecycle.install('skill-tree',{enabled:true}));
 panel.change('bob');panel.online(true);await panel.library.refresh();
 assert.equal(cloud.get('bob').size,0);
 cloud.get('bob').set('skill-tree',{id:'skill-tree',name:'第三方',kind:'sandbox',enabled:true});
 delete panel.settings['skill-tree'];await panel.library.refresh();await tick();
 assert.equal(panel.settings['skill-tree'],undefined);
 panel.change('alice');await panel.library.refresh();await tick();assert.equal(cloud.get('alice').get('skill-tree').enabled,true);
});

test('returning to an account repairs a missing disabled package while keeping it disabled',async()=>{
 const owner='alice',id='skill-tree',calls=[];
 const library={getSnapshot:()=>({owner,status:'ready',items:[{id,kind:'official',enabled:false}]}),subscribe:()=>()=>{}};
 const shared=syncOfficialPlugins({library,catalog:[{id}],lifecycle:{install:async(id,options)=>calls.push([id,options.enabled])},
  currentOwner:()=>owner,storage:memory(),hasPackage:async()=>false,setting:()=>({status:'installed',enabled:false})});
 await tick();assert.deepEqual(calls,[[id,false]]);shared.dispose();
});
