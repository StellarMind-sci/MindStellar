import {failure} from './handler.mjs';
export async function validateWebP(bytes,decode){
 const bad=()=>{throw failure('invalid_image');};
 if(!(bytes instanceof Uint8Array)||bytes.length<20||bytes.length>524288)bad();
 const v=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
 const tag=p=>String.fromCharCode(...bytes.subarray(p,p+4));
 if(tag(0)!=='RIFF'||tag(8)!=='WEBP'||v.getUint32(4,true)+8!==bytes.length)bad();
 let imageCount=0;let dimensions=null;let p=12;const seen=new Set();
 for(;p<bytes.length;){
  if(p+8>bytes.length)bad();const t=tag(p),n=v.getUint32(p+4,true),s=p+8;if(s+n>bytes.length)bad();
  if(seen.has(t)||['ANIM','ANMF','EXIF','XMP ','ICCP'].includes(t))bad();seen.add(t);
  if(t==='VP8X'){
   if(n!==10||p!==12||(bytes[s]&~16)||bytes[s+1]||bytes[s+2]||bytes[s+3])bad();
   const u24=q=>bytes[q]+bytes[q+1]*256+bytes[q+2]*65536;
   if(u24(s+4)+1!==512||u24(s+7)+1!==512)bad();
  }else if(t==='VP8 '){
   if(n<10||bytes[s+3]!==0x9d||bytes[s+4]!==1||bytes[s+5]!==0x2a)bad();
   dimensions=[v.getUint16(s+6,true)&16383,v.getUint16(s+8,true)&16383];imageCount++;
  }else if(t==='VP8L'){
   if(n<5||bytes[s]!==0x2f)bad();const bits=v.getUint32(s+1,true);dimensions=[(bits&16383)+1,((bits>>>14)&16383)+1];imageCount++;
  }else if(t!=='ALPH')bad();
  p=s+n+(n%2);
 }
 if(p!==bytes.length||imageCount!==1||dimensions?.[0]!==512||dimensions?.[1]!==512)bad();
 let decoded;try{decoded=await decode(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.length));}catch{bad();}
 if(decoded.width!==512||decoded.height!==512||decoded.data.length!==512*512*4)bad();
 return bytes;
}
