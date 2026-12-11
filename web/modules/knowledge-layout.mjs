import {scopedKnowledgeKey} from './knowledge-account.mjs';
export function initializeKnowledgeLayout(){
 const $=s=>document.querySelector(s),app=$('#app'),main=$('.main'),agent=$('#agent'),reading=$('#reading-space');
 let saved={};try{saved=JSON.parse(localStorage.getItem(scopedKnowledgeKey('mindstellar.knowledge.layout'))||'{}');}catch{}
 const state={sidebar:Math.max(180,Math.min(480,saved.sidebar||246)),split:Math.max(25,Math.min(75,saved.split||50)),dock:['left','right','bottom'].includes(saved.dock)?saved.dock:'bottom',aiWidth:Math.max(280,Math.min(650,saved.aiWidth||360)),aiHeight:Math.max(180,Math.min(600,saved.aiHeight||280))};
 const content=document.createElement('div');content.className='knowledge-document-content';for(const child of [...main.children])if(child!==agent)content.append(child);main.prepend(content);
 function paint(){app.style.setProperty('--sidebar-width',state.sidebar+'px');reading.style.setProperty('--preview-split',state.split+'%');main.style.setProperty('--ai-width',state.aiWidth+'px');main.style.setProperty('--ai-height',state.aiHeight+'px');main.dataset.aiDock=state.dock;main.classList.toggle('ai-visible',!agent.hidden);}
 function persist(){localStorage.setItem(scopedKnowledgeKey('mindstellar.knowledge.layout'),JSON.stringify(state));}
 function splitter(host,id,label,vertical,update){const handle=document.createElement('div');handle.id=id;handle.className='knowledge-splitter';handle.tabIndex=0;handle.setAttribute('role','separator');handle.setAttribute('aria-label',label);host.append(handle);let start;
 handle.onpointerdown=e=>{if(e.button!==0)return;e.preventDefault();start={x:e.clientX,y:e.clientY,...state};handle.setPointerCapture(e.pointerId);document.body.classList.add('knowledge-resizing');};
 handle.onpointermove=e=>{if(!start)return;update(e.clientX-start.x,e.clientY-start.y,start);paint();};
 const end=()=>{if(!start)return;start=null;document.body.classList.remove('knowledge-resizing');persist();};handle.onpointerup=end;handle.onlostpointercapture=end;
 handle.onkeydown=e=>{if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;e.preventDefault();update(e.key==='ArrowLeft'?-16:e.key==='ArrowRight'?16:0,e.key==='ArrowUp'?-16:e.key==='ArrowDown'?16:0,{...state});paint();persist();};return handle;}
 splitter($('#sidebar'),'knowledge-sidebar-splitter','调整侧栏宽度',true,(x,y,s)=>state.sidebar=Math.max(180,Math.min(innerWidth*.5,480,s.sidebar+x)));
 const preview=splitter(reading,'knowledge-preview-splitter','调整编辑与预览宽度',true,(x,y,s)=>state.split=Math.max(25,Math.min(75,s.split+x/reading.clientWidth*100)));
 splitter(agent,'knowledge-ai-splitter','调整顾问区域大小',true,(x,y,s)=>{if(innerWidth<=720||state.dock==='bottom')state.aiHeight=Math.max(180,Math.min(main.clientHeight*.75,s.aiHeight-y));else state.aiWidth=Math.max(280,Math.min(main.clientWidth*.7,s.aiWidth+(state.dock==='left'?x:-x)));});
 const attach=$('#ai-advisor-attach'),model=$('#ai-advisor-model'),mode=$('#ai-advisor-mode'),voice=$('#ai-advisor-voice');if(attach&&model)attach.after(model);if(mode&&voice)voice.before(mode);
 const button=document.createElement('button');button.className='icon-btn';button.id='knowledge-ai-dock';button.title=button.ariaLabel='顾问停靠位置';button.innerHTML='<svg class="icon" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M15 3v18"/></svg>';
 const menu=document.createElement('div');menu.className='knowledge-dock-menu';menu.hidden=true;for(const [value,label,path] of [['left','左侧','M9 3v18'],['right','右侧','M15 3v18'],['bottom','底部','M3 15h18']]){const b=document.createElement('button');b.title=b.ariaLabel=label;b.innerHTML='<svg class="icon" viewBox="0 0 24 24"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="'+path+'"/></svg>';b.onclick=()=>{state.dock=value;paint();persist();menu.hidden=true;};menu.append(b);}button.onclick=()=>menu.hidden=!menu.hidden;$('#agent [data-advisor-action=new]')?.after(button);agent.append(menu);
 new MutationObserver(paint).observe(agent,{attributes:true,attributeFilter:['hidden']});paint();
 return {preview(value){reading.classList.toggle('knowledge-preview',value);preview.hidden=!value;},state};
}
