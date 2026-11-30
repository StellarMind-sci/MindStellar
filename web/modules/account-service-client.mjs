export function accountMessage(error){
 const code=error?.code;
 if(['last_login_method','single_identity_not_deletable'].includes(code))return '请先关联并验证另一种登录方式，再解绑当前方式。';
 if(['identity_not_found','email_conflict_identity_not_deletable'].includes(code))return '登录方式已变化，请刷新账号资料后重试。';
 if(['identity_already_exists','email_exists','user_already_exists'].includes(code))return '该登录方式已属于其他账号，请使用原账号登录；两个账号均已保留。';
 if(code==='manual_linking_disabled')return '暂未开放登录方式关联，请稍后重试。';
 if(code==='same_email')return '此邮箱已用于当前账号，可直接进行邮箱验证或设置密码。';
 if(code==='oauth_cancelled')return '已取消 GitHub 授权，可重新登录。';
 if(code==='oauth_expired')return 'GitHub 登录已过期，请在此页面重新开始。';
 if(code==='oauth_failed')return 'GitHub 登录未完成，请重新授权。';
 if(code==='oauth_unavailable')return 'GitHub 登录暂时不可用，请使用邮箱登录。';
 if(code==='oauth_deleting')return '请先完成当前账号的注销处理。';
 if(code==='session_changed')return '此账号的登录状态已更新，请重新选择账号后重试。';
 if(code==='invalid_image')return '头像格式或大小不符合要求，请重新选择图片。';
 if(code==='account_limit')return '最多保存 5 个账号，请先移除一个记录。';
 if(code==='storage_unavailable'||error?.name==='QuotaExceededError')return '无法保存登录状态，请检查浏览器存储权限后重试。';
 if(code==='invalid_credentials')return '邮箱或密码不正确。';
 if(code==='invalid_password')return '新密码至少需要 6 个字符。';
 if(code==='invalid_name')return '昵称最多 60 个字符。';
 if(code==='invalid_email')return '请输入有效的邮箱地址。';
 if(code==='invalid_otp'||code==='otp_expired')return '验证码无效或已过期，请重新获取。';
 if(code==='cooldown'||error?.status===429||code==='over_email_send_rate_limit')return '发送过于频繁，请稍后再试。';
 if(error?.status===409||code==='revision_conflict')return '资料已更新，请确认后重新保存。';
 if(code==='reauthentication_needed')return '请使用邮箱验证后重新设置密码。';
 if(error?.status===401||code==='session_not_found'||code==='refresh_token_not_found')return '登录已失效，请重新登录。';
 return '账号服务暂时不可用，请检查网络后重试。';
}
export function createAccountServiceClient({config,fetch:request=globalThis.fetch}){
 return {async call(client,owner,action,payload={}){
 const headers={apikey:config.publishableKey,'Content-Type':'application/json'};
 if(action!=='delete.status'){
 const result=await client.auth.getSession();if(result.error)throw result.error;
 const session=result.data?.session;if(!session?.access_token||session.user?.id!==owner)throw {status:401};
 const verified=await client.auth.getUser(session.access_token);if(verified.error)throw verified.error;if(verified.data?.user?.id!==owner)throw {status:401};
 headers.Authorization='Bearer '+session.access_token;
 }
 const response=await request(new URL('/functions/v1/account-service',config.url),{method:'POST',headers,body:JSON.stringify({action,...payload})});
 let body;try{body=await response.json();}catch{throw {status:response.status};}
 if(!response.ok||body.error)throw {...body.error,status:response.status};
 if(!body.data)throw {code:'invalid_response'};
 if(action.startsWith('profile.')||action.startsWith('avatar.')){if(body.data.id!==owner)throw {status:401};}
 return body.data;
 }};
}
