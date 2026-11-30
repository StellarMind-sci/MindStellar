// Shared, local line icons. Never interpolate model or file content into SVG.
const paths={
 info:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 11v6 M12 7v1',
 save:'M5 3h12l4 4v14H3V3h2z M7 3v6h10V3 M7 21v-8h10v8',
 copy:'M8 8h12v13H8z M4 16H2V2h13v3',edit:'M4 20l4-1L20 7l-4-4L4 15v5z M13 6l5 5',trash:'M3 6h18 M9 6V3h6v3 M6 6v15h12V6 M10 10v7 M14 10v7',
 sparkles:'M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5L12 3z M20 2v4 M18 4h4',
 brain:'M12 5c-3-4-8-1-6 3-4 1-4 6-1 7-2 4 4 7 7 3V5z M12 5c3-4 8-1 6 3 4 1 4 6 1 7 2 4-4 7-7 3 M8 8l1 3-3 2 M16 8l-1 3 3 2 M8 17l1-3 M16 17l-1-3',
 settings:'M10 3h4l1 3 3 1 3 3v4l-3 1-1 3-3 3h-4l-1-3-3-1-3-3v-4l3-1 1-3z M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8',
 chat:'M4 4h16v13H9l-5 4V4z M8 8h8 M8 12h5',
 plus:'M12 5v14 M5 12h14',minus:'M5 12h14',maximize:'M5 9V5h4 M15 5h4v4 M19 15v4h-4 M9 19H5v-4',close:'M6 6l12 12 M18 6L6 18',
 send:'M21 3L9 15 M21 3l-6 18-6-6-6-6 18-6z',stop:'M6 6h12v12H6z',
 mic:'M9 5a3 3 0 0 1 6 0v7a3 3 0 0 1-6 0V5z M5 10v2a7 7 0 0 0 14 0v-2 M12 19v3 M8 22h8',
 attach:'M8 12l7-7a4 4 0 0 1 6 6L11 21a6 6 0 0 1-8-8L13 3 M7 15l9-9',
 file:'M5 3h9l5 5v13H5V3z M14 3v6h5 M8 13h8 M8 17h6',
 calendar:'M4 5h16v16H4V5z M4 10h16 M8 2v6 M16 2v6 M8 14h3 M14 14h2 M8 18h3',
 chart:'M4 3v18h17 M8 16v-5 M13 16V6 M18 16V9',
 book:'M12 5C8 2 5 3 3 4v16c3-2 6-1 9 1 3-2 6-3 9-1V4c-2-1-5-2-9 1v16',
 modes:'M5 6h14 M5 12h14 M5 18h14 M9 3v6 M15 9v6 M9 15v6',
 check:'M5 12l4 4L20 5',volume:'M4 9h4l5-5v16l-5-5H4V9z M17 8a6 6 0 0 1 0 8 M20 5a10 10 0 0 1 0 14',
 shield:'M12 3l8 3v6c0 5-8 9-8 9s-8-4-8-9V6l8-3z M8 12l3 3 5-6',
 clock:'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18 M12 7v5l4 2',
 link:'M9 15l6-6 M8 16l-1 1a4 4 0 0 1-6-6l4-4a4 4 0 0 1 6 0 M13 17a4 4 0 0 0 6 0l4-4a4 4 0 0 0-6-6l-1 1',
 refresh:'M20 7v5h-5 M4 17v-5h5 M5 7a8 8 0 0 1 14-2l1 2 M4 17l1 2a8 8 0 0 0 14-2',
 external:'M14 3h7v7 M21 3L10 14 M10 5H4v16h16v-6',
 chevron:'M8 10l4 4 4-4'
};
export function advisorIcon(name){return `<svg class="advisor-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]||paths.sparkles}"/></svg>`;}

export function advisorUsageView(data={}){
 const account=data.usage?.account,age=Date.now()-Date.parse(account?.observedAt),foreign=Boolean(account?.connectionId&&account.connectionId!==data.config?.connectionId||account?.model&&account.model!==data.config?.model),stale=account?.freshness==='stale'||Boolean(account?.observedAt&&(!Number.isFinite(age)||age>90000||age< -60000));
 const view={label:data.config?.authMode==='chatgpt'?'ChatGPT 套餐':'用量未查询',ratio:null,stale,manageUrl:data.config?.authMode==='chatgpt'?'https://chatgpt.com/settings/usage':null};
 if(!account||account.status!=='available'||foreign)return view;
 const entries=Array.isArray(account.entries)?account.entries:[];
 const balance=entries.find(e=>e.kind==='balance'&&Number.isFinite(e.value)&&typeof e.unit==='string');
 if(balance)view.label='余额 '+balance.value+' '+balance.unit;
 const limit=entries.find(e=>e.kind==='key_limit'&&Number.isFinite(e.value)&&e.value>0);
 const remaining=entries.find(e=>e.kind==='key_limit_remaining'&&Number.isFinite(e.value)&&e.value>=0);
 if(limit&&remaining&&limit.unit===remaining.unit&&limit.source&&limit.source===remaining.source&&limit.window&&limit.window===remaining.window&&remaining.value<=limit.value){view.label='密钥剩余 '+remaining.value+' '+remaining.unit;if(!stale&&!account.isEstimated&&!limit.isEstimated&&!remaining.isEstimated&&account.observedAt)view.ratio=remaining.value/limit.value;}
  const quota=entries.filter(e=>e.kind==='quota_used'&&e.unit==='%'&&Number.isFinite(e.value)&&e.value>=0&&e.value<=100).sort((a,b)=>b.value-a.value)[0];
 if(quota){view.label='套餐已用 '+quota.value+'% · '+quota.window;if(!stale&&account.observedAt&&!account.isEstimated&&!quota.isEstimated)view.ratio=Math.max(0,Math.min(1,1-quota.value/100));}
 if(stale)view.label+='（已过期）';return view;
}

export async function readAdvisorFile(file){
 if(!file||!/^.+\.(txt|md|markdown|json|csv)$/i.test(file.name))throw new Error('不支持的文件格式：请选择 TXT、Markdown、JSON 或 CSV');
 if(file.size>1048576)throw new Error('单个文件不能超过 1 MiB');
 let text;try{text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());}catch{throw new Error('文件不是有效的 UTF-8 文本');}
 if(text.length>100000)throw new Error('附件文本不能超过 100000 字符');
 return {kind:'file',name:file.name,label:file.name,size:file.size,text};
}
