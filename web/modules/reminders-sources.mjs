import { projectTimetable, weekDate, dateKey, parseDate } from "./timetable-layout.mjs";
function sourceObject(state, ref = {}) {
  if (ref.type === "custom") return {};
  if (ref.type === "task") return state.tasks?.find((x) => String(x.id) === String(ref.id));
  if (ref.type === "event") return state.events?.find((x) => String(x.id) === String(ref.id));
  if (ref.type === "important-day") return state.keyDates?.find((x) => String(x.id) === String(ref.id));
  if (ref.type === "timetable") {
    const p = state.timetable?.plans?.find((x) => x.id === ref.planId);
    return p && !p.archived && p.enabled !== false && p.active !== false ? p.cards?.find((x) => x.id === ref.id) : void 0;
  }
}
function sourceAvailable(state, ref) {
  const s = sourceObject(state, ref);
  return !!s && !s.completed && !s.deleted && !s.archived;
}
function sourceDates(state, rule) {
  const s = sourceObject(state, rule.source);
  if (!s) return null;
  return { date: rule.source.type === "task" ? s.deadline : rule.source.type === "custom" ? rule.date : s.date, time: rule.source.type === "task" ? s.deadlineTime : rule.source.type === "custom" ? rule.time : s.startTime, endDate: rule.source.type === "custom" ? rule.endDate : s.endDate, endTime: rule.source.type === "custom" ? rule.endTime : s.endTime, title: s.title || s.label || rule.title };
}
function timetableDates(state, rule) {
  const p = state.timetable?.plans?.find((x) => x.id === rule.source.planId);
  if (!p || p.archived || p.enabled === false || p.active === false) return [];
  const out = [];
  for (let w = 1; w <= Math.min(52, p.weekCount || 1); w++) {
    for (const x of projectTimetable(p, w).occurrences) {
      if (x.ghost || x.cardId !== rule.source.id) continue;
      const date = weekDate(p, w, x.weekday);
      if (p.startDate && date < p.startDate || p.endDate && date > p.endDate) continue;
      out.push({ date, time: x.card.startTime, endTime: x.card.endTime, title: x.card.title });
    }
  }
  return out;
}
function metrics(state, now) {
  const date = dateKey(new Date(now));
  const focus = (state.sessions || []).filter((s) => /^focus|^custom$/.test(s.mode || ""));
  const today = focus.filter((s) => dateKey(new Date(s.startAt)) === date);
  const learningMinutes = today.reduce((a, s) => a + (Number(s.durationMinutes) || Number(s.durationSec) / 60 || 0), 0);
  const taskCount = (state.tasks || []).filter((t) => t.completed && t.completedAt && dateKey(new Date(t.completedAt)) === date).length;
  return { learningMinutes, taskCount, goalRatio: learningMinutes / (Number(state.goals?.dailyHours || 4) * 60) * 100, focus, date };
}
export {
  dateKey,
  metrics,
  parseDate,
  sourceAvailable,
  sourceDates,
  sourceObject,
  timetableDates
};
