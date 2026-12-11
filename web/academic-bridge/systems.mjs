import {schoolForUrl} from './schools.mjs';
// Recognition is a candidate, not a claim of a verified university integration.
// collectEams validates the v1 response schema and selected semester before returning data.
export const ACADEMIC_SYSTEMS=[{id:'eams-course-table',version:'1.0.0',route:'/student/for-std/course-table',status:'schema-verified',fixture:'academic-ahnu-sanitized.json'}];
export function systemForUrl(value){
 const school=schoolForUrl(value);if(school)return school;
 try{const u=new URL(value);if(u.protocol!=='https:'||u.username||u.password)return null;
 const system=ACADEMIC_SYSTEMS.find(s=>[s.route,s.route+'/'].includes(u.pathname));if(!system)return null;
 return {id:'generic-eams',name:'EAMS 课表',origin:u.origin,route:system.route,dataPath:system.route+'/get-data',bizTypeId:2,adapterId:system.id,adapterVersion:system.version,verification:{status:'candidate-unverified',fullWorkflow:false}};
 }catch{return null;}
}
