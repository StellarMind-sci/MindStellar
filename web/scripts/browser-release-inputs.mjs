import {createHash} from 'node:crypto';
import {readFile,readdir} from 'node:fs/promises';
import path from 'node:path';
import {BROWSER_VERSION} from '../modules/browser-release.mjs';
import {OFFICIAL_PLUGIN_CATALOG} from '../modules/plugin-catalog.mjs';

export async function browserReleaseInputs(web){
  const scripts=(await readdir(path.join(web,'scripts'))).filter(name=>name.endsWith('.js')).map(name=>'scripts/'+name);
  const files=['知星MindStellar-v1.0.html','account-portal.html','modules/plugin-catalog.mjs',...scripts,...OFFICIAL_PLUGIN_CATALOG.map(p=>p.url)];
  const sources=createHash('sha256');
  for(const name of files.sort()){
    const bytes=await readFile(path.join(web,name));
    const hash=createHash('sha256').update(bytes).digest('hex');
    sources.update(name+'\0'+hash+'\n');
  }
  return {version:BROWSER_VERSION,sourceHash:sources.digest('hex'),plugins:Object.fromEntries(OFFICIAL_PLUGIN_CATALOG.map(p=>[p.id,p.version]))};
}
