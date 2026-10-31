import http from 'node:http';
import https from 'node:https';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
import {Readable,Transform} from 'node:stream';
import { validateEndpoint } from '../modules/ai-provider-catalog.mjs';

function privateAddress(address) {
  const ip=address.toLowerCase();
  if(isIP(ip)===4){const [a,b]=ip.split('.').map(Number);return a===0||a===10||a===127||a===169&&b===254||a===172&&b>=16&&b<=31||a===192&&b===168||a===100&&b>=64&&b<=127||a>=224;}
  return ip==='::'||ip==='::1'||ip.startsWith('fc')||ip.startsWith('fd')||ip.startsWith('fe8')||ip.startsWith('fe9')||ip.startsWith('fea')||ip.startsWith('feb')||ip.startsWith('ff')||ip.startsWith('::ffff:')||ip.startsWith('2001:db8:');
}

// Pin the checked DNS answer for this request; never follow redirects with a credential.
export async function secureProviderFetch(urlValue, options = {}) {
  const url=new URL(urlValue);
  validateEndpoint(url.origin+url.pathname);
  const local=['127.0.0.1','localhost','[::1]'].includes(url.hostname);
  if(options.publicOnly&&local)throw new Error('endpoint_forbidden');
  const hostname=url.hostname.replace(/^\[|\]$/g,'');
  const answers=local ? [{address:hostname==='::1'?'::1':'127.0.0.1',family:hostname==='::1'?6:4}] : await lookup(hostname,{all:true});
  if(!answers.length || !local&&answers.some(x=>privateAddress(x.address)))throw new Error('endpoint_forbidden');
  const headers=new Headers(options.headers);
  let body=options.body;
  if(body instanceof FormData){const encoded=new Request(url,{method:'POST',body});body=Buffer.from(await encoded.arrayBuffer());headers.set('content-type',encoded.headers.get('content-type'));}
  return new Promise((resolve,reject)=>{
    const client=url.protocol==='https:'?https:http;
    const request=client.request(url,{method:options.method??'GET',headers:Object.fromEntries(headers),signal:options.signal,lookup:(_host,lookupOptions,cb)=>lookupOptions.all?cb(null,[answers[0]]):cb(null,answers[0].address,answers[0].family)},response=>{
      let size=0;
      const bounded=new Transform({transform(chunk,encoding,callback){size+=chunk.length;callback(size>(options.publicOnly?Math.min(20*1024*1024,Math.max(1,Number(options.maxResponseBytes)||2*1024*1024)):2*1024*1024)?new Error('provider_response_too_large'):null,chunk);}});
      response.on('error',()=>bounded.destroy(options.signal?.aborted?new DOMException('Cancelled','AbortError'):new Error('provider_response_failed')));
      bounded.on('close',()=>{response.destroy();request.destroy();});
      response.pipe(bounded);
      const noBody=[204,205,304].includes(response.statusCode);if(noBody)bounded.resume();
      resolve(new Response(noBody?null:Readable.toWeb(bounded),{status:response.statusCode,headers:response.headers}));
    });
    request.setTimeout(60000,()=>request.destroy(new Error('provider_timeout')));
    request.on('error',error=>reject(options.signal?.aborted?new DOMException('Cancelled','AbortError'):new Error('provider_unreachable')));
    request.end(body);
  });
}

