export async function portableText(text,media){
 let result=text;
 for(const match of text.matchAll(/\{\{media:([^}]+)\}\}/g)){
  const item=media.get(match[1]);if(!item)throw Error('媒体缺失，请重新插入后保存或导出。');
  const mime=item.file.type;if(!/^(image|audio|video)\/[a-z0-9.+-]+$/i.test(mime))throw Error('媒体格式无效，请重新选择。');
  const src=await new Promise((resolve,reject)=>{const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=()=>reject(Error('媒体读取失败'));reader.readAsDataURL(item.file);});
  const name=item.name.replace(/[<>"&]/g,'_');
  const markup=item.kind==='image'?`<img src="${src}" alt="${name}">`:`<${item.kind} controls src="${src}"></${item.kind}>`;
  result=result.replace(match[0],markup);
 }
 return result;
}
