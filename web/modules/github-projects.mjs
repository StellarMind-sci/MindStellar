export function normalizeGitHubProject(row){
 const fullName=String(row?.fullName||row?.full_name||'');
 if(!/^[A-Za-z0-9][A-Za-z0-9-]{0,38}\/[A-Za-z0-9_.-]{1,100}$/.test(fullName)||fullName.split('/')[1]==='..')throw Error('GitHub 项目地址无效');
 return {fullName,url:'https://github.com/'+fullName,description:String(row.description||'').slice(0,1000),stars:Math.max(0,Number(row.stars??row.stargazers_count)||0),language:String(row.language||'').slice(0,80)};
}
export function githubProjectNode(project,treeId){const p=normalizeGitHubProject(project);return {type:'node.create',data:{treeId,title:p.fullName,notes:p.description,externalLinks:[{title:'GitHub',url:p.url}],targetMinutes:0,prerequisites:[]}};}
export function searchLocalSkillNodes(data,query){const q=String(query).trim().toLocaleLowerCase();return data.nodes.filter(n=>!n.archived&&!data.trees.find(t=>t.id===n.treeId)?.archived&&!data.domains.find(d=>d.id===n.domainId)?.archived&&[n.title,n.name,n.notes].some(v=>String(v||'').toLocaleLowerCase().includes(q))).slice(0,50);}
export async function searchGitHubProjects(query,{fetchImpl=globalThis.fetch,signal}={}){const q=String(query).trim();if(!q||q.length>200)throw Error('请输入 1–200 个字符搜索项目');try{const response=await fetchImpl('/api/github/projects?q='+encodeURIComponent(q),{signal});if(!response.ok)throw Error('搜索失败');const result=await response.json();return (result.items||[]).slice(0,20).map(normalizeGitHubProject);}catch(e){if(e.name==='AbortError')throw e;throw Error('无法搜索 GitHub 项目，请稍后重试');}}
