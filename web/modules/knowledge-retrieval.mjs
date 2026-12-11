// Local sparse TF-IDF vectors. No remote embedding request or complete-library prompt.
const stop=new Set(['the','a','an','and','or','to','of','in','is','are','for','this','that','with','please']);
function terms(text){
 const counts=new Map(),add=(term,weight=1)=>counts.set(term,(counts.get(term)||0)+weight);
 for(const word of String(text).toLowerCase().match(/[a-z0-9_]{2,}|[\p{Script=Han}]+/gu)||[]){
  if(/[\p{Script=Han}]/u.test(word)){const chars=[...word];for(let i=0;i<chars.length;i++){add(chars[i],.12);if(i+1<chars.length)add(chars.slice(i,i+2).join(''));if(i+2<chars.length)add(chars.slice(i,i+3).join(''),.7);}}
  else if(!stop.has(word))add(word);
 }
 return counts;
}
export function chunkKnowledge(document,pages,{size=1200,overlap=120}={}){
 const chunks=[];for(const page of pages){const text=String(page.text||'');for(let start=0;start<text.length;){let end=Math.min(start+size,text.length);if(end<text.length&&/[\uD800-\uDBFF]/.test(text[end-1]))end--;const content=text.slice(start,end);if(content.trim())chunks.push({id:document.id+':'+page.page+':'+start,docId:document.id,name:document.name,revision:document.revision||0,page:page.page||1,location:page.title||'第 '+(page.page||1)+' 页',start,end,text:content});if(end===text.length)break;start=Math.max(start+1,end-overlap);if(/[\uDC00-\uDFFF]/.test(text[start]))start++;}}
 return chunks;
}
export function retrieveKnowledge(chunks,query,{maxChunks=6,maxChars=8000}={}){
 const q=terms(query);if(!q.size)return [];const vectors=chunks.map(c=>terms(c.name+' '+c.text)),df=new Map();for(const vector of vectors)for(const term of vector.keys())df.set(term,(df.get(term)||0)+1);
 const weight=term=>1+Math.log(1+(chunks.length+1)/(1+(df.get(term)||0)));
 const vectorize=counts=>{const vector=new Map();let norm=0;for(const [term,count]of counts){const value=Math.log1p(count)*weight(term);vector.set(term,value);norm+=value*value;}return {vector,norm:Math.sqrt(norm)};};
 const queryVector=vectorize(q),ranked=[];
 for(let i=0;i<chunks.length;i++){const v=vectorize(vectors[i]);let dot=0;for(const [term,value]of queryVector.vector)dot+=value*(v.vector.get(term)||0);const cosine=dot/(queryVector.norm*v.norm||1);if(cosine<.075)continue;const exact=chunks[i].text.toLowerCase().includes(String(query).toLowerCase().trim())?.15:0;ranked.push({...chunks[i],score:cosine+exact});}
 ranked.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id));const result=[];let remaining=Math.min(24000,Math.max(0,maxChars));for(const row of ranked){if(!remaining||result.length>=Math.min(12,maxChunks))break;const text=row.text.slice(0,remaining);result.push({...row,text,end:row.start+text.length,truncated:text.length<row.text.length});remaining-=text.length;}return result;
}
