const glyphs={folder:'M3 7V4h7l2 3h9v13H3Z',file:'M5 3h9l5 5v13H5ZM14 3v6h5',copy:'M8 8h13v13H8ZM16 8V3H3v13h5',move:'M3 12h17m-6-6 6 6-6 6',link:'m10 7 3-3a5 5 0 0 1 7 7l-3 3M14 17l-3 3a5 5 0 0 1-7-7l3-3m1 9 8-8',close:'m6 6 12 12M6 18 18 6'};
const icon=name=>`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="${glyphs[name]}"/></svg>`;
function button(label,glyph,action){const b=document.createElement('button');b.type='button';b.className='icon-btn';b.title=b.ariaLabel=label;b.innerHTML=icon(glyph);b.onclick=action;return b;}
export function chooseKnowledgeImport({kind,names=[],moving=false}={}){
 return new Promise(resolve=>{
  const modal=document.createElement('dialog');modal.id='knowledge-import-choice';modal.className='knowledge-import-dialog';
  const head=document.createElement('header'),title=document.createElement('h2');title.textContent=moving?'如何放入知识库':'导入'+(kind==='folder'?'文件夹':'文件');head.append(title,button('取消导入','close',()=>modal.close()));
  const name=document.createElement('p');name.className='knowledge-import-name';name.textContent=names.join('、');name.title=name.textContent;
  const options=kind==='folder'?[['copy','创建副本','复制整个文件夹，原位置保持不变。','copy'],['link','建立关联','保留原路径，在知识库中的修改同步到原文件夹。','link']]:[['move','移动文件','移入知识库，原位置不再保留该文件。','move'],['copy','创建副本','原文件保留，两个版本各自管理。','copy'],['link-parent','连带文件夹建立关联','整个所在文件夹加入知识库，修改同步到原位置。','link']];
  modal.append(head,name);let selected=null;
  for(const [value,label,description,glyph] of options){const b=document.createElement('button');b.type='button';b.className='knowledge-import-option';b.dataset.importMode=value;b.innerHTML=icon(glyph);const text=document.createElement('span'),strong=document.createElement('strong'),small=document.createElement('small');strong.textContent=label;small.textContent=description;text.append(strong,small);b.append(text);b.onclick=()=>{selected=value;modal.close();};modal.append(b);}
  modal.addEventListener('close',()=>{modal.remove();resolve(selected);},{once:true});document.body.append(modal);modal.showModal();
 });
}
export function showKnowledgeImportMenu(anchor,onChoose){
 document.querySelector('#knowledge-import-menu')?.remove();const menu=document.createElement('div');menu.id='knowledge-import-menu';menu.className='knowledge-import-menu';menu.setAttribute('role','menu');
 for(const [kind,label] of [['file','选择文件'],['folder','选择文件夹']]){const b=button(label,kind,()=>{close();onChoose(kind);});b.dataset.importKind=kind;b.setAttribute('role','menuitem');b.append(document.createTextNode(label));menu.append(b);}
 const r=anchor.getBoundingClientRect();menu.style.left=Math.max(8,Math.min(r.left,innerWidth-220))+'px';menu.style.top=Math.max(8,r.top-96)+'px';document.body.append(menu);menu.querySelector('button').focus();
 const outside=e=>{if(!menu.contains(e.target)&&e.target!==anchor)close();},escape=e=>{if(e.key==='Escape')close();};function close(){document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape);menu.remove();}setTimeout(()=>document.addEventListener('pointerdown',outside));document.addEventListener('keydown',escape);
}
