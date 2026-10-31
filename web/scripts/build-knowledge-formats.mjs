import {build} from 'esbuild';
import {cp,mkdir} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
const root=fileURLToPath(new URL('../',import.meta.url));
await build({absWorkingDir:root,entryPoints:['modules/knowledge-formats-runtime-entry.mjs'],bundle:true,format:'iife',platform:'browser',minify:true,outfile:'scripts/knowledge-formats-runtime.js',logLevel:'info'});
await mkdir(root+'assets/katex',{recursive:true});
await cp(root+'node_modules/katex/dist/katex.min.css',root+'assets/katex/katex.min.css');
await cp(root+'node_modules/katex/dist/fonts',root+'assets/katex/fonts',{recursive:true});
