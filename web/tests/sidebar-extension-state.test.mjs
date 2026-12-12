import test from 'node:test';
import assert from 'node:assert/strict';
import {createSidebarBackground} from '../browser-extension/sidebar-background.mjs';
import {channel,endSession,grantKey,onceKey,listPermissions,rememberHost,revoke} from '../browser-extension/sidebar-state.mjs';

function area(initial={}) {
  const values={...initial};
  return {async get(keys){if(!keys)return {...values};return Object.fromEntries([].concat(keys).filter(k=>Object.hasOwn(values,k)).map(k=>[k,values[k]]));},
    async set(entries){Object.assign(values,entries);},async remove(keys){for(const k of [].concat(keys))delete values[k];}};
}
const hook=()=>({addListener(fn){this.emit=fn;}});
const pause=()=>new Promise(r=>setImmediate(r));
test('context groups, plugin availability and active-window selection are set by the service worker',async()=>{
  const items=new Map(),opened=[],site='https://mindstellar.pages.dev';
  const chrome={runtime:{getURL:path=>'chrome-extension://fixture/'+path,onInstalled:hook(),onConnect:hook()},
    storage:{local:area(),session:area(),onChanged:hook()},action:{onClicked:hook()},sidePanel:{open:async args=>opened.push(args)},
    contextMenus:{onClicked:hook(),removeAll:async()=>items.clear(),create:item=>items.set(item.id,{...item}),update:async(id,p)=>Object.assign(items.get(id),p)}};
  const router=createSidebarBackground(chrome);chrome.runtime.onInstalled.emit();await pause();
  assert.equal(items.get('mindstellar').title,'知星');assert.equal(items.get('ask-selection').visible,false);
  assert.deepEqual(items.get('save-selection').contexts,['selection']);assert.deepEqual(items.get('timetable').documentUrlPatterns,['https://*/student/for-std/course-table*']);
  const payload={type:'sidebar-settings',channel,method:'advisor.status',params:{installed:true}};
  await assert.rejects(router.handle(payload,{frameId:0,tab:{id:4},url:'https://bad.example/'}));
  await assert.rejects(router.handle(payload,{frameId:0,tab:{id:4},url:site}));
  await router.handle(payload,{url:chrome.runtime.getURL('sidepanel.html')});
  chrome.storage.onChanged.emit({panelAdvisor:{}},'local');await pause();assert.equal(items.get('ask-page').visible,true);
  await chrome.storage.local.set({modules:{academic:false,flow:false}});
  chrome.storage.onChanged.emit({modules:{}},'local');await pause();assert.equal(items.get('timetable').visible,true);
  const tab={id:3,windowId:6,url:'https://notes.example/lesson',title:'资料'};
  chrome.action.onClicked.emit(tab);chrome.contextMenus.onClicked.emit({menuItemId:'save-selection',selectionText:'整理'},tab);
  assert.deepEqual(opened,[{windowId:6},{windowId:6}]);
  assert.equal((await chrome.storage.session.get('sidebar-job/6'))['sidebar-job/6'].selection,'整理');
  chrome.contextMenus.onClicked.emit({menuItemId:'save-selection',selectionText:'文'.repeat(1000001)},tab);
  const oversized=(await chrome.storage.session.get('sidebar-job/6'))['sidebar-job/6'];
  assert.match(oversized.error,/超过/);assert.equal(oversized.selection,undefined);
});
test('one-time and persistent grants revoke independently, release only extension-managed host access',async()=>{
  const removed=[],origin='https://notes.example';
  const chrome={storage:{local:area(),session:area()},permissions:{remove:async info=>removed.push(info)}};
  await rememberHost(chrome,origin);
  await chrome.storage.local.set({[grantKey(origin,'read')]:true});
  await chrome.storage.session.set({[onceKey('p.turn',origin,'operate')]:true});
  assert.deepEqual((await listPermissions(chrome,origin)).grants,[{origin,read:'always',operate:'once'}]);
  await revoke(chrome,origin,'read');assert.deepEqual(removed,[]);
  await endSession(chrome,'p');assert.deepEqual(removed,[{origins:[origin+'/*']}]);
  await rememberHost(chrome,origin);await chrome.storage.local.set({academicOrigins:[origin],[grantKey(origin,'read')]:true});
  await revoke(chrome,origin);assert.equal(removed.length,2);
});


test('toolbar dispatches the tab gesture and opens its window without starting a read',async()=>{
  const toolbar=[],opened=[];
  const chrome={runtime:{getURL:p=>'chrome-extension://fixture/'+p,onInstalled:hook(),onConnect:hook()},
    storage:{local:area(),session:area(),onChanged:hook()},contextMenus:{onClicked:hook()},action:{onClicked:hook()},
    sidePanel:{setPanelBehavior:async options=>toolbar.push(options),open:async options=>opened.push(options)}};
  createSidebarBackground(chrome);
  assert.deepEqual(toolbar,[{openPanelOnActionClick:false}]);
  chrome.action.onClicked.emit({id:12,windowId:7});
  assert.deepEqual(opened,[{windowId:7}]);
  assert.deepEqual(await chrome.storage.session.get(null),{});
});
