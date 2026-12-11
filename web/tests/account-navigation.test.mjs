import test from 'node:test';
import assert from 'node:assert/strict';
import * as navigation from '../modules/workspace-navigation.mjs';

test('account navigation projects only verified identity with a Settings accessible label',()=>{
 assert.equal(typeof navigation.accountNavigationProjection,'function');
 const project=navigation.accountNavigationProjection;
 assert.deepEqual(project({status:'signed-out',user:null}),{label:'设置',description:'未登录',avatarUrl:''});
 assert.equal(project({status:'loading',user:{id:'cached',avatarUrl:'blob:cached'}}).description,'正在确认账号');
 assert.equal(project({status:'loading',user:{id:'cached',avatarUrl:'blob:cached'}}).avatarUrl,'');
 const id='d1f948c1-b687-4bfb-8ad6-935ef3841eb0';
 assert.deepEqual(project({status:'signed-in',user:{id,name:'知星用户',avatarUrl:'blob:https://mindstellar.pages.dev/avatar'}}),{label:'设置',description:'知星用户',avatarUrl:'blob:https://mindstellar.pages.dev/avatar'});
 for(const status of ['logout-pending','deleting','signed-out'])assert.deepEqual(project({status,user:{id,avatarUrl:'blob:old'}}),{label:'设置',description:'未登录',avatarUrl:''});
 assert.equal(project({status:'signed-in',user:{id,avatarUrl:'https://untrusted.example/tracker'}}).avatarUrl,'');
});

test('missing nickname never falls back to UUID',()=>{assert.equal(navigation.accountNavigationProjection({status:'signed-in',user:{id:'private-id',name:'  '}}).description,'未设置昵称');});
