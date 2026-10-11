import {captureTables} from './capture.mjs';
const $=id=>document.getElementById(id);let captured=null;
const status=text=>$('status').textContent=text;
$('read').onclick=async()=>{captured=null;$('selection').hidden=true;try{const [tab]=await chrome.tabs.query({active:true,currentWindow:true});const results=await chrome.scripting.executeScript({target:{tabId:tab.id},func:captureTables});captured=results[0].result;if(!captured.tables.length)throw new Error(captured.blockedFrames?'课表位于跨域框架，请将该框架在新标签页打开后重试。':'未找到可读取的课表表格，请先打开个人课表。');$('table').replaceChildren(...captured.tables.map((t,i)=>new Option('课表 '+(i+1)+' · '+t.preview.slice(0,30),i)));$('selection').hidden=false;show();status('请核对课表后回传，知星会预览并等待你确认保存。');}catch(error){status(error.message);}};
function show(){$('preview').textContent=captured.tables[Number($('table').value)].preview;}
$('table').onchange=show;
function payload(){if(!captured)throw new Error('请先读取课表');return {schema:captured.schema,tables:[captured.tables[Number($('table').value)].html]};}
$('send').onclick=async()=>{try{const response=await chrome.runtime.sendMessage({type:'deliver-timetable',payload:payload()});if(!response?.ok)throw new Error(response?.error||'回传失败');status('已送到知星，请在知星核对并确认导入。');}catch(error){status(error.message+' 也可下载课表文件后在知星的教务导入中选择。');}};
$('download').onclick=()=>{try{const url=URL.createObjectURL(new Blob([JSON.stringify(payload())],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='知星-教务课表.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(error){status(error.message);}};
