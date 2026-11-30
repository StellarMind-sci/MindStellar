import {mkdir,readdir,readFile,writeFile} from 'node:fs/promises';
import path from 'node:path';

// MV3 only runs packaged scripts. Move the legacy HTML's authored callbacks to
// static functions at build time. Runtime values stay data, never script text.
function externalizeHandlers(html) {
 const handlers=[], events=new Set();
 const output=html.replace(/\s(on(click|change|submit|mouseenter|mouseleave))="([^"\r\n]*)"/g,(_,__,event,source)=>{
  const id=handlers.length, values=[];
  const argument=(expression,encoded,numeric=false)=>{
   const name='data-ms-'+event+'-arg'+values.length;
   values.push(' '+name+'="'+expression+'"');
   const read='this.getAttribute("'+name+'")';
   return numeric?'Number('+read+')':encoded?'decodeURIComponent('+read+')':read;
  };
  const interpolated=expression=>'$'+'{encodeURIComponent(String('+expression+'))}';
  let body=source.replace(/\\'' \+ ([\w.]+) \+ '\\'/g,(_,v)=>argument("' + encodeURIComponent(String("+v+")) + '",true))
   .replace(/' \+ ([\w.]+) \+ '/g,(_,v)=>argument("' + "+v+" + '",false,true))
   .replace(/'\$\{([^{}]+)\}'/g,(_,v)=>argument(interpolated(v),true))
   .replace(/\$\{([^{}]+)\}/g,(_,v)=>argument(interpolated(v),true,true))
   .replace(/\\'/g,"'");
  handlers.push('function(event){'+body+'}');events.add(event);
  return ' data-ms-'+event+'="'+id+'"'+values.join('');
 });
 const names=JSON.stringify([...events]);
 const script='(()=>{const callbacks=['+handlers.join(',\n')+'];\n'+
  'for(const type of '+names+'){document.addEventListener(type,event=>{for(const node of event.composedPath()){'+
  'const key=node.getAttribute?.("data-ms-"+type);if(key!=null&&Object.hasOwn(callbacks,key)&&typeof callbacks[key]==="function"&&node["on"+type]==null)node["on"+type]=callbacks[key];}},true);}})();';
 return {html:output,script};
}

async function listFiles(dir,base=dir){
 const files=[];
 for(const entry of await readdir(dir,{withFileTypes:true})){
  const item=path.join(dir,entry.name);
  if(entry.isDirectory())files.push(...await listFiles(item,base));
  else if(entry.isFile())files.push(path.relative(base,item).split(path.sep).join('/'));
 }
 return files;
}

export async function buildBrowserWorkspace(web,extension){
 const out=path.join(extension,'workspace'),files=[];
 async function emit(name,data){const dest=path.join(out,name);await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,data);files.push(name);}
 async function copy(name){await emit(name,await readFile(path.join(web,name)));}
 for(const name of await listFiles(path.join(web,'assets'))){
  if(name!=='brand/mindstellar-logo.png')await copy('assets/'+name);
 }
 for(const name of await readdir(path.join(web,'scripts')))if(name.endsWith('.js'))await copy('scripts/'+name);
 let html=await readFile(path.join(web,'知星MindStellar-v1.0.html'),'utf8');
 html=html.replace(/<link[^>]+https:\/\/fonts\.(?:googleapis|gstatic)\.com[^>]*>\r?\n/g,'');
 html=html.replace("script-src 'self' 'unsafe-inline'", "script-src 'self'");
 html=html.replace("frame-src 'self' blob:", "frame-src 'self' blob: https://mindstellar.pages.dev");
 const built=externalizeHandlers(html);
 await emit('scripts/workspace-events.js',built.script);
 const scripts=[];
 html=built.html.replace(/<script([^>]*)>([\s\S]*?)<\/script>/gi,(tag,attrs,code)=>{
  if(/\bsrc\s*=/.test(attrs))return tag;
  const file='scripts/workspace-'+(scripts.length+1)+'.js';scripts.push([file,code]);
  return '<script'+attrs+' src="'+file+'"></script>';
 });
 for(const [name,code] of scripts)await emit(name,code);
 await emit('index.html',html.replace('<meta charset="UTF-8">','<meta charset="UTF-8"><script src="scripts/workspace-events.js"></script>'));
 // Only catalogue entries shipped with this build have an executable entry.
 const catalog=JSON.parse((await readFile(path.join(web,'modules/plugin-catalog.mjs'),'utf8')).match(/OFFICIAL_PLUGIN_CATALOG=(\[[\s\S]*\]);/)[1]);
 for(const entry of catalog){
  const raw=await readFile(path.join(web,entry.url),'utf8'),pkg=JSON.parse(raw);
  await emit('plugins/'+entry.id+'.mjs',pkg.files['entry.js']+'\nexport default MindStellarPluginModule;\n');
  pkg.files['entry.js']='';
  if(entry.id==='knowledge-base'){
   let n=0;const parts=[];
   const knowledge=pkg.files['knowledge.html'].replace(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/gi,(_,attrs,code)=>{
    const name='scripts/knowledge-page-'+(++n)+'.js';parts.push([name,code]);return '<script'+attrs+' src="'+name+'"></script>';
   });
   await emit('knowledge-base.html',knowledge);
   for(let i=0;i<parts.length;i++)pkg.files['knowledge.html']=pkg.files['knowledge.html'].replace(parts[i][1],()=>'\u001e'+(i+1)+'\u001e');
   for(const [name,code] of parts)await emit(name,code);
  }
  await emit('plugins/'+entry.id+'.package.json',JSON.stringify(pkg));
 }
 return files.map(name=>'workspace/'+name);
}
