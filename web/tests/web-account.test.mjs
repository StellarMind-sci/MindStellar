import test from 'node:test';
import assert from 'node:assert/strict';
import {createAccountController,supportsWebAccount,validAccountConfig} from '../modules/web-account-domain.mjs';
const tick=()=>new Promise(resolve=>setTimeout(resolve,10));
test('only public publishable config accepted and native clients disabled',()=>{
 assert.equal(validAccountConfig({url:'https://example.supabase.co',publishableKey:'sb_publishable_test'}),true);
 for(const key of ['sb_secret_private','service_role',''])assert.equal(validAccountConfig({url:'https://example.supabase.co',publishableKey:key}),false);
 assert.equal(supportsWebAccount({location:{protocol:'https:'}}),true);
 for(const marker of ['__mindstellarDesktopIpc','__mindstellarNativeStorage','Capacitor'])assert.equal(supportsWebAccount({location:{protocol:'https:'},[marker]:{}}),false);
 assert.equal(supportsWebAccount({location:{protocol:'file:'}}),false);
});
test('logout invalidates in-flight profile lookup and does not restore previous user',async()=>{
 let callback,complete;const auth={onAuthStateChange(fn){callback=fn;return {data:{subscription:{unsubscribe(){}}}};},getUser(){return new Promise(resolve=>complete=resolve);},async signOut(){callback('SIGNED_OUT',null);return {};}};
 const account=createAccountController(auth);account.start();callback('SIGNED_IN',{user:{id:'a'}});await tick();await account.logout();complete({data:{user:{id:'a',email:'a@example.com'}}});await tick();assert.equal(account.getState().user,null);account.dispose();
});
test('invalid or revoked server session never displays cached profile',async()=>{
 let callback;const auth={onAuthStateChange(fn){callback=fn;return {data:{subscription:{unsubscribe(){}}}};},async getUser(){return {error:{status:401}};}};
 const account=createAccountController(auth);account.start();callback('INITIAL_SESSION',{user:{id:'a',email:'cached@example.com'}});await tick();assert.equal(account.getState().user,null);assert.match(account.getState().message,/登录已失效/);account.dispose();
});

test('account-change events clear old profile synchronously before next edit',async()=>{
 let callback,user={id:'a',email:'a@example.com'},writes=0;const auth={onAuthStateChange(fn){callback=fn;return {data:{subscription:{unsubscribe(){}}}};},async getUser(){return {data:{user}};},async saveProfile(){writes++;return user;}};
 const account=createAccountController(auth);account.start();callback('SIGNED_IN',{user});await tick();assert.equal(account.getState().user.id,'a');user={id:'b',email:'b@example.com'};callback('SIGNED_IN',{user});await account.save('old A draft');assert.equal(writes,0);await tick();assert.equal(account.getState().user.id,'b');account.dispose();
});
test('queued refresh cannot restore identity after failed logout',async()=>{
 let callback;const user={id:'a'},auth={onAuthStateChange(fn){callback=fn;return {data:{subscription:{unsubscribe(){}}}};},async getUser(){return {data:{user}};},async signOut(){return {error:{status:503}};}};
 const account=createAccountController(auth);account.start();callback('SIGNED_IN',{user});await tick();callback('TOKEN_REFRESHED',{user});await account.logout();await tick();assert.equal(account.getState().user,null);assert.equal(account.getState().pendingLogout,true);assert.match(account.getState().message,/检查网络/);account.dispose();
});
test('profile mutation stays bound to captured owner when shared session changes',async()=>{
 const {saveAccountProfile}=await import('../modules/web-account-domain.mjs');let session={user:{id:'a'},access_token:'token-a'};
 const auth={async getSession(){return {data:{session}};},async getUser(token){session={user:{id:'b'},access_token:'token-b'};assert.equal(token,'token-a');return {data:{user:{id:'a'}}};}};
 let sent;const user=await saveAccountProfile(auth,{url:'https://test.supabase.co',publishableKey:'sb_publishable_test'},'a','A draft',async(url,init)=>{sent=init.headers.Authorization;return {ok:true,json:async()=>({id:'a',user_metadata:{display_name:'A draft'}})};});assert.equal(sent,'Bearer token-a');assert.equal(user.id,'a');
 await assert.rejects(saveAccountProfile(auth,{url:'https://test.supabase.co'},'a','wrong',()=>{throw Error('must not write');}));
});
