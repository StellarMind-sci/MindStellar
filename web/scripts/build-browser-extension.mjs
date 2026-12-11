import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import JSZip from 'jszip';
import {buildBrowserWorkspace} from './build-browser-workspace.mjs';
import {browserReleaseInputs} from './browser-release-inputs.mjs';
const web=fileURLToPath(new URL('../',import.meta.url)),out=path.join(web,'browser-extension');
await mkdir(path.join(out,'academic'),{recursive:true});await mkdir(path.join(out,'flow'),{recursive:true});
for(const file of ['capture.mjs','collect-eams.mjs','schools.mjs','periods.mjs','systems.mjs'])await copyFile(path.join(web,'academic-bridge',file),path.join(out,'academic',file));
await copyFile(path.join(web,'modules/study-replica.mjs'),path.join(out,'study-replica.mjs'));
const files=['account-host.html','account-host.mjs','study-link.js','study-background.mjs','study-replica.mjs','icon128.png','manifest.json','background.mjs','app-bridge.js','control.html','web-control.mjs','control-client.mjs','tab-picker.mjs','desktop-academic.html','desktop-academic.mjs',
 'sidepanel.html','sidepanel.css','sidepanel.mjs','sidebar-state.mjs','sidebar-background.mjs','page-access.mjs','capture-file.mjs',
 ...['capture.mjs','collect-eams.mjs','schools.mjs','periods.mjs','systems.mjs'].map(f=>'academic/'+f)];
files.push(...await buildBrowserWorkspace(web,out));
const release=await browserReleaseInputs(web);
const {version} = JSON.parse(await readFile(path.join(out,'manifest.json'),'utf8'));
if(version!==release.version)throw Error('扩展清单与网页版本不一致');
await writeFile(path.join(out,'browser-release.json'),JSON.stringify(release));
files.push('browser-release.json');
const zip=new JSZip();for(const file of files.sort())zip.file(file,await readFile(path.join(out,file)),{date:new Date('2026-01-01T00:00:00Z')});
// JSZip otherwise timestamps auto-created directories with the local build time.
const production = process.env.MINDSTELLAR_PRODUCTION_BUILD === '2.4.1';
const directoryDates = production ? JSON.parse(await readFile(new URL('../release-inputs/2.4.1/zip-directories.json',import.meta.url))) : {};
zip.forEach((name,entry) => {
  if (entry.dir) entry.date = new Date(directoryDates[name] ?? '2026-01-01T00:00:00Z');
});
await mkdir(path.join(web,'downloads'),{recursive:true});const target=path.join(web,'downloads',`mindstellar-browser-${version}.zip`);await writeFile(target,await zip.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:9}}));console.log(target);
if(process.argv.includes('--refresh-unpacked')){
  for(const file of files){
    const dest=path.join(web,'downloads',file);
    await mkdir(path.dirname(dest),{recursive:true});
    await copyFile(path.join(out,file),dest);
  }
}



