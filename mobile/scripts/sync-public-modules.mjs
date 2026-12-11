import {readdir,copyFile,mkdir} from 'node:fs/promises';
const source=new URL('../src/modules/',import.meta.url),target=new URL('../public/modules/',import.meta.url);
await mkdir(target,{recursive:true});
for(const name of await readdir(source))if(name.endsWith('.mjs'))await copyFile(new URL(name,source),new URL(name,target));
console.log('Android standalone modules synchronized from the mobile adapters.');
