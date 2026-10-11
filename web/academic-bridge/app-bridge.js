(()=>{
 if(!document.querySelector('#page-timetable')||!document.title.includes('MindStellar'))return;
 document.addEventListener('mindstellar-academic-ping',()=>{
  chrome.runtime.sendMessage({type:'register-app'},response=>{if(!chrome.runtime.lastError&&response?.ok)document.dispatchEvent(new CustomEvent('mindstellar-academic-ready'));});
 });
 chrome.runtime.onMessage.addListener((message,sender,respond)=>{
  if(message.type!=='timetable'||sender.id!==chrome.runtime.id)return;
  if(!document.querySelector('#timetable-import-modal.open')||document.querySelector('#timetable-source-academic')?.hidden){respond({ok:false,error:'请先在知星打开“导入 → 教务导入”，然后重试。'});return;}
  document.dispatchEvent(new CustomEvent('mindstellar-academic-result',{detail:message.payload}));respond({ok:true});
 });
})();
