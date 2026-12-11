const errors = {
 unauthorized:[401,'登录已失效，请重新登录'], invalid_request:[400,'输入有误，请检查后重试'],
 revision_conflict:[409,'资料已更新，请确认后重新保存'], deleting:[409,'账号正在注销，请稍后查看进度'],
 invalid_image:[400,'头像无法读取，请重新选择静态方形图片'], challenge_expired:[400,'验证码已过期，请重新获取'],
 rate_limited:[429,'操作频繁，请稍后重试'], unavailable:[503,'服务暂时不可用，请稍后重试'],
};
export function failure(code){return Object.assign(new Error(code),{code});}
const fields={ 'profile.get':[], 'profile.save':['display_name','expected_revision'], 'avatar.save':['image_base64','expected_revision'], 'avatar.remove':['expected_revision'], 'delete.request':[], 'delete.confirm':['challenge_id','otp','receipt'], 'delete.status':['receipt'], maintenance:[] };
export function createHandler(d){
 return async request=>{
  const headers={'content-type':'application/json','cache-control':'no-store','access-control-allow-origin':'*','access-control-allow-headers':'authorization,apikey,content-type,x-client-info','access-control-allow-methods':'POST,OPTIONS'};
  const respond=(body,status=200)=>new Response(JSON.stringify(body),{status,headers});
  if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
  try{
   if(request.method!=='POST')throw failure('invalid_request');
   // Stream the body so an absent or dishonest Content-Length cannot bypass limits.
   const reader=request.body?.getReader();let size=0;const chunks=[];
   if(!reader)throw failure('invalid_request');
   while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>710000){await reader.cancel();throw failure('invalid_request');}chunks.push(value);}
   const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length;}
   let b;try{b=JSON.parse(new TextDecoder().decode(bytes));}catch{throw failure('invalid_request');}
   if(!b||typeof b!=='object'||Array.isArray(b)||!Object.hasOwn(fields,b.action)||Object.keys(b).some(k=>k!=='action'&&!fields[b.action].includes(k)))throw failure('invalid_request');
   const token=request.headers.get('authorization')?.match(/^Bearer (\S+)$/i)?.[1];
   if(b.action==='maintenance'){if(!await d.isMaintenance(token))throw failure('unauthorized');return respond({data:await d.maintenance()});}
   let hash;
   if(b.action==='delete.confirm'||b.action==='delete.status'){
    if(typeof b.receipt!=='string'||!/^[0-9a-f]{64}$/.test(b.receipt))throw failure('invalid_request'); hash=await d.hash(b.receipt);
   }
   if(b.action==='delete.status'){
    const job=await d.rpc('delete.lookup',{hash});
    return respond({data:job?.status==='completed'?{status:'completed'}:job ? await d.runDeletion(job):{status:'unknown'}});
   }
   if(!token)throw failure('unauthorized');
   const user=await d.authenticate(token);if(!user?.id||!user.sessionId)throw failure('unauthorized');
   const owner={uid:user.id,sid:user.sessionId};
   if(b.action==='profile.get')return respond({data:await d.rpc(b.action,owner)});
   if(['profile.save','avatar.save','avatar.remove'].includes(b.action)&&(!Number.isSafeInteger(b.expected_revision)||b.expected_revision<0))throw failure('invalid_request');
   if(b.action==='profile.save'){
    if(typeof b.display_name!=='string'||[...b.display_name.trim()].length>60)throw failure('invalid_request');
    return respond({data:await d.rpc(b.action,{...owner,name:b.display_name.trim(),revision:b.expected_revision})});
   }
   if(b.action==='avatar.save'){
    if(typeof b.image_base64!=='string'||b.image_base64.length>699052||!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(b.image_base64))throw failure('invalid_image');
    const image=await d.validateImage(Uint8Array.from(atob(b.image_base64),c=>c.charCodeAt(0)));
    const op=await d.rpc('avatar.begin',{...owner,revision:b.expected_revision,key:d.randomId()});
    // A thrown fetch may still reach Storage. Keep this operation unresolved.
    try{await d.upload(op.path,image);}catch(error){
     if(error?.uploadTerminated){for(let attempt=0;attempt<3;attempt++){try{await d.rpc('avatar.abort',{...owner,path:op.path});break;}catch{ /* retry acknowledgement; unknown outcome stays fenced */ }}}
     throw error;
    }
    let data;
    for(let attempt=0;attempt<3;attempt++){
     try{data=await d.rpc('avatar.finish',{...owner,path:op.path,revision:b.expected_revision});break;}
     catch(error){if(attempt===2)throw error;}
    }
    if(data.conflict)throw failure(data.conflict);
    return respond({data});
   }
   if(b.action==='avatar.remove')return respond({data:await d.rpc(b.action,{...owner,revision:b.expected_revision})});
   if(b.action==='delete.request'){
    const c=await d.rpc('challenge.reserve',owner);
    await d.sendOtp(user.email);
    return respond({data:await d.rpc('challenge.activate',{...owner,id:c.challenge_id})});
   }
   if(b.action==='delete.confirm'){
    if(typeof b.challenge_id!=='string'||!/^[0-9]{6,10}$/.test(b.otp))throw failure('invalid_request');
    const existing=await d.rpc('delete.lookup',{hash});
    if(existing){if(existing.uid!==user.id)throw failure('unauthorized');return respond({data:await d.runDeletion(existing)});}
    await d.rpc('challenge.check',{...owner,id:b.challenge_id});
    const verified=await d.verifyOtp(user.email,b.otp);
    try{if(verified?.id!==user.id)throw failure('unauthorized');
     const job=await d.rpc('delete.begin',{...owner,id:b.challenge_id,hash});
     return respond({data:await d.runDeletion(job)});
    }finally{await d.revokeVerified(verified).catch(()=>{});}
   }
   throw failure('invalid_request');
  }catch(e){const code=Object.hasOwn(errors,e?.code)?e.code:'unavailable';const [status,message]=errors[code];return respond({error:{code,message}},status);}
 };
}
