import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
for(const name of ['management','import'])await build({absWorkingDir:root,entryPoints:['modules/timetable-'+name+'-runtime-entry.mjs'],bundle:true,format:'iife',platform:'browser',outfile:'scripts/timetable-'+name+'-runtime.js',logLevel:'info'});
