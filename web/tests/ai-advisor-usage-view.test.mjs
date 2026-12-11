import test from 'node:test';
import assert from 'node:assert/strict';
import {renderAdvisorUsage,advisorUsageStyles} from '../modules/ai-advisor-usage-view.mjs';
const fresh=entries=>({status:'available',observedAt:new Date().toISOString(),entries});
test('empty request totals are zero without a fabricated chart',()=>{
 const html=renderAdvisorUsage({});assert.match(html,/本项目请求统计/);assert.match(html,/暂无请求记录/);assert.match(html,/暂不支持自动查询/);assert.doesNotMatch(html,/role="meter"|data-usage-segment/);assert.match(advisorUsageStyles,/@media/);
});
test('request proportions include real unclassified tokens and text equivalents',()=>{
 const html=renderAdvisorUsage({usage:{inputTokens:60,outputTokens:20,totalTokens:100}});
 assert.match(html,/data-usage-segment="input" style="width:60%"/);assert.match(html,/data-usage-segment="output" style="width:20%"/);assert.match(html,/未分类 20/);assert.match(html,/总计 100 token/);
});
test('daily chart uses only reported dates and provides accessible numeric table',()=>{
 const html=renderAdvisorUsage({usage:{daily:{'2026-10-11':{totalTokens:50},'2026-10-13':{totalTokens:100},'not-date':{totalTokens:1000}}}});
 assert.match(html,/最近 2 个有记录的日期/);assert.match(html,/2026-10-11/);assert.match(html,/height:50%/);assert.doesNotMatch(html,/2026-10-12|not-date/);assert.match(html,/<table/);
});
test('fresh verified quota and balance are separate from request statistics',()=>{
 const html=renderAdvisorUsage({usage:{account:fresh([{kind:'balance',value:3.5,unit:'USD'},{kind:'quota_used',value:25,unit:'%',window:'5h'}])}});
 assert.match(html,/账户余额/);assert.match(html,/3.5/);assert.match(html,/aria-valuenow="25"/);assert.match(html,/已用 25%/);
});
test('key quota requires matching sources units and windows',()=>{
 const entries=[{kind:'key_limit',value:100,unit:'USD',source:'same',window:'month'},{kind:'key_limit_remaining',value:40,unit:'USD',source:'same',window:'month'}];
 assert.match(renderAdvisorUsage({usage:{account:fresh(entries)}}),/aria-valuenow="60"/);
 entries[1].window='week';assert.doesNotMatch(renderAdvisorUsage({usage:{account:fresh(entries)}}),/role="meter"/);
});
test('stale estimated and undated account data cannot appear as current quota meters',()=>{
 for(const patch of [{freshness:'stale'},{observedAt:'2020-01-01'},{observedAt:null},{isEstimated:true}]){
 const html=renderAdvisorUsage({usage:{account:{...fresh([{kind:'quota_used',value:20,unit:'%',window:'week'}]),...patch}}});assert.doesNotMatch(html,/role="meter"/);assert.match(html,/过期|估算|未核实/);
 }
});
test('foreign accounts expose neither values nor metadata',()=>{
 const account={...fresh([{kind:'balance',value:98765,unit:'USD'}]),connectionId:'foreign',source:'private-source'};
 const html=renderAdvisorUsage({config:{connectionId:'current'},usage:{account}});assert.match(html,/连接或模型已切换/);assert.doesNotMatch(html,/98765|private-source/);
 account.connectionId='current';account.model='foreign-model';assert.doesNotMatch(renderAdvisorUsage({config:{connectionId:'current',model:'current-model'},usage:{account}}),/98765/);
});
test('untrusted labels are escaped and unsupported invalid values do not fabricate quota',()=>{
 const html=renderAdvisorUsage({usage:{inputTokens:-1,outputTokens:Infinity,account:{...fresh([{kind:'balance',value:2,unit:'<img src=x onerror=alert(1)>'},{kind:'quota_used',value:101,unit:'%',window:'bad'}]),source:'<script>alert(1)</script>'}}});
 assert.doesNotMatch(html,/<img|<script|role="meter"|Infinity/);assert.match(html,/&lt;script&gt;/);assert.match(html,/&lt;img/);
});
