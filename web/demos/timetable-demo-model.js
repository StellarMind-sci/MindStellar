/* Standalone demo model: classic script also runs when opened through file://. */
(function (root) {
  'use strict';
  const colors = ['#fde4e4', '#e2effb', '#e3f2e4', '#fff0cb', '#ede7fb', '#fce9dc'];
  function normalizeTime(value) {
    let text = String(value).trim().replace('：', ':');
    if (/^\d{3,4}$/.test(text)) text = text.slice(0, -2) + ':' + text.slice(-2);
    if (!/^\d{1,2}:\d{2}$/.test(text)) throw new Error('请输入时间，如 08:30 或 830');
    const [hour, minute] = text.split(':').map(Number);
    if (hour > 23 || minute > 59) throw new Error('时间需在 00:00 至 23:59 之间');
    return String(hour).padStart(2, '0') + ':' + String(minute).padStart(2, '0');
  }
  function minutes(time) {
    const [hour, minute] = normalizeTime(time).split(':').map(Number);
    return hour * 60 + minute;
  }
  function clock(value) { return String(Math.floor(value / 60)).padStart(2, '0') + ':' + String(value % 60).padStart(2, '0'); }
  function parseWeeks(value) {
    const text = String(value).trim().replace(/[，、]/g, ',');
    if (!text) throw new Error('请填写适用周次');
    const weeks = new Set();
    for (const part of text.split(',')) {
      const match = part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);
      if (!match) throw new Error('周次格式示例：1-8,10,12-16');
      const from = Number(match[1]), to = Number(match[2] || match[1]);
      if (from < 1 || to > 20 || from > to) throw new Error('周次需为 1 至 20，且范围从小到大');
      for (let week = from; week <= to; week++) weeks.add(week);
    }
    return [...weeks].sort((a, b) => a - b);
  }
  function overlap(a, b) { return a.day === b.day && minutes(a.start) < minutes(b.end) && minutes(b.start) < minutes(a.end); }
  function visibleCards(cards, week) {
    const active = cards.filter(card => card.weeks.includes(week)).map(card => ({ ...card, ghost: false, nextWeek: week }));
    const future = cards.filter(card => !card.weeks.includes(week)).map(card => ({ ...card, ghost: true, nextWeek: Math.min(...card.weeks.filter(w => w > week)) })).filter(card => Number.isFinite(card.nextWeek)).sort((a, b) => a.nextWeek - b.nextWeek);
    const visible = [...active];
    for (const card of future) if (!visible.some(other => overlap(card, other))) visible.push(card);
    return visible;
  }
  function geometry(card, origin, scale = 1.7) {
    return { top: (minutes(card.start) - origin) * scale, height: (minutes(card.end) - minutes(card.start)) * scale };
  }
  function validateSlots(slots) {
    if (!slots.length) throw new Error('请至少保留一个时间段');
    let previousEnd = -1;
    for (const [start, end] of slots) {
      const a = minutes(start), b = minutes(end);
      if (a >= b) throw new Error('结束时间需晚于开始时间');
      if (a < previousEnd) throw new Error('时间段不能重叠，请按时间先后排列');
      previousEnd = b;
    }
    return true;
  }
  function createPlans() {
    const slots = [['08:00','08:45'],['09:00','09:45'],['10:10','10:55'],['11:10','11:55'],['14:00','14:45'],['15:10','15:55'],['16:10','16:55'],['17:10','17:55']];
    const weeks = Array.from({ length: 16 }, (_, i) => i + 1);
    const card = (id, name, day, start, end, color, extra = {}) => ({
      id, name, type: '课程', day, start, end, color: colors[color], place: '学苑南楼201', teacher: '张老师',
      weeks: [...weeks], notes: '样例数据，可自由编辑；不代表正式课表。', display: { place: true, teacher: false, weeks: false, time: false }, ...extra
    });
    return [
      { id: 'autumn', name: '样例 · 大学学习与生活周计划', isSample: true, startDate: '2026-09-07', slots: slots.map(s => [...s]), cards: [
        card('architecture', '计算机组成原理', 0, '08:00', '09:45', 0),
        card('physics', '大学物理', 1, '09:00', '09:45', 5, { place: '3号楼203', teacher: '李老师', weeks: weeks.filter(week => ![3,5,7].includes(week)) }),
        card('math', '高等数学', 2, '10:10', '11:55', 1, { place: '3号楼302', teacher: '陈老师' }),
        card('practice', '程序设计实践', 3, '14:00', '15:55', 1, { place: '实验楼401', teacher: '王老师' }),
        card('english', '英语（III）', 0, '14:00', '14:45', 2, { place: '7号楼101', teacher: '刘老师' }),
        card('algebra', '线性代数', 4, '10:10', '10:55', 3, { place: '3号楼301', weeks: [1,3,5,7,9,11,13,15] }),
        card('structure', '数据结构', 2, '16:10', '16:55', 4, { weeks: [3,4,5,6,7,8], place: '学苑南楼202' }),
        card('sport', '体育', 1, '17:10', '17:55', 0, { place: '体育馆', weeks: [1,2,3,4] }),
        card('reading', '午间阅读', 4, '12:00', '12:30', 2, { type: '通用安排', teacher: '', place: '图书馆' }),
        card('ended', '开学说明会', 5, '09:00', '09:45', 4, { type: '通用安排', weeks: [1] }),
        card('blocked', '物理实验准备', 1, '09:00', '09:45', 4, { weeks: [3,5,7], notes: '样例：本周同一区域已有大学物理，非本周提示自动隐藏。' }),
        card('weekend-review', '周末错题整理', 5, '14:00', '15:10', 3, { type: '通用安排', teacher: '', place: '图书馆三楼' }),
        card('week-preparation', '下周计划与休整', 6, '10:10', '10:55', 2, { type: '通用安排', teacher: '', place: '宿舍' })
      ] },
      { id: 'exam', name: '样例 · 考研自习计划', isSample: true, startDate: '2026-09-07', slots: slots.map(s => [...s]), cards: [
        card('exam-reading', '英语阅读', 0, '08:00', '09:00', 2, { type: '通用安排', teacher: '', place: '自习室' }),
        card('exam-math', '数学专项', 2, '14:00', '15:30', 1, { type: '通用安排', teacher: '', place: '图书馆' })
      ] },
      { id: 'intern', name: '样例 · 空白实习周', isSample: true, startDate: '2026-09-07', slots: slots.map(s => [...s]), cards: [] }
    ];
  }
  root.TimetableDemo = { colors, normalizeTime, minutes, clock, parseWeeks, overlap, visibleCards, geometry, validateSlots, createPlans };
})(globalThis);
