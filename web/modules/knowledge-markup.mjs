import {renderAdvisorMarkdown} from './ai-advisor-markdown.mjs';
import {visibleKnowledgeText} from './knowledge-text.mjs';
export async function selectablePdfLayer(pdfPage,viewport){
 const content=await pdfPage.getTextContent(),layer=document.createElement('div');layer.className='pdf-text-layer';layer.setAttribute('aria-label','PDF可选择文字');const measure=document.createElement('canvas').getContext('2d');
 const multiply=(a,b)=>[a[0]*b[0]+a[2]*b[1],a[1]*b[0]+a[3]*b[1],a[0]*b[2]+a[2]*b[3],a[1]*b[2]+a[3]*b[3],a[0]*b[4]+a[2]*b[5]+a[4],a[1]*b[4]+a[3]*b[5]+a[5]];
 for(const item of content.items){if(!item.str||!item.transform)continue;const matrix=multiply(viewport.transform,item.transform),height=Math.hypot(matrix[2],matrix[3]),angle=Math.atan2(matrix[1],matrix[0]),style=content.styles[item.fontName]||{},family=style.fontFamily||'sans-serif',span=document.createElement('span');span.textContent=item.str+(item.hasEOL?'\n':' ');span.style.left=matrix[4]+'px';span.style.top=(matrix[5]-height*(style.ascent||.8))+'px';span.style.fontSize=height+'px';span.style.fontFamily=family;measure.font=height+'px '+family;const width=measure.measureText(item.str).width||1;span.style.transform=`rotate(${angle}rad) scaleX(${item.width*viewport.scale/width})`;layer.append(span);}
 return layer;
}
const fonts={default:'inherit',serif:'Georgia,"Noto Serif SC",SimSun,serif',mono:'Consolas,"Microsoft YaHei",monospace'};
function styleElement(el,style={}){if(Object.hasOwn(fonts,style.fontFamily))el.style.fontFamily=fonts[style.fontFamily];if(Number.isFinite(style.fontSize)&&style.fontSize>=12&&style.fontSize<=36)el.style.setProperty('font-size',style.fontSize+'px','important');if(['left','center','right','justify'].includes(style.align))el.style.textAlign=style.align;if(Number.isFinite(style.lineHeight)&&style.lineHeight>=1.2&&style.lineHeight<=2.5)el.style.lineHeight=style.lineHeight;if(typeof style.bold==='boolean')el.style.fontWeight=style.bold?'700':'400';if(typeof style.italic==='boolean')el.style.fontStyle=style.italic?'italic':'normal';}
export function renderKnowledgeMarkup(page,doc,pageNumber){
 page.removeAttribute('style');if(doc.type==='note'){styleElement(page,doc.formatting);for(const el of page.querySelectorAll('p,li'))styleElement(el,doc.formatting);for(const setting of doc.paragraphFormats||[])for(const el of page.querySelectorAll('p,li,h2,h3'))if(setting.quote&&el.textContent.replace(/\s+/g,' ').includes(visibleKnowledgeText(setting.quote)))styleElement(el,setting);}
 if(doc.sourceUrl){try{const url=new URL(doc.sourceUrl);if(['http:','https:'].includes(url.protocol)){const row=document.createElement('p'),link=document.createElement('a');row.className='document-source';link.textContent='查看原始来源';link.href=url.href;link.target='_blank';link.rel='noopener noreferrer';row.append(link);page.append(row);}}catch{}}
 renderKnowledgeAnnotations(page,doc,pageNumber);
}
export function renderKnowledgeAnnotations(host,doc,pageNumber){
 const annotations=(doc.annotations||[]).filter(a=>pageNumber===undefined||a.page===pageNumber);if(!annotations.length)return null;
 const document=host.ownerDocument,section=document.createElement('aside');section.className='red-annotations';section.setAttribute('aria-label','红笔批注');const header=document.createElement('header'),label=document.createElement('small'),download=document.createElement('button');label.textContent='批注 '+annotations.length+' · 独立保存于知识库';download.className='icon-btn';download.title=download.ariaLabel='导出含批注的 Markdown';download.innerHTML='<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M12 3v12m-5-5 5 5 5-5M4 16v5h16v-5"/></svg>';download.onclick=()=>document.defaultView.dispatchEvent(new CustomEvent('knowledge-export-annotations',{detail:{docId:doc.id}}));header.append(label,download);section.append(header);
 for(const a of annotations){const article=document.createElement('article'),meta=document.createElement('small');article.dataset.annotationId=a.id||'';if(a.quote){const quote=document.createElement('blockquote');quote.textContent=a.quote;article.append(quote);}article.append(renderAdvisorMarkdown(document,a.comment));meta.textContent=(a.author||'批注')+' · 第 '+(a.page||1)+' 页';article.append(meta);section.append(article);}host.append(section);return section;
}
export function exportKnowledgeMarkdown(doc){
 const annotations=doc.annotations||[];if(!annotations.length)return doc.text||'';
 const plain=s=>String(s||'').replace(/[<>]/g,c=>c==='<'?'&lt;':'&gt;');
 return (doc.text||'')+'\n\n---\n\n## 批注\n\n'+annotations.map((a,i)=>'### '+(i+1)+'. '+plain(a.author||'批注')+' · 第 '+(a.page||1)+' 页\n\n'+(a.quote?plain(a.quote).split('\n').map(line=>'> '+line).join('\n')+'\n\n':'')+plain(a.comment)).join('\n\n')+'\n';
}
