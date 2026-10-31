/** Read-only report projection. Main owns navigation, toolbar and persistence.
 * initializeReportExperience(api) -> { render, openAI, getText }
 * Optional: score(date), advisor.isInstalled()/annotate(reference)/reference(reference),
 * buildPrompt(period, range, cur, prv). Advisor callbacks may be async and late-bound.
 * Main should replace (not wrap) legacy renderReport and wire period/anchor changes.
 * No imports: safe to include in the classic offline bundle.
 */
const list = value => Array.isArray(value) ? value.filter(item => item && typeof item === 'object') : [];
const number = value => (typeof value === 'number' || typeof value === 'string' && value.trim() !== '') && Number.isFinite(Number(value)) ? Number(value) : null;
const mean = values => values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
const validScore = value => { const n = number(value); return n !== null && n >= 0 && n <= 100 ? n : null; };
const format = value => value == null ? '—' : Number(value.toFixed(1)).toString();
const escapeHTML = value => String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

function calendarDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new RangeError('Invalid report date');
  const date = new Date(`${value}T12:00:00Z`);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new RangeError('Invalid report date');
  return date;
}
function shifted(value, days) {
  const date = calendarDate(value);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
function localDate(value) {
  if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    try { calendarDate(value); return value; } catch { return null; }
  }
  if (value == null || value === '') return null;
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return null;
  return `${date.getFullYear().toString().padStart(4, '0')}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function datesIn(range) {
  const start = calendarDate(range.start), end = calendarDate(range.end);
  const count = Math.round((end - start) / 86400000) + 1;
  if (count < 1 || count > 3660) throw new RangeError('Invalid report range');
  return Array.from({ length: count }, (_, index) => shifted(range.start, index));
}

export function getReportRange(period, anchor) {
  const date = calendarDate(anchor);
  let start = anchor, end = anchor;
  if (period === 'week') {
    start = shifted(anchor, 1 - (date.getUTCDay() || 7));
    end = shifted(start, 6);
  } else if (period === 'month') {
    start = `${anchor.slice(0, 7)}-01`;
    date.setUTCMonth(date.getUTCMonth() + 1, 0);
    end = date.toISOString().slice(0, 10);
  } else if (period !== 'day') throw new RangeError('Invalid report period');
  return { start, end, label: start === end ? start : `${start} ~ ${end}` };
}

export function getPreviousReportRange(period, anchor) {
  const range = getReportRange(period, anchor);
  return getReportRange(period, shifted(range.start, -1));
}

export function getReportDelta(current, previous) {
  if (previous === 0) return { kind: current > 0 ? 'new' : 'empty', percent: null, label: current > 0 ? '上期无记录' : '暂无对比数据' };
  const percent = (current - previous) / previous * 100;
  return { kind: percent > 0 ? 'up' : percent < 0 ? 'down' : 'same', percent, label: percent === 0 ? '与上期持平' : `${percent > 0 ? '+' : ''}${format(percent)}% 较上期` };
}

export function aggregateReportRange(state = {}, range, options = {}) {
  const dateList = datesIn(range);
  const contains = date => date != null && date >= range.start && date <= range.end;
  const tasks = list(state.tasks), taskMap = new Map(tasks.map(task => [task.id, task]));
  const sessions = list(state.sessions).filter(session =>
    (String(session.mode || '').startsWith('focus') || session.mode === 'custom') &&
    number(session.durationSec) !== null && number(session.durationSec) >= 0 && contains(localDate(session.startAt))
  ).sort((a, b) => new Date(a.startAt) - new Date(b.startAt));
  const tasksDone = tasks.filter(task => task.completed && contains(localDate(task.completedAt)));
  const sleeps = list(state.sleepRecords).filter(record => contains(localDate(record.date)) && number(record.durationHr) !== null && number(record.durationHr) >= 0);
  const exes = list(state.exerciseRecords).filter(record => contains(localDate(record.date)) && number(record.duration) !== null && number(record.duration) >= 0);
  const events = list(state.events).filter(event => contains(localDate(event.date))).sort((a, b) => a.date.localeCompare(b.date));
  const subjectMap = Object.create(null), days = new Set();
  const sleepByDate = new Map();
  for (const record of sleeps) {
    const date = localDate(record.date);
    if (!sleepByDate.has(date)) sleepByDate.set(date, []);
    sleepByDate.get(date).push(number(record.durationHr));
  }
  const daily = dateList.map(date => ({ date, minutes: 0, tasks: 0, hasLearning: false, sleepHours: mean(sleepByDate.get(date) || []), systemScore: null, aiScore: null }));
  const dayMap = new Map(daily.map(day => [day.date, day]));
  for (const session of sessions) {
    const minutes = number(session.durationSec) / 60, date = localDate(session.startAt);
    const subject = String(taskMap.get(session.taskId)?.subject || '未分类');
    subjectMap[subject] = (subjectMap[subject] || 0) + minutes;
    days.add(date); dayMap.get(date).minutes += minutes; dayMap.get(date).hasLearning = true;
  }
  for (const task of tasksDone) dayMap.get(localDate(task.completedAt)).tasks++;
  const annotations = [];
  for (const day of daily) {
    const record = state.dayRecords?.[day.date] || {};
    day.aiScore = validScore(record.aiScore);
    day.systemScore = validScore(record.systemScore);
    // Never manufacture scores for unobserved days. The callback remains the sole algorithm owner.
    if (typeof options.score === 'function' && (day.hasLearning || day.tasks > 0 || day.systemScore !== null || day.aiScore !== null)) {
      day.systemScore = validScore(options.score(day.date)) ?? day.systemScore;
    }
    if (day.aiScore !== null || record.aiScoreNote) annotations.push({ date: day.date, score: day.aiScore, note: String(record.aiScoreNote || '') });
  }
  const totalMin = daily.reduce((sum, day) => sum + day.minutes, 0);
  const focuses = sessions.map(session => number(session.focus)).filter(value => value !== null && value >= 1 && value <= 5);
  return {
    sessions, totalMin, totalHours: totalMin / 60, sessionCount: sessions.length,
    avgFocus: mean(focuses), days, tasksDone, subjectMap, sleeps,
    avgSleep: mean(sleeps.map(record => number(record.durationHr))), exes,
    exerciseMinutes: exes.reduce((sum, record) => sum + number(record.duration), 0), events, daily, annotations,
    avgAI: mean(daily.map(day => day.aiScore).filter(value => value !== null)),
    avgSystem: mean(daily.map(day => day.systemScore).filter(value => value !== null)),
    logs: sessions.filter(session => String(session.log || '').trim()).map(session => ({
      date: localDate(session.startAt), title: String(taskMap.get(session.taskId)?.title || '未选任务'),
      log: String(session.log), focus: number(session.focus), manual: !!session.manual,
      capabilities: (session.skillNodes||[]).map(id=>state.skillTree?.nodes?.find(n=>n.id===id)?.title||id),pending:!!session.pendingSkillAllocation
    }))
  };
}

export function createReportModel(state, { period = 'week', anchor, today, score } = {}) {
  calendarDate(today);
  const range = getReportRange(period, anchor), previousRange = getPreviousReportRange(period, anchor);
  const cur = aggregateReportRange(state, range, { score }), prv = aggregateReportRange(state, previousRange, { score });
  const elapsed = cur.daily.filter(day => day.date <= today), goalDays = elapsed.length;
  const goal = (actual, perDay) => {
    const daily = number(perDay), target = daily !== null && daily > 0 && goalDays ? daily * goalDays : null;
    return { actual, target, percent: target === null ? null : actual / target * 100 };
  };
  return {
    period, anchor, today, range, previousRange, cur, prv, goalDays,
    goals: {
      hours: goal(elapsed.reduce((sum, day) => sum + day.minutes, 0) / 60, state.goals?.dailyHours),
      tasks: goal(elapsed.reduce((sum, day) => sum + day.tasks, 0), state.goals?.dailyTasks)
    },
    deltas: { hours: getReportDelta(cur.totalHours, prv.totalHours), sessions: getReportDelta(cur.sessionCount, prv.sessionCount), tasks: getReportDelta(cur.tasksDone.length, prv.tasksDone.length) }
  };
}

const reportBlocks = Object.freeze({ learning: '学习节奏', goals: '目标完成度', subjects: '学科分布', scores: '评分与反馈', health: '睡眠与运动', tasks: '完成任务', logs: '学习日志', events: '关键事务' });

function immutableSnapshot(value) {
  const copy = JSON.parse(JSON.stringify(value));
  const freeze = item => {
    if (item && typeof item === 'object') { Object.values(item).forEach(freeze); Object.freeze(item); }
    return item;
  };
  return freeze(copy);
}

/** JSON-safe, allowlisted snapshot. No HTML, configuration, credentials or live records. */
export function createReportReference(state = {}, { start, end, blocks = Object.keys(reportBlocks), today = localDate(new Date()), score } = {}) {
  const range = { start, end };
  datesIn(range); calendarDate(today);
  if (!Array.isArray(blocks) || !blocks.length || blocks.some(id => !Object.hasOwn(reportBlocks, id))) throw new RangeError('Invalid report blocks');
  const selected = Object.keys(reportBlocks).filter(id => blocks.includes(id));
  const cur = aggregateReportRange(state, range, { score });
  const elapsed = cur.daily.filter(day => day.date <= today);
  const goal = (actual, perDay) => {
    const daily = number(perDay), target = daily !== null && daily > 0 && elapsed.length ? daily * elapsed.length : null;
    return { actual, target, percent: target === null ? null : actual / target * 100 };
  };
  const data = {};
  for (const id of selected) {
    if (id === 'learning') data[id] = {
      totalMin: cur.totalMin, totalHours: cur.totalHours, sessionCount: cur.sessionCount, learningDays: cur.days.size, avgFocus: cur.avgFocus,
      daily: cur.daily.map(({ date, minutes, hasLearning }) => ({ date, minutes, hasLearning }))
    };
    if (id === 'goals') data[id] = {
      goalDays: elapsed.length,
      hours: goal(elapsed.reduce((sum, day) => sum + day.minutes, 0) / 60, state.goals?.dailyHours),
      tasks: goal(elapsed.reduce((sum, day) => sum + day.tasks, 0), state.goals?.dailyTasks)
    };
    if (id === 'subjects') data[id] = cur.subjectMap;
    if (id === 'scores') data[id] = {
      avgSystem: cur.avgSystem, avgAI: cur.avgAI,
      daily: cur.daily.map(({ date, systemScore, aiScore }) => ({ date, systemScore, aiScore })),
      manualAnnotations: cur.annotations
    };
    if (id === 'health') data[id] = {
      avgSleep: cur.avgSleep, exerciseMinutes: cur.exerciseMinutes,
      sleeps: cur.sleeps.map(record => ({ date: localDate(record.date), durationHr: number(record.durationHr) })),
      exercises: cur.exes.map(record => ({ date: localDate(record.date), duration: number(record.duration), type: String(record.type || '运动'), note: String(record.note || '') })),
      daily: cur.daily.map(({ date, sleepHours }) => ({ date, sleepHours }))
    };
    if (id === 'tasks') data[id] = cur.tasksDone.map(task => ({ date: localDate(task.completedAt), title: String(task.title || '未命名任务'), subject: String(task.subject || '') }));
    if (id === 'logs') data[id] = cur.logs;
    if (id === 'events') data[id] = cur.events.map(event => ({
      date: localDate(event.date), title: String(event.title || '未命名事务'), completed: Boolean(event.completed),
      records: list(event.records).map(record => ({ text: String(record.text || '') }))
    }));
  }
  return immutableSnapshot({ kind: 'report', range, blocks: selected, data, createdAt: new Date().toISOString() });
}

function advisorHistory(state) { return list(state.aiAdvisor?.annotations); }
function manualHistory(state) {
  return Object.entries(state.dayRecords || {}).filter(([date, record]) => localDate(date) === date && record && (validScore(record.aiScore) !== null || record.aiScoreNote))
    .sort(([a], [b]) => a.localeCompare(b)).map(([date, record]) => ({ date, score: validScore(record.aiScore), note: String(record.aiScoreNote || '') }));
}
function advisorAnnotationText(annotation) {
  const range = annotation.range || {};
  return `${range.start || '未知日期'} ~ ${range.end || '未知日期'} · ${reportBlocks[annotation.blockId] || annotation.blockId || '未知板块'} · ${annotation.advisorName || 'AI 顾问'} · ${annotation.createdAt || '未知时间'} · ${annotation.status === 'approved' ? '已批准' : '未批准'} · 评分 ${format(validScore(annotation.score))}\n${String(annotation.comment || '')}`;
}
function latestAnnotations(history, range) {
  const latest = new Map();
  for (const annotation of history) {
    if (annotation.status !== 'approved' || annotation.range?.start !== range.start || annotation.range?.end !== range.end || !Object.hasOwn(reportBlocks, annotation.blockId)) continue;
    const previous = latest.get(annotation.blockId);
    if (!previous || (Date.parse(annotation.createdAt) || 0) >= (Date.parse(previous.createdAt) || 0)) latest.set(annotation.blockId, annotation);
  }
  return latest;
}

const styles = `
.rx-report,.rx-ai{--rx-ink:var(--text);--rx-muted:var(--text-muted);--rx-line:var(--border);--rx-sage:var(--accent-ink);--rx-blue:var(--chart-2);--rx-warm:var(--chart-3);color:var(--rx-ink);font:calc(14px * var(--appearance-font-scale, 1))/1.65 var(--sans);box-sizing:border-box}
.rx-report *,.rx-ai *{box-sizing:border-box}
.rx-report{padding:28px;border:1px solid var(--rx-line);border-radius:26px;background:var(--bg-card);overflow:hidden;max-width:1120px;margin:auto}
.rx-report h2,.rx-report h3,.rx-ai h2{margin:0;color:var(--rx-ink);font-weight:650;line-height:1.4}
.rx-report h2{font-size:calc(26px * var(--appearance-font-scale, 1))}.rx-report h3{font-size:calc(16px * var(--appearance-font-scale, 1))}.rx-report p{margin:6px 0}
.rx-eyebrow{font-size:calc(10px * var(--appearance-font-scale, 1));letter-spacing:2px;color:var(--rx-muted)}
.rx-head{display:flex;justify-content:space-between;align-items:center;gap:20px;padding-bottom:22px}
.rx-mark{display:grid;place-items:center;width:54px;height:54px;border-radius:20px;background:var(--accent-soft);color:var(--rx-sage);flex-shrink:0}
.rx-mark svg{width:28px;height:28px}
.rx-heading,.rx-kpi-label{display:flex;align-items:center;gap:8px}
.rx-icon{display:inline-grid;place-items:center;flex:0 0 26px;width:26px;height:26px;border-radius:8px;background:var(--bg-card);color:var(--rx-sage)}
.rx-icon svg{display:block;width:17px;height:17px}.rx-kpi:nth-child(3) .rx-icon{background:var(--accent-soft);color:var(--rx-warm)}.rx-kpi:nth-child(4) .rx-icon{background:var(--accent-soft);color:var(--rx-blue)}
.rx-muted{color:var(--rx-muted);font-size:calc(12px * var(--appearance-font-scale, 1))}.rx-kpis{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.rx-kpi,.rx-panel{border:1px solid var(--rx-line);background:var(--bg-card);border-radius:19px;padding:18px;min-width:0}
.rx-kpi:nth-child(2){background:var(--bg-card)}.rx-kpi:nth-child(3){background:var(--bg-card)}.rx-kpi:nth-child(4){background:var(--bg-card)}
.rx-value{font-size:calc(30px * var(--appearance-font-scale, 1));line-height:1.4;font-weight:650;font-variant-numeric:tabular-nums}.rx-unit{font-size:calc(12px * var(--appearance-font-scale, 1));font-weight:400;margin-left:5px}
.rx-grid{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(0,1fr);gap:14px;margin-top:14px}
.rx-stack{display:grid;gap:14px}.rx-section{margin-top:16px}.rx-panel-head{display:flex;justify-content:space-between;gap:10px;align-items:baseline;margin-bottom:14px}
.rx-goals{display:grid;grid-template-columns:1fr 1fr;gap:12px}.rx-goal{text-align:center;min-width:0}.rx-ring{width:106px;height:106px;display:block;margin:0 auto 6px}
.rx-ring text{font-size:calc(17px * var(--appearance-font-scale, 1));font-weight:650;fill:var(--rx-ink);font-family:inherit}.rx-ring circle{fill:none;stroke-width:7}
.rx-chart{display:block;width:100%;height:auto;overflow:visible;margin-top:20px}.rx-chart text{font:calc(11px * var(--appearance-font-scale, 1)) var(--sans);fill:var(--rx-muted)}
.rx-empty{display:grid;place-items:center;text-align:center;min-height:130px;border:1px dashed var(--rx-line);border-radius:14px;color:var(--rx-muted);padding:20px;background:var(--bg-card)}
.rx-subject{margin:14px 0}.rx-subject-label{display:flex;justify-content:space-between;gap:12px;font-size:calc(12px * var(--appearance-font-scale, 1))}.rx-subject-label span:first-child{overflow-wrap:anywhere}
.rx-track{height:9px;border-radius:9px;background:var(--bg-card);overflow:hidden;margin-top:6px}.rx-bar{height:100%;border-radius:9px;background:var(--rx-sage)}
.rx-subject:nth-of-type(3n) .rx-bar{background:var(--rx-blue)}.rx-subject:nth-of-type(3n+1) .rx-bar{background:var(--rx-warm)}
.rx-health{display:grid;grid-template-columns:1fr 1fr;gap:12px}.rx-health>div{background:var(--bg-card);border-radius:13px;padding:14px}.rx-health>div+div{background:var(--bg-card)}
.rx-sleep-trend{margin-top:16px}.rx-sleep-trend h4{font:600 calc(13px * var(--appearance-font-scale, 1))/1.5 var(--sans);margin:0}.rx-sleep-trend .rx-panel-head{margin-bottom:8px}.rx-sleep-chart{margin-top:8px}.rx-sleep-trend .rx-empty{min-height:80px;padding:14px}
.rx-scores{display:grid;grid-template-columns:1fr 1fr;gap:14px}.rx-score{padding:12px 16px;border-left:3px solid var(--rx-sage);background:var(--bg-card);border-radius:0 12px 12px 0}.rx-score+.rx-score{border-color:var(--rx-blue);background:var(--bg-card)}
.rx-details{border-top:1px solid var(--rx-line);padding-top:12px;margin-top:12px}.rx-details summary{cursor:pointer;font-weight:600;padding:4px 0}.rx-entry{white-space:pre-wrap;overflow-wrap:anywhere;padding:10px 0;border-bottom:1px solid var(--rx-line)}.rx-entry:last-child{border-bottom:0}
.rx-footer{margin-top:22px;text-align:center;font-size:calc(11px * var(--appearance-font-scale, 1));color:var(--rx-muted)}
.rx-ai{position:fixed;inset:0;margin:auto;width:min(650px,calc(100vw - 24px));max-height:85vh;overflow:auto;padding:25px;background:var(--bg-card);border:1px solid var(--rx-line);border-radius:23px;box-shadow:0 25px 90px color-mix(in srgb, var(--accent) 21%, transparent)}
.rx-ai::backdrop{background:color-mix(in srgb, var(--accent) 40%, transparent)}.rx-ai-head{display:flex;align-items:center;justify-content:space-between;gap:12px}.rx-ai h2{font-size:calc(21px * var(--appearance-font-scale, 1))}
.rx-ai label{display:block;margin-top:14px;font-size:calc(12px * var(--appearance-font-scale, 1));color:var(--rx-muted)}.rx-ai textarea{width:100%;height:250px;resize:vertical;border:1px solid var(--rx-line);border-radius:14px;background:var(--bg-card);color:var(--rx-ink);padding:14px;font:calc(13px * var(--appearance-font-scale, 1))/1.6 var(--sans);margin:6px 0 12px}
.rx-ai button{background:var(--bg-card);color:var(--rx-ink);border:1px solid var(--rx-line);border-radius:12px;padding:10px 14px;font:inherit;cursor:pointer;min-height:42px}.rx-ai button[data-report-ai=copy]{background:var(--accent-soft)}.rx-ai button:disabled{opacity:.5;cursor:not-allowed;background:var(--accent-soft);color:var(--text-muted)}.rx-ai button:focus-visible,.rx-details summary:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
.rx-ai-actions{display:flex;gap:8px;flex-wrap:wrap}.rx-ai-status{min-height:24px;margin-top:12px;font-size:calc(12px * var(--appearance-font-scale, 1));color:var(--rx-muted)}
.rx-ai [hidden]{display:none}.rx-ai-tabs{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px;margin:18px 0 12px}.rx-ai-tabs button{padding:10px 5px;font-size:calc(13px * var(--appearance-font-scale, 1))}.rx-ai-tabs button[aria-selected=true]{background:var(--accent-soft);border-color:var(--accent)}.rx-ai-install{padding:10px 12px;background:var(--bg-card);border-radius:12px;font-size:calc(12px * var(--appearance-font-scale, 1));color:var(--rx-muted)}
.rx-ai-range{display:grid;grid-template-columns:1fr 1fr;gap:12px}.rx-ai input[type=date]{display:block;max-width:100%;width:100%;min-width:0;border:1px solid var(--rx-line);padding:10px;border-radius:10px;background:var(--bg-card);color:var(--rx-ink);font:inherit;margin:5px 0}.rx-ai fieldset{border:1px solid var(--rx-line);border-radius:12px;padding:12px;margin:14px 0}.rx-ai legend{padding:0 5px;font-size:calc(12px * var(--appearance-font-scale, 1));color:var(--rx-muted)}.rx-ai-blocks{display:grid;grid-template-columns:1fr 1fr;gap:6px 12px}.rx-ai .rx-ai-blocks label{display:flex;align-items:center;gap:8px;margin:0;color:var(--rx-ink)}.rx-ai input[type=checkbox]{width:16px;height:16px;flex-shrink:0;accent-color:var(--rx-sage)}.rx-ai-guide{margin-top:12px;font-size:calc(12px * var(--appearance-font-scale, 1));color:var(--rx-muted);overflow-wrap:anywhere}
.rx-report .rx-red-ink{color:var(--text-muted);font:500 calc(16px * var(--appearance-font-scale, 1))/1.9 "Kaiti SC","STKaiti","KaiTi","楷体",cursive;letter-spacing:.035em;border-left:2px solid var(--border);border-radius:4px 12px 10px 3px;padding:9px 12px;margin:12px 0 2px;background:linear-gradient(176deg,color-mix(in srgb, var(--accent) 50%, transparent),color-mix(in srgb, var(--accent) 50%, transparent));transform:rotate(-.4deg);overflow-wrap:anywhere;white-space:pre-wrap}.rx-red-ink strong{font-weight:600;text-decoration:underline;text-decoration-style:wavy;text-decoration-color:color-mix(in srgb, var(--accent) 50%, transparent);text-underline-offset:5px}.rx-history{max-height:420px;overflow:auto}
@media(max-width:650px){.rx-report{padding:16px;border-radius:18px}.rx-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.rx-grid{grid-template-columns:1fr}.rx-kpi,.rx-panel{padding:14px}.rx-value{font-size:calc(25px * var(--appearance-font-scale, 1))}.rx-report h2{font-size:calc(22px * var(--appearance-font-scale, 1))}.rx-scores{gap:8px}.rx-score{padding:10px}.rx-head{gap:10px}.rx-ai{padding:18px}}
`;

function trendHTML(cur, esc) {
  if (!cur.sessions.length) return '<div data-report-trend class="rx-empty">暂无学习记录<br>记录一次学习后，趋势会出现在这里。</div>';
  const maximum = Math.max(60, ...cur.daily.map(day => day.minutes));
  const x = index => cur.daily.length === 1 ? 280 : 40 + index * 480 / (cur.daily.length - 1);
  const y = minutes => 160 - minutes / maximum * 120;
  let path = '', connected = false;
  const dots = cur.daily.map((day, index) => {
    if (!day.hasLearning) { connected = false; return ''; }
    path += `${connected ? 'L' : 'M'}${x(index)},${y(day.minutes)} `; connected = true;
    return `<circle data-date="${day.date}" cx="${x(index)}" cy="${y(day.minutes)}" r="4" fill="#6b8877"><title>${day.date} · ${format(day.minutes)} 分钟</title></circle>`;
  }).join('');
  const labels = [...new Set([0, Math.floor((cur.daily.length - 1) / 2), cur.daily.length - 1])];
  return `<svg data-report-trend class="rx-chart" viewBox="0 0 560 195" role="img" aria-label="每日学习时长；缺测日期不连线"><title>${esc(cur.daily.map(day => `${day.date}: ${day.hasLearning ? format(day.minutes) + ' 分钟' : '无记录'}`).join('；'))}</title>${[0, .5, 1].map(ratio => `<line x1="40" x2="520" y1="${y(maximum * ratio)}" y2="${y(maximum * ratio)}" stroke="#e1e6dc" stroke-dasharray="3 5"/><text x="3" y="${y(maximum * ratio) + 4}">${format(maximum * ratio / 60)}h</text>`).join('')}<path d="${path}" fill="none" stroke="#6b8877" stroke-width="3" stroke-linecap="round"/>${dots}${labels.map(index => `<text x="${x(index)}" y="186" text-anchor="middle">${cur.daily[index].date.slice(5)}</text>`).join('')}</svg>`;
}
function sleepTrendHTML(cur, esc) {
  if (!cur.sleeps.length) return '<div data-report-sleep-trend class="rx-empty">暂无睡眠记录，记录后显示本期作息趋势。</div>';
  const maximum = Math.max(1, ...cur.daily.map(day => day.sleepHours ?? 0));
  const x = index => cur.daily.length === 1 ? 280 : 40 + index * 480 / (cur.daily.length - 1);
  const y = hours => 130 - hours / maximum * 100;
  let path = '', connected = false;
  const dots = cur.daily.map((day, index) => {
    if (day.sleepHours === null) { connected = false; return ''; }
    path += `${connected ? 'L' : 'M'}${x(index)},${y(day.sleepHours)} `; connected = true;
    return `<circle data-date="${day.date}" data-hours="${day.sleepHours}" cx="${x(index)}" cy="${y(day.sleepHours)}" r="4" fill="#607f9b"><title>${day.date} · 睡眠 ${format(day.sleepHours)} 小时</title></circle>`;
  }).join('');
  const labels = [...new Set([0, Math.floor((cur.daily.length - 1) / 2), cur.daily.length - 1])];
  return `<svg data-report-sleep-trend class="rx-chart rx-sleep-chart" viewBox="0 0 560 165" role="img" aria-label="每日睡眠时长；缺测日期不连线"><title>${esc(cur.daily.map(day => `${day.date}: ${day.sleepHours === null ? '无记录' : format(day.sleepHours) + ' 小时'}`).join('；'))}</title>${[0, .5, 1].map(ratio => `<line x1="40" x2="520" y1="${y(maximum * ratio)}" y2="${y(maximum * ratio)}" stroke="#e1e6dc" stroke-dasharray="3 5"/><text x="3" y="${y(maximum * ratio) + 4}">${format(maximum * ratio)}h</text>`).join('')}<path data-sleep-line d="${path}" fill="none" stroke="#607f9b" stroke-width="3" stroke-linecap="round"/>${dots}${labels.map(index => `<text x="${x(index)}" y="156" text-anchor="middle">${cur.daily[index].date.slice(5)}</text>`).join('')}</svg>`;
}

function ringHTML(goal, label, unit, color) {
  const progress = Math.min(100, Math.max(0, goal.percent ?? 0));
  return `<div class="rx-goal"><svg class="rx-ring" viewBox="0 0 110 110" role="img" aria-label="${label} ${goal.percent === null ? '未设置或周期尚未开始' : format(goal.percent) + '%'}"><circle cx="55" cy="55" r="44" stroke="#e9ede3"/><circle cx="55" cy="55" r="44" stroke="${color}" pathLength="100" stroke-dasharray="${progress} 100" transform="rotate(-90 55 55)" stroke-linecap="round"/><text x="55" y="61" text-anchor="middle">${goal.percent === null ? '—' : format(goal.percent) + '%'}</text></svg><strong>${label}</strong><div class="rx-muted">${format(goal.actual)} / ${format(goal.target)} ${unit}</div></div>`;
}
function eventText(event) {
  return `${event.completed ? '✓' : '○'} ${event.date} · ${event.title || '未命名事务'}${list(event.records).map(record => '\n记录：' + String(record.text || '')).join('')}`;
}
function detailHTML(title, entries, esc) {
  return `<details class="rx-details"><summary>${title} · ${entries.length}</summary>${entries.length ? entries.map(text => `<div class="rx-entry">${esc(text)}</div>`).join('') : '<p class="rx-muted">本期暂无记录</p>'}</details>`;
}
function taskText(task) { return `${localDate(task.completedAt)} · ${task.title || '未命名任务'}${task.subject ? ` [${task.subject}]` : ''}`; }
function logText(log) { return `${log.date} · ${log.title}${log.focus === null ? '' : ` · 专注 ${log.focus}/5`}${log.manual?' · 补录':''}${log.capabilities?.length?' · '+log.capabilities.join('、'):''}${log.pending?' · 能力待重新分配':''}\n${log.log}`; }
function annotationText(annotation) { return `${annotation.date} · AI 评分 ${format(annotation.score)}\n${annotation.note}`; }

function reportHTML(model, esc, icon, history = [], manual = model.cur.annotations) {
  const { cur, goals, deltas } = model;
  // SVG comes only from the trusted application icon registry, never record content.
  const decoration = name => icon ? `<span class="rx-icon" aria-hidden="true">${icon(name)}</span>` : '';
  const heading = (label, name) => `<h3 class="rx-heading">${decoration(name)}${label}</h3>`;
  const kpi = (label, value, unit, note, name) => `<div class="rx-kpi"><div class="rx-muted rx-kpi-label">${decoration(name)}${label}</div><div class="rx-value">${value}<span class="rx-unit">${unit}</span></div><div class="rx-muted">${note}</div></div>`;
  const subjects = Object.entries(cur.subjectMap).filter(([, minutes]) => minutes > 0).sort((a, b) => b[1] - a[1]);
  const latest = latestAnnotations(history, model.range);
  const ink = id => {
    const annotation = latest.get(id);
    return annotation ? `<aside class="rx-red-ink" data-report-annotation="${esc(annotation.id)}" aria-label="顾问已批准批注"><strong>${esc(annotation.advisorName || 'AI 顾问')} · ${format(validScore(annotation.score))} / 100</strong><br>${esc(annotation.comment)}</aside>` : '';
  };
  const detailBlock = (id, title, entries) => `<section data-report-block="${id}">${detailHTML(title, entries, esc)}${ink(id)}</section>`;
  return `<article id="report-export-area" class="rx-report"><header class="rx-head"><div><div class="rx-eyebrow">MINDSTELLAR / LEARNING REVIEW</div><h2>${{ day: '一天的积累', week: '一周的足迹', month: '这个月的成长' }[model.period]}</h2><p class="rx-muted">${esc(model.range.label)} · ${model.cur.days.size} 天有学习记录</p></div><div class="rx-mark" aria-hidden="true"><svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 25V15m7 10V9m7 16V5m7 20V12M4 28h24"/></svg></div></header>
  <section aria-label="关键指标" class="rx-kpis">${kpi('学习总时长', format(cur.totalHours), '小时', deltas.hours.label, 'clock')}${kpi('学习次数', cur.sessionCount, '次', deltas.sessions.label, 'timer')}${kpi('完成任务', cur.tasksDone.length, '项', deltas.tasks.label, 'check')}${kpi('平均专注', format(cur.avgFocus), '/ 5', '仅统计已记录的专注度', 'target')}</section>
  <p class="rx-muted">环比基准：${model.previousRange.label}（完整上一周期；本期可能尚未结束）</p>
  <div class="rx-grid"><section class="rx-panel" data-report-block="learning"><div class="rx-panel-head">${heading('学习的节奏', 'chart')}<span class="rx-muted">每日时长</span></div>${trendHTML(cur, esc)}${ink('learning')}</section><section class="rx-panel" data-report-block="goals"><div class="rx-panel-head">${heading('目标完成度', 'target')}<span class="rx-muted">${model.goalDays} 天</span></div><div class="rx-goals">${ringHTML(goals.hours, '时长目标', '小时', '#6b8877')}${ringHTML(goals.tasks, '任务目标', '项', '#af805a')}</div>${ink('goals')}</section></div>
  <div class="rx-grid"><section class="rx-panel" data-report-block="subjects"><div class="rx-panel-head">${heading('时间花在哪里', 'book')}<span class="rx-muted">学科分布</span></div>${subjects.length ? subjects.map(([subject, minutes]) => `<div class="rx-subject"><div class="rx-subject-label"><span>${esc(subject)}</span><span>${format(minutes / 60)}h · ${format(minutes / cur.totalMin * 100)}%</span></div><div class="rx-track"><div class="rx-bar" style="width:${minutes / cur.totalMin * 100}%"></div></div></div>`).join('') : '<div class="rx-empty">暂无可统计的学科学习时长</div>'}${ink('subjects')}</section><section class="rx-panel" data-report-block="health"><div class="rx-panel-head">${heading('照顾好自己', 'moon')}<span class="rx-muted">睡眠与运动</span></div><div class="rx-health"><div><span class="rx-muted">平均睡眠</span><div class="rx-value">${format(cur.avgSleep)}<span class="rx-unit">小时</span></div><span class="rx-muted">${cur.sleeps.length} 条记录</span></div><div><span class="rx-muted">运动时长</span><div class="rx-value">${cur.exes.length ? format(cur.exerciseMinutes) : '—'}<span class="rx-unit">分钟</span></div><span class="rx-muted">${cur.exes.length} 次运动</span></div></div><div class="rx-sleep-trend"><div class="rx-panel-head"><h4>作息趋势</h4><span class="rx-muted">每日睡眠</span></div>${sleepTrendHTML(cur, esc)}</div><p class="rx-muted">只呈现本期记录，缺测日期不补值、不连线；同日多条睡眠记录取平均时长。</p>${ink('health')}</section></div>
  <section class="rx-panel rx-section" data-report-block="scores"><div class="rx-panel-head">${heading('评分与反馈', 'sparkles')}<span class="rx-muted">保留原有评分规则</span></div><div class="rx-scores"><div class="rx-score"><div class="rx-muted">系统评分 · 本期均值</div><div class="rx-value">${format(cur.avgSystem)}<span class="rx-unit">/ 100</span></div><div class="rx-muted">${cur.daily.filter(day => day.systemScore !== null).length} 天有评分</div></div><div class="rx-score"><div class="rx-muted">AI 评分 · 手动录入均值</div><div class="rx-value">${format(cur.avgAI)}<span class="rx-unit">/ 100</span></div><div class="rx-muted">${cur.daily.filter(day => day.aiScore !== null).length} 天有评分</div></div></div>${ink('scores')}</section>
  <section class="rx-panel rx-section">${heading('展开这段时间的细节', 'file')}${detailBlock('tasks', '完成任务', cur.tasksDone.map(taskText))}${detailBlock('events', '关键事务', cur.events.map(eventText))}${detailBlock('logs', '学习日志', cur.logs.map(logText))}</section>
  <section class="rx-panel rx-section" data-report-annotation-history>${heading('顾问批注汇总', 'sparkles')}<p class="rx-muted">红笔只展示当前范围各板块最新已批准批注。全部历史与旧手动批注保留，不被新批注覆盖。</p><div class="rx-history">${detailHTML('顾问全部历史', history.map(advisorAnnotationText), esc)}${detailHTML('手动旧批注', manual.map(annotationText), esc)}</div></section><footer class="rx-footer">来自你的真实记录 · 生成于 ${esc(model.today)} · MINDSTELLAR</footer></article>`;
}

function reportText(model, history = [], manual = model.cur.annotations) {
  const { cur, goals } = model;
  return [
    `知星学习报告 · ${model.range.label}`,
    `学习 ${format(cur.totalHours)} 小时 / ${cur.sessionCount} 次 / ${cur.days.size} 天；完成任务 ${cur.tasksDone.length} 项；平均专注 ${format(cur.avgFocus)}/5`,
    `上一周期 ${model.previousRange.label}：${format(model.prv.totalHours)} 小时；${model.prv.sessionCount} 次；${model.prv.tasksDone.length} 项任务`,
    `目标（截至今天 ${model.goalDays} 天，按当前每日目标）：时长 ${format(goals.hours.actual)}/${format(goals.hours.target)} 小时；任务 ${format(goals.tasks.actual)}/${format(goals.tasks.target)} 项`,
    `系统均分 ${format(cur.avgSystem)}；AI 均分 ${format(cur.avgAI)}（只统计已记录评分）`,
    `平均睡眠 ${format(cur.avgSleep)} 小时（${cur.sleeps.length} 条记录）；运动 ${format(cur.exerciseMinutes)} 分钟（${cur.exes.length} 次）`,
    '【每日学习】', ...cur.daily.map(day => `${day.date}：${day.hasLearning ? format(day.minutes) + ' 分钟' : '无记录'}；系统评分 ${format(day.systemScore)}；AI 评分 ${format(day.aiScore)}`),
    '【学科分布】', ...Object.entries(cur.subjectMap).map(([name, minutes]) => `${name}：${format(minutes)} 分钟`),
    '【完成任务】', ...cur.tasksDone.map(taskText), '【关键事务】', ...cur.events.map(eventText),
    '【学习日志】', ...cur.logs.map(logText), '【顾问批注汇总】', ...history.map(advisorAnnotationText), '【手动旧批注】', ...manual.map(annotationText),
    '【睡眠】', ...cur.sleeps.map(record => `${record.date}：${format(number(record.durationHr))} 小时`),
    '【运动】', ...cur.exes.map(record => `${record.date}：${record.type || '运动'} ${format(number(record.duration))} 分钟${record.note ? ' · ' + record.note : ''}`)
  ].join('\n');
}

const initialized = new WeakMap();
export function initializeReportExperience(api) {
  if (!api || typeof api.getState !== 'function' || typeof api.today !== 'function') throw new TypeError('Report requires getState() and today()');
  if (initialized.has(api)) return initialized.get(api);
  const doc = globalThis.document;
  if (!doc) throw new Error('Report initialization requires DOM ready');
  if (!doc.getElementById('report-experience-style')) {
    const style = doc.createElement('style'); style.id = 'report-experience-style'; style.textContent = styles; doc.head.append(style);
  }
  const esc = value => typeof api.escape === 'function' ? api.escape(String(value ?? '')) : escapeHTML(value);
  function model(state = api.getState()) {
    const period = doc.getElementById('report-period')?.value || 'week';
    const control = doc.getElementById('report-anchor');
    const anchor = control?.value || api.today();
    if (control && !control.value) control.value = anchor;
    return createReportModel(state, { period, anchor, today: api.today(), score: api.score });
  }
  function render() {
    const area = doc.getElementById('report-render-area');
    if (!area) return null;
    const state = api.getState(), data = model(state);
    area.innerHTML = reportHTML(data, esc, typeof api.icon === 'function' ? name => api.icon(name) : null, advisorHistory(state), manualHistory(state)); return data;
  }
  function getText() { const state = api.getState(); return reportText(model(state), advisorHistory(state), manualHistory(state)); }
  let refreshOpenDialog = null, dialogVersion = 0;
  async function openAI() {
    let dialog = doc.getElementById('report-ai-dialog');
    if (dialog?.open) { await refreshOpenDialog?.(); dialog.focus(); return; }
    const state = api.getState(), data = model(state), version = ++dialogVersion;
    const text = reportText(data, advisorHistory(state), manualHistory(state));
    if (!dialog) { dialog = doc.createElement('dialog'); dialog.id = 'report-ai-dialog'; dialog.className = 'rx-ai'; doc.body.append(dialog); }
    dialog.setAttribute('aria-labelledby', 'report-ai-title');
    dialog.innerHTML = `<div class="rx-ai-head"><h2 id="report-ai-title">AI分析</h2><button type="button" data-report-ai="close" aria-label="关闭 AI 分析">关闭</button></div><p class="rx-muted">${esc(data.range.label)} · 选择需要的分析方式；只有主动引用或请求批注才会向顾问发送数据。</p>
      <div class="rx-ai-tabs" role="tablist" aria-label="报告 AI 分析方式"><button type="button" id="report-ai-tab-annotate" role="tab" data-report-ai-tab="annotate" aria-controls="report-ai-panel-annotate" aria-selected="false" tabindex="-1" disabled>顾问批注</button><button type="button" id="report-ai-tab-reference" role="tab" data-report-ai-tab="reference" aria-controls="report-ai-panel-reference" aria-selected="false" tabindex="-1" disabled>引用至顾问</button><button type="button" id="report-ai-tab-copy" role="tab" data-report-ai-tab="copy" aria-controls="report-ai-panel-copy" aria-selected="true">复制提示词</button></div>
      <p class="rx-ai-install" data-report-ai-install>顾问批注与引用需要在插件中心安装并启用 AI 顾问。未安装时仍可编辑、复制提示词，配合报告图片使用外部 AI。</p>
      <section id="report-ai-panel-annotate" role="tabpanel" aria-labelledby="report-ai-tab-annotate" data-report-ai-panel="annotate" hidden><p>让顾问为 ${esc(data.range.label)} 的全部八个板块生成红笔批注和评分。先查看并编辑提案，只有点击 √ 批准后才保存；× 不改变报告数据。</p><div class="rx-ai-actions"><button type="button" data-report-ai="annotate" disabled>请求顾问批注</button></div></section>
      <section id="report-ai-panel-reference" role="tabpanel" aria-labelledby="report-ai-tab-reference" data-report-ai-panel="reference" hidden><div class="rx-ai-range"><label for="report-reference-start">开始日期<input id="report-reference-start" type="date" value="${data.range.start}"></label><label for="report-reference-end">结束日期<input id="report-reference-end" type="date" value="${data.range.end}"></label></div><fieldset><legend>只发送勾选板块的真实数据（可多选）</legend><div class="rx-ai-blocks">${Object.entries(reportBlocks).map(([id, label]) => `<label><input type="checkbox" data-report-reference-block value="${id}" checked>${label}</label>`).join('')}</div></fieldset><div class="rx-ai-actions"><button type="button" data-report-ai="reference" disabled>引用所选内容至顾问</button></div></section>
      <section id="report-ai-panel-copy" role="tabpanel" aria-labelledby="report-ai-tab-copy" data-report-ai-panel="copy"><label for="report-ai-prompt">提示词与报告数据（可编辑）</label><textarea id="report-ai-prompt" spellcheck="false"></textarea><div class="rx-ai-actions"><button type="button" data-report-ai="copy">复制提示词与报告</button></div><p class="rx-ai-guide" data-report-ai-guide>使用外部 AI：先从报告工具栏导出报告图片，再把图片和编辑后的提示词一起发送给你选择的外部 AI。此栏不连接模型、不自动上传数据；可删除不想发送的内容。</p></section>
      <div class="rx-ai-status" data-report-ai-status role="status" aria-live="polite"></div>`;
    const textarea = dialog.querySelector('textarea'), status = dialog.querySelector('[data-report-ai-status]');
    const generic = `请根据下面的真实学习记录帮助我复盘：概括进展、指出证据支持的问题，并给出少量可执行建议。缺失的数据请标为未知，不推测成绩、情绪或健康诊断。若给出评分，请说明依据；评分和批注须经我确认。\n\n${text}`;
    textarea.value = generic;
    let installed = false, sending = false;
    const selectTab = name => {
      dialog.querySelectorAll('[data-report-ai-tab]').forEach(tab => {
        const selected = tab.dataset.reportAiTab === name;
        tab.setAttribute('aria-selected', String(selected)); tab.tabIndex = selected ? 0 : -1;
      });
      dialog.querySelectorAll('[data-report-ai-panel]').forEach(panel => { panel.hidden = panel.dataset.reportAiPanel !== name; });
    };
    const availability = () => {
      for (const action of ['annotate', 'reference']) {
        const tab = dialog.querySelector(`[data-report-ai-tab=${action}]`), button = dialog.querySelector(`[data-report-ai=${action}]`);
        tab.disabled = !installed; tab.title = installed ? '' : '请先安装并启用 AI 顾问插件';
        button.disabled = sending || !installed || typeof api.advisor?.[action] !== 'function';
        button.title = !installed ? '请先安装并启用 AI 顾问插件' : typeof api.advisor?.[action] !== 'function' ? '主程序尚未接入顾问接口' : '';
      }
      dialog.querySelector('[data-report-ai-install]').hidden = installed;
      if (dialog.querySelector('[data-report-ai-tab][aria-selected=true]')?.disabled) selectTab('copy');
    };
    const refreshInstalled = async (initial = false) => {
      let active = false;
      try { active = await api.advisor?.isInstalled?.() === true; }
      catch { if (version === dialogVersion) status.textContent = '无法检查顾问安装状态，仍可复制提示词。'; }
      if (version !== dialogVersion) return false;
      installed = active; availability();
      if (initial && installed && dialog.open) selectTab('annotate');
      return installed;
    };
    refreshOpenDialog = () => refreshInstalled();
    dialog.onclick = async event => {
      const button = event.target.closest('[data-report-ai-tab],[data-report-ai]');
      if (!button || button.disabled || version !== dialogVersion) return;
      if (button.dataset.reportAiTab) { selectTab(button.dataset.reportAiTab); return; }
      const action = button.dataset.reportAi;
      if (action === 'close') { dialog.close(); return; }
      if (action !== 'copy' && sending) return;
      button.disabled = true;
      if (action !== 'copy') sending = true;
      try {
        if (action === 'copy') {
          if (!globalThis.navigator?.clipboard?.writeText) throw new Error('Clipboard unavailable');
          await globalThis.navigator.clipboard.writeText(textarea.value);
          if (version !== dialogVersion) return;
          status.textContent = '已复制提示词与报告。'; api.toast?.('已复制提示词与报告');
        } else if (action === 'annotate' || action === 'reference') {
          if (!await refreshInstalled() || version !== dialogVersion || !dialog.open) {
            status.textContent = '请先安装并启用 AI 顾问插件；仍可复制提示词。'; return;
          }
          const range = action === 'annotate' ? data.range : { start: dialog.querySelector('#report-reference-start').value, end: dialog.querySelector('#report-reference-end').value };
          const selected = action === 'annotate' ? Object.keys(reportBlocks) : [...dialog.querySelectorAll('[data-report-reference-block]:checked')].map(input => input.value);
          const ref = createReportReference(api.getState(), { start: range.start, end: range.end, blocks: selected, today: api.today(), score: api.score });
          // Release the modal top layer before the advisor starts foreground work.
          dialog.close();
          if (action === 'annotate') await api.advisor.annotate(ref);
          else await api.advisor.reference(ref);
        }
      } catch (error) {
        if (version !== dialogVersion) return;
        const message = action === 'copy' ? '复制未完成，请选中文本手动复制。' : error instanceof RangeError ? '请选择有效的日期范围和至少一个报告板块。' : error?.name === 'AbortError' ? '操作已取消。' : '操作未完成，请重试。';
        status.textContent = message; api.toast?.(message);
        if (action === 'copy' && dialog.open) { textarea.focus(); textarea.select(); }
      } finally {
        sending = false;
        if (version === dialogVersion) { availability(); if (action === 'copy') button.disabled = false; }
      }
    };
    dialog.onkeydown = event => {
      const tab = event.target.closest('[data-report-ai-tab]');
      if (!tab || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const tabs = [...dialog.querySelectorAll('[data-report-ai-tab]:not(:disabled)')], index = tabs.indexOf(tab);
      const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length;
      selectTab(tabs[next].dataset.reportAiTab); tabs[next].focus();
    };
    dialog.showModal();
    await refreshInstalled(true);
    if (typeof api.buildPrompt === 'function') {
      try {
        // Legacy templates expect numeric avgFocus/avgSleep for toFixed(). UI stays nullable.
        const compatible = value => ({ ...value, avgFocus: value.avgFocus ?? 0, avgSleep: value.avgSleep ?? 0 });
        const prompt = await api.buildPrompt(data.period, data.range, compatible(data.cur), compatible(data.prv));
        if (version === dialogVersion && typeof prompt === 'string' && prompt.trim() && textarea.value === generic) textarea.value = `${prompt}\n\n${text}`;
      } catch { if (version === dialogVersion) status.textContent = '自定义模板暂不可用，已使用通用提示词。'; }
    }
  }
  const controller = { render, openAI, getText }; initialized.set(api, controller); return controller;
}
