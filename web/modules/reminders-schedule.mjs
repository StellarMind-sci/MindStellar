import { sourceAvailable, sourceDates, timetableDates, dateKey, parseDate } from "./reminders-sources.mjs";
const DAY = 864e5;
function zonedTimestamp(date, time = "09:00", zone = "") {
  const value = date + "T" + time + ":00";
  if (!zone) return new Date(value).getTime();
  const target = Date.parse(value + "Z");
  let guess = target;
  const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });
  for (let i = 0; i < 3; i++) {
    const p = Object.fromEntries(fmt.formatToParts(new Date(guess)).map((x) => [x.type, x.value]));
    const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
    guess += target - shown;
  }
  return guess;
}
function civil(date) {
  return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
}
function repeatsOn(d, base, r) {
  const days = Math.round((civil(d) - civil(base)) / DAY), every = r.every || 1;
  if (days < 0) return false;
  switch (r.frequency || "once") {
    case "once":
      return days === 0;
    case "daily":
      return true;
    case "weekdays":
      return (r.weekdays || [1, 2, 3, 4, 5]).includes(d.getDay() || 7);
    case "every-days":
      return days % every === 0;
    case "every-weeks":
      return Math.floor(days / 7) % every === 0 && (r.weekdays || [base.getDay() || 7]).includes(d.getDay() || 7);
    case "odd-weeks":
    case "even-weeks": {
      const thursday = new Date(civil(d));
      thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
      const week = Math.ceil((((thursday - Date.UTC(thursday.getUTCFullYear(), 0, 1)) / DAY) + 1) / 7);
      return d.getDay() === base.getDay() && week % 2 === (r.frequency === "odd-weeks" ? 1 : 0);
    }
    case "month-end":
      return d.getDate() === new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    case "monthly":
    case "yearly": {
      if (r.frequency === "yearly" && d.getMonth() !== base.getMonth()) return false;
      const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
      return d.getDate() === (r.invalidDay === "last" ? Math.min(base.getDate(), last) : base.getDate());
    }
    default:
      return false;
  }
}
function occurrencesBetween(rule, state, from, to) {
  if (rule.paused || !sourceAvailable(state, rule.source) || rule.kind === "condition") return [];
  const settings = state.reminders?.settings || {};
  let bases = rule.source.type === "timetable" ? timetableDates(state, rule) : [sourceDates(state, rule)];
  const out = [];
  let count = 0;
  bases = bases.filter(Boolean).sort((a, b) => a.date.localeCompare(b.date) || (a.time || "").localeCompare(b.time || ""));
  for (const b of bases) {
    if (!b || !parseDate(b.date)) continue;
    const base = parseDate(b.date), r = rule.repeat || {};
    const end = new Date(to + 366 * DAY);
    end.setHours(12, 0, 0, 0);
    const cursor = new Date(base);
    const scanFrom = r.count ? Number(rule.createdAt) || base.getTime() : from;
    if (r.frequency !== "once" && rule.source.type !== "timetable" && scanFrom - 366 * DAY > base.getTime()) {
      cursor.setTime(scanFrom - 366 * DAY);
      cursor.setHours(12, 0, 0, 0);
    }
    const maxDays = Math.min(36600, Math.max(0, Math.ceil((end - cursor) / DAY)));
    for (let i = 0; i <= maxDays; i++, cursor.setDate(cursor.getDate() + 1)) {
      if (rule.source.type === "timetable" ? i > 0 : !repeatsOn(cursor, base, r)) continue;
      const date = dateKey(cursor);
      if (r.until && date > r.until) break;
      const anchorDate = (trigger) => {
        if (trigger.anchor !== "end" || !b.endDate) return date;
        const endDay = new Date(cursor);
        endDay.setDate(endDay.getDate() + Math.round((civil(parseDate(b.endDate)) - civil(base)) / DAY));
        return dateKey(endDay);
      };
      const createdMinute = Math.floor((rule.createdAt || 0) / 60000) * 60000;
      const cycleTimes = (rule.triggers || [{anchor:"start",offsetMinutes:0}]).map(t => zonedTimestamp(anchorDate(t), t.anchor === "end" ? b.endTime || b.time || settings.defaultTime || "09:00" : b.time || settings.defaultTime || "09:00", rule.timezone) + (Number(t.offsetMinutes) || 0) * 60000);
      if (r.count && cycleTimes.some(at => at >= createdMinute) && ++count > r.count) break;
      for (const [index, t] of (rule.triggers || [{ anchor: "start", offsetMinutes: 0 }]).entries()) {
        const clock = t.anchor === "end" ? b.endTime || b.time || settings.defaultTime || "09:00" : b.time || settings.defaultTime || "09:00";
        const at = zonedTimestamp(anchorDate(t), clock, rule.timezone) + (Number(t.offsetMinutes) || 0) * 6e4;
        if (at > from && at <= to && at >= createdMinute) out.push({ id: rule.id + ":" + at, ruleId: rule.id, at, title: rule.title || b.title, source: rule.source, trigger: index });
      }
      if (rule.source.type === "timetable" || (r.frequency || "once") === "once") break;
    }
  }
  return [...new Map(out.sort((a, b) => a.at - b.at).map((x) => [x.id, x])).values()];
}
export {
  occurrencesBetween,
  zonedTimestamp
};
