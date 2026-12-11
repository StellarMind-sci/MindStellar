import {scopedKnowledgeKey} from './knowledge-account.mjs';
export const FILE_TREE_STORAGE_KEY = scopedKnowledgeKey('mindstellar.knowledge.fileTree.v1');
const clone = value => JSON.parse(JSON.stringify(value));
const uid = () => `folder-${globalThis.crypto?.randomUUID?.() || Date.now().toString(36)+Math.random().toString(36).slice(2)}`;
export function createFileTreeModel(raw = {}, docs = [], nativeFolders = null) {
  const local = value => Object.fromEntries(['favorite','pinned','order'].filter(key=>Object.hasOwn(value || {},key)).map(key=>[key,value[key]]));
  const nativeIds=new Set((nativeFolders || []).map(f=>f.id));
  const folders = Array.isArray(raw.folders) ? raw.folders.filter(f=>f && typeof f.id==='string' && typeof f.name==='string').map(f=>({...f})) : [];
  if (nativeFolders) {
    for(let i=folders.length-1;i>=0;i--)if(folders[i].nativeLocation || nativeIds.has(folders[i].id))folders.splice(i,1);
    for(const f of nativeFolders)folders.push({...local(raw.folders?.find(old=>old.id===f.id)),...f});
  }
  const files = Object.create(null);
  for (const doc of docs) {
    if (doc.nativeLocation || Object.hasOwn(doc,'nativeParentId')) {
      files[doc.id]={...local(raw.files?.[doc.id]),parentId:doc.nativeParentId ?? doc.parentId ?? null};
      continue;
    }
    if (Object.hasOwn(raw.files || {},doc.id)) files[doc.id]={...raw.files[doc.id]};
    else {
      const group=String(doc.group || '').trim();
      let folder=group && folders.find(f=>f.name===group && !f.parentId);
      if (group && !folder) {folder={id:uid(),name:group,parentId:null,order:folders.length};folders.push(folder);}
      files[doc.id]={parentId:doc.parentId ?? folder?.id ?? null,order:Object.keys(files).length};
    }
  }
  const folder = id => folders.find(f=>f.id===id);
  const meta = id => folder(id) || files[id];
  const parent = id => meta(id)?.parentId || null;
  for(const node of [...folders,...Object.values(files)]) {
    const seen=new Set(node.id?[node.id]:[]); let p=node.parentId;
    while(p) { if(seen.has(p)||!folder(p)){node.parentId=null;break;} seen.add(p);p=folder(p).parentId; }
  }
  const descendants = id => {const result=[];const walk=p=>{for(const f of folders.filter(f=>f.parentId===p)){result.push(f.id);walk(f.id);}};walk(id);return result;};
  const children = p => [...folders.filter(f=>(f.parentId||null)===(p||null)).map(f=>({...f,kind:'folder'})),...docs.filter(d=>files[d.id] && parent(d.id)===(p||null)).map(d=>({...d,...files[d.id],kind:'file'}))].sort((a,b)=>Number(!!b.pinned)-Number(!!a.pinned)||(Number(a.order)||0)-(Number(b.order)||0)||a.name.localeCompare(b.name));
  const filesUnder = ids => {const result=new Set();for(const id of ids){if(folder(id)){const parents=new Set([id,...descendants(id)]);for(const d of docs)if(files[d.id] && parents.has(parent(d.id)))result.add(d.id);}else if(files[id])result.add(id);}return [...result];};
  return {folders, files, parent, meta, children, filesUnder, descendants,
    snapshot:()=>clone({version:1,folders,files}),
    path(id){const names=[];const seen=new Set();let current=id;while(current&&!seen.has(current)){seen.add(current);names.unshift(folder(current)?.name || docs.find(d=>d.id===current)?.name || current);current=parent(current);}return '知识库/'+names.join('/');},
    addFolder(name,parentId=null){if(parentId&&!folder(parentId))throw Error('目标文件夹不存在');const f={id:uid(),name:name.trim(),parentId,order:children(parentId).length};folders.push(f);return f;},
    move(ids,parentId=null,beforeId=null){if(parentId&&!folder(parentId))throw Error('目标文件夹不存在');const unique=[...new Set(ids)].filter(id=>meta(id));const roots=unique.filter(id=>{let p=parent(id);while(p){if(unique.includes(p))return false;p=parent(p);}return true;});for(const id of roots)if(id===parentId||descendants(id).includes(parentId))throw Error('不能将文件夹移入自身或子目录');const ordered=children(parentId).map(n=>n.id).filter(id=>!roots.includes(id));let index=beforeId?ordered.indexOf(beforeId):-1;if(index<0)index=ordered.length;ordered.splice(index,0,...roots);for(const id of roots)meta(id).parentId=parentId;ordered.forEach((id,i)=>meta(id).order=i);},
    remove(ids){const removedFiles=filesUnder(ids);const removedFolders=new Set(ids.filter(folder).flatMap(id=>[id,...descendants(id)]));for(let i=folders.length-1;i>=0;i--)if(removedFolders.has(folders[i].id))folders.splice(i,1);for(const id of removedFiles)delete files[id];return removedFiles;}
  };
}
const paths={linkedFolder:'M3 7V5h6l2 2h10v7M3 7v13h7M14 17l3-3a3 3 0 0 1 4 4l-3 3M17 18l-3 3a3 3 0 0 1-4-4l3-3',folder:'M3 7V5h6l2 2h10v13H3Z',file:'M6 3h8l4 4v14H6ZM14 3v5h4',more:'M5 12h.01M12 12h.01M19 12h.01',plus:'M12 5v14M5 12h14',chevron:'m9 5 7 7-7 7',star:'m12 3 3 6 6 1-4.5 4.5 1 6-5.5-3-5.5 3 1-6L3 10l6-1Z',pin:'m8 3 8 0-1 7 4 4H5l4-4ZM12 14v7',edit:'m4 16 12-12 4 4L8 20H4ZM14 6l4 4',refresh:'M20 7v5h-5M4 17v-5h5M5 8a8 8 0 0 1 14-2l1 6M4 12l1 6a8 8 0 0 0 14-2',open:'M14 3h7v7M21 3 11 13M10 5H4v16h16v-6',save:'M4 3h14l3 3v15H3V3ZM7 3v6h10V3M7 21v-8h10v8',copy:'M8 8h13v13H8ZM16 8V3H3v13h5',share:'M8 12 17 6M8 12l9 6M5 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6M19 2a3 3 0 1 0 0 6 3 3 0 0 0 0-6M19 16a3 3 0 1 0 0 6 3 3 0 0 0 0-6',check:'M4 12l5 5L20 6',trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7',close:'m6 6 12 12M6 18 18 6',link:'m9 15 6-6M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0M16 8l1-1a4 4 0 0 1 6 6l-4 4a4 4 0 0 1-6 0'};
const svg=name=>`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.file}"/></svg>`;
export function initializeKnowledgeFileTree(options) {
  const {host,getDocs,getCurrentId=()=>null,toast=()=>{}}=options;
  const doc=host.ownerDocument; const win=doc.defaultView;
  const storage=options.storage || win.localStorage;
  let model,selected=new Set(),expanded=new Set(),favorites=false,multi=false,menu=null,dragIds=[],destroyed=false,openTimer=null,lastView=null,lastCurrentId=null,editing=null,rootPath='';
  const read=()=>{try{return JSON.parse(storage.getItem(FILE_TREE_STORAGE_KEY)||'{}');}catch{return {};}};
  model=createFileTreeModel(read(),getDocs(),options.getFolders?.());model.folders.forEach(f=>expanded.add(f.id));
  const persist=()=>{storage.setItem(FILE_TREE_STORAGE_KEY,JSON.stringify(model.snapshot()));options.onMetadataChange?.(model.snapshot());};
  const run=fn=>Promise.resolve().then(()=>{if(options.canEdit?.()===false){toast('知识库已停用，请先重新启用');return;}return fn();}).catch(error=>toast(error?.message?.startsWith('不能')?error.message:'操作未完成，请重试。'));
  const button=(label,icon,action,className='')=>{const b=doc.createElement('button');b.type='button';b.className=className;b.title=label;b.setAttribute('aria-label',label);b.innerHTML=svg(icon);b.addEventListener('click',e=>{e.stopPropagation();run(action);});return b;};
  const closeMenu=()=>{menu?.remove();menu=null;};
  const confirmDelete=(count,folderCount,message)=>new Promise(resolve=>{const dialog=doc.createElement('dialog');dialog.className='kft-dialog';const p=doc.createElement('p');p.textContent=message || `删除 ${count} 个文件${folderCount?`和 ${folderCount} 个文件夹（含子目录）`:''}？此操作不能撤销，磁盘原件保留。`;dialog.append(p);const actions=doc.createElement('div');actions.append(button('取消','close',()=>dialog.close()),button('确认删除','trash',()=>{resolve(true);dialog.close();}));dialog.append(actions);doc.body.append(dialog);dialog.addEventListener('close',()=>{resolve(false);dialog.remove();},{once:true});dialog.showModal();});
  function beginEdit(kind,parentId=null,id=null){
    if(options.canEdit?.()===false)return toast('知识库已停用，请先重新启用');
    closeMenu();win.clearTimeout(openTimer);favorites=false;
    const record=id&&(model.folders.find(f=>f.id===id)||getDocs().find(d=>d.id===id));
    if(id&&!record)return;
    editing={kind,parentId,id,value:record?.name||(kind==='file'?'新建文件.md':'新建文件夹')};
    let parentIdToExpand=id?model.parent(id):parentId;while(parentIdToExpand){expanded.add(parentIdToExpand);parentIdToExpand=model.parent(parentIdToExpand);}
    render();
    const input=host.querySelector('.kft-inline-input');input?.focus();
    const end=kind==='file'||id&&model.files[id]?editing.value.lastIndexOf('.'):-1;
    input?.setSelectionRange(0,end>0?end:editing.value.length);
  }
  function newFolder(parentId=null){beginEdit('folder',parentId);}
  function rename(id){beginEdit('rename',model.parent(id),id);}
  function editRow(el){
    el.classList.add('is-editing');el.draggable=false;
    const field=doc.createElement('span');field.className='kft-inline-field';
    const input=doc.createElement('input');input.className='kft-inline-input';input.value=editing.value;input.maxLength=180;input.setAttribute('aria-label',editing.kind==='rename'?'重命名':editing.kind==='file'?'新文件名称':'新文件夹名称');
    const error=doc.createElement('span');error.className='kft-inline-error';error.setAttribute('role','alert');
    field.append(input,error);el.append(field);
    input.onclick=e=>e.stopPropagation();input.oninput=()=>{editing.value=input.value;input.removeAttribute('aria-invalid');error.textContent='';};
    input.onkeydown=async e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();editing=null;render();return;}if(e.key!=='Enter'||e.isComposing)return;e.preventDefault();
      const draft=editing,name=input.value.trim();
      const invalid=!name?'请输入名称':/[<>:"/\\|?*\x00-\x1f]/.test(name)||/[. ]$/.test(input.value)||name==='.'||name==='..'?'名称不能包含特殊字符或以空格、句点结尾':model.children(draft.parentId).some(n=>n.id!==draft.id&&n.name.toLocaleLowerCase()===name.toLocaleLowerCase())?'此位置已有同名项目，请换一个名称':'';
      if(invalid){error.textContent=invalid;input.setAttribute('aria-invalid','true');return;}
      input.disabled=true;
      try{
        if(draft.kind==='rename'){const folder=model.folders.find(f=>f.id===draft.id);if(folder){await options.onRenameFolder?.(draft.id,name);folder.name=name;persist();}else{if(!options.onRename)throw Error();await options.onRename(draft.id,name);}}
        else if(draft.kind==='folder'){const folder={id:uid(),name,parentId:draft.parentId,order:model.children(draft.parentId).length};const result=await options.onCreateFolder?.({...folder,path:draft.parentId?model.path(draft.parentId)+'/'+name:'知识库/'+name});if(result===false)throw Error();const created={...folder,...(result&&typeof result==='object'?result:{})};if(!model.folders.some(f=>f.id===created.id))model.folders.push(created);persist();}
        else{if(!options.onCreateFile)throw Error();const result=await options.onCreateFile(draft.parentId,name);const id=typeof result==='string'?result:result?.id;if(!id)throw Error();model=createFileTreeModel(model.snapshot(),getDocs(),options.getFolders?.());model.move([id],draft.parentId);persist();}
        editing=null;render();
      }catch{input.disabled=false;error.textContent='未能保存，请重试或按 Esc 取消';input.focus();}
    };
  }
  const fileIds=ids=>model.filesUnder(ids);
  async function move(ids,parentId=null,beforeId=null){
    // Validate before touching the source. The callback commits disk changes first.
    createFileTreeModel(model.snapshot(),getDocs(),options.getFolders?.()).move(ids,parentId,beforeId);
    if(options.onMove && await options.onMove(ids,parentId,beforeId)===false)return false;
    model.move(ids,parentId,beforeId);if(parentId)expanded.add(parentId);persist();render();return true;
  }
  async function remove(ids){
    const folders=new Set(ids.filter(id=>model.folders.some(f=>f.id===id)).flatMap(id=>[id,...model.descendants(id)]));const files=fileIds(ids);
    const nodes=ids.map(id=>model.folders.find(f=>f.id===id)||getDocs().find(d=>d.id===id));
    const native=nodes.some(n=>n?.nativeLocation);
    const unlink=nodes.length>0&&nodes.every(n=>n?.linked && n.nativeLocation?.relativePath==='');
    const message=unlink?'移除所选关联文件夹？源文件夹及其文件将保留。':native?`删除 ${files.length} 个文件和 ${folders.size} 个文件夹？这会删除磁盘中的原文件；关联文件夹内的修改也会影响源文件。`:undefined;
    if(!await confirmDelete(files.length,folders.size,message))return;
    if(files.length||native){if(!options.onDelete)throw Error('删除暂不可用');if(await options.onDelete(native?ids:files,{fileIds:files,folderIds:[...folders],native})===false)return;}
    model.remove(ids);selected.clear();persist();render();
  }
  async function invoke(name,ids){const action=options[name];if(!action){toast('此操作暂不可用');return;}for(const id of fileIds(ids))await action(id);render();}
  const actualPath=id=>options.resolvePath?.(id)??(rootPath?rootPath.replace(/[\\/]+$/,'')+'/'+model.path(id).replace(/^知识库\/?/,''):model.path(id));
  async function copy(text){await win.navigator.clipboard.writeText(text);toast('已复制');}
  function create(parentId){beginEdit('file',parentId);}
  function showMenu(anchor,ids){closeMenu();menu=doc.createElement('div');menu.className='kft-menu';menu.setAttribute('role','menu');const one=ids.length===1;const id=ids[0];const isFolder=one&&model.folders.some(f=>f.id===id);const entry=(label,icon,action)=>{const b=button(label,icon,()=>{closeMenu();return action();});b.setAttribute('role','menuitem');const text=doc.createElement('span');text.textContent=label;b.append(text);menu.append(b);};
    const affected=[...new Set([...ids,...(one?[]:fileIds(ids))])];
    const allPinned=affected.every(id=>model.meta(id)?.pinned),allFavorite=affected.every(id=>model.meta(id)?.favorite);
    entry(allPinned?'取消置顶':'置顶','pin',()=>{for(const id of affected)if(model.meta(id))model.meta(id).pinned=!allPinned;persist();render();});
    entry(allFavorite?'取消收藏':'收藏','star',()=>{for(const id of affected)if(model.meta(id))model.meta(id).favorite=!allFavorite;persist();render();});
    if(one)entry('重命名','edit',()=>rename(id));
    if(isFolder){entry('新建文件','plus',()=>create(id));entry('新建文件夹','folder',()=>newFolder(id));}
    entry('刷新','refresh',()=>invoke('onRefresh',ids));entry(isFolder?'打开文件夹':'打开','open',async()=>{if(!options.onOpen)return toast('此操作暂不可用');const roots=ids.filter(nodeId=>{let p=model.parent(nodeId);while(p){if(ids.includes(p))return false;p=model.parent(p);}return true;});for(const nodeId of roots)await options.onOpen(nodeId);});
    entry('打开所在文件夹','folder',async()=>{if(!options.onReveal)return toast('此操作暂不可用');for(const nodeId of ids)await options.onReveal(nodeId);});
    entry('保存','save',()=>invoke('onSave',ids));entry('另存为','save',()=>invoke('onSaveAs',ids));
    entry('复制文件名','copy',()=>copy(ids.map(id=>model.folders.find(f=>f.id===id)?.name||getDocs().find(d=>d.id===id)?.name||'').join('\n')));entry(rootPath?'复制路径':'复制知识库路径','copy',()=>copy(ids.map(actualPath).join('\n')));
    entry('分享','share',()=>options.onShare?options.onShare(fileIds(ids)):copy(fileIds(ids).map(id=>getDocs().find(d=>d.id===id)?.text||'').join('\n\n')));
    if(options.onReference)entry('添加到对话','link',()=>options.onReference(fileIds(ids)));
    entry('移动到…','folder',()=>chooseDestination(ids));
    entry(multi?'退出多选':'多选','check',()=>{multi=!multi;selected=new Set(multi?ids:[]);render();});entry('删除','trash',()=>remove(ids));
    doc.body.append(menu);const rect=anchor.getBoundingClientRect();menu.style.left=`${Math.max(8,Math.min(rect.left,win.innerWidth-220))}px`;menu.style.top=`${Math.max(8,Math.min(rect.bottom,win.innerHeight-menu.offsetHeight-8))}px`;menu.querySelector('button')?.focus();
  }
  function chooseDestination(ids){const dialog=doc.createElement('dialog');dialog.className='kft-dialog';const label=doc.createElement('label');label.textContent='移动到';const select=doc.createElement('select');const candidates=[{id:'',name:'知识库'},...model.folders.filter(f=>!ids.some(id=>id===f.id||model.descendants(id).includes(f.id))).map(f=>({id:f.id,name:model.path(f.id)}))];for(const f of candidates){const o=doc.createElement('option');o.value=f.id;o.textContent=f.name;select.append(o);}label.append(select);dialog.append(label,button('取消','close',()=>dialog.close()),button('移动','check',async()=>{if(await move(ids,select.value||null))dialog.close();}));doc.body.append(dialog);dialog.addEventListener('close',()=>dialog.remove(),{once:true});dialog.showModal();}
  function render(){if(destroyed)return;const view=favorites?'favorites':'files';if(view!==lastView){lastView=view;options.onViewChange?.(view);}model=createFileTreeModel(model.snapshot(),getDocs(),options.getFolders?.());const currentId=getCurrentId();if(currentId!==lastCurrentId){lastCurrentId=currentId;let p=model.parent(currentId);while(p){expanded.add(p);p=model.parent(p);}}persist();host.replaceChildren();host.classList.add('knowledge-file-tree');const toolbar=doc.createElement('div');toolbar.className='kft-toolbar';for(const [label,active,fn]of[['全部文件',!favorites,()=>{favorites=false;render();}],['收藏',favorites,()=>{favorites=true;render();}]]){const tab=button(label,label==='收藏'?'star':'folder',fn,'kft-tab');tab.append(doc.createTextNode(label));tab.setAttribute('aria-pressed',String(active));toolbar.append(tab);}toolbar.append(button('新建文件夹','plus',()=>newFolder()));if(!options.externalNavigation)host.append(toolbar);
    if(multi){const bar=doc.createElement('div');bar.className='kft-selection';const count=doc.createElement('span');count.textContent=`已选 ${selected.size} 项`;bar.append(count,button('批量操作','more',e=>{}),button('退出多选','close',()=>{multi=false;selected.clear();render();}));bar.children[1].onclick=e=>{e.stopPropagation();if(selected.size)showMenu(e.currentTarget,[...selected]);};host.append(bar);}
    const tree=doc.createElement('div');tree.setAttribute('role','tree');tree.setAttribute('aria-label',favorites?'收藏文件':'知识库文件');host.append(tree);
    const row=(node,depth)=>{const el=doc.createElement('div');el.className='kft-row';el.dataset.nodeId=node.id;el.style.setProperty('--depth',depth);el.setAttribute('role','treeitem');el.setAttribute('aria-level',String(depth+1));el.setAttribute('aria-selected',String(multi?selected.has(node.id):getCurrentId()===node.id));el.tabIndex=0;el.draggable=true;const folder=node.kind==='folder';if(folder)el.setAttribute('aria-expanded',String(expanded.has(node.id)));
      if(multi){const box=doc.createElement('input');box.type='checkbox';box.checked=selected.has(node.id);box.setAttribute('aria-label',`选择 ${node.name}`);box.onclick=e=>{e.stopPropagation();box.checked?selected.add(node.id):selected.delete(node.id);render();};el.append(box);}
      const glyph=doc.createElement('span');glyph.className='kft-glyph';glyph.innerHTML=svg(folder?(node.linked?'linkedFolder':'folder'):'file');if(node.linked){glyph.title='关联文件夹';el.classList.add('is-linked')};el.append(glyph);const label=doc.createElement('span');label.className='kft-name';label.textContent=node.name;el.title=model.path(node.id);if(editing?.id===node.id)editRow(el);else el.append(label);const actions=doc.createElement('span');actions.className='kft-actions';
      for(const [key,icon,on,off]of[['favorite','star','取消收藏','收藏'],['pinned','pin','取消置顶','置顶']]){const toggle=button(node[key]?on:off,icon,()=>{model.meta(node.id)[key]=!model.meta(node.id)[key];persist();render();},'kft-toggle');toggle.setAttribute('aria-pressed',String(!!node[key]));actions.append(toggle);}
      if(folder)actions.append(button('在此新建文件','plus',()=>create(node.id)));actions.append(button(`${node.name} 的操作`,'more',()=>showMenu(actions,[node.id])));if(editing?.id!==node.id)el.append(actions);
      const activate=()=>{if(multi){selected.has(node.id)?selected.delete(node.id):selected.add(node.id);render();}else if(folder){if(favorites){favorites=false;let p=node.id;while(p){expanded.add(p);p=model.parent(p);}}else{expanded.has(node.id)?expanded.delete(node.id):expanded.add(node.id);}render();}else {win.clearTimeout(openTimer);openTimer=win.setTimeout(()=>run(()=>(options.onSelect||options.onOpen)?.(node.id)),280);}};el.onclick=e=>{if(e.ctrlKey||e.metaKey){multi=true;selected.has(node.id)?selected.delete(node.id):selected.add(node.id);render();}else activate();};el.ondblclick=e=>{if(e.target.closest('button,input'))return;e.preventDefault();win.clearTimeout(openTimer);run(()=>rename(node.id));};el.oncontextmenu=e=>{e.preventDefault();showMenu(el,selected.has(node.id)?[...selected]:[node.id]);};el.onkeydown=e=>{if(e.target!==el)return;if(e.key==='Enter'||e.key===' '){e.preventDefault();activate();}if(e.key==='F2'){e.preventDefault();run(()=>rename(node.id));}if(e.key==='Delete'){e.preventDefault();run(()=>remove(selected.has(node.id)?[...selected]:[node.id]));}if(e.key==='ContextMenu'||e.key==='F10'&&e.shiftKey){e.preventDefault();showMenu(el,[node.id]);}if(e.key==='ArrowRight'&&folder){expanded.add(node.id);render();}if(e.key==='ArrowLeft'&&folder){expanded.delete(node.id);render();}if(e.key==='ArrowDown'||e.key==='ArrowUp'){e.preventDefault();const rows=[...tree.querySelectorAll('.kft-row')];rows[rows.indexOf(el)+(e.key==='ArrowDown'?1:-1)]?.focus();}};
      el.ondragstart=e=>{host.classList.add('is-dragging');dragIds=selected.has(node.id)?[...selected]:[node.id];e.dataTransfer.setData('application/x-mindstellar-tree',JSON.stringify(dragIds));e.dataTransfer.effectAllowed='move';};el.ondragend=()=>host.classList.remove('is-dragging');el.ondragover=e=>{if(!e.dataTransfer.types.includes('application/x-mindstellar-tree'))return;e.preventDefault();const ratio=(e.clientY-el.getBoundingClientRect().top)/el.getBoundingClientRect().height;el.dataset.drop=folder&&ratio>.25&&ratio<.75?'inside':ratio>.5?'after':'before';};el.ondragleave=()=>delete el.dataset.drop;el.ondrop=e=>{if(!e.dataTransfer.types.includes('application/x-mindstellar-tree'))return;e.preventDefault();e.stopPropagation();const position=el.dataset.drop;delete el.dataset.drop;run(async()=>{const ids=JSON.parse(e.dataTransfer.getData('application/x-mindstellar-tree')||'[]');const parentId=position==='inside'?node.id:model.parent(node.id);const siblings=model.children(parentId);const before=position==='before'?node.id:position==='after'?siblings[siblings.findIndex(n=>n.id===node.id)+1]?.id:null;await move(ids,parentId,before);});};tree.append(el);if(folder&&expanded.has(node.id)&&!favorites){if(editing&&!editing.id&&editing.parentId===node.id)draftRow(depth+1);model.children(node.id).forEach(n=>row(n,depth+1));}};
    const draftRow=depth=>{const el=doc.createElement('div');el.className='kft-row kft-draft';el.style.setProperty('--depth',depth);const glyph=doc.createElement('span');glyph.className='kft-glyph';glyph.innerHTML=svg(editing.kind==='folder'?'folder':'file');el.append(glyph);editRow(el);tree.append(el);};if(editing&&!editing.id&&!editing.parentId)draftRow(0);
    const nodes=favorites?[...model.folders.map(f=>({...f,kind:'folder'})),...getDocs().map(d=>({...d,...model.files[d.id],kind:'file'}))].filter(n=>n.favorite):model.children(null);nodes.forEach(n=>row(n,0));if(!nodes.length){const empty=doc.createElement('p');empty.className='kft-empty';empty.textContent=favorites?'暂无收藏':'暂无文件';tree.append(empty);}const root=button('选择知识库根目录','folder',()=>options.onChooseRoot?options.onChooseRoot():toast('此操作暂不可用'),'kft-root-drop');root.title=rootPath||'选择知识库根目录';root.append(doc.createTextNode('知识库根目录'));root.ondragover=e=>{if(e.dataTransfer.types.includes('application/x-mindstellar-tree')){e.preventDefault();root.classList.add('is-over');}};root.ondragleave=()=>root.classList.remove('is-over');root.ondrop=e=>{if(!e.dataTransfer.types.includes('application/x-mindstellar-tree'))return;e.preventDefault();e.stopPropagation();run(()=>move(JSON.parse(e.dataTransfer.getData('application/x-mindstellar-tree')||'[]'),null));};host.append(root);
  }
  const outside=e=>{if(menu&&!menu.contains(e.target))closeMenu();};const key=e=>{if(e.key==='Escape')closeMenu();if(menu&&['ArrowDown','ArrowUp'].includes(e.key)){e.preventDefault();const buttons=[...menu.querySelectorAll('button')];buttons[(buttons.indexOf(doc.activeElement)+(e.key==='ArrowDown'?1:buttons.length-1))%buttons.length]?.focus();}};
  const sync=e=>{if(e.key===FILE_TREE_STORAGE_KEY){model=createFileTreeModel(read(),getDocs(),options.getFolders?.());render();}};
  doc.addEventListener('pointerdown',outside);doc.addEventListener('keydown',key);win.addEventListener('storage',sync);
  const api={render,newFolder,rename,move,setRootPath(path){rootPath=String(path||'');const root=host.querySelector('.kft-root-drop');if(root)root.title=rootPath||'选择知识库根目录';},getActualPath:actualPath,reveal(id){model=createFileTreeModel(model.snapshot(),getDocs(),options.getFolders?.());favorites=false;let p=model.parent(id);while(p){expanded.add(p);p=model.parent(p);}render();host.querySelector(`[data-node-id="${win.CSS.escape(id)}"]`)?.scrollIntoView({block:'nearest'});},showFavorites(value=true){favorites=value;render();},placeFile(id,parentId=null){model=createFileTreeModel(model.snapshot(),getDocs(),options.getFolders?.());model.move([id],parentId);if(parentId)expanded.add(parentId);persist();render();},getPath:id=>model.path(id),getNode:id=>model.folders.find(f=>f.id===id)||getDocs().find(d=>d.id===id),getMetadata:()=>model.snapshot(),restoreMetadata(value){model=createFileTreeModel(value,getDocs(),options.getFolders?.());persist();render();},destroy(){destroyed=true;win.clearTimeout(openTimer);closeMenu();doc.removeEventListener('pointerdown',outside);doc.removeEventListener('keydown',key);win.removeEventListener('storage',sync);host.replaceChildren();}};
  render();return api;
}
