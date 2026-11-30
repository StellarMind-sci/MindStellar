export function academicClock(value){
 if(value==null||value==='')return '';
 const raw=String(value).trim();
 const text=/^\d{1,4}$/.test(raw)?raw.padStart(4,'0').replace(/^(\d{2})(\d{2})$/,'$1:$2'):raw;
 if(!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text))throw new Error('教务上课时间无效，请核对作息表');
 return text;
}
export function academicPeriods(value){
 if(!Array.isArray(value)||value.length>20)throw new Error('教务作息表格式无效');
 const seen=new Set();
 return value.map(p=>{
  const index=Number(p.index);if(!Number.isInteger(index)||index<1||index>20||seen.has(index))throw new Error('教务节次无效或重复');
  seen.add(index);const startTime=academicClock(p.startTime),endTime=academicClock(p.endTime);
  if((startTime&&!endTime)||(!startTime&&endTime)||(startTime&&startTime>=endTime))throw new Error('教务作息时间范围无效');
  return {index,startTime,endTime};
 }).sort((a,b)=>a.index-b.index);
}
