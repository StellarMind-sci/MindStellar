import {createServer} from 'node:http';
import {randomBytes} from 'node:crypto';
import {existsSync} from 'node:fs';
import path from 'node:path';
import {spawn} from 'node:child_process';
import {BROWSER_EXTENSION_ORIGIN} from '../../web/modules/browser-release.mjs';
import {normalizeAcademicUrl} from '../../web/modules/academic-url.mjs';

export function browserExecutable(browser,env=process.env,exists=existsSync){
 const suffix=browser==='chrome'?'Google/Chrome/Application/chrome.exe':browser==='edge'?'Microsoft/Edge/Application/msedge.exe':null;
 if(!suffix)return null;
 return [env.LOCALAPPDATA,env.PROGRAMFILES,env['PROGRAMFILES(X86)']||env['ProgramFiles(x86)']].filter(Boolean).map(root=>path.join(root,suffix)).find(exists)||null;
}
export function launchBrowser(executable,urls){return new Promise((resolve,reject)=>{const child=spawn(executable,urls,{detached:true,stdio:'ignore',windowsHide:true,shell:false});child.once('error',reject);child.once('spawn',()=>{child.unref();resolve();});});}
export async function createAcademicReceiver(onResult,{extensionOnly=false}={}){
 const token=randomBytes(32).toString('hex');let origin,closed=false;
 const server=createServer(async(req,res)=>{
  const reply=(status,body,type='application/json')=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Content-Security-Policy':"default-src 'none'; script-src 'nonce-"+token+"'; connect-src 'self'; style-src 'unsafe-inline'; frame-ancestors 'none'"});res.end(body);};
  if(req.headers.host!==new URL(origin).host||req.url!=='/?mindstellar-academic='+token)return reply(404,'{}');
  if(extensionOnly){
   if(req.headers.origin!==BROWSER_EXTENSION_ORIGIN)return reply(403,'{}');
   res.setHeader('Access-Control-Allow-Origin',BROWSER_EXTENSION_ORIGIN);
   if(req.method==='OPTIONS'){res.setHeader('Access-Control-Allow-Methods','POST');res.setHeader('Access-Control-Allow-Headers','Content-Type');return reply(204,'');}
  }
  if(!extensionOnly&&req.method==='GET')return reply(200,`<!doctype html><html lang="zh-CN" data-mindstellar-academic-receiver><meta charset="utf-8"><title>知星课表接收</title><body><h1>知星课表接收</h1><p id="status">在教务课表页面使用知星 Browser 读取课表，然后选择此页面回传。确认导入请回到知星客户端。</p><script nonce="${token}">document.addEventListener('mindstellar-academic-result',async event=>{const {requestId,payload}=event.detail||{};let result;try{const response=await fetch(location.href,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId,payload})});result=await response.json();}catch{result={ok:false,error:'客户端连接已断开，请在知星中重新打开教务入口。'};}document.getElementById('status').textContent=result.ok?'已送到知星预览，请返回客户端核对并确认导入。':result.error;document.dispatchEvent(new CustomEvent('mindstellar-academic-ack',{detail:{requestId,...result}}));});document.dispatchEvent(new CustomEvent('mindstellar-academic-ping',{detail:{active:true}}));</script></body></html>`,'text/html; charset=utf-8');
  if(req.method!=='POST'||req.headers.origin!==(extensionOnly?BROWSER_EXTENSION_ORIGIN:origin)||!String(req.headers['content-type']).startsWith('application/json'))return reply(403,'{}');
  try{const chunks=[];let size=0;for await(const chunk of req){size+=chunk.length;if(size>8*1024*1024)throw Error('too_large');chunks.push(chunk);}const input=JSON.parse(Buffer.concat(chunks).toString('utf8'));if(typeof input.requestId!=='string'||input.requestId.length>200||!input.payload||typeof input.payload!=='object')throw Error('invalid');const result=await onResult(input);reply(200,JSON.stringify(result?.ok===true?{ok:true}:{ok:false,error:result?.error||'未能在客户端预览，请返回知星重试。'}));}catch{reply(400,JSON.stringify({ok:false,error:'课表回传失败，请重新读取或导出文件导入。'}));}
 });
 await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});origin='http://127.0.0.1:'+server.address().port;
 const close=()=>{if(!closed){closed=true;clearTimeout(expiry);server.close();server.closeAllConnections();}};
 const expiry=setTimeout(close,30*60*1000);expiry.unref();
 return {url:origin+'/?mindstellar-academic='+token,close};
}
export function createAcademicBrowser({find=browserExecutable,launch=launchBrowser,receiver=createAcademicReceiver}){
 let cancelRead,lastOpened;
 function stopped(message){return {ok:false,message};}
 return {
  async open(input={}){
   let url;try{url=normalizeAcademicUrl(input?.url);}catch(error){return {ok:false,code:String(input?.url??'').trim()?'invalid_url':'empty_url',message:error.message};}
   const executable=find(input?.browser);if(!executable)return {ok:false,code:'browser_unavailable',message:'未找到所选浏览器，请安装后重试，或改选另一浏览器。'};
   try{await launch(executable,[url]);lastOpened={browser:input.browser,origin:new URL(url).origin};return {ok:true,code:'opened',url};}
   catch{return {ok:false,code:'launch_failed',message:'浏览器未能启动，请重试，或选择课表文件。'};}
  },
  async read(input={}){
   const executable=find(input?.browser);
   if(!executable)return stopped('未找到所选浏览器，请改选浏览器或导入文件。');
   if(cancelRead)return stopped('请先完成已打开的选页窗口。');
   let finish,session,timer,settled=false;
   const done=new Promise(resolve=>{finish=value=>{if(!settled){settled=true;clearTimeout(timer);resolve(value);}};});
   cancelRead=()=>finish(stopped('已取消读取，请重新选择课表页面。'));
   try{
    session=await receiver(async ({payload})=>{
     if(settled)return {ok:false};
     if(payload.type==='connected'){
      clearTimeout(timer);timer=setTimeout(()=>finish(stopped('选页已超时，请重新读取。')),5*60*1000);
     }else if(payload.type==='cancel')finish(stopped(String(payload.message||'已取消读取。').slice(0,300)));
     else if(payload.type==='capture'&&['mindstellar.academic.capture.v1','mindstellar.academic.capture.v2'].includes(payload.capture?.schema))
      finish({ok:true,payload:payload.capture});
     else return {ok:false};
     return {ok:true};
    },{extensionOnly:true});
    const options=new URLSearchParams({receiver:session.url});
    if(lastOpened?.browser===input.browser)options.set('origin',lastOpened.origin);
    timer=setTimeout(()=>finish(stopped('未连接所选浏览器的知星 Browser，请安装或更新扩展后重试，或导入课表文件。')),12000);
    await launch(executable,[BROWSER_EXTENSION_ORIGIN+'/desktop-academic.html#'+options]);
    return await done;
   }catch{return stopped('无法打开选页窗口，请检查浏览器与扩展后重试。');}
   finally{clearTimeout(timer);cancelRead=null;if(session)setTimeout(session.close,150).unref();}
  },
  close(){cancelRead?.();}
 };
}
