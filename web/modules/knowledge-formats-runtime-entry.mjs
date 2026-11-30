import hljs from 'highlight.js/lib/common';
import katex from 'katex';
import DOMPurify from 'dompurify';
import JSZip from 'jszip';
import {escapeKnowledgeHTML as esc,parseKnowledgeCSV} from './knowledge-formats.mjs';
export function highlight(code,language){const lang=({py:'python','c++':'cpp',js:'javascript',ts:'typescript'})[language]||language;return lang&&hljs.getLanguage(lang)?hljs.highlight(code,{language:lang,ignoreIllegals:true}).value:esc(code);}
export function math(text,displayMode=false){return katex.renderToString(text,{displayMode,throwOnError:false,trust:false,strict:'ignore',maxExpand:500,maxSize:20,output:'htmlAndMathml'});}
export function inline(text,{linkCards=false}={}){
 let output='',plain='';const flush=()=>{output+=esc(plain).replace(/\*\*(.+?)\*\*/g,'<strong>$1</strong>').replace(/\*([^*]+)\*/g,'<em>$1</em>');plain='';};
 const safeURL=value=>{try{const u=new URL(value);return !/[\u0000-\u0020\u007f]/.test(value)&&['http:','https:','mailto:'].includes(u.protocol);}catch{return false;}};
 const anchor=(label,url)=>'<a href="'+esc(url)+'" target="_blank" rel="noopener noreferrer"'+(linkCards?' class="knowledge-link-card"':'')+'>'+esc(label)+(linkCards&&label!==url?'<small>'+esc(url)+'</small>':'')+'</a>';
 for(let i=0;i<text.length;){
  const link=text.slice(i).match(/^\[([^\]\n]+)\]\(([^\s)]+)\)/);
  if(link&&safeURL(link[2])){flush();output+=anchor(link[1],link[2]);i+=link[0].length;continue;}
  const auto=text.slice(i).match(/^(?:https?:\/\/|mailto:)[^\s<>"'\[\]{}]+/);
  if(auto){const url=auto[0].replace(/[.,;!?）。，；！？」]+$/g,'').replace(/\)+$/g,tail=>{const opens=(auto[0].match(/\(/g)||[]).length,closes=(auto[0].match(/\)/g)||[]).length;return tail.slice(0,Math.max(0,tail.length-Math.max(0,closes-opens)));});if(safeURL(url)){flush();output+=anchor(url,url);i+=url.length;continue;}}
if(text[i]==='\\'&&text[i+1]==='$'){plain+='$';i+=2;continue;}
  if(text[i]==='`'){const end=text.indexOf('`',i+1);if(end>=0){flush();output+='<code>'+esc(text.slice(i+1,end))+'</code>';i=end+1;continue;}}
  const opening=text.startsWith('\\(',i)?'\\(':text[i]==='$'&&text[i+1]!=='$'?'$':null;
  if(opening){const closing=opening==='$'?'$':'\\)',start=i+opening.length;let end=text.indexOf(closing,start);while(end>0&&text[end-1]==='\\')end=text.indexOf(closing,end+closing.length);const content=end>=0?text.slice(start,end):'';if(content&&(!/^\s|\s$/.test(content))&&(opening!=='$'||!/^\d[\d.,]*$/.test(content))){flush();output+=math(content);i=end+closing.length;continue;}}
  plain+=text[i++];
 }flush();return output;
}
export function csvHTML(text){const rows=parseKnowledgeCSV(text);if(!rows.length)return '<p>空 CSV 文件</p>';return '<div class="knowledge-csv" tabindex="0" aria-label="CSV 表格"><table>'+rows.map((row,i)=>'<tr>'+row.map(c=>'<'+(i?'td':'th')+'>'+esc(c)+'</'+(i?'td':'th')+'>').join('')+'</tr>').join('')+'</table></div>';}
const xml=(source)=>{if(/<!ENTITY|<!DOCTYPE[^>]*\[/i.test(source))throw Error('EPUB 含有不支持的实体声明，请重新导出。');source=source.replace(/<!DOCTYPE[^>]*>/gi,'').replace(/&(nbsp|copy|reg|mdash|ndash|hellip|lsquo|rsquo|ldquo|rdquo);/g,(_,key)=>'&#'+({nbsp:160,copy:169,reg:174,mdash:8212,ndash:8211,hellip:8230,lsquo:8216,rsquo:8217,ldquo:8220,rdquo:8221}[key])+';');const d=new DOMParser().parseFromString(source,'application/xml');if(d.querySelector('parsererror'))throw Error('EPUB 结构损坏，请重新导出。');return d;};
const elements=(root,name)=>root.getElementsByTagNameNS('*',name);
function resolvePath(base,href){if(!href||/^[a-z][a-z\d+.-]*:|^\/|\\/i.test(href))return null;let raw;try{raw=decodeURIComponent(href.split('#')[0].split('?')[0]);}catch{return null;}if(/\\|^\/|\x00/.test(raw))return null;const parts=base.split('/').slice(0,-1);for(const p of raw.split('/')){if(p==='..'){if(!parts.length)return null;parts.pop();}else if(p&&p!=='.')parts.push(p);}return parts.join('/');}
export async function parseEPUB(file){
 if(file.size>30*1024*1024)throw Error('EPUB 超过 30 MiB，请拆分后打开。');let zip;try{zip=await JSZip.loadAsync(await file.arrayBuffer());}catch{throw Error('EPUB 无法解压，请检查文件是否完整或已加密。');}
 const files=Object.values(zip.files);if(files.length>3000||files.reduce((n,f)=>n+(f._data?.uncompressedSize||0),0)>60*1024*1024)throw Error('EPUB 解压内容过大，请拆分后打开。');
 if(zip.file('META-INF/encryption.xml'))throw Error('EPUB 包含加密内容，请先导出未加密版本。');
 async function read(path){const f=zip.file(path);if(!f)throw Error('EPUB 缺少章节或索引，请重新导出。');return f.async('string');}
 const container=xml(await read('META-INF/container.xml')),opf=elements(container,'rootfile')[0]?.getAttribute('full-path');if(!opf||resolvePath('',opf)!==opf)throw Error('EPUB 索引路径无效。');
 const pkg=xml(await read(opf)),items=new Map([...elements(pkg,'item')].map(el=>[el.getAttribute('id'),{path:resolvePath(opf,el.getAttribute('href')),type:el.getAttribute('media-type'),properties:el.getAttribute('properties')||''}]));
 const spine=[...elements(pkg,'itemref')].map(el=>items.get(el.getAttribute('idref')));if(!spine.length||spine.some(item=>!item?.path||!['application/xhtml+xml','text/html'].includes(item.type)))throw Error('EPUB 缺少可阅读的章节。');
 const chapters=[],assets=new Map();
 async function imageData(path){if(assets.has(path))return assets.get(path);const item=[...items.values()].find(i=>i.path===path),entry=zip.file(path);if(!entry||!['image/png','image/jpeg','image/gif','image/webp'].includes(item?.type))return null;const data='data:'+item.type+';base64,'+await entry.async('base64');assets.set(path,data);return data;}
 for(const item of spine){let source=await read(item.path);if(item.type==='application/xhtml+xml'){const chapter=xml(source);if(!chapter.documentElement.getAttribute('xmlns'))chapter.documentElement.setAttribute('xmlns','http://www.w3.org/1999/xhtml');source=new XMLSerializer().serializeToString(chapter.documentElement);}const fragment=DOMPurify.sanitize(source,{PARSER_MEDIA_TYPE:item.type==='application/xhtml+xml'?'application/xhtml+xml':'text/html',RETURN_DOM_FRAGMENT:true,FORBID_TAGS:['style','script','iframe','object','embed','form','input','button','link','meta','audio','video','source','svg','math'],FORBID_ATTR:['style','srcset','background','poster'],ALLOW_DATA_ATTR:false});
  for(const el of fragment.querySelectorAll('[id]'))el.id='epub-'+el.id;
  for(const el of fragment.querySelectorAll('[name]'))el.removeAttribute('name');
  for(const el of fragment.querySelectorAll('[src]')){const path=resolvePath(item.path,el.getAttribute('src'));el.removeAttribute('src');if(el.localName.toLowerCase()==='img'&&path){const data=await imageData(path);if(data)el.setAttribute('src',data);}}
  for(const a of fragment.querySelectorAll('a')){const href=a.getAttribute('href')||'',path=href.startsWith('#')?item.path:resolvePath(item.path,href);a.removeAttribute('href');a.removeAttribute('target');const index=spine.findIndex(i=>i.path===path);if(index>=0){a.setAttribute('href','#');a.dataset.epubPage=String(index+1);const anchor=href.split('#')[1];if(anchor)a.dataset.epubAnchor=anchor;}}
  const wrapper=document.createElement('div');wrapper.append(fragment);const title=wrapper.querySelector('h1,h2,h3')?.textContent?.trim()||'第 '+(chapters.length+1)+' 章';const copy=wrapper.cloneNode(true);for(const el of copy.querySelectorAll('p,h1,h2,h3,h4,li,br,tr'))el.append(document.createTextNode('\n'));const text=copy.textContent;chapters.push({title,html:wrapper.innerHTML,text,path:item.path,page:chapters.length+1});
 }
 let toc=[];const nav=[...items.values()].find(i=>i.properties.split(/\s+/).includes('nav'));
 if(nav?.path){const navDoc=new DOMParser().parseFromString(await read(nav.path),'text/html');const root=navDoc.querySelector('nav[epub\\:type="toc"],nav[role="doc-toc"],nav');toc=[...(root?.querySelectorAll('a[href]')||[])].flatMap(a=>{const href=a.getAttribute('href'),path=resolvePath(nav.path,href),index=spine.findIndex(i=>i.path===path);return index<0?[]:[{title:a.textContent.trim(),page:index+1,anchor:href.split('#')[1]||''}];});}
 if(!toc.length){const ncx=[...items.values()].find(i=>i.type==='application/x-dtbncx+xml');if(ncx?.path){const navDoc=xml(await read(ncx.path));toc=[...elements(navDoc,'navPoint')].flatMap(n=>{const href=elements(n,'content')[0]?.getAttribute('src'),index=spine.findIndex(i=>i.path===resolvePath(ncx.path,href));return index<0?[]:[{title:elements(n,'text')[0]?.textContent||chapters[index].title,page:index+1,anchor:href?.split('#')[1]||''}];});}}
 return {title:elements(pkg,'title')[0]?.textContent||file.name,chapters,toc:toc.length?toc:chapters.map(c=>({title:c.title,page:c.page}))};
}
globalThis.MindStellarKnowledgeFormats={highlight,math,inline,csvHTML,parseEPUB};


