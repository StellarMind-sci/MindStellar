import test from 'node:test';
import assert from 'node:assert/strict';
import {startNativeFlowMonitor,compileFlowMonitor} from '../server/flow-monitor.mjs';
import {spawn,execFile} from 'node:child_process';
import {promisify} from 'node:util';
const execute=promisify(execFile);

test('native popup renders countdown and Win32 clicks activate all three grey actions',{skip:process.env.MINDSTELLAR_FLOW_NATIVE_SMOKE!=='1'||process.platform!=='win32',timeout:45000},async()=>{
 const child=spawn(await compileFlowMonitor(),[],{windowsHide:true,stdio:['pipe','pipe','pipe']});let output='';child.stdout.on('data',chunk=>output+=chunk);
 const query=async(choice='')=>execute('powershell.exe',['-NoProfile','-NonInteractive','-Command',`
 [Console]::OutputEncoding = New-Object System.Text.UTF8Encoding
 Add-Type -AssemblyName UIAutomationClient
 Add-Type -AssemblyName UIAutomationTypes
 $condition = New-Object System.Windows.Automation.PropertyCondition ([System.Windows.Automation.AutomationElement]::ProcessIdProperty), ${child.pid}
 $window = [System.Windows.Automation.AutomationElement]::RootElement.FindFirst([System.Windows.Automation.TreeScope]::Children,$condition)
 if ($null -eq $window) { throw 'popup missing' }
 $elements = $window.FindAll([System.Windows.Automation.TreeScope]::Descendants,[System.Windows.Automation.Condition]::TrueCondition)
 $names = @($elements | ForEach-Object { $_.Current.Name })
 ${choice?`$button = $elements | Where-Object { $_.Current.Name -eq '${choice}' } | Select-Object -First 1
 if ($null -eq $button) { throw 'button missing' }
 Add-Type 'using System;using System.Runtime.InteropServices;public class FlowTestClick{[DllImport("user32.dll")]public static extern IntPtr SendMessage(IntPtr h,int m,IntPtr w,IntPtr l);}'
 [void][FlowTestClick]::SendMessage([IntPtr]$button.Current.NativeWindowHandle,0x00F5,[IntPtr]::Zero,[IntPtr]::Zero)` : ''}
 ConvertTo-Json -Compress -InputObject $names
 `],{windowsHide:true});
 const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 try{
  for(const [choice,label] of [['allow','允许学习'],['block','列入禁止'],['return','返回学习']]){
   child.stdin.write(JSON.stringify({type:'prompt',classification:'grey',value:'smoke.exe',sessionId:'isolated',eventId:'isolated:'+choice})+'\n');await wait(700);
   const {stdout}=await query(label);for(const name of ['允许学习','列入禁止','返回学习'])assert.ok(stdout.includes(name));await wait(200);
   assert.ok(output.includes('"choice":"'+choice+'"'),output);assert.ok(output.includes('"eventId":"isolated:'+choice+'"'));
  }
  child.stdin.write(JSON.stringify({type:'prompt',classification:'block',value:'smoke.exe',sessionId:'isolated',eventId:'isolated:timer',deadline:Date.now()+15000})+'\n');await wait(500);
  const first=(await query()).stdout;await wait(1300);const second=(await query()).stdout;
  assert.match(first,/秒内返回学习/);assert.notEqual(first,second,'countdown changes in native rendered text');
 }finally{child.stdin.end();child.kill();await new Promise(resolve=>child.once('exit',resolve));}
});
test('explicit native smoke receives process-only sample and proves helper exit',{skip:process.env.MINDSTELLAR_FLOW_NATIVE_SMOKE!=='1'||process.platform!=='win32',timeout:15000},async()=>{
 let resolveSample;const sample=new Promise(resolve=>resolveSample=resolve);let helper;
 try{
  helper=await startNativeFlowMonitor(value=>{if(value.type==='sample')resolveSample(value);});
  const value=await Promise.race([sample,new Promise((_,reject)=>{const timer=setTimeout(()=>reject(Error('No native sample received')),5000);timer.unref();})]);
  assert.deepEqual(Object.keys(value).sort(),['application','locked','type']);assert.match(value.application,/^[^\\/:]+\.exe$/i);assert.equal(typeof value.locked,'boolean');
 }finally{if(helper){await helper.stop();assert.ok(helper.closed);await helper.closed;}}
});
