import test from 'node:test';
import assert from 'node:assert/strict';
import {createTabPicker,rankTabs} from '../browser-extension/tab-picker.mjs';

const tabs=[
  {id:1,windowId:1,title:'知星',url:'https://mindstellar.pages.dev/'},
  {id:2,windowId:1,title:'学校登录',url:'http://school.test/login'},
  {id:3,windowId:1,title:'个人课表',url:'https://sso.test/timetable'},
  {id:4,windowId:1,title:'扩展管理',url:'chrome://extensions'}
];
test('sidebar prioritizes the adjacent active page, web prioritizes its launch, internal pages and source stay out',()=>{
  assert.deepEqual(rankTabs(tabs,{source:1,active:3,suggested:2}).map(t=>t.id),[3,2]);
  assert.deepEqual(rankTabs(tabs,{source:1,suggested:2}).map(t=>t.id),[2,3]);
  assert.deepEqual(rankTabs(tabs,{source:1,suggested:999}).map(t=>t.id),[2,3]);
});
test('redirect between displaying and choosing a page requires a new selection',async()=>{
  const nodes=Object.fromEntries(['picker','target-tab','use-target','cancel-target'].map(id=>[id,{}]));
  const list=nodes['target-tab'];
  list.focus=()=>{};list.replaceChildren=(...rows)=>{list.rows=rows;list.value=rows[0].value;};
  const previous=globalThis.Option;
  globalThis.Option=class{constructor(text,value){Object.assign(this,{text,value});}};
  try{
    const api={tabs:{query:async()=>tabs,get:async id=>({...tabs.find(t=>t.id===id),url:'https://school.test/login'})}};
    const picker=createTabPicker(api,{getElementById:id=>nodes[id]});
    const choice=picker.choose({windowId:1,source:1,suggested:2});
    await Promise.resolve();
    assert.equal(list.rows[0].text,'学校登录 · school.test');
    nodes['use-target'].onclick();
    await assert.rejects(choice,/重新选择/);
  }finally{if(previous)globalThis.Option=previous;else delete globalThis.Option;}
});

test('academic picker recommends the actual AHNU timetable among same-host pages; ordinary control keeps its ordering',()=>{
  const pages=['/student/home','/student/login','/student/for-std/course-table'].map((path,i)=>({
    id:i+3,windowId:1,title:i===2?'课表':'教务',url:'https://jw.ahnu.edu.cn'+path
  }));
  assert.deepEqual(rankTabs(pages,{academic:true,origin:'https://jw.ahnu.edu.cn'}).map(t=>t.id),[5,3,4]);
  assert.deepEqual(rankTabs(pages,{}).map(t=>t.id),[3,4,5]);
});

test('unrelated tabs need an explicit selection before academic consent can be requested',async()=>{
  const list={
    focus(){},replaceChildren(...options){this.options=options;},
    get value(){return this.options[this.selectedIndex]?.value||'';}
  };
  const nodes={'target-tab':list,'use-target':{},'cancel-target':{},picker:{},'target-detail':{}};
  const page={id:8,windowId:1,title:'学校首页',url:'https://school.example.edu/'};
  const api={tabs:{query:async()=>[page],get:async()=>page}};
  const previous=globalThis.Option;
  globalThis.Option=class{constructor(text,value){Object.assign(this,{text,value});}};
  try{
    const pending=createTabPicker(api,{getElementById:id=>nodes[id]}).choose({academic:true});
    await Promise.resolve();
    assert.equal(list.selectedIndex,-1);
    assert.equal(nodes['use-target'].disabled,true);
    list.selectedIndex=0;list.onchange();
    assert.equal(nodes['use-target'].disabled,false);
    assert.match(nodes['target-detail'].textContent,/学校首页 · school\.example\.edu/);
    nodes['use-target'].onclick();
    assert.equal((await pending).id,page.id);
  }finally{if(previous)globalThis.Option=previous;else delete globalThis.Option;}
});
