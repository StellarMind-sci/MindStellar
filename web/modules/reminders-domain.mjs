import {pruneHistory,rememberOccurrence,hasOccurrence} from "./reminders-history.mjs";
import { occurrencesBetween } from "./reminders-schedule.mjs";
import { sourceAvailable, sourceObject, metrics, dateKey, parseDate } from "./reminders-sources.mjs";
const DEFAULT_SETTINGS = { historyRetention: "7d", defaultTime: "09:00", banner: true, system: true, sound: true, vibration: false, speech: false, quietEnabled: false, quietStart: "22:00", quietEnd: "07:00" };
function normalizeReminders(value = {}) {
  value = value && typeof value === "object" ? value : {};
  return { version: 1, rules: Array.isArray(value.rules) ? value.rules : [], history: Array.isArray(value.history) ? value.history : [], settings: { ...DEFAULT_SETTINGS, ...value.settings }, scheduleState: value.scheduleState || {}, pendingSnoozes: Array.isArray(value.pendingSnoozes) ? value.pendingSnoozes : [], conditionState: value.conditionState || {}, lastTick: Number(value.lastTick) || 0 };
}
function validateRule(rule) {
  if (!rule || !rule.id || !String(rule.title || "").trim()) throw Error("请填写提醒名称");
  if (!["task", "event", "important-day", "timetable", "custom"].includes(rule.source?.type)) throw Error("请选择来源");
  if (rule.source.type !== "custom" && !rule.source.id) throw Error("请选择来源对象");
  if (!["time", "condition"].includes(rule.kind)) throw Error("请选择提醒类型");
  if (rule.time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(rule.time)) throw Error("时间格式无效");
  if (rule.endTime !== undefined && rule.endTime !== "" && (typeof rule.endTime !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(rule.endTime))) throw Error("结束钟点格式无效");
  if (rule.endDate && !parseDate(rule.endDate)) throw Error("结束日期无效，请重新选择日期");
  if (rule.source.type === "custom" && rule.endDate && rule.endDate < rule.date) throw Error("结束日期不能早于开始日期");
  if (rule.source.type === "custom" && rule.endTime && (!rule.time || ((rule.endDate || rule.date) === rule.date && rule.endTime <= rule.time))) throw Error("结束时间须晚于开始时间，请调整结束日期或钟点");
  for (const field of ["location", "note"]) if (rule[field] !== undefined && typeof rule[field] !== "string") throw Error("地点和备注须为文字");
  if (rule.date && !parseDate(rule.date)) throw Error("日期无效");
  if (rule.timezone) { try { new Intl.DateTimeFormat("en", { timeZone: rule.timezone }); } catch { throw Error("时区无效，请选择有效时区或清空以跟随设备时区"); } }
  if (rule.kind === "time" && rule.source.type === "custom" && !parseDate(rule.date)) throw Error("请选择开始日期");
  const r = rule.repeat || {};
  if (["weekdays", "every-weeks"].includes(r.frequency) && (!Array.isArray(r.weekdays) || !r.weekdays.length || r.weekdays.some((d) => !Number.isInteger(d) || d < 1 || d > 7))) throw Error("请至少选择一个有效星期");
  if (r.frequency && !["once", "daily", "weekdays", "monthly", "yearly", "every-days", "every-weeks", "odd-weeks", "even-weeks", "month-end"].includes(r.frequency)) throw Error("重复规则无效");
  if (r.every !== void 0 && (!Number.isInteger(+r.every) || r.every < 1 || r.every > 366)) throw Error("重复间隔须为 1–366");
  if (r.count !== void 0 && r.count !== "" && (!Number.isInteger(+r.count) || r.count < 1)) throw Error("次数须为正整数");
  if (r.until && !parseDate(r.until)) throw Error("结束日期无效");
  if (rule.kind === "time" && (!rule.triggers?.length || rule.triggers.length > 20 || rule.triggers.some((t) => !["start", "end"].includes(t.anchor) || !Number.isFinite(+t.offsetMinutes) || Math.abs(t.offsetMinutes) > 525600))) throw Error("请设置有效触发时间");
  if (rule.kind === "condition" && (!rule.conditions?.length || rule.conditions.length > 20 || rule.conditions.some((c) => !["overdue", "learningMinutes", "taskCount", "goalRatio", "noLearning", "noHealth", "timer-ended", "task-completed", "timetable-start", "timetable-end"].includes(c.metric)))) throw Error("条件无效");
  if (rule.conditions?.some((c) => !["timer-ended", "task-completed", "timetable-start", "timetable-end", "overdue"].includes(c.metric) && (!Number.isFinite(+c.value) || +c.value < 0))) throw Error("条件阈值须为非负数字");
  if (rule.dailyLimit !== void 0 && (!Number.isInteger(+rule.dailyLimit) || rule.dailyLimit < 1 || rule.dailyLimit > 100)) throw Error("每日上限须为 1–100");
  if (rule.repeatMinutes !== void 0 && (!Number.isFinite(+rule.repeatMinutes) || rule.repeatMinutes < 0)) throw Error("重复分钟数无效");
  return rule;
}
function quietAt(settings, now) {
  if (!settings.quietEnabled) return false;
  const d = new Date(now), clock = String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0");
  return settings.quietStart <= settings.quietEnd ? clock >= settings.quietStart && clock < settings.quietEnd : clock >= settings.quietStart || clock < settings.quietEnd;
}
function condition(c, rule, state, now, event, m) {
  if (c.clock) {
    const d = new Date(now);
    if (d.getHours() * 60 + d.getMinutes() < c.clock.split(":").reduce((a, v, i) => a + Number(v) * (i ? 1 : 60), 0)) return false;
  }
  if (c.metric.startsWith("timetable-") && rule.source.type === "timetable" && !event) {
    const hits = occurrencesBetween({ ...rule, kind: "time", triggers: [{ anchor: c.metric === "timetable-end" ? "end" : "start", offsetMinutes: 0 }] }, state, state.reminders.lastTick || now - 6e4, now);
    return hits.length > 0;
  }
  if (["timer-ended", "task-completed", "timetable-start", "timetable-end"].includes(c.metric)) return event?.name === c.metric && (rule.source.type === "custom" || !event.detail?.id || String(event.detail.id) === String(rule.source.id));
  if (c.metric === "overdue") {
    const s = sourceObject(state, rule.source), date = s?.deadline || s?.date;
    return !!date && date <= m.date && !s.completed;
  }
  if (c.metric === "noLearning" || c.metric === "noHealth") {
    const days = Math.max(1, Number(c.value) || 1);
    const records = c.metric === "noLearning" ? m.focus : c.health === "sleep" ? state.sleepRecords || [] : c.health === "exercise" ? state.exerciseRecords || [] : [...state.sleepRecords || [], ...state.exerciseRecords || []];
    const cutoff = new Date(now);
    cutoff.setDate(cutoff.getDate() - days + 1);
    const first = dateKey(cutoff);
    return !records.some((x) => {
      const date = x.date || x.startAt && dateKey(new Date(x.startAt));
      return date >= first && date <= m.date;
    });
  }
  return c.operator === "lt" ? m[c.metric] < Number(c.value) : m[c.metric] >= Number(c.value);
}
function processReminders(state, now = Date.now(), event) {
  const data = state.reminders = pruneHistory(normalizeReminders(state.reminders), now), out = [], seen = new Set(data.history.map((x) => x.id)), from = data.lastTick || now - 6e4, m = metrics(state, now);
  for (const rule of data.rules) {
    try {
      validateRule(rule);
    } catch {
      continue;
    }
    const terminalEvent = rule.kind === "condition" && event?.name === "task-completed" && rule.source?.type === "task" && String(event.detail?.id) === String(rule.source.id) && sourceObject(state, rule.source);
    if (rule.paused || !sourceAvailable(state, rule.source) && !terminalEvent) continue;
    let candidates = [];
    if (rule.kind === "condition") {
      const values = rule.conditions.map((c) => condition(c, rule, state, now, event, m)), yes = rule.match === "any" ? values.some(Boolean) : values.every(Boolean);
      const saved = data.conditionState[rule.id] || {}, prev = saved.date === m.date ? saved : {};
      const eventCondition = rule.conditions.some((c, index) => values[index] && /^(timer-ended|task-completed|timetable-)/.test(c.metric));
      const count = prev.count || 0;
      const due = yes && (!prev.value || eventCondition || rule.repeatMinutes && now - (prev.lastAt || 0) >= rule.repeatMinutes * 6e4) && count < (rule.dailyLimit || 1);
      data.conditionState[rule.id] = { value: yes, date: m.date, count, lastAt: due ? now : prev.lastAt || 0 };
      if (due) {
        const timeCondition = rule.conditions.find((c) => c.metric.startsWith("timetable-"));
        const hits = timeCondition && rule.source.type === "timetable" ? occurrencesBetween({ ...rule, kind: "time", triggers: [{ anchor: timeCondition.metric === "timetable-end" ? "end" : "start", offsetMinutes: 0 }] }, state, from, now) : [];
        const triggeredAt = hits.at(-1)?.at || now;
        candidates = [{ id: rule.id + ":condition:" + triggeredAt, ruleId: rule.id, at: triggeredAt, title: rule.title, source: rule.source }];
      }
    } else candidates = occurrencesBetween(rule, state, rule.createdAt && !data.scheduleState[rule.id] ? Math.min(from, Math.floor(rule.createdAt / 60000) * 60000 - 1) : from, now);
    for (const pending of data.pendingSnoozes.filter(x => x.ruleId === rule.id && x.until <= now)) {
      const item = data.history.find(x => x.id === pending.id);
      const occurrence = {id: rule.id + ":snooze:" + pending.until, ruleId:rule.id, at:pending.until, title:rule.title, source:rule.source};
      const collision = candidates.some(x => Math.abs(x.at-pending.until)<6e4) || hasOccurrence(data,occurrence);
      if(item)item.status=collision ? "merged" : "handled";
      data.pendingSnoozes=data.pendingSnoozes.filter(x=>x.id!==pending.id);
      if(!collision)candidates.push(occurrence);
    }
    candidates.sort((a,b)=>a.at-b.at);
    for (const x of candidates) {
      if (seen.has(x.id) || hasOccurrence(data,x)) continue;
      rememberOccurrence(data,x);
      if(rule.kind === "condition")data.conditionState[rule.id].count++;
      seen.add(x.id);
      const stale = now - x.at > 15 * 6e4, quiet = quietAt(data.settings, now);
      const history = { ...x, status: stale && rule.source.type === "timetable" ? "missed" : quiet ? "quiet" : "delivered", recordedAt: now };
      data.history.push(history);
      if (history.status === "delivered") out.push({ ...history, missed: stale });
    }
  }
  data.lastTick = now;
  pruneHistory(data,now);
  return out;
}
function actOnOccurrence(state, id, action, now = Date.now(), minutes = 5, activeItem) {
  const data = state.reminders = normalizeReminders(state.reminders), item = data.history.find((x) => x.id === id) || activeItem;
  if (!item) throw Error("提醒记录不存在");
  const rule = data.rules.find((x) => x.id === item.ruleId);
  if (action === "pause") {
    if (rule) rule.paused = true;
    return;
  }
  if (action === "snooze") {
    if (!Number.isFinite(+minutes) || minutes < 1 || minutes > 525600) throw Error("稍后分钟数无效");
    item.status = "snoozed";
    item.snoozeUntil = now + minutes * 6e4;
    data.pendingSnoozes=data.pendingSnoozes.filter(x=>x.id!==id);
    data.pendingSnoozes.push({id,ruleId:item.ruleId,until:item.snoozeUntil});
    return;
  }
  if (action === "complete" && ["task", "event"].includes(item.source?.type)) {
    const source = sourceObject(state, item.source);
    if (source && !source.completed) {
      source.completed = true;
      source.completedAt = new Date(now).toISOString();
    }
  }
  data.pendingSnoozes=data.pendingSnoozes.filter(x=>x.id!==id);
  item.status = action === "skip" ? "skipped" : "handled";
}
export {
  DEFAULT_SETTINGS,
  actOnOccurrence,
  normalizeReminders,
  processReminders,
  quietAt,
  validateRule
};
