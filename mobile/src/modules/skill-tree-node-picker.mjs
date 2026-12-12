import {createSkillTreeGraph} from './skill-tree-graph.mjs';
import {experienceIcon as icon,escapeExperience as esc} from './experience-ui.mjs';
import {searchLocalSkillNodes} from './github-projects.mjs';
import {skillTreeStyles} from './skill-tree-styles.mjs';

export function createSkillNodePicker(host,{service,selectedIds=[],onChange=()=>{}}={}){
 if(!document.querySelector('#skill-tree-styles')){const style=document.createElement('style');style.id='skill-tree-styles';style.textContent=skillTreeStyles;document.head.append(style);}
 let data=service.readSnapshot().data,chosen=new Set(selectedIds),treeId=data.activeTreeId,graph,focused,disposed=false;
 const trees=()=>data.trees.filter(t=>!t.archived);
 if(!trees().some(t=>t.id===treeId))treeId=trees()[0]?.id;
 host.innerHTML='<section class="skill-node-picker skill-workspace"><div class="skill-picker-toolbar"><label>技能树<select data-picker-tree aria-label="选择技能树"></select></label><label>搜索能力<input type="search" data-picker-query placeholder="名称或笔记"></label><button type="button" data-picker-fit title="适应全图" aria-label="适应全图">'+icon('target')+'</button></div><div data-picker-results class="skill-picker-results" hidden></div><p data-picker-selection class="skill-muted" aria-live="polite"></p><div class="skill-graph skill-picker-graph" role="region" aria-label="能力图，点击选择或取消"></div></section>';
 const root=host.firstElementChild,select=root.querySelector('[data-picker-tree]'),query=root.querySelector('[data-picker-query]'),results=root.querySelector('[data-picker-results]');
 function projected(){return {...data,activeTreeId:treeId,viewState:{...data.viewState,currentRouteId:null,currentDomainId:null}};}
 function summary(){const rows=[...chosen].map(id=>data.nodes.find(n=>n.id===id));root.querySelector('[data-picker-selection]').innerHTML='已选 '+chosen.size+' 项'+(chosen.size?'<span class="skill-picker-selected">'+[...chosen].map((id,i)=>'<button type="button" data-picker-remove="'+esc(id)+'" title="取消选择" aria-label="取消选择 '+esc(rows[i]?.title||rows[i]?.name||'已失效能力')+'">'+icon('check')+esc(rows[i]?.title||rows[i]?.name||'已失效能力')+icon('close')+'</button>').join('')+'</span>':'');root.querySelectorAll('[data-picker-remove]').forEach(b=>b.onclick=()=>toggle(b.dataset.pickerRemove));}
 function draw(){if(disposed)return;select.innerHTML=trees().map(t=>'<option value="'+esc(t.id)+'" '+(t.id===treeId?'selected':'')+'>'+esc(t.title||t.name)+'</option>').join('');graph.render(projected(),{selectedNodeId:focused,selectedIds:[...chosen]});summary();}
 function toggle(id){chosen.has(id)?chosen.delete(id):chosen.add(id);focused=id;draw();onChange([...chosen]);}
 graph=createSkillTreeGraph(root.querySelector('.skill-graph'),{onSelect:toggle});draw();requestAnimationFrame(()=>{if(!disposed)graph.fit();});
 select.onchange=()=>{treeId=select.value;focused=null;draw();graph.fit();};root.querySelector('[data-picker-fit]').onclick=()=>graph.fit();
 query.oninput=()=>{const q=query.value.trim();results.hidden=!q;results.innerHTML=q?searchLocalSkillNodes(data,q).map(n=>'<button type="button" data-picker-locate="'+esc(n.id)+'">'+icon('search')+esc(n.title||n.name)+'<small>'+esc(data.trees.find(t=>t.id===n.treeId)?.title||'')+'</small></button>').join('')||'<p>没有匹配能力</p>':'';results.querySelectorAll('[data-picker-locate]').forEach(b=>b.onclick=()=>{const n=data.nodes.find(n=>n.id===b.dataset.pickerLocate);treeId=n.treeId;focused=n.id;draw();graph.center(n.id);results.hidden=true;root.querySelector('[data-skill-node="'+CSS.escape(n.id)+'"]')?.focus({preventScroll:true});});};
 const unsubscribe=service.subscribe(next=>{data=next.data;if(!trees().some(t=>t.id===treeId))treeId=trees()[0]?.id;draw();});
 return {getSelectedIds:()=>[...chosen],destroy(){disposed=true;unsubscribe();graph.destroy();host.replaceChildren();}};
}
