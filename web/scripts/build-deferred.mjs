import {build} from 'esbuild';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
// These bundles are loaded by script URL, outside the workspace import graph.
await Promise.all(['knowledge-document','timetable-export'].map(name=>build({
 absWorkingDir:root,entryPoints:[`modules/${name}-runtime-entry.mjs`],
 outfile:`scripts/${name}-runtime.js`,bundle:true,format:'iife',platform:'browser',
 target:'es2020',minify:true,legalComments:'inline',logLevel:'info'
})));
