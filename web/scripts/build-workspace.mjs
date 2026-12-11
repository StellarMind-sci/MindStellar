import {build} from 'esbuild';
import {writeFile,mkdir} from 'node:fs/promises';
import path from 'node:path';
import {buildPaths} from './build-paths.mjs';
const {source,output,nodePaths,plugins,metadata}=buildPaths();
const common={absWorkingDir:source,nodePaths,plugins,bundle:true,format:'iife',platform:'browser',target:'es2020',minify:true,legalComments:'none',logLevel:'info'};
const [result]=await Promise.all([
 build({...common,entryPoints:['modules/learning-workspace-runtime-entry.mjs'],outfile:output+'/scripts/learning-workspace-runtime.js',metafile:true}),
 ...(!process.argv.includes('--mobile')?[build({...common,entryPoints:['modules/account-portal.mjs'],outfile:output+'/scripts/account-portal.js'})]:[]),
 build({...common,entryPoints:['modules/capture-runtime-entry.mjs'],outfile:output+'/scripts/capture-runtime.js'}),
]);
await mkdir(path.dirname(metadata),{recursive:true});await writeFile(metadata,JSON.stringify(result.metafile));
