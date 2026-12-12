import test from 'node:test';
import assert from 'node:assert/strict';
import {createLocalDirectoryRequest} from '../modules/local-directory-adapters.mjs';
test('directory discovery is shared with status/read/write; CSRF refresh is bounded and retries once',async()=>{
 let sessions=0,expired=false,posts=0;const tokens=[];
 const fetcher=async(url,options={})=>{if(url.endsWith('/session')){sessions++;return Response.json({available:true,csrfToken:'token-'+sessions});}posts++;tokens.push(options.headers['X-MindStellar-CSRF']);if(expired&&sessions===1)return Response.json({ok:false},{status:403});return Response.json({ok:true,data:[]});};
 const request=createLocalDirectoryRequest(fetcher);await Promise.all([request.session(),request.session()]);await request({action:'status'});await request({action:'list'});assert.equal(sessions,1);expired=true;await request({action:'read',payload:{id:'chosen',name:'mindstellar-index-test.json'}});assert.equal(sessions,2);assert.equal(posts,4);assert.deepEqual(tokens,['token-1','token-1','token-1','token-2']);
});
test('directory session expiration does not repeat mutations or expose raw response errors',async()=>{
 const request=createLocalDirectoryRequest(async url=>url.endsWith('/session')?Response.json({available:true,csrfToken:'token'}):Response.json({raw:'private path'},{status:401}));await assert.rejects(request({action:'write'}),/重新打开/);
});
