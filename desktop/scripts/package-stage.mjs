import {cp,mkdir,readFile,writeFile,mkdtemp,readdir,stat,realpath,rm} from 'node:fs/promises';
import path from 'node:path';
import {tmpdir} from 'node:os';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
export const WEB_PAYLOAD=['知星MindStellar-v1.0.html','knowledge-base.html','modules','scripts','assets','plugins','server','browser-extension','downloads'];
const buildScripts=new Set(['build-paths.mjs','build-imports.mjs','build-workspace.mjs','build-plugins.mjs','build-knowledge-formats.mjs','build-deferred.mjs','measure-plugin-startup.mjs']);
export function includeWebPayload(relative){
 const name=relative.split(path.sep).join('/');
 if(name.startsWith('scripts/')&&(buildScripts.has(name.slice(8))||name.slice(8).startsWith('build-')))return false;
 // The user-provided master stays in source control; UI and window icons use its transparent derivative.
 return name!=='assets/brand/mindstellar-logo.png' && name!=='downloads/MindStellar-Flow-Setup.exe';
}
async function bytes(directory){let count=0,total=0;for(const item of await readdir(directory,{withFileTypes:true})){const file=path.join(directory,item.name);if(item.isDirectory()){const nested=await bytes(file);count+=nested.count;total+=nested.total;}else{count++;total+=(await stat(file)).size;}}return {count,total};}
export async function removePackageStage(stage){
 const parent=await realpath(tmpdir()),target=await realpath(stage);
 if(path.dirname(target)!==parent||!path.basename(target).startsWith('mindstellar-package-'))throw Error('Refusing to remove a non-owned packaging directory');
 await rm(target,{recursive:true,force:true});
}
export async function createPackageStage(root){
 const stage=await mkdtemp(path.join(await realpath(tmpdir()),'mindstellar-package-'));
 try{
  const desktop=path.join(root,'desktop'),web=path.join(root,'web');
  await mkdir(path.join(stage,'desktop'));await mkdir(path.join(stage,'web'));
  for(const file of ['bootstrap.cjs','main.mjs','preload.cjs','modules'])await cp(path.join(desktop,file),path.join(stage,'desktop',file),{recursive:true});
  let sourceBytes=0;const excluded=[];
  const {version:browserVersion}=JSON.parse(await readFile(path.join(web,'browser-extension','manifest.json'),'utf8'));
  const browserZip='mindstellar-browser-'+browserVersion+'.zip';
  const packageBytes=await readFile(path.join(web,'downloads',browserZip));
  for(const file of WEB_PAYLOAD){
   if(file==='downloads'){
    await mkdir(path.join(stage,'web',file));
    await writeFile(path.join(stage,'web',file,browserZip),packageBytes);
    const marker='browser-release.json';
    await cp(path.join(stage,'web','browser-extension',marker),path.join(stage,'web',file,marker));
    sourceBytes+=packageBytes.length+(await stat(path.join(stage,'web',file,marker))).size;
    continue;
   }
   if(file==='browser-extension'){
    const JSZip=createRequire(path.join(web,'package.json'))('jszip');
    const archive=await JSZip.loadAsync(packageBytes);
    const target=path.join(stage,'web',file);
    for(const entry of Object.values(archive.files)){
     if(entry.dir)continue;
     const dest=path.resolve(target,entry.name);
     if(!dest.startsWith(target+path.sep))throw Error('Invalid browser package path');
     const bytes=await entry.async('nodebuffer');sourceBytes+=bytes.length;
     await mkdir(path.dirname(dest),{recursive:true});await writeFile(dest,bytes);
    }
    continue;
   }
   await cp(path.join(web,file),path.join(stage,'web',file),{recursive:true,filter:async source=>{const relative=path.relative(web,source),info=await stat(source);if(info.isFile()){sourceBytes+=info.size;if(!includeWebPayload(relative)){excluded.push({path:relative.split(path.sep).join('/'),bytes:info.size});return false;}}return true;}});
  }
  await cp(path.join(desktop,'node_modules','jose'),path.join(stage,'node_modules','jose'),{recursive:true});
  const metadata=JSON.parse(await readFile(path.join(desktop,'package.json'),'utf8'));
  await writeFile(path.join(stage,'package.json'),JSON.stringify({name:metadata.name,version:metadata.version,main:'desktop/bootstrap.cjs',type:'module',license:'UNLICENSED',description:metadata.description,dependencies:metadata.dependencies},null,2));
  const payload=await bytes(path.join(stage,'web'));
  return {stage,metadata,report:{sourceWebBytes:sourceBytes,distributedWebBytes:payload.total,webFiles:payload.count,excluded,
   browserExtension:{version:browserVersion,sha256:createHash('sha256').update(packageBytes).digest('hex')}}};
 }catch(error){await removePackageStage(stage);throw error;}
}
