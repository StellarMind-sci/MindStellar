// Runs in the extension's isolated world in one explicitly authorized top-level document.
export function inspectOrAct(expectedUrl, session, command) {
  if (location.href !== expectedUrl || window !== window.top) return {error:'网页已切换，请重新读取'};
  const visible = el => !el.closest('[hidden],[inert],[aria-hidden="true"]') && el.getClientRects().length > 0 &&
    getComputedStyle(el).visibility === 'visible';
  const label = el => (el.getAttribute('aria-label') || el.labels?.[0]?.innerText || el.getAttribute('placeholder') ||
    (el.matches('input,textarea') ? (el.type==='submit'?el.value:'') : el.innerText) || '').trim().slice(0,120);
  const sensitive = /pass(word|code)?|secret|token|auth|one.time|credit|card|cvv|otp|pin\b|email|phone|address|password|验证码|密码|口令|令牌|卡号|支付|邮箱|电话|身份证|密钥/i;
  const sensitiveForm = el => el.form?.querySelector('input[type=password],input[autocomplete^="cc-"],input[autocomplete="one-time-code"]');
  const pagination = el => {
    const navigation=el.closest('nav,[role=navigation]');
    return !!navigation && /分页|翻页|页码|pagination|page navigation/i.test(navigation.getAttribute('aria-label')||'');
  };
  function describe(el) {
    if (!visible(el) || el.matches(':disabled,[aria-disabled=true]') || el.closest('[contenteditable]:not([contenteditable=false])')) return null;
    const text = label(el);
    if (!text) return null;
    if (el.matches('h1,h2,h3,h4,h5,h6')) return {kind:'jump',label:text};
    if (el.matches('a[href]')) {
      let url;
      try {url = new URL(el.href);} catch {return null;}
      if (!['http:','https:'].includes(url.protocol) || url.origin !== location.origin || url.username || url.password || el.hasAttribute('download')) return null;
      const sameDocument=url.pathname===location.pathname && url.search===location.search && !!url.hash;
      const safeQuery=[...url.searchParams].every(([key,value])=>['page','p','offset'].includes(key)&&/^\d{1,7}$/.test(value));
      const sensitiveRoute=/delete|remove|logout|signout|payment|purchase|checkout|unsubscribe|revoke|confirm|submit|管理|删除|提交|购买/i.test(url.pathname+' '+text);
      const paging=!sensitiveRoute&&safeQuery&&pagination(el) && (url.pathname===location.pathname || /\/page\/\d+\/?$/.test(url.pathname));
      const article=!sensitiveRoute&&safeQuery&&el.closest('article,main') && /^\/(articles?|chapters?|docs?|wiki)\/[\w%./-]+\/?$/i.test(url.pathname);
      return {kind:'follow',label:text,href:url.href,important:!(sameDocument||paging||article)};
    }
    if (el.matches('summary') && el.parentElement?.matches('details')) return {kind:'expand',label:text};
    if (el.matches('input[type="text"],input:not([type]),input[type="search"],textarea')) {
      const descriptor = [el.name,el.id,el.autocomplete,el.placeholder,text].join(' ');
      if (el.readOnly || sensitive.test(descriptor) || sensitiveForm(el)) return null;
      return {kind:'fill',label:text};
    }
    if (!el.matches('button,input[type="submit"]') || sensitiveForm(el)) return null;
    if (/^(保存|提交|发送|发布|删除|确认购买|下单|save|submit|send|post|delete|place order)$/i.test(text)) {
      const form=el.form;
      if(form){
        const destination=new URL(el.getAttribute('formaction')||form.action||location.href,document.baseURI);
        if(destination.origin!==location.origin || !['','_self'].includes(el.formTarget || form.target))return null;
      }
      return {kind:'click',label:text,important:true};
    }
    const controlled=document.getElementById(el.getAttribute('aria-controls')||'');
    if (controlled && el.getAttribute('role')==='tab' && controlled.getAttribute('role')==='tabpanel' && !el.form) return {kind:'click',label:text};
    if(pagination(el) && !el.form && /^(上一页|下一页|上一题|下一题|next|previous)$/i.test(text))return {kind:'click',label:text};
    if (el.hasAttribute('aria-expanded') && /展开|收起|目录|更多|expand|collapse|more/i.test(text) && !el.form) return {kind:'expand',label:text,important:!controlled};
    // A labelled native button can still run website code. Restrict ordinary clicks to
    // familiar reading/navigation controls. Other recognized writes need explicit approval.
    if (/^(上一页|下一页|展开全文|查看更多|显示更多|收起|下一题|上一题|next|previous|show more|read more)$/i.test(text) && !el.form) return {kind:'click',label:text,important:true};
    return null;
  }
  if (['read','capture','reference'].includes(command.action)) {
    const manual=command.action!=='read',complete=command.action==='capture';
    const items = new Map(), headings = [], links = [], controls = [];
    const state = {session,items};
    if(!manual)globalThis.__mindstellarPageTargets = state;
    for (const el of manual?[]:document.querySelectorAll('h1,h2,h3,h4,h5,h6,a[href],summary,input,textarea,button')) {
      if (items.size >= 160) break;
      const detail = describe(el);
      if (!detail) continue;
      const id = crypto.randomUUID();
      const entry = {id,label:detail.label,kind:detail.kind,...(detail.important?{important:true}:{})};
      items.set(id,{el,detail:JSON.stringify(detail)});
      (detail.kind === 'jump' ? headings : detail.kind === 'follow' ? links : controls).push(entry);
    }
    const walker = document.createTreeWalker(document.body,NodeFilter.SHOW_TEXT);
    const limit=complete?1000000:60000;
    let text = '', visited = 0, truncated=false;
    for (let node; (node = walker.nextNode());) {
      if(++visited>(complete?250000:30000)){truncated=true;break;}
      const el = node.parentElement, part = node.textContent.trim();
      if (!part || !el || el.closest('script,style,noscript,template,textarea,input,select,[contenteditable]') || !visible(el)) continue;
      if(text.length+part.length>limit){text+=part.slice(0,Math.max(0,limit-text.length));truncated=true;break;}
      text += part + '\n';
    }
    if(complete&&truncated)return {error:'网页内容过长，请选择要摘录的部分后重试'};
    return {title:document.title.slice(0,300),url:location.href,text:text.trim(),truncated,headings,links,controls};
  }
  const state = globalThis.__mindstellarPageTargets;
  if (state?.session !== session) return {error:'请重新读取当前网页后操作'};
  if (command.action === 'scroll' && ['up','down'].includes(command.direction)) {
    window.scrollBy(0,innerHeight * .8 * (command.direction === 'up' ? -1 : 1));return {ok:true};
  }
  const target = state.items.get(command.id), el = target?.el, detail = el?.isConnected && describe(el);
  if (!detail || JSON.stringify(detail) !== target.detail || detail.kind !== command.action) return {error:'页面控件已变化，请重新读取'};
  if (detail.important) {
    // Keep the payload/fingerprint private in the isolated world. The advisor only gets a summary.
    const form=el.form;
    const snapshot=JSON.stringify([detail,el.outerHTML,form?.action,form?.method,form?.target,
      form ? Array.from(form.elements,node=>[node.name,node.type,node.value,node.checked,node.disabled,
        node.selectedOptions?Array.from(node.selectedOptions,o=>o.value):null,
        node.files?Array.from(node.files,f=>[f.name,f.size,f.lastModified]):null]):null]);
    if (!command.confirmed) {
      target.approval={form,snapshot};
      const fields=form?Array.from(form.elements).filter(node=>node.name && !node.disabled && node.type!=='hidden' && !sensitive.test([node.name,node.autocomplete].join(' '))).slice(0,4)
        .map(node=>(node.labels?.[0]?.innerText||node.name).slice(0,35)+'：'+String(node.value||'').slice(0,65)):[];
      return {approvalRequired:true,summary:[detail.label,detail.kind==='follow'?new URL(detail.href).pathname:location.hostname,...fields].join(' · ').slice(0,420)};
    }
    if(target.approval?.form!==form || target.approval?.snapshot!==snapshot)return {error:'操作内容已变化，请重新核对后确认'};
    delete target.approval;
  }
  if (command.action === 'jump') el.scrollIntoView({block:'start'});
  if (command.action === 'expand') {
    if (el.matches('summary')) el.parentElement.open = true;
    else if (el.getAttribute('aria-expanded') === 'false') el.click();
  }
  if (command.action === 'follow') location.assign(detail.href);
  if (command.action === 'fill') {
    if (typeof command.value !== 'string' || command.value.length > 2000) return {error:'填写内容过长，请缩短后重试'};
    el.value = command.value;
    el.dispatchEvent(new Event('input',{bubbles:true}));
    el.dispatchEvent(new Event('change',{bubbles:true}));
  }
  if (command.action === 'click') {state.items.delete(command.id);el.click();}
  return {ok:true};
}
