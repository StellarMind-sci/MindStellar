// html2canvas 1.x needs legacy colors. Resolve modern CSS in its private clone,
// using the browser's canvas color conversion without changing the live page.
export function prepareReportCapture(doc){
 const ctx=doc.createElement('canvas').getContext('2d',{willReadFrequently:true}),cache=new Map();
 const modern=/(?:color|oklch|oklab|lab|lch)\([^()]*\)/g;
 const convert=value=>value.replace(modern,color=>{
  if(cache.has(color))return cache.get(color);
  ctx.clearRect(0,0,1,1);ctx.fillStyle=color;ctx.fillRect(0,0,1,1);
  const [r,g,b,a]=ctx.getImageData(0,0,1,1).data,result=`rgba(${r},${g},${b},${a/255})`;cache.set(color,result);return result;
 });
 const area=doc.getElementById('report-export-area');if(!area)return;
 // Native details use a browser disclosure layout that html2canvas 1.x does
 // not reproduce. Ordinary blocks in this private clone render all contents.
 for(const detail of area.querySelectorAll('details')){
  const block=doc.createElement('div');block.className=detail.className;block.setAttribute('data-capture-details','');
  for(const child of [...detail.childNodes]){
   if(child.nodeName==='SUMMARY'){const heading=doc.createElement('div');heading.style.cssText='font-weight:600;padding:4px 0';heading.append(...child.childNodes);block.append(heading);}
   else block.append(child);
  }
  detail.replaceWith(block);
 }
 const elements=[area,...area.querySelectorAll('*')];for(let p=area.parentElement;p;p=p.parentElement)elements.push(p);
 const properties=['color','background-color','background-image','border-top-color','border-right-color','border-bottom-color','border-left-color','outline-color','text-decoration-color','-webkit-text-stroke-color','box-shadow','text-shadow','fill','stroke'];
 const rules=[];
 for(const [index,el]of elements.entries()){
  el.setAttribute('data-capture-color',String(index));
  for(const pseudo of ['',':before',':after']){
   const style=doc.defaultView.getComputedStyle(el,pseudo||null),declarations=[];
   for(const property of properties){const value=style.getPropertyValue(property),converted=convert(value);if(converted!==value){if(!pseudo)el.style.setProperty(property,converted,'important');else declarations.push(`${property}:${converted}!important`);}}
   if(declarations.length)rules.push(`[data-capture-color="${index}"]${pseudo}{${declarations.join(';')}}`);
  }
 }
 if(rules.length){const style=doc.createElement('style');style.textContent=rules.join('\n');doc.head.append(style);}
}
