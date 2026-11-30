export async function runDesktopRead({read,status}){
  const options=new URLSearchParams(location.hash.slice(1));
  let receiver;
  try{receiver=new URL(options.get('receiver'));}catch{}
  if(receiver?.protocol!=='http:'||receiver.hostname!=='127.0.0.1'||!receiver.port||
     receiver.username||receiver.password||receiver.pathname!=='/'||!/^\?mindstellar-academic=[a-f0-9]{64}$/.test(receiver.search)){
    status('请从知星桌面端点击「读取课表页面」。');return;
  }
  const send=async payload=>{
    const response=await fetch(receiver.href,{method:'POST',credentials:'omit',redirect:'error',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({requestId:crypto.randomUUID(),payload})});
    if(!response.ok||!(await response.json()).ok)throw Error('客户端连接已结束，请返回知星重新读取。');
  };
  let finished=false;
  const abandoned=()=>{if(!finished)void send({type:'cancel',message:'选页窗口已关闭，请重新读取。'}).catch(()=>{});};
  window.addEventListener('pagehide',abandoned,{once:true});
  try{
    await send({type:'connected'});
    const payload=await read(options.get('origin'));
    await send({type:'capture',capture:payload});
    finished=true;
    status('课表已送至知星，请返回客户端核对。');
    window.close();
  }catch(error){
    const message=/^[一-鿿]/.test(error.message)?error.message:'连接已断开，请返回知星重新读取。';
    status(message);await send({type:'cancel',message}).catch(()=>{});
  }finally{window.removeEventListener('pagehide',abandoned);}
}
