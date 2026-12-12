import test from 'node:test';
import assert from 'node:assert/strict';
import {build} from '../node_modules/esbuild/lib/main.js';
import {fileURLToPath} from 'node:url';
import {startChrome} from './helpers/chrome-browser.mjs';
import {validateWebP} from '../../supabase/functions/account-service/image.mjs';
import {decode} from '../../supabase/functions/account-service/vendor/ts-webp.mjs';

test('avatar direct crop supports real pointer, keyboard, pinch, zoom, bounded export and cancellation',{timeout:90000},async t=>{
 const b=await startChrome();t.after(()=>b.close());
 const bundle=await build({entryPoints:[fileURLToPath(new URL('../modules/account-avatar-editor.mjs',import.meta.url))],bundle:true,write:false,format:'iife',globalName:'avatar'});
 await b.run(bundle.outputFiles[0].text);
 await b.run(`document.body.innerHTML='<main style="max-width:440px;margin:auto;padding:16px"><h2>调整头像</h2><div id="host"></div></main>';document.body.style.cssText='font:16px system-ui;background:#f5f7fb;--bg-card:#fff;--text:#252936';window.errors=[];window.results=[];window.editor=avatar.createAvatarEditor(document.querySelector('#host'),{save:async blob=>results.push(Array.from(new Uint8Array(await blob.arrayBuffer()))),onError:e=>errors.push(e)});window.upload=async()=>{const c=document.createElement('canvas');c.width=800;c.height=600;const ctx=c.getContext('2d');const g=ctx.createLinearGradient(0,0,800,600);g.addColorStop(0,'#fdbb64');g.addColorStop(.5,'#8263dc');g.addColorStop(1,'#3359b1');ctx.fillStyle=g;ctx.fillRect(0,0,800,600);ctx.fillStyle='#fff';ctx.beginPath();ctx.arc(400,245,90,0,Math.PI*2);ctx.fill();ctx.fillRect(280,350,240,150);const blob=await new Promise(r=>c.toBlob(r));const dt=new DataTransfer();dt.items.add(new File([blob],'portrait.png'));const input=document.querySelector('input[type=file]');input.files=dt.files;input.dispatchEvent(new Event('change'));};upload();`);
 await b.waitFor('!document.querySelector("[data-crop-save]").disabled');
 assert.equal(await b.run('document.querySelectorAll("input[type=range]").length'),0,'parameter sliders must be replaced');
 await b.click('[data-crop-zoom=in]');
 await b.run(`window.c=document.querySelector('.account-crop');window.pixel=()=>Array.from(c.getContext('2d').getImageData(128,128,1,1).data);window.before=pixel();c.focus();`);
 await b.call('Input.dispatchKeyEvent',{type:'keyDown',key:'ArrowRight',code:'ArrowRight'});
 assert.notDeepEqual(await b.run('pixel()'),await b.run('before'));
 const rect=await b.run('(()=>{const r=c.getBoundingClientRect();return {x:r.x+r.width/2,y:r.y+r.height/2}})()');
 await b.run('before=pixel()');
 await b.call('Input.dispatchMouseEvent',{type:'mousePressed',button:'left',clickCount:1,...rect});
 await b.call('Input.dispatchMouseEvent',{type:'mouseMoved',button:'left',buttons:1,x:rect.x+30,y:rect.y+20});
 await b.call('Input.dispatchMouseEvent',{type:'mouseReleased',button:'left',clickCount:1,x:rect.x+30,y:rect.y+20});
 assert.notDeepEqual(await b.run('pixel()'),await b.run('before'));
 await b.run('before=pixel()');await b.call('Input.dispatchMouseEvent',{type:'mouseWheel',...rect,deltaX:0,deltaY:-150});await b.waitFor('JSON.stringify(pixel())!==JSON.stringify(before)');
 await b.run('before=pixel()');
 await b.call('Emulation.setTouchEmulationEnabled',{enabled:true});
 await b.call('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:rect.x-30,y:rect.y,id:1},{x:rect.x+30,y:rect.y,id:2}]});
 await b.call('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:rect.x-65,y:rect.y,id:1},{x:rect.x+65,y:rect.y,id:2}]});
 await b.call('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
 assert.notDeepEqual(await b.run('pixel()'),await b.run('before'));
 await b.run(`for(let i=0;i<100;i++)c.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowRight',shiftKey:true}));for(let i=0;i<100;i++)c.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',shiftKey:true}));`);
 assert.equal(await b.run(`(()=>{const data=c.getContext('2d').getImageData(0,0,512,512).data;return data.every((v,i)=>i%4!==3||v===255)})()`),true,'clamped crop has no blank edges');
 await b.click('[data-crop-save]');await b.waitFor('results.length===1');await validateWebP(new Uint8Array(await b.run('results[0]')),decode);
 await b.run('upload()');await b.waitFor('!document.querySelector("[data-crop-save]").disabled');
 for(const width of [1280,390,320]){await b.call('Emulation.setDeviceMetricsOverride',{width,height:800,deviceScaleFactor:1,mobile:false});if(width===320)await b.run(`document.body.style.cssText='font:22px system-ui;background:#171c25;color:#eef1f7;--text:#eef1f7;--text-muted:#b2bdce;--border:#3a4356;--bg-card:#222a38;--bg-elev:#293345'`);assert.equal(await b.run('document.documentElement.scrollWidth<=innerWidth'),true);await b.screenshot(fileURLToPath(new URL('../../tmp/avatar-direct-'+width+'.png',import.meta.url)));}
 await b.run(`window.originalToBlob=HTMLCanvasElement.prototype.toBlob;HTMLCanvasElement.prototype.toBlob=function(cb,...args){window.finishEncode=()=>originalToBlob.call(this,cb,...args)};document.querySelector('[data-crop-save]').click();editor.dispose();finishEncode();`);
 await b.run('new Promise(r=>setTimeout(r,100))');assert.equal(await b.run('results.length'),1,'disposed encoding must not save');
 await b.run(`HTMLCanvasElement.prototype.toBlob=originalToBlob;editor=avatar.createAvatarEditor(document.querySelector('#host'),{save:async()=>{throw new Error('private internal exception')},onError:e=>errors.push(e)});window.originalDecode=createImageBitmap;window.decodes=[];window.decodeClosed=0;window.createImageBitmap=(...args)=>new Promise(resolve=>decodes.push(async()=>{const bitmap=await originalDecode(...args);const close=bitmap.close.bind(bitmap);bitmap.close=()=>{decodeClosed++;close()};resolve(bitmap)}));upload();`);
 await b.waitFor('decodes.length===1');assert.equal(await b.run('document.querySelector("[data-crop-save]").disabled'),true,'decode blocks old save');
 await b.run('upload()');await b.waitFor('decodes.length===2');await b.run('decodes[1]()');await b.waitFor('!document.querySelector("[data-crop-save]").disabled');await b.run('decodes[0]()');await b.waitFor('decodeClosed===1');
 await b.click('[data-crop-save]');await b.waitFor('errors.some(e=>e.includes("头像保存失败"))');assert.equal(await b.run('document.querySelector("[data-crop-save]").disabled'),false,'failed save is retryable');assert.equal(await b.run('errors.some(e=>e.includes("private internal"))'),false);
 await b.run('upload()');await b.waitFor('decodes.length===3');await b.run('editor.dispose();decodes[2]()');await b.waitFor('decodeClosed===3');assert.equal(await b.run('document.querySelector("#host").childElementCount'),0);
 assert.deepEqual(b.exceptions,[]);
});



