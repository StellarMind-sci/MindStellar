import {ossuCourses} from './skill-tree-curriculum-ossu.mjs';
import {csdiyCourses} from './skill-tree-curriculum-csdiy.mjs';

// Only static course structure belongs here. Applying a template generates fresh IDs.
function curriculum(id, title, courses, recommended) {
 const groups=[...new Set(courses.map(c=>c.group))];
 const domains=[],nodes=[];let top=40;
 for(let start=0;start<groups.length;start+=3){
  let height=0;
  for(const [column,group] of groups.slice(start,start+3).entries()){
   const domainId=`${id}-domain-${start+column+1}`,left=40+column*940;
   domains.push({id:domainId,title:group,position:{x:left,y:top}});
   const members=courses.filter(c=>c.group===group);
   members.forEach((c,i)=>nodes.push({id:c.id,domainId,title:c.title,
    position:{x:left+(i%3)*290,y:top+60+Math.floor(i/3)*170},
    targetMinutes:c.minutes,prerequisites:c.depends.map(nodeId=>({nodeId,threshold:100})),
    goal:`${c.course}\n${c.objective}\n${c.kind}。先修：${c.prerequisite}。\n预计投入 ${c.minutes/60} 小时（${c.effort}）；可调整，时长不代表能力认证。`,
    externalLinks:[{title:'课程来源与学习说明',url:c.url},...(c.directUrl?[{title:'课程资源',url:c.directUrl}]:[])]}));
   height=Math.max(height,Math.ceil(members.length/3)*170+120);
  }
  top+=height;
 }
 const includePrerequisites=ids=>{const ordered=[],seen=new Set();const visit=id=>{if(seen.has(id))return;seen.add(id);const course=courses.find(c=>c.id===id);if(!course)throw new Error('课程路线引用不存在');course.depends.forEach(visit);ordered.push(id);};ids.forEach(visit);return ordered;};
 const routes=recommended.map(([title,nodeIds],i)=>({id:`${id}-route-${i+1}`,title,nodeIds:includePrerequisites(nodeIds)}));
 // Subject branches are already available as graph filters; routes describe an
 // ordered recommendation or direction rather than duplicate every subject.
 return {id,title,domains,nodes,routes};
}

export const SKILL_TREE_TEMPLATE_INFO={
 'builtin-ossu-cs':{summary:'系统学习计算机科学：核心课程、进阶选修与综合项目。',source:'https://github.com/ossu/computer-science',sourceTitle:'OSSU',note:'核心安全含二选一；进阶与项目方向按兴趣选择。预计投入按上游工时估算，未给出时采用模板估算。'},
 'builtin-csdiy-cs':{summary:'中文自学地图：编程与数学基础，系统、应用和 AI 方向。',source:'https://github.com/PKUFlyingPig/cs-self-learning',sourceTitle:'CS 自学指南',note:'同领域课程可替代，不必全部学习。明确指定课程的先修以连线表达，其余能力要求见节点；推荐路线为模板整理。'}
};

export const BUILTIN_SKILL_TREE_TEMPLATES=[
 curriculum('builtin-ossu-cs','OSSU · 计算机科学完整路线',ossuCourses,[
  ['推荐 · 入门与核心（安全选 C/C++）',[1,11,2,3,4,5,6,7,8,9,10,12,13,14,15,16,17,18,19,20,21,23,24,25,26,27,28,29,30,31].map(n=>`ossu-${n}`)],
  ['选修 · 编程与系统',[32,33,34,35,36,37,38,39,40].map(n=>`ossu-${n}`)],
  ['选修 · 数学与理论',[50,51,52,53,54,41,42,43].map(n=>`ossu-${n}`)],
  ['选修 · 信息安全',[44,45,46,47,48,49].map(n=>`ossu-${n}`)],
  ['实践 · 项目方向（任选）',[...Array.from({length:9},(_,i)=>`ossu-${55+i}`),'ossu-capstone']]
 ]),
 curriculum('builtin-csdiy-cs','CS 自学指南 · 计算机学习地图',csdiyCourses,[
  ['推荐 · 编程与数学基础',[12,10,20,29,4,1,2,37,40].map(n=>`csdiy-${n}`)],
  ['方向 · 系统与基础设施',[12,10,29,18,37,40,43,56,60,48].map(n=>`csdiy-${n}`)],
  ['方向 · 算法与语言',[12,29,4,31,32,33,64,70].map(n=>`csdiy-${n}`)],
  ['方向 · AI 与数据',[12,1,2,4,5,84,87,89,97,104,108].map(n=>`csdiy-${n}`)],
  ['方向 · 图形与交互',[12,1,2,18,74,75,77].map(n=>`csdiy-${n}`)],
  ['方向 · 应用开发',[12,10,34,59,80,81,82,83].map(n=>`csdiy-${n}`)],
  ['方向 · 安全',[12,29,37,40,49,50,51,54].map(n=>`csdiy-${n}`)]
 ])
];

export const skillTreeTemplates=BUILTIN_SKILL_TREE_TEMPLATES;
