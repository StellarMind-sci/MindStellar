import {cp,mkdir,readFile,writeFile,mkdtemp} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {packager} from '@electron/packager';

const desktop=path.resolve(fileURLToPath(new URL('../',import.meta.url))),root=path.dirname(desktop),stage=await mkdtemp(path.join(root,'tmp','desktop-stage-'));
await mkdir(path.join(stage,'desktop'),{recursive:true});await mkdir(path.join(stage,'web'),{recursive:true});
for(const file of ['bootstrap.cjs','main.mjs','preload.cjs','modules'])await cp(path.join(desktop,file),path.join(stage,'desktop',file),{recursive:true});
for(const file of ['知星MindStellar-v1.0.html','knowledge-base.html','modules','scripts','assets'])await cp(path.join(root,'web',file),path.join(stage,'web',file),{recursive:true});
await cp(path.join(desktop,'node_modules','jose'),path.join(stage,'node_modules','jose'),{recursive:true});
const metadata=JSON.parse(await readFile(path.join(desktop,'package.json'),'utf8'));
await writeFile(path.join(stage,'package.json'),JSON.stringify({name:metadata.name,version:metadata.version,main:'desktop/bootstrap.cjs',type:'module',license:'UNLICENSED',description:metadata.description},null,2));
const outputs=await packager({dir:stage,out:path.join(desktop,'dist/personal'),name:'MindStellar',platform:'win32',arch:'x64',electronVersion:metadata.devDependencies.electron,...(process.env.MINDSTELLAR_ELECTRON_ZIP_DIR?{electronZipDir:path.resolve(process.env.MINDSTELLAR_ELECTRON_ZIP_DIR)}:{}),asar:true,overwrite:false,prune:false,win32metadata:{CompanyName:'MindStellar',FileDescription:'知星 MindStellar',ProductName:'知星 MindStellar'}});
console.log(JSON.stringify({outputs,sourceStage:stage}));
