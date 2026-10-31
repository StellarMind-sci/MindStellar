(() => {
  // modules/timetable-workspace.mjs
  var DEFAULT_TIMELINE = [
    ["slot-0800", "08:00"],
    ["slot-0900", "09:00"],
    ["slot-1010", "10:10"],
    ["slot-1400", "14:00"],
    ["slot-1600", "16:00"],
    ["slot-1930", "19:30"],
    ["slot-2115", "21:15"]
  ];
  function clone(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }
  function asText(value, fallback = "") {
    return typeof value === "string" ? value.trim() : fallback;
  }
  function clampSelectedWeek(value, weekCount) {
    const maximum = Math.max(1, Math.min(52, Number(weekCount) || 1));
    return Math.max(1, Math.min(maximum, Math.trunc(Number(value) || 1)));
  }
  function normalizeTimelineEntry(entry, index) {
    const source = entry && typeof entry === "object" ? entry : {};
    return {
      id: asText(source.id, "slot-" + index),
      label: asText(source.label, asText(source.startTime, "\u65F6\u95F4\u6BB5 " + (index + 1))),
      startTime: asText(source.startTime),
      endTime: asText(source.endTime),
      hidden: Boolean(source.hidden)
    };
  }
  function normalizeWeekRule(value, weekCount = 20) {
    const count = Math.max(1, Math.min(52, Number(weekCount) || 20));
    const source = value && typeof value === "object" ? value : {};
    const mode = ["all", "odd", "even", "custom"].includes(source.mode) ? source.mode : "all";
    const validWeeks = Array.from(new Set((Array.isArray(source.weeks) ? source.weeks : []).map(Number).filter((week) => Number.isInteger(week) && week >= 1 && week <= count))).sort((a, b) => a - b);
    const everyWeek = Array.from({ length: count }, (_, index) => index + 1);
    if (mode === "odd") return { mode, weeks: everyWeek.filter((week) => week % 2 === 1) };
    if (mode === "even") return { mode, weeks: everyWeek.filter((week) => week % 2 === 0) };
    if (mode === "all") return { mode, weeks: everyWeek };
    return { mode, weeks: validWeeks };
  }
  function normalizeCard(card, index, weekCount) {
    const source = card && typeof card === "object" ? card : {};
    const type = source.type === "course" ? "course" : "general";
    return {
      id: asText(source.id, "card-" + index),
      type,
      title: asText(source.title, type === "course" ? "\u672A\u547D\u540D\u8BFE\u7A0B" : "\u672A\u547D\u540D\u5B89\u6392"),
      category: asText(source.category, type === "course" ? "study" : "general"),
      color: asText(source.color, type === "course" ? "#4A6FA5" : "#3D5A3C"),
      startTime: asText(source.startTime),
      endTime: asText(source.endTime),
      location: asText(source.location),
      participants: asText(source.participants),
      note: asText(source.note),
      teacher: asText(source.teacher),
      className: asText(source.className),
      weekdays: Array.from(new Set((Array.isArray(source.weekdays) ? source.weekdays : [Number(source.weekday) || 1]).map(Number).filter((day) => Number.isInteger(day) && day >= 1 && day <= 7))).sort((a, b) => a - b),
      weekRule: normalizeWeekRule(source.weekRule || { mode: source.weekType, weeks: source.weeks }, weekCount),
      exceptions: Array.isArray(source.exceptions) ? clone(source.exceptions) : [],
      display: {
        title: source.display?.title !== false,
        color: source.display?.color !== false,
        category: source.display?.category === true,
        note: source.display?.note === true,
        weekdays: source.display?.weekdays === true,
        location: source.display?.location !== false,
        teacher: source.display?.teacher === true,
        weeks: source.display?.weeks === true,
        time: source.display?.time === true,
        startTime: source.display?.startTime ?? source.display?.time === true,
        endTime: source.display?.endTime ?? source.display?.time === true,
        participants: source.display?.participants === true,
        className: source.display?.className === true
      },
      createdAt: asText(source.createdAt),
      updatedAt: asText(source.updatedAt)
    };
  }
  function createPlan(input2 = {}, now = (/* @__PURE__ */ new Date()).toISOString()) {
    const source = input2 && typeof input2 === "object" ? input2 : {};
    const weekCount = Math.max(1, Math.min(52, Number(source.weekCount) || 20));
    const timelineSource = Array.isArray(source.timeline) && source.timeline.length ? source.timeline : DEFAULT_TIMELINE.map(([id2, label]) => ({ id: id2, label, startTime: label }));
    return {
      id: asText(source.id, "plan-" + Date.now().toString(36)),
      name: asText(source.name, "\u672A\u547D\u540D\u8BA1\u5212\u8868"),
      icon: asText(source.icon, "calendar"),
      color: asText(source.color, "#3D5A3C"),
      template: source.template === "study" ? "study" : "general",
      active: source.active !== false,
      archived: Boolean(source.archived),
      startDate: asText(source.startDate),
      endDate: asText(source.endDate),
      weekStartsOn: Number(source.weekStartsOn) === 7 ? 7 : 1,
      weekCount,
      timelineMode: source.timelineMode === "blocks" ? "blocks" : "clock",
      timeline: timelineSource.map(normalizeTimelineEntry),
      cards: (Array.isArray(source.cards) ? source.cards : []).map((card, index) => normalizeCard(card, index, weekCount)),
      createdAt: asText(source.createdAt, now),
      updatedAt: asText(source.updatedAt, now)
    };
  }
  function normalizeWorkspace(value = {}, now = (/* @__PURE__ */ new Date()).toISOString()) {
    const source = value && typeof value === "object" ? value : {};
    const plans = (Array.isArray(source.plans) ? source.plans : []).map((plan2) => createPlan(plan2, now));
    const selectedPlanId = plans.some((plan2) => plan2.id === source.selectedPlanId) ? source.selectedPlanId : (plans.find((plan2) => plan2.active && !plan2.archived) || plans[0] || {}).id || null;
    return {
      ...clone(source),
      selectedPlanId,
      plans,
      semesters: Array.isArray(source.semesters) ? clone(source.semesters) : [],
      courses: Array.isArray(source.courses) ? clone(source.courses) : []
    };
  }
  function movePlan(workspace, planId, targetIndex) {
    const next = normalizeWorkspace(workspace);
    const from = next.plans.findIndex((plan3) => plan3.id === planId);
    if (from < 0) return next;
    const [plan2] = next.plans.splice(from, 1);
    const index = Math.max(0, Math.min(next.plans.length, Number.isInteger(targetIndex) ? targetIndex : next.plans.length));
    next.plans.splice(index, 0, plan2);
    return next;
  }
  function copyLegacySemesterToPlan(legacyTimetable, semesterId, now = (/* @__PURE__ */ new Date()).toISOString()) {
    const source = legacyTimetable && typeof legacyTimetable === "object" ? legacyTimetable : {};
    const semester = (Array.isArray(source.semesters) ? source.semesters : []).find((item) => item?.id === semesterId) || (Array.isArray(source.semesters) ? source.semesters[0] : null) || { id: "legacy", name: "\u65E7\u8BFE\u8868" };
    const courses = (Array.isArray(source.courses) ? source.courses : []).filter((course) => !course.semesterId || course.semesterId === semester.id);
    const weekCount = Math.max(20, ...courses.flatMap((course) => Array.isArray(course.weeks) ? course.weeks : []).map(Number).filter(Number.isFinite));
    return createPlan({
      id: "plan-copy-" + String(semester.id || "legacy") + "-" + Date.now().toString(36),
      name: asText(semester.name, "\u65E7\u8BFE\u8868\u526F\u672C"),
      template: "study",
      startDate: asText(semester.startDate),
      endDate: asText(semester.endDate),
      weekCount,
      cards: courses.map((course, index) => ({
        id: "legacy-card-" + String(course.id || index),
        type: "course",
        title: asText(course.courseName, "\u672A\u547D\u540D\u8BFE\u7A0B"),
        category: "study",
        color: asText(course.color, "#4A6FA5"),
        startTime: asText(course.startTime),
        endTime: asText(course.endTime),
        location: asText(course.location),
        teacher: asText(course.teacher),
        className: asText(course.className),
        note: asText(course.note),
        weekdays: [Number(course.weekday) || 1],
        weekRule: { mode: "custom", weeks: Array.isArray(course.weeks) ? course.weeks : [] },
        createdAt: asText(course.createdAt, now),
        updatedAt: asText(course.updatedAt, now)
      }))
    }, now);
  }

  // modules/timetable-layout.mjs
  var PIXELS_PER_MINUTE = 1.7;
  function normalizeClock(value) {
    let text = String(value ?? "").trim().replace("\uFF1A", ":");
    if (/^\d{3,4}$/.test(text)) text = text.slice(0, -2) + ":" + text.slice(-2);
    if (!/^\d{1,2}:\d{2}$/.test(text)) throw new Error("\u8BF7\u8F93\u5165\u65F6\u95F4\uFF0C\u4F8B\u5982 08:30 \u6216 0830");
    const [hour, minute] = text.split(":").map(Number);
    if (hour > 23 || minute > 59) throw new Error("\u65F6\u95F4\u987B\u5728 00:00 \u5230 23:59 \u4E4B\u95F4");
    return String(hour).padStart(2, "0") + ":" + String(minute).padStart(2, "0");
  }
  function clockMinutes(value) {
    const [hour, minute] = normalizeClock(value).split(":").map(Number);
    return hour * 60 + minute;
  }
  function minuteClock(value) {
    return String(Math.floor(value / 60)).padStart(2, "0") + ":" + String(value % 60).padStart(2, "0");
  }
  function parseWeekText(value, maximum = 20) {
    const text = String(value ?? "").trim().replace(/[，、]/g, ",");
    if (!text) throw new Error("\u8BF7\u81F3\u5C11\u9009\u62E9\u4E00\u5468");
    const count = clampSelectedWeek(maximum, 52), weeks = /* @__PURE__ */ new Set();
    for (const item of text.split(",")) {
      const match = item.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      if (!match) throw new Error("\u5468\u6B21\u683C\u5F0F\u793A\u4F8B\uFF1A1-8,10,12-16");
      const from = Number(match[1]), to = Number(match[2] || match[1]);
      if (from < 1 || to > count || from > to) throw new Error("\u5468\u6B21\u987B\u5728 1 \u5230 " + count + " \u4E4B\u95F4\uFF0C\u8303\u56F4\u4ECE\u5C0F\u5230\u5927");
      for (let week = from; week <= to; week++) weeks.add(week);
    }
    return [...weeks].sort((a, b) => a - b);
  }
  function compactWeeks(weeks = []) {
    const sorted = [...new Set(weeks)].sort((a, b) => a - b), ranges = [];
    for (let i = 0; i < sorted.length; i++) {
      const start = sorted[i];
      let end = start;
      while (sorted[i + 1] === end + 1) end = sorted[++i];
      ranges.push(start === end ? String(start) : start + "-" + end);
    }
    return ranges.join(", ");
  }
  function dateKey(date) {
    return date.getFullYear() + "-" + String(date.getMonth() + 1).padStart(2, "0") + "-" + String(date.getDate()).padStart(2, "0");
  }
  function parseDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value))) return null;
    const [year, month, day] = value.split("-").map(Number), date = new Date(year, month - 1, day, 12);
    return dateKey(date) === value ? date : null;
  }
  function baseDate(plan2, today) {
    const date = parseDate(plan2.startDate) || new Date(today.getFullYear(), today.getMonth(), today.getDate(), 12);
    const first = plan2.weekStartsOn === 7 ? 0 : 1;
    date.setDate(date.getDate() - (date.getDay() - first + 7) % 7);
    return date;
  }
  function weekDate(plan2, week, weekday, today = /* @__PURE__ */ new Date()) {
    const date = baseDate(plan2, today);
    const first = plan2.weekStartsOn === 7 ? 7 : 1;
    date.setDate(date.getDate() + (week - 1) * 7 + (weekday - first + 7) % 7);
    return dateKey(date);
  }
  function currentPlanWeek(plan2, today = /* @__PURE__ */ new Date()) {
    if (!parseDate(plan2.startDate)) return 1;
    const start = baseDate(plan2, today);
    const civil = (date) => Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    return clampSelectedWeek(Math.floor((civil(today) - civil(start)) / 6048e5) + 1, plan2.weekCount);
  }
  function timeOrNull(value) {
    try {
      return clockMinutes(value);
    } catch {
      return null;
    }
  }
  function effectiveTimeline(plan2) {
    const source = Array.isArray(plan2.timeline) ? plan2.timeline : [];
    return source.map((slot, index) => {
      const startMinute = timeOrNull(slot.startTime);
      if (startMinute === null) return null;
      let endMinute = timeOrNull(slot.endTime);
      if (!slot.endTime) {
        const nextStart = source.slice(index + 1).map((next) => timeOrNull(next.startTime)).find((value) => value !== null && value > startMinute);
        endMinute = Math.min(startMinute + 45, nextStart ?? 1439, 1439);
      }
      if (endMinute === null || endMinute <= startMinute) return null;
      return { ...slot, index, number: index + 1, startTime: minuteClock(startMinute), endTime: minuteClock(endMinute), startMinute, endMinute };
    }).filter(Boolean);
  }
  function validateTimeline(timeline) {
    if (!Array.isArray(timeline) || !timeline.length) throw new Error("\u8BF7\u81F3\u5C11\u4FDD\u7559\u4E00\u4E2A\u65F6\u95F4\u6BB5");
    let previousEnd = -1;
    for (const slot of timeline) {
      const start = clockMinutes(slot.startTime), end = clockMinutes(slot.endTime);
      if (end <= start) throw new Error("\u7ED3\u675F\u65F6\u95F4\u987B\u665A\u4E8E\u5F00\u59CB\u65F6\u95F4");
      if (start < previousEnd) throw new Error("\u65F6\u95F4\u6BB5\u4E0D\u80FD\u91CD\u53E0\uFF0C\u8BF7\u6309\u5148\u540E\u987A\u5E8F\u6392\u5217");
      previousEnd = end;
    }
    return true;
  }
  function isSkipped(card, week, weekday, plan2, today) {
    return (card.exceptions || []).some((exception) => {
      if (exception?.action !== "skip") return false;
      const sameWeek = Number(exception.week) === week || exception.date && exception.date === weekDate(plan2, week, weekday, today);
      const sameDay = !exception.weekday && !exception.weekdays || Number(exception.weekday) === weekday || exception.weekdays?.includes(weekday);
      return sameWeek && sameDay;
    });
  }
  function overlaps(a, b) {
    return a.weekday === b.weekday && a.startMinute < b.endMinute && b.startMinute < a.endMinute;
  }
  function assignLanes(items) {
    const commit2 = (group) => {
      const ends = [];
      for (const item of group) {
        let lane = ends.findIndex((end) => end <= item.startMinute);
        if (lane < 0) lane = ends.length;
        ends[lane] = item.endMinute;
        item.lane = lane;
      }
      group.forEach((item) => {
        item.laneCount = ends.length;
      });
    };
    for (let day = 1; day <= 7; day++) {
      const sorted = items.filter((item) => item.weekday === day).sort((a, b) => a.startMinute - b.startMinute || b.endMinute - a.endMinute);
      let group = [], end = -1;
      for (const item of sorted) {
        if (item.startMinute >= end && group.length) {
          commit2(group);
          group = [];
        }
        group.push(item);
        end = Math.max(group.length === 1 ? -1 : end, item.endMinute);
      }
      if (group.length) commit2(group);
    }
  }
  function projectTimetable(plan2, requestedWeek, today = /* @__PURE__ */ new Date()) {
    const week = clampSelectedWeek(requestedWeek, plan2.weekCount), active = [], future = [], unscheduledCards = [];
    for (const card of plan2.cards || []) {
      const startMinute = timeOrNull(card.startTime), endMinute2 = timeOrNull(card.endTime);
      if (startMinute === null || endMinute2 === null || endMinute2 <= startMinute || !card.weekdays?.length) {
        unscheduledCards.push(card);
        continue;
      }
      const weeks = [...new Set(card.weekRule?.weeks || [])].filter((w) => w >= 1 && w <= plan2.weekCount).sort((a, b) => a - b);
      for (const weekday of card.weekdays) {
        const nextWeek = weeks.find((w) => w >= week && !isSkipped(card, w, weekday, plan2, today));
        if (!nextWeek) continue;
        const item = { card, cardId: card.id, key: card.id + "-" + weekday, weekday, startMinute, endMinute: endMinute2, ghost: nextWeek !== week, nextWeek, nextDate: weekDate(plan2, nextWeek, weekday, today), lane: 0, laneCount: 1 };
        (item.ghost ? future : active).push(item);
      }
    }
    assignLanes(active);
    const occurrences = [...active];
    future.sort((a, b) => a.nextWeek - b.nextWeek || a.weekday - b.weekday || a.startMinute - b.startMinute);
    for (const item of future) if (!occurrences.some((other) => overlaps(item, other))) occurrences.push(item);
    const timeline = effectiveTimeline(plan2).filter((slot) => !slot.hidden);
    const starts = [...timeline.map((slot) => slot.startMinute), ...occurrences.map((item) => item.startMinute)];
    const ends = [...timeline.map((slot) => slot.endMinute), ...occurrences.map((item) => item.endMinute)];
    const originMinute = starts.length ? Math.min(...starts) : 480;
    const endMinute = ends.length ? Math.max(...ends) : 1080;
    for (const item of occurrences) {
      item.top = (item.startMinute - originMinute) * PIXELS_PER_MINUTE;
      item.height = (item.endMinute - item.startMinute) * PIXELS_PER_MINUTE;
    }
    let labelEnd = 0;
    const labels = [...timeline].sort((a, b) => a.startMinute - b.startMinute).map((slot) => {
      const actualTop = (slot.startMinute - originMinute) * PIXELS_PER_MINUTE;
      const actualHeight = (slot.endMinute - slot.startMinute) * PIXELS_PER_MINUTE;
      const height = Math.max(plan2.timelineMode === "blocks" ? 48 : 36, actualHeight);
      const anchor = actualTop + actualHeight / 2;
      const top = Math.max(0, labelEnd, anchor - height / 2);
      labelEnd = top + height;
      return { ...slot, top, height, anchor, shifted: height !== actualHeight || top !== actualTop };
    });
    const gaps = [];
    let covered = originMinute;
    for (const slot of [...timeline].sort((a, b) => a.startMinute - b.startMinute)) {
      if (slot.startMinute > covered) gaps.push({ startMinute: covered, endMinute: slot.startMinute });
      covered = Math.max(covered, slot.endMinute);
    }
    if (covered < endMinute && timeline.length) gaps.push({ startMinute: covered, endMinute });
    for (const gap of gaps) {
      gap.startTime = minuteClock(gap.startMinute);
      gap.endTime = minuteClock(gap.endMinute);
      gap.top = (gap.startMinute - originMinute) * PIXELS_PER_MINUTE;
      gap.height = (gap.endMinute - gap.startMinute) * PIXELS_PER_MINUTE;
      gap.labelVisible = gap.height >= 40 && !labels.some((label) => label.top < gap.top + gap.height / 2 + 17 && label.top + label.height > gap.top + gap.height / 2 - 17);
    }
    const dayOrder = plan2.weekStartsOn === 7 ? [7, 1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5, 6, 7];
    return { week, originMinute, endMinute, height: Math.max((endMinute - originMinute) * PIXELS_PER_MINUTE, labelEnd), pixelsPerMinute: PIXELS_PER_MINUTE, timeline, labels, gaps, occurrences, unscheduledCards, days: dayOrder.map((weekday) => ({ weekday, date: weekDate(plan2, week, weekday, today), today: weekDate(plan2, week, weekday, today) === dateKey(today) })) };
  }

  // modules/timetable-card-display.mjs
  var DAYS = ["\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D", "\u5468\u65E5"];
  function isCardFieldVisible(card, key) {
    const display = card.display || {};
    if (["title", "color", "location"].includes(key)) return display[key] !== false;
    if (key === "startTime" || key === "endTime") return display[key] ?? display.time === true;
    return display[key] === true;
  }
  function visibleCardFields(card) {
    const fields = [];
    const add = (key, value) => {
      if (value && isCardFieldVisible(card, key)) fields.push({ key, value });
    };
    add("title", card.title);
    add("category", card.category);
    add("location", card.location ? "@ " + card.location : "");
    add("teacher", card.teacher);
    add("className", card.className);
    add("participants", card.participants);
    add("weekdays", card.weekdays?.map((day) => DAYS[day - 1]).join("\u3001"));
    add("weeks", "\u7B2C " + compactWeeks(card.weekRule?.weeks || []) + " \u5468");
    const start = isCardFieldVisible(card, "startTime"), end = isCardFieldVisible(card, "endTime");
    if (start && end) fields.push({ key: "time", value: card.startTime + "\u2013" + card.endTime });
    else if (start) fields.push({ key: "time", value: "\u5F00\u59CB " + card.startTime });
    else if (end) fields.push({ key: "time", value: "\u7ED3\u675F " + card.endTime });
    add("note", card.note);
    return fields;
  }
  function occurrenceDetails(item) {
    const fields = visibleCardFields(item.card).filter((field) => field.key !== "title").map((field) => field.value);
    if (!item.ghost) return fields;
    const next = "\u4E0B\u6B21\uFF1A" + (isCardFieldVisible(item.card, "weeks") ? "\u7B2C " + item.nextWeek + " \u5468 \xB7 " : "") + item.nextDate.slice(5).replace("-", "/");
    return ["\u975E\u672C\u5468", next, ...fields];
  }

  // modules/timetable-image.mjs
  function cardColor(value) {
    return /^#[0-9a-f]{6}$/i.test(String(value)) ? value : "#e3f0e3";
  }

  // modules/timetable-presentation.mjs
  var DAYS2 = ["\u5468\u4E00", "\u5468\u4E8C", "\u5468\u4E09", "\u5468\u56DB", "\u5468\u4E94", "\u5468\u516D", "\u5468\u65E5"];
  var ICONS = {
    calendar: '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01"/>',
    academic: '<path d="m2 9 10-5 10 5-10 5zM6 11v6c4 3 8 3 12 0v-6M22 9v8"/>',
    cards: '<rect x="5" y="5" width="15" height="16" rx="2"/><path d="M15 2H4a2 2 0 0 0-2 2v12M8 10h9M8 14h9M8 18h5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    import: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    export: '<path d="M12 16V3m-5 5 5-5 5 5M4 16v5h16v-5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    clockGear: '<path d="M11 19a8 8 0 1 1 8-9M11 5v6l-3 2"/><path d="m17 12 1.2 1.2 1.8-.1.4 1.8 1.4 1.1-.9 1.6.2 1.8-1.8.5-1.1 1.4-1.6-.9-1.8.2-.5-1.8-1.4-1.1.9-1.6-.2-1.8 1.8-.5z"/><circle cx="17.2" cy="17.2" r="1.6"/>',
    left: '<path d="m14 5-7 7 7 7"/>',
    right: '<path d="m10 5 7 7-7 7"/>',
    up: '<path d="m5 14 7-7 7 7"/>',
    down: '<path d="m5 10 7 7 7-7"/>',
    close: '<path d="m6 6 12 12M6 18 18 6"/>',
    eye: '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
    eyeOff: '<path d="m3 3 18 18M9.8 5.2A12 12 0 0 1 12 5c6.5 0 10 7 10 7a18 18 0 0 1-3.1 3.9M6.2 6.2A20 20 0 0 0 2 12s3.5 7 10 7a12 12 0 0 0 5.2-1.2M10 10a3 3 0 0 0 4 4"/>',
    folder: '<path d="M3 7V4h6l2 3h10v13H3zM3 10h18"/>',
    edit: '<path d="m16 3 5 5-12 12-6 1 1-6zM14 5l5 5"/>',
    trash: '<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7M14 10v7"/>',
    bell: '<path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 8a2.5 2.5 0 0 1 5 0c0 2-2.5 2-2.5 4M12 16v.01"/>',
    share: '<circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="m8.5 10.5 7-4m-7 7 7 4"/>',
    file: '<path d="M14 3H5v18h14V8zM14 3v5h5M8 12h8M8 16h6"/>',
    spark: '<path d="m12 3 2.6 6.4L21 12l-6.4 2.6L12 21l-2.6-6.4L3 12l6.4-2.6z"/>',
    qq: '<ellipse cx="12" cy="13" rx="6" ry="8"/><path d="M8 9h.01M16 9h.01M10 12h4M6 13l-3 4m15-4 3 4M7 21H4m13 0h3"/>',
    wechat: '<path d="M14 14c-1 1-3 2-5 2l-4 2 1-4C0 8 5 3 11 4c4 0 7 2 7 5"/><path d="M22 15c0-3-3-5-6-5s-6 2-6 5 3 5 6 5l4 2-1-3c2-1 3-2 3-4M7 9h.01M12 9h.01M14 14h.01M18 14h.01"/>',
    star: '<path d="m12 3 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z"/>',
    moments: '<circle cx="12" cy="12" r="9"/><path d="m12 3 4 7-4 2M20 8h-8l-2 4M20 17l-4-7M12 21l4-7-4-2M4 17h8l2-4M4 7l4 7"/>',
    general: '<path d="m12 3 9 9-9 9-9-9z"/>'
  };
  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  }
  function icon(name) {
    return '<svg class="tt-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + (ICONS[name] || ICONS.general) + "</svg>";
  }
  function button(action, label, attributes = "", className = "") {
    return '<button type="button" class="timetable-v2-button ' + className + '" data-v2-action="' + action + '" ' + attributes + ">" + label + "</button>";
  }
  function iconButton(action, name, label, attributes = "", className = "") {
    return '<button type="button" class="tt-icon-button ' + className + '" data-v2-action="' + action + '" aria-label="' + escapeHtml(label) + '" title="' + escapeHtml(label) + '" ' + attributes + ">" + icon(name) + "</button>";
  }
  function occurrenceCard(item) {
    const card = item.card, left = item.lane / item.laneCount * 100, width = 100 / item.laneCount;
    const subtitle = occurrenceDetails(item).map((line) => "<small>" + escapeHtml(line) + "</small>").join("");
    const label = card.title + " \xB7 " + card.startTime + "\u2013" + card.endTime + (item.ghost ? " \xB7 \u975E\u672C\u5468\uFF0C\u4E0B\u6B21 " + item.nextDate : "");
    const title = isCardFieldVisible(card, "title") ? "<strong>" + escapeHtml(card.title) + "</strong>" : "";
    return '<button type="button" class="timetable-v2-card' + (item.ghost ? " is-ghost" : "") + '" data-v2-action="show-detail" data-card-id="' + escapeHtml(card.id) + '" aria-label="' + escapeHtml(label) + '" title="' + escapeHtml(label) + '" style="--card-color:' + cardColor(isCardFieldVisible(card, "color") ? card.color : "#c5ccc2") + ";top:" + item.top + "px;height:" + item.height + "px;left:calc(" + left + "% + 5px);width:calc(" + width + '% - 10px)"><span class="tt-card-content">' + title + subtitle + (!title && !subtitle ? icon("cards") : "") + "</span></button>";
  }
  function renderGrid(plan2, week) {
    const projection = projectTimetable(plan2, week);
    const head = '<thead><tr><th class="tt-time-head">' + button("open-timeline", icon("clock") + "<span>\u65F6\u95F4</span>", 'aria-label="\u8BBE\u7F6E\u65F6\u95F4\u8F74" title="\u8BBE\u7F6E\u65F6\u95F4\u8F74"', "tt-time-corner") + "</th>" + projection.days.map((day) => '<th class="' + (day.today ? "is-today" : "") + '">' + DAYS2[day.weekday - 1] + "<small>" + day.date.slice(5).replace("-", "/") + "</small></th>").join("") + "</tr></thead>";
    const gaps = projection.gaps.map((gap) => '<span class="tt-gap-band" style="top:' + gap.top + "px;height:" + gap.height + 'px"></span>').join("");
    const bands = gaps + projection.timeline.map((slot) => '<span class="tt-slot-band" style="top:' + (slot.startMinute - projection.originMinute) * projection.pixelsPerMinute + "px;height:" + (slot.endMinute - slot.startMinute) * projection.pixelsPerMinute + 'px"></span>').join("");
    const time = '<th scope="row"><div class="tt-day-track tt-time-track" style="height:' + projection.height + 'px">' + gaps + projection.gaps.filter((gap) => gap.labelVisible).map((gap) => '<span class="tt-gap-label" style="top:' + (gap.top + gap.height / 2 - 17) + 'px">\u7A7A\u6863<small>' + gap.startTime + "\u2013" + gap.endTime + "</small></span>").join("") + projection.labels.map((slot) => '<span class="tt-slot-label' + (slot.shifted ? " tt-slot-callout" : "") + '" style="top:' + slot.top + "px;height:" + slot.height + 'px"><b>' + slot.number + "</b><small>" + slot.startTime + "\u2013" + slot.endTime + "</small>" + (plan2.timelineMode === "blocks" ? "<em>" + escapeHtml(slot.label) + "</em>" : "") + "</span>").join("") + '<svg class="tt-label-leaders" viewBox="0 0 12 ' + projection.height + '" preserveAspectRatio="none" aria-hidden="true">' + projection.labels.filter((slot) => slot.shifted).map((slot) => '<path d="M0 ' + (slot.top + slot.height / 2) + " L10 " + slot.anchor + ' H12"/>').join("") + "</svg></div></th>";
    const cells = projection.days.map((day) => '<td><div class="tt-day-track" style="height:' + projection.height + 'px">' + bands + projection.occurrences.filter((item) => item.weekday === day.weekday).map(occurrenceCard).join("") + "</div></td>").join("");
    const invalid = projection.unscheduledCards.length ? '<div class="tt-notice">' + icon("help") + "\u6709 " + projection.unscheduledCards.length + " \u5F20\u65F6\u95F4\u5361\u9700\u8981\u8865\u5168\u65F6\u95F4\u6216\u661F\u671F\u3002" + button("manage-cards", "\u67E5\u770B\u5E76\u8865\u5168\u65F6\u95F4") + "</div>" : "";
    const empty = projection.occurrences.length ? "" : '<p class="tt-hint tt-week-empty">\u672C\u5468\u6682\u65E0\u5B89\u6392' + (plan2.cards.length ? "\uFF0C\u53EF\u5207\u6362\u5468\u6B21\u6216\u67E5\u770B\u65F6\u95F4\u5361\u8BBE\u7F6E\u3002" : "\uFF0C\u70B9\u51FB\u53F3\u4E0A\u89D2\u201C\uFF0B\u201D\u6DFB\u52A0\u65F6\u95F4\u5361\u3002") + "</p>";
    return invalid + '<div class="tt-grid-scroll"><table class="timetable-v2-grid" aria-label="\u6BCF\u5468\u65F6\u95F4\u8868"><colgroup><col class="tt-time-col">' + projection.days.map(() => "<col>").join("") + "</colgroup>" + head + "<tbody><tr>" + time + cells + "</tr></tbody></table></div>" + empty;
  }
  function renderPlanner(plan2, data2, menuMarkup2 = "", weekEditorOpen2 = false) {
    const week = plan2 ? Math.max(1, Math.min(plan2.weekCount, Number(data2.currentWeek) || 1)) : 1, max = plan2?.weekCount || 1, today = /* @__PURE__ */ new Date();
    const dateLabel = today.getFullYear() + "\u5E74" + (today.getMonth() + 1) + "\u6708" + today.getDate() + "\u65E5 " + DAYS2[(today.getDay() + 6) % 7];
    const editor = weekEditorOpen2 ? '<input class="tt-week-input" data-v2-week-input type="number" min="1" max="' + max + '" value="' + week + '" aria-label="\u8F93\u5165\u5468\u6570">' : '<button type="button" class="tt-week-label" data-v2-action="edit-week" title="\u70B9\u51FB\u8F93\u5165\u5468\u6570" ' + (!plan2 ? "disabled" : "") + ">\u7B2C " + week + " \u5468</button>";
    const body = plan2 ? renderGrid(plan2, week) : '<section class="timetable-v2-empty"><div class="tt-empty-icon">' + icon("calendar") + "</div><h2>\u521B\u5EFA\u4F60\u7684\u7B2C\u4E00\u5F20\u65F6\u95F4\u8868</h2><p>\u6DFB\u52A0\u8BFE\u7A0B\u6216\u901A\u7528\u5B89\u6392\uFF0C\u4E5F\u53EF\u4EE5\u5148\u5BFC\u5165\u65E7\u8BFE\u8868\u3002</p>" + button("new-plan", "\uFF0B \u521B\u5EFA\u65F6\u95F4\u8868") + "</section>";
    return '<div class="timetable-v2 timetable-v3"><section class="tt-planner"><header class="timetable-v2-toolbar"><button type="button" class="tt-identity" data-v2-action="title-manage" aria-label="\u6253\u5F00\u65F6\u95F4\u8868\u7BA1\u7406"><span class="tt-brand-icon">' + icon("calendar") + '</span><span><span class="tt-plan-title" role="heading" aria-level="1">' + escapeHtml(plan2?.name || "\u6211\u7684\u65F6\u95F4\u8868") + '</span><span class="tt-subtitle">\u65F6\u95F4\u8868</span></span></button><div class="tt-week">' + iconButton("previous-week", "left", "\u4E0A\u4E00\u5468", week <= 1 ? "disabled" : "", "tt-week-arrow") + '<div class="tt-week-center">' + editor + '<input class="tt-week-range" type="range" min="1" max="' + max + '" value="' + week + '" data-v2-week-progress aria-label="\u62D6\u52A8\u9009\u62E9\u5468\u6570" style="--fill:' + (max > 1 ? (week - 1) / (max - 1) * 100 : 0) + '%" ' + (!plan2 ? "disabled" : "") + '><time class="tt-today">\u4ECA\u5929 \xB7 ' + dateLabel + "</time></div>" + iconButton("next-week", "right", "\u4E0B\u4E00\u5468", week >= max ? "disabled" : "", "tt-week-arrow") + '</div><div class="timetable-v2-actions">' + iconButton("open-create-menu", "plus", "\u521B\u5EFA", 'aria-expanded="' + (data2.surface === "create") + '"') + iconButton("open-import-menu", "import", "\u5BFC\u5165", 'aria-expanded="' + (data2.surface === "import") + '"') + iconButton("open-timetable-settings", "clockGear", "\u65F6\u95F4\u8868\u8BBE\u7F6E") + menuMarkup2 + "</div></header>" + body + "</section></div>";
  }

  // modules/timetable-styles.mjs
  function injectTimetableStyles() {
    if (document.getElementById("timetable-v3-style")) return;
    const style = document.createElement("style");
    style.id = "timetable-v3-style";
    style.textContent = `
  .timetable-v3,#timetable-v2-drawer{--tt-line:var(--border);--tt-green:var(--accent-ink);--tt-muted:var(--text-muted);color:var(--text,var(--accent-ink));font-family:var(--sans,sans-serif)}
  .timetable-v3{max-width:1500px!important;margin:0 auto;padding:28px!important;min-width:0}
  .timetable-v3 * ,#timetable-v2-drawer *{box-sizing:border-box}
  .tt-icon{width:21px;height:21px;flex-shrink:0;vertical-align:middle}
  .tt-planner{background:var(--bg-card);border:1px solid var(--tt-line);border-radius:26px;box-shadow:0 6px 35px color-mix(in srgb, var(--accent) 6%, transparent);padding:24px;min-width:0}
  .timetable-v3 .timetable-v2-toolbar{display:grid;grid-template-columns:1fr auto 1fr;align-items:center;gap:20px;background:transparent!important;border:0!important;box-shadow:none!important;padding:8px 4px 32px!important}
  .tt-identity{display:flex;align-items:center;gap:14px;background:none;border:0;color:inherit;cursor:pointer;text-align:left;min-width:0;padding:0}
  .tt-brand-icon .tt-icon{width:36px;height:36px;color:var(--tt-green)}
  .tt-plan-title{display:block;font-size:calc(24px * var(--appearance-font-scale, 1));font-weight:750;letter-spacing:.02em;overflow-wrap:anywhere}.tt-subtitle{display:block;color:var(--tt-muted);font-size:calc(12px * var(--appearance-font-scale, 1));margin-top:5px}
  .tt-week{display:flex;align-items:flex-start;gap:12px}.tt-week-center{display:flex;align-items:center;flex-direction:column;width:150px;gap:9px}
  .tt-week-label{border:0;background:none;color:inherit;font:700 calc(18px * var(--appearance-font-scale, 1)) var(--sans,sans-serif);cursor:pointer;line-height:34px;white-space:nowrap}
  .tt-week-input{width:100px;text-align:center;border:1px solid var(--tt-green);border-radius:8px;font-size:calc(18px * var(--appearance-font-scale, 1));padding:5px}
  .tt-week-range{width:100%;height:4px;accent-color:var(--tt-green);cursor:pointer;margin:0}.tt-today{font-size:calc(10px * var(--appearance-font-scale, 1));color:var(--tt-muted);white-space:nowrap}
  .timetable-v3 .timetable-v2-actions{display:flex;justify-self:end;gap:10px;position:relative}
  .tt-icon-button{display:inline-flex;align-items:center;justify-content:center;width:38px;height:38px;border:0;border-radius:50%;background:var(--bg-elev,var(--bg-card));color:var(--tt-green);cursor:pointer;flex-shrink:0}
  .tt-icon-button:hover{background:var(--bg-card)}.tt-icon-button:disabled{opacity:.35;cursor:default}
  .tt-menu{position:absolute;right:0;top:48px;width:210px;background:var(--bg-card);border:1px solid var(--tt-line);border-radius:14px;box-shadow:0 12px 30px color-mix(in srgb, var(--accent) 14%, transparent);padding:8px;z-index:20;display:grid;gap:5px}
  .tt-menu button{text-align:left;justify-content:flex-start!important}
  .tt-grid-scroll{overflow:auto;border:1px solid var(--tt-line);border-radius:17px;max-width:100%}
  .timetable-v3 .timetable-v2-grid{display:table!important;table-layout:fixed;width:100%;min-width:820px;border-collapse:separate;border-spacing:0;margin:0!important;background:transparent!important;border:0!important}
  .tt-time-col{width:95px}.timetable-v2-grid th,.timetable-v2-grid td{border:0;border-right:1px solid var(--tt-line);padding:0;vertical-align:top}
  .timetable-v2-grid th:last-child,.timetable-v2-grid td:last-child{border-right:0}
  .timetable-v2-grid thead th{height:70px;text-align:center;padding:16px 3px 10px;font-size:calc(14px * var(--appearance-font-scale, 1));background:var(--bg-elev,var(--bg-card));border-bottom:1px solid var(--tt-line)}
  .timetable-v2-grid thead small{display:block;font-size:calc(11px * var(--appearance-font-scale, 1));color:var(--tt-muted);margin-top:5px;font-weight:400}
  .timetable-v2-grid .tt-time-head{font-size:calc(12px * var(--appearance-font-scale, 1));color:var(--tt-muted)}.tt-time-corner{background:transparent;width:26px;height:26px}.tt-time-corner .tt-icon{width:17px;height:17px}
  .timetable-v2-grid .is-today{color:var(--tt-green);background:var(--accent-soft)!important}
  .tt-day-track{position:relative;min-height:1px}.tt-time-track{background:var(--bg-elev,var(--bg-card))}
  .tt-slot-band{position:absolute;left:0;right:0;background:var(--bg-card);border-top:1px solid var(--tt-line);border-bottom:1px solid var(--tt-line);pointer-events:none}
  .tt-gap-band{position:absolute;left:0;right:0;pointer-events:none;background:repeating-linear-gradient(135deg,color-mix(in srgb, var(--accent) 4%, transparent),color-mix(in srgb, var(--accent) 4%, transparent) 4px,transparent 4px,transparent 9px);border-top:1px dashed var(--border);border-bottom:1px dashed var(--border)}
  .tt-gap-label{position:absolute;left:0;right:0;text-align:center;font-size:calc(10px * var(--appearance-font-scale, 1));font-weight:400;line-height:16px;color:var(--tt-muted)}.tt-gap-label small{display:block;font-size:calc(9px * var(--appearance-font-scale, 1))}
  .tt-label-leaders{position:absolute;right:0;top:0;width:12px;height:100%;pointer-events:none;fill:none;stroke:var(--tt-green);stroke-width:1}
  .tt-slot-label{position:absolute;left:0;right:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:var(--bg-elev,var(--bg-card));border-top:1px solid var(--tt-line);border-bottom:1px solid var(--tt-line);overflow:hidden;gap:3px;line-height:16px}
  .tt-slot-label.tt-slot-callout{right:12px;gap:0;border:1px solid var(--border);border-radius:6px;background:var(--bg-card)}
  .tt-slot-label b{font-size:calc(15px * var(--appearance-font-scale, 1));color:var(--tt-green)}.tt-slot-label small{font-size:calc(9px * var(--appearance-font-scale, 1));color:var(--tt-muted);font-weight:400;white-space:nowrap}.tt-slot-label em{font-size:calc(10px * var(--appearance-font-scale, 1));font-style:normal}
  .timetable-v3 .timetable-v2-card{position:absolute;display:block;box-sizing:border-box;min-height:0!important;padding:0!important;margin:0!important;border:0!important;border-radius:11px!important;background:color-mix(in srgb,var(--card-color) 17%,var(--bg-card))!important;color:var(--text,var(--accent-ink))!important;text-align:left;overflow:hidden;cursor:pointer;transform:none!important;box-shadow:inset 0 0 0 1px color-mix(in srgb,var(--card-color) 15%,transparent)!important}
  .tt-card-content{display:flex;height:100%;padding:12px 9px;flex-direction:column;justify-content:center;gap:4px;overflow:hidden}.tt-card-content strong{font-size:calc(12px * var(--appearance-font-scale, 1));line-height:1.4;overflow-wrap:anywhere}.tt-card-content small{display:block;font-size:calc(10px * var(--appearance-font-scale, 1));line-height:1.4;overflow-wrap:anywhere}
  .timetable-v3 .timetable-v2-card.is-ghost{background:var(--bg-card)!important;color:var(--accent-ink)!important;box-shadow:inset 0 0 0 1px var(--shadow-color, #0002)!important}
  .tt-notice{display:flex;align-items:center;gap:8px;font-size:calc(12px * var(--appearance-font-scale, 1));padding:10px;margin-bottom:10px;background:var(--bg-card);border-radius:10px;flex-wrap:wrap}
  .tt-hint{font-size:calc(12px * var(--appearance-font-scale, 1));line-height:1.8;color:var(--tt-muted)}.tt-week-empty{text-align:center;margin-top:16px}
  .timetable-v2-empty{text-align:center;padding:70px 20px}.tt-empty-icon .tt-icon{width:48px;height:48px;color:var(--tt-green)}
  .timetable-v3 .timetable-v2-button,#timetable-v2-drawer .timetable-v2-button{display:inline-flex;align-items:center;justify-content:center;gap:7px;border:1px solid var(--border);background:var(--bg-card);color:var(--tt-green);border-radius:10px;padding:9px 13px;font:inherit;font-size:calc(12px * var(--appearance-font-scale, 1));cursor:pointer;line-height:1.4}
  .timetable-v2-button .tt-icon{width:17px;height:17px}.timetable-v2-button:disabled{opacity:.4;cursor:default!important}
  #timetable-v2-drawer .timetable-v2-button.active,#timetable-v2-drawer .tt-primary{background:var(--tt-green)!important;color:var(--text-muted)!important;border-color:var(--tt-green)!important}
  #timetable-v2-drawer{position:fixed;inset:0 0 0 auto;margin:0;height:100dvh;max-height:100dvh;width:min(800px,100vw);max-width:100vw;border:0;border-left:1px solid var(--tt-line);padding:0;background:var(--bg-card);box-shadow:-15px 0 60px color-mix(in srgb, var(--accent) 13%, transparent);overflow:hidden}
  #timetable-v2-drawer[open]{display:flex;flex-direction:column}#timetable-v2-drawer::backdrop{background:color-mix(in srgb, var(--accent) 21%, transparent);backdrop-filter:blur(4px)}
  .tt-drawer-header{display:flex;align-items:center;justify-content:space-between;padding:24px 28px;gap:15px;flex-shrink:0}#timetable-v2-drawer-title{display:flex;align-items:center;gap:10px;margin:0;font-size:calc(22px * var(--appearance-font-scale, 1));font-weight:750}
  #timetable-v2-drawer-title .tt-icon{color:var(--tt-green);width:25px;height:25px}
  .timetable-v2-settings-tabs{display:flex;align-items:center;gap:5px;padding:0 24px 17px;overflow-x:auto;border-bottom:1px solid var(--tt-line);flex-shrink:0}
  #timetable-v2-drawer .timetable-v2-settings-tabs button{border:0;background:transparent;white-space:nowrap;padding:11px 12px;color:var(--tt-muted)}
  #timetable-v2-drawer .timetable-v2-settings-tabs button.active{color:var(--tt-green)!important;background:var(--accent-soft)!important}
  .tt-drawer-body{overflow-y:auto;min-height:0;padding:26px 28px;flex:1}.timetable-v2-heading{display:flex;align-items:center;justify-content:space-between;gap:16px;margin-bottom:22px}.timetable-v2-heading h3{font-size:calc(18px * var(--appearance-font-scale, 1));margin:0}.timetable-v2-heading p{margin:10px 0 0;font-size:calc(12px * var(--appearance-font-scale, 1));color:var(--tt-muted);line-height:1.7}
  .timetable-v2-card-list{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.timetable-v2-card-tile{border:1px solid color-mix(in srgb,var(--card-color) 20%,transparent);border-radius:20px;background:color-mix(in srgb,var(--card-color) 16%,var(--bg-card));padding:28px 14px;color:inherit;text-align:center;cursor:pointer;min-height:145px}.timetable-v2-card-tile strong{display:block;font-size:calc(17px * var(--appearance-font-scale, 1));margin-bottom:12px}.timetable-v2-card-tile small{display:block;font-size:calc(12px * var(--appearance-font-scale, 1));color:var(--tt-muted);line-height:1.7}
  .tt-plan-list{display:grid;gap:10px}.tt-plan-row{border:1px solid var(--tt-line);border-radius:13px;padding:12px;display:flex;gap:10px;align-items:center;flex-wrap:wrap}.tt-plan-row.selected{border-color:var(--accent);background:var(--bg-card)}.tt-plan-select{flex:1;text-align:left;min-width:140px;border:0;background:transparent;color:inherit;cursor:pointer;font-size:calc(15px * var(--appearance-font-scale, 1));font-weight:650;padding:5px}.tt-plan-select small{display:block;font-size:calc(11px * var(--appearance-font-scale, 1));font-weight:400;color:var(--tt-muted);margin-top:6px}.tt-row-actions{display:flex;gap:4px}.tt-row-actions .tt-icon-button{width:30px;height:30px}.tt-row-actions .tt-icon{width:16px;height:16px}
  .tt-section{padding:18px 0;border-bottom:1px solid var(--tt-line)}.tt-section h4{font-size:calc(14px * var(--appearance-font-scale, 1));margin:0 0 14px}.tt-form{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}.tt-field{display:flex;flex-direction:column;gap:7px;font-size:calc(12px * var(--appearance-font-scale, 1));color:var(--tt-muted);min-width:0}.tt-field.full{grid-column:1/-1}.tt-field input,.tt-field textarea,.tt-field select,.tt-timeline-row input,.tt-timeline-mode{width:100%;min-width:0;border:1px solid var(--border);border-radius:9px;padding:10px 11px;background:var(--bg-elev,var(--bg-card));color:var(--text,var(--accent-ink));font:inherit;font-size:calc(13px * var(--appearance-font-scale, 1))}.tt-field input[type=color]{height:40px;padding:4px}.tt-field textarea{min-height:70px;resize:vertical}
  .tt-checks{display:flex;gap:13px;flex-wrap:wrap;font-size:calc(12px * var(--appearance-font-scale, 1))}.tt-checks label{display:flex;align-items:center;gap:5px}.tt-checks input{accent-color:var(--tt-green)}.tt-week-modes{display:flex;gap:8px;flex-wrap:wrap;margin-bottom:14px}.tt-week-grid{display:grid;grid-template-columns:repeat(10,1fr);gap:7px}#timetable-v2-drawer .tt-week-grid button{padding:8px 2px}
  .tt-footer{display:flex;justify-content:flex-end;gap:9px;padding:18px 28px;border-top:1px solid var(--tt-line);flex-shrink:0;background:var(--bg-card)}
  [data-v2-error]{color:#a34236;font-size:calc(12px * var(--appearance-font-scale, 1));line-height:1.6;padding:0 28px;flex-shrink:0}[data-v2-error]:not(:empty){padding-top:10px;padding-bottom:10px;background:#fff1ed}
  .tt-detail{display:grid;grid-template-columns:90px 1fr;gap:14px;font-size:calc(13px * var(--appearance-font-scale, 1));line-height:1.7}.tt-detail dt{color:var(--tt-muted)}.tt-detail dd{margin:0;overflow-wrap:anywhere;white-space:pre-wrap}
  .tt-timeline-row{display:grid;grid-template-columns:25px minmax(65px,1fr) minmax(110px,1fr) minmax(110px,1fr) 25px 68px;gap:8px;align-items:center;padding:12px 0;border-bottom:1px solid var(--tt-line)}.tt-timeline-row>span{font-size:calc(13px * var(--appearance-font-scale, 1));color:var(--tt-green)}.tt-clock-field{display:flex;align-items:center;gap:3px;min-width:0}.tt-clock-field input[type=time]{width:30px;min-width:30px;padding:5px 2px;color:transparent;position:relative}.tt-clock-field input[type=time]::-webkit-calendar-picker-indicator{margin:0;position:absolute;inset:0;width:100%;height:100%;cursor:pointer}.tt-timeline-row .tt-icon-button{width:30px;height:30px}.tt-timeline-row .tt-row-actions{gap:2px}.tt-timeline-labels{font-size:calc(11px * var(--appearance-font-scale, 1));color:var(--tt-muted);display:flex;gap:35px;margin-top:16px}
  .tt-share-targets{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:10px;margin:20px 0}.tt-share-target{display:flex;flex-direction:column;align-items:center;gap:12px;padding:19px 6px;border:1px solid var(--tt-line);border-radius:15px;background:var(--bg-elev,var(--bg-card));color:var(--tt-green);font-size:calc(12px * var(--appearance-font-scale, 1));cursor:pointer}.tt-share-target .tt-icon{width:29px;height:29px}.tt-share-target.active{border-color:var(--tt-green);background:var(--accent-soft)}#timetable-share-preview{display:block;width:100%;height:auto;border:1px solid var(--tt-line);border-radius:12px;margin:16px 0}[data-share-status]{font-size:calc(12px * var(--appearance-font-scale, 1));line-height:1.7;color:var(--tt-muted)}
  @media(max-width:900px){.timetable-v3{padding:14px!important}.tt-planner{padding:16px}.timetable-v3 .timetable-v2-toolbar{gap:10px;grid-template-columns:1fr auto}.tt-week{grid-row:2;grid-column:1/-1;justify-self:center;margin-top:10px}.tt-plan-title{font-size:calc(21px * var(--appearance-font-scale, 1))}.tt-brand-icon .tt-icon{width:29px;height:29px}.tt-week-center{width:180px}.tt-week-arrow{margin-top:0}}
  @media(max-width:550px){.timetable-v3{padding:8px!important}.tt-planner{padding:12px;border-radius:18px}.tt-identity{gap:8px}.tt-plan-title{font-size:calc(17px * var(--appearance-font-scale, 1))}.tt-brand-icon .tt-icon{width:24px;height:24px}.timetable-v3 .timetable-v2-actions{gap:5px}.timetable-v3 .timetable-v2-actions>.tt-icon-button{width:32px;height:32px}.tt-drawer-header{padding:20px 16px}#timetable-v2-drawer-title{font-size:calc(20px * var(--appearance-font-scale, 1))}.timetable-v2-settings-tabs{padding:0 12px 12px;gap:2px}#timetable-v2-drawer .timetable-v2-settings-tabs button{padding:9px;font-size:calc(11px * var(--appearance-font-scale, 1))}.tt-drawer-body{padding:20px 16px}.tt-form{grid-template-columns:1fr}.tt-week-grid{grid-template-columns:repeat(7,1fr)}.timetable-v2-card-list{gap:10px}.timetable-v2-card-tile{padding:20px 10px;min-height:130px}.timetable-v2-card-tile strong{font-size:calc(14px * var(--appearance-font-scale, 1))}.tt-footer{padding:15px 16px}.tt-timeline-row{grid-template-columns:20px 1fr 1fr;gap:7px}.tt-timeline-row>input{grid-column:2/4}.tt-timeline-row>.tt-clock-field{grid-row:auto}.tt-timeline-row>.tt-clock-field:nth-of-type(1){grid-column:2}.tt-timeline-row>.tt-clock-field:nth-of-type(2){grid-column:3}.tt-timeline-row>.tt-row-actions{grid-column:3;justify-content:flex-end}.tt-share-targets{grid-template-columns:repeat(2,1fr)}.tt-detail{grid-template-columns:65px 1fr}}
  .tt-menu{animation:tt-menu-enter .16s ease-out}#timetable-v2-drawer[open]{animation:tt-drawer-enter .22s ease-out}
  .tt-drawer-leading{display:flex;align-items:center;gap:12px;min-width:0}.tt-drawer-leading .tt-icon-button{width:36px;height:36px}
  .timetable-v2-heading>.tt-icon-button:last-child{margin-left:auto}.timetable-v2-heading:empty{display:none}
  .tt-field-label{display:flex;align-items:center;gap:7px;min-height:26px}.tt-field-label label{cursor:text}.tt-section-heading{display:flex;align-items:center;gap:7px;margin:14px 0}.tt-section-heading h4{margin:0}
  #timetable-v2-drawer .tt-eye{width:28px;height:26px;border-radius:6px;color:var(--accent-ink);background:transparent;border:1px solid transparent}#timetable-v2-drawer .tt-eye:hover{border-color:var(--border)}#timetable-v2-drawer .tt-eye.is-visible{color:var(--tt-green);background:var(--accent-soft)}.tt-eye .tt-icon{width:18px;height:18px}
  .tt-brand-logo{width:36px;height:36px;object-fit:contain;border-radius:8px}.tt-share-targets{grid-template-columns:repeat(5,minmax(0,1fr))}
  .tt-share-plan{font-size:calc(15px * var(--appearance-font-scale, 1));font-weight:650;margin:0 0 15px;overflow-wrap:anywhere}.tt-share-formats{display:flex;gap:8px;flex-wrap:wrap;margin:18px 0}.tt-file-summary{border:1px solid var(--tt-line);border-radius:12px;padding:18px;margin:18px 0;overflow-wrap:anywhere;font-size:calc(13px * var(--appearance-font-scale, 1))}.tt-file-summary small{display:block;font-size:calc(11px * var(--appearance-font-scale, 1));color:var(--tt-muted);margin-top:8px}
  @media(max-width:550px){.tt-drawer-leading{gap:7px}#timetable-v2-drawer-title{font-size:calc(18px * var(--appearance-font-scale, 1))}.tt-share-targets{grid-template-columns:repeat(3,minmax(0,1fr))}}
  .timetable-v3 .tt-time-corner{width:72px;min-height:36px;gap:5px;padding:6px!important;font-weight:750!important;background:var(--bg-card)!important;border:1px solid var(--border)!important;color:var(--tt-green)!important;border-radius:9px!important;cursor:pointer}.tt-time-corner:hover{box-shadow:0 0 0 2px var(--shadow-color, #0002)}
  @keyframes tt-menu-enter{from{opacity:0;transform:translateY(-6px)}to{opacity:1;transform:translateY(0)}}
  @keyframes tt-drawer-enter{from{opacity:.7;transform:translateX(22px)}to{opacity:1;transform:translateX(0)}}
  @media(prefers-reduced-motion:reduce){.tt-menu,#timetable-v2-drawer[open]{animation:none}}
  
#timetable-v2-drawer .tt-primary,#timetable-v2-drawer .timetable-v2-button.active{background:var(--accent)!important;color:var(--on-accent)!important}@media(max-width:700px){.tt-form{grid-template-columns:1fr}.tt-footer{flex-wrap:wrap}.tt-week-grid{grid-template-columns:repeat(5,1fr)}}
`;
    document.head.appendChild(style);
  }

  // modules/timetable-share.mjs
  var SHARE_TARGETS = Object.freeze([
    { id: "qq-friend", label: "QQ\u597D\u53CB", icon: "qq", help: "\u4FDD\u5B58\u56FE\u7247\u540E\uFF0C\u5728 QQ \u597D\u53CB\u804A\u5929\u4E2D\u9009\u62E9\u56FE\u7247\u53D1\u9001\uFF1B\u7CFB\u7EDF\u5206\u4EAB\u652F\u6301 QQ \u65F6\uFF0C\u4E5F\u53EF\u5728\u9762\u677F\u4E2D\u9009\u62E9 QQ\u3002" },
    { id: "qq-zone", label: "QQ\u7A7A\u95F4", icon: "star", help: "\u4FDD\u5B58\u56FE\u7247\u540E\uFF0C\u6253\u5F00 QQ\u7A7A\u95F4\u53D1\u5E03\u8BF4\u8BF4\u5E76\u6DFB\u52A0\u56FE\u7247\uFF1B\u7CFB\u7EDF\u9762\u677F\u672A\u5217\u51FA QQ\u7A7A\u95F4\u65F6\u9700\u624B\u52A8\u53D1\u5E03\u3002" },
    { id: "wechat-friend", label: "\u5FAE\u4FE1\u597D\u53CB", icon: "wechat", help: "\u4FDD\u5B58\u56FE\u7247\u540E\uFF0C\u5728\u5FAE\u4FE1\u597D\u53CB\u804A\u5929\u4E2D\u6DFB\u52A0\u56FE\u7247\u53D1\u9001\uFF1B\u7CFB\u7EDF\u5206\u4EAB\u652F\u6301\u5FAE\u4FE1\u65F6\uFF0C\u4E5F\u53EF\u5728\u9762\u677F\u4E2D\u9009\u62E9\u5FAE\u4FE1\u3002" },
    { id: "wechat-moments", label: "\u5FAE\u4FE1\u670B\u53CB\u5708", icon: "moments", help: "\u4FDD\u5B58\u56FE\u7247\u540E\uFF0C\u6253\u5F00\u5FAE\u4FE1\u670B\u53CB\u5708\u5E76\u6DFB\u52A0\u56FE\u7247\u53D1\u5E03\uFF1B\u7F51\u9875\u4E0D\u80FD\u4EE3\u4F60\u76F4\u63A5\u53D1\u5E03\u670B\u53CB\u5708\u3002" }
  ]);
  function safeFilename(value) {
    const name = String(value || "\u65F6\u95F4\u8868").replace(/[\\/:*?"<>|\u0000-\u001f]/g, "-").replace(/\s+/g, " ").replace(/[. ]+$/g, "").trim().slice(0, 80);
    return !name || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i.test(name) ? "\u65F6\u95F4\u8868" : name;
  }
  function buildPlanExport(plan2) {
    if (!plan2 || typeof plan2 !== "object") throw new Error("\u6CA1\u6709\u53EF\u5BFC\u51FA\u7684\u65F6\u95F4\u8868");
    return { filename: safeFilename(plan2.name) + ".json", data: JSON.stringify(plan2, null, 2), type: "application/json" };
  }
  async function shareTimetableFile(payload, dependencies = {}) {
    const nav = dependencies.navigator ?? globalThis.navigator;
    try {
      if (dependencies.nativeShareFile) {
        await dependencies.nativeShareFile(payload.file, payload.title, payload.text);
      } else {
        if (!nav?.share || !nav?.canShare || !nav.canShare({ files: [payload.file] })) return { status: "unsupported", message: "\u5F53\u524D\u73AF\u5883\u4E0D\u652F\u6301\u6B64\u6587\u4EF6\u7684\u7CFB\u7EDF\u5206\u4EAB\uFF0C\u8BF7\u53E6\u5B58\u4E3A\u540E\u5728\u76EE\u6807\u5E94\u7528\u53D1\u9001\u3002" };
        await nav.share({ files: [payload.file], title: payload.title, text: payload.text });
      }
      return { status: "shared", message: "\u5DF2\u4EA4\u7ED9\u7CFB\u7EDF\u5206\u4EAB\uFF1B\u8BF7\u5728\u76EE\u6807\u5E94\u7528\u4E2D\u786E\u8BA4\u3002" };
    } catch (error2) {
      if (error2?.name === "AbortError" || /cancel(?:led|ed)?|取消/i.test(String(error2?.message || error2))) return { status: "cancelled", message: "\u5DF2\u53D6\u6D88\u5206\u4EAB\u3002" };
      return { status: "failed", message: "\u5206\u4EAB\u672A\u5B8C\u6210\uFF1A" + String(error2?.message || error2) };
    }
  }
  function blobAsBase64(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result).split(",")[1]);
      reader.onerror = () => reject(new Error("\u65E0\u6CD5\u8BFB\u53D6\u5206\u4EAB\u56FE\u7247"));
      reader.readAsDataURL(blob);
    });
  }

  // modules/timetable-brand-icons.mjs
  var QQ = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAD4AAAA+CAMAAABEH1h2AAABOFBMVEUAAAAAAAAAAAAAAAAAAAAAAAAAAAD/qgAAAAAAAAAAAAAAAAAAAAAAAAD/qwA6JQAAAAD/qgAAAAAAAAD/AAr/AAb/qgD6pADWigDDfgAAAACDVQD/qgD/qgD/AAf/qQD/AAb/AAmrAAn/AAZuRwD/AAmwAAz/AAP/qwDEAAz/qwD/qwAAAAD/////AAb/qgAgICDf39+AgIDv7++/v7//3+QQEBDmlACgoKBAQEDGAAn/naxgYGDFfwCvr68RCwCQkJAwMDDnAAoyAAZiQABBKwBwcHD/LFZQUFBTAwshCwIRAAL1nwAxIADPz8+2AApvAAn3AAiTYACEVQD/tsD/jJ3/WHP/RGT/BkaVAAmFAAnWAAhDAAfWigC0dACkagBzSgBSNQD/e4//aoJ/f39fX191Ljj/ACNyaO4HAAAALHRSTlMAvyDf72Cf34AQQDBwryCjULqQfxXv79fX18+/kIBoWEDf37+/n5CQj0AwEMawQLgAAALaSURBVEjHzZbXWuJAGIbFhC6uuq69bW/fQEIwAZeOioDYe3fr/d/BkhlGWJKZxPXE9yhPwpu/zDD5h54p0ZHQnAJACUyMRR8rxwLoJzT8GHmYyv/7gqAKJ4pf/yVcUeN+7Sf4cQhRot7rpYCiZYiu0atfBimDkfCduk4I0U37PaRDGoyY15KBkSM2mwCy9oVhghLw0ENgpDsRtWIRgEH0jE4q/sIrYGSJAeQyAGjiO1vwE34MPLqtV2w9kzNI0cihS9Qrd177T2TLtk5rByfoI3du2SuXZ53nhOR952g6MfK8i1k8oHiVztFMMEwNHHnxEXBK94e311bKxirc3G2UwIl7d+6wkBqksO7duwAo7ZQL22CMeOpYt5zR22BEZDpnvfBP5NsNwFtX0KN5f1C4trYt6+aANo4zIY0uRx79TaMmd1u1vQ9CeyXZ4XL3Yu+q1hrwmrXG3vlutfP81aRIf5/sY796ucaoVvf7HywJ7MmkL94K9KWkP1bc9dc+9Y+u9mdfrrB5oWbjfG3fQ63uXly13LZ9VIVN7ffxiZv35+z0x3GjJTwvg2BsklWufGMcHa2uEkoFjKh4w5Z7Ohlki29c8TGXleh54Wkf5HpRom+ii2NUSKBLRqKnITpyVH+6IPsYOEU/ujqgj8BX60THdaJPJ99P6vX6Wf3UfeFUl+M6QO+xbSMmR9tGTzxn5yJ07bckuknLDji/lADm2EtMsb3Dmj6sOlrPpsYEWzkR5W7VMYeuqHG+fGmhXuEbLjI4ogXjD98J05DlHmI/H3MfhmXh8zy4/Dtj6q52lv1VZdCuouKWvq4JRhPn5s8ZAluaeq98bTD/jE/76+Js064/rfeHpl1rzyyPyuXRcXsWomOMmS/qzC3TrV467Dya+iR7wfJUdxLhw4SmaaCU+LwSlvjTKY5118YDpY2D7RRnUax/WRgPh1OM8PTs/IsO7+ZnevfC4wujQ8+Gv2sec3AKXOACAAAAAElFTkSuQmCC";
  var QZONE = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAJgAAACYCAIAAACXoLd2AAAAGXRFWHRTb2Z0d2FyZQBBZG9iZSBJbWFnZVJlYWR5ccllPAAAA2lpVFh0WE1MOmNvbS5hZG9iZS54bXAAAAAAADw/eHBhY2tldCBiZWdpbj0i77u/IiBpZD0iVzVNME1wQ2VoaUh6cmVTek5UY3prYzlkIj8+IDx4OnhtcG1ldGEgeG1sbnM6eD0iYWRvYmU6bnM6bWV0YS8iIHg6eG1wdGs9IkFkb2JlIFhNUCBDb3JlIDUuNS1jMDE0IDc5LjE1MTQ4MSwgMjAxMy8wMy8xMy0xMjowOToxNSAgICAgICAgIj4gPHJkZjpSREYgeG1sbnM6cmRmPSJodHRwOi8vd3d3LnczLm9yZy8xOTk5LzAyLzIyLXJkZi1zeW50YXgtbnMjIj4gPHJkZjpEZXNjcmlwdGlvbiByZGY6YWJvdXQ9IiIgeG1sbnM6eG1wTU09Imh0dHA6Ly9ucy5hZG9iZS5jb20veGFwLzEuMC9tbS8iIHhtbG5zOnN0UmVmPSJodHRwOi8vbnMuYWRvYmUuY29tL3hhcC8xLjAvc1R5cGUvUmVzb3VyY2VSZWYjIiB4bWxuczp4bXA9Imh0dHA6Ly9ucy5hZG9iZS5jb20veGFwLzEuMC8iIHhtcE1NOk9yaWdpbmFsRG9jdW1lbnRJRD0ieG1wLmRpZDpCRDY5RTNCNUZFNzNFMTExQjMxQkU3OUVGMTVDNTdGOSIgeG1wTU06RG9jdW1lbnRJRD0ieG1wLmRpZDpDNzU0NkI2MjI4NTAxMUU0ODJCN0YyQkE3MDA1MDE0MyIgeG1wTU06SW5zdGFuY2VJRD0ieG1wLmlpZDpDNzU0NkI2MTI4NTAxMUU0ODJCN0YyQkE3MDA1MDE0MyIgeG1wOkNyZWF0b3JUb29sPSJBZG9iZSBQaG90b3Nob3AgQ0MgKFdpbmRvd3MpIj4gPHhtcE1NOkRlcml2ZWRGcm9tIHN0UmVmOmluc3RhbmNlSUQ9InhtcC5paWQ6ZTEyNzJkZTctNTcyZi03ZDQ0LWJiMWMtY2UxNjYwMjRkY2Q1IiBzdFJlZjpkb2N1bWVudElEPSJ4bXAuZGlkOkJENjlFM0I1RkU3M0UxMTFCMzFCRTc5RUYxNUM1N0Y5Ii8+IDwvcmRmOkRlc2Ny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";
  var WECHAT = "data:image/png;base64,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";
  var ICONS2 = /* @__PURE__ */ new Map([
    ["qq-friend", { src: QQ, alt: "QQ\u597D\u53CB" }],
    ["qq-zone", { src: QZONE, alt: "QQ\u7A7A\u95F4" }],
    ["wechat-friend", { src: WECHAT, alt: "\u5FAE\u4FE1\u597D\u53CB" }],
    ["wechat-moments", {
      src: WECHAT,
      alt: "\u5FAE\u4FE1\u670B\u53CB\u5708\uFF08\u5FAE\u4FE1\u54C1\u724C\u56FE\u6807\u66FF\u4EE3\uFF09",
      fallback: true
    }]
  ]);
  function brandIcon(id2) {
    if (typeof id2 !== "string") return "";
    const icon2 = ICONS2.get(id2);
    if (!icon2) return "";
    const fallback = icon2.fallback ? ' data-brand-fallback="wechat" title="\u670B\u53CB\u5708\u4E13\u7528\u539F\u59CB\u56FE\u6807\u672A\u53D6\u5F97\uFF1B\u4F7F\u7528\u5B98\u65B9\u5FAE\u4FE1\u54C1\u724C\u56FE\u6807\u66FF\u4EE3"' : "";
    return `<img class="tt-brand-logo" src="${icon2.src}" alt="${icon2.alt}" decoding="async" draggable="false"${fallback}>`;
  }

  // modules/timetable-editor-views.mjs
  var attr = (name, value) => name + '="' + escapeHtml(value) + '"';
  var input = (label, name, value, type = "text", extra = "", control = "") => '<div class="tt-field"><div class="tt-field-label"><label for="tt-input-' + name + '">' + label + "</label>" + control + '</div><input id="tt-input-' + name + '" type="' + type + '" name="' + name + '" value="' + escapeHtml(value) + '" ' + extra + "></div>";
  function heading(title, description = "", action = "") {
    const redundant = ["\u65F6\u95F4\u8868\u7BA1\u7406", "\u65F6\u95F4\u5361\u8BBE\u7F6E", "\u65F6\u95F4\u8868\u8D44\u6599", "\u7F16\u8F91\u65F6\u95F4\u5361", "\u65B0\u5EFA\u65F6\u95F4\u5361", "\u65F6\u95F4\u8F74\u8BBE\u7F6E", "\u5206\u4EAB\u8FD9\u5F20\u65F6\u95F4\u8868", "\u4F7F\u7528\u5E2E\u52A9"].includes(title);
    if (redundant && !action) return "";
    return '<div class="timetable-v2-heading">' + (!redundant && title ? "<h3>" + escapeHtml(title) + "</h3>" : "") + action + "</div>";
  }
  function eye(card, key, label) {
    const visible = isCardFieldVisible(card, key);
    return iconButton("toggle-display", visible ? "eye" : "eyeOff", (visible ? "\u9690\u85CF" : "\u663E\u793A") + label, 'data-display-field="' + key + '" aria-pressed="' + visible + '"', "tt-eye " + (visible ? "is-visible" : ""));
  }
  function plansView(data2) {
    const rows = data2.plans.map((plan2, index) => '<article class="tt-plan-row ' + (data2.selectedPlanId === plan2.id ? "selected" : "") + '" data-plan-row="' + escapeHtml(plan2.id) + '" draggable="true"><button class="tt-plan-select" data-v2-action="select-plan" ' + attr("data-plan-id", plan2.id) + ">" + icon(plan2.icon) + " " + escapeHtml(plan2.name) + "<small>" + plan2.cards.length + " \u5F20\u65F6\u95F4\u5361 \xB7 " + plan2.weekCount + " \u5468" + (data2.selectedPlanId === plan2.id ? " \xB7 \u6B63\u5728\u67E5\u770B" : "") + '</small></button><div class="tt-row-actions">' + iconButton("plan-up", "up", "\u4E0A\u79FB\u65F6\u95F4\u8868", attr("data-plan-id", plan2.id) + (index === 0 ? " disabled" : "")) + iconButton("plan-down", "down", "\u4E0B\u79FB\u65F6\u95F4\u8868", attr("data-plan-id", plan2.id) + (index === data2.plans.length - 1 ? " disabled" : "")) + iconButton("edit-plan", "edit", "\u7F16\u8F91\u65F6\u95F4\u8868", attr("data-plan-id", plan2.id)) + iconButton("share-plan", "share", "\u5206\u4EAB\u4E0E\u5BFC\u51FA", attr("data-plan-id", plan2.id)) + iconButton("delete-plan", "trash", "\u5220\u9664\u65F6\u95F4\u8868", attr("data-plan-id", plan2.id)) + "</div></article>").join("");
    const legacy = data2.courses.length ? '<section class="tt-section"><h4>\u539F\u6709\u8BFE\u8868\u4ECD\u5B8C\u6574\u4FDD\u7559</h4><p class="tt-hint">\u53EF\u590D\u5236\u4E3A\u65B0\u7684\u65F6\u95F4\u8868\u3002\u53EA\u542B\u8282\u6B21\u7684\u65E7\u8BFE\u7A0B\u9700\u8981\u8865\u5168\u949F\u70B9\u65F6\u95F4\uFF1B\u539F\u59CB\u8D44\u6599\u4E0D\u4F1A\u88AB\u8986\u76D6\u3002</p>' + (data2.semesters.length ? data2.semesters : [{ id: "legacy", name: "\u65E7\u8BFE\u8868" }]).map((s) => button("copy-legacy", "\u590D\u5236 " + escapeHtml(s.name || "\u65E7\u5B66\u671F"), attr("data-semester-id", s.id))).join(" ") + "</section>" : "";
    return heading("\u65F6\u95F4\u8868\u7BA1\u7406", "\u9009\u62E9\u65F6\u95F4\u8868\u540E\uFF0C\u5176\u65F6\u95F4\u8F74\u3001\u65F6\u95F4\u5361\u4E0E\u5206\u4EAB\u5185\u5BB9\u4F1A\u4E00\u8D77\u5207\u6362\u3002", iconButton("new-plan", "plus", "\u6DFB\u52A0\u65F6\u95F4\u8868")) + '<div class="tt-plan-list">' + (rows || '<p class="tt-hint">\u8FD8\u6CA1\u6709\u65F6\u95F4\u8868\uFF0C\u8BF7\u70B9\u51FB\u53F3\u4E0A\u89D2\u201C\uFF0B\u201D\u3002</p>') + "</div>" + legacy;
  }
  function planEditor(plan2) {
    return heading("\u65F6\u95F4\u8868\u8D44\u6599", "\u8BBE\u5B9A\u540D\u79F0\u3001\u65E5\u671F\u4E0E\u5468\u6570\uFF1B\u53D6\u6D88\u4E0D\u4F1A\u4FDD\u5B58\u3002") + '<div class="tt-form">' + input("\u540D\u79F0", "plan-name", plan2.name) + '<label class="tt-field">\u6A21\u677F<select name="plan-template"><option value="general" ' + (plan2.template === "general" ? "selected" : "") + '>\u901A\u7528\u65F6\u95F4\u8868</option><option value="study" ' + (plan2.template === "study" ? "selected" : "") + ">\u5B66\u4E60\u65F6\u95F4\u8868</option></select></label>" + input("\u5F00\u59CB\u65E5\u671F", "plan-startDate", plan2.startDate, "date") + input("\u7ED3\u675F\u65E5\u671F\uFF08\u53EF\u9009\uFF09", "plan-endDate", plan2.endDate, "date") + input("\u5468\u6570", "plan-weekCount", plan2.weekCount, "number", 'min="1" max="52"') + '<label class="tt-field">\u6BCF\u5468\u8D77\u59CB\u65E5<select name="plan-weekStartsOn"><option value="1">\u5468\u4E00</option><option value="7" ' + (plan2.weekStartsOn === 7 ? "selected" : "") + ">\u5468\u65E5</option></select></label></div>";
  }
  function cardsView(plan2) {
    if (!plan2) return heading("\u65F6\u95F4\u5361\u8BBE\u7F6E", "\u8BF7\u5148\u521B\u5EFA\u65F6\u95F4\u8868\u3002", iconButton("new-plan", "plus", "\u6DFB\u52A0\u65F6\u95F4\u8868"));
    return heading(plan2.name + " \xB7 \u65F6\u95F4\u5361", "\u8FD9\u91CC\u5217\u51FA\u5168\u90E8\u65F6\u95F4\u5361\uFF0C\u5305\u62EC\u975E\u672C\u5468\u548C\u5DF2\u7ED3\u675F\u7684\u5B89\u6392\u3002\u70B9\u51FB\u67E5\u770B\u8BE6\u60C5\u3001\u7F16\u8F91\u6216\u8BBE\u7F6E\u5361\u9762\u4FE1\u606F\u3002", iconButton("new-general-card", "plus", "\u6DFB\u52A0\u65F6\u95F4\u5361")) + '<div class="timetable-v2-card-list">' + plan2.cards.map((card) => '<button class="timetable-v2-card-tile" data-v2-action="show-detail" ' + attr("data-card-id", card.id) + ' style="--card-color:' + cardColor(card.color) + '"><strong>' + escapeHtml(card.title) + "</strong><small>" + card.weekdays.map((day) => DAYS2[day - 1]).join("\u3001") + " \xB7 " + escapeHtml(card.startTime && card.endTime ? card.startTime + "\u2013" + card.endTime : "\u5F85\u8865\u5168\u65F6\u95F4") + "</small><small>" + (card.type === "course" ? "\u8BFE\u7A0B" : "\u901A\u7528\u5B89\u6392") + "</small></button>").join("") + "</div>" + (plan2.cards.length ? "" : '<p class="tt-hint">\u8FD8\u6CA1\u6709\u65F6\u95F4\u5361\uFF0C\u70B9\u51FB\u53F3\u4E0A\u89D2\u201C\uFF0B\u201D\u6DFB\u52A0\u3002</p>');
  }
  function detailView(card) {
    const fields = [["\u7C7B\u578B", card.type === "course" ? "\u8BFE\u7A0B" : "\u901A\u7528\u5B89\u6392"], ["\u65F6\u95F4", card.startTime && card.endTime ? card.startTime + "\u2013" + card.endTime : "\u5F85\u8865\u5168\u65F6\u95F4"], ["\u661F\u671F", card.weekdays.map((day) => DAYS2[day - 1]).join("\u3001")], ["\u5468\u6B21", compactWeeks(card.weekRule.weeks)], ["\u5730\u70B9", card.location], ["\u6559\u5E08", card.teacher], ["\u73ED\u7EA7", card.className], ["\u53C2\u4E0E\u8005", card.participants], ["\u5907\u6CE8", card.note]];
    return heading(card.title, "\u65F6\u95F4\u5361\u8BE6\u60C5", iconButton("edit-card", "edit", "\u7F16\u8F91\u65F6\u95F4\u5361", attr("data-card-id", card.id))) + '<dl class="tt-detail">' + fields.filter(([, v]) => v).map(([label, value]) => "<dt>" + label + "</dt><dd>" + escapeHtml(value) + "</dd>").join("") + "</dl>";
  }
  function cardEditor(card, plan2) {
    const course = card.type === "course";
    const field = (label, key, type = "text", extra = "") => input(label, key, card[key], type, extra, eye(card, key, label));
    const fields = field(course ? "\u8BFE\u7A0B\u540D\u79F0" : "\u6807\u9898", "title") + field("\u7C7B\u522B", "category") + field("\u989C\u8272", "color", "color") + field(course ? "\u6559\u5BA4" : "\u5730\u70B9", "location") + (course ? field("\u6559\u5E08", "teacher") + field("\u73ED\u7EA7", "className") : field("\u53C2\u4E0E\u8005", "participants"));
    const check = (name, label, checked, extra = "") => '<label><input type="checkbox" name="' + name + '" ' + (checked ? "checked " : "") + extra + ">" + label + "</label>";
    const modes = { all: "\u5168\u9009", odd: "\u5355\u5468", even: "\u53CC\u5468", custom: "\u9010\u5468\u9009\u62E9" };
    return '<div class="tt-week-modes">' + ["course", "general"].map((type) => button("card-type", icon(type === "course" ? "academic" : "general") + (type === "course" ? "\u8BFE\u7A0B\u65F6\u95F4\u5361" : "\u901A\u7528\u65F6\u95F4\u5361"), attr("data-time-card-type", type), type === card.type ? "active" : "")).join("") + '</div><section class="tt-section"><div class="tt-form">' + fields + '<div class="tt-field full"><div class="tt-field-label"><label for="tt-input-note">\u5907\u6CE8</label>' + eye(card, "note", "\u5907\u6CE8") + '</div><textarea id="tt-input-note" name="note">' + escapeHtml(card.note) + '</textarea></div></div></section><section class="tt-section"><div class="tt-form">' + field("\u5F00\u59CB\u65F6\u95F4", "startTime", "text", 'inputmode="numeric" placeholder="0830 \u6216 08:30"') + field("\u7ED3\u675F\u65F6\u95F4", "endTime", "text", 'inputmode="numeric" placeholder="0945 \u6216 09:45"') + '</div><div class="tt-section-heading"><h4>\u661F\u671F</h4>' + eye(card, "weekdays", "\u661F\u671F") + '</div><div class="tt-checks">' + DAYS2.map((day, index) => check("weekday", day, card.weekdays.includes(index + 1), 'value="' + (index + 1) + '"')).join("") + '</div></section><section class="tt-section"><div class="tt-section-heading"><h4>' + (course ? "\u6559\u5B66\u5468\u6B21" : "\u9002\u7528\u5468\u6B21") + "</h4>" + eye(card, "weeks", "\u5468\u6B21") + '</div><div class="tt-week-modes">' + Object.entries(modes).map(([mode, label]) => button("week-mode", label, attr("data-week-mode", mode), card.weekRule.mode === mode ? "active" : "")).join("") + '</div><div class="tt-week-grid">' + Array.from({ length: plan2.weekCount }, (_, index) => button("week-toggle", String(index + 1), 'data-week="' + (index + 1) + '" aria-pressed="' + card.weekRule.weeks.includes(index + 1) + '"', card.weekRule.weeks.includes(index + 1) ? "active" : "")).join("") + '</div><p class="tt-hint">\u5DF2\u9009\uFF1A' + escapeHtml(compactWeeks(card.weekRule.weeks) || "\u672A\u9009\u62E9") + '</p><div class="tt-form">' + input("\u624B\u52A8\u8F93\u5165\u5468\u6B21", "weekText", card.weekText ?? compactWeeks(card.weekRule.weeks), "text", 'placeholder="1-8,10,12-16"') + '<div style="align-self:end">' + button("apply-weeks", "\u5E94\u7528\u5468\u6B21") + "</div></div></section>";
  }
  function timelineView(draft) {
    const clock = (slot, index, field, label) => '<label class="tt-clock-field"><input type="text" inputmode="numeric" data-timeline-field="' + field + '" value="' + escapeHtml(slot[field]) + '" aria-label="\u7B2C ' + (index + 1) + " \u6BB5" + label + '" placeholder="0830"><input type="time" data-clock-picker="' + field + '" value="' + escapeHtml(/^\d{2}:\d{2}$/.test(slot[field]) ? slot[field] : "") + '" aria-label="\u9009\u62E9\u7B2C ' + (index + 1) + " \u6BB5" + label + '"></label>';
    return heading("\u65F6\u95F4\u8F74\u8BBE\u7F6E", "\u76F4\u63A5\u8F93\u5165 0830 \u6216 08:30\uFF0C\u4E5F\u53EF\u4F7F\u7528\u65F6\u949F\u9009\u62E9\u5668\uFF1B\u201C\uFF0B\u201D\u5728\u5F53\u524D\u884C\u540E\u63D2\u5165\uFF0C\u4FDD\u5B58\u524D\u4E0D\u4F1A\u6539\u53D8\u539F\u65F6\u95F4\u8868\u3002") + '<label class="tt-field">\u663E\u793A\u6A21\u5F0F<select class="tt-timeline-mode" data-timeline-mode><option value="clock" ' + (draft.mode === "clock" ? "selected" : "") + '>\u771F\u5B9E\u65F6\u949F</option><option value="blocks" ' + (draft.mode === "blocks" ? "selected" : "") + '>\u547D\u540D\u533A\u5757</option></select></label><div class="tt-timeline-labels">\u5E8F\u53F7 / \u540D\u79F0 / \u5F00\u59CB / \u7ED3\u675F / \u9690\u85CF</div>' + draft.rows.map((slot, index) => '<div class="tt-timeline-row" data-timeline-index="' + index + '"><span>' + (index + 1) + '</span><input data-timeline-field="label" value="' + escapeHtml(slot.label) + '" aria-label="\u7B2C ' + (index + 1) + ' \u6BB5\u540D\u79F0">' + clock(slot, index, "startTime", "\u5F00\u59CB\u65F6\u95F4") + clock(slot, index, "endTime", "\u7ED3\u675F\u65F6\u95F4") + '<label title="\u9690\u85CF\u65F6\u95F4\u6BB5"><input type="checkbox" data-timeline-field="hidden" ' + (slot.hidden ? "checked" : "") + ' aria-label="\u9690\u85CF\u7B2C ' + (index + 1) + ' \u6BB5"></label><div class="tt-row-actions">' + iconButton("timeline-insert", "plus", "\u5728\u6B64\u540E\u63D2\u5165\u65F6\u95F4\u6BB5") + iconButton("timeline-delete", "trash", "\u5220\u9664\u6B64\u65F6\u95F4\u6BB5", draft.rows.length === 1 ? "disabled" : "") + "</div></div>").join("");
  }
  function shareView(plan2, week, selected, format = "png") {
    if (!plan2) return '<p class="tt-hint">\u8BF7\u5148\u521B\u5EFA\u65F6\u95F4\u8868\u3002</p>';
    const targets = [...SHARE_TARGETS, { id: "folder", label: "\u53E6\u5B58\u4E3A", icon: "folder" }];
    const target = targets.find((item) => item.id === selected) || targets[0];
    const socialFileBlocked = ["qq-zone", "wechat-moments"].includes(target.id) && format !== "png";
    const formats = [["png", "\u56FE\u7247"], ["pdf", "PDF"], ["xlsx", "Excel"], ["json", "JSON"]];
    return '<p class="tt-share-plan">' + escapeHtml(plan2.name) + " \xB7 \u7B2C " + week + ' \u5468</p><div class="tt-share-targets">' + targets.map((item) => '<button class="tt-share-target ' + (target.id === item.id ? "active" : "") + '" data-v2-action="share-target" data-share-target="' + item.id + '" aria-label="' + item.label + '" aria-pressed="' + (target.id === item.id) + '">' + (item.id === "folder" ? icon("folder") : brandIcon(item.id)) + "<span>" + item.label + "</span></button>").join("") + '</div><div class="tt-share-formats" aria-label="\u6587\u4EF6\u683C\u5F0F">' + formats.map(([key, label]) => button("share-format", label, 'data-share-format="' + key + '" aria-pressed="' + (format === key) + '"', format === key ? "active" : "")).join("") + '</div><p class="tt-hint">' + (["png", "pdf"].includes(format) ? "\u5BFC\u51FA\u5F53\u524D\u5468\uFF0C\u4F7F\u7528\u5361\u9762\u663E\u793A\u8BBE\u7F6E\u3002" : "\u5BFC\u51FA\u5B8C\u6574\u65F6\u95F4\u8868\u8D44\u6599\uFF0C\u5305\u542B\u5361\u9762\u9690\u85CF\u5B57\u6BB5\u3002") + "</p>" + (socialFileBlocked ? '<p class="tt-notice">\u6B64\u52A8\u6001\u5165\u53E3\u4F7F\u7528\u56FE\u7247\uFF1B\u5176\u4ED6\u6587\u4EF6\u683C\u5F0F\u53EF\u53E6\u5B58\u4E3A\uFF0C\u6216\u9009\u62E9\u597D\u53CB\u804A\u5929\u3002</p>' : "") + '<div data-share-status role="status">\u6B63\u5728\u751F\u6210\u6587\u4EF6\u2026</div><img id="timetable-share-preview" alt="\u5F53\u524D\u5468\u65F6\u95F4\u8868\u9884\u89C8" hidden><div class="tt-file-summary" data-file-summary hidden></div><div class="tt-week-modes">' + (target.id !== "folder" ? button("share-system", icon("share") + "\u7CFB\u7EDF\u5206\u4EAB", "disabled " + (socialFileBlocked ? 'data-share-blocked="true"' : "")) : "") + button("share-save", icon("folder") + "\u53E6\u5B58\u4E3A\u2026", "disabled") + button("share-download", icon("export") + "\u4E0B\u8F7D\u6587\u4EF6", "disabled") + '</div><details class="tt-share-help tt-hint"><summary>\u5206\u4EAB\u8BF4\u660E</summary><p>\u7F51\u9875\u4E0D\u80FD\u76F4\u63A5\u6307\u5B9A\u597D\u53CB\u6216\u81EA\u52A8\u53D1\u5E03\u52A8\u6001\u3002\u7CFB\u7EDF\u5206\u4EAB\u662F\u5426\u5217\u51FA\u76EE\u6807\u5E94\u7528\uFF0C\u53D6\u51B3\u4E8E\u8BBE\u5907\u548C\u5DF2\u5B89\u88C5\u5E94\u7528\u3002</p><p>' + (target.help ? escapeHtml(target.help) : "\u652F\u6301\u4FDD\u5B58\u4F4D\u7F6E\u9009\u62E9\u7684\u6D4F\u89C8\u5668\u53EF\u9009\u62E9\u6587\u4EF6\u5939\uFF0C\u5426\u5219\u4F7F\u7528\u6D4F\u89C8\u5668\u4E0B\u8F7D\u3002") + "</p><p>\u684C\u9762\u8F6F\u4EF6\u79FB\u690D\u65F6\u5C06\u63A5\u5165\u539F\u751F\u793E\u4EA4\u5206\u4EAB\uFF1B\u5F53\u524D\u7F51\u9875\u4E0D\u4EE3\u8868\u5DF2\u5B9E\u73B0\u76F4\u8FBE\u53D1\u9001\u3002</p></details>";
  }

  // modules/timetable-file-save.mjs
  async function saveTimetableFile(file, { picker, download: download2 } = {}) {
    try {
      if (picker) {
        const extension = "." + file.filename.split(".").pop();
        const handle = await picker({ suggestedName: file.filename, types: [{ description: "\u65F6\u95F4\u8868\u6587\u4EF6", accept: { [file.blob.type]: [extension] } }] });
        const writable = await handle.createWritable();
        try {
          await writable.write(file.blob);
          await writable.close();
        } catch (error2) {
          await writable.abort?.().catch(() => {
          });
          throw error2;
        }
        return { status: "saved", message: "\u6587\u4EF6\u5DF2\u4FDD\u5B58\u5230\u6240\u9009\u4F4D\u7F6E\u3002" };
      }
      if (!download2) return { status: "unsupported", message: "\u5F53\u524D\u73AF\u5883\u65E0\u6CD5\u4FDD\u5B58\u6587\u4EF6\u3002" };
      download2(file.blob, file.filename);
      return { status: "downloaded", message: "\u5DF2\u8BF7\u6C42\u6D4F\u89C8\u5668\u4E0B\u8F7D\uFF1B\u4FDD\u5B58\u4F4D\u7F6E\u7531\u6D4F\u89C8\u5668\u4E0B\u8F7D\u8BBE\u7F6E\u51B3\u5B9A\u3002" };
    } catch (error2) {
      if (error2?.name === "AbortError") return { status: "cancelled", message: "\u5DF2\u53D6\u6D88\u4FDD\u5B58\u3002" };
      return { status: "failed", message: "\u4FDD\u5B58\u672A\u5B8C\u6210\uFF1A" + String(error2?.message || error2) + "\u3002\u4E5F\u53EF\u4F7F\u7528\u201C\u4E0B\u8F7D\u6587\u4EF6\u201D\u3002" };
    }
  }

  // modules/timetable-management-ui.mjs
  var menu = null;
  var surface = null;
  var section = "plans";
  var editingCard = null;
  var detailCardId = null;
  var planDraft = null;
  var timelineDraft = null;
  var weekEditorOpen = false;
  var error = "";
  var shareTarget = "qq-friend";
  var shareBlob = null;
  var shareUrl = null;
  var shareVersion = 0;
  var draggedPlanId = null;
  var sharePlanId = null;
  var shareReturn = null;
  var shareFormat = "png";
  var sharePayload = null;
  var clone2 = (value) => JSON.parse(JSON.stringify(value));
  var bridge = () => window.__mindstellarPageBridge;
  var app = () => bridge()?.getState?.();
  var page = () => document.getElementById("page-timetable");
  var drawer = () => document.getElementById("timetable-v2-drawer");
  var id = (prefix) => prefix + "-" + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + "-" + Math.random().toString(36).slice(2));
  function data() {
    return normalizeWorkspace(app()?.timetable || {});
  }
  function plan(workspace = data()) {
    return workspace.plans.find((item) => item.id === workspace.selectedPlanId) || null;
  }
  function commit(change) {
    const state = app();
    if (!state) throw new Error("\u9875\u9762\u6570\u636E\u5C1A\u672A\u5C31\u7EEA");
    const previous = state.timetable, next = normalizeWorkspace(previous || {});
    change(next);
    state.timetable = normalizeWorkspace(next);
    try {
      bridge().save();
    } catch (failure) {
      state.timetable = previous;
      throw new Error("\u4FDD\u5B58\u5931\u8D25\uFF0C\u4FEE\u6539\u5C1A\u672A\u4FDD\u5B58\uFF1A" + failure.message);
    }
    if (JSON.stringify(previous) !== JSON.stringify(state.timetable)) window.MindStellarExperience?.advisor?.notifyEvent({ type: "timetable.changed" });
  }
  function showError(failure) {
    error = String(failure?.message || failure);
    const node = drawer()?.querySelector("[data-v2-error]");
    if (node) node.textContent = error;
    else window.alert(error);
  }
  function discardShare() {
    shareVersion++;
    shareBlob = null;
    sharePayload = null;
    if (shareUrl) URL.revokeObjectURL(shareUrl);
    shareUrl = null;
  }
  function resetDrafts() {
    editingCard = null;
    detailCardId = null;
    planDraft = null;
    timelineDraft = null;
    sharePlanId = null;
    shareReturn = null;
    error = "";
    discardShare();
  }
  function closeSurface() {
    surface = null;
    menu = null;
    resetDrafts();
    drawer()?.close();
    render();
  }
  function openSettings(next = "plans") {
    resetDrafts();
    surface = "settings";
    menu = null;
    section = next;
    render();
  }
  function goBack() {
    if (editingCard) {
      const existingId = editingCard.id;
      editingCard = null;
      detailCardId = existingId || null;
      error = "";
      render();
    } else if (detailCardId) {
      detailCardId = null;
      render();
    } else if (planDraft) {
      planDraft = null;
      error = "";
      render();
    } else if (section === "share" && shareReturn) {
      const destination = shareReturn;
      openSettings(destination);
    } else closeSurface();
  }
  function menuMarkup() {
    if (!menu) return "";
    const content = menu === "create" ? button("new-plan", icon("calendar") + "\u65B0\u5EFA\u65F6\u95F4\u8868") + button("new-course-card", icon("academic") + "\u8BFE\u7A0B\u65F6\u95F4\u5361") + button("new-general-card", icon("general") + "\u901A\u7528\u65F6\u95F4\u5361") : ["academic", "excel", "html", "pdf", "backup", "ai"].map((source) => button("import-source", icon(source === "ai" ? "spark" : "file") + { academic: "\u6559\u52A1\u5BFC\u5165", excel: "Excel \u5BFC\u5165", html: "HTML \u5BFC\u5165", pdf: "PDF \u5BFC\u5165", backup: "\u6570\u636E\u5907\u4EFD\u5BFC\u5165", ai: "AI\uFF08\u63D0\u793A\u8BCD\uFF09\u5BFC\u5165" }[source], 'data-import-source="' + source + '"')).join("");
    return '<div class="tt-menu" role="group" aria-label="' + (menu === "create" ? "\u521B\u5EFA" : "\u5BFC\u5165") + '">' + content + "</div>";
  }
  function ensureDrawer() {
    let node = drawer();
    if (node) return node;
    node = document.createElement("dialog");
    node.id = "timetable-v2-drawer";
    node.setAttribute("aria-labelledby", "timetable-v2-drawer-title");
    document.body.appendChild(node);
    node.addEventListener("click", onAction);
    node.addEventListener("change", onChange);
    node.addEventListener("cancel", (event) => {
      event.preventDefault();
      closeSurface();
    });
    node.addEventListener("dragstart", (event) => {
      const row = event.target.closest("[data-plan-row]");
      if (row) {
        draggedPlanId = row.dataset.planRow;
        event.dataTransfer.effectAllowed = "move";
      }
    });
    node.addEventListener("dragover", (event) => {
      if (event.target.closest("[data-plan-row]")) event.preventDefault();
    });
    node.addEventListener("drop", (event) => {
      const row = event.target.closest("[data-plan-row]");
      if (!row || !draggedPlanId) return;
      event.preventDefault();
      try {
        commit((next) => {
          const moved = movePlan(next, draggedPlanId, next.plans.findIndex((p) => p.id === row.dataset.planRow));
          next.plans = moved.plans;
        });
        draggedPlanId = null;
        render();
      } catch (failure) {
        showError(failure);
      }
    });
    return node;
  }
  function renderDrawer(workspace) {
    const node = ensureDrawer();
    if (!surface) {
      if (node.open) node.close();
      return;
    }
    const viewKey = surface + ":" + section + ":" + (planDraft ? "plan-" + planDraft.id : editingCard ? "edit-" + editingCard.id : detailCardId ? "detail-" + detailCardId : "list");
    const sameView = node.dataset.viewKey === viewKey, scrollTop = sameView ? node.querySelector(".tt-drawer-body")?.scrollTop || 0 : 0;
    const focused = sameView && node.contains(document.activeElement) ? document.activeElement : null;
    const focusKeys = focused ? ["name", "data-v2-action", "data-week", "data-week-mode", "data-time-card-type", "data-timetable-settings-section", "data-card-id", "data-plan-id", "data-display-field", "data-timeline-field", "data-clock-picker"].filter((key) => focused.hasAttribute(key)).map((key) => [key, focused.getAttribute(key)]) : [];
    const focusRow = focused?.closest("[data-timeline-index]")?.dataset.timelineIndex;
    node.dataset.viewKey = viewKey;
    const selected = plan(workspace), tabs = [{ id: "plans", label: "\u65F6\u95F4\u8868\u7BA1\u7406", icon: "calendar" }, { id: "cards", label: "\u65F6\u95F4\u5361\u8BBE\u7F6E", icon: "cards" }, { id: "reminders", label: "\u63D0\u9192", icon: "bell" }, { id: "help", label: "\u5E2E\u52A9", icon: "help" }, { id: "share", label: "\u5206\u4EAB", icon: "share" }];
    const sharing = sharePlanId ? workspace.plans.find((item) => item.id === sharePlanId) : selected;
    let body = "", footer = "", title = planDraft ? "\u65F6\u95F4\u8868\u8D44\u6599" : editingCard ? editingCard.id ? "\u7F16\u8F91\u65F6\u95F4\u5361" : "\u65B0\u5EFA\u65F6\u95F4\u5361" : detailCardId ? "\u65F6\u95F4\u5361\u8BE6\u60C5" : tabs.find((tab) => tab.id === section)?.label || "\u65F6\u95F4\u8868\u8BBE\u7F6E";
    if (surface === "timeline") {
      title = "\u65F6\u95F4\u8F74\u8BBE\u7F6E";
      body = timelineView(timelineDraft);
      footer = button("close-control-surface", "\u53D6\u6D88") + button("timeline-save", "\u4FDD\u5B58\u65F6\u95F4\u8F74", "", "tt-primary");
    } else if (planDraft) {
      body = planEditor(planDraft);
      footer = button("cancel-plan", "\u53D6\u6D88") + button("save-plan", "\u4FDD\u5B58\u65F6\u95F4\u8868", "", "tt-primary");
    } else if (editingCard) {
      body = cardEditor(editingCard, selected);
      footer = button("cancel-card", "\u53D6\u6D88") + button("save-card", "\u4FDD\u5B58\u65F6\u95F4\u5361", "", "tt-primary");
    } else if (detailCardId) {
      const card = selected?.cards.find((c) => c.id === detailCardId);
      body = card ? detailView(card) : heading("\u65F6\u95F4\u5361\u4E0D\u5B58\u5728");
      footer = button("back-cards", "\u8FD4\u56DE\u65F6\u95F4\u5361") + (card ? button("remind-card", icon("bell") + "\u6DFB\u52A0\u63D0\u9192", 'data-card-id="' + escapeHtml(card.id) + '"') + button("delete-card", "\u5220\u9664\u65F6\u95F4\u5361", 'data-card-id="' + escapeHtml(card.id) + '"') + button("edit-card", "\u7F16\u8F91\u65F6\u95F4\u5361", 'data-card-id="' + escapeHtml(card.id) + '"', "tt-primary") : "");
    } else if (section === "plans") body = plansView(workspace);
    else if (section === "cards") body = cardsView(selected);
    else if (section === "reminders") body = heading("\u8BFE\u8868\u63D0\u9192") + '<p class="tt-hint">\u5728\u65F6\u95F4\u5361\u8BE6\u60C5\u4E2D\u6DFB\u52A0\u5173\u8054\u63D0\u9192\uFF0C\u6216\u5728\u63D0\u9192\u4E2D\u5FC3\u7EDF\u4E00\u7BA1\u7406\u3002</p>' + button("reminder-center", icon("bell") + "\u6253\u5F00\u63D0\u9192\u4E2D\u5FC3");
    else if (section === "help") body = heading("\u4F7F\u7528\u5E2E\u52A9") + '<section class="tt-section"><h4>\u5207\u6362\u4E0E\u7BA1\u7406</h4><p class="tt-hint">\u70B9\u51FB\u65F6\u95F4\u8868\u6807\u9898\u8FDB\u5165\u7BA1\u7406\uFF1B\u9876\u90E8\u7BAD\u5934\u3001\u5468\u6570\u8F93\u5165\u548C\u8FDB\u5EA6\u6761\u5207\u6362\u5468\u6B21\u3002\u65F6\u95F4\u5217\u7684\u65F6\u949F\u56FE\u6807\u53EF\u7F16\u8F91\u65F6\u95F4\u8F74\u3002</p>' + button("today-week", "\u56DE\u5230\u672C\u5468") + '</section><section class="tt-section"><h4>\u65F6\u95F4\u5361\u663E\u793A</h4><p class="tt-hint">\u65F6\u95F4\u5361\u6309\u771F\u5B9E\u6301\u7EED\u65F6\u957F\u663E\u793A\u3002\u6D45\u7070\u5361\u7247\u8868\u793A\u975E\u672C\u5468\u3001\u4F46\u672A\u6765\u8FD8\u4F1A\u53D1\u751F\u7684\u5B89\u6392\uFF1B\u5DF2\u7ED3\u675F\u5361\u7247\u4ECD\u53EF\u5728\u65F6\u95F4\u5361\u8BBE\u7F6E\u4E2D\u627E\u5230\u3002\u91CD\u53E0\u7684\u672C\u5468\u5B89\u6392\u5E76\u6392\u663E\u793A\u3002</p></section><section class="tt-section"><h4>\u5907\u4EFD\u548C\u5BFC\u5165</h4><p class="tt-hint">JSON \u5BFC\u51FA\u7528\u4E8E\u5907\u4EFD\u5F53\u524D\u65F6\u95F4\u8868\uFF1BHTML\u3001PDF \u548C AI \u4F7F\u7528\u539F\u6709\u8BFE\u7A0B\u5BFC\u5165\u5668\u3002\u5BFC\u5165\u5B8C\u6210\u540E\uFF0C\u5230\u65F6\u95F4\u8868\u7BA1\u7406\u590D\u5236\u65E7\u8BFE\u8868\uFF0C\u518D\u8865\u5168\u7F3A\u5C11\u7684\u949F\u70B9\u65F6\u95F4\u3002</p></section>';
    else body = shareView(sharing, clampSelectedWeek(workspace.currentWeek, sharing?.weekCount), shareTarget, shareFormat);
    const nav = surface === "settings" ? '<nav class="timetable-v2-settings-tabs" aria-label="\u8BBE\u7F6E\u5206\u7C7B">' + tabs.map((tab) => button("settings-section", icon(tab.icon) + tab.label, 'data-timetable-settings-section="' + tab.id + '" aria-pressed="' + (section === tab.id) + '"', section === tab.id ? "active" : "")).join("") + "</nav>" : "";
    node.innerHTML = '<div class="tt-drawer-header"><div class="tt-drawer-leading">' + iconButton("drawer-back", "left", "\u8FD4\u56DE") + '<h2 id="timetable-v2-drawer-title">' + icon("clockGear") + title + "</h2></div>" + iconButton("close-control-surface", "close", "\u5173\u95ED\u8BBE\u7F6E") + "</div>" + nav + '<div data-v2-error role="alert">' + escapeHtml(error) + '</div><div class="tt-drawer-body">' + body + "</div>" + (footer ? '<footer class="tt-footer">' + footer + "</footer>" : "");
    if (!node.open) node.showModal();
    const content = node.querySelector(".tt-drawer-body");
    content.scrollTop = scrollTop;
    const restored = focusKeys.length ? [...node.querySelectorAll("button,input,select,textarea")].find((candidate) => focusKeys.every(([key, value]) => candidate.getAttribute(key) === value) && (focusRow === void 0 || candidate.closest("[data-timeline-index]")?.dataset.timelineIndex === focusRow)) : null;
    if (restored) restored.focus({ preventScroll: true });
    else if (!sameView) (content.querySelector("input,select,textarea,button") || node.querySelector("[data-v2-action=close-control-surface]"))?.focus({ preventScroll: true });
    if (surface === "settings" && section === "share" && !planDraft && !editingCard && !detailCardId && sharing) void prepareShare(sharing, clampSelectedWeek(workspace.currentWeek, sharing.weekCount));
  }
  function render() {
    const host = page();
    if (!host || !app()) return;
    const workspace = data();
    host.innerHTML = renderPlanner(plan(workspace), { ...workspace, surface: menu }, menuMarkup(), weekEditorOpen);
    renderDrawer(workspace);
    if (weekEditorOpen) {
      const field = host.querySelector("[data-v2-week-input]");
      field?.focus();
      field?.select();
    }
  }
  function captureCard() {
    if (!editingCard) return;
    const root = drawer();
    for (const field of ["title", "category", "color", "startTime", "endTime", "location", "participants", "note", "teacher", "className", "weekText"]) {
      const input2 = root.querySelector('[name="' + field + '"]');
      if (input2) editingCard[field] = input2.value;
    }
    editingCard.weekdays = [...root.querySelectorAll("[name=weekday]:checked")].map((input2) => Number(input2.value));
    editingCard.display ||= {};
    root.querySelectorAll('[name^="display-"]').forEach((input2) => {
      editingCard.display[input2.name.slice(8)] = input2.checked;
    });
  }
  function captureTimeline() {
    if (!timelineDraft) return;
    timelineDraft.mode = drawer().querySelector("[data-timeline-mode]").value;
    drawer().querySelectorAll("[data-timeline-index]").forEach((row) => {
      const slot = timelineDraft.rows[Number(row.dataset.timelineIndex)];
      row.querySelectorAll("[data-timeline-field]").forEach((input2) => {
        slot[input2.dataset.timelineField] = input2.type === "checkbox" ? input2.checked : input2.value;
      });
    });
  }
  function beginCard(type, existing) {
    const selected = plan();
    if (!selected) {
      showError("\u8BF7\u5148\u521B\u5EFA\u65F6\u95F4\u8868\uFF0C\u518D\u6DFB\u52A0\u65F6\u95F4\u5361\u3002");
      return;
    }
    resetDrafts();
    surface = "settings";
    section = "cards";
    menu = null;
    editingCard = existing ? clone2(existing) : { id: "", type, title: "", category: type === "course" ? "study" : "general", color: type === "course" ? "#da8594" : "#8ab48f", startTime: "08:00", endTime: "08:45", location: "", participants: "", teacher: "", className: "", note: "", weekdays: [1], weekRule: normalizeWeekRule({ mode: "all" }, selected.weekCount), exceptions: [], display: { location: true } };
    render();
  }
  function saveCard() {
    captureCard();
    const card = clone2(editingCard);
    card.title = card.title.trim();
    if (!card.title) throw new Error("\u8BF7\u586B\u5199\u65F6\u95F4\u5361\u6807\u9898");
    card.startTime = normalizeClock(card.startTime);
    card.endTime = normalizeClock(card.endTime);
    if (clockMinutes(card.endTime) <= clockMinutes(card.startTime)) throw new Error("\u7ED3\u675F\u65F6\u95F4\u987B\u665A\u4E8E\u5F00\u59CB\u65F6\u95F4");
    if (!card.weekdays.length) throw new Error("\u8BF7\u81F3\u5C11\u9009\u62E9\u4E00\u4E2A\u661F\u671F");
    if (!card.weekRule.weeks.length) throw new Error("\u8BF7\u81F3\u5C11\u9009\u62E9\u4E00\u5468");
    delete card.weekText;
    card.id ||= id("card");
    card.createdAt ||= (/* @__PURE__ */ new Date()).toISOString();
    card.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    commit((next) => {
      const selected = plan(next), index = selected.cards.findIndex((c) => c.id === card.id);
      if (index < 0) selected.cards.push(card);
      else selected.cards[index] = card;
      selected.updatedAt = card.updatedAt;
    });
    closeSurface();
  }
  function beginTimeline() {
    const selected = plan();
    if (!selected) return;
    resetDrafts();
    surface = "timeline";
    menu = null;
    const effective = effectiveTimeline(selected);
    timelineDraft = { mode: selected.timelineMode, rows: selected.timeline.map((slot, index) => ({ ...clone2(slot), endTime: slot.endTime || effective.find((s) => s.index === index)?.endTime || "" })) };
    render();
  }
  function saveTimeline() {
    captureTimeline();
    const rows = timelineDraft.rows.map((slot) => ({ ...slot, label: slot.label.trim(), startTime: normalizeClock(slot.startTime), endTime: normalizeClock(slot.endTime) }));
    validateTimeline(rows);
    commit((next) => {
      plan(next).timeline = rows;
      plan(next).timelineMode = timelineDraft.mode;
    });
    closeSurface();
  }
  function beginPlan(existing) {
    resetDrafts();
    surface = "settings";
    menu = null;
    section = "plans";
    planDraft = existing ? clone2(existing) : createPlan({ id: id("plan"), name: "\u65B0\u65F6\u95F4\u8868", startDate: dateKey(/* @__PURE__ */ new Date()) });
    render();
  }
  function savePlan() {
    const draft = clone2(planDraft);
    for (const field of ["name", "template", "startDate", "endDate", "weekCount", "weekStartsOn"]) draft[field] = drawer().querySelector('[name="plan-' + field + '"]').value.trim();
    if (!draft.name) throw new Error("\u8BF7\u586B\u5199\u65F6\u95F4\u8868\u540D\u79F0");
    if (!parseDate(draft.startDate)) throw new Error("\u8BF7\u9009\u62E9\u6709\u6548\u7684\u5F00\u59CB\u65E5\u671F");
    if (draft.endDate && (!parseDate(draft.endDate) || draft.endDate < draft.startDate)) throw new Error("\u7ED3\u675F\u65E5\u671F\u4E0D\u80FD\u65E9\u4E8E\u5F00\u59CB\u65E5\u671F");
    draft.weekCount = Number(draft.weekCount);
    if (!Number.isInteger(draft.weekCount) || draft.weekCount < 1 || draft.weekCount > 52) throw new Error("\u5468\u6570\u987B\u4E3A 1 \u5230 52 \u7684\u6574\u6570");
    const affected = draft.cards.filter((card) => card.weekRule.mode === "custom" && card.weekRule.weeks.some((week) => week > draft.weekCount));
    if (affected.length) throw new Error("\u6709 " + affected.length + " \u5F20\u65F6\u95F4\u5361\u7684\u81EA\u5B9A\u4E49\u5468\u6B21\u8D85\u51FA\u65B0\u5468\u6570\u3002\u8BF7\u5148\u8C03\u6574\u8FD9\u4E9B\u65F6\u95F4\u5361\uFF0C\u518D\u7F29\u77ED\u65F6\u95F4\u8868\uFF1B\u672C\u6B21\u5C1A\u672A\u4FDD\u5B58\u3002");
    draft.updatedAt = (/* @__PURE__ */ new Date()).toISOString();
    commit((next) => {
      const index = next.plans.findIndex((p) => p.id === draft.id);
      if (index < 0) next.plans.push(draft);
      else next.plans[index] = draft;
      next.selectedPlanId = draft.id;
      next.currentWeek = clampSelectedWeek(next.currentWeek, draft.weekCount);
    });
    planDraft = null;
    render();
  }
  function download(blob, filename) {
    const url = URL.createObjectURL(blob), link = document.createElement("a");
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1e3);
  }
  function exportPlan(planId) {
    const selected = data().plans.find((p) => p.id === planId);
    if (!selected) return;
    const payload = buildPlanExport(selected);
    download(new Blob([payload.data], { type: payload.type }), payload.filename);
  }
  var exportRuntimePromise;
  function loadExportRuntime() {
    if (window.MindStellarTimetableExports) return Promise.resolve(window.MindStellarTimetableExports);
    if (!exportRuntimePromise) exportRuntimePromise = new Promise((resolve, reject) => {
      const script = document.createElement("script");
      script.src = new URL("./scripts/timetable-export-runtime.js", document.baseURI).href;
      script.onload = () => window.MindStellarTimetableExports ? resolve(window.MindStellarTimetableExports) : reject(new Error("\u5BFC\u51FA\u6A21\u5757\u672A\u5C31\u7EEA"));
      script.onerror = () => {
        script.remove();
        exportRuntimePromise = null;
        reject(new Error("\u65E0\u6CD5\u52A0\u8F7D\u672C\u5730\u5BFC\u51FA\u6A21\u5757\uFF0C\u8BF7\u786E\u8BA4 scripts \u6587\u4EF6\u5939\u5B8C\u6574"));
      };
      document.head.appendChild(script);
    });
    return exportRuntimePromise;
  }
  async function prepareShare(selected, week) {
    discardShare();
    const version = shareVersion, format = shareFormat;
    try {
      const exports = await loadExportRuntime();
      const result = await exports.buildTimetableFile(selected, week, format);
      if (version !== shareVersion || surface !== "settings" || section !== "share") return;
      sharePayload = { ...result, title: selected.name };
      shareBlob = result.blob;
      const preview = drawer().querySelector("#timetable-share-preview");
      if (!preview) return;
      if (result.previewBlob) {
        shareUrl = URL.createObjectURL(result.previewBlob);
        preview.src = shareUrl;
        preview.hidden = false;
      }
      const summary = drawer().querySelector("[data-file-summary]");
      summary.hidden = false;
      summary.textContent = result.filename + " \xB7 " + Math.max(1, Math.round(result.blob.size / 1024)) + " KB";
      drawer().querySelector("[data-share-status]").textContent = "\u6587\u4EF6\u5DF2\u5C31\u7EEA\u3002";
      drawer().querySelectorAll("[data-v2-action=share-system],[data-v2-action=share-save],[data-v2-action=share-download]").forEach((b) => b.disabled = b.hasAttribute("data-share-blocked"));
    } catch (failure) {
      if (version === shareVersion) {
        const status = drawer()?.querySelector("[data-share-status]");
        if (status) status.textContent = "\u6587\u4EF6\u751F\u6210\u5931\u8D25\uFF1A" + failure.message;
      }
    }
  }
  async function shareImage() {
    if (!sharePayload) return;
    const version = shareVersion, payload = sharePayload, file = new File([payload.blob], payload.filename, { type: payload.blob.type });
    const storage = window.__mindstellarNativeStorage, native = storage?.shareTimetableFile || (file.type === "image/png" ? storage?.shareTimetableImage : null);
    const result = await shareTimetableFile({ file, title: payload.title, text: "\u6211\u7684\u65F6\u95F4\u8868" }, { nativeShareFile: native ? async (value) => native({ name: value.name, data: await blobAsBase64(value), type: value.type }) : void 0 });
    const status = drawer()?.querySelector("[data-share-status]");
    if (status && version === shareVersion) status.textContent = result.message;
  }
  async function saveSharedFile() {
    if (!sharePayload) return;
    const version = shareVersion;
    const result = await saveTimetableFile(sharePayload, { picker: window.showSaveFilePicker?.bind(window), download });
    const status = drawer()?.querySelector("[data-share-status]");
    if (status && version === shareVersion) status.textContent = result.message;
  }
  function setWeek(value, keepSlider = false) {
    const selected = plan();
    if (!selected) return;
    const week = clampSelectedWeek(value, selected.weekCount);
    commit((next) => {
      next.currentWeek = week;
    });
    if (!keepSlider) {
      weekEditorOpen = false;
      render();
      return;
    }
    const host = page(), scroll = host.querySelector(".tt-grid-scroll"), left = scroll?.scrollLeft || 0;
    const holder = document.createElement("div");
    holder.innerHTML = renderGrid(selected, week);
    const planner = host.querySelector(".tt-planner");
    [...planner.children].filter((child) => !child.classList.contains("timetable-v2-toolbar")).forEach((child) => child.remove());
    while (holder.firstChild) planner.appendChild(holder.firstChild);
    const label = host.querySelector(".tt-week-label");
    if (label) label.textContent = "\u7B2C " + week + " \u5468";
    const slider = host.querySelector("[data-v2-week-progress]");
    slider.style.setProperty("--fill", (selected.weekCount > 1 ? (week - 1) / (selected.weekCount - 1) * 100 : 0) + "%");
    host.querySelector("[data-v2-action=previous-week]").disabled = week <= 1;
    host.querySelector("[data-v2-action=next-week]").disabled = week >= selected.weekCount;
    host.querySelector(".tt-grid-scroll").scrollLeft = left;
  }
  function onAction(event) {
    const target = event.target.closest("[data-v2-action]");
    if (!target || target.disabled) return;
    const action = target.dataset.v2Action;
    error = "";
    const errorNode = drawer()?.querySelector("[data-v2-error]");
    if (errorNode) errorNode.textContent = "";
    try {
      if (action === "open-create-menu" || action === "open-import-menu") {
        const next = action === "open-create-menu" ? "create" : "import";
        menu = menu === next ? null : next;
        render();
      } else if (["title-manage", "open-management", "open-timetable-settings"].includes(action)) openSettings("plans");
      else if (action === "reminder-center") {
        closeSurface();
        window.MindStellarExperience?.reminders?.openCenter();
      } else if (action === "remind-card") {
        const ref = { type: "timetable", id: target.dataset.cardId, planId: plan()?.id };
        closeSurface();
        window.MindStellarExperience?.reminders?.openEditor(ref);
      } else if (action === "manage-cards") openSettings("cards");
      else if (action === "settings-section") openSettings(target.dataset.timetableSettingsSection);
      else if (action === "close-control-surface") closeSurface();
      else if (action === "drawer-back") goBack();
      else if (action === "open-timeline") beginTimeline();
      else if (action === "import-source") {
        const source = target.dataset.importSource;
        closeSurface();
        window.openTimetableImportModal?.();
        const tab = [...document.querySelectorAll("#timetable-import-modal .import-source-tabs button")].find((item) => item.getAttribute("onclick")?.includes(source));
        window.selectTimetableImportSource?.(source, tab);
      } else if (action === "previous-week") setWeek((Number(data().currentWeek) || 1) - 1);
      else if (action === "next-week") setWeek((Number(data().currentWeek) || 1) + 1);
      else if (action === "today-week") {
        setWeek(currentPlanWeek(plan()));
      } else if (action === "edit-week") {
        weekEditorOpen = true;
        render();
      } else if (action === "new-plan") beginPlan();
      else if (action === "edit-plan") beginPlan(data().plans.find((p) => p.id === target.dataset.planId));
      else if (action === "save-plan") savePlan();
      else if (action === "cancel-plan") {
        planDraft = null;
        render();
      } else if (action === "select-plan") {
        commit((next) => {
          next.selectedPlanId = target.dataset.planId;
          next.currentWeek = clampSelectedWeek(next.currentWeek, plan(next).weekCount);
        });
        resetDrafts();
        render();
      } else if (action === "delete-plan") {
        const workspace = data();
        if (workspace.plans.length === 1) throw new Error("\u81F3\u5C11\u4FDD\u7559\u4E00\u4EFD\u65F6\u95F4\u8868");
        if (window.confirm("\u5220\u9664\u6B64\u65F6\u95F4\u8868\u548C\u5176\u4E2D\u7684\u5168\u90E8\u65F6\u95F4\u5361\uFF1F")) {
          commit((next) => {
            next.plans = next.plans.filter((p) => p.id !== target.dataset.planId);
            if (next.selectedPlanId === target.dataset.planId) next.selectedPlanId = next.plans[0].id;
          });
          render();
        }
      } else if (action === "plan-up" || action === "plan-down") {
        commit((next) => {
          const index = next.plans.findIndex((p) => p.id === target.dataset.planId);
          next.plans = movePlan(next, target.dataset.planId, index + (action === "plan-up" ? -1 : 1)).plans;
        });
        render();
      } else if (action === "copy-legacy") {
        commit((next) => {
          const copied = copyLegacySemesterToPlan(next, target.dataset.semesterId);
          copied.id = id("plan-copy");
          next.plans.push(copied);
          next.selectedPlanId = copied.id;
          next.currentWeek = 1;
        });
        render();
      } else if (action === "export-plan") exportPlan(target.dataset.planId || plan()?.id);
      else if (action === "share-plan") {
        resetDrafts();
        surface = "settings";
        section = "share";
        sharePlanId = target.dataset.planId;
        shareReturn = "plans";
        render();
      } else if (action === "new-course-card" || action === "new-general-card") beginCard(action === "new-course-card" ? "course" : "general");
      else if (action === "show-detail") {
        resetDrafts();
        menu = null;
        surface = "settings";
        section = "cards";
        detailCardId = target.dataset.cardId;
        render();
      } else if (action === "edit-card") {
        const card = plan()?.cards.find((c) => c.id === target.dataset.cardId);
        if (card) beginCard(card.type, card);
      } else if (action === "back-cards" || action === "cancel-card") {
        editingCard = null;
        detailCardId = null;
        render();
      } else if (action === "delete-card") {
        if (window.confirm("\u5220\u9664\u8FD9\u5F20\u65F6\u95F4\u5361\uFF1F")) {
          commit((next) => {
            plan(next).cards = plan(next).cards.filter((c) => c.id !== target.dataset.cardId);
          });
          detailCardId = null;
          render();
        }
      } else if (action === "card-type") {
        captureCard();
        editingCard.type = target.dataset.timeCardType;
        render();
      } else if (action === "toggle-display") {
        captureCard();
        const key = target.dataset.displayField;
        editingCard.display ||= {};
        editingCard.display[key] = !isCardFieldVisible(editingCard, key);
        render();
      } else if (action === "week-mode") {
        captureCard();
        editingCard.weekRule = normalizeWeekRule({ mode: target.dataset.weekMode, weeks: editingCard.weekRule.weeks }, plan().weekCount);
        delete editingCard.weekText;
        render();
      } else if (action === "week-toggle") {
        captureCard();
        const week = Number(target.dataset.week), weeks = editingCard.weekRule.weeks;
        editingCard.weekRule = normalizeWeekRule({ mode: "custom", weeks: weeks.includes(week) ? weeks.filter((w) => w !== week) : [...weeks, week] }, plan().weekCount);
        delete editingCard.weekText;
        render();
      } else if (action === "apply-weeks") {
        captureCard();
        editingCard.weekRule = { mode: "custom", weeks: parseWeekText(editingCard.weekText, plan().weekCount) };
        delete editingCard.weekText;
        render();
      } else if (action === "save-card") saveCard();
      else if (action === "timeline-insert") {
        captureTimeline();
        const index = Number(target.closest("[data-timeline-index]").dataset.timelineIndex), slot = timelineDraft.rows[index];
        let start = "";
        try {
          start = minuteClock(Math.min(1394, clockMinutes(slot.endTime)));
        } catch {
        }
        timelineDraft.rows.splice(index + 1, 0, { id: id("slot"), label: "\u65B0\u65F6\u95F4\u6BB5", startTime: start, endTime: start ? minuteClock(clockMinutes(start) + 45) : "", hidden: false });
        render();
      } else if (action === "timeline-delete") {
        captureTimeline();
        if (timelineDraft.rows.length > 1) timelineDraft.rows.splice(Number(target.closest("[data-timeline-index]").dataset.timelineIndex), 1);
        render();
      } else if (action === "timeline-save") saveTimeline();
      else if (action === "share-target") {
        shareTarget = target.dataset.shareTarget;
        render();
      } else if (action === "share-format") {
        shareFormat = target.dataset.shareFormat;
        render();
      } else if (action === "share-system") void shareImage();
      else if (action === "share-save") void saveSharedFile();
      else if (action === "share-download") {
        if (sharePayload) download(sharePayload.blob, sharePayload.filename);
      }
    } catch (failure) {
      showError(failure);
    }
  }
  function onChange(event) {
    const input2 = event.target;
    if (input2.matches("[data-clock-picker]")) {
      const field = input2.closest("[data-timeline-index]").querySelector('[data-timeline-field="' + input2.dataset.clockPicker + '"]');
      field.value = input2.value;
    }
  }
  function bindEvents() {
    const host = page();
    if (!host || host.dataset.v2Bound) return;
    host.dataset.v2Bound = "true";
    host.addEventListener("click", onAction);
    host.addEventListener("input", (event) => {
      if (event.target.matches("[data-v2-week-progress]")) try {
        setWeek(event.target.value, true);
      } catch (failure) {
        showError(failure);
      }
    });
    host.addEventListener("keydown", (event) => {
      if (!event.target.matches("[data-v2-week-input]")) return;
      if (event.key === "Enter") {
        event.preventDefault();
        try {
          setWeek(event.target.value);
        } catch (failure) {
          showError(failure);
        }
      } else if (event.key === "Escape") {
        weekEditorOpen = false;
        render();
      }
    });
    host.addEventListener("focusout", (event) => {
      if (weekEditorOpen && event.target.matches("[data-v2-week-input]")) {
        weekEditorOpen = false;
        try {
          setWeek(event.target.value);
        } catch (failure) {
          showError(failure);
        }
      }
    });
    document.addEventListener("click", (event) => {
      if (menu && !event.target.closest(".timetable-v2-actions")) {
        menu = null;
        render();
      }
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && menu) {
        menu = null;
        render();
      }
    });
  }
  window.renderTimetablePlanner = render;
  window.openTimetableManagement = () => openSettings("plans");
  window.closeTimetableSettings = closeSurface;
  function initializeTimetableManagement() {
    const start = () => {
      injectTimetableStyles();
      bindEvents();
      render();
      const current = bridge();
      if (current?.attachNativeStorage && !current.__timetableManagementWrapped) {
        const original = current.attachNativeStorage;
        current.attachNativeStorage = (storage) => {
          const result = original(storage);
          queueMicrotask(() => {
            resetDrafts();
            surface = null;
            render();
          });
          return result;
        };
        current.__timetableManagementWrapped = true;
      }
    };
    if (document.readyState === "loading" || document.readyState === "interactive" && document.currentScript?.defer) document.addEventListener("DOMContentLoaded", start, { once: true });
    else start();
  }
  window.openTimetableReminderSource = (ref) => {
    const selected = data().plans.find((p) => p.id === ref.planId);
    if (!selected?.cards.some((c) => c.id === ref.id)) {
      window.MindStellarExperience?.reminders?.openCenter();
      return;
    }
    commit((next) => {
      next.selectedPlanId = selected.id;
    });
    resetDrafts();
    surface = "settings";
    section = "cards";
    detailCardId = ref.id;
    render();
  };

  // modules/timetable-codec.mjs
  var SCHEMA = "mindstellar.timetable.v1";
  var MAX_PERIOD = 20;
  var MAX_WEEK = 52;
  function clone3(value) {
    return value == null ? value : JSON.parse(JSON.stringify(value));
  }
  function isObject(value) {
    return value !== null && typeof value === "object" && !Array.isArray(value);
  }
  function isTimestamp(value) {
    return typeof value === "string" && value.trim() !== "" && Number.isFinite(Date.parse(value));
  }
  function isDateOnly(value) {
    return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value);
  }
  function stableId(prefix, parts) {
    let hash = 2166136261;
    const input2 = parts.map((part) => String(part ?? "")).join("|");
    for (let index = 0; index < input2.length; index += 1) {
      hash ^= input2.charCodeAt(index);
      hash = Math.imul(hash, 16777619);
    }
    return prefix + "-" + (hash >>> 0).toString(36);
  }
  function uniqueSortedNumbers(values) {
    return [...new Set(values)].sort((a, b) => a - b);
  }
  function normalizeSemester(input2, now) {
    const semester = isObject(input2) ? input2 : {};
    const id2 = typeof semester.id === "string" && semester.id.trim() ? semester.id.trim() : stableId("semester", [semester.name, semester.startDate, semester.endDate]);
    const createdAt = semester.createdAt || now;
    return {
      id: id2,
      name: String(semester.name || "").trim(),
      startDate: String(semester.startDate || ""),
      endDate: String(semester.endDate || ""),
      createdAt,
      updatedAt: semester.updatedAt || createdAt
    };
  }
  function normalizeCourse(input2, semesterId, now, index) {
    const course = isObject(input2) ? input2 : {};
    const weeks = Array.isArray(course.weeks) ? uniqueSortedNumbers(course.weeks.map(Number).filter(Number.isFinite)) : [];
    const courseName = String(course.courseName || "").trim();
    const weekday = Number(course.weekday);
    const startPeriod = Number(course.startPeriod);
    const endPeriod = Number(course.endPeriod);
    const id2 = typeof course.id === "string" && course.id.trim() ? course.id.trim() : stableId("course", [
      semesterId,
      courseName,
      weekday,
      startPeriod,
      endPeriod,
      weeks.join(","),
      index
    ]);
    const createdAt = course.createdAt || now;
    return {
      id: id2,
      semesterId,
      courseName,
      teacher: String(course.teacher || "").trim(),
      location: String(course.location || "").trim(),
      weekday,
      startPeriod,
      endPeriod,
      startTime: String(course.startTime || "").trim(),
      endTime: String(course.endTime || "").trim(),
      weeks,
      weekType: ["all", "odd", "even"].includes(course.weekType) ? course.weekType : "all",
      className: String(course.className || "").trim(),
      note: String(course.note || "").trim(),
      createdAt,
      updatedAt: course.updatedAt || createdAt
    };
  }
  function validationFailure(reason) {
    return { valid: false, reason, timetable: void 0 };
  }
  function validateNormalized(timetable) {
    if (!isObject(timetable) || timetable.schema !== SCHEMA) {
      return validationFailure("schema \u5FC5\u987B\u4E3A mindstellar.timetable.v1");
    }
    const semester = timetable.semester;
    if (!isObject(semester) || !semester.id || !semester.name) {
      return validationFailure("\u5B66\u671F\u5FC5\u987B\u5305\u542B id \u548C\u540D\u79F0");
    }
    if (semester.startDate && !isDateOnly(semester.startDate)) {
      return validationFailure("\u5B66\u671F\u5F00\u59CB\u65E5\u671F\u683C\u5F0F\u65E0\u6548");
    }
    if (semester.endDate && !isDateOnly(semester.endDate)) {
      return validationFailure("\u5B66\u671F\u7ED3\u675F\u65E5\u671F\u683C\u5F0F\u65E0\u6548");
    }
    if (semester.startDate && semester.endDate && semester.startDate > semester.endDate) {
      return validationFailure("\u5B66\u671F\u5F00\u59CB\u65E5\u671F\u4E0D\u80FD\u665A\u4E8E\u7ED3\u675F\u65E5\u671F");
    }
    if (!isTimestamp(semester.createdAt) || !isTimestamp(semester.updatedAt)) {
      return validationFailure("\u5B66\u671F\u7F3A\u5C11\u6709\u6548\u7684 createdAt \u6216 updatedAt");
    }
    if (!Array.isArray(timetable.courses)) {
      return validationFailure("courses \u5FC5\u987B\u662F\u6570\u7EC4");
    }
    for (let index = 0; index < timetable.courses.length; index += 1) {
      const course = timetable.courses[index];
      if (!isObject(course) || !course.id || !course.courseName) {
        return validationFailure("\u7B2C " + (index + 1) + " \u6761\u8BFE\u7A0B\u7F3A\u5C11 id \u6216\u8BFE\u7A0B\u540D\u79F0");
      }
      if (!Number.isInteger(course.weekday) || course.weekday < 1 || course.weekday > 7) {
        return validationFailure("\u7B2C " + (index + 1) + " \u6761\u8BFE\u7A0B\u7684\u661F\u671F\u5FC5\u987B\u662F 1-7");
      }
      if (!Number.isInteger(course.startPeriod) || !Number.isInteger(course.endPeriod) || course.startPeriod < 1 || course.endPeriod < 1 || course.startPeriod > MAX_PERIOD || course.endPeriod > MAX_PERIOD || course.startPeriod > course.endPeriod) {
        return validationFailure("\u7B2C " + (index + 1) + " \u6761\u8BFE\u7A0B\u7684\u8282\u6B21\u8303\u56F4\u65E0\u6548");
      }
      if (!Array.isArray(course.weeks) || course.weeks.length === 0 || course.weeks.some((week) => !Number.isInteger(week) || week < 1 || week > MAX_WEEK)) {
        return validationFailure("\u7B2C " + (index + 1) + " \u6761\u8BFE\u7A0B\u7684\u5468\u6B21\u5FC5\u987B\u4E3A 1-52 \u7684\u975E\u7A7A\u6574\u6570\u6570\u7EC4");
      }
      if (!isTimestamp(course.createdAt) || !isTimestamp(course.updatedAt)) {
        return validationFailure("\u7B2C " + (index + 1) + " \u6761\u8BFE\u7A0B\u7F3A\u5C11\u6709\u6548\u7684 createdAt \u6216 updatedAt");
      }
    }
    return { valid: true, reason: "", timetable };
  }
  function normalizeTimetable(value, now = (/* @__PURE__ */ new Date()).toISOString()) {
    if (!isObject(value) || value.schema !== SCHEMA) {
      throw new Error("schema \u5FC5\u987B\u4E3A mindstellar.timetable.v1");
    }
    const semester = normalizeSemester(value.semester, now);
    const courses = Array.isArray(value.courses) ? value.courses.map((course, index) => normalizeCourse(course, semester.id, now, index)) : [];
    const result = { schema: SCHEMA, semester, courses };
    const validation = validateNormalized(result);
    if (!validation.valid) throw new Error(validation.reason);
    return clone3(result);
  }
  function validateTimetable(value) {
    if (!isObject(value)) return validationFailure("\u8BFE\u8868\u6570\u636E\u5FC5\u987B\u662F\u5BF9\u8C61");
    try {
      const normalized = normalizeTimetable(value);
      return validateNormalized(normalized);
    } catch (error2) {
      return validationFailure(error2 instanceof Error ? error2.message : String(error2));
    }
  }
  function parseAIJson(text, now = (/* @__PURE__ */ new Date()).toISOString()) {
    if (typeof text !== "string" || !text.trim()) {
      throw new Error("AI \u6587\u4EF6\u4E3A\u7A7A\uFF0C\u8BF7\u5BFC\u51FA\u4E25\u683C JSON");
    }
    const source = text.trim();
    const fenced = source.match(/^(`{3}|~{3})[ \t]*(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n\1$/i);
    const json = fenced ? fenced[2].trim() : source;
    let value;
    try {
      value = JSON.parse(json);
    } catch {
      throw new Error("AI \u6570\u636E\u4E0D\u662F\u6709\u6548 JSON\uFF0C\u8BF7\u5220\u9664\u81EA\u7136\u8BED\u8A00\u8BF4\u660E\u540E\u91CD\u8BD5");
    }
    const validation = validateTimetable(value);
    if (!validation.valid) throw new Error("AI \u8BFE\u8868\u6821\u9A8C\u5931\u8D25\uFF1A" + validation.reason);
    return normalizeTimetable(validation.timetable, now);
  }
  function detectTimetableConflicts(courses) {
    if (!Array.isArray(courses)) return [];
    const conflicts = [];
    for (let leftIndex = 0; leftIndex < courses.length; leftIndex += 1) {
      const left = courses[leftIndex];
      for (let rightIndex = leftIndex + 1; rightIndex < courses.length; rightIndex += 1) {
        const right = courses[rightIndex];
        if (!left || !right || left.weekday !== right.weekday) continue;
        const start = Math.max(Number(left.startPeriod), Number(right.startPeriod));
        const end = Math.min(Number(left.endPeriod), Number(right.endPeriod));
        if (!Number.isInteger(start) || !Number.isInteger(end) || start > end) continue;
        const rightWeeks = new Set(Array.isArray(right.weeks) ? right.weeks : []);
        const overlapWeeks = uniqueSortedNumbers(
          (Array.isArray(left.weeks) ? left.weeks : []).filter((week) => rightWeeks.has(week))
        );
        if (!overlapWeeks.length) continue;
        conflicts.push({
          courseIds: [left.id || String(leftIndex), right.id || String(rightIndex)],
          semesterId: left.semesterId || right.semesterId || null,
          weekday: left.weekday,
          periodRange: [start, end],
          overlapWeeks
        });
      }
    }
    return conflicts;
  }

  // modules/pdf-timetable-adapter.mjs
  var DAY_WORDS = { \u4E00: 1, \u4E8C: 2, \u4E09: 3, \u56DB: 4, \u4E94: 5, \u516D: 6, \u65E5: 7, \u5929: 7 };
  function parseWeeks(value) {
    const raw = String(value || "");
    const clean = raw.replace(/第|周|星期|单|双|[（()）]/g, "").replace(/至|到|—|~/g, "-").trim();
    return parseWeekText(clean, 52).filter((w) => /单/.test(raw) ? w % 2 === 1 : /双/.test(raw) ? w % 2 === 0 : true);
  }
  function parsePdfCourseLine(line) {
    const match = line.match(/周([一二三四五六日天1-7])\s*第?\s*(\d{1,2})(?:\s*[-—~至到]\s*(\d{1,2}))?\s*节\s+(.+)/i);
    if (!match) return null;
    const weekday = /^[1-7]$/.test(match[1]) ? Number(match[1]) : DAY_WORDS[match[1]];
    const fields = match[4].split("|").map((part) => part.trim());
    const weeks = parseWeeks(fields[3] || "");
    if (!fields[0] || !weeks.length) {
      throw new Error("PDF \u8BFE\u7A0B\u884C\u7F3A\u5C11\u8BFE\u7A0B\u540D\u79F0\u6216\u5468\u6B21\uFF1A" + line);
    }
    return {
      courseName: fields[0],
      teacher: fields[1] || "",
      location: fields[2] || "",
      weekday,
      startPeriod: Number(match[2]),
      endPeriod: Number(match[3] || match[2]),
      weeks,
      weekType: "all",
      startTime: "",
      endTime: "",
      className: "",
      note: ""
    };
  }
  function parsePdfTimetableText(text, now = (/* @__PURE__ */ new Date()).toISOString()) {
    if (typeof text !== "string" || !text.trim()) {
      throw new Error("PDF \u6CA1\u6709\u53EF\u8BFB\u53D6\u7684\u6587\u5B57\uFF0C\u8BF7\u786E\u8BA4\u6587\u4EF6\u4E0D\u662F\u7A7A\u767D\u626B\u63CF\u4EF6");
    }
    const semesterName = (text.match(/学期\s*[:：]\s*([^\s|]+)/i) || [])[1]?.trim() || "\u5BFC\u5165\u5B66\u671F";
    const courses = [];
    const courseLines = text.replace(/\r?\n/g, " ").split(/(?=周[一二三四五六日天1-7]\s*第?\s*\d{1,2}(?:\s*[-—~至到]\s*\d{1,2})?\s*节)/i).map((item) => item.trim()).filter((item) => /周[一二三四五六日天1-7]\s*第?\s*\d{1,2}(?:\s*[-—~至到]\s*\d{1,2})?\s*节/i.test(item));
    for (const line of courseLines) {
      const course = parsePdfCourseLine(line);
      if (course) courses.push(course);
    }
    if (!courses.length) {
      throw new Error("\u672A\u8BC6\u522B\u5230 PDF \u8BFE\u8868\u6587\u5B57\uFF1B\u626B\u63CF PDF \u6682\u9700 OCR\uFF0C\u8BF7\u4F7F\u7528\u6587\u5B57\u578B PDF");
    }
    return normalizeTimetable({
      schema: "mindstellar.timetable.v1",
      semester: { name: semesterName },
      courses
    }, now);
  }
  async function extractPdfData(file, pdfjs) {
    if (!file || typeof file.arrayBuffer !== "function") {
      throw new Error("PDF \u6587\u4EF6\u4E0D\u53EF\u8BFB\u53D6");
    }
    if (!pdfjs || typeof pdfjs.getDocument !== "function") {
      throw new Error("PDF.js \u672A\u52A0\u8F7D\uFF0C\u8BF7\u4F7F\u7528\u6587\u5B57\u578B PDF \u6216\u7A0D\u540E\u91CD\u8BD5");
    }
    const data2 = await file.arrayBuffer();
    const document2 = await pdfjs.getDocument({ data: data2 }).promise;
    const pages = [], itemsByPage = [];
    try {
      if (document2.numPages > 100) throw new Error("PDF \u8D85\u8FC7 100 \u9875\uFF0C\u8BF7\u53EA\u4FDD\u7559\u8BFE\u8868\u9875");
      for (let pageNumber = 1; pageNumber <= document2.numPages; pageNumber += 1) {
        const page2 = await document2.getPage(pageNumber);
        const content = await page2.getTextContent();
        itemsByPage.push(content.items);
        pages.push(content.items.map((item) => {
          const text = item.str || "";
          return text + (item.hasEOL ? "\n" : " ");
        }).join("").trim());
      }
      return { text: pages.join("\n"), itemsByPage };
    } finally {
      await document2.destroy?.();
    }
  }
  function tableRows(itemsByPage) {
    const result = [];
    let headers = null;
    for (const items of itemsByPage) {
      const lines = [];
      for (const item of items) {
        if (!item.str?.trim() || !item.transform) continue;
        const y = item.transform[5], x = item.transform[4];
        let line = lines.find((l) => Math.abs(l.y - y) < 3);
        if (!line) {
          line = { y, items: [] };
          lines.push(line);
        }
        line.items.push({ x, text: item.str.trim() });
      }
      lines.sort((a, b) => b.y - a.y);
      for (const line of lines) {
        line.items.sort((a, b) => a.x - b.x);
        const texts = line.items.map((i) => i.text);
        if (texts.some((t) => ["\u8BFE\u7A0B\u540D\u79F0", "\u8BFE\u7A0B\u540D", "\u8BFE\u7A0B", "\u6807\u9898"].includes(t)) && texts.includes("\u661F\u671F")) {
          headers = line.items;
          if (!result.length) result.push(texts);
          continue;
        }
        if (!headers) continue;
        const row = headers.map(() => []);
        for (const item of line.items) {
          let column = 0;
          for (let i = 1; i < headers.length; i++) if (item.x >= headers[i].x - 8) column = i;
          row[column].push(item.text);
        }
        const values = row.map((v) => v.join(" "));
        if (values.every((v) => !v)) continue;
        if (values.filter(Boolean).length === 1 && /^\d+$/.test(values.find(Boolean))) continue;
        result.push(values);
      }
    }
    return result;
  }
  async function parsePdfFile(file, now = (/* @__PURE__ */ new Date()).toISOString(), pdfjs = globalThis.pdfjsLib) {
    const { text, itemsByPage } = await extractPdfData(file, pdfjs);
    const rows = tableRows(itemsByPage);
    if (rows.length > 1) return parseImportRows(rows, { name: "PDF \u5BFC\u5165\u5B66\u671F" });
    return parsePdfTimetableText(text, now);
  }

  // modules/timetable-importers.mjs
  var DAY_WORDS2 = {
    \u4E00: 1,
    \u4E8C: 2,
    \u4E09: 3,
    \u56DB: 4,
    \u4E94: 5,
    \u516D: 6,
    \u65E5: 7,
    \u5929: 7
  };
  var COPIED_TABLE_FIELDS = Object.freeze({
    "\u8BFE\u7A0B\u540D\u79F0": "courseName",
    \u8BFE\u7A0B: "courseName",
    \u661F\u671F: "weekday",
    \u8282\u6B21: "period",
    \u5468\u6B21: "weeks",
    \u6559\u5E08: "teacher",
    \u5730\u70B9: "location",
    \u73ED\u7EA7: "className"
  });
  function isPromise(value) {
    return value && typeof value.then === "function";
  }
  function attr2(source, name) {
    const match = source.match(new RegExp("\\s" + name + `\\s*=\\s*["']([^"']*)["']`, "i"));
    return match ? match[1].trim() : "";
  }
  function textContent(source) {
    return source.replace(/<br\s*\/?>/gi, " ").replace(/<[^>]*>/g, " ").replace(/&nbsp;/gi, " ").replace(/&amp;/gi, "&").replace(/&lt;/gi, "<").replace(/&gt;/gi, ">").replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/\s+/g, " ").trim();
  }
  function parseDay(value) {
    const raw = String(value || "").trim();
    if (/^[1-7]$/.test(raw)) return Number(raw);
    const chinese = raw.match(/[一二三四五六日天]/);
    return chinese ? DAY_WORDS2[chinese[0]] : NaN;
  }
  function parsePeriodRange(value) {
    const match = String(value || "").match(/(\d{1,2})\s*(?:[-—~至到]\s*(\d{1,2}))?/);
    if (!match) return null;
    return [Number(match[1]), Number(match[2] || match[1])];
  }
  function parseWeeks2(value) {
    const source = String(value || "").replace(/第|周|星期/g, "").replace(/至|到|—|~/g, "-");
    const weeks = [];
    for (const part of source.split(/[,，、\s]+/).filter(Boolean)) {
      const range = part.match(/^(\d+)-(\d+)$/);
      if (range) {
        const start = Number(range[1]);
        const end = Number(range[2]);
        for (let week = start; week <= end; week += 1) weeks.push(week);
      } else if (/^\d+$/.test(part)) {
        weeks.push(Number(part));
      }
    }
    return [...new Set(weeks)].sort((a, b) => a - b);
  }
  function cellTexts(row) {
    return [...row.matchAll(/<(?:td|th)\b[^>]*>([\s\S]*?)<\/(?:td|th)>/gi)].map((match) => textContent(match[1]));
  }
  function dataFields(row, headers = []) {
    const fields = {};
    for (const match of row.matchAll(/<([a-z0-9]+)\b([^>]*)>([\s\S]*?)<\/\1>/gi)) {
      const field = attr2(match[2], "data-field");
      if (field) fields[field] = textContent(match[3]);
    }
    cellTexts(row).forEach((cell, index) => {
      const field = headers[index];
      if (field && cell) fields[field] = cell;
    });
    return fields;
  }
  function createCourse(rowAttrs, fields, rowText) {
    const weekday = parseDay(attr2(rowAttrs, "data-weekday") || fields.weekday || (rowText.match(/周([一二三四五六日天1-7])/i) || [])[1]);
    const periodRange = parsePeriodRange(attr2(rowAttrs, "data-period") || (attr2(rowAttrs, "data-start-period") && attr2(rowAttrs, "data-end-period") ? attr2(rowAttrs, "data-start-period") + "-" + attr2(rowAttrs, "data-end-period") : fields.period) || (rowText.match(/(?:第)?\s*(\d{1,2})\s*[-—~至到]\s*(\d{1,2})\s*节/i) || []).slice(1).join("-"));
    const weeks = parseWeeks2(attr2(rowAttrs, "data-weeks") || fields.weeks || ((rowText.match(/(?:第)?\s*([\d,\-—~至到，、\s]+)\s*周/i) || [])[1] || ""));
    const courseName = fields.courseName || fields.name || textContent(rowText.replace(/周[一二三四五六日天1-7]/i, ""));
    const periodStart = periodRange ? periodRange[0] : NaN;
    const periodEnd = periodRange ? periodRange[1] : NaN;
    if (!courseName || !Number.isInteger(weekday) || !periodRange || weeks.length === 0) {
      throw new Error("\u7F51\u9875\u8BFE\u8868\u884C\u7F3A\u5C11\u8BFE\u7A0B\u540D\u79F0\u3001\u661F\u671F\u3001\u8282\u6B21\u6216\u5468\u6B21");
    }
    return {
      courseName,
      teacher: fields.teacher || "",
      location: fields.location || "",
      weekday,
      startPeriod: periodStart,
      endPeriod: periodEnd,
      startTime: fields.startTime || "",
      endTime: fields.endTime || "",
      weeks,
      weekType: fields.weekType || "all",
      className: fields.className || "",
      note: fields.note || ""
    };
  }
  function parseHtmlTimetable(html, now = (/* @__PURE__ */ new Date()).toISOString()) {
    if (typeof html !== "string" || !html.trim()) {
      throw new Error("\u7F51\u9875\u8BFE\u8868\u5185\u5BB9\u4E3A\u7A7A\uFF0C\u8BF7\u7C98\u8D34\u8868\u683C\u6216\u4E0A\u4F20 HTML");
    }
    const tableMatch = html.match(/<table\b([^>]*)>([\s\S]*?)<\/table>/i);
    const tableAttrs = tableMatch ? tableMatch[1] : "";
    const tableBody = tableMatch ? tableMatch[2] : html;
    const semesterName = attr2(tableAttrs, "data-semester-name") || textContent((html.match(/<caption\b[^>]*>([\s\S]*?)<\/caption>/i) || [])[1] || "") || "\u5BFC\u5165\u5B66\u671F";
    const rawRows = [...tableBody.matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)].map((match) => cellTexts(match[1]));
    if (rawRows.some((row) => row.some((cell) => ["\u8BFE\u7A0B\u540D\u79F0", "\u8BFE\u7A0B\u540D", "\u8BFE\u7A0B", "\u6807\u9898"].includes(cell)))) {
      const parsed = parseImportRows(rawRows, { name: semesterName });
      return normalizeTimetable({ ...parsed, semester: { name: semesterName }, courses: parsed.courses.map((c) => ({ ...c, createdAt: now, updatedAt: now })) }, now);
    }
    const courses = [];
    let copiedHeaders = [];
    for (const match of tableBody.matchAll(/<tr\b([^>]*)>([\s\S]*?)<\/tr>/gi)) {
      const rowAttrs = match[1];
      const row = match[2];
      const cells = cellTexts(row);
      const headers = cells.map((cell) => COPIED_TABLE_FIELDS[cell] || "");
      if (headers.some(Boolean) && /<th\b/i.test(row)) {
        copiedHeaders = headers;
        continue;
      }
      const fields = dataFields(row, copiedHeaders);
      const rowText = textContent(row);
      const hasCourseMarker = attr2(rowAttrs, "data-weekday") || fields.courseName || /周[一二三四五六日天1-7]/.test(rowText);
      if (!hasCourseMarker) continue;
      courses.push(createCourse(rowAttrs, fields, rowText));
    }
    if (!courses.length) throw new Error("\u6CA1\u6709\u8BC6\u522B\u5230\u7F51\u9875\u8BFE\u8868\u884C\uFF0C\u8BF7\u590D\u5236\u5305\u542B\u8868\u683C\u5185\u5BB9\u7684\u9875\u9762");
    return normalizeTimetable({
      schema: "mindstellar.timetable.v1",
      semester: { name: semesterName },
      courses
    }, now);
  }
  function toSuccess(source, value, now) {
    const timetable = value && value.timetable ? value.timetable : value;
    const validation = validateTimetable(timetable);
    if (!validation.valid) throw new Error(validation.reason);
    return {
      ok: true,
      source,
      timetable: normalizeTimetable(validation.timetable, now),
      ...value && value.warnings ? { warnings: value.warnings } : {}
    };
  }
  function toError(source, error2) {
    return {
      ok: false,
      source,
      error: error2 instanceof Error ? error2.message : String(error2)
    };
  }
  function safelyParse(source, parser, input2, now) {
    try {
      const value = parser(input2, now);
      if (isPromise(value)) {
        return value.then((result) => toSuccess(source, result, now)).catch((error2) => toError(source, error2));
      }
      return toSuccess(source, value, now);
    } catch (error2) {
      return toError(source, error2);
    }
  }
  function createTimetableImporter(options = {}) {
    const parseHtml = options.parseHtml || parseHtmlTimetable;
    const parsePdf = options.parsePdf || parsePdfFile;
    const parseAI = options.parseAI || parseAIJson;
    return {
      fromHtml: (text, now) => safelyParse("html", parseHtml, text, now || (/* @__PURE__ */ new Date()).toISOString()),
      fromPdf: (file, now) => safelyParse("pdf", parsePdf, file, now || (/* @__PURE__ */ new Date()).toISOString()),
      fromAI: (text, now) => safelyParse("ai", parseAI, text, now || (/* @__PURE__ */ new Date()).toISOString())
    };
  }
  var IMPORT_FIELDS = { courseName: "\u8BFE\u7A0B\u540D\u79F0", weekday: "\u661F\u671F", period: "\u8282\u6B21", weeks: "\u5468\u6B21", teacher: "\u6559\u5E08", location: "\u5730\u70B9", startTime: "\u5F00\u59CB\u65F6\u95F4", endTime: "\u7ED3\u675F\u65F6\u95F4", className: "\u73ED\u7EA7", note: "\u5907\u6CE8" };
  var aliases = { ...COPIED_TABLE_FIELDS, "\u6807\u9898": "courseName", "\u8BFE\u7A0B\u540D": "courseName", "\u4E0A\u8BFE\u661F\u671F": "weekday", "\u4E0A\u8BFE\u8282\u6B21": "period", "\u6559\u5B66\u5468": "weeks", "\u4E0A\u8BFE\u5468\u6B21": "weeks", "\u4EFB\u8BFE\u6559\u5E08": "teacher", "\u4E0A\u8BFE\u5730\u70B9": "location", "\u6559\u5BA4": "location", "\u5F00\u59CB\u65F6\u95F4": "startTime", "\u7ED3\u675F\u65F6\u95F4": "endTime", "\u5907\u6CE8": "note" };
  function inferImportMapping(row) {
    return Object.fromEntries(Object.entries(IMPORT_FIELDS).map(([key]) => [key, row.findIndex((value) => aliases[String(value).trim()] === key)]));
  }
  function importWeeks(value) {
    const text = String(value).trim(), odd = /单/.test(text), even = /双/.test(text);
    const clean = text.replace(/第|周|星期|单|双|\(|\)|（|）/g, "").replace(/[~～—–]|至|到/g, "-").trim();
    return parseWeekText(clean, 52).filter((week) => !odd && !even || odd && week % 2 === 1 || even && week % 2 === 0);
  }
  function importTime(value) {
    if (value === "" || value == null) return "";
    if (value instanceof Date) {
      if (!Number.isFinite(value.getTime())) throw new Error("Excel \u65F6\u95F4\u65E0\u6548");
      return String(value.getUTCHours()).padStart(2, "0") + ":" + String(value.getUTCMinutes()).padStart(2, "0");
    }
    if (typeof value === "number" && value >= 0 && value < 1) {
      const n = Math.round(value * 1440);
      return normalizeClock(Math.floor(n / 60) + ":" + String(n % 60).padStart(2, "0"));
    }
    return normalizeClock(value);
  }
  function parseImportRows(rows, options = {}) {
    const header = options.headerRow ?? rows.findIndex((row) => row.some((v) => ["\u8BFE\u7A0B\u540D\u79F0", "\u8BFE\u7A0B", "\u8BFE\u7A0B\u540D", "\u6807\u9898"].includes(String(v).trim())));
    if (header < 0) throw new Error("\u6CA1\u6709\u627E\u5230\u8868\u5934\uFF0C\u8BF7\u9009\u62E9\u8868\u5934\u884C\u5E76\u5339\u914D\u5B57\u6BB5");
    const mapping = options.mapping || inferImportMapping(rows[header]);
    const courses = [];
    for (let i = header + 1; i < rows.length; i++) {
      const row = rows[i];
      if (!row.some((v) => v !== "" && v != null)) continue;
      const read = (key) => mapping[key] >= 0 ? row[mapping[key]] ?? "" : "";
      try {
        if (!String(read("courseName")).trim()) throw new Error("\u7F3A\u5C11\u8BFE\u7A0B\u540D\u79F0");
        const days = String(read("weekday")).split(/[、,，]/).map(parseDay);
        if (days.some((d) => !Number.isInteger(d))) throw new Error("\u661F\u671F\u5FC5\u987B\u4E3A\u5468\u4E00\u5230\u5468\u65E5\u6216 1-7");
        const periods = parsePeriodRange(read("period"));
        const startTime = importTime(read("startTime")), endTime = importTime(read("endTime"));
        if (!periods && (!startTime || !endTime)) throw new Error("\u9700\u8981\u8282\u6B21\u6216\u5B8C\u6574\u7684\u5F00\u59CB\u3001\u7ED3\u675F\u65F6\u95F4");
        if (startTime && endTime && startTime >= endTime) throw new Error("\u7ED3\u675F\u65F6\u95F4\u5FC5\u987B\u665A\u4E8E\u5F00\u59CB\u65F6\u95F4");
        for (const weekday of days) courses.push({ courseName: String(read("courseName")).trim(), weekday, startPeriod: periods?.[0] || 1, endPeriod: periods?.[1] || 1, weeks: importWeeks(read("weeks")), weekType: "all", teacher: String(read("teacher")), location: String(read("location")), startTime, endTime, className: String(read("className")), note: String(read("note")) });
      } catch (error2) {
        throw new Error("\u7B2C " + (i + 1) + " \u884C\uFF1A" + error2.message);
      }
    }
    if (!courses.length) throw new Error("\u6CA1\u6709\u8BFE\u7A0B\u6570\u636E");
    return normalizeTimetable({ schema: "mindstellar.timetable.v1", semester: { name: options.name || "\u5BFC\u5165\u5B66\u671F" }, courses });
  }

  // modules/import-policy.mjs
  var IMPORT_MODES = /* @__PURE__ */ new Set(["append", "replace-semester", "cancel"]);
  function clone4(value) {
    return JSON.parse(JSON.stringify(value));
  }
  function createTimetableState(state) {
    const next = clone4(state || {});
    if (!next.timetable || typeof next.timetable !== "object") {
      next.timetable = {};
    }
    if (!Array.isArray(next.timetable.semesters)) next.timetable.semesters = [];
    if (!Array.isArray(next.timetable.courses)) next.timetable.courses = [];
    return next;
  }
  function addUniqueCourseIds(courses, incoming, now) {
    const ids = new Set(courses.map((course) => course.id));
    return incoming.map((course, index) => {
      let id2 = course.id;
      let suffix = 1;
      while (ids.has(id2)) {
        id2 = course.id + "-import-" + suffix;
        suffix += 1;
      }
      ids.add(id2);
      return {
        ...course,
        id: id2,
        updatedAt: now,
        createdAt: course.createdAt || now
      };
    });
  }
  function applyTimetableImport(state, timetable, mode, now = (/* @__PURE__ */ new Date()).toISOString()) {
    if (!IMPORT_MODES.has(mode)) {
      throw new Error("\u4E0D\u652F\u6301\u7684\u5BFC\u5165\u6A21\u5F0F\uFF1A" + mode);
    }
    if (mode === "cancel") return state;
    const validation = validateTimetable(timetable);
    if (!validation.valid) throw new Error("\u8BFE\u8868\u5BFC\u5165\u5931\u8D25\uFF1A" + validation.reason);
    const incoming = normalizeTimetable(validation.timetable, now);
    const next = createTimetableState(state);
    const targetId = incoming.semester.id;
    const currentId = next.timetable.selectedSemesterId || targetId;
    const semesterIndex = next.timetable.semesters.findIndex((semester) => semester.id === targetId);
    if (semesterIndex === -1) {
      next.timetable.semesters.push(incoming.semester);
    } else if (mode === "replace-semester") {
      next.timetable.semesters[semesterIndex] = {
        ...next.timetable.semesters[semesterIndex],
        ...incoming.semester,
        createdAt: next.timetable.semesters[semesterIndex].createdAt || incoming.semester.createdAt,
        updatedAt: now
      };
    }
    if (mode === "replace-semester") {
      next.timetable.courses = next.timetable.courses.filter((course) => {
        const courseSemesterId = course.semesterId || currentId;
        return courseSemesterId !== targetId;
      });
    }
    const prepared = incoming.courses.map((course) => ({ ...course, semesterId: targetId }));
    next.timetable.courses = mode === "append" ? next.timetable.courses.concat(addUniqueCourseIds(next.timetable.courses, prepared, now)) : prepared.concat(next.timetable.courses);
    next.timetable.selectedSemesterId = targetId;
    return next;
  }

  // modules/settings-state.mjs
  var BASE_TABS = ["timetable", "learning-clock", "report", "settings"];
  var OPTIONAL_TABS = ["health", "events", "reminders", "tree"];
  var PLUGIN_ID = "knowledge-base";
  function unique(values) {
    return [...new Set(values)];
  }
  function normalizePlugin(input2 = {}) {
    const status = input2.status === "installed" ? "installed" : "not-installed";
    const installed = status === "installed";
    return {
      status,
      version: installed && input2.version ? String(input2.version) : null,
      enabled: installed && input2.enabled === true,
      visible: installed && input2.visible === true
    };
  }
  function normalizeSettings(value = {}) {
    const source = value && typeof value === "object" ? value : {};
    const enabledModules = unique(Array.isArray(source.enabledModules) ? source.enabledModules : []).filter((module) => OPTIONAL_TABS.includes(module));
    const plugins = {
      [PLUGIN_ID]: normalizePlugin(source.plugins?.[PLUGIN_ID]),
      "ai-advisor": normalizePlugin(source.plugins?.["ai-advisor"]),
      "skill-tree": normalizePlugin(source.plugins?.["skill-tree"])
    };
    const requestedVisible = unique(Array.isArray(source.visibleTabs) ? source.visibleTabs : []);
    const visibleTabs = BASE_TABS.concat(
      OPTIONAL_TABS.filter((module) => enabledModules.includes(module) && requestedVisible.includes(module))
    );
    if (plugins[PLUGIN_ID].status === "installed" && plugins[PLUGIN_ID].enabled && plugins[PLUGIN_ID].visible && requestedVisible.includes(PLUGIN_ID)) {
      visibleTabs.push(PLUGIN_ID);
    }
    const requestedOrder = unique(Array.isArray(source.tabOrder) ? source.tabOrder : []);
    const tabOrder = requestedOrder.filter((tab) => visibleTabs.includes(tab)).concat(visibleTabs.filter((tab) => !requestedOrder.includes(tab)));
    const defaultPage = tabOrder.includes(source.defaultPage) ? source.defaultPage : "timetable";
    return {
      defaultPage,
      enabledModules,
      visibleTabs,
      tabOrder,
      plugins,
      version: "1.0"
    };
  }
  function getVisibleTabs(settings) {
    const normalized = normalizeSettings(settings);
    return normalized.tabOrder.filter((tab) => normalized.visibleTabs.includes(tab));
  }

  // modules/plugin-registry.mjs
  function clone5(value) {
    return JSON.parse(JSON.stringify(value));
  }
  function ensurePlugin(plugins, id2) {
    const plugin = plugins.get(id2);
    if (!plugin) throw new Error("\u672A\u627E\u5230\u63D2\u4EF6\uFF1A" + id2);
    return plugin;
  }
  function createPluginRegistry(catalog = []) {
    const plugins = new Map(catalog.map((item) => [item.id, {
      ...clone5(item),
      status: "not-installed",
      enabled: false,
      visible: false
    }]));
    return {
      get(id2) {
        return clone5(ensurePlugin(plugins, id2));
      },
      install(id2) {
        const plugin = ensurePlugin(plugins, id2);
        plugin.status = "installed";
        plugin.enabled = false;
        plugin.visible = false;
        return clone5(plugin);
      },
      uninstall(id2) {
        const plugin = ensurePlugin(plugins, id2);
        plugin.status = "not-installed";
        plugin.enabled = false;
        plugin.visible = false;
        return clone5(plugin);
      },
      enable(id2) {
        const plugin = ensurePlugin(plugins, id2);
        if (plugin.status !== "installed") throw new Error("\u8BF7\u5148\u5B89\u88C5\u63D2\u4EF6\uFF1A" + plugin.name);
        plugin.enabled = true;
        return clone5(plugin);
      },
      setVisible(id2, visible) {
        const plugin = ensurePlugin(plugins, id2);
        if (plugin.status !== "installed") throw new Error("\u8BF7\u5148\u5B89\u88C5\u63D2\u4EF6\uFF1A" + plugin.name);
        if (visible && !plugin.enabled) throw new Error("\u8BF7\u5148\u542F\u7528\u63D2\u4EF6\uFF1A" + plugin.name);
        plugin.visible = Boolean(visible);
        return clone5(plugin);
      }
    };
  }

  // modules/session-policy.mjs
  function clone6(value) {
    return JSON.parse(JSON.stringify(value));
  }
  function editCompletedSession(sessions, sessionId, patch = {}, now = (/* @__PURE__ */ new Date()).toISOString()) {
    if (!Array.isArray(sessions)) throw new Error("\u5B66\u4E60\u8BB0\u5F55\u5FC5\u987B\u662F\u6570\u7EC4");
    const index = sessions.findIndex((session) => session && session.id === sessionId);
    if (index < 0) throw new Error("\u627E\u4E0D\u5230\u8981\u7F16\u8F91\u7684\u5B66\u4E60\u8BB0\u5F55");
    if (patch.focus !== void 0 && (!Number.isInteger(Number(patch.focus)) || Number(patch.focus) < 1 || Number(patch.focus) > 5)) {
      throw new Error("\u4E13\u6CE8\u5EA6\u5FC5\u987B\u662F 1-5");
    }
    const next = clone6(sessions);
    const current = next[index];
    next[index] = {
      ...current,
      taskId: patch.taskId === void 0 ? current.taskId || null : patch.taskId || null,
      log: patch.log === void 0 ? current.log || "" : String(patch.log),
      focus: patch.focus === void 0 ? current.focus || 3 : Number(patch.focus),
      updatedAt: now
    };
    return next;
  }

  // modules/timetable-management-runtime-entry.mjs
  window.MindStellarModules = { ...window.MindStellarModules, createTimetableImporter, applyTimetableImport, detectTimetableConflicts, normalizeSettings, getVisibleTabs, createPluginRegistry, editCompletedSession };
  initializeTimetableManagement();
})();
