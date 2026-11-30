// Self-contained: Chrome serializes this function into the isolated world of the active tab.
export async function collectEams(config){
 // Return errors as data. Exceptions in the injected script can reach the popup
 // as an empty executeScript result in Chrome.
 const fail = error => ({error});
 if(location.origin!==config.origin||!([config.route,config.route+'/'].includes(location.pathname)))return fail('请先登录并打开个人课表页面');
 const semesterId=document.querySelector('#allSemesters')?.value;
 if(!/^\d+$/.test(semesterId||''))return fail('未读到当前学期，请打开个人课表并选择学期');
 const url=new URL(config.dataPath,location.origin);
 if(url.origin!==location.origin||url.pathname!==config.route+'/get-data')return fail('教务地址配置无效');
 url.searchParams.set('bizTypeId',String(config.bizTypeId));url.searchParams.set('semesterId',semesterId);
 const signal = AbortSignal.timeout(45_000);
 let text;
 try {
  const response = await fetch(url.href, {credentials:'same-origin', redirect:'error', cache:'no-store', signal});
  if(response.status===401||response.status===403||response.redirected)return fail('教务系统拒绝读取，请在学校页面重新登录后重试');
  if(!response.ok)return fail('学校暂时无法返回课表，请稍后重试');
  if(!response.headers.get('content-type')?.includes('json'))return fail('教务系统返回了网页，请确认登录状态后重试');
  text = await response.text();
 } catch {
  if(signal.aborted)return fail('教务系统响应超时，请稍后重试');
  return fail('无法连接教务系统，请检查网络和教务页面后重试');
 }
 if(text.length>5_000_000)return fail('课表数据过大，请只显示一个学期');
 let data;try{data=JSON.parse(text);}catch{return fail('学校返回的课表格式异常，请稍后重试');}
 const vm=data?.studentTableVm;
 if(!vm||!Array.isArray(vm.activities)||!Array.isArray(data.lessonIds)||!Array.isArray(data.lessons))return fail('学校接口已变化，请使用文件导入并提供脱敏样本');
 if(String(document.querySelector('#allSemesters')?.value)!==semesterId)return fail('读取期间学期已变化，请重新读取');
 const semester=data.lessons.find(l=>String(l?.semester?.id)===semesterId)?.semester;
 if(!semester||data.lessons.some(l=>String(l?.semester?.id)!==semesterId))return fail('未能确认课表所属学期，请重新读取');
 if(!vm.id)return fail('未能确认课表来源，请重新登录后读取');
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(config.origin+'|'+vm.id));
 const accountKey=[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
 return {
  schema:'mindstellar.academic.capture.v2',adapterId:config.adapterId,adapterVersion:config.adapterVersion,schoolId:config.id,
  source:{origin:location.origin,accountKey,semesterId,capturedAt:new Date().toISOString()},
  semester:{id:semesterId,name:semester.nameZh||semester.code||'',startDate:semester.startDate||'',endDate:semester.endDate||''},
  activities:vm.activities.map(a=>({lessonId:a.lessonId,courseName:a.courseName,weekIndexes:a.weekIndexes,room:a.room,campus:a.campus,weekday:a.weekday,startUnit:a.startUnit,endUnit:a.endUnit,...(Array.isArray(a.units)?{units:a.units}:{}),startTime:a.startTime,endTime:a.endTime,teachers:a.teachers,lessonName:a.lessonName,lessonRemark:a.lessonRemark})),
  periods:(vm.timeTableLayout?.courseUnitList||[]).map(p=>({index:p.indexNo,startTime:p.startTime,endTime:p.endTime})),
  lessonIds:data.lessonIds,attendance:data.notAttendLessonIds||[]
 };
}
