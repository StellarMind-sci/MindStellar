import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
async function fixture(){
 const url=new URL('../modules/ai-advisor-speech.mjs',import.meta.url);assert.ok(existsSync(url),'speech lifecycle controller is not implemented');
 const {createAdvisorSpeech}=await import(url);const calls=[];
 class Synthesis extends EventTarget{voices=[];getVoices(){return this.voices;}cancel(){calls.push('cancel');}speak(utterance){calls.push(utterance);}}
 const synthesis=new Synthesis(),speech=createAdvisorSpeech({synthesis,Utterance:class{constructor(text){this.text=text;}},getConfig:()=>({enabled:false,rate:1,pitch:1})});
 return {synthesis,speech,calls};
}
test('manual speech waits for local voices and actual completion despite autoplay off',async()=>{
 const f=await fixture();const pending=f.speech.speak('你好',{force:true});
 f.synthesis.voices=[{voiceURI:'zh',lang:'zh-CN',localService:true}];f.synthesis.dispatchEvent(new Event('voiceschanged'));
 await new Promise(resolve=>setTimeout(resolve,0));
 const utterance=f.calls.find(x=>typeof x==='object');assert.equal(utterance.text,'你好');assert.equal(utterance.voice.voiceURI,'zh');
 let done=false;pending.then(()=>done=true);await Promise.resolve();assert.equal(done,false);
 utterance.onstart();utterance.onend();assert.equal((await pending).status,'completed');
});
test('playback failure is reported and cancel settles pending playback',async()=>{
 const f=await fixture();f.synthesis.voices=[{lang:'zh-CN',localService:true}];
 const first=f.speech.speak('你好',{force:true});await new Promise(resolve=>setTimeout(resolve,0));
 f.calls.find(x=>typeof x==='object').onerror({error:'audio-hardware'});
 await assert.rejects(first,/音频|声音|播放/);
 const next=f.speech.speak('取消',{force:true});await new Promise(resolve=>setTimeout(resolve,0));f.speech.cancel();
 assert.equal((await next).status,'cancelled');
});
