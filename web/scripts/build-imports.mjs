import {build} from 'esbuild';
import {productionInputs} from './production-inputs.mjs';
import {buildPaths} from './build-paths.mjs';
import {fileURLToPath} from 'node:url';
const {source,output,nodePaths,plugins}=buildPaths();
if(process.argv.includes('--mobile')){
  await build({entryPoints:[fileURLToPath(new URL('../../mobile/src/academic-page-reader.mjs',import.meta.url))],
    outfile:fileURLToPath(new URL('../../mobile/android/app/src/main/assets/academic-reader.js',import.meta.url)),
    bundle:true,format:'iife',globalName:'MindStellarAcademicPageReader',platform:'browser'});
}
await Promise.all(['management','import','import-content'].map(name=>build({absWorkingDir:source,nodePaths,plugins:[...plugins,...productionInputs('timetable-import')],entryPoints:['modules/timetable-'+name+(name==='import-content'?'-entry':'-runtime-entry')+'.mjs'],bundle:true,format:'iife',platform:'browser',minify:true,outfile:output+'/scripts/timetable-'+name+(name==='import-content'?'': '-runtime')+'.js',logLevel:'info'})));
