// Canvas encodes sRGB pixels, but some browsers attach an ICC profile anyway.
export function stripAvatarMetadata(bytes){
 const bad=()=>{throw new Error('图片处理失败，请选择其他图片。');};
 if(!(bytes instanceof Uint8Array)||bytes.length<20)bad();
 const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const tag=p=>String.fromCharCode(...bytes.subarray(p,p+4));
 if(tag(0)!=='RIFF'||tag(8)!=='WEBP'||view.getUint32(4,true)+8!==bytes.length)bad();
 const chunks=[];let p=12;
 while(p<bytes.length){
  if(p+8>bytes.length)bad();const name=tag(p),size=view.getUint32(p+4,true),end=p+8+size+(size%2);
  if(end>bytes.length||name==='ANIM'||name==='ANMF')bad();
  if(!['ICCP','EXIF','XMP '].includes(name)){
   const chunk=bytes.slice(p,end);
   if(name==='VP8X'){if(size!==10||(chunk[8]&2))bad();chunk[8]&=~(32|8|4);}
   chunks.push(chunk);
  }
  p=end;
 }
 const output=new Uint8Array(12+chunks.reduce((n,c)=>n+c.length,0));output.set(bytes.subarray(0,12));
 new DataView(output.buffer).setUint32(4,output.length-8,true);p=12;
 for(const chunk of chunks){output.set(chunk,p);p+=chunk.length;}
 return output;
}
