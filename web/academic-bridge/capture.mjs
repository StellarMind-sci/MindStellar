export function captureTables(){
 const tables=[],blockedFrames=[];
 function walk(doc){
  for(const table of doc.querySelectorAll('table')){
   if(table.querySelector('table'))continue;
   const visible=table.getBoundingClientRect();if(!visible.width||!visible.height)continue;
   const text=table.innerText;if(!/(?:课程|星期|周[一二三四五六日])/.test(text))continue;
   const clone=table.cloneNode(true);clone.querySelectorAll('script,style,input,textarea,select,button,iframe,object,embed').forEach(n=>n.remove());
   for(const node of [clone,...clone.querySelectorAll('*')])for(const attr of [...node.attributes])if(!['rowspan','colspan'].includes(attr.name))node.removeAttribute(attr.name);
   const html=clone.outerHTML;if(html.length>2_000_000)throw new Error('课表过大，请只显示当前学期');
   tables.push({html,preview:text.slice(0,180)});
  }
  for(const frame of doc.querySelectorAll('iframe,frame')){try{if(frame.contentDocument)walk(frame.contentDocument);else blockedFrames.push(true);}catch{blockedFrames.push(true);}}
 }
 walk(document);
 return {schema:'mindstellar.academic.capture.v1',tables,blockedFrames:blockedFrames.length};
}
