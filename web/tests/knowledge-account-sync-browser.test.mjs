import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {startChrome} from './helpers/chrome-browser.mjs';

// Two independent browser origins exercise real IndexedDB and File objects. The relay
// implements the host's row API and can withhold a part to simulate interrupted delivery.
test('account-scoped knowledge records replay while the plugin is closed, with intact files and draft concurrency', {timeout:100000},async()=>{
 const rows=new Map();let serial=0,withhold=false;
 const server=createServer(async(req,res)=>{
  try{
   const u=new URL(req.url,'http://localhost');
   if(u.pathname==='/rows'){
    const owner=u.searchParams.get('owner');if(!rows.has(owner))rows.set(owner,new Map());
    const records=rows.get(owner);
    if(req.method==='POST'){
     let body='';for await(const part of req)body+=part;
     for(const row of JSON.parse(body)){row.stamp=String(++serial).padStart(13,'0')+'-'+crypto.randomUUID();records.set(row.key,row);}
    }
    res.setHeader('content-type','application/json');res.end(JSON.stringify([...records.values()].filter(r=>!(withhold&&r.key.includes('/part/')&&r.key.endsWith('/1')))));return;
   }
   if(u.pathname.startsWith('/modules/')&&/^\/modules\/[\w-]+\.mjs$/.test(u.pathname)){
    res.setHeader('content-type','application/javascript');res.end(await readFile(new URL('..'+u.pathname,import.meta.url)));return;
   }
   res.setHeader('content-type','text/html;charset=utf-8');
   res.end(`<meta charset="utf-8"><script>window.addEventListener('error',e=>window.setupError=e.message);window.addEventListener('unhandledrejection',e=>window.setupError=String(e.reason))</script><script type="module">
    const owner=new URL(location.href).searchParams.get('owner')||null;
    window.__mindstellarStudyOwner=owner;
    if(owner)localStorage.setItem('mindstellar.study.owner',owner);else localStorage.removeItem('mindstellar.study.owner');
    const store=window.store=await import('/modules/knowledge-workspace-store.mjs');
    const {startKnowledgeSync}=await import('/modules/knowledge-account-sync.mjs');
    const endpoint='/rows?owner='+encodeURIComponent(owner),listeners=new Set();
    const sync={owner,rows:()=>fetch(endpoint).then(r=>r.json()),async write(entries){await fetch(endpoint,{method:'POST',body:JSON.stringify(entries)});},
      subscribe(fn){listeners.add(fn);return ()=>listeners.delete(fn);}};
    window.pull=async()=>{for(const row of await sync.rows())for(const fn of listeners)fn(row);};
    window.start=()=>startKnowledgeSync(sync,window);window.ready=true;
   </script>`);
  }catch(e){console.error('Test server',req.url,e.message);res.statusCode=500;res.end(String(e));}
 });
 await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve));let b;
 try{
  b=await startChrome();await b.call('Network.setBlockedURLs',{urls:['https://*']});const port=server.address().port;
  const visit=async(host,owner)=>{
   await b.call('Page.navigate',{url:'http://'+host+':'+port+'/?owner='+owner});
   await b.waitFor("window.ready===true||Boolean(window.setupError)");
   assert.equal(await b.run("window.setupError||''"),'');
  };
  const wait=async expression=>{
   for(let i=0;i<90;i++){if(await b.run(expression))return;await new Promise(r=>setTimeout(r,80));}
   assert.fail('timeout: '+expression);
  };
  await visit('127.0.0.1','');
  await b.run("store.saveDocument({id:'guest-note',name:'访客笔记',type:'note',text:'保留在原数据库'})");
  await visit('127.0.0.1','alpha');
  assert.equal(await b.run("store.listRecords('documents').then(r=>r.length)"),0);
  await b.run(`(async()=>{
   const bytes=Uint8Array.from({length:245000},(_,i)=>i%251);
   await store.addRecord('media',{id:'image',name:'figure.png',kind:'image',file:new File([bytes],'figure.png',{type:'image/png'})});
   await store.saveDocument({id:'doc',name:'笔记',type:'note',text:'正文 {{media:image}}',group:'课程',nativeRoot:'NEVER-UPLOAD',sourceUrl:'file:///private',saved:true});
  })()`);
  // Reload before the host worker starts. The knowledge editor is never opened.
  await visit('127.0.0.1','alpha');await b.run("start();true");
  await wait("fetch('/rows?owner=alpha').then(r=>r.json()).then(rows=>rows.some(r=>r.key==='knowledge/documents/doc')&&rows.some(r=>r.key==='knowledge/media/image'))");
  assert.doesNotMatch(JSON.stringify([...rows.get('alpha').values()]),/NEVER-UPLOAD|file:\/\/\/private/);
  withhold=true;
  await visit('localhost','alpha');await b.run('start();true');
  await wait("store.getRecord('documents','doc').then(r=>r?.text==='正文 {{media:image}}')");
  assert.equal(await b.run("store.getRecord('media','image').then(Boolean)"),false);
  withhold=false;await b.run('pull()');
  await wait("store.getRecord('media','image').then(r=>r?.file?.size===245000)");
  assert.ok(await b.run("store.getRecord('media','image').then(async r=>r.file.name==='figure.png'&&new Uint8Array(await r.file.arrayBuffer()).every((n,i)=>n===i%251))"));
  await b.run("store.getRecord('documents','doc').then(r=>store.saveDocument({...r,text:'另一设备已更新'}))");
  await wait("fetch('/rows?owner=alpha').then(r=>r.json()).then(rows=>rows.some(r=>r.key==='knowledge/documents/doc'&&r.value.record.text==='另一设备已更新'))");
  await visit('127.0.0.1','alpha');await b.run('start();true');
  await wait("store.getRecord('documents','doc').then(r=>r?.text==='另一设备已更新')");
  assert.match(await b.run("store.saveDocument({id:'doc',name:'笔记',type:'note',text:'未保存的旧草稿',revision:1}).then(()=>'',e=>e.message)"),/草稿仍保留/);
  await b.run("store.getRecord('documents','doc').then(r=>store.updateDocument(r.id,r.revision,old=>({...old,deleted:true})))");
  await wait("fetch('/rows?owner=alpha').then(r=>r.json()).then(rows=>rows.some(r=>r.key==='knowledge/documents/doc'&&r.value.record.deleted))");
  await visit('localhost','alpha');await b.run('start();true');
  await wait("store.getRecord('documents','doc').then(r=>r?.deleted)");
  await visit('localhost','beta');await b.run('start();true');
  assert.equal(await b.run("store.listRecords('documents').then(r=>r.length)"),0);
  assert.match(await b.run("import('/modules/knowledge-native.mjs').then(m=>m.knowledgeNativeSession()).then(()=>'',e=>e.message)"),/独立的知识库/);
  await visit('127.0.0.1','');
  assert.equal(await b.run("store.listRecords('documents').then(r=>r.map(x=>x.id).join())"),'guest-note');
 }finally{await b?.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
});
