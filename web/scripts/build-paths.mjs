import {fileURLToPath} from 'node:url';
import path from 'node:path';

// Android owns a separate source snapshot; rebuild it without copying newer Web UI.
export function buildPaths(){
 const web=fileURLToPath(new URL('../',import.meta.url));
 const mobile=process.argv.includes('--mobile');
 return {
  source:mobile?path.resolve(web,'../mobile/src'):web,
  output:mobile?path.resolve(web,'../mobile/public'):web,
  nodePaths:[path.join(web,'node_modules')],
  // The school definitions belong to the browser extension and are shared by
  // the import UI; Android's module-only snapshot has no extension directory.
  plugins:mobile?[{name:'shared-academic-data',setup(build){
   build.onResolve({filter:/^\.\.\/academic-bridge\/(schools|periods)\.mjs$/},args=>({path:path.join(web,'academic-bridge',path.basename(args.path))}));
  }}]:[],
  metadata:path.resolve(web,'../tmp',mobile?'mobile-workspace-build-meta.json':'workspace-build-meta.json'),
  mobile,
 };
}
