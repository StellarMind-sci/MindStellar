import test from 'node:test';
import assert from 'node:assert/strict';
import * as ui from '../modules/ai-advisor-ui.mjs';

test('usage label separates currency and only comparable verified quotas get rings',()=>{
 assert.equal(typeof ui.advisorUsageView,'function');
 const fresh={status:'available',freshness:'fresh',source:'https://provider.test/usage',observedAt:new Date().toISOString()};
 assert.deepEqual(ui.advisorUsageView({usage:{account:{...fresh,entries:[{kind:'balance',value:2.5,unit:'CNY'}]}}}),{label:'余额 2.5 CNY',ratio:null,stale:false,manageUrl:null});
 const data={usage:{account:{...fresh,entries:[{kind:'key_limit',value:10,unit:'USD',source:'same',window:'weekly'},{kind:'key_limit_remaining',value:3,unit:'USD',source:'same',window:'weekly'}]}}};
 assert.equal(ui.advisorUsageView(data).ratio,.3);
 data.usage.account.entries[1].window='daily';assert.equal(ui.advisorUsageView(data).ratio,null);
 data.usage.account.freshness='stale';assert.equal(ui.advisorUsageView(data).stale,true);assert.equal(ui.advisorUsageView(data).ratio,null);
 assert.equal(ui.advisorUsageView({config:{authMode:'chatgpt'}}).manageUrl,'https://chatgpt.com/settings/usage');
 assert.equal(ui.advisorUsageView({usage:{totalTokens:100}}).ratio,null);
});

test('expired or foreign model quotas never draw a current quota ring',()=>{
 const account={status:'available',freshness:'fresh',connectionId:'a',model:'model-a',observedAt:new Date().toISOString(),entries:[{kind:'quota_used',value:25,unit:'%',source:'Codex',window:'5h'}]};
 assert.equal(ui.advisorUsageView({config:{connectionId:'b',model:'model-b'},usage:{account}}).ratio,null);
 account.observedAt='2020-01-01T00:00:00Z';
 assert.equal(ui.advisorUsageView({config:{connectionId:'a',model:'model-a'},usage:{account}}).ratio,null);
});
test('shared subscription quota shows the most constrained valid window',()=>{
 const account={status:'available',freshness:'fresh',observedAt:new Date().toISOString(),entries:[{kind:'quota_used',value:10,unit:'%',window:'5h'},{kind:'quota_used',value:80,unit:'%',window:'week'}]};
 assert.ok(Math.abs(ui.advisorUsageView({usage:{account}}).ratio-.2)<1e-9);
});
