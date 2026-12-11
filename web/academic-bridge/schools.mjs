// Evidence is scoped to a school, system route, campus and semester, never directory membership.
export const ACADEMIC_SCHOOLS = [{
 id:'ahnu',name:'安徽师范大学',origin:'https://jw.ahnu.edu.cn',
 route:'/student/for-std/course-table',dataPath:'/student/for-std/course-table/get-data',
 bizTypeId:2,adapterId:'eams-course-table',adapterVersion:'1.0.0',
 scope:'本科生课表 / 花津校区 / 2026-2027-1',
 verification:{status:'real-workflow-verified',date:'2026-11-03',fullWorkflow:true,platform:'Chrome / Windows / 本机 HTTP'}
}];
export function schoolForUrl(value){
 try {const u=new URL(value);return ACADEMIC_SCHOOLS.find(s=>u.origin===s.origin&&(u.pathname===s.route||u.pathname===s.route+'/'))||null;}catch{return null;}
}
