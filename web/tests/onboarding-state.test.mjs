import test from 'node:test';
import assert from 'node:assert/strict';
import {createOnboardingProgress,ONBOARDING_KEY} from '../modules/onboarding-state.mjs';
const storage=()=>{const values=new Map();return {getItem:k=>values.get(k)??null,setItem:(k,v)=>values.set(k,v)};};
test('fresh visits resume stable steps and completion prevents automatic replay',()=>{
 const s=storage(),a=createOnboardingProgress(s,{fresh:true});assert.equal(a.shouldOpen(),true);a.move('plugins');
 const b=createOnboardingProgress(s,{fresh:false});assert.equal(b.shouldOpen(),true);assert.equal(b.get().step,'plugins');b.finish();
 assert.equal(createOnboardingProgress(s,{fresh:true}).shouldOpen(),false);b.begin();assert.equal(b.get().step,'welcome');assert.equal(b.shouldOpen(),true);
});
test('existing users and future schema are not interrupted or overwritten',()=>{
 const s=storage();assert.equal(createOnboardingProgress(s,{fresh:false}).shouldOpen(),false);
 const future=JSON.stringify({version:3,status:'completed'});s.setItem(ONBOARDING_KEY,future);assert.equal(createOnboardingProgress(s,{fresh:true}).shouldOpen(),false);assert.equal(s.getItem(ONBOARDING_KEY),future);
});
test('dismissal persists; failed writes report failure without trapping navigation',()=>{
 const s=storage(),a=createOnboardingProgress(s,{fresh:true});a.dismiss();assert.equal(createOnboardingProgress(s,{fresh:true}).shouldOpen(),false);
 const b=createOnboardingProgress({getItem:()=>null,setItem:()=>{throw Error('full');}},{fresh:true});assert.equal(b.move('theme'),false);assert.equal(b.get().step,'theme');assert.equal(b.finish(),false);assert.equal(b.shouldOpen(),false);
});
