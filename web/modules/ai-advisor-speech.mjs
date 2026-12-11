// Local system voices only; explicit playback is separate from automatic narration.
export function createAdvisorSpeech({synthesis=globalThis.speechSynthesis,Utterance=globalThis.SpeechSynthesisUtterance,getConfig=()=>({})}={}){
 let epoch=0,active=null;
 function cancel(){epoch++;active?.finish({status:'cancelled'});synthesis?.cancel();}
 async function voices(){
  const read=()=>synthesis.getVoices().filter(v=>v.localService);
  if(read().length)return read();
  return new Promise(resolve=>{
   let timer,poll;
   const finish=()=>{clearTimeout(timer);clearInterval(poll);synthesis.removeEventListener?.('voiceschanged',changed);resolve(read());};
   const changed=()=>{if(read().length)finish();};
   synthesis.addEventListener?.('voiceschanged',changed);timer=setTimeout(finish,2000);poll=setInterval(changed,100);changed();
  });
 }
 async function speak(text,{force=false,voice}={}){
  const config=voice||getConfig();if(!force&&!config.enabled)return {status:'disabled'};
  if(!synthesis||!Utterance)throw new Error('当前浏览器不支持系统语音，请使用支持语音播放的浏览器。');
  const content=String(text||'').replace(/!\[([^\]]*)\]\([^)]+\)/g,'$1').replace(/\[([^\]]+)\]\([^)]+\)/g,'$1').replace(/[#*_~\x60]/g,'').trim().slice(0,12000);
  if(!content)return {status:'empty'};cancel();const ticket=epoch;
  const available=await voices();if(ticket!==epoch)return {status:'cancelled'};
  const selected=available.find(v=>v.voiceURI===config.voiceURI)||available.find(v=>v.lang.toLowerCase().startsWith('zh'))||available[0];
  if(!selected)throw new Error('浏览器尚未提供本地音色。请检查系统是否安装中文语音，或换用支持本地语音的浏览器后重试。');
  const chunks=content.match(/[\s\S]{1,220}(?:[。！？.!?\n]|$)|[\s\S]{1,220}/g)||[content];
  for(const chunk of chunks){
   if(ticket!==epoch)return {status:'cancelled'};
   const result=await new Promise((resolve,reject)=>{
    const utterance=new Utterance(chunk);let startTimer,endTimer,settled=false;
    const finish=(value,error)=>{if(settled)return;settled=true;clearTimeout(startTimer);clearTimeout(endTimer);utterance.onstart=utterance.onend=utterance.onerror=null;if(active?.utterance===utterance)active=null;error?reject(error):resolve(value);};
    active={utterance,finish};
    utterance.voice=selected;utterance.lang=selected.lang;utterance.rate=Math.max(.5,Math.min(2,Number(config.rate)||1));utterance.pitch=Math.max(0,Math.min(2,Number(config.pitch??1)));
    utterance.onstart=()=>{clearTimeout(startTimer);endTimer=setTimeout(()=>{finish(null,new Error('语音播放超时，请检查系统音频设备后重试。'));synthesis.cancel();},120000);};
    utterance.onend=()=>finish({status:'completed'});
    utterance.onerror=event=>finish(null,new Error(event.error==='not-allowed'?'浏览器未允许播放声音，请主动点击播放并检查站点声音权限。':'语音播放失败，请检查系统音频设备和所选本地音色。'));
    startTimer=setTimeout(()=>{finish(null,new Error('浏览器没有开始播放声音，请检查站点声音权限和系统音色后重试。'));synthesis.cancel();},8000);
    try{synthesis.resume?.();synthesis.speak(utterance);}catch{finish(null,new Error('无法启动语音播放，请检查浏览器和本地音色。'));}
   });
   if(result.status==='cancelled')return result;
  }
  return {status:'completed'};
 }
 return {speak,cancel};
}
