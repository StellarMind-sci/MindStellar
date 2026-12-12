import test from 'node:test';
import assert from 'node:assert/strict';
import {createUniversityDirectory,mergeDirectory,publicEntryUrl,isTimetableLoginLabel} from '../server/university-directory.mjs';
import {matchDirectory} from '../scripts/university-import.mjs';
test('real nationwide identities remain searchable regardless of entry coverage',async()=>{
 const api=await createUniversityDirectory();assert.equal(api.coverage().identityCount,3196);
 assert.equal(api.coverage().regularCount,2952);assert.equal(api.coverage().adultCount,244);
 const result=api.search({query:'安徽师范大学'});assert.equal(result.total,1);assert.equal(result.items[0].code,'4134010370');
 assert.equal(api.search({query:'4134010370'}).total,1);assert.ok(api.search({query:'安徽省'}).total>100);assert.equal(api.search({query:'不存在的大学测试'}).total,0);
 assert.equal(api.search({limit:1,offset:1}).items.length,1);assert.throws(()=>api.search({limit:101}));assert.throws(()=>api.search({query:{}}));
 assert.equal(api.coverage().schoolsTested,0);
});
test('ambiguous names and unsafe addresses stay pending and upstream compatibility is not a test',()=>{
 const identities=[{code:'1',name:'同名大学',aliases:[]},{code:'2',name:'同名大学',aliases:[]},{code:'3',name:'测试大学（北校）',aliases:['测试北校']}];
 const data=matchDirectory(identities,[{url:'https://example.org/source',license:'MIT',entries:[{name:'同名大学',url:'https://school.edu.cn'},{name:'测试大学(北校)',url:'https://jw.school.edu.cn',support:'compatible'},{name:'测试北校',url:'http://127.0.0.1'}]}],'2026-11-17');
 assert.equal(data.pendingMatches.length,2);assert.equal(data.schools[2].endpoints.length,1);assert.equal(data.schools[2].endpoints[0].tested,false);
 for(const url of ['file:///tmp/x','http://127.0.0.1','https://x.local','https://user:pass@example.org','https://example.org/?ticket=secret'])assert.equal(publicEntryUrl(url),null);
});
test('reimport preserves manually confirmed corrections and endpoints',()=>{
 const previous={schools:[{code:'1',name:'人工校名',manualConfirmed:true,endpoints:[{id:'a',url:'https://manual.edu.cn',manualConfirmed:true}]}]};
 const incoming={schools:[{code:'1',name:'上游旧名',endpoints:[{id:'a',url:'https://stale.edu.cn'}]}]};
 const merged=mergeDirectory(previous,incoming);assert.equal(merged.schools[0].name,'人工校名');assert.equal(merged.schools[0].endpoints[0].url,'https://manual.edu.cn');assert.deepEqual(mergeDirectory(merged,incoming),merged);
});
test('official navigation excludes specialist systems that cannot represent timetable login',()=>{
 assert.equal(isTimetableLoginLabel('教务管理系统（新版）'),true);
 for(const name of ['实践教学管理系统','研究生教务系统','继续教育教学管理系统','实验教学管理系统'])assert.equal(isTimetableLoginLabel(name),false);
});
