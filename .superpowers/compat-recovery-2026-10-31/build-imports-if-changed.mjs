import {build} from '../../web/node_modules/esbuild/lib/main.js';
import {readFileSync,writeFileSync,renameSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const root=fileURLToPath(new URL('../../web/',import.meta.url));
for(const name of ['management','import']){
 const destination=resolve(root,`scripts/timetable-${name}-runtime.js`);
 const result=await build({absWorkingDir:root,entryPoints:[`modules/timetable-${name}-runtime-entry.mjs`],bundle:true,format:'iife',platform:'browser',outfile:destination,write:false});
 const bytes=Buffer.from(result.outputFiles[0].contents),current=readFileSync(destination),changed=!bytes.equals(current);
 if(changed){const staged=destination+'.compat-staged';writeFileSync(staged,bytes);renameSync(staged,destination);}
 if(!readFileSync(destination).equals(bytes))throw Error('Artifact verification failed');
 console.log(JSON.stringify({file:`scripts/timetable-${name}-runtime.js`,changed,sha256:createHash('sha256').update(bytes).digest('hex')}));
}