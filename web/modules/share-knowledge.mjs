import {selectedFilesShare} from './share-service.mjs';
export async function prepareKnowledgeFiles(selected,{load,serialize}){
 const selection=selected.map(d=>({source:d,snapshot:{...d,annotations:structuredClone(d.annotations||[])},location:JSON.stringify(d.nativeLocation),keepText:!d.nativeLocation||d.nativeLoaded||d.dirty||d.hasLocalEdits})),files=[];
 for(const {source,snapshot,location,keepText} of selection){
  if(snapshot.nativeLocation){await load(source);if(location!==JSON.stringify(source.nativeLocation)||source.deleted||source.nativeHidden)throw Error('文件位置已变更，请重新选择');}
  const d={...snapshot};
  if(d.type==='note'&&!keepText){if(!source.nativeLoaded)throw Error('文件尚未读取');d.text=source.text;}
  if(d.type!=='note'&&d.nativeLocation)d.file=source.file;
  const file=d.type==='note'?new File([await serialize(d)],d.name,{type:'text/markdown;charset=utf-8'}):d.file;
  if(!file)throw Error('文件尚未读取');files.push(new File([file],d.name,{type:file.type}));
 }
 const payload=selectedFilesShare(files);if(selection.every(({snapshot})=>snapshot.type==='note'))payload.text=(await Promise.all(files.map(f=>f.text()))).join('\n\n');return payload;
}
