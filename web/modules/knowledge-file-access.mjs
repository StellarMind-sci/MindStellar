export async function fingerprint(file) {
 const hash=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
 return Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
}
const failure=(code,message)=>Object.assign(new Error(message),{code});
export async function saveText(handle,text,expectedVersion) {
 let permission=await handle.queryPermission({mode:'readwrite'});
 if(permission!=='granted')permission=await handle.requestPermission({mode:'readwrite'});
 if(permission!=='granted')throw failure('permission','未获得写入权限，请重新授权或导出文件。');
 if(expectedVersion!==null&&await fingerprint(await handle.getFile())!==expectedVersion)throw failure('conflict','来源已有修改，请载入外部版本或另存为。');
 let stream;
 try {
  stream=await handle.createWritable();
  // Check again after obtaining the browser write stream; external applications do not share its lock.
  if(expectedVersion!==null&&await fingerprint(await handle.getFile())!==expectedVersion)throw failure('conflict','来源已有修改，请载入外部版本或另存为。');
  await stream.write(text);await stream.close();
 } catch(error) {try{await stream?.abort();}catch{}if(error.code==='conflict')throw error;throw failure('write','保存失败，修改仍在，请检查权限和磁盘空间后重试。');}
 const file=await handle.getFile();
 if(await file.text()!==text)throw failure('verify','保存后的内容核验失败，请保留草稿并检查文件。');
 return {file,version:await fingerprint(file)};
}
