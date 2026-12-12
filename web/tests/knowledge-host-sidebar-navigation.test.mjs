import test from 'node:test';
import assert from 'node:assert/strict';
import {navigationItems} from '../modules/workspace-navigation.mjs';

test('installed sandbox descriptors become ordered routes without duplicating built-in knowledge navigation',()=>{
 const state={settings:{plugins:{'knowledge-base':{status:'installed',enabled:true},notes:{status:'installed',enabled:true},off:{status:'installed',enabled:false},removed:{status:'not-installed',enabled:true}},workspaceNavigation:{order:['plugin-notes','knowledge-base']}}};
 const descriptors=[{id:'notes',name:'我的笔记',kind:'sandbox'},{id:'off',name:'停用',kind:'sandbox'},{id:'removed',name:'移除',kind:'sandbox'},{id:'knowledge-base',name:'知识库',kind:'official'}];
 const rows=navigationItems(state,descriptors).extensions;
 assert.deepEqual(rows.slice(0,2).map(x=>x.id),['plugin-notes','knowledge-base']);
 assert.equal(rows[0].label,'我的笔记');assert.equal(rows[0].pluginId,'notes');
 assert.equal(rows.filter(x=>x.id==='knowledge-base').length,1);
 assert.equal(rows.some(x=>['plugin-off','plugin-removed'].includes(x.id)),false);
});
