import {advisorUsageView} from './ai-advisor-ui.mjs';
const escape=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
const count=value=>Number.isFinite(value)&&value>=0?value:0;
const number=value=>new Intl.NumberFormat('zh-CN',{maximumFractionDigits:2}).format(value);
const valid=entry=>entry&&Number.isFinite(entry.value)&&typeof entry.unit==='string';
const card=(label,value,unit='token')=>`<div class="au-card"><span>${escape(label)}</span><strong>${number(value)}</strong><small>${escape(unit)}</small></div>`;
function meter(label,used){return `<div class="au-meter" role="meter" aria-label="${escape(label)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${used}" aria-valuetext="已用 ${number(used)}%"><span style="width:${used}%"></span></div>`;}
function trend(daily){
 const rows=Object.entries(daily||{}).filter(([day,value])=>/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(value?.totalTokens)&&value.totalTokens>=0).sort(([a],[b])=>a.localeCompare(b)).slice(-7);
 if(rows.length<2)return '';
 const max=Math.max(...rows.map(([,value])=>value.totalTokens));
 return `<div class="au-trend"><h3>每日请求用量</h3><p>最近 ${rows.length} 个有记录的日期 · token</p><div class="au-columns" aria-hidden="true">${rows.map(([day,value])=>`<div class="au-column"><span>${number(value.totalTokens)}</span><div class="au-column-track"><i style="height:${max?value.totalTokens/max*100:0}%"></i></div><small>${escape(day.slice(5))}</small></div>`).join('')}</div><details class="au-details"><summary>查看每日数值</summary><table><caption>每日请求 token</caption><thead><tr><th scope="col">日期</th><th scope="col">总量</th></tr></thead><tbody>${rows.map(([day,value])=>`<tr><th scope="row">${escape(day)}</th><td>${number(value.totalTokens)}</td></tr>`).join('')}</tbody></table></details></div>`;
}
function accountHTML(data,account){
 const heading='<h3>账户余额与额度</h3>';
 const foreign=Boolean(account?.connectionId&&account.connectionId!==data.config?.connectionId||account?.model&&account.model!==data.config?.model);
 if(foreign)return heading+'<p>连接或模型已切换，请刷新当前账户用量。</p>';
 if(!account||account.status==='unsupported')return heading+'<p>该厂商暂不支持自动查询。请打开上方官方用量页。</p>';
 if(account.status!=='available')return heading+'<p>账户用量暂不可用，请刷新后重试。</p>';
 const view=advisorUsageView({...data,usage:{...data.usage,account}}),dated=Boolean(account.observedAt)&&Number.isFinite(Date.parse(account.observedAt));
 const entries=(Array.isArray(account.entries)?account.entries:[]).filter(valid),estimated=account.isEstimated===true;
 const state=view.stale?'数据已过期 · 请刷新':estimated?'估算数据':!dated?'读取时间未核实':'已读取账户数据';
 let body=`<p class="au-state">${state}</p>`,cards='';
 for(const entry of entries.filter(e=>e.kind==='balance'))cards+=card('账户余额'+(entry.isEstimated?'（估算）':''),entry.value,entry.unit);
 if(cards)body+=`<div class="au-cards au-account-cards">${cards}</div>`;
 const current=!view.stale&&!estimated&&dated;
 for(const entry of entries.filter(e=>e.kind==='quota_used'&&e.unit==='%'&&e.value>=0&&e.value<=100)){
  const label=(entry.window||'套餐额度')+' · 已用 '+number(entry.value)+'%';
  body+=`<div class="au-quota"><div class="au-quota-label"><span>${escape(label)}${entry.isEstimated?'（估算）':''}</span><strong>剩余 ${number(100-entry.value)}%</strong></div>${current&&!entry.isEstimated?meter(label,entry.value):''}</div>`;
 }
 const limit=entries.find(e=>e.kind==='key_limit'&&e.value>0),remaining=entries.find(e=>e.kind==='key_limit_remaining'&&e.value>=0);
 if(limit&&remaining&&limit.unit===remaining.unit&&limit.source&&limit.source===remaining.source&&limit.window&&limit.window===remaining.window&&remaining.value<=limit.value){
  const used=(1-remaining.value/limit.value)*100,label=`${limit.window} · 密钥剩余 ${number(remaining.value)} / ${number(limit.value)} ${remaining.unit}`;
  body+=`<div class="au-quota"><div class="au-quota-label">${escape(label)}${limit.isEstimated||remaining.isEstimated?'（估算）':''}</div>${current&&!limit.isEstimated&&!remaining.isEstimated?meter(label,used):''}</div>`;
 }
 if(!cards&&!body.includes('au-quota'))body+='<p>厂商未返回可展示的余额或额度。</p>';
 const metadata=[['来源',account.source],['读取时间',account.observedAt],['时间窗',account.window],['单位',account.unit]];
 for(const entry of entries){if(entry.source)metadata.push(['明细来源',entry.source]);if(entry.window)metadata.push(['明细时间窗',entry.window]);}
 const unique=[...new Map(metadata.filter(([,value])=>value!==undefined&&value!==null&&value!=='').map(row=>[JSON.stringify(row),row])).values()];
 if(unique.length)body+=`<details class="au-details"><summary>查看数据来源</summary><dl>${unique.map(([label,value])=>`<dt>${escape(label)}</dt><dd>${escape(value)}</dd>`).join('')}</dl></details>`;
 return heading+body;
}
/** Render only escaped labels and finite numeric chart coordinates. Request totals are project-wide. */
export function renderAdvisorUsage(data={},account=data.usage?.account){
 const own=data.usage||{},input=count(own.inputTokens),output=count(own.outputTokens),total=Math.max(count(own.totalTokens),input+output),other=Math.max(0,total-input-output);
 const parts=[['input','输入',input],['output','输出',output],['other','未分类',other]].filter(([,label,value])=>value>0);
 const description=`总计 ${number(total)} token；`+parts.map(([,label,value])=>`${label} ${number(value)}`).join('，');
 return `<div class="advisor-usage"><h3>本项目请求统计</h3><p>累计 token · 包含本项目各连接的请求</p><div class="au-cards au-request-cards">${card('输入',input)}${card('输出',output)}${card('总计',total)}</div>${total?`<div class="au-stack" role="img" aria-label="${escape(description)}">${parts.map(([key,label,value])=>`<span data-usage-segment="${key}" style="width:${value/total*100}%"></span>`).join('')}</div><div class="au-legend">${parts.map(([key,label,value])=>`<span><i class="au-dot au-${key}"></i>${label} ${number(value)}</span>`).join('')}</div>`:'<p class="au-empty">暂无请求记录</p>'}${trend(own.daily)}<div class="au-account">${accountHTML(data,account)}</div></div>`;
}
export const advisorUsageStyles=`.advisor-settings [data-as-usage]{background:transparent;padding:0;white-space:normal;color:var(--text,var(--text-muted))}.advisor-usage h3{font-size:calc(13px * var(--appearance-font-scale, 1));font-weight:600;margin:0 0 6px}.advisor-usage .au-cards{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;margin:14px 0}.advisor-usage .au-card{min-width:0;border:1px solid var(--border);border-radius:14px;padding:13px;background:var(--bg-card)}.advisor-usage .au-card span,.advisor-usage .au-card small{display:block;font-size:calc(11px * var(--appearance-font-scale, 1));color:var(--text-muted);overflow-wrap:anywhere}.advisor-usage .au-card strong{display:block;font-size:calc(22px * var(--appearance-font-scale, 1));line-height:1.5;font-weight:600;color:var(--accent-ink);font-variant-numeric:tabular-nums;white-space:nowrap;overflow-x:auto}.advisor-usage .au-stack,.advisor-usage .au-meter{display:flex;height:12px;border-radius:20px;overflow:hidden;background:var(--accent-soft)}.advisor-usage [data-usage-segment=input],.advisor-usage .au-input,.advisor-usage .au-meter>span{background:var(--accent)}.advisor-usage [data-usage-segment=output],.advisor-usage .au-output{background:var(--accent)}.advisor-usage [data-usage-segment=other],.advisor-usage .au-other{background:var(--accent-soft)}.advisor-usage .au-legend{display:flex;gap:8px 18px;flex-wrap:wrap;font-size:calc(11px * var(--appearance-font-scale, 1));margin:8px 0;color:var(--accent-ink)}.advisor-usage .au-dot{display:inline-block;width:8px;height:8px;border-radius:50%;margin-right:5px}.advisor-usage .au-trend,.advisor-usage .au-account{border-top:1px solid var(--border);margin-top:20px;padding-top:16px}.advisor-usage .au-columns{display:flex;gap:8px;margin:14px 0 8px}.advisor-usage .au-column{flex:1;min-width:0;text-align:center;font-size:calc(10px * var(--appearance-font-scale, 1));color:var(--text-muted)}.advisor-usage .au-column-track{height:70px;display:flex;align-items:flex-end;justify-content:center;margin:5px 0;background:var(--bg-card);border-radius:5px}.advisor-usage .au-column i{display:block;width:65%;max-width:42px;background:var(--accent);border-radius:4px 4px 0 0}.advisor-usage .au-quota{margin:13px 0}.advisor-usage .au-quota-label{display:flex;justify-content:space-between;gap:8px;flex-wrap:wrap;font-size:calc(12px * var(--appearance-font-scale, 1));margin-bottom:7px}.advisor-usage .au-quota-label strong{font-weight:500}.advisor-settings .advisor-usage .au-details{border:0;border-radius:0;padding:0;margin:12px 0 0;background:transparent;font-size:calc(11px * var(--appearance-font-scale, 1))}.advisor-usage .au-details summary{font-size:calc(11px * var(--appearance-font-scale, 1));font-weight:400}.advisor-usage dl{display:grid;grid-template-columns:auto minmax(0,1fr);gap:5px 12px}.advisor-usage dd{margin:0;overflow-wrap:anywhere}.advisor-usage table{width:100%;text-align:left;border-collapse:collapse}.advisor-usage th,.advisor-usage td{padding:5px;border-bottom:1px solid var(--border)}.advisor-usage .au-state{font-size:calc(11px * var(--appearance-font-scale, 1))}.advisor-usage .au-account-cards{grid-template-columns:repeat(auto-fit,minmax(120px,1fr))}@media(max-width:600px){.advisor-usage .au-request-cards{grid-template-columns:repeat(2,minmax(0,1fr))}.advisor-usage .au-request-cards>.au-card:last-child{grid-column:1/-1}}@media(max-width:420px){.advisor-usage .au-cards{gap:8px}.advisor-usage .au-card{padding:9px}.advisor-usage .au-card strong{font-size:clamp(calc(14px * var(--appearance-font-scale,1)),calc(4.1vw * var(--appearance-font-scale,1)),calc(17px * var(--appearance-font-scale,1)))}.advisor-usage .au-request-cards>.au-card:last-child strong{font-size:calc(22px * var(--appearance-font-scale, 1))}.advisor-usage .au-columns{gap:4px}}
.advisor-usage [data-usage-segment=input],.advisor-usage .au-input,.advisor-usage .au-meter>span{background:var(--chart-1)}.advisor-usage [data-usage-segment=output],.advisor-usage .au-output{background:var(--chart-2)}.advisor-usage [data-usage-segment=other],.advisor-usage .au-other{background:var(--chart-3)}
`;

