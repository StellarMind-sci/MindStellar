import {readFile} from 'node:fs/promises';
export const normalizeSchoolName=value=>String(value||'').normalize('NFKC').replace(/\s/g,'').toLowerCase();
export const isTimetableLoginLabel=label=>label.length<=35&&!/实践|实验|实习|继续|研究生|成教|自考|培训/.test(label)&&/教务管理系统|教务系统|教学管理系统|综合教务|智慧教务|教学综合服务平台/.test(label);
export function publicEntryUrl(value){
 try{const u=new URL(value);const host=u.hostname.toLowerCase();if(!['https:','http:'].includes(u.protocol)||u.username||u.password||u.hash||u.search||!host.includes('.')||/^[\d.]+$/.test(host)||host.includes(':')||/(^|\.)(localhost|local|internal|test|invalid)$/.test(host))return null;return u.href;}catch{return null;}
}
export function mergeDirectory(previous,incoming){
 const old=new Map((previous.schools||[]).map(s=>[s.code,s]));
 return {...incoming,schools:incoming.schools.map(s=>{const p=old.get(s.code);if(!p)return s;const endpoints=new Map(s.endpoints.map(e=>[e.id,e]));for(const e of p.endpoints||[])if(e.manualConfirmed||e.verificationStatus==='official_navigation')endpoints.set(e.id,e);return {...(p.manualConfirmed?p:s),endpoints:[...endpoints.values()]};}).concat((previous.schools||[]).filter(s=>s.manualConfirmed&&!incoming.schools.some(n=>n.code===s.code)))};
}
export function directoryCoverage(data){
 const schools=data.schools, endpoints=schools.flatMap(s=>s.endpoints);
 return {identityCount:schools.length,regularCount:schools.filter(s=>s.category==='regular').length,adultCount:schools.filter(s=>s.category==='adult').length,
 schoolsWithEntry:schools.filter(s=>s.endpoints.length).length,schoolsWithAcademicOffice:schools.filter(s=>s.endpoints.some(e=>e.kind==='academic_office')).length,
 schoolsWithLogin:schools.filter(s=>s.endpoints.some(e=>e.kind==='login')).length,entryCount:endpoints.length,
 schoolsAttemptable:schools.filter(s=>s.endpoints.some(e=>e.attemptable)).length,schoolsTested:schools.filter(s=>s.endpoints.some(e=>e.tested)).length,
 schoolsWithVerifiedLogin:schools.filter(s=>s.endpoints.some(e=>e.kind==='login'&&['official_navigation','manual_verified'].includes(e.verificationStatus))).length,
 accessibleEntryCount:endpoints.filter(e=>e.reachability==='accessible').length,schoolsWithAccessibleEntry:schools.filter(s=>s.endpoints.some(e=>e.reachability==='accessible')).length,
 uncheckedEntryCount:endpoints.filter(e=>!e.reachability||e.reachability==='unchecked').length,
 pendingMatches:data.pendingMatches?.length||0,sourceCheckedAt:data.sourceCheckedAt,identityDate:data.identityDate};
}
export async function createUniversityDirectory({dataPath=new URL('../data/university-directory.json',import.meta.url),data}={}){
 const snapshot=data||JSON.parse(await readFile(dataPath,'utf8'));
 return {
  search({query='',province='',level='',limit=30,offset=0}={}){
   if(typeof query!=='string'||query.length>100||typeof province!=='string'||typeof level!=='string'||!Number.isInteger(limit)||limit<1||limit>100||!Number.isInteger(offset)||offset<0)throw Error('学校搜索条件无效');
   const q=normalizeSchoolName(query);const all=snapshot.schools.filter(s=>(!province||s.province===province)&&(!level||s.level===level)&&(!q||[s.name,s.code,s.province,...s.aliases].some(v=>normalizeSchoolName(v).includes(q))));
   return {items:all.slice(offset,offset+limit),total:all.length,offset,limit,coverage:directoryCoverage(snapshot)};
  },
  get(code){return snapshot.schools.find(s=>s.code===code)||null;},
  coverage(){return directoryCoverage(snapshot);}
 };
}

