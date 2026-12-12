import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import path from 'node:path';
import {build} from 'esbuild';

// Serve the real application with a fresh, in-memory workspace build. This never
// rewrites the distributable bundle or accesses a user's browser profile.
export async function startOnboardingSourceServer(){
 const root=path.resolve(fileURLToPath(new URL('../../',import.meta.url)));
 const bundle=await build({absWorkingDir:root,entryPoints:['modules/learning-workspace-runtime-entry.mjs'],bundle:true,format:'iife',platform:'browser',target:'es2020',minify:true,write:false,logLevel:'silent'});
 const server=createServer(async(req,res)=>{
  const url=new URL(req.url,'http://127.0.0.1');
  if(url.pathname==='/scripts/learning-workspace-runtime.js'){res.setHeader('content-type','text/javascript');res.end(bundle.outputFiles[0].contents);return;}
  let name;try{name=decodeURIComponent(url.pathname==='/'?'/知星MindStellar-v1.0.html':url.pathname).slice(1);}catch{res.writeHead(400);res.end();return;}
  const file=path.resolve(root,name);
  if(!file.startsWith(root+path.sep)){res.writeHead(404);res.end();return;}
  const type={'.js':'text/javascript','.mjs':'text/javascript','.css':'text/css','.json':'application/json','.html':'text/html;charset=utf-8','.svg':'image/svg+xml','.png':'image/png','.webp':'image/webp','.woff2':'font/woff2'}[path.extname(file)];
  try{const bytes=await readFile(file);res.setHeader('content-type',type||'application/octet-stream');res.end(bytes);}catch{res.writeHead(404);res.end();}
 });
 await new Promise(r=>server.listen(0,'127.0.0.1',r));
 return {entryUrl:`http://127.0.0.1:${server.address().port}/`,close:()=>new Promise((resolve,reject)=>server.close(error=>error?reject(error):resolve()))};
}
