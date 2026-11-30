export async function saveTimetableFile(file,{picker,download}={}){
 try{
  if(picker){
   const extension='.'+file.filename.split('.').pop();
   const mime=file.blob.type.split(';')[0].trim()||'application/octet-stream';
   const handle=await picker({suggestedName:file.filename,types:[{description:'时间表文件',accept:{[mime]:[extension]}}]});
   const writable=await handle.createWritable();
   try{await writable.write(file.blob);await writable.close();}catch(error){await writable.abort?.().catch(()=>{});throw error;}
   return {status:'saved',message:'文件已保存到所选位置。'};
  }
  if(!download)return {status:'unsupported',message:'当前环境无法保存文件。'};
  download(file.blob,file.filename);
  return {status:'downloaded',message:'已请求浏览器下载；保存位置由浏览器下载设置决定。'};
 }catch(error){
  if(error?.name==='AbortError')return {status:'cancelled',message:'已取消保存。'};
  return {status:'failed',message:'保存未完成：'+String(error?.message||error)+'。也可使用“下载文件”。'};
 }
}
