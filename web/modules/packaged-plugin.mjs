import {parsePluginPackage,sha256Text} from './plugin-packages.mjs';

// The extension stores each executable once. Reassemble the original package
// before performing the same integrity check used for a web installation.
export async function readPackagedPlugin(entry,{signal,onProgress}={}){
 const read=async path=>{
  const response=await fetch(new URL(path,document.baseURI),{signal});
  if(!response.ok)throw Error('扩展中的插件文件缺失，请重新安装知星 Browser。');
  return response.text();
 };
 onProgress?.({loaded:0,total:entry.bytes});
 const [json,script]=await Promise.all([read('plugins/'+entry.id+'.package.json'),read('plugins/'+entry.id+'.mjs')]);
 const pkg=JSON.parse(json),suffix='\nexport default MindStellarPluginModule;\n';
 if(!script.endsWith(suffix))throw Error('扩展中的插件文件不完整，请重新安装知星 Browser。');
 pkg.files['entry.js']=script.slice(0,-suffix.length);
 if(entry.id==='knowledge-base'){
  for(const match of pkg.files['knowledge.html'].matchAll(/\u001e(\d+)\u001e/g)){
   const body=await read('scripts/knowledge-page-'+match[1]+'.js');
   pkg.files['knowledge.html']=pkg.files['knowledge.html'].replace(match[0],()=>body);
  }
 }
 const text=JSON.stringify(pkg);
 if(await sha256Text(text)!==entry.sha256)throw Error('插件校验失败，请重新安装知星 Browser。');
 onProgress?.({loaded:entry.bytes,total:entry.bytes,percent:100});
 return parsePluginPackage(text,{allowOfficial:true,expectedId:entry.id});
}
