import http from 'node:http';
import {randomBytes,timingSafeEqual} from 'node:crypto';
import {mkdir,readFile,writeFile,rename} from 'node:fs/promises';
import {dirname,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {createFlowMonitor,startNativeFlowMonitor} from './flow-monitor.mjs';
import {FLOW_SITE,FLOW_BROWSER,FLOW_DESKTOP,FLOW_COMPONENT_ORIGIN} from '../modules/flow-component.mjs';

const trusted=new Set([FLOW_SITE,FLOW_BROWSER,FLOW_DESKTOP]);
const actions=new Set(['permission','enable','disable','start','status','stop','rules','presentation']);
const messages={denied:'本机监测权限已关闭，请在心流设置中允许监测。',busy:'另一项心流正在监测，请先结束原会话。',expired:'监测会话已结束，请重新连接。',invalid:'监测请求无效，请重试。'};
const fail=(kind)=>Object.assign(Error(messages[kind]),{kind});
const plain=value=>value&&typeof value==='object'&&!Array.isArray(value);

export async function createFlowController({settingsFile,executable,makeMonitor=createFlowMonitor,defaultPermission=false}={}){
 let grants={},owner=null,lease=null,mutations=Promise.resolve();
 if(settingsFile){try{grants=JSON.parse(await readFile(settingsFile,'utf8'));if(!plain(grants))throw Error('invalid');}catch(error){if(error.code!=='ENOENT')grants=Object.fromEntries([...trusted].map(site=>[site,false]));}}
 const monitor=makeMonitor({standalone:true,appOrigin:()=>owner===FLOW_DESKTOP?null:owner,
  nativeFactory:emit=>startNativeFlowMonitor(emit,{executable,observeAddress:true})});
 const permission=site=>({enabled:grants[site]??defaultPermission,component:'mindstellar-flow',version:1});
 async function change(site,enabled){
  const next={...grants,[site]:enabled};
  if(settingsFile){await mkdir(dirname(settingsFile),{recursive:true});await writeFile(settingsFile+'.tmp',JSON.stringify(next));await rename(settingsFile+'.tmp',settingsFile);}
  grants=next;
  if(!enabled&&owner===site){await monitor.stop();owner=null;lease=null;}
  return permission(site);
 }
 async function command(site,{action,payload={},lease:provided}){
  if(!actions.has(action)||!plain(payload))throw fail('invalid');
  if(action==='permission')return permission(site);
  if(action==='enable'||action==='disable')return change(site,action==='enable');
  if(!permission(site).enabled)throw fail('denied');
  if(action==='start'){
   if(owner&&monitor.isActive())throw fail('busy');
   owner=site;lease=randomBytes(32).toString('hex');
   try{const {status}=await monitor.start(payload);return {lease,status};}
   catch{owner=null;lease=null;throw fail('invalid');}
  }
  if(owner!==site||!lease||typeof provided!=='string'||!/^[a-f0-9]{64}$/.test(provided)||!timingSafeEqual(Buffer.from(provided),Buffer.from(lease)))throw fail('expired');
  if(action==='stop'){const result=await monitor.stop();owner=null;lease=null;return result;}
  if(!monitor.isActive()){owner=null;lease=null;throw fail('expired');}
  if(action==='status')return monitor.status();
  if(action==='rules')return monitor.rules(payload.rules);
  return monitor.presentation(payload);
 }
 return {
  request(site,input){
   const result=mutations.then(()=>command(site,input));
   mutations=result.catch(()=>{});
   return result.then(data=>({ok:true,data}),error=>({ok:false,message:messages[error.kind]||messages.invalid}));
  },
  async close(){await mutations;await monitor.dispose();}
 };
}

export async function serveFlowComponent({port=48765,...options}={}){
 const controller=await createFlowController({...options,defaultPermission:true});
 const server=http.createServer({maxHeaderSize:4096,requestTimeout:5000,headersTimeout:5000},async(req,res)=>{
  const site=req.headers.origin,canonical='127.0.0.1:'+server.address().port;
  res.setHeader('Cache-Control','no-store');
  const reply=(status,value)=>{if(!res.destroyed){res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'});res.end(JSON.stringify(value));}};
  if(req.headers.host!==canonical||req.url!=='/v1/flow'||!trusted.has(site))return reply(403,{ok:false});
  res.setHeader('Access-Control-Allow-Origin',site);res.setHeader('Vary','Origin');
  if(req.method==='OPTIONS'){
   res.writeHead(204,{'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'Content-Type','Access-Control-Allow-Private-Network':'true'});res.end();return;
  }
  if(req.method!=='POST'||req.headers['content-type']?.split(';')[0]!=='application/json')return reply(415,{ok:false});
  try{
   let length=0;const chunks=[];
   for await(const chunk of req){length+=chunk.length;if(length>128*1024)throw fail('invalid');chunks.push(chunk);}
   const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(!plain(input))throw fail('invalid');
   const result=await controller.request(site,input);reply(result.ok?200:400,result);
  }catch(error){reply(400,{ok:false,message:messages[error.kind]||messages.invalid});}
 });
 server.maxConnections=16;server.keepAliveTimeout=1500;
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve);});
 return {port:server.address().port,async close(){const closed=new Promise(resolve=>server.close(resolve));server.closeAllConnections();await controller.close();await closed;}};
}

export async function relayComponent(input){
 try{
  const response=await fetch(FLOW_COMPONENT_ORIGIN+'/v1/flow',{method:'POST',headers:{origin:FLOW_DESKTOP,'content-type':'application/json'},
   body:JSON.stringify(input),redirect:'error',signal:AbortSignal.timeout(input?.action==='start'?15000:6000)});
  return await response.json();
 }catch{return {ok:false,message:'设备监测不可用，请重新连接或改用普通专注。'};}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const folder=dirname(fileURLToPath(import.meta.url));
 const service=await serveFlowComponent({settingsFile:join(process.env.LOCALAPPDATA,'MindStellar','Flow','permissions.json'),executable:join(folder,'MindStellar-flow.exe')});
 const stop=()=>void service.close().then(()=>process.exit());
 process.stdin.once('data',stop);process.stdin.once('end',stop);process.stdin.resume();process.once('SIGTERM',stop);
}
