// The real SDK runs against these isolated Auth/Edge HTTP responses in browser tests.
// This is not live Supabase evidence; lifecycle/RLS also need the separate live checks.
export const accountHttpFixture=String.raw`
Object.defineProperty(window,'MindStellarAccountConfig',{get:()=>({url:'https://account-test.supabase.co',publishableKey:'sb_publishable_test',emailDelivery:'testing',otpLength:6}),set:()=>{}});
window.accountRequests=[];
const realAccountFetch=window.fetch.bind(window);
const dbKey='qa-account-fixture-v2';
const readDB=()=>JSON.parse(localStorage.getItem(dbKey)||'{"users":{},"sessions":{},"receipts":{}}');
const writeDB=db=>localStorage.setItem(dbKey,JSON.stringify(db));
const userId=email=>email.startsWith('a@')?'11111111-1111-4111-8111-111111111111':email.startsWith('b@')?'22222222-2222-4222-8222-222222222222':crypto.randomUUID();
const userFor=(db,email)=>{let u=Object.values(db.users).find(u=>u.email===email);if(!u){const id=userId(email);u={id,email,aud:'authenticated',role:'authenticated',user_metadata:{display_name:email.startsWith('a@')?'甲':'乙'},profile:{id,email,display_name:email.startsWith('a@')?'甲':'乙',avatar_path:null,revision:0,lifecycle:'active'},password:'secret123'};db.users[id]=u;}return u;};
const base64url=value=>btoa(value).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
const issue=(db,user)=>{const sid=crypto.randomUUID();db.sessions[sid]=user.id;const head=base64url(JSON.stringify({alg:'HS256',typ:'JWT'})),payload=base64url(JSON.stringify({sub:user.id,session_id:sid,role:'authenticated',exp:Math.floor(Date.now()/1000)+3600,iat:Math.floor(Date.now()/1000)}));return {access_token:head+'.'+payload+'.'+base64url('signature'),refresh_token:sid,expires_in:3600,expires_at:Math.floor(Date.now()/1000)+3600,token_type:'bearer',user};};
window.fetch=async(input,init={})=>{
 const href=String(input?.url||input);if(!href.startsWith('https://account-test.supabase.co'))return realAccountFetch(input,init);
 const url=new URL(href),path=url.pathname,headers=new Headers(init.headers||{}),token=(headers.get('Authorization')||'').replace(/^Bearer /,'');
 let claims={};try{claims=JSON.parse(atob(token.split('.')[1]));}catch{}
 const db=readDB(),user=db.users[claims.sub],valid=!!(user&&db.sessions[claims.session_id]===user.id&&!window.accountExpired);
 const body=typeof init.body==='string'?JSON.parse(init.body||'{}'):{};
 accountRequests.push({path,method:init.method||'GET',action:body.action||''});
 const response=(data,status=200)=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json','x-supabase-api-version':'2024-01-01'}});
 const authError=(code,status=400)=>response({code,msg:code},status);
 const serviceError=(code,status=400)=>response({error:{code,message:code}},status);
 if(window.accountOffline)throw new TypeError('offline');
 if(path.endsWith('/otp')||path.endsWith('/recover'))return response({});
 if(path.endsWith('/verify')){
  if(body.token!=='123456')return authError('otp_expired',403);
  const u=userFor(db,body.email),session=issue(db,u);writeDB(db);return response(session);
 }
 if(path.endsWith('/token')){
  let u;
  if(url.searchParams.get('grant_type')==='pkce'){
   const pending=JSON.parse(sessionStorage.getItem('qa-github-authorization')||'null');
   const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(body.code_verifier||''));
   if(!pending||body.auth_code!==pending.code||base64url(String.fromCharCode(...new Uint8Array(digest)))!==pending.challenge)return authError('bad_code_verifier');
   sessionStorage.removeItem('qa-github-authorization');u=userFor(db,pending.email);
  }
  else if(url.searchParams.get('grant_type')==='refresh_token')u=db.users[db.sessions[body.refresh_token]];
  else u=Object.values(db.users).find(u=>u.email===body.email&&u.password===body.password);
  if(!u)return authError('invalid_credentials',400);
  if(body.refresh_token)delete db.sessions[body.refresh_token];const session=issue(db,u);writeDB(db);return response(session);
 }
 if(path.endsWith('/user')){
  if(!valid)return authError('session_not_found',401);
  if(init.method==='PUT'){
   if(body.current_password&&body.current_password!==user.password)return authError('invalid_credentials');
   if(body.password)user.password=body.password;
   if(body.data)Object.assign(user.user_metadata,body.data);
   writeDB(db);
  }
  return response(user);
 }
 if(path.endsWith('/logout')){
  const scope=url.searchParams.get('scope')||'global';
  for(const [id,owner]of Object.entries(db.sessions))if(owner===claims.sub&&(scope==='global'||scope==='others'&&id!==claims.session_id||scope==='local'&&id===claims.session_id))delete db.sessions[id];
  writeDB(db);return response({});
 }
 if(path.includes('/storage/v1/object/')){
  if(!valid||!path.includes('/'+user.id+'/'))return authError('unauthorized',403);
  if(!user.avatar)return authError('not_found',404);
  return new Response(Uint8Array.from(atob(user.avatar),c=>c.charCodeAt(0)),{headers:{'Content-Type':'image/webp'}});
 }
 if(path.endsWith('/functions/v1/account-service')){
  if(body.action==='delete.status')return response({data:{status:db.receipts[body.receipt]||'unknown'}});
  if(!valid)return serviceError('session_not_found',401);
  switch(body.action){
   case 'profile.get':return window.accountProfileFailureFor===user.email?serviceError('unavailable',503):response({data:user.profile});
   case 'profile.save':case 'avatar.save':case 'avatar.remove':{
    if(body.expected_revision!==user.profile.revision)return serviceError('profile_conflict',409);
    if(body.action==='profile.save')user.profile.display_name=body.display_name;
    if(body.action==='avatar.save'){user.avatar=body.image_base64;user.profile.avatar_path=user.id+'/'+crypto.randomUUID()+'.webp';}
    if(body.action==='avatar.remove'){delete user.avatar;user.profile.avatar_path=null;}
    user.profile.revision++;writeDB(db);return response({data:user.profile});
   }
   case 'delete.request':return response({data:{challenge_id:'fixture-challenge',expires_at:new Date(Date.now()+600000).toISOString(),resend_at:new Date(Date.now()+60000).toISOString()}});
   case 'delete.confirm':
    if(body.otp!=='123456')return serviceError('otp_expired',403);
    db.receipts[body.receipt]='completed';delete db.users[user.id];for(const[id,owner]of Object.entries(db.sessions))if(owner===user.id)delete db.sessions[id];writeDB(db);return response({data:{status:'completed'}});
   default:return serviceError('unknown_action');
  }
 }
 return authError('unexpected_request');
};`;


