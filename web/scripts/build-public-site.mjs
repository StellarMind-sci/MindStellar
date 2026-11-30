import {mkdir,copyFile,readdir,lstat,readFile,writeFile,realpath,rm} from 'node:fs/promises';
import path from 'node:path';
import {BROWSER_PACKAGE,BROWSER_EXTENSION_ORIGIN} from '../modules/browser-release.mjs';
import {fileURLToPath} from 'node:url';
import JSZip from 'jszip';
import {browserReleaseInputs} from './browser-release-inputs.mjs';

// Publish browser resources only: never copy the repository, user backups or server.
const web=fileURLToPath(new URL('../',import.meta.url));
const release=path.resolve(web,'../tmp/sites-public');
const dist=path.join(release,'dist');
const build=await browserReleaseInputs(web);
const archive=await JSZip.loadAsync(await readFile(path.join(web,BROWSER_PACKAGE)));
const bundled=await archive.file('browser-release.json')?.async('string');
if(bundled!==JSON.stringify(build))throw Error('网页、账号服务或插件目录已更改，请重新构建知星 Browser 后发布');
const allowed=/\.(?:html|js|mjs|css|json|png|jpg|jpeg|webp|svg|ico|woff2?|ttf|otf|map|mindplugin|bcmap|pfb)$/i;
async function copyTree(from,to){
 await mkdir(to,{recursive:true});
 for(const name of await readdir(from)){
  const source=path.join(from,name),target=path.join(to,name),stat=await lstat(source);
  if(stat.isSymbolicLink())throw new Error('Release resources must not contain symlinks');
  if(stat.isDirectory())await copyTree(source,target);
  else if(allowed.test(name)&&!/(?:backup|secret|credential|\.env)/i.test(name))await copyFile(source,target);
 }
}
// Clear only this generated directory, after resolving containment and links.
try{
 const resolved=await realpath(dist);
 if((await lstat(dist)).isSymbolicLink()||resolved!==path.join(await realpath(release),'dist'))throw new Error('Unsafe release directory');
 await rm(resolved,{recursive:true,force:true,maxRetries:5,retryDelay:300});
}catch(error){if(error.code!=='ENOENT')throw error;}
await mkdir(dist,{recursive:true});
await writeFile(path.join(dist,'browser-release.json'),JSON.stringify(build)+'\n');
for(const name of ['assets','modules','plugins'])await copyTree(path.join(web,name),path.join(dist,name));
await mkdir(path.join(dist,'downloads'),{recursive:true});
await copyFile(path.join(web,BROWSER_PACKAGE),path.join(dist,BROWSER_PACKAGE));
if (process.env.MINDSTELLAR_PRODUCTION_BUILD === '2.4.1') {
  const previous = path.join(web, 'release-inputs/2.4.1/downloads');
  for (const name of await readdir(previous)) await copyFile(path.join(previous,name), path.join(dist,'downloads',name));
}
await mkdir(path.join(dist,'scripts'),{recursive:true});
for(const name of await readdir(path.join(web,'scripts')))if(name.endsWith('.js'))await copyFile(path.join(web,'scripts',name),path.join(dist,'scripts',name));
for(const name of ['知星MindStellar-v1.0.html','knowledge-base.html','account-portal.html']){
 const html=(await readFile(path.join(web,name),'utf8')).replaceAll(' http://[::1]:*','');
 await writeFile(path.join(dist,name),html);
}
const portalHeaders="  Content-Security-Policy: frame-ancestors "+BROWSER_EXTENSION_ORIGIN+"; object-src 'none'\n  Referrer-Policy: no-referrer\n";
await writeFile(path.join(dist,'_headers'),['/account-portal','/account-portal.html'].map(route=>route+'\n'+portalHeaders).join(''));
await copyFile(path.join(dist,'知星MindStellar-v1.0.html'),path.join(dist,'index.html'));
// The browser import graph shares these public definitions with the extension.
await mkdir(path.join(dist,'academic-bridge'),{recursive:true});
for(const name of ['schools.mjs','periods.mjs'])await copyFile(path.join(web,'academic-bridge',name),path.join(dist,'academic-bridge',name));
await writeFile(path.join(release,'package.json'),JSON.stringify({name:'mindstellar-public',version:'1.0.0',private:true},null,2));
await writeFile(path.join(release,'.gitignore'),'node_modules/\n');
try{
 const manifest=JSON.parse(await readFile(path.join(web,'sites-hosting.json'),'utf8'));
 await mkdir(path.join(release,'.openai'),{recursive:true});
 await writeFile(path.join(release,'.openai/hosting.json'),JSON.stringify(manifest,null,2)+'\n');
}catch(error){if(error.code!=='ENOENT')throw error;}
console.log('Browser release prepared: '+release);
