import test from 'node:test';
import assert from 'node:assert/strict';
import {DEFAULT_FLOW_RULES} from '../modules/flow-workspace-ui.mjs';
import {classifyWebsite} from '../flow-extension/rules.mjs';
test('default lists cover actual service entry hosts without trusting lookalike domains',()=>{
 for(const host of ['chat.deepseek.com','www.chaoxing.com','www.cnki.net','oversea.cnki.net','pubmed.ncbi.nlm.nih.gov'])assert.equal(classifyWebsite('https://'+host+'/',DEFAULT_FLOW_RULES),'allow',host);
 for(const host of ['www.douyin.com','www.doubao.com'])assert.equal(classifyWebsite('https://'+host+'/',DEFAULT_FLOW_RULES),'block',host);
 assert.equal(classifyWebsite('https://chat.deepseek.com.evil.test/',DEFAULT_FLOW_RULES),'grey');
});
