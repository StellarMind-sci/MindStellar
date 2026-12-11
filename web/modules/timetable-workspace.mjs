const DEFAULT_TIMELINE = [
  ['slot-0800', '08:00'], ['slot-0900', '09:00'], ['slot-1010', '10:10'],
  ['slot-1400', '14:00'], ['slot-1600', '16:00'], ['slot-1930', '19:30'], ['slot-2115', '21:15'],
];

const CARD_FIELD_GROUPS = {
  general: [
    { id: 'content', label: '内容', fields: [
      { id: 'title', label: '标题', required: true },
      { id: 'category', label: '类别' }, { id: 'color', label: '颜色' },
      { id: 'location', label: '地点' }, { id: 'participants', label: '参与者' },
      { id: 'note', label: '备注' },
    ] },
    { id: 'time', label: '时间', fields: [
      { id: 'startTime', label: '开始时间', required: true }, { id: 'endTime', label: '结束时间', required: true },
      { id: 'repeat', label: '重复规则' }, { id: 'occurrenceWeeks', label: '适用周次' },
    ] },
  ],
  course: [
    { id: 'content', label: '课程内容', fields: [
      { id: 'title', label: '课程名称', required: true }, { id: 'category', label: '类别' },
      { id: 'color', label: '颜色' }, { id: 'teacher', label: '教师' }, { id: 'location', label: '教室' },
      { id: 'className', label: '班级' }, { id: 'note', label: '备注' },
    ] },
    { id: 'time', label: '上课时间', fields: [
      { id: 'startTime', label: '开始时间', required: true }, { id: 'endTime', label: '结束时间', required: true },
      { id: 'repeat', label: '重复规则' }, { id: 'teachingWeeks', label: '教学周次' },
    ] },
  ],
};

function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function asText(value, fallback = '') {
  return typeof value === 'string' ? value.trim() : fallback;
}

export function clampSelectedWeek(value, weekCount) {
  const maximum = Math.max(1, Math.min(52, Number(weekCount) || 1));
  return Math.max(1, Math.min(maximum, Math.trunc(Number(value) || 1)));
}

function normalizeTimelineEntry(entry, index) {
  const source = entry && typeof entry === 'object' ? entry : {};
  return {
    id: asText(source.id, 'slot-' + index),
    label: asText(source.label, asText(source.startTime, '时间段 ' + (index + 1))),
    startTime: asText(source.startTime),
    endTime: asText(source.endTime),
    hidden: Boolean(source.hidden),
  };
}

export function normalizeWeekRule(value, weekCount = 20) {
  const count = Math.max(1, Math.min(52, Number(weekCount) || 20));
  const source = value && typeof value === 'object' ? value : {};
  const mode = ['all', 'odd', 'even', 'custom'].includes(source.mode) ? source.mode : 'all';
  const validWeeks = Array.from(new Set((Array.isArray(source.weeks) ? source.weeks : [])
    .map(Number).filter(week => Number.isInteger(week) && week >= 1 && week <= count))).sort((a, b) => a - b);
  const everyWeek = Array.from({ length: count }, (_, index) => index + 1);
  if (mode === 'odd') return { mode, weeks: everyWeek.filter(week => week % 2 === 1) };
  if (mode === 'even') return { mode, weeks: everyWeek.filter(week => week % 2 === 0) };
  if (mode === 'all') return { mode, weeks: everyWeek };
  return { mode, weeks: validWeeks };
}

function normalizeCard(card, index, weekCount) {
  const source = card && typeof card === 'object' ? card : {};
  const type = source.type === 'course' ? 'course' : 'general';
  return {
    id: asText(source.id, 'card-' + index),
    type,
    title: asText(source.title, type === 'course' ? '未命名课程' : '未命名安排'),
    category: asText(source.category, type === 'course' ? 'study' : 'general'),
    color: asText(source.color, type === 'course' ? '#4A6FA5' : '#3D5A3C'),
    startTime: asText(source.startTime),
    endTime: asText(source.endTime),
    location: asText(source.location),
    participants: asText(source.participants),
    note: asText(source.note),
    teacher: asText(source.teacher),
    className: asText(source.className),
    weekdays: Array.from(new Set((Array.isArray(source.weekdays) ? source.weekdays : [Number(source.weekday) || 1])
      .map(Number).filter(day => Number.isInteger(day) && day >= 1 && day <= 7))).sort((a, b) => a - b),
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
      className: source.display?.className === true,
    },
    createdAt: asText(source.createdAt),
    updatedAt: asText(source.updatedAt),
  };
}

export function createPlan(input = {}, now = new Date().toISOString()) {
  const source = input && typeof input === 'object' ? input : {};
  const weekCount = Math.max(1, Math.min(52, Number(source.weekCount) || 20));
  const timelineSource = Array.isArray(source.timeline) && source.timeline.length
    ? source.timeline : DEFAULT_TIMELINE.map(([id, label]) => ({ id, label, startTime: label }));
  return {
    id: asText(source.id, 'plan-' + Date.now().toString(36)),
    name: asText(source.name, '未命名计划表'),
    icon: asText(source.icon, 'calendar'),
    color: asText(source.color, '#3D5A3C'),
    template: source.template === 'study' ? 'study' : 'general',
    active: source.active !== false,
    archived: Boolean(source.archived),
    startDate: asText(source.startDate),
    endDate: asText(source.endDate),
    weekStartsOn: Number(source.weekStartsOn) === 7 ? 7 : 1,
    weekCount,
    timelineMode: source.timelineMode === 'blocks' ? 'blocks' : 'clock',
    timeline: timelineSource.map(normalizeTimelineEntry),
    cards: (Array.isArray(source.cards) ? source.cards : []).map((card, index) => normalizeCard(card, index, weekCount)),
    importSources: Array.isArray(source.importSources) ? clone(source.importSources) : [],
    createdAt: asText(source.createdAt, now),
    updatedAt: asText(source.updatedAt, now),
  };
}

export function normalizeWorkspace(value = {}, now = new Date().toISOString()) {
  const source = value && typeof value === 'object' ? value : {};
  const plans = (Array.isArray(source.plans) ? source.plans : []).map(plan => createPlan(plan, now));
  const selectedPlanId = plans.some(plan => plan.id === source.selectedPlanId)
    ? source.selectedPlanId : (plans.find(plan => plan.active && !plan.archived) || plans[0] || {}).id || null;
  return {
    ...clone(source),
    selectedPlanId,
    plans,
    semesters: Array.isArray(source.semesters) ? clone(source.semesters) : [],
    courses: Array.isArray(source.courses) ? clone(source.courses) : [],
  };
}

export function movePlan(workspace, planId, targetIndex) {
  const next = normalizeWorkspace(workspace);
  const from = next.plans.findIndex(plan => plan.id === planId);
  if (from < 0) return next;
  const [plan] = next.plans.splice(from, 1);
  const index = Math.max(0, Math.min(next.plans.length, Number.isInteger(targetIndex) ? targetIndex : next.plans.length));
  next.plans.splice(index, 0, plan);
  return next;
}

export function getCardFieldGroups(type) {
  return clone(CARD_FIELD_GROUPS[type === 'course' ? 'course' : 'general']);
}

export function copyLegacySemesterToPlan(legacyTimetable, semesterId, now = new Date().toISOString()) {
  const source = legacyTimetable && typeof legacyTimetable === 'object' ? legacyTimetable : {};
  const semester = (Array.isArray(source.semesters) ? source.semesters : []).find(item => item?.id === semesterId)
    || (Array.isArray(source.semesters) ? source.semesters[0] : null)
    || { id: 'legacy', name: '旧课表' };
  const courses = (Array.isArray(source.courses) ? source.courses : [])
    .filter(course => !course.semesterId || course.semesterId === semester.id);
  const weekCount = Math.max(20, ...courses.flatMap(course => Array.isArray(course.weeks) ? course.weeks : []).map(Number).filter(Number.isFinite));
  return createPlan({
    id: 'plan-copy-' + String(semester.id || 'legacy') + '-' + Date.now().toString(36),
    name: asText(semester.name, '旧课表副本'),
    template: 'study',
    startDate: asText(semester.startDate),
    endDate: asText(semester.endDate),
    weekCount,
    cards: courses.map((course, index) => ({
      id: 'legacy-card-' + String(course.id || index),
      type: 'course',
      title: asText(course.courseName, '未命名课程'),
      category: 'study',
      color: asText(course.color, '#4A6FA5'),
      startTime: asText(course.startTime),
      endTime: asText(course.endTime),
      location: asText(course.location),
      teacher: asText(course.teacher),
      className: asText(course.className),
      note: asText(course.note),
      weekdays: [Number(course.weekday) || 1],
      weekRule: { mode: 'custom', weeks: Array.isArray(course.weeks) ? course.weeks : [] },
      createdAt: asText(course.createdAt, now),
      updatedAt: asText(course.updatedAt, now),
    })),
  }, now);
}
