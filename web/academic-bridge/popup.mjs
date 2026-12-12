import {captureTables} from './capture.mjs';
import {collectEams} from './collect-eams.mjs';
import {schoolForUrl} from './schools.mjs';
const $=id=>document.getElementById(id);let captured=null;
const status=text=>$('status').textContent=text;
$('read').onclick=async()=>{
 captured=null;$('selection').hidden=true;$('read').disabled=true;
 try{
  const [tab]=await chrome.tabs.query({active:true,currentWindow:true});
  const school=schoolForUrl(tab.url);
  const results=await chrome.scripting.executeScript({target:{tabId:tab.id},func:school?collectEams:captureTables,...(school?{args:[school]}:{})});
  captured=results[0]?.result;
  if(captured?.error)throw new Error(captured.error);
  if(!captured)throw new Error('未收到课表读取结果，请刷新个人课表页后重试');
  if(school){
   if(!captured.activities?.length)throw new Error('当前学期没有排课记录，请核对所选学期');
   $('table').replaceChildren(new Option(school.name+' · '+captured.semester.name,'0'));$('table').disabled=true;
  }else{
   if(!captured.tables.length)throw new Error(captured.blockedFrames?'课表位于跨域框架，请将该框架在新标签页打开后重试。':'未找到课表表格，请打开个人课表，或使用文件导入。');
   $('table').disabled=false;$('table').replaceChildren(...captured.tables.map((t,i)=>new Option('课表 '+(i+1)+' · '+t.preview.slice(0,30),i)));
  }
  $('selection').hidden=false;show();status('读取完成，请回到知星核对并确认保存。');
 }catch(error){captured=null;status(error.message||'读取失败，请重新打开课表后重试。');}
 finally{$('read').disabled=false;}
};
function show(){
 $('preview').textContent=captured.schema==='mindstellar.academic.capture.v2'
 ?captured.activities.length+' 条排课 · '+captured.periods.length+' 节作息\n第一教学周：'+(captured.semester.startDate||'待确认')
 :captured.tables[Number($('table').value)].preview;
}
$('table').onchange=show;
function payload(){if(!captured)throw new Error('请先读取课表');return captured.schema==='mindstellar.academic.capture.v2'?captured:{schema:captured.schema,tables:[captured.tables[Number($('table').value)].html]};}
$('send').onclick=async()=>{try{const response=await chrome.runtime.sendMessage({type:'deliver-timetable',payload:payload()});if(!response?.ok)throw new Error(response?.error||'回传失败');status('已送到知星，请核对并确认导入。');}catch(error){status(error.message+' 也可下载课表文件后在知星的教务导入中选择。');}};
$('download').onclick=()=>{try{const url=URL.createObjectURL(new Blob([JSON.stringify(payload())],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='知星-教务课表.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(error){status(error.message);}};
