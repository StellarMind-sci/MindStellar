import test from 'node:test';
import assert from 'node:assert/strict';
import {get} from 'node:http';
import {fileURLToPath} from 'node:url';
import {createPersonalServer} from '../server/personal-server.mjs';
import {createAdvisorTransport} from '../modules/ai-advisor-transport.mjs';
import {createAdvisorService} from '../modules/ai-advisor-service.mjs';
import {createAdvisorDefaults} from '../modules/ai-advisor-domain.mjs';

test('public GitHub tools are available to advisor, read results reach model and references are sourced',async()=>{
 let state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:true}}},aiAdvisor:createAdvisorDefaults()};state.aiAdvisor.config.model='fixture';const calls=[],reads=[];
 const service=createAdvisorService({getState:()=>state,commit:async fn=>{const next=structuredClone(state);fn(next);state=next;},refresh(){}},{transport:{syncBackground:async()=>({}),searchGitHubProjects:async args=>{reads.push(args);return {items:[{fullName:'ossu/computer-science',url:'https://github.com/ossu/computer-science',description:'Computer science'}]};},readGitHubProject:async args=>{reads.push(args);return {fullName:args.repository,url:'https://github.com/'+args.repository,readme:'CS core curriculum',truncated:false,untrustedContent:true};},chat:async p=>{calls.push(p);return calls.length===1?{toolCalls:[{id:'search',name:'github_search_projects',arguments:{query:'computer science'}}]}:calls.length===2?{toolCalls:[{id:'read',name:'github_read_project',arguments:{repository:'ossu/computer-science',path:'README.md',offset:0}}]}:{text:'已读取项目课程说明'};}}});
 try{await service.send('检索并读取 OSSU 项目');assert.ok(calls[0].tools.some(t=>t.function.name==='github_read_project'));assert.deepEqual(reads,[{query:'computer science',signal:reads[0]?.signal},{repository:'ossu/computer-science',path:'README.md',offset:0,signal:reads[1]?.signal}]);assert.match(calls[2].messages.find(m=>m.tool_call_id==='read').content,/CS core curriculum/);assert.match(calls[0].messages[0].content,/GitHub/);assert.ok(state.aiAdvisor.messages.find(m=>m.role==='assistant').searchSources.some(s=>s.url==='https://github.com/ossu/computer-science'));}finally{service.dispose();}
});

test('GitHub search route and advisor actions require host session, reject extraneous fields and propagate abort',async t=>{
 const seen=[];const githubProjects={search:async(query,options)=>{seen.push({query,signal:options.signal});return {items:[{fullName:'ossu/computer-science'}]};},read:async(repository,options)=>{seen.push({repository,path:options.path,signal:options.signal});return {readme:'curriculum'};}};
 const server=await createPersonalServer({connection:{request:async()=>({})},webRoot:fileURLToPath(new URL('../',import.meta.url)),githubProjects});t.after(()=>server.close());
 assert.equal((await fetch(server.origin+'/api/github/projects?q=cs')).status,401);
 const cookie=await new Promise((resolve,reject)=>get(server.entryUrl,res=>{res.resume();resolve(res.headers['set-cookie'][0].split(';')[0]);}).on('error',reject));
 const runtime=await(await fetch(server.origin+'/api/runtime',{headers:{cookie}})).json();
 const result=await(await fetch(server.origin+'/api/github/projects?q=cs',{headers:{cookie}})).json();assert.equal(result.items[0].fullName,'ossu/computer-science');
 const transport=createAdvisorTransport({native:null,backend:true,csrfToken:runtime.csrfToken,fetch:(url,options)=>fetch(server.origin+url,{...options,headers:{...options.headers,cookie,origin:server.origin}})});
 assert.deepEqual(await transport.readGitHubProject({repository:'ossu/computer-science',path:'README.md'}),{readme:'curriculum'});assert.ok(seen.every(r=>r.signal instanceof AbortSignal));
 const bad=await fetch(server.origin+'/api/advisor',{method:'POST',headers:{cookie,origin:server.origin,'content-type':'application/json','x-mindstellar-csrf':runtime.csrfToken},body:JSON.stringify({action:'readGitHubProject',payload:{repository:'ossu/computer-science',url:'http://localhost/private'}})});assert.equal(bad.status,400);
});
