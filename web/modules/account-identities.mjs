export const identityLabel=provider=>({email:'邮箱',github:'GitHub',google:'Google',apple:'Apple',phone:'手机号'}[provider]||provider);
export function canUnlinkIdentity(user,id){
 const identities=(user?.identities||[]).filter(x=>x.id||x.identity_id),target=identities.find(x=>(x.identity_id||x.id)===id);
 if(!target)return false;
 return identities.some(x=>x!==target&&(x.provider!=='email'||user.emailVerified===true||!!user.email_confirmed_at));
}
