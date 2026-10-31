import test from 'node:test';
import assert from 'node:assert/strict';
import * as prompts from '../modules/ai-advisor-prompts.mjs';
import {createAdvisorDefaults,normalizeAdvisorData} from '../modules/ai-advisor-domain.mjs';
test('deleting an active custom style removes its prompt and chooses a valid remaining style',()=>{
 const config=createAdvisorDefaults().config;config.customStyles=[{id:'custom-critic',name:'批评家',prompt:'自定义'}];config.style='custom-critic';config.stylePromptOverrides['custom-critic']='微调';
 assert.equal(typeof prompts.removeAdvisorStyle,'function');const next=prompts.removeAdvisorStyle(config,'custom-critic');assert.equal(next.customStyles.length,0);assert.equal(next.style,'supportive');assert.equal(next.stylePromptOverrides['custom-critic'],undefined);assert.equal(config.customStyles.length,1);
});
test('preset removal is reversible and the last style cannot be removed',()=>{
 assert.equal(typeof prompts.removeAdvisorStyle,'function');let config=createAdvisorDefaults().config;config=prompts.removeAdvisorStyle(config,'supportive');assert.equal(config.style,'coach');assert.equal(prompts.availableAdvisorStyles(config).some(s=>s[0]==='supportive'),false);
 config=prompts.removeAdvisorStyle(config,'coach');assert.throws(()=>prompts.removeAdvisorStyle(config,'analyst'),/至少保留/);assert.deepEqual(normalizeAdvisorData({config}).config.hiddenStyles,['supportive','coach']);assert.equal(prompts.availableAdvisorStyles({...config,hiddenStyles:[]}).length,3);
});
