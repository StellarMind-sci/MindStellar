export function decodeTimetableFile(value,FileType=File){
 if(!value)return null;
 if(value.error)throw new Error(value.error);
 const bytes=Uint8Array.from(atob(value.base64),char=>char.charCodeAt(0));
 return new FileType([bytes],value.name,{type:value.type});
}
export function installTimetableFileIntake({plugin,target=window,report=message=>target.alert(message)}){
 target.__mindstellarTimetableFiles={async pick(){const result=await plugin.pick();return decodeTimetableFile(result.file);}};
 let busy=false;
 async function drain(){
  if(busy||typeof target.importTimetableFile!=='function'||!target.__mindstellarNativeStorageReady)return;
  busy=true;
  try{const result=await plugin.takePending();if(result.file)await target.importTimetableFile(decodeTimetableFile(result.file));}
  catch(error){report(error?.message||'课表读取失败，请重新选择文件。');}
  finally{busy=false;}
 }
 void plugin.addListener('pending',drain);
 // Native shares may arrive during cold startup, before the shared parser and storage are ready.
 const timer=target.setInterval(()=>{if(typeof target.importTimetableFile==='function'&&target.__mindstellarNativeStorageReady){target.clearInterval(timer);void drain();}},1000);
 target.addEventListener('pagehide',()=>target.clearInterval(timer),{once:true});
 return drain;
}
