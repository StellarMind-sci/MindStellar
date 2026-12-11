// Small DOM-only Markdown renderer. Raw HTML and remote images are always inert text.
export function renderAdvisorMarkdown(document,source){
 const root=document.createElement('div');root.className='ai-advisor-markdown';
 const text=String(source??'').replace(/\r\n?/g,'\n'),lines=text.split('\n');
 const element=(tag,value)=>{const el=document.createElement(tag);if(value!==undefined)el.textContent=value;return el;};
 function inline(parent,value,depth=0){
  if(depth>8){parent.append(document.createTextNode(value));return;}
  const pattern=/\\([\\*_~[\]()\x60])|(\x60[^\x60\n]+\x60)|(\*\*[^*\n]+(?:\*(?!\*)[^*\n]*)*\*\*)|(__[^_\n]+__)|(\*[^*\n]+\*)|(_[^_\n]+_)|(~~[^~\n]+~~)|(!?\[[^\]\n]+\]\([^\s)]+\))/g;
  let cursor=0,match;
  while((match=pattern.exec(value))){
   parent.append(document.createTextNode(value.slice(cursor,match.index)));cursor=pattern.lastIndex;
   const token=match[0];
   if(match[1]){parent.append(document.createTextNode(match[1]));continue;}
   if(match[2]){parent.append(element('code',token.slice(1,-1)));continue;}
   if(match[8]){
    const link=token.match(/^(!?)\[([^\]]+)\]\(([^)]+)\)$/);
    let url;try{url=new URL(link[3]);}catch{}
    if(!link[1]&&url&&['https:','http:','mailto:'].includes(url.protocol)){
     const anchor=element('a');anchor.href=url.href;anchor.target='_blank';anchor.rel='noopener noreferrer';inline(anchor,link[2],depth+1);parent.append(anchor);
    }else parent.append(document.createTextNode(link[2]));
    continue;
   }
   const tag=match[3]||match[4]?'strong':match[7]?'del':'em',width=tag==='em'?1:2,child=element(tag);
   inline(child,token.slice(width,-width),depth+1);parent.append(child);
  }
  parent.append(document.createTextNode(value.slice(cursor)));
 }
 const cells=line=>line.trim().replace(/^\||\|$/g,'').split('|').map(x=>x.trim());
 const separator=line=>line.includes('|')&&cells(line).every(cell=>/^:?-{3,}:?$/.test(cell));
 const special=line=>/^ {0,3}(?:#{1,6}\s|>|[-*+]\s|\d+[.)]\s|\x60{3,}|~{3,})/.test(line)||/^ {0,3}(?:[-*_]\s*){3,}$/.test(line);
 for(let i=0;i<lines.length;){
  const line=lines[i];if(!line.trim()){i++;continue;}
  const fence=line.match(/^ {0,3}(\x60{3,}|~{3,})(.*)$/);
  if(fence){const content=[];i++;while(i<lines.length&&!lines[i].trim().startsWith(fence[1]))content.push(lines[i++]);if(i<lines.length)i++;const pre=element('pre'),code=element('code',content.join('\n'));pre.append(code);root.append(pre);continue;}
  const heading=line.match(/^ {0,3}(#{1,6})\s+(.+?)\s*#*$/);
  if(heading){const h=element('h'+heading[1].length);inline(h,heading[2]);root.append(h);i++;continue;}
  if(/^ {0,3}(?:[-*_]\s*){3,}$/.test(line)){root.append(element('hr'));i++;continue;}
  if(i+1<lines.length&&separator(lines[i+1])&&line.includes('|')){
   const scroll=element('div');scroll.className='ai-advisor-table-scroll';const table=element('table'),head=element('thead'),tr=element('tr');
   for(const cell of cells(line)){const th=element('th');inline(th,cell);tr.append(th);}head.append(tr);table.append(head);i+=2;const body=element('tbody');
   while(i<lines.length&&lines[i].includes('|')&&lines[i].trim()){const row=element('tr');for(const cell of cells(lines[i++])){const td=element('td');inline(td,cell);row.append(td);}body.append(row);}table.append(body);scroll.append(table);root.append(scroll);continue;
  }
  if(/^ {0,3}>/.test(line)){const quote=element('blockquote'),content=[];while(i<lines.length&&/^ {0,3}>/.test(lines[i]))content.push(lines[i++].replace(/^ {0,3}> ?/,''));quote.append(renderAdvisorMarkdown(document,content.join('\n')));root.append(quote);continue;}
  const list=line.match(/^\s*([-*+]|\d+[.)])\s+(.+)$/);
  if(list){
   const ordered=/^\d/.test(list[1]),container=element(ordered?'ol':'ul');if(ordered)container.start=parseInt(list[1],10);
   while(i<lines.length){const item=lines[i].match(/^\s*([-*+]|\d+[.)])\s+(.+)$/);if(!item||/^\d/.test(item[1])!==ordered)break;
    const li=element('li'),task=item[2].match(/^\[([ xX])\]\s+(.*)$/);if(task){const check=element('input');check.type='checkbox';check.checked=task[1]!==' ';check.disabled=true;check.setAttribute('aria-label',check.checked?'已完成':'未完成');li.append(check);inline(li,task[2]);}else inline(li,item[2]);container.append(li);i++;
   }root.append(container);continue;
  }
  const paragraph=element('p'),content=[line];i++;
  while(i<lines.length&&lines[i].trim()&&!special(lines[i])&&!(i+1<lines.length&&separator(lines[i+1])))content.push(lines[i++]);
  content.forEach((value,index)=>{if(index)paragraph.append(element('br'));inline(paragraph,value);});root.append(paragraph);
 }
 return root;
}
