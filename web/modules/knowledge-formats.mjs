export const escapeKnowledgeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export function knowledgeLanguage(name){return ({py:'python',java:'java',cpp:'cpp',cc:'cpp',cxx:'cpp',hpp:'cpp',c:'c',h:'c',js:'javascript',ts:'typescript',json:'json',rs:'rust',go:'go'})[String(name).split('.').pop().toLowerCase()]||'';}
export function parseKnowledgeCSV(source){
 const text=String(source).replace(/^\uFEFF/,''),rows=[];let row=[],cell='',quoted=false,closed=false;
 const push=()=>{row.push(cell);cell='';closed=false;};
 for(let i=0;i<text.length;i++){const c=text[i];if(quoted){if(c==='"'){if(text[i+1]==='"'){cell+='"';i++;}else{quoted=false;closed=true;}}else cell+=c;continue;}
  if(c==='"'&&!cell&&!closed){quoted=true;continue;}
  if(c===','){push();continue;}if(c==='\n'||c==='\r'){push();rows.push(row);row=[];if(c==='\r'&&text[i+1]==='\n')i++;continue;}
  if(closed)throw Error('CSV 引号后的内容无效，请检查分隔符。');cell+=c;
 }
 if(quoted)throw Error('CSV 引号未闭合，请补齐后重新打开。');if(cell||row.length||closed){push();rows.push(row);}return rows;
}
export function knowledgeSections(d){
 const text=String(d.text||'');
 if(knowledgeLanguage(d.name)||!String(d.name).toLowerCase().endsWith('.md'))return {title:d.name,items:[{title:'正文',body:text,source:text,start:0}]};
 const lines=text.split('\n'),chapters=[];let offset=0,fence='',math=false,title=d.name;
 for(const line of lines){
  const mark=line.match(/^ {0,3}(`{3,}|~{3,})(.*)$/);
  if(mark){if(!fence)fence=mark[1];else if(mark[1][0]===fence[0]&&mark[1].length>=fence.length&&!mark[2].trim())fence='';}
  else if(!fence){
   if(/^\s*\$\$\s*$/.test(line))math=!math;else if(/^\s*\\\[\s*$/.test(line))math=true;else if(/^\s*\\\]\s*$/.test(line))math=false;
   if(!math){const h=line.match(/^ {0,3}(#{1,6})(?:[ \t]+(.*)|$)/);if(h){const name=(h[2]||'').replace(/[ \t]+#+[ \t]*$/,'').trim();if(h[1].length===1&&title===d.name)title=name||d.name;if(h[1].length===2)chapters.push({start:offset,title:name||'无标题章节'});}}
  }
  offset+=line.length+1;
 }
 if(!chapters.length)return {title,items:[{title:'正文',body:text,source:text,start:0}]};
 // Navigation labels never become rendered document content. Preserve every source character.
 const items=[];const prefix=text.slice(0,chapters[0].start);
 if(prefix.replace(/^ {0,3}#[ \t]+.*(?:\n|$)/,'').trim())items.push({title:'开篇',start:0,source:prefix,body:prefix});
 for(let i=0;i<chapters.length;i++){const chapter=chapters[i],start=i===0&&!items.length?0:chapter.start,source=text.slice(start,chapters[i+1]?.start??text.length);items.push({...chapter,start,source,body:source});}
 return {title,items};
}
