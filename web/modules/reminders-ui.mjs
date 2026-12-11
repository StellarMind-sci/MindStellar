import {getVisibleHistory,HISTORY_RETENTION_OPTIONS} from "./reminders-history.mjs";
import {dismissInteractionLayer} from './interaction-motion.mjs';
import {normalizePresentation,patchSelectedRules} from "./reminders-selection.mjs";
import { experienceIcon } from "./experience-ui.mjs";
import { normalizeReminders } from "./reminders-domain.mjs";
import { sourceObject, sourceDates, dateKey, parseDate } from "./reminders-sources.mjs";
import { installReminderStyles } from "./reminders-styles.mjs";
import { repeatPresets, repeatPreset, reminderError, timezoneOptions } from "./reminders-ui-model.mjs";
const E = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
const types = { task: "任务", event: "事务", "important-day": "重要事件", timetable: "课表", custom: "自定义" };
const iconNames = {task:"check",event:"calendar","important-day":"sparkles",timetable:"calendar",custom:"bell"};
function ruleSummary(r) { const repeat=repeatPresets[r.repeat?.frequency] || frequencies[r.repeat?.frequency] || "一次性"; return r.kind === "condition" ? "条件满足时提醒" : [r.date, r.time, repeat].filter(Boolean).join(" · "); }
const metrics = { "overdue": "到指定钟点仍未完成", "learningMinutes": "今日学习分钟", "taskCount": "今日完成任务数", "goalRatio": "今日时长目标完成率（%）", "noLearning": "连续 N 天无学习", "noHealth": "连续 N 天无健康记录", "timer-ended": "专注结束", "task-completed": "任务完成", "timetable-start": "时间卡开始", "timetable-end": "时间卡结束" };
const frequencies = { once: "单次", daily: "每天", weekdays: "每周指定星期", monthly: "每月", yearly: "每年", "every-days": "每 N 天", "every-weeks": "每 N 周" };
const select = (name, items, value) => `<select name="${name}">${Object.entries(items).map(([v, t]) => `<option value="${E(v)}" ${v === String(value) ? "selected" : ""}>${E(t)}</option>`).join("")}</select>`;
const input = (name, type, value, extra = "") => `<input name="${name}" type="${type}" value="${E(value)}" ${extra}>`;
const check = (name, label, value) => `<label class="reminder-check"><input type="checkbox" name="${name}" ${value ? "checked" : ""}>${label}</label>`;
function createReminderUI(api, actions) {
  const icon = (name) => (api.icon || experienceIcon)(name);
  const icons = Object.fromEntries(Object.entries(iconNames).map(([key,name])=>[key,icon(name)]));
  let host, tab = "list", filter = "all", dialog, error = "", unavailable = false;
  let selecting=false;
  const selected=new Set();
  const eventDrafts=new Map();
  const bannerQueue=[];
  const clock = api.clock || Date.now;
  const safe = (fn) => async (...args) => {
    try {
      await fn(...args);
    } catch (e) {
      setError(reminderError(e));
      if (dialog?.querySelector("[data-editor-error]")) dialog.querySelector("[data-editor-error]").textContent = reminderError(e);
    }
  };
  function setError(value) {
    error = value ? reminderError(value) : "";
    if (host?.isConnected) render(host);
  }
  function render(target) {
    host = target;
    if (!host) return;
    installReminderStyles();
    const state = api.getState(), data = normalizeReminders(state.reminders);
    host.innerHTML = `<section class="reminders-center" data-reminders-center><h2 class="reminder-page-title">提醒</h2>${unavailable ? '<p class="reminder-error">当前环境不支持安全的跨标签调度，请使用 HTTPS 或 localhost 浏览器打开。规则仍可编辑保存。</p>' : ""}${error ? `<p role="alert" class="reminder-error">${E(error)}</p>` : ""}<nav class="reminder-tabs" role="tablist" aria-label="提醒页面">${[["list", "提醒", "bell"], ["history", "历史", "history"], ["settings", "高级选项", "settings"]].map(([v, t, glyph]) => `<button id="reminder-tab-${v}" role="tab" aria-controls="reminder-tab-panel" aria-selected="${tab===v}" tabindex="${tab===v?0:-1}" data-reminder-tab="${v}" aria-pressed="${tab === v}">${icon(glyph)}${t}</button>`).join("")}</nav><div id="reminder-tab-panel" role="tabpanel" aria-labelledby="reminder-tab-${tab}" data-reminder-content></div></section>`;
    host.querySelectorAll("[data-reminder-tab]").forEach((b) => b.onclick = () => {
      tab = b.dataset.reminderTab;
      render(host);
    });
    host.querySelector('[role=tablist]').onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key))return;
      e.preventDefault();const tabs=['list','history','settings'],i=tabs.indexOf(tab);
      tab=tabs[e.key==='Home'?0:e.key==='End'?2:(i+(e.key==='ArrowRight'?1:2))%3];render(host);host.querySelector('[aria-selected=true]').focus();
    };
    const content = host.querySelector("[data-reminder-content]");
    if (tab === "settings") {
      settings(content, data);
      return;
    }
    if (tab === "history") {
      const visibleHistory=getVisibleHistory(data,clock());
      content.innerHTML = visibleHistory.length ? [...visibleHistory].reverse().map((x) => `<article class="reminder-row"><strong>${E(x.title)}</strong><span class="reminder-muted">${E(new Date(x.at).toLocaleString())} · ${E({ delivered: "已提醒", quiet: "勿扰留存", missed: "已错过", handled: "已处理", skipped: "已跳过", snoozed: "稍后提醒", merged: "已合并" }[x.status] || x.status)}</span>${historyActions(x)}</article>`).join("") : '<p class="reminder-muted">还没有提醒记录。</p>';
      wireActions(content);
      return;
    }
    for(const id of selected)if(!data.rules.some(r=>r.id===id))selected.delete(id);
    content.innerHTML = `<div class="reminder-toolbar"><button data-reminder-new class="reminder-primary">${icon("plus")}新建提醒</button>${select("filter", { all: "全部提醒", active: "已启用", paused: "已暂停" }, filter)}<button data-important-manage>${icon("sparkles")}重要事件</button><button data-select-mode aria-pressed="${selecting}" title="多选提醒">${icon("check")}多选</button></div>${selecting?`<div class="reminder-selection-bar"><strong data-selection-count>已选择 ${selected.size} 项</strong><button data-select-all>全选当前列表</button><button data-bulk-edit ${selected.size?"":"disabled"}>${icon("edit")}批量编辑</button><button data-bulk-delete ${selected.size?"":"disabled"}>${icon("trash")}删除</button><button data-selection-close aria-label="退出多选" title="退出多选">${icon("close")}</button></div>`:""}<div class="reminder-list">${data.rules.filter((r) => filter === "all" || (filter === "paused" ? r.paused : !r.paused)).map((r) => `<article class="reminder-row reminder-card ${selected.has(r.id)?"is-selected":""}" data-rule-id="${E(r.id)}">${selecting?`<input class="reminder-select-checkbox" type="checkbox" data-select="${E(r.id)}" aria-label="选择 ${E(r.title)}" ${selected.has(r.id)?"checked":""}>`:""}<span class="reminder-source-icon" aria-hidden="true">${icons[r.source?.type] || icon("bell")}</span><div class="reminder-card-body"><strong>${E(r.title)}</strong><span class="reminder-muted">${E(types[r.source?.type])} · ${E(ruleSummary(r))}${r.source?.type !== "custom" && !sourceObject(state, r.source) ? " · 对象已删除，请重新关联" : ""}</span>${r.location ? `<span class="reminder-muted">${icon("target")} ${E(r.location)}</span>` : ""}</div><div class="reminder-actions"><button class="reminder-switch" role="switch" aria-checked="${!r.paused}" aria-label="${r.paused ? "启用" : "暂停"} ${E(r.title)}" data-pause="${E(r.id)}"><span></span></button><button class="reminder-icon-button" data-edit="${E(r.id)}" aria-label="编辑 ${E(r.title)}" title="编辑提醒">${icon("edit")}</button><button class="reminder-icon-button reminder-delete" data-delete="${E(r.id)}" aria-label="删除 ${E(r.title)}" title="删除提醒">${icon("trash")}</button></div></article>`).join("") || `<div class="reminder-empty"><span aria-hidden="true">${icon("bell")}</span><p>让重要的事，准时被记起</p><p class="reminder-muted">创建一个提醒，安排任务、事务或重要事件。</p></div>`}</div><section class="reminder-important-section"><header class="reminder-important-link"><h3>${icon("sparkles")}重要事件 <small class="reminder-muted" data-important-count>${(state.keyDates || []).length} 项</small></h3><button class="reminder-icon-button" data-important-new aria-label="添加重要事件" title="添加重要事件">${icon("plus")}</button></header><div data-important-list></div></section>`;
    const focusSelected=id=>[...host.querySelectorAll('[data-select]')].find(el=>el.dataset.select===String(id))?.focus({preventScroll:true});
    const toggle=id=>{selected.has(id)?selected.delete(id):selected.add(id);render(host);focusSelected(id);};
    content.querySelector('[data-select-mode]').onclick=()=>{selecting=!selecting;if(!selecting)selected.clear();render(host);};
    content.querySelectorAll('[data-rule-id]').forEach(card=>{
      card.oncontextmenu=e=>{e.preventDefault();selecting=true;selected.add(card.dataset.ruleId);render(host);focusSelected(card.dataset.ruleId);};
      card.onclick=e=>{if(selecting&&!e.target.closest('button,input,a,summary'))toggle(card.dataset.ruleId);};
    });
    content.querySelectorAll('[data-select]').forEach(box=>box.onchange=()=>toggle(box.dataset.select));
    if(selecting){
      content.querySelector('[data-selection-close]').onclick=()=>{selecting=false;selected.clear();render(host);};
      content.querySelector('[data-select-all]').onclick=()=>{content.querySelectorAll('[data-rule-id]').forEach(card=>selected.add(card.dataset.ruleId));render(host);};
      content.querySelector('[data-bulk-edit]').onclick=openBulkEditor;
      content.querySelector('[data-bulk-delete]').onclick=safe(async()=>{const ids=new Set(selected);await actions.mutate(s=>{s.reminders=normalizeReminders(s.reminders);s.reminders.rules=s.reminders.rules.filter(r=>!ids.has(r.id));});selected.clear();selecting=false;refresh();});
    }
    content.querySelector("[data-reminder-new]").onclick = () => openEditor();
    content.querySelector("[name=filter]").onchange = (e) => {
      filter = e.target.value;
      render(host);
    };
    renderImportantRows(content.querySelector('[data-important-list]'));
    content.querySelector("[data-important-new]").onclick = () => {
      const id=uid();eventDrafts.set(id,{id,label:'',date:'',isNew:true});render(host);
      [...host.querySelectorAll('[data-important-form]')].find(el=>el.dataset.importantForm===id)?.querySelector('[name=label]').focus();
    };
    content.querySelector("[data-important-manage]").onclick = () => api.openImportantEvents ? api.openImportantEvents() : api.openSource?.({ type: "important-day" });
    content.querySelectorAll("[data-edit]").forEach((b) => b.onclick = () => openEditor(null, b.dataset.edit));
    content.querySelectorAll("[data-pause]").forEach((b) => b.onclick = safe(async () => {
      await actions.mutate((s) => {
        s.reminders = normalizeReminders(s.reminders);
        const r = s.reminders.rules.find((x) => x.id === b.dataset.pause);
        r.paused = !r.paused;
      });
      refresh();
    }));
    content.querySelectorAll("[data-delete]").forEach((b) => b.onclick = safe(async () => {
      await actions.mutate((s) => {
        s.reminders = normalizeReminders(s.reminders);
        s.reminders.rules = s.reminders.rules.filter((x) => x.id !== b.dataset.delete);
      });
      refresh();
    }));
  }
  function renderImportantRows(container){
    const days=api.getState().keyDates || [];
    const rows=days.map((item,index)=>({key:String(item.id ?? 'legacy-day-'+index),item,index}));
    for(const [key,draft] of eventDrafts)if(draft.isNew&&!rows.some(row=>row.key===key))rows.push({key,item:draft});
    const rowMarkup=({key,item,index})=>{
      const draft=eventDrafts.get(key);
      if(draft)return `<article class="reminder-important-row is-editing" data-important-row="${E(key)}"><form data-important-form="${E(key)}"><div class="reminder-important-inputs"><label>名称${input('label','text',draft.label,'required maxlength="120" placeholder="事件名称"')}</label><label>日期${input('date','date',draft.date)}</label></div><div class="reminder-important-actions"><button class="reminder-icon-button reminder-primary" data-important-save aria-label="保存重要事件" title="保存">${icon('save')}</button><button type="button" class="reminder-icon-button" data-important-cancel aria-label="取消编辑重要事件" title="取消">${icon('close')}</button></div><p data-important-error role="alert" class="reminder-error">${E(draft.error || '')}</p></form></article>`;
      return `<article class="reminder-important-row" data-important-row="${E(key)}"><span class="reminder-source-icon">${icon('calendar')}</span><div class="reminder-card-body"><strong>${E(item.label || '未命名事件')}</strong><span class="reminder-muted">${E(item.date || '未设置日期')}</span></div><div class="reminder-important-actions"><button class="reminder-icon-button" data-important-remind="${E(key)}" ${item.date&&item.id!==undefined?'':'disabled'} aria-label="设置 ${E(item.label)} 提醒" title="${item.date?'设置提醒':'请先设置日期'}">${icon('bell')}</button><button class="reminder-icon-button" data-important-edit="${E(key)}" aria-label="编辑 ${E(item.label)}" title="编辑重要事件">${icon('edit')}</button><button class="reminder-icon-button reminder-delete" data-important-delete="${E(key)}" aria-label="删除 ${E(item.label)}" title="删除重要事件">${icon('trash')}</button></div></article>`;
    };
    container.innerHTML=rows.map(rowMarkup).join('') || '<p class="reminder-muted reminder-important-empty">点击右上角 + 添加考试、生日或纪念日。</p>';
    const rowFor=key=>rows.find(row=>row.key===key);
    container.querySelectorAll('[data-important-edit]').forEach(button=>button.onclick=()=>{
      const {item,index}=rowFor(button.dataset.importantEdit);eventDrafts.set(button.dataset.importantEdit,{...item,id:item.id??uid(),sourceId:item.id,sourceIndex:index,original:{...item},isNew:false});render(host);
      [...host.querySelectorAll('[data-important-form]')].find(el=>el.dataset.importantForm===button.dataset.importantEdit)?.querySelector('[name=label]').focus();
    });
    container.querySelectorAll('[data-important-remind]').forEach(button=>button.onclick=()=>openEditor({type:'important-day',id:rowFor(button.dataset.importantRemind).item.id}));
    container.querySelectorAll('[data-important-delete]').forEach(button=>button.onclick=safe(async()=>{
      const {item,index}=rowFor(button.dataset.importantDelete);
      await actions.mutate(state=>{state.keyDates=(state.keyDates||[]).filter((day,i)=>item.id===undefined?!(i===index&&day.label===item.label&&day.date===item.date):String(day.id)!==String(item.id));});
      api.refreshImportantEvents?.();refresh();
    }));
    container.querySelectorAll('[data-important-form]').forEach(form=>{
      const key=form.dataset.importantForm,draft=eventDrafts.get(key);
      for(const name of ['label','date'])form.elements[name].oninput=()=>{draft[name]=form.elements[name].value;draft.error='';};
      form.querySelector('[data-important-cancel]').onclick=()=>{eventDrafts.delete(key);render(host);};
      form.onsubmit=async event=>{
        event.preventDefault();if(draft.saving)return;
        draft.label=form.elements.label.value.trim();draft.date=form.elements.date.value;
        if(!draft.label || (draft.date!==''&&!parseDate(draft.date))){draft.error=!draft.label?'请填写事件名称':'日期无效，请重新选择有效日期，或清空日期设为待定';form.querySelector('[data-important-error]').textContent=draft.error;return;}
        draft.saving=true;form.querySelector('[data-important-save]').disabled=true;
        try{
          await actions.mutate(state=>{
            state.keyDates ||= [];
            if(draft.isNew){if(!state.keyDates.some(day=>String(day.id)===String(draft.id)))state.keyDates.push({id:draft.id,label:draft.label,date:draft.date});}
            else{
              const target=draft.sourceId===undefined?state.keyDates[draft.sourceIndex]:state.keyDates.find(day=>String(day.id)===String(draft.sourceId));
              if(!target || (draft.sourceId===undefined && (target.label!==draft.original.label || target.date!==draft.original.date)))throw Error('重要事件已发生变化，请关闭编辑后重试');
              Object.assign(target,{id:draft.id,label:draft.label,date:draft.date});
            }
          });
          eventDrafts.delete(key);api.refreshImportantEvents?.();refresh();
        }catch(error){draft.error=reminderError(error);draft.saving=false;render(host);}
      };
    });
  }
  function historyActions(x) {
    return `<div class="reminder-actions"><button data-action="view" data-id="${E(x.id)}">查看来源</button><button data-action="complete" data-id="${E(x.id)}">${["task", "event"].includes(x.source?.type) ? "完成来源" : "本次已处理"}</button><details class="reminder-more"><summary>稍后 / 更多</summary>${[5, 10, 30].map((n) => `<button data-action="snooze" data-minutes="${n}" data-id="${E(x.id)}">稍后 ${n} 分钟</button>`).join("")}<button data-action="custom-snooze" data-id="${E(x.id)}">自定义稍后</button><button data-action="skip" data-id="${E(x.id)}">跳过本次</button><button data-action="pause" data-id="${E(x.id)}">暂停规则</button></details></div>`;
  }
  function wireActions(el) {
    el.querySelectorAll("[data-action]").forEach((b) => b.onclick = safe(async () => {
      if (b.dataset.action === "custom-snooze") {
        const minutes = globalThis.prompt("多少分钟后提醒？", "60");
        if (minutes === null) return;
        await actions.action(b.dataset.id, "snooze", Number(minutes));
      } else await actions.action(b.dataset.id, b.dataset.action, Number(b.dataset.minutes) || 5);
      if (el.classList.contains("reminder-banner")) el.remove();
    }));
  }
  function settings(el, data) {
    const s = data.settings;
    const permission=typeof Notification==='undefined'?'浏览器不支持':({granted:'已允许',denied:'已拒绝，请在浏览器站点设置中开启',default:'尚未授权'}[Notification.permission] || '未知');
    el.innerHTML = `<form class="reminder-settings"><section class="reminder-settings-section"><h3>${icon('clock')}默认提醒</h3><div class="reminder-grid"><label>${icon('calendar')}仅有日期时的提醒时间${input('defaultTime','time',s.defaultTime,'required')}</label></div><div class="reminder-delivery-tiles">${[['banner','横幅','file'],['system','系统通知','bell'],['sound','声音','volume'],['vibration','振动','activity'],['speech','语音播报','volume']].map(([name,label,glyph])=>check(name,icon(glyph)+label,s[name])).join('')}</div><div class="reminder-permission-row"><span class="reminder-muted">${icon('bell')}系统通知：${E(permission)}</span><button type="button" class="reminder-icon-button" data-permission aria-label="请求通知权限" title="请求通知权限">${icon('bell')}</button></div></section><section class="reminder-settings-section"><h3>${icon('moon')}勿扰时段</h3>${check('quietEnabled','启用勿扰',s.quietEnabled)}<div class="reminder-grid"><label>开始${input('quietStart','time',s.quietStart,'required')}</label><label>结束${input('quietEnd','time',s.quietEnd,'required')}</label></div><p class="reminder-muted">勿扰期间不发出提醒，记录按历史保留设置处理。</p></section><section class="reminder-settings-section"><h3>${icon('history')}历史记录</h3><label>保留时长${select('historyRetention',Object.fromEntries(HISTORY_RETENTION_OPTIONS.map(({value,label})=>[value,label])),s.historyRetention || '7d')}</label><p class="reminder-muted">保存后立即清理超期记录。1 个月按 30 天计算；不保存历史也不会取消已设置的稍后提醒。</p></section><details class="reminder-help"><summary>${icon('info')}设备说明</summary><p class="reminder-muted">网页完全关闭时无法投递提醒。声音、振动和语音受设备能力及权限限制。</p></details><footer class="reminder-settings-footer"><button class="reminder-primary reminder-icon-button" data-settings-save aria-label="保存高级选项" title="保存高级选项">${icon('save')}</button></footer></form>`;
    const native=globalThis.__mindstellarPermissions;
    if(native){
      const indicator=el.querySelector('.reminder-permission-row span');
      native.status().then(result=>{if(indicator?.isConnected)indicator.textContent='系统通知：'+({granted:'已允许',denied:'已关闭',managed:'由 Windows 管理',unsupported:'不支持'}[result.state]||'尚未授权');}).catch(()=>{if(indicator?.isConnected)indicator.textContent='系统通知：状态暂不可用';});
    }
    el.querySelector("[data-permission]").onclick = safe(async () => {
      if(native?.platform==='windows'){await native.open();return;}
      const permission = await actions.requestPermission();
      api.toast?.(permission === "granted" ? "系统通知已允许" : "未获得通知权限，仍可使用应用内提醒");
      refresh();
    });
    el.querySelector("form").onsubmit = safe(async (e) => {
      e.preventDefault();
      const f = e.target, patch = {};
      for (const name of ["defaultTime", "quietStart", "quietEnd", "historyRetention"]) patch[name] = f.elements[name].value;
      for (const name of ["quietEnabled", "banner", "system", "sound", "vibration", "speech"]) patch[name] = f.elements[name].checked;
      await actions.saveSettings(patch);
      api.toast?.("提醒偏好已保存");
    });
  }
  function uid() {
    return "reminder-" + (globalThis.crypto?.randomUUID?.() || clock() + "-" + Math.random().toString(36).slice(2));
  }
  function mount(markup) {
    document.querySelectorAll('dialog[data-motion-exit]').forEach(node=>node.remove());
    dialog?.remove();
    installReminderStyles();
    dialog = document.createElement("dialog");
    dialog.className = "reminder-dialog";
    dialog.dataset.reminderEditor = "";
    dialog.innerHTML = markup;
    document.body.append(dialog);
    dialog.querySelectorAll("[data-close]").forEach((b) => b.onclick = () => {
      dismissInteractionLayer(dialog);
      dialog = null;
    });
    dialog.addEventListener("cancel", event => {
      event.preventDefault();dismissInteractionLayer(dialog);
      dialog = null;
    });
    dialog.showModal();
    return dialog;
  }
  function sources(type) {
    const s = api.getState();
    if (type === "task") return (s.tasks || []).map((x) => ({ id: x.id, title: x.title }));
    if (type === "event") return (s.events || []).map((x) => ({ id: x.id, title: x.title }));
    if (type === "important-day") return (s.keyDates || []).filter((x) => x.id).map((x) => ({ id: x.id, title: x.label }));
    if (type === "timetable") return (s.timetable?.plans || []).flatMap((p) => (p.cards || []).map((c) => ({ id: p.id + "|" + c.id, title: p.name + " / " + c.title })));
    return [];
  }
  function openEditor(ref, ruleId) {
    if (typeof document === "undefined") return;
    const data = normalizeReminders(api.getState().reminders), existing = data.rules.find((x) => x.id === ruleId), r = existing ? structuredClone(existing) : { id: uid(), title: "", source: ref || { type: "custom" }, kind: "time", date: dateKey(new Date(clock())), time: data.settings.defaultTime, triggers: [{ anchor: "start", offsetMinutes: 0 }], repeat: { frequency: ref?.type === "important-day" ? "yearly" : "once" }, conditions: [{ metric: "learningMinutes", operator: "lt", value: 30, clock: "20:00" }], match: "all", dailyLimit: 1, createdAt: clock() };
    const obj = sourceObject(api.getState(), r.source);
    if (!r.title) r.title = obj?.title || obj?.label || "";
    const p = r.repeat || {};
    const preset = repeatPreset(p), initialOffset = r.triggers?.length === 1 && r.triggers[0].anchor === "start" ? String(r.triggers[0].offsetMinutes) : "custom";
    const offset = ["0","-5","-10","-30","-1440"].includes(initialOffset) ? initialOffset : "custom";
    const modal = mount(`<form data-reminder-form><header class="reminder-editor-header"><h3>${existing ? "编辑" : "新建"}提醒</h3><button type="button" data-close aria-label="关闭">${icon("close")}</button></header><div class="reminder-editor-body"><fieldset class="reminder-type-field"><legend>类型</legend><div class="reminder-type-pills">${Object.entries(types).map(([value,label])=>`<label><input type="radio" name="sourceChoice" value="${value}" ${r.source.type===value?'checked':''}><span>${icons[value]} ${label}</span></label>`).join("")}</div><div hidden>${select("sourceType",types,r.source.type)}</div></fieldset><div class="reminder-grid reminder-metadata"><label class="reminder-full" data-source-field>对象<select name="sourceId"></select><span class="reminder-muted" data-source-help></span></label><label>名称${input("title","text",r.title,'required maxlength="120" placeholder="提醒我…"')}</label><label>地点（选填）${input("location","text",r.location,'maxlength="200" placeholder="添加地点"')}</label><label>备注（选填）${input("note","text",r.note,'maxlength="1000" placeholder="补充需要记住的事"')}</label></div><section data-time-fields><div class="reminder-section-label">${icon("clock")}时间</div><div class="reminder-grid"><div class="reminder-datetime-group"><span>开始</span><div class="reminder-datetime-inputs"><label><span class="reminder-sr-only">开始日期</span>${input("date","date",r.date)}</label><label><span class="reminder-sr-only">开始时间</span>${input("time","time",r.time)}</label></div></div><div class="reminder-datetime-group"><span>结束（选填）</span><div class="reminder-datetime-inputs"><label><span class="reminder-sr-only">结束日期</span>${input("endDate","date",r.endDate)}</label><label><span class="reminder-sr-only">结束时间</span>${input("endTime","time",r.endTime)}</label></div></div><label>提醒时间${select("offsetPreset",{"0":"当时","-5":"提前 5 分钟","-10":"提前 10 分钟","-30":"提前 30 分钟","-1440":"提前 1 天",custom:"自定义"},offset)}</label><label>重复${select("repeatPreset",repeatPresets,preset)}</label></div><p class="reminder-muted" data-repeat-help></p><div data-repeat-custom class="reminder-custom-panel"><div class="reminder-grid"><label>频率${select("frequency",{...frequencies,"odd-weeks":"单周","even-weeks":"双周","month-end":"每月底"},p.frequency || "once")}</label><label>间隔（天 / 周）${input("every","number",p.every || 1,'min="1" max="366"')}</label><div class="reminder-full">星期<div class="reminder-actions">${["一","二","三","四","五","六","日"].map((s,i)=>check("weekday"+(i+1),s,(p.weekdays || [1,2,3,4,5]).includes(i+1))).join("")}</div></div><label>重复截止日期（选填）${input("until","date",p.until)}</label><label>次数上限（选填）${input("count","number",p.count,'min="1"')}</label><label>不存在的月日${select("invalidDay",{skip:"跳过",last:"使用当月最后一天"},p.invalidDay || "skip")}</label></div></div></section><fieldset class="reminder-delivery"><legend>提醒方式</legend><div class="reminder-delivery-tiles">${check("banner",icon("file")+"横幅",r.presentation?.banner ?? data.settings.banner)}${check("system",icon("bell")+"系统通知",r.presentation?.system ?? data.settings.system)}${check("sound",icon("volume")+"声音",r.presentation?.sound ?? data.settings.sound)}${check("vibration",icon("activity")+"振动",r.presentation?.vibration ?? data.settings.vibration)}${check("speech",icon("volume")+"语音",r.presentation?.speech ?? data.settings.speech)}${check("silent",icon("volumeOff")+"静默",r.presentation?.silent)}</div><p class="reminder-muted">静默仅记入历史；声音、振动和语音受设备能力与权限限制。</p></fieldset><details data-advanced ${r.kind==='condition' || offset==='custom'?'open':''}><summary>高级选项</summary><div class="reminder-grid"><label>触发规则${select("kind",{time:"按时间",condition:"满足条件"},r.kind)}</label><label>时区${select("timezone",timezoneOptions(r.timezone),r.timezone || "")}</label></div><fieldset data-trigger-fields><legend>自定义触发时间</legend><p class="reminder-muted">可添加多个时间；负数为提前，正数为延后。仅有开始时间时，结束触发按开始计算。</p><div data-triggers></div><button type="button" data-add-trigger>${icon("plus")}添加触发时间</button></fieldset><fieldset data-condition-fields><legend>条件规则</legend><div data-conditions></div><button type="button" data-add-condition>${icon("plus")}添加条件</button><div class="reminder-grid"><label>条件组合${select("match",{all:"全部满足",any:"任一满足"},r.match || "all")}</label><label>每日最多次数${input("dailyLimit","number",r.dailyLimit || 1,'min="1" max="100"')}</label><label>持续满足时重复（分钟）${input("repeatMinutes","number",r.repeatMinutes || 0,'min="0" max="1440"')}</label></div><p class="reminder-muted">填 0 时只在条件首次满足时提醒。</p></fieldset></details></div><footer class="reminder-editor-footer"><p data-editor-error role="alert" class="reminder-error"></p><div class="reminder-actions"><button class="reminder-primary reminder-icon-button" data-reminder-save aria-label="保存提醒" title="保存提醒">${icon("save")}</button></div></footer></form>`);
    const form = modal.querySelector("form");
    wireSilent(form);
    const customTime = { date:r.date || "", time:r.time || "", endDate:r.endDate || "", endTime:r.endTime || "" };
    function syncSourceTime() {
      const type = form.elements.sourceType.value, ref = {type};
      if(type === "timetable") [ref.planId,ref.id] = form.elements.sourceId.value.split("|");
      else ref.id = form.elements.sourceId.value;
      const dates = type === "custom" ? customTime : sourceDates(api.getState(),{...r,source:ref}) || {};
      for (const name of ["date","time","endDate","endTime"]) form.elements[name].value = dates[name] || (name === "time" && type !== "custom" ? data.settings.defaultTime : "");
    }
    for (const name of ["date","time","endDate","endTime"]) form.elements[name].addEventListener("input",()=>{if(form.elements.sourceType.value === "custom") customTime[name]=form.elements[name].value;});
    form.elements.sourceId.onchange = syncSourceTime;
    function fillSources() {
      const type = form.elements.sourceType.value, list = sources(type);
      form.elements.sourceId.innerHTML = list.map((x) => `<option value="${E(x.id)}">${E(x.title)}</option>`).join("");
      modal.querySelector("[data-source-field]").hidden = type === "custom";
      form.elements.sourceId.disabled = type === "custom" || !list.length;
      if (!list.length) form.elements.sourceId.innerHTML = `<option value="">${type === "custom" ? "独立提醒，无需关联对象" : "暂无可用对象"}</option>`;
      modal.querySelector("[data-source-help]").textContent = type === "custom" ? "" : list.length ? (type === "timetable" ? "按课表范围、周次和例外安排提醒；每次日期自动跟随课表。" : "时间自动跟随所选对象。") : `请先添加${types[type]}，或选择自定义创建独立提醒。`;
      form.elements.sourceId.required = type !== "custom";
      form.elements.endDate.disabled = type !== "custom";
      const selected = type === "timetable" ? r.source.planId + "|" + r.source.id : r.source.id;
      if (type === r.source.type && list.some((x) => String(x.id) === String(selected))) form.elements.sourceId.value = selected;
      else if (list.length) form.elements.sourceId.value = String(list[0].id);
      form.querySelectorAll("[name=sourceChoice]").forEach((el) => el.checked = el.value === type);
      form.elements.date.disabled = type !== "custom";
      form.elements.time.disabled = type !== "custom";
      form.elements.endTime.disabled = type !== "custom";
      syncSourceTime();
    }
    function mode() {
      modal.querySelector("[data-trigger-fields]").hidden = form.elements.kind.value !== "time";
      modal.querySelector("[data-condition-fields]").hidden = form.elements.kind.value !== "condition";
    }
    function addTrigger(t = { anchor: "start", offsetMinutes: 0 }) {
      const row = document.createElement("div");
      row.className = "reminder-trigger";
      row.innerHTML = select("anchor", { start: "开始 / 截止", end: "结束" }, t.anchor) + input("offsetMinutes", "number", t.offsetMinutes, 'aria-label="偏移分钟，负数提前"') + '<span class="reminder-muted">分钟（负数提前，正数延后）</span><button type="button">移除</button>';
      row.querySelector("button").onclick = () => { row.remove(); form.elements.offsetPreset.value = "custom"; };
      modal.querySelector("[data-triggers]").append(row);
    }
    function addCondition(c = { metric: "learningMinutes", operator: "lt", value: 30, clock: "20:00" }) {
      const row = document.createElement("div");
      row.className = "reminder-condition";
      row.innerHTML = select("metric", metrics, c.metric) + select("operator", { lt: "低于", gte: "达到 / 超过" }, c.operator || "gte") + input("value", "number", c.value ?? 1, 'min="0" aria-label="阈值或天数"') + input("clock", "time", c.clock, 'aria-label="检查钟点，可留空"') + select("health", { either: "任一健康记录", sleep: "睡眠记录", exercise: "运动记录" }, c.health || "either") + '<button type="button">移除</button>';
      row.querySelector("button").onclick = () => row.remove();
      modal.querySelector("[data-conditions]").append(row);
    }
    function repeatMode() {
      const value = form.elements.repeatPreset.value;
      modal.querySelector("[data-repeat-custom]").hidden = value !== "custom";
      modal.querySelector("[data-repeat-help]").textContent = ["odd-weeks","even-weeks"].includes(value) ? "按 ISO 日历周判断单双周，每周从周一开始；在开始日期对应的星期提醒。" : value === "month-end" ? "每个月最后一天提醒。" : "";
    }
    form.elements.repeatPreset.onchange = repeatMode;
    form.elements.offsetPreset.onchange = () => {
      if(form.elements.offsetPreset.value === "custom") modal.querySelector("[data-advanced]").open = true;
      else {
        modal.querySelector("[data-triggers]").innerHTML = "";
        addTrigger({anchor:"start",offsetMinutes:Number(form.elements.offsetPreset.value)});
      }
    };
    modal.querySelector("[data-triggers]").addEventListener("input",()=>{form.elements.offsetPreset.value="custom";});
    form.querySelectorAll("[name=sourceChoice]").forEach((el)=>el.onchange=()=>{form.elements.sourceType.value=el.value;fillSources();});
    fillSources();
    repeatMode();
    mode();
    form.elements.sourceType.onchange = fillSources;
    form.elements.kind.onchange = mode;
    (r.triggers || []).forEach(addTrigger);
    (r.conditions || []).forEach(addCondition);
    modal.querySelector("[data-add-trigger]").onclick = () => { addTrigger(); form.elements.offsetPreset.value = "custom"; };
    modal.querySelector("[data-add-condition]").onclick = () => addCondition();
    form.onsubmit = safe(async (e) => {
      e.preventDefault();
      const f = form.elements, type = f.sourceType.value, source = { type };
      if (type !== "custom" && !f.sourceId.value) throw Error("请先添加该类型的对象，或选择自定义提醒");
      if (type !== "custom") {
        if (type === "timetable") {
          [source.planId, source.id] = f.sourceId.value.split("|");
        } else source.id = f.sourceId.value;
      }
      const value = { ...r, title: f.title.value.trim(), location: f.location.value.trim(), note: f.note.value.trim(), endDate: type === "custom" ? f.endDate.value : "", source, kind: f.kind.value, date: f.date.value, time: f.time.value, endTime: type === "custom" ? f.endTime.value : "", timezone: f.timezone.value.trim(), triggers: [...modal.querySelectorAll(".reminder-trigger")].map((row) => ({ anchor: row.querySelector("[name=anchor]").value, offsetMinutes: Number(row.querySelector("[name=offsetMinutes]").value) })), repeat: { frequency: f.repeatPreset.value === "custom" ? f.frequency.value : f.repeatPreset.value, every: Number(f.every.value), weekdays: f.repeatPreset.value === "weekdays" ? [1,2,3,4,5] : [1, 2, 3, 4, 5, 6, 7].filter((n) => f["weekday" + n].checked), invalidDay: f.invalidDay.value }, conditions: [...modal.querySelectorAll(".reminder-condition")].map((row) => Object.fromEntries(["metric", "operator", "value", "clock", "health"].map((n) => [n, n === "value" ? Number(row.querySelector("[name=" + n + "]").value) : row.querySelector("[name=" + n + "]").value]))), match: f.match.value, dailyLimit: Number(f.dailyLimit.value), repeatMinutes: Number(f.repeatMinutes.value) };
      if (f.repeatPreset.value === "custom" && f.until.value) value.repeat.until = f.until.value;
      if (f.repeatPreset.value === "custom" && f.count.value) value.repeat.count = Number(f.count.value);
      value.presentation = normalizePresentation(Object.fromEntries(["silent", "banner", "system", "sound", "vibration", "speech"].map((n) => [n, f[n].checked])));
      await actions.saveRule(value);
      dismissInteractionLayer(modal);
      dialog = null;
      api.toast?.("提醒已保存");
    });
  }
  function wireSilent(form){
    const update=()=>{for(const name of ['sound','speech']){const el=form.elements[name];if(form.elements.silent.checked)el.checked=false;el.disabled=form.elements.silent.checked;}};
    form.elements.silent.onchange=update;update();
  }
  function openBulkEditor(){
    const ids=[...selected];if(!ids.length)return;
    const channels={banner:'横幅',system:'系统通知',sound:'声音',vibration:'振动',speech:'语音',silent:'静默'};
    const modal=mount(`<form><header class="reminder-editor-header"><h3>编辑 ${ids.length} 个提醒</h3><button type="button" data-close aria-label="关闭">${icon('close')}</button></header><div class="reminder-editor-body"><p class="reminder-muted reminder-bulk-help">只应用勾选的字段，各提醒的名称、时间及关联对象保留。</p><div class="reminder-grid">${['location','note','timezone','paused'].map(name=>`<section class="reminder-bulk-field">${check('apply-'+name,{location:'修改地点',note:'修改备注',timezone:'修改时区',paused:'修改启用状态'}[name],false)}${name==='paused'?select(name,{false:'启用',true:'暂停'},'false'):name==='timezone'?select(name,timezoneOptions(),''):input(name,'text','','aria-label="'+({location:'批量地点',note:'批量备注'}[name])+'"')}</section>`).join('')}</div><fieldset class="reminder-delivery"><legend>${check('apply-presentation','修改提醒方式',false)}</legend><div class="reminder-delivery-tiles">${Object.entries(channels).map(([n,label])=>check(n,label,n==='banner')).join('')}</div></fieldset></div><footer class="reminder-editor-footer"><p data-editor-error role="alert" class="reminder-error"></p><div class="reminder-actions"><button class="reminder-primary reminder-icon-button" data-bulk-save aria-label="应用批量修改" title="应用批量修改">${icon('save')}</button></div></footer></form>`);
    const form=modal.querySelector('form');wireSilent(form);
    form.onsubmit=safe(async e=>{e.preventDefault();const f=form.elements,patch={};
      for(const name of ['location','note','timezone','paused'])if(f['apply-'+name].checked)patch[name]=name==='paused'?f[name].value==='true':f[name].value.trim();
      if(f['apply-presentation'].checked)patch.presentation=normalizePresentation(Object.fromEntries(Object.keys(channels).map(n=>[n,f[n].checked])));
      if(!Object.keys(patch).length)throw Error('请勾选至少一个需要修改的字段');
      await actions.mutate(state=>patchSelectedRules(state,ids,patch));dismissInteractionLayer(modal);dialog=null;refresh();api.toast?.('已更新所选提醒');
    });
  }
  function refresh() {
    if (host?.isConnected) render(host);
  }
  function banner(title, item, summary, sequential=false) {
    if (sequential && globalThis.document?.querySelector(".reminder-banner")) {
      if (!bannerQueue.some(entry=>entry.item.id===item.id)) bannerQueue.push({title,item});
      return;
    }
    if (typeof document === "undefined") return;
    document.querySelector(".reminder-banner")?.remove();
    installReminderStyles();
    const el = document.createElement("aside");
    el.className = "reminder-banner";
    el.setAttribute("role", "status");
    const rule=api.getState().reminders?.rules?.find(r=>r.id===item.ruleId);
    const note=item.note || rule?.note || '';
    el.innerHTML = `<button class="reminder-banner-close reminder-icon-button" data-dismiss aria-label="关闭提醒" title="关闭">${icon('close')}</button><button class="reminder-banner-main" data-banner-open aria-label="打开提醒：${E(title)}"><span class="reminder-banner-icon">${icon('bell')}</span><span><strong>${E(title)}</strong>${note?`<span class="reminder-banner-note">${E(note)}</span>`:''}${summary?'<span class="reminder-muted">还有其他提醒，点击查看历史</span>':''}</span></button><div class="reminder-banner-actions"><button class="reminder-icon-button" data-banner-complete aria-label="本次已处理" title="本次已处理">${icon('check')}</button><button class="reminder-icon-button" data-banner-snooze aria-label="稍后提醒" title="稍后提醒" aria-expanded="false">${icon('clock')}</button></div><form class="reminder-snooze" hidden><div class="reminder-snooze-presets">${[5,10,30].map(n=>`<button type="button" data-snooze-preset="${n}">${n} 分钟</button>`).join('')}</div><label>稍后 <input name="snoozeMinutes" type="number" min="1" max="525600" step="1" value="10" required aria-label="延迟分钟"> 分钟</label><button class="reminder-primary reminder-icon-button" data-snooze-submit aria-label="确认稍后提醒" title="确认">${icon('check')}</button></form><p data-banner-error role="alert" class="reminder-error"></p>`;
    el.setAttribute("popover", "manual");
    document.body.append(el);
    if (typeof el.showPopover === "function") el.showPopover();
    else if(dialog?.open) dialog.append(el);
    const attempt=fn=>async e=>{e?.preventDefault();try{await fn();}catch(error){el.querySelector('[data-banner-error]').textContent=reminderError(error);}};
    const dismiss=()=>{el.remove();const next=bannerQueue.shift();if(next)banner(next.title,next.item,false,true);};
    const open=attempt(async()=>{if(summary)api.openReminderCenter?.();else await actions.action(item.id,'view');dismiss();});
    el.querySelector('[data-banner-open]').onclick=open;
    el.onclick=e=>{if(!e.target.closest('button,form,input,label'))void open(e);};
    el.querySelector('[data-dismiss]').onclick=dismiss;
    el.querySelector('[data-banner-complete]').onclick=attempt(async()=>{await actions.action(item.id,'complete');dismiss();});
    el.querySelector('[data-banner-snooze]').onclick=()=>{const form=el.querySelector('form');form.hidden=!form.hidden;el.querySelector('[data-banner-snooze]').setAttribute('aria-expanded',String(!form.hidden));if(!form.hidden)form.elements.snoozeMinutes.focus();};
    const form=el.querySelector('form');
    form.querySelectorAll('[data-snooze-preset]').forEach(b=>b.onclick=()=>{form.elements.snoozeMinutes.value=b.dataset.snoozePreset;form.requestSubmit();});
    form.onsubmit=attempt(async()=>{const minutes=Number(form.elements.snoozeMinutes.value);if(!Number.isInteger(minutes)||minutes<1||minutes>525600)throw Error('请输入 1 至 525600 的整数分钟数');await actions.action(item.id,'snooze',minutes);dismiss();});
  }
  return { render, refresh, openEditor, banner, setError, setSchedulerUnavailable() {
    unavailable = true;
  }, dispose() {
    bannerQueue.length=0;
    dialog?.remove();
    globalThis.document?.querySelector(".reminder-banner")?.remove();
  } };
}
export {
  createReminderUI
};
