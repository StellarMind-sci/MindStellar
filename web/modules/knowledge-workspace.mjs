import {changedKey,scopedKnowledgeKey} from './knowledge-account.mjs';
import {openShareDialog} from './share-dialog.mjs';
import {captureText,chooseBrowserCapture,isCaptureNote,rememberKnowledgeDocument} from './knowledge-browser-capture.mjs';
import {prepareKnowledgeFiles} from './share-knowledge.mjs';
import {initializeKnowledgeHostSidebar} from './knowledge-host-sidebar.mjs';
import {experienceIcon} from './experience-ui.mjs';
import {initializeNativeKnowledgeFiles} from './knowledge-native-workspace.mjs';
import {knowledgeNativeRequest} from './knowledge-native.mjs';
import {openAdvisorAttachment} from './ai-attachment-opener.mjs';
import {renderKnowledgeProposals} from './knowledge-proposals-ui.mjs';
import {proposalMatches,proposalSnapshot} from './knowledge-proposals.mjs';
import {initializeKnowledgeSourceEditor} from './knowledge-source-editor.mjs';
import {initializeKnowledgeFileTree} from './knowledge-file-tree.mjs';
import {initializeKnowledgeLayout} from './knowledge-layout.mjs';
import {knowledgeSections,knowledgeLanguage} from './knowledge-formats.mjs';
import {selectablePdfLayer,renderKnowledgeMarkup,renderKnowledgeAnnotations,exportKnowledgeMarkdown} from './knowledge-markup.mjs';
import {createKnowledgeLibrary} from './knowledge-library.mjs';
import {createAdvisorTransport} from './ai-advisor-transport.mjs';
import {initializeKnowledgeActions} from './knowledge-workspace-actions.mjs';
import {knowledgeAgentEnabled} from './knowledge-library-tools.mjs';
import {initializeKnowledgeBackup} from './knowledge-backup-ui.mjs';
import {prepareKnowledgeRestore} from './knowledge-backup.mjs';
import {userFacingError} from './ai-advisor-errors.mjs';
import {initializeKnowledgeComposer} from './knowledge-composer.mjs';
import {createKnowledgeAppState} from './knowledge-app-state.mjs';
import {knowledgeAccess} from './knowledge-advisor.mjs';
import {portableText} from './knowledge-media.mjs';
import {normalizeAppearance,themeTokens,APPEARANCE_STORAGE_KEY} from './appearance-model.mjs';
import {normalizeThemeExtension} from './theme-extension-model.mjs';
import {fingerprint,saveText} from './knowledge-file-access.mjs';
import {saveReadingPosition,listRecords,putRecord,snapshotRecords,importRecords,saveDocument,getRecord,withDocumentLock} from './knowledge-workspace-store.mjs';
(async () => {
'use strict';
const $=s=>document.querySelector(s), esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={'knowledge-logo':'<path d="M3 5c3-2 6-2 9 0 3-2 6-2 9 0v15c-3-2-6-2-9 0-3-2-6-2-9 0Z"/><path d="M12 5v15m4-12 1 2 2 1-2 1-1 2-1-2-2-1 2-1Z"/>',undo:'<path d="M9 5 3 11l6 6M3 11h11a6 6 0 0 1 6 6"/>',redo:'<path d="m15 5 6 6-6 6m6-6H10a6 6 0 0 0-6 6"/>',star:'<path d="m12 3 3 6 6 1-4 5 1 6-6-3-6 3 1-6-4-5 6-1Z"/>',settings:'<circle cx="12" cy="12" r="3"/><path d="m9 3-1 3-3 1-2 3 2 2-1 3 3 2 3-1 2 3 3-2 1-3 3-1-1-4-3-1-1-3Z"/>',more:'<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',backup:'<path d="M4 8h16v13H4ZM3 3h18v5H3ZM9 12h6"/>',stop:'<rect x="6" y="6" width="12" height="12" rx="2"/>',orbit:'<circle cx="12" cy="12" r="3"/><ellipse cx="12" cy="12" rx="10" ry="6" transform="rotate(-40 12 12)"/>',folder:'<path d="M3 7V5h7l2 2h9v13H3Z"/>',outline:'<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>',search:'<circle cx="10" cy="10" r="6"/><path d="m15 15 6 6"/>',sliders:'<path d="M4 4v16M12 4v16M20 4v16M1 8h6M9 16h6M17 9h6"/>',panel:'<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18"/>',edit:'<path d="m4 16-1 5 5-1L21 7l-4-4ZM14 6l4 4M12 3H4v8"/>',plus:'<path d="M12 4v16M4 12h16"/>',upload:'<path d="M12 16V3m-5 5 5-5 5 5M4 15v6h16v-6"/>',chevron:'<path d="m9 5 7 7-7 7"/>',save:'<path d="M4 3h13l4 4v14H3V3ZM7 3v6h10V3M7 21v-8h10v8"/>',share:'<circle cx="18" cy="4" r="3"/><circle cx="5" cy="12" r="3"/><circle cx="18" cy="20" r="3"/><path d="m8 10 7-4M8 14l7 4"/>',download:'<path d="M12 3v13m-5-5 5 5 5-5M4 16v5h16v-5"/>',spark:'<path d="m12 3 3 6 6 3-6 3-3 6-3-6-6-3 6-3Z"/>',left:'<path d="m15 5-7 7 7 7"/>',right:'<path d="m9 5 7 7-7 7"/>',close:'<path d="m6 6 12 12M6 18 18 6"/>',up:'<path d="M12 20V4m-7 7 7-7 7 7"/>',file:'<path d="M5 3h9l5 5v13H5ZM14 3v6h5M8 13h8M8 17h6"/>',book:'<path d="M12 5v15M12 5C8 2 4 3 2 4v15c4-2 7-1 10 1 3-2 6-3 10-1V4c-3-1-6-2-10 1Z"/>',heading:'<path d="M4 5v14M16 5v14M4 12h12M20 14v6m-2-4 2-2"/>',bold:'<path d="M6 3v18h7a5 5 0 0 0 0-10H6h6a4 4 0 0 0 0-8Z"/>',italic:'<path d="M10 3h10M4 21h10M15 3 9 21"/>',list:'<path d="M9 5h12M9 12h12M9 19h12M3 5h1M3 12h1M3 19h1"/>',link:'<path d="m10 7 3-3a5 5 0 0 1 7 7l-3 3M14 17l-3 3a5 5 0 0 1-7-7l3-3M8 16l8-8"/>',code:'<path d="m7 6-5 6 5 6M17 6l5 6-5 6M14 3l-4 18"/>',table:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M10 4v16M16 10v10M3 15h18"/>',image:'<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="8" cy="8" r="1"/><path d="m3 17 6-6 5 5 3-3 4 4"/>',audio:'<path d="M9 18V5l12-2v13M9 9l12-2"/><ellipse cx="5" cy="18" rx="4" ry="3"/><ellipse cx="17" cy="16" rx="4" ry="3"/>',video:'<rect x="2" y="5" width="14" height="14" rx="2"/><path d="m16 10 6-4v12l-6-4"/>',copy:'<rect x="8" y="8" width="13" height="13" rx="2"/><path d="M16 8V3H3v13h5"/>',check:'<path d="m5 12 5 5L21 5"/>'};
$('#symbols').innerHTML='<defs>'+Object.entries(paths).map(([id,p])=>`<symbol id="i-${id}" viewBox="0 0 24 24">${p}</symbol>`).join('')+'</defs>';
const icon=n=>`<svg class="icon" aria-hidden="true"><use href="#i-${n}"/></svg>`;
const hostSidebar=initializeKnowledgeHostSidebar();
const tools=[['undo','撤销'],['redo','重做'],['heading','标题'],['bold','加粗'],['italic','斜体'],['list','列表'],['link','链接'],['code','代码块'],['table','表格'],['image','插入图片'],['audio','插入音频'],['video','插入视频']];
$('#edit-tools').innerHTML=tools.map(([n,l],i)=>`${i===7?'<span class="tool-divider"></span>':''}<button class="icon-btn" data-tool="${n}" title="${l}" aria-label="${l}">${icon(n)}</button>`).join('');
const appearanceMedia=matchMedia('(prefers-color-scheme:dark)'),appearanceFonts=new Map(),loadedAppearanceFonts=new Set();
const appearanceStacks={system:'system-ui, "Microsoft YaHei", sans-serif',sans:'"Noto Sans SC", sans-serif',serif:'"Noto Serif SC", serif'};
let appearanceSource=null,appearanceListening=false,appearanceFontStore;
const appearanceStyle=document.createElement('style');appearanceStyle.id='knowledge-applied-appearance';appearanceStyle.textContent=`
 :root[data-theme-style] :is(dialog,.media-card,.composer,.knowledge-floating-menu,.kft-menu){border-radius:var(--te-radius,16px);border:var(--te-border,1px) solid var(--line);background-color:color-mix(in srgb,var(--paper) calc(var(--te-panel-opacity,1)*100%),transparent)}
 :root[data-theme-style] body:not(.knowledge-hosted) .main{border-radius:var(--te-radius,16px);border-width:var(--te-border,1px)}
 :root[data-theme-style] .document-bar{padding-block:calc(10px * var(--te-spacing,1))}
 :root[data-theme-style=soft] :is(dialog,.media-card,.composer,.knowledge-floating-menu,.kft-menu){box-shadow:7px 7px 18px color-mix(in srgb,var(--text) calc(var(--te-shadow,.35)*18%),transparent),-6px -6px 16px color-mix(in srgb,var(--paper) 90%,white)}
 :root[data-theme-style=soft] :is(input,textarea){box-shadow:inset 2px 2px 5px color-mix(in srgb,var(--text) 10%,transparent)}
 :root[data-theme-style=editorial] :is(dialog,.media-card,.composer,.knowledge-floating-menu,.kft-menu){border-top:var(--te-border,1px) solid var(--text);box-shadow:none}
 :root[data-theme-style=editorial] :is(h1,h2,h3){letter-spacing:.02em;font-weight:700}
 :root[data-theme-style=brutalist] :is(dialog,.media-card,.composer,.knowledge-floating-menu,.kft-menu){border-color:var(--text);box-shadow:calc(3px + var(--te-shadow,.65)*4px) calc(3px + var(--te-shadow,.65)*4px) 0 var(--text)}
 :root[data-theme-style=nature] :is(dialog,.media-card,.composer,.knowledge-floating-menu,.kft-menu){box-shadow:0 9px 28px color-mix(in srgb,var(--accent) calc(var(--te-shadow,.35)*25%),transparent)}
 :root[data-appearance-contrast=high] :is(.main,dialog,.media-card,.composer,.knowledge-floating-menu,.kft-menu){box-shadow:none!important;border:2px solid var(--text)!important;background-color:var(--paper)!important}
 :root[data-appearance-contrast=high] :is(input,textarea){box-shadow:none!important}
 :root[data-appearance-motion=reduced] *,:root[data-appearance-motion=reduced] *::before,:root[data-appearance-motion=reduced] *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}
`;document.head.append(appearanceStyle);
function bindAppearanceSource(){
 let source=window;try{if(window.parent!==window){void window.parent.document.documentElement;source=window.parent;}}catch{}
 if(source===appearanceSource)return;appearanceSource?.removeEventListener('mindstellar:appearance-applied',syncAppearance);appearanceSource=source;if(appearanceListening)source.addEventListener('mindstellar:appearance-applied',syncAppearance);
}
function loadAppearanceFont(font){
 if(font.kind!=='local'||loadedAppearanceFonts.has(font.id)||appearanceFonts.has(font.id))return;
 const pending=(async()=>{try{appearanceFontStore??=import('./appearance-fonts.mjs').then(({createFontStore})=>createFontStore(indexedDB));const record=await (await appearanceFontStore).get(font.id);if(!record)return;const face=await new FontFace('MindStellarLocal_'+font.id,record.bytes).load();if(!appearanceListening)return;document.fonts.add(face);loadedAppearanceFonts.add(font.id);syncAppearance();}catch{}finally{appearanceFonts.delete(font.id);}})();appearanceFonts.set(font.id,pending);
}
function syncAppearance(){
 if(!appearanceListening)return;bindAppearanceSource();let settings,extension=null,family='';
 try{const api=appearanceSource?.MindStellarAppearance;settings=api?.getApplied?.();const value=api?.getExtension?.();if(value)extension=normalizeThemeExtension(value);if(settings)family=appearanceSource.getComputedStyle(appearanceSource.document.documentElement).getPropertyValue('--appearance-font-family').trim();}catch{}
 if(!settings)try{settings=JSON.parse(localStorage.getItem(APPEARANCE_STORAGE_KEY));}catch{}settings=normalizeAppearance(settings);
 const root=document.documentElement,body=document.body,dark=settings.mode==='dark'||settings.mode==='system'&&appearanceMedia.matches;
 body.classList.toggle('dark',dark);root.dataset.appearanceScheme=dark?'dark':'light';root.dataset.appearanceContrast=settings.highContrast?'high':'normal';root.dataset.appearanceEyeCare=String(settings.eyeCare);root.dataset.appearanceMotion=settings.motion?'full':'reduced';root.dataset.appearanceFont=String(settings.fontSize);root.style.colorScheme=dark?'dark':'light';
 body.style.fontSize=settings.fontSize+'px';body.style.setProperty('--reading-font',Math.max(16,settings.fontSize+2)+'px');
 const font=settings.theme.font;if(['sans','serif'].includes(font.kind)&&!document.querySelector('[data-knowledge-appearance-font="'+font.kind+'"]')){const link=document.createElement('link');link.rel='stylesheet';link.dataset.knowledgeAppearanceFont=font.kind;link.href=new URL('assets/fonts/ui-'+font.kind+'/font.css',document.baseURI).href;document.head.append(link);}
 if(font.kind==='local'){if(loadedAppearanceFonts.has(font.id))family='"MindStellarLocal_'+font.id+'", '+appearanceStacks.system;loadAppearanceFont(font);}family||=appearanceStacks[font.kind]||appearanceStacks.system;body.style.fontFamily=family;
 const tokens=themeTokens(settings.theme[dark?'dark':'light'],settings),mapping={'--surface':'--bg-card','--paper':'--bg-card','--side':'--bg-soft','--muted':'--text-muted','--line':'--border','--soft':'--accent-soft','--hover':'--surface-hover'};
 for(const element of [root,body]){for(const [key,value] of Object.entries(tokens))element.style.setProperty(key,value);for(const [key,source] of Object.entries(mapping))element.style.setProperty(key,tokens[source]);element.style.setProperty('--appearance-font-scale',String(settings.fontSize/14));element.style.setProperty('--appearance-font-size',settings.fontSize+'px');for(const key of ['--sans','--serif','--appearance-font-family'])element.style.setProperty(key,family);}
 const geometry={'radius':'px',spacing:'',shadow:'',border:'px',panelOpacity:'',motionIntensity:''};if(extension)root.dataset.themeStyle=extension.style;else delete root.dataset.themeStyle;
 for(const [key,unit] of Object.entries(geometry)){const name='--te-'+key.replace(/[A-Z]/g,letter=>'-'+letter.toLowerCase());if(extension)root.style.setProperty(name,extension.geometry[key]+unit);else root.style.removeProperty(name);}
}
function appearanceStorageChanged(event){if(event.key===APPEARANCE_STORAGE_KEY||event.key===null)syncAppearance();}
function resumeAppearance(){if(!appearanceListening){appearanceListening=true;window.addEventListener('storage',appearanceStorageChanged);appearanceMedia.addEventListener('change',syncAppearance);appearanceSource=null;bindAppearanceSource();}syncAppearance();}
function pauseAppearance(){appearanceListening=false;appearanceSource?.removeEventListener('mindstellar:appearance-applied',syncAppearance);appearanceSource=null;window.removeEventListener('storage',appearanceStorageChanged);appearanceMedia.removeEventListener('change',syncAppearance);}
resumeAppearance();window.addEventListener('pagehide',pauseAppearance);window.addEventListener('pageshow',resumeAppearance);
const docs=[];
let current,page=1,edit=false,preview=false,renderSerial=0,toastTimer,mediaKind='image',lastSidebar='files';
let mediaTarget,advisorUI,backupUI,actionsUI,sourceEditor,fileTree,nativeFiles,layout,editorDocId;
const library=createKnowledgeLibrary(),transport=createAdvisorTransport();
const {getState:getAppState,commit:commitAppState,observesStorage}=createKnowledgeAppState();
function workspaceEnabled(){return knowledgeAccess(getAppState());}
function requireWorkspace(){if(workspaceEnabled())return true;toast('知识库已停用，请在主应用中重新启用。');return false;}
const media=new Map(),handles=new Map(),polling=new Set(),saving=new Set();
try {
 for(const m of await listRecords('media'))media.set(m.id,{...m,url:URL.createObjectURL(m.file)});
 for(const record of await listRecords('documents')){
  if(record.deleted){if(record.managementRemoved)docs.push({...record});continue;}
  const {handle,...d}=record;
  if(d.file&&d.type!=='note'){try{Object.assign(d,await loadFile(d.file),record);}catch{continue;}}
  if(handle)handles.set(d.id,handle);
  d.baseText=d.text||'';d.baseState=proposalSnapshot(d);docs.push(d);
 }
}catch(error){
 const message=userFacingError(error,'工作区读取失败，请检查浏览器存储权限后重试。');
 document.querySelectorAll('button').forEach(button=>button.disabled=true);
 $('#page').innerHTML='<h1>工作区暂不可用</h1><p>'+esc(message)+'</p><button id="retry-workspace" class="dialog-button" title="重新打开工作区" aria-label="重新打开工作区"><svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="M20 7v5h-5M20 12a8 8 0 1 0-2 6"/></svg>重新打开</button>';
 $('#retry-workspace').onclick=()=>location.reload();toast(message);return;
}
if(!docs.some(d=>!d.deleted&&!d.nativeHidden))docs.push({id:crypto.randomUUID(),name:'未命名笔记.md',type:'note',group:'我的笔记',text:'# 未命名笔记\n\n## 开始记录\n',welcome:true});
current=docs.find(d=>!d.deleted&&!d.nativeHidden);page=current.page||1;
async function persist(d,{locked=false}={}){const {pdf,epub,url,pendingFile,pendingRecord,pendingNative,baseText,baseState,...record}=d;const saved=await saveDocument({...record,handle:handles.get(d.id)},{locked});d.revision=saved.revision;const live=docs.find(x=>x.id===d.id);if(live){live.revision=saved.revision;live.baseText=saved.text||'';live.baseState=proposalSnapshot(saved);}}
function toast(message){$('#toast').textContent=message;$('#toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('#toast').hidden=true,4300);}
function sections(d=current){return knowledgeSections(d);}
function pageCount(){return current.epub?current.epub.chapters.length:current.pdf?current.pdf.numPages:current.type==='pdf-demo'?4:current.type==='note'?sections().items.length:1;}
function renderTree(){fileTree?.render();}
function renderOutline(){let entries=[];if(current.epub)entries=current.epub.toc.map(e=>({name:e.title,page:e.page,anchor:e.anchor}));else if(current.type==='note')entries=sections().items.flatMap((s,i)=>[{name:s.title,page:i+1},...[...s.body.matchAll(/^### (.+)$/gm)].map((m,j)=>({name:m[1],page:i+1,anchor:'sub-'+(i+1)+'-'+j}))]);else if(current.pdf)entries=Array.from({length:Math.min(current.pdf.numPages,300)},(_,i)=>({name:`第 ${i+1} 页`,page:i+1}));else if(current.type==='pdf-demo')entries=['线性表','存储结构','复杂度分析','练习'].map((name,i)=>({name,page:i+1}));else entries=[{name:'文档',page:1}];$('#outline-title').textContent=current.name;$('#outline-items').innerHTML=entries.map(e=>`<button class="outline-item ${page===e.page&&!e.anchor?'current':''} ${e.anchor?'sub':''}" data-page="${e.page}" ${e.anchor?'data-anchor="'+esc(e.anchor)+'"':''}>${esc(e.name)}</button>`).join('');}
function sidebar(which){const fromSidebar=$('#sidebar').contains(document.activeElement);lastSidebar=which;document.querySelectorAll('.rail [data-action]').forEach(b=>b.classList.toggle('selected',b.dataset.action===which));$('#files-panel').hidden=!['files','favorites'].includes(which);fileTree?.showFavorites(which==='favorites');$('#outline-panel').hidden=which!=='outline';$('#files-tab').setAttribute('aria-selected',which==='files');$('#outline-tab').setAttribute('aria-selected',which==='outline');$('#favorites-tab')?.setAttribute('aria-selected',which==='favorites');for(const tab of document.querySelectorAll('.side-tabs [role=tab]'))tab.tabIndex=tab.dataset.action===which?0:-1;hostSidebar.open();if(fromSidebar)$('#'+which+'-tab')?.focus();renderOutline();}
function closeMobile(){hostSidebar.close();}
function mediaHtml(id){const m=media.get(id);if(!m)return '<p class="dialog-note">本次会话的媒体已不可用，请重新插入。</p>';const tag=m.kind==='image'?`<img src="${esc(m.url)}" alt="${esc(m.name)}">`:`<${m.kind} controls preload="metadata" src="${esc(m.url)}"></${m.kind}>`;return `<div class="media-card"><header>${icon(m.kind)}${esc(m.name)}</header>${tag}</div>`;}
function inline(s){return window.MindStellarKnowledgeFormats.inline(s,{linkCards:!!current.linkCards});}
function markdown(s){const lines=s.split('\n');let out='',table=false,list=false,code=false,codeText='',codeLanguage='',codeFence='',mathText=null,mathEnd='',sub=0;for(let i=0;i<lines.length;i++){const l=lines[i];if(!code){if(mathText!==null){const end=l.indexOf(mathEnd);if(end>=0){mathText+='\n'+l.slice(0,end);out+=window.MindStellarKnowledgeFormats.math(mathText,true);mathText=null;}else mathText+='\n'+l;continue;}const m=l.match(/^\s*(\$\$|\\\[)(.*)$/);if(m){mathEnd=m[1]==='$$'?'$$':'\\]';const end=m[2].indexOf(mathEnd);if(end>=0)out+=window.MindStellarKnowledgeFormats.math(m[2].slice(0,end),true);else mathText=m[2];continue;}}const embedded=l.match(/^<(img|audio|video)(?: controls)? src="(data:(?:image|audio|video)\/[a-z0-9.+-]+;base64,[A-Za-z0-9+/=]+)"(?: alt="[^"]*")?>(?:<\/(?:audio|video)>)?$/i);if(!code&&embedded){const tag=embedded[1];out+=tag==='img'?`<img src="${esc(embedded[2])}" alt="笔记图片">`:`<${tag} controls preload="metadata" src="${esc(embedded[2])}"></${tag}>`;continue;}const fence=l.match(/^\s*(`{3,}|~{3,})(.*)$/);if(fence&&(!code||fence[1][0]===codeFence[0]&&fence[1].length>=codeFence.length&&!fence[2].trim())){if(code){out+='<pre class=knowledge-code><code>'+window.MindStellarKnowledgeFormats.highlight(codeText,codeLanguage)+'</code></pre>';code=false;}else{code=true;codeText='';codeFence=fence[1];codeLanguage=fence[2].trim().split(/\s/)[0];}continue;}if(code){codeText+=l+'\n';continue;}if(l.startsWith('|')){if(!table){out+='<table>';table=true;}if(/^\|[\s:|-]+\|$/.test(l))continue;const th=lines[i+1]?.match(/^\|[\s:|-]+\|$/);out+='<tr>'+l.split('|').slice(1,-1).map(c=>`<${th?'th':'td'}>${inline(c.trim())}</${th?'th':'td'}>`).join('')+'</tr>';continue;}if(table){out+='</table>';table=false;}if(/^[-*] /.test(l)||/^\d+\. /.test(l)){if(!list){out+='<ul>';list=true;}out+='<li>'+inline(l.replace(/^([-*]|\d+\.) /,''))+'</li>';continue;}if(list){out+='</ul>';list=false;}if(/^{{media:/.test(l)){out+=mediaHtml(l.match(/{{media:([^}]+)}}/)?.[1]);continue;}if(l==='{{demo-audio}}'||l==='{{demo-video}}'){const kind=l.includes('audio')?'audio':'video';out+=`<div class="media-card"><header>${icon(kind)}${kind==='audio'?'课堂录音':'讲解视频'}</header><div class="media-empty"><button data-insert="${kind}">${icon(kind)}选择${kind==='audio'?'音频':'视频'}，在此播放</button></div></div>`;continue;}const heading=l.match(/^ {0,3}(#{1,6})(?:[ \t]+(.*)|$)/);if(heading){const level=heading[1].length,label=(heading[2]||'').replace(/[ \t]+#+[ \t]*$/,'');out+='<h'+level+' id="'+(level===3?'sub-'+page+'-'+(sub++):'heading-'+page+'-'+i)+'">'+inline(label)+'</h'+level+'>';}else if(l.startsWith('> '))out+='<div class="callout"><small>学习提示</small>'+inline(l.slice(2))+'</div>';else if(l.trim())out+='<p>'+inline(l)+'</p>';}if(table)out+='</table>';if(list)out+='</ul>';if(code)out+='<pre class=knowledge-code><code>'+window.MindStellarKnowledgeFormats.highlight(codeText,codeLanguage)+'</code></pre>';if(mathText!==null)out+='<pre>'+esc(mathEnd+mathText)+'</pre>';return out;}
async function render(){const ticket=++renderSerial;page=Math.max(1,Math.min(page,pageCount()));current.page=page;$('#doc-name').textContent=current.name;$('#document-info').textContent=(({md:'Markdown',py:'Python',java:'Java',cpp:'C++'})[current.name.split('.').pop().toLowerCase()]||current.name.split('.').pop().toUpperCase())+' · '+pageCount()+(['note','epub'].includes(current.type)?' 章节':' 页');$('#page-number').value=page;$('#page-number').max=pageCount();$('#page-total').textContent=' / '+pageCount();document.querySelector('[data-action=prev]').disabled=page<=1;document.querySelector('[data-action=next]').disabled=page>=pageCount();$('#read-mode').classList.toggle('active',!edit);$('#edit-mode').classList.toggle('active',edit&&!preview);$('#preview-mode').classList.toggle('active',preview);$('#editor-wrap').hidden=!edit;$('#page').hidden=edit&&!preview;layout?.preview(preview);$('#save-state').textContent=current.dirty?'未保存':current.saved?(handles.has(current.id)||current.nativePath?'已保存到文件':'已保存到工作区'):'未保存';if($('#context-chip'))$('#context-chip').textContent=current.name+' · '+(current.type==='note'?'第 '+page+' 节':'第 '+page+' 页');$('#conflict').hidden=!current.conflict;renderTree();renderOutline();advisorUI?.refreshDocument();void renderProposals();const comments=$('#editor-annotations');comments.replaceChildren();renderKnowledgeAnnotations(comments,current);
$('#editor').setAttribute('aria-label',current.name.toLowerCase().endsWith('.md')?'Markdown 编辑区':'源文件编辑区');$('#editor-wrap small').textContent=current.name.split('.').pop().toUpperCase();
if(edit){if(editorDocId!==current.id){sourceEditor?.setDocument(current.text||'');editorDocId=current.id;}else if($('#editor').value!==(current.text||''))sourceEditor?.setDocument(current.text||'',{resetHistory:false});sourceEditor?.refresh();if(!preview)return;}
if(current.epub){$('#page').innerHTML=current.epub.chapters[page-1].html;}
else if(knowledgeLanguage(current.name)){$('#page').innerHTML='<pre class=knowledge-code><code>'+window.MindStellarKnowledgeFormats.highlight(current.text||'',knowledgeLanguage(current.name))+'</code></pre>';}
else if(current.name.toLowerCase().endsWith('.csv')){try{$('#page').innerHTML=window.MindStellarKnowledgeFormats.csvHTML(current.text||'');}catch(error){$('#page').innerHTML='<p>'+esc(error.message)+'</p>';}}
else if(current.type==='note'){const s=sections();$('#page').innerHTML=markdown(preview?current.text||'':s.items[page-1].source);}
else if(current.pdf){$('#page').innerHTML='<div class="pdf-status">正在绘制第 '+page+' 页…</div>';try{const p=await current.pdf.getPage(page);if(ticket!==renderSerial)return;const width=Math.max(200,Math.min(740,$('#page').clientWidth));const viewport=p.getViewport({scale:width/p.getViewport({scale:1}).width});const c=document.createElement('canvas');c.className='pdf-canvas';c.setAttribute('aria-label',current.name+' 第 '+page+' 页');c.width=Math.floor(viewport.width*devicePixelRatio);c.height=Math.floor(viewport.height*devicePixelRatio);c.style.width=viewport.width+'px';await p.render({canvasContext:c.getContext('2d'),viewport,transform:[devicePixelRatio,0,0,devicePixelRatio,0,0]}).promise;if(ticket!==renderSerial)return;const wrapper=document.createElement('div');wrapper.className='pdf-page-wrap';wrapper.append(c,await selectablePdfLayer(p,viewport));if(ticket!==renderSerial)return;$('#page').replaceChildren(wrapper);}catch{if(ticket===renderSerial)$('#page').innerHTML='<p>此页读取失败，请重新打开文件。</p>';}}
else if(current.type==='image')$('#page').innerHTML=`<h1>${esc(current.name)}</h1><img src="${esc(current.url)}" alt="${esc(current.name)}">`;
else if(['audio','video'].includes(current.type))$('#page').innerHTML=`<h1>${esc(current.name)}</h1><div class="media-card"><${current.type} src="${esc(current.url)}" controls preload="metadata"></${current.type}></div>`;
else $('#page').innerHTML=`<h1>${esc(current.name)}</h1><div class="callout">文件已保存在知识库。此格式的编辑需文档引擎插件，可导出后在本机应用编辑。</div>`;
if(current.epub)saveReadingPosition(current.id,page).catch(()=>toast('阅读位置未能保存，请检查存储空间。'));
if(ticket===renderSerial)renderKnowledgeMarkup($('#page'),current,page);
}
let selectionTicket=0;
async function select(id){const ticket=++selectionTicket,d=docs.find(x=>x.id===id);if(!d)return;try{if(d.nativeLocation)await nativeFiles?.load(d);}catch(error){toast(error.message);return;}if(ticket!==selectionTicket)return;current=d;if(isCaptureNote(d))rememberKnowledgeDocument(id);page=d.page||1;edit=false;preview=false;$('#reading-space').scrollTop=0;closeMobile();render();}
function dialog(title,html){$('#dialog-title').textContent=title;$('#dialog-body').innerHTML=html;$('#dialog').showModal();}
async function save(target=current){
 if(!requireWorkspace())return;
 const d=target;if(saving.has(d.id))return;
 if(d.type!=='note'){toast('文件已保存在知识库');return;}
 const original=d.text||'';saving.add(d.id);if(d===current)$('#save-state').textContent='正在保存…';
 try{if(d.nativeLocation)await nativeFiles.requireAvailable();if(nativeFiles?.available)await nativeFiles.ensure(d);await withDocumentLock(d.id,async()=>{
  if(!requireWorkspace())return;
  const stored=await getRecord('documents',d.id);if(stored&&Number(stored.revision||0)!==Number(d.revision||0))throw Error('资料已被顾问或其他窗口修改，请先处理新版本；草稿仍保留。');
  let handle=handles.get(d.id);const nativeSave=!!d.nativeLocation&&nativeFiles.available;const text=handle||d.file||nativeSave?await portableText(original,media):original;
  if(nativeSave)await nativeFiles.save(d,text);
  if(!nativeSave&&!handle&&d.file&&!d.browserCopy){
   if(!window.showSaveFilePicker){toast('浏览器不支持直接保存，请导出文件保留修改。');return;}
   handle=await showSaveFilePicker({suggestedName:d.name});
   const version=await fingerprint(await handle.getFile());
   const result=await saveText(handle,text,version);handles.set(d.id,handle);d.name=handle.name;Object.assign(d,{file:result.file,version:result.version,modified:result.file.lastModified,size:result.file.size});
  }else if(handle){
   const result=await saveText(handle,text,d.version);Object.assign(d,{file:result.file,version:result.version,modified:result.file.lastModified,size:result.file.size});
  }
  const copy=d.browserCopy&&d.file&&!nativeSave?new File([text],d.name,{type:d.file.type}):null;
  const copyFields=copy?{file:copy,size:copy.size,modified:copy.lastModified,version:await fingerprint(copy)}:{};
  await persist({...d,...copyFields,text:original,saved:true,dirty:false,hasLocalEdits:false,conflict:false,welcome:false},{locked:true});
  Object.assign(d,copyFields);
  if(d.text===original){d.dirty=false;d.hasLocalEdits=false;d.conflict=false;}d.saved=true;d.welcome=false;d.baseText=original;
  if(d===current)await render();toast(handle?'已保存原文件':nativeSave?'已保存到知识库目录':'已保存到工作区');
 });}catch(error){if(error.name==='AbortError')return;if(error.code==='conflict'){d.conflict=true;try{d.pendingFile=await handles.get(d.id).getFile();}catch{}if(d===current)await render();}toast(error.code?error.message:userFacingError(error,'保存失败，修改仍在。请检查存储权限或导出文件。'));}
 finally{saving.delete(d.id);}
}
function shareDocuments(ids){
 const selected=ids.map(id=>docs.find(d=>d.id===id&&!d.deleted&&!d.nativeHidden)).filter(Boolean);
 return openShareDialog({prepare:()=>prepareKnowledgeFiles(selected,{load:d=>nativeFiles.load(d),serialize:d=>portableText(exportKnowledgeMarkdown(d),media)})});
}
async function download(d=current){
 try{const blob=d.type==='note'?new Blob([await portableText(exportKnowledgeMarkdown(d),media)],{type:'text/markdown;charset=utf-8'}):d.file;
 if(!blob){toast('没有可导出的文件。');return;}
 const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=d.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);toast('已请求下载当前文件');
 }catch{toast('导出失败，请确认笔记中的媒体仍可读取。');}
}
async function copyText(){try{await navigator.clipboard.writeText(current.text||current.name);toast('已复制文字');}catch{dialog('复制文字','<p class="dialog-note">浏览器未允许自动复制，请选择以下文字复制。</p><textarea id="copy-fallback" style="width:100%;height:180px">'+esc(current.text||current.name)+'</textarea>');$('#copy-fallback').select();}}
function insert(kind){if(!requireWorkspace())return;if(current.type!=='note'){toast('请先打开或新建笔记。');return;}if(['image','audio','video'].includes(kind)){mediaKind=kind;mediaTarget=current;$('#media-picker').accept=kind+'/*';$('#media-picker').click();return;}if(kind==='link'&&!edit){current.linkCards=!current.linkCards;render();return;}edit=true;render();if(kind==='undo'||kind==='redo')sourceEditor[kind]();else if(kind==='link')sourceEditor.insertLink();else sourceEditor.format(kind==='code'?'codeblock':kind);}
function draftChanged(text){current.text=text;current.dirty=true;current.hasLocalEdits=true;$('#save-state').textContent='未保存';renderOutline();if(preview)render();}
async function acceptMedia(file,target=current,kind=mediaKind){
 if(!file||target.type!=='note'||!requireWorkspace())return;
 if(!file.type.startsWith(kind+'/')){toast('请选择匹配的媒体文件。');return;}
 const id=crypto.randomUUID();
 try{await putRecord('media',{id,name:file.name,kind,file});}catch{toast('媒体保存失败，请检查存储空间后重试。');return;}
 if(!workspaceEnabled())return;
 media.set(id,{name:file.name,kind,url:URL.createObjectURL(file),file});
 target.text+='\n\n{{media:'+id+'}}\n';target.dirty=true;target.hasLocalEdits=true;
 if(current===target){edit=false;page=pageCount();await render();}toast('已插入'+file.name+'，媒体已保存在工作区。');
}
async function loadFile(file,handle){const ext=file.name.split('.').pop().toLowerCase();let type=knowledgeLanguage(file.name)||['tex','md','markdown','txt','c','cpp','h','hpp','py','js','ts','java','json','csv','log','rs','go'].includes(ext)?'note':ext==='epub'?'epub':ext==='pdf'?'pdf':file.type.startsWith('image/')?'image':file.type.startsWith('audio/')?'audio':file.type.startsWith('video/')?'video':'office';const d={id:crypto.randomUUID(),name:file.name,type,group:'已打开',saved:true,file,modified:file.lastModified,size:file.size};if(type==='epub')d.epub=await window.MindStellarKnowledgeFormats.parseEPUB(file);if(type==='note'){d.text=await file.text();d.baseText=d.text;d.version=await fingerprint(file);}if(type==='pdf'){if(!window.reviewPdf)throw Error('PDF 预览资源未加载，请使用本机预览链接重试。');try{d.pdf=await window.reviewPdf.getDocument({data:new Uint8Array(await file.arrayBuffer()),isEvalSupported:false,useSystemFonts:true}).promise;}catch(error){throw Error(error.name==='PasswordException'?'PDF 有密码保护，请先解密后打开。':'PDF 无法解析，请检查文件是否完整。');}}if(['image','audio','video'].includes(type))d.url=URL.createObjectURL(file);if(handle)handles.set(d.id,handle);return d;}
async function addFiles(items){if(!requireWorkspace())return;let success=0,first,errors=[];for(const item of items){try{const file=item.file||await item.handle.getFile();const d=await loadFile(file,item.handle);if(item.sourceUrl){d.sourceUrl=item.sourceUrl;d.group='在线资料';}if(!workspaceEnabled())break;docs.push(d);await persist(d);if(nativeFiles?.available)await nativeFiles.ensure(d);first??=d;success++;}catch(e){errors.push((item.file?.name||item.handle?.name||'文件')+'：'+e.message);}}if(nativeFiles?.available)await nativeFiles.refresh();if(first)await select(first.id);sidebar('files');closeMobile();renderTree();if(errors.length)dialog('部分文件未打开',`<p>已打开 ${success} 个文件。</p><ul>${errors.map(x=>'<li>'+esc(x)+'</li>').join('')}</ul>`);else toast('已打开 '+success+' 个文件。');}
async function openFiles(){if(!requireWorkspace())return;await nativeFiles.initialize();if(nativeFiles.available){nativeFiles.menu($('#drop-hint'));return;}if(window.showOpenFilePicker){try{const result=await showOpenFilePicker({multiple:true});await addFiles(result.map(handle=>({handle})));return;}catch(e){if(e.name==='AbortError')return;}}$('#file-picker').click();}
async function checkNativeSources(){if(nativeFiles?.available&&!nativeFiles.busy)try{await nativeFiles.refresh();}catch(error){toast(error.message);}}
async function checkSources(){if(!workspaceEnabled())return;await checkNativeSources();for(const [id,handle] of handles){if(polling.has(id)||saving.has(id))continue;const d=docs.find(x=>x.id===id);if(!d)continue;polling.add(id);try{const f=await handle.getFile();if(!workspaceEnabled())return;if(d.type==='note'?await fingerprint(f)!==d.version:(f.lastModified!==d.modified||f.size!==d.size)){if(d.dirty||d.hasLocalEdits){d.observedModified=f.lastModified;d.observedSize=f.size;d.conflict=true;d.pendingFile=f;if(d===current)$('#conflict').hidden=false;}else{const next=await loadFile(f);if(!workspaceEnabled()){next.pdf?.destroy();return;}if(d.dirty||d.hasLocalEdits||saving.has(id)){next.pdf?.destroy();d.conflict=true;d.pendingFile=f;if(d===current)$('#conflict').hidden=false;continue;}const previousPdf=d.pdf;Object.assign(d,next,{id});await persist(d);if(d===current)await render();previousPdf?.destroy();toast('已读取外部修改：'+d.name);}}}catch{if(!d.sourceError){d.sourceError=true;toast('来源暂不可访问，当前打开内容保留。');}}finally{polling.delete(id);}}}
let timer=setInterval(checkSources,2000);window.addEventListener('beforeunload',e=>{if(docs.some(d=>d.dirty)){e.preventDefault();e.returnValue='';}});
document.addEventListener('click',async e=>{const epubLink=e.target.closest('[data-epub-page]');if(epubLink){e.preventDefault();page=Number(epubLink.dataset.epubPage);await render();if(epubLink.dataset.epubAnchor)document.getElementById('epub-'+epubLink.dataset.epubAnchor)?.scrollIntoView({block:'start'});return;}const target=e.target.closest('button');if(!target)return;const a=target.dataset.action;if(target.dataset.doc){select(target.dataset.doc);return;}if(target.dataset.page){page=Number(target.dataset.page);edit=false;closeMobile();await render();if(target.dataset.anchor)document.getElementById(current.epub?'epub-'+target.dataset.anchor:target.dataset.anchor)?.scrollIntoView({block:'start'});return;}if(target.dataset.tool){insert(target.dataset.tool);return;}if(target.dataset.insert){insert(target.dataset.insert);return;}switch(a){case 'files':sidebar('files');break;case 'favorites':sidebar('favorites');break;case 'outline':sidebar('outline');break;case 'search':actionsUI.search();break;case 'online':actionsUI.online();break;case 'knowledge-settings':await hostSidebar.settings();break;case 'home':await hostSidebar.back();break;case 'sidebar':hostSidebar.toggle();break;case 'new':if(requireWorkspace())fileTree.newFolder();break;case 'open':await openFiles();break;case 'prev':page--;edit=false;render();break;case 'next':page++;edit=false;render();break;case 'read':edit=false;preview=false;render();break;case 'preview':if(current.type==='note'&&requireWorkspace()){edit=true;preview=true;render();}else toast('此文件支持阅读预览');break;case 'edit':if(!requireWorkspace())break;if(current.type==='note'){edit=true;preview=false;render();$('#editor').focus();}else dialog('此格式暂不支持编辑','<p>可导出原文件，在本机应用中编辑后重新打开。</p>');break;case 'save':await save();break;case 'export':download();break;case 'share':shareDocuments([current.id]);break;case 'copy':await copyText();break;case 'system-share':if(navigator.share){try{await navigator.share({title:current.name,text:current.text||current.name});toast('分享流程已返回，请以目标应用结果为准。');}catch(e){if(e.name!=='AbortError')toast('系统分享不可用，请复制文字或导出文件。');}}else toast('此浏览器不支持系统分享，请复制文字或导出文件。');break;case 'close-dialog':$('#dialog').close();break;case 'backup':backupUI.open();break;case 'compare-source':await compareSource();break;}});
document.querySelector('.side-tabs').addEventListener('keydown',e=>{if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)||!e.target.matches('[role=tab]'))return;e.preventDefault();const tabs=['files','outline','favorites'],at=tabs.indexOf(e.target.id.replace('-tab',''));const next=tabs[e.key==='Home'?0:e.key==='End'?2:(at+(e.key==='ArrowRight'?1:2))%3];sidebar(next);$('#'+next+'-tab').focus();});
$('#page-number').addEventListener('change',()=>{const n=Number($('#page-number').value);if(!Number.isInteger(n)||n<1||n>pageCount()){toast('请输入 1 到 '+pageCount()+' 的页码。');$('#page-number').value=page;return;}page=n;edit=false;render();});$('#file-picker').addEventListener('change',async e=>{await addFiles([...e.target.files].map(file=>({file})));e.target.value='';});$('#media-picker').addEventListener('change',async e=>{await acceptMedia(e.target.files[0],mediaTarget||current,mediaKind);e.target.value='';});
let dragDepth=0;document.addEventListener('dragenter',e=>{if([...e.dataTransfer.types].includes('Files')){e.preventDefault();dragDepth++;$('#drop-overlay').hidden=false;}});document.addEventListener('dragover',e=>{if([...e.dataTransfer.types].includes('Files')){e.preventDefault();e.dataTransfer.dropEffect='copy';}});document.addEventListener('dragleave',()=>{dragDepth=Math.max(0,dragDepth-1);if(!dragDepth)$('#drop-overlay').hidden=true;});document.addEventListener('drop',async e=>{if(![...e.dataTransfer.types].includes('Files'))return;e.preventDefault();dragDepth=0;$('#drop-overlay').hidden=true;const entries=[...e.dataTransfer.items].filter(x=>x.kind==='file').map(item=>({file:item.getAsFile(),promise:item.getAsFileSystemHandle?.()}));if(!entries.length){await addFiles([...e.dataTransfer.files].map(file=>({file})));return;}const items=[];for(const entry of entries){let handle;try{handle=await entry.promise;}catch{}if(entry.file||handle)items.push({file:entry.file,handle});}if(items.length){if(nativeFiles.available)await nativeFiles.importDropped(items).catch(()=>{});else await addFiles(items);}});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();save();}});
window.knowledgeWorkspace={chooseSkillDocument,createSkillDocument,ensureSkillDocument,docs,createNote:()=>newNote(),get ready(){return nativeFiles.initialize();},get nativeFiles(){return nativeFiles;},get fileTree(){return fileTree;},hostSidebar,select,addFiles,acceptMedia,checkSources,library,pause:()=>advisorUI?.pause(),get state(){return {current:current.id,page,preview,aiOpen:advisorUI?.open||false,aiInstalled:advisorUI?.installed||false,edit};}};
async function appendCapture(id,text){
 const d=docs.find(doc=>doc.id===id);
 if(!workspaceEnabled()||!isCaptureNote(d)||d.conflict||d.nativeMissing||saving.has(id))throw Error('当前文档暂时无法追加，请处理文件变更后重试。');
 if(d!==current)await select(id);
 if(current!==d||d.conflict)throw Error('文档已切换或发生变更，请重新选择。');
 edit=true;preview=false;await render();
 if(current!==d||!workspaceEnabled())throw Error('请重新打开目标文档后重试。');
 const next=d.text?d.text+'\n\n'+text:text;
 sourceEditor.setDocument(next,{resetHistory:false});
 sourceEditor.setSelection(next.length);
 draftChanged(next);rememberKnowledgeDocument(id);
 toast('已追加至“'+d.name+'”，可撤销或保存。');
 return {id,name:d.name,status:'draft'};
}
async function createCapture({name,parentId,file,text,url}){
 if(!workspaceEnabled())throw Error('请先启用知识库。');
 const metadata=fileTree.getMetadata();
 const folders=nativeFiles.available?nativeFiles.folders:metadata.folders;
 if(parentId&&!folders.some(f=>f.id===parentId))throw Error('文件夹已变更，请重新选择。');
 if(docs.some(d=>!d.nativeHidden&&!d.deleted&&!d.welcome&&d.name.toLocaleLowerCase()===name.toLocaleLowerCase()&&(d.nativeParentId??metadata.files[d.id]?.parentId??null)===parentId))throw Error('此文件夹已有同名文件，请选择其他文件夹或文件名。');
 const d=file?await loadFile(file):{id:crypto.randomUUID(),name,type:'note',text,baseText:text,saved:true};
 Object.assign(d,{name,group:'',parentId,sourceUrl:url,browserCopy:true});
 try{
  if(!workspaceEnabled())throw Error('请先启用知识库。');
  if(nativeFiles.available)await nativeFiles.importCapture(d,file||new File([text],name,{type:'text/markdown'}),parentId);
  else {await persist(d);if(!docs.some(row=>row.id===d.id))docs.push(d);}
 }catch(error){d.pdf?.destroy();if(d.url)URL.revokeObjectURL(d.url);throw error;}
 await select(d.id);sidebar('files');fileTree.reveal(d.id);closeMobile();
 toast('已保存到知识库：'+d.name);
 return {id:d.id,name:d.name,status:'saved'};
}
let capturing=false;
async function importBrowserCapture(payload){
 if(capturing)throw Error('请先完成当前的知识库导入。');
 if(!workspaceEnabled())throw Error('请先启用知识库。');
 if(!['selection','page','file'].includes(payload?.kind))throw Error('请选择网页、文字或下载文件。');
 if(payload.kind==='file'&&(!payload.file?.name||typeof payload.file.arrayBuffer!=='function'))throw Error('下载文件不可用，请重新下载。');
 const capture={...payload,title:String(payload.title||''),text:String(payload.text||'')};
 if(capture.kind!=='file')captureText(capture);
 capturing=true;
 try{
  await nativeFiles.initialize();
  if(capture.kind==='selection'&&edit&&isCaptureNote(current))return await appendCapture(current.id,captureText(capture));
  const folders=nativeFiles.available?nativeFiles.folders:fileTree.getMetadata().folders;
  return await chooseBrowserCapture(capture,{docs,folders:[{id:'',name:'知识库'},...folders.map(f=>({id:f.id,name:fileTree.getPath(f.id)}))],append:appendCapture,create:createCapture});
 }finally{capturing=false;}
}
window.knowledgeWorkspace.importBrowserCapture=importBrowserCapture;
window.MindStellarKnowledgeWorkspace=window.knowledgeWorkspace;
window.knowledgeWorkspace.locateSearchResult=async result=>{
 if(!workspaceEnabled())throw Error('知识库已停用，请先启用');
 if(current.dirty||current.hasLocalEdits)throw Error('请先保存当前知识库未保存的编辑');
 await syncWorkspaceRecords();const d=docs.find(d=>d.id===result.id&&!d.deleted&&!d.nativeHidden);if(!d)throw Error('资料已删除或无法访问，请刷新搜索');
 await select(d.id);if(current.id!==d.id)throw Error('原文件尚未就绪，请重新打开');
 page=Math.max(1,Number(result.documentPage)||1);edit=false;preview=false;await render();
 const host=$('#page'),term=String(result.query||'').trim(),tokens=term.split(/\s+/).filter(Boolean);let first;
 if(term){const walker=document.createTreeWalker(host,NodeFilter.SHOW_TEXT),nodes=[];while(walker.nextNode())if(!walker.currentNode.parentElement.closest('script,style,textarea'))nodes.push(walker.currentNode);
 for(const n of nodes){const lower=n.textContent.toLocaleLowerCase(),token=tokens.find(t=>lower.includes(t.toLocaleLowerCase()));if(!token)continue;const at=lower.indexOf(token.toLocaleLowerCase()),mark=document.createElement('mark');mark.textContent=n.textContent.slice(at,at+token.length);mark.style.cssText='background:var(--accent-soft,#edf3e9);outline:2px solid var(--accent,#668066);color:inherit';const fragment=document.createDocumentFragment();fragment.append(n.textContent.slice(0,at),mark,n.textContent.slice(at+token.length));n.replaceWith(fragment);first??=mark;}}
 (first||host).scrollIntoView({block:'center'});host.dataset.globalSearchDocument=d.id;return true;
};
async function readEvidence({signal}={}){
 const d=current,p=page;
 const assertReading=()=>{const state=getAppState(),ai=state?.settings?.plugins?.['ai-advisor'];if(signal?.aborted||!workspaceEnabled()||ai?.status!=='installed'||!ai.enabled||state.aiAdvisor?.config?.permissions?.plugins!==true)throw new DOMException('Cancelled','AbortError');};
 assertReading();
 if(d.type==='note'){const part=sections(d).items[p-1],evidence={docId:d.id,name:d.name,dirty:!!d.dirty,text:part.source,location:'第 '+p+' 节 · '+part.title+(d.dirty?'（未保存草稿）':''),page:p,version:d.version||''};await ensureStored(d);assertReading();return evidence;}
 if(d.epub){const c=d.epub.chapters[p-1];return {docId:d.id,name:d.name,text:c.text,location:c.title,page:p,version:String(d.revision||0)};}
 if(d.pdf){const pdf=d.pdf,base={docId:d.id,name:d.name,location:'第 '+p+' 页',page:p,version:d.modified+':'+d.size},pdfPage=await pdf.getPage(p);assertReading();const content=await pdfPage.getTextContent();assertReading();return {...base,text:content.items.map(x=>x.str+(x.hasEOL?'\n':' ')).join('')};}
 return {docId:d.id,name:d.name,location:'当前文件',page:p,text:'',version:String(d.revision||0)};
}
async function renderProposals(){await renderKnowledgeProposals($('#knowledge-document-proposals'),{docId:current.id,onApply:async p=>{const d=docs.find(d=>d.id===p.docId);if(!workspaceEnabled())throw Error('知识库已停用，请先重新启用');if(!d||saving.has(d.id)||!proposalMatches(d,p.before))throw Error('当前草稿已变化，请重新生成建议');Object.assign(d,p.after,{dirty:true,hasLocalEdits:true});current=d;edit=true;preview=false;await render();return true;}});}
window.addEventListener('knowledge-proposals-changed',()=>void renderProposals());window.addEventListener('storage',e=>{if(e.key===scopedKnowledgeKey('knowledge-proposals-changed'))void renderProposals();});
window.addEventListener('knowledge-export-annotations',e=>{const d=docs.find(d=>d.id===e.detail?.docId);if(!d)return;const text=exportKnowledgeMarkdown({...d,text:d.text||'# '+d.name+'\n'}),url=URL.createObjectURL(new Blob([text],{type:'text/markdown;charset=utf-8'})),a=document.createElement('a');a.href=url;a.download=d.name.replace(/\.[^.]+$/,'')+'-批注.md';a.click();setTimeout(()=>URL.revokeObjectURL(url),15000);});
window.addEventListener('knowledge-open-result',async e=>{const view=e.detail;if(!view?.docId)return;await syncWorkspaceRecords();select(view.docId);if(view.page)page=view.page;await render();if(view.annotationId)document.querySelector('[data-annotation-id="'+CSS.escape(view.annotationId)+'"]')?.scrollIntoView({block:'center'});});
// Shared workspace picker: use the same file-tree metadata, names and creation path.
function skillDocumentDialog({create=false,rows=[]}={}){return new Promise(resolve=>{
 const owner=window.parent!==window?window.parent.document:document,box=owner.createElement('dialog');box.className='skill-knowledge-dialog';box.setAttribute('aria-label',create?'新建资料并关联':'选择已有资料');box.style.cssText='position:fixed;inset:auto;left:50%;top:50%;transform:translate(-50%,-50%);margin:0;width:min(440px,calc(100vw - 32px));max-height:80dvh;box-sizing:border-box;padding:20px;border:1px solid var(--border);border-radius:16px;background:var(--bg-card,#fff);color:var(--text-primary,#222)';
 const heading=owner.createElement('h3');heading.textContent=create?'新建资料并关联':'选择已有资料';box.append(heading);
 const field=(text,control)=>{const label=owner.createElement('label');label.textContent=text;label.style.cssText='display:grid;gap:8px;margin:16px 0';control.style.cssText='width:100%;min-width:0;box-sizing:border-box;padding:10px;border:1px solid var(--border);border-radius:8px;background:var(--bg-input,var(--bg-card,#fff));color:inherit';label.append(control);box.append(label);};
 const name=owner.createElement('input');name.maxLength=180;name.value='未命名笔记.md';name.setAttribute('aria-label','文件名');
 const select=owner.createElement('select');select.setAttribute('aria-label',create?'存储位置':'资料');
 for(const row of rows){const option=owner.createElement('option');option.value=row.id;option.textContent=row.name;select.append(option);}
 if(create)field('文件名',name);field(create?'存储位置':'资料',select);
 const error=owner.createElement('p');error.setAttribute('role','alert');box.append(error);
 const actions=owner.createElement('div');actions.style.cssText='display:flex;gap:12px;justify-content:flex-end';
 const button=(label,glyph,action)=>{const b=owner.createElement('button');b.type='button';b.title=label;b.setAttribute('aria-label',label);b.style.cssText='display:inline-flex;align-items:center;gap:6px;padding:8px 12px;border:1px solid var(--border);border-radius:8px;background:var(--bg-card,#fff);color:inherit';b.innerHTML=experienceIcon(glyph);b.querySelector('svg').style.cssText='width:18px;height:18px';b.append(owner.createTextNode(label));b.onclick=action;actions.append(b);return b;};
 button('取消','close',()=>box.close());button(create?'新建':'关联',create?'plus':'check',()=>{const value=name.value.trim();if(create&&(!value||/[<>:"/\\|?*\x00-\x1f]/.test(value)||/[. ]$/.test(value))){error.textContent='请输入有效文件名。';return;}if(!rows.length){error.textContent='暂无资料，请先新建或导入。';return;}if(create){const filename=value.includes('.')?value:value+'.md',metadata=fileTree.getMetadata();if(docs.some(d=>!d.deleted&&!d.nativeHidden&&d.name.toLocaleLowerCase()===filename.toLocaleLowerCase()&&(d.nativeParentId??metadata.files?.[d.id]?.parentId??'')===select.value)){error.textContent='此位置已有同名资料，请换一个名称。';return;}}resolve(create?{name:value,parentId:select.value||null}:select.value);box.close();});
 box.append(actions);owner.body.append(box);box.addEventListener('close',()=>{resolve(null);box.remove();},{once:true});box.showModal();
 });}
async function chooseSkillDocument(){if(!requireWorkspace())return;await nativeFiles.initialize();return skillDocumentDialog({rows:await library.list()});}
const skillCreationLocations=new Map();
async function createSkillDocument(){
 if(!requireWorkspace())return;await nativeFiles.initialize();const folders=nativeFiles.available?nativeFiles.folders:fileTree.getMetadata().folders;
 const choice=await skillDocumentDialog({create:true,rows:[{id:'',name:'知识库'},...(folders||[]).map(f=>({id:f.id,name:fileTree.getPath(f.id)}))]});if(!choice)return;if(!requireWorkspace())return;
 let d;
 try{
  d=await newNote(choice.parentId,choice.name);
  skillCreationLocations.set(d.id,choice.parentId);
  await ensureSkillDocument(d.id);
  return {id:d.id};
 }catch(error){
  const id=d?.id||error.documentId;
  if(id){
   skillCreationLocations.set(id,choice.parentId);
   error.documentId=id;
   // Retain a browser document even if rendering or placement failed after creation.
   // A native document already has its physical file; never create that file again.
   const retained=docs.find(row=>row.id===id);
   if(retained)try{await ensureStored(retained);}catch{error.recoveryRequiresCurrentPage=!retained.nativeLocation;}
  }
  throw error;
 }
}
async function ensureSkillDocument(id){if(!requireWorkspace())throw Error('请先启用知识库。');const d=docs.find(row=>row.id===id);if(!d)throw Error('资料不存在，请重新选择。');await ensureStored(d);if(skillCreationLocations.has(id))fileTree.placeFile(id,skillCreationLocations.get(id));const result={id:d.id,revision:(await library.get(d.id)).revision};skillCreationLocations.delete(id);return result;}
async function ensureStored(d){if(!await getRecord('documents',d.id)){await persist({...d,text:d.baseText||'',dirty:false,hasLocalEdits:false});}}
sourceEditor=initializeKnowledgeSourceEditor({textarea:$('#editor'),onChange:draftChanged,onOpenMedia:id=>dialog('媒体',mediaHtml(id)),onHistoryChange({canUndo,canRedo}){document.querySelector('[data-tool=undo]').disabled=!canUndo;document.querySelector('[data-tool=redo]').disabled=!canRedo;}});
nativeFiles=initializeNativeKnowledgeFiles({docs,current:()=>current,tree:()=>fileTree,persist,loadFile,render,select,toast,media,handles,isSaving:id=>saving.has(id),canEdit:workspaceEnabled});
const chooseNativeRoot=()=>nativeFiles.chooseRoot().catch(()=>null);
const createNativeFolder=folder=>nativeFiles.available?nativeFiles.createFolder(folder):undefined;
const renameNativeFolder=(id,name)=>nativeFiles.available?nativeFiles.rename(id,name):undefined;
const openNativeNode=id=>nativeFiles.open(id).catch(()=>{});
const revealNativeNode=id=>nativeFiles.open(id,true).catch(()=>{});
async function newNote(parentId=null,name='未命名笔记.md'){if(!requireWorkspace())return;await nativeFiles.initialize();if(!name.includes('.'))name+='.md';let d=await nativeFiles.createNote(name,parentId);if(!d){d={id:crypto.randomUUID(),name,type:'note',text:'',baseText:'',dirty:true};docs.push(d);}current=d;edit=true;preview=false;try{await render();return d;}catch(error){error.documentId=d.id;throw error;}}
async function renameDocument(id,name){if(!requireWorkspace())return;const d=docs.find(x=>x.id===id);if(!d||!name||d.name===name)return;if(nativeFiles.available){await nativeFiles.rename(id,name);}else{await ensureStored(d);const stored=await getRecord('documents',id);await persist({...stored,name});d.name=name;}await render();}
async function saveAs(id){const d=docs.find(x=>x.id===id);if(!d)return;try{if(!window.showSaveFilePicker){await download(d);return;}const handle=await showSaveFilePicker({suggestedName:d.name});const blob=d.type==='note'?new Blob([await portableText(d.text||'',media)],{type:'text/plain;charset=utf-8'}):d.file;if(!blob)throw Error('没有可保存的文件');const writer=await handle.createWritable();await writer.write(blob);await writer.close();toast('已另存为 '+handle.name);}catch(e){if(e.name!=='AbortError')toast('另存失败，请检查文件权限后重试');}}
function formatDescription(d){const labels={fontFamily:'字体',fontSize:'字号',align:'对齐',lineHeight:'行距',bold:'粗体',italic:'斜体'},values={default:'默认',serif:'衬线',mono:'等宽',left:'左',center:'居中',right:'右',justify:'两端',true:'是',false:'否'};const describe=style=>Object.entries(style||{}).filter(([key])=>labels[key]).map(([key,value])=>labels[key]+'：'+(values[value]??value)).join('，')||'默认格式';return describe(d.formatting)+(d.paragraphFormats?.length?'\n'+d.paragraphFormats.map(p=>'选段“'+p.quote+'”：'+describe(p)).join('\n'):'');}
async function compareSource(){const d=current,pendingRecord=d.pendingRecord,pendingFile=pendingRecord?null:d.pendingFile,pendingNative=pendingRecord||pendingFile?null:d.pendingNative;let incoming=pendingRecord?.text??pendingNative?.text;if(incoming===undefined&&pendingFile)incoming=await pendingFile.text();if(incoming===undefined)return toast('请重新检查来源文件');dialog('外部修改', '<div class="knowledge-source-diff"><section><h3>当前草稿</h3>'+(pendingRecord?'<p>'+esc(d.name)+'</p><pre>'+esc(formatDescription(d))+'</pre>':'')+'<pre>'+esc(d.text||'')+'</pre></section><section><h3>外部版本</h3>'+(pendingRecord?'<p>'+esc(pendingRecord.name)+'</p><pre>'+esc(formatDescription(pendingRecord))+'</pre>':'')+'<pre>'+esc(incoming)+'</pre></section></div><div class="knowledge-dialog-actions"><button class="dialog-button" id="accept-source">'+icon('check')+'应用到草稿</button><button class="dialog-button" data-action="close-dialog">'+icon('close')+'关闭</button></div>');$('#accept-source').onclick=async()=>{if(pendingRecord){d.revision=pendingRecord.revision;d.baseText=pendingRecord.text||'';d.baseState=proposalSnapshot(pendingRecord);d.name=pendingRecord.name;d.formatting=pendingRecord.formatting;d.paragraphFormats=pendingRecord.paragraphFormats;d.annotations=pendingRecord.annotations;for(const key of ['nativePath','nativeRoot','nativeFingerprint','nativePending','nativeLocation','nativeParentId','nativeHidden','nativeLoaded','nativeStamp'])d[key]=pendingRecord[key];}if(pendingFile)d.version=await fingerprint(pendingFile);if(pendingNative)d.nativeFingerprint=pendingNative.fingerprint;d.text=incoming;d.dirty=true;d.hasLocalEdits=true;d.pendingRecord=null;if(pendingFile)d.pendingFile=null;if(pendingNative)d.pendingNative=null;d.conflict=!!(d.pendingFile||d.pendingNative);$('#dialog').close();edit=true;await render();};}
fileTree=initializeKnowledgeFileTree({host:$('#file-tree'),externalNavigation:true,canEdit:workspaceEnabled,onViewChange:view=>{if(lastSidebar==='outline')return;lastSidebar=view;$('#files-tab').setAttribute('aria-selected',view==='files');$('#favorites-tab').setAttribute('aria-selected',view==='favorites');},getFolders:()=>nativeFiles.available?nativeFiles.folders:undefined,getDocs:()=>docs.filter(d=>!d.deleted&&!d.nativeHidden&&!(nativeFiles.available&&d.welcome)),getCurrentId:()=>current.id,resolvePath:id=>nativeFiles.actualPath(id),toast,onSelect:select,onOpen:openNativeNode,onReveal:revealNativeNode,onChooseRoot:chooseNativeRoot,onCreateFolder:createNativeFolder,onRenameFolder:renameNativeFolder,onCreateFile:newNote,onRename:renameDocument,onSave:id=>save(docs.find(d=>d.id===id)),onSaveAs:saveAs,onRefresh:async id=>{if(nativeFiles.available)await nativeFiles.refresh({force:true});await checkSources();if(current.id===id)await render();},onMove:(ids,parentId)=>nativeFiles.available?nativeFiles.move(ids,parentId):true,onDelete:async ids=>{if(nativeFiles.available){await nativeFiles.remove(ids);if(current.nativeHidden){const next=docs.find(d=>!d.deleted&&!d.nativeHidden&&!d.welcome);if(next)await select(next.id);else{current={id:crypto.randomUUID(),name:'未命名笔记.md',type:'note',text:'',welcome:true};docs.push(current);edit=false;await render();}}return;}for(const id of ids){await ensureStored(docs.find(d=>d.id===id));const d=docs.find(d=>d.id===id);await library.remove(id,d.revision||0);d.deleted=true;d.dirty=false;d.hasLocalEdits=false;}await syncWorkspaceRecords();},onShare:shareDocuments,onReference:async ids=>{for(const id of ids){await ensureStored(docs.find(d=>d.id===id));advisorUI.addReference(await library.reference(id));}}});

$('#doc-name').ondblclick=()=>{sidebar('files');fileTree.reveal(current.id);fileTree.rename(current.id);};
advisorUI=initializeKnowledgeComposer({getState:getAppState,commitAppState,getDocId:()=>current.id,readEvidence,toast,library});
layout=initializeKnowledgeLayout();
let refreshingRecords=false,refreshQueued=false;
async function syncWorkspaceRecords(){
 if(refreshingRecords){refreshQueued=true;return;}refreshingRecords=true;
 try{let visibleChanged=false;
  const storedMedia=await listRecords('media');
  const mediaIds=new Set(storedMedia.map(m=>m.id));
  for(const item of storedMedia){
   const previous=media.get(item.id);
   if(previous&&previous.knowledgeRemoteStamp===item.knowledgeRemoteStamp)continue;
   if(previous?.url)URL.revokeObjectURL(previous.url);
   media.set(item.id,{...item,url:URL.createObjectURL(item.file)});visibleChanged=true;
  }
  for(const [id,item] of media)if(!mediaIds.has(id)){URL.revokeObjectURL(item.url);media.delete(id);visibleChanged=true;}
  for(const record of await listRecords('documents')){
  const existing=docs.find(d=>d.id===record.id);if(existing&&Number(existing.revision||0)===Number(record.revision||0))continue;
  if(existing&&(existing.dirty||existing.hasLocalEdits)&&!record.deleted&&(record.text||'')===(existing.baseText||'')){
   const base=existing.baseState||proposalSnapshot({...existing,text:existing.baseText||''}),incoming=proposalSnapshot(record),live=proposalSnapshot(existing),fields=['name','formatting','paragraphFormats'],same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
   const conflict=fields.some(key=>!same(incoming[key],base[key])&&!same(live[key],base[key])&&!same(live[key],incoming[key]));
   if(!conflict){for(const key of fields)if(!same(incoming[key],base[key]))existing[key]=incoming[key];existing.annotations=record.annotations;for(const key of ['nativePath','nativeRoot','nativeFingerprint','nativePending','nativeLocation','nativeParentId','nativeHidden','nativeLoaded','nativeStamp'])existing[key]=record[key];existing.revision=record.revision;existing.baseState=incoming;if(existing===current)await render();continue;}
  }
  if(existing&&(existing.dirty||existing.hasLocalEdits||saving.has(existing.id))){existing.pendingRecord=record;existing.conflict=true;if(existing===current)$('#conflict').hidden=false;continue;}
  if(record.deleted){if(existing){existing.deleted=true;existing.managementRemoved=record.managementRemoved;existing.originalDeleted=record.originalDeleted;existing.revision=record.revision;visibleChanged=true;}else if(record.managementRemoved)docs.push({...record});continue;}
  const {handle,...d}=record;let runtime={};if(d.file&&d.type!=='note')try{runtime=await loadFile(d.file);}catch{runtime={};}
  if(handle)handles.set(d.id,handle);else if(d.knowledgeRemoteStamp)handles.delete(d.id);
  if(existing){existing.pdf?.destroy();if(existing.url)URL.revokeObjectURL(existing.url);Object.assign(existing,runtime,d,{baseText:d.text||'',baseState:proposalSnapshot(d)});}else docs.push({...runtime,...d});visibleChanged=true;
 }
 if(current.deleted){const next=docs.find(d=>!d.deleted);if(next)current=next;else{current={id:crypto.randomUUID(),name:'未命名笔记.md',type:'note',group:'我的笔记',text:'# 未命名笔记\n\n## 开始记录\n',welcome:true};docs.push(current);}page=1;edit=false;}
 if(visibleChanged){renderTree();if(!current.dirty)await render();}
 }catch(error){toast(userFacingError(error,'资料同步失败，请重新打开工作区。'));}finally{refreshingRecords=false;if(refreshQueued){refreshQueued=false;void syncWorkspaceRecords();}}
}
window.addEventListener('mindstellar-knowledge-changed',syncWorkspaceRecords);
window.addEventListener('storage',e=>{if(e.key===changedKey)syncWorkspaceRecords();});
actionsUI=initializeKnowledgeActions({getMedia:()=>media,getDocs:()=>docs.filter(d=>!d.nativeHidden),getCurrent:()=>current,select,toast,transport,
 async locate(id,at,length){const d=docs.find(x=>x.id===id);if(!d)return;current=d;page=1;edit=d.type==='note';preview=false;await render();if(edit){sourceEditor.setSelection(at,at+length);$('#editor').focus();$('#editor').scrollTop=Math.max(0,(d.text.slice(0,at).split('\n').length-3)*24);sourceEditor.refresh();}},
 canEdit:()=>workspaceEnabled()&&current.type==='note',canReference:()=>knowledgeAgentEnabled(getAppState()),advisorName:()=>getAppState()?.aiAdvisor?.config?.advisorName||'AI 顾问',
 async replaceText(id,text){const d=docs.find(d=>d.id===id);if(!d||d.type!=='note'||!requireWorkspace())return;d.text=text;d.dirty=true;d.hasLocalEdits=true;if(current===d){edit=true;await render();}},
 async findText(term,index){const d=current;if(d.type!=='note'){toast('当前支持笔记查找与替换；PDF可选择文字引用。');return {count:0,index:0};}const parts=sections(d).items,matches=[];for(let i=0;i<parts.length;i++){let at=-1;while((at=parts[i].body.indexOf(term,at+1))>=0)matches.push({page:i+1,at});}if(!matches.length)return {count:0,index:0};const selected=index%matches.length;page=matches[selected].page;edit=false;await render();const walker=document.createTreeWalker($('#page'),NodeFilter.SHOW_TEXT),nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);for(const node of nodes){if(!node.textContent.includes(term))continue;const fragment=document.createDocumentFragment(),pieces=node.textContent.split(term);pieces.forEach((part,i)=>{if(i){const mark=document.createElement('mark');mark.textContent=term;fragment.append(mark);}fragment.append(document.createTextNode(part));});node.replaceWith(fragment);}$('#page mark')?.scrollIntoView({block:'center'});return {count:matches.length,index:selected};},
 async referenceFile(id){if(!knowledgeAgentEnabled(getAppState()))return;const d=docs.find(d=>d.id===id);if(d?.type==='note')await ensureStored(d);advisorUI.addReference(await library.reference(id));},
 async referenceSelection(selected){if(!knowledgeAgentEnabled(getAppState())||selected.id!==current.id)return;const d=current,p=page;if(d.type==='note')await ensureStored(d);const reference=d.dirty?{kind:'knowledge-quote',docId:d.id,sourceId:d.id,id:crypto.randomUUID(),name:d.name,label:d.name+' · 选段',snapshot:{docId:d.id,name:d.name,text:selected.text,page:p,location:'未保存草稿 · 第 '+p+' 节',revision:d.revision||0,createdAt:new Date().toISOString()}}:await library.reference(d.id,{text:selected.text,page:p});advisorUI.addReference(reference);},
 async importOnline(file,sourceUrl){if(!requireWorkspace())throw Error('知识库已停用');await addFiles([{file,sourceUrl}]);}
});
backupUI=initializeKnowledgeBackup({enabled:workspaceEnabled,toast,
 async snapshot(){
  if(nativeFiles.available)for(const d of docs.filter(d=>d.nativeLocation&&!d.nativeHidden&&!d.deleted&&d.type!=='note'))await nativeFiles.load(d);
  const stored=await snapshotRecords();
  // Capture live drafts together, before asynchronous binary encoding starts.
  const documents=new Map(stored.documents.map(d=>[d.id,d])),allMedia=new Map(stored.media.map(m=>[m.id,m]));
  for(const d of docs){const {pdf,epub,url,pendingFile,pendingNative,...record}=d;documents.set(d.id,{...record});}
  for(const [id,m] of media)allMedia.set(id,{id,name:m.name,kind:m.kind,file:m.file});
  stored.documents=[...documents.values()];stored.media=[...allMedia.values()];
  return stored;
 },
 async restore(archive){
  if(!requireWorkspace())throw Error('知识库已停用');
  const records=prepareKnowledgeRestore(archive),loaded=[],mediaLoaded=[];
  try{
   for(const d of records.documents){const runtime=d.file&&d.type!=='note'?await loadFile(d.file):{};loaded.push({...runtime,...d});}
   for(const m of records.media)mediaLoaded.push({...m,url:URL.createObjectURL(m.file)});
   if(!workspaceEnabled())throw Error('知识库已停用');
   await importRecords(records);
  }catch(error){for(const d of loaded){d.pdf?.destroy();if(d.url)URL.revokeObjectURL(d.url);}for(const m of mediaLoaded)URL.revokeObjectURL(m.url);throw error;}
  for(const m of mediaLoaded)media.set(m.id,m);docs.push(...loaded);renderTree();
  return loaded.length;
 }
});
function syncLifecycle(){
 const enabled=workspaceEnabled();actionsUI?.sync();$('#workspace-paused').hidden=enabled;$('#editor').readOnly=!enabled;
 document.querySelectorAll('[data-tool],[data-action=new],[data-action=open],[data-action=edit],[data-action=save],[data-action=compare-source]').forEach(button=>button.disabled=!enabled);
 if(enabled){document.querySelector('[data-tool=undo]').disabled=!sourceEditor.canUndo;document.querySelector('[data-tool=redo]').disabled=!sourceEditor.canRedo;}advisorUI.refreshAccess();backupUI?.sync();
}
window.addEventListener('storage',e=>{if(observesStorage(e.key))syncLifecycle();});
let lifecycleTimer=setInterval(syncLifecycle,1000);window.addEventListener('pagehide',e=>{clearInterval(timer);clearInterval(lifecycleTimer);if(e.persisted)advisorUI.pause();else advisorUI.dispose();});window.addEventListener('pageshow',e=>{if(e.persisted){clearInterval(timer);clearInterval(lifecycleTimer);timer=setInterval(checkSources,2000);lifecycleTimer=setInterval(syncLifecycle,1000);syncLifecycle();advisorUI.refreshDocument();checkSources();}});
syncLifecycle();await render();await nativeFiles.initialize();window.dispatchEvent(new Event('knowledge-workspace-ready'));
})();


