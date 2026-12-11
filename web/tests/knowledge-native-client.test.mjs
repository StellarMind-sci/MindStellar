import test from 'node:test';
import assert from 'node:assert/strict';
import {knowledgeNativeRequest,knowledgeNativeSession} from '../modules/knowledge-native.mjs';

const session=()=>Response.json({csrfToken:'token',capabilities:{knowledgeFilesystem:true}});
const html=()=>new Response('<!DOCTYPE html>',{headers:{'Content-Type':'text/html'}});

test('a website response is reported in Chinese and a failed connection can retry',async()=>{
  let calls=0;
  const fetcher=async()=>++calls===1?html():session();
  await assert.rejects(knowledgeNativeSession(fetcher),{code:'knowledge_native',reason:'unexpected_response'});
  assert.equal((await knowledgeNativeSession(fetcher)).csrfToken,'token');
  assert.equal(calls,2);
});

test('expired sessions and HTML file responses have distinct recovery errors',async()=>{
  await assert.rejects(knowledgeNativeSession(async()=>new Response(null,{status:401})),{reason:'session_required'});
  await assert.rejects(knowledgeNativeRequest('status',{},async url=>url.endsWith('/session')?session():html()),{reason:'unexpected_response'});
});

test('a rejected file request acquires a fresh session before retrying',async()=>{
  const tokens=[];
  let sessions=0;
  const fetcher=async(url,options)=>{
    if(url.endsWith('/session'))return Response.json({csrfToken:'token-'+ ++sessions,capabilities:{knowledgeFilesystem:true}});
    const token=options.headers['X-MindStellar-CSRF'];tokens.push(token);
    return token==='token-1'?new Response(null,{status:403}):Response.json({ok:true,data:{rootPath:'library'}});
  };
  assert.deepEqual(await knowledgeNativeRequest('root/status',{},fetcher),{rootPath:'library'});
  assert.deepEqual(tokens,['token-1','token-2']);
});
