// Standalone, dependency-free health surface. All writes run inside api.commit.
const QUALITY = { poor: '差', fair: '一般', good: '好' };
const INTENSITY = { low: '低', medium: '中', high: '高' };
const RECORD_KEYS = { sleep: 'sleepRecords', exercise: 'exerciseRecords' };
const controllers = new WeakMap();

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
function checkDate(value) {
  if (!validDate(value)) throw new Error('请填写有效日期');
  return value;
}
function timeMinutes(value) {
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error('时间请使用 HH:MM 格式');
  const [hour, minute] = value.split(':').map(Number);
  return hour * 60 + minute;
}

/** Date is the wake-up day; bedtime later than wake-up belongs to the previous day. */
export function calculateSleepDuration(bedtime, wakeup) {
  const minutes = (timeMinutes(wakeup) - timeMinutes(bedtime) + 1440) % 1440;
  if (minutes === 0 || minutes > 960) throw new Error('睡眠时长需大于 0 且不超过 16 小时，请检查时间');
  return minutes / 60;
}

export function validateSleepRecord(input) {
  const date = checkDate(input.date);
  const durationHr = calculateSleepDuration(input.bedtime, input.wakeup);
  if (!Object.hasOwn(QUALITY, input.quality)) throw new Error('请选择主观睡眠质量');
  return { date, bedtime: input.bedtime, wakeup: input.wakeup, durationHr, quality: input.quality };
}

export function validateExerciseRecord(input) {
  const date = checkDate(input.date);
  const type = typeof input.type === 'string' ? input.type.trim() : '';
  if (!type) throw new Error('请填写运动类型');
  if (!['number', 'string'].includes(typeof input.duration) || !String(input.duration).trim()) throw new Error('请填写运动时长');
  const duration = Number(input.duration);
  if (!Number.isInteger(duration) || duration < 1 || duration > 600) throw new Error('运动时长需为 1–600 分钟的整数');
  if (!Object.hasOwn(INTENSITY, input.intensity)) throw new Error('请选择运动强度');
  return { date, type, duration, intensity: input.intensity, note: String(input.note ?? '').trim() };
}

function records(state, key) { return Array.isArray(state[key]) ? state[key] : []; }
function target(recordsList, { editId, id }) {
  if (editId != null) {
    const index = recordsList.findIndex(record => record?.id === editId);
    if (index < 0) throw new Error('记录已不存在，请关闭后重试');
    return index;
  }
  if (!id || recordsList.some(record => record?.id === id)) throw new Error('记录标识重复或无效，请重新打开表单');
  return -1;
}

/** Draft mutators: pass the cloned draft supplied by api.commit, not getState(). */
export function upsertSleepRecord(state, input, options = {}) {
  const value = validateSleepRecord(input);
  const list = records(state, 'sleepRecords');
  const index = target(list, options);
  if (list.some((record, i) => i !== index && record?.date === value.date)) {
    throw new Error('这个起床日期已有睡眠记录，请取消后编辑原记录；不会自动覆盖');
  }
  const record = index < 0 ? { id: options.id, ...value } : { ...list[index], ...value };
  state.sleepRecords = index < 0 ? [...list, record] : list.map((item, i) => i === index ? record : item);
  return record;
}

export function upsertExerciseRecord(state, input, options = {}) {
  const value = validateExerciseRecord(input);
  const list = records(state, 'exerciseRecords');
  const index = target(list, options);
  const record = index < 0 ? { id: options.id, ...value } : { ...list[index], ...value };
  // Preserve the original +2 policy and history schema; edits/deletes never award.
  if (index < 0) {
    const balance = Number(state.sp ?? 0);
    if (!Number.isFinite(balance)) throw new Error('当前 SP 数据无效，无法保存运动记录');
    const date = options.now ?? new Date().toISOString();
    const history = [...records(state, 'spHistory'), { date, delta: 2, reason: `锻炼 ${value.type} ${value.duration}min`, balance: balance + 2 }];
    state.sp = balance + 2;
    state.spHistory = history.slice(-200);
  }
  state.exerciseRecords = index < 0 ? [...list, record] : list.map((item, i) => i === index ? record : item);
  return record;
}

export function deleteHealthRecord(state, kind, id) {
  if (!Object.hasOwn(RECORD_KEYS, kind)) throw new Error('未知的健康记录类型');
  const key = RECORD_KEYS[kind];
  const list = records(state, key);
  if (!list.some(record => record?.id === id)) throw new Error('记录已不存在，请关闭后重试');
  state[key] = list.filter(record => record?.id !== id);
}

function measurement(value, maximum) {
  if (!['number', 'string'].includes(typeof value) || !String(value).trim()) return null;
  const number = Number(value);
  return Number.isFinite(number) && number > 0 && number <= maximum ? number : null;
}

/** Missing days stay null (unrecorded), never fabricated zero-valued observations. */
export function buildHealthSummary(state, today) {
  checkDate(today);
  const anchor = new Date(`${today}T12:00:00Z`);
  const days = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(anchor);
    day.setUTCDate(day.getUTCDate() - 6 + index);
    return { date: day.toISOString().slice(0, 10), sleepHours: null, exerciseMinutes: null, exerciseCount: 0 };
  });
  const byDate = new Map(days.map(day => [day.date, day]));
  for (const record of records(state, 'sleepRecords')) {
    const day = byDate.get(record?.date);
    const hours = measurement(record?.durationHr, 16);
    if (day && hours !== null) day.sleepHours = hours;
  }
  for (const record of records(state, 'exerciseRecords')) {
    const day = byDate.get(record?.date);
    const minutes = measurement(record?.duration, 600);
    if (day && minutes !== null) {
      day.exerciseMinutes = (day.exerciseMinutes ?? 0) + minutes;
      day.exerciseCount++;
    }
  }
  const recorded = days.filter(day => day.sleepHours !== null);
  return {
    days,
    sleepCount: recorded.length,
    averageSleepHours: recorded.length ? recorded.reduce((sum, day) => sum + day.sleepHours, 0) / recorded.length : null,
    exerciseMinutes: days.reduce((sum, day) => sum + (day.exerciseMinutes ?? 0), 0),
    exerciseCount: days.reduce((sum, day) => sum + day.exerciseCount, 0)
  };
}

const STYLES = `
.health-shell.hx-root{--hx-ink:var(--text);--hx-muted:var(--text-muted);--hx-line:var(--border);--hx-paper:var(--bg-card);--hx-sage:var(--accent-soft);--hx-blue:var(--accent-soft);--hx-warm:var(--accent-soft);color:var(--hx-ink);background:var(--bg-card);border-radius:28px;max-width:1160px;padding:28px;box-sizing:border-box;font:calc(14px * var(--appearance-font-scale, 1))/1.6 var(--sans)}
.hx-root *,.hx-root *::before,.hx-root *::after{box-sizing:border-box}
.hx-root h1,.hx-root h2,.hx-root h3,.hx-root p{margin:0;color:inherit}
.hx-root h1{font-size:calc(27px * var(--appearance-font-scale, 1));letter-spacing:-.7px}.hx-root h2{font-size:calc(18px * var(--appearance-font-scale, 1))}.hx-root h3{font-size:calc(16px * var(--appearance-font-scale, 1))}
.hx-root .hx-subtle{color:var(--hx-muted);font-size:calc(12px * var(--appearance-font-scale, 1))}.hx-root .hx-kicker{font-size:calc(11px * var(--appearance-font-scale, 1));letter-spacing:1.8px;color:var(--accent-ink);margin-bottom:6px}
.hx-root .hx-header,.hx-root .hx-section-head,.hx-root .hx-row,.hx-root .hx-actions{display:flex;align-items:center;gap:12px;justify-content:space-between}
.hx-root .hx-header{margin-bottom:24px;flex-wrap:wrap}.hx-root .hx-actions{justify-content:flex-start;flex-wrap:wrap;gap:8px}
.hx-root button{font:inherit;cursor:pointer}.hx-root .hx-button{display:inline-flex;align-items:center;justify-content:center;gap:7px;border:1px solid var(--hx-line);border-radius:13px;padding:9px 13px;min-height:42px;background:var(--hx-paper);color:var(--hx-ink);font-size:calc(13px * var(--appearance-font-scale, 1));white-space:nowrap}
.hx-root .hx-button:hover{background:var(--bg-card)}.hx-root .hx-button:focus-visible,.hx-root input:focus-visible,.hx-root select:focus-visible,.hx-root textarea:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
.hx-root .hx-button:disabled{opacity:.55;cursor:wait}.hx-root .hx-button.hx-primary{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}.hx-root .hx-button.hx-blue{background:var(--hx-blue);border-color:var(--border);color:var(--text-muted)}.hx-root .hx-button.hx-warm{background:var(--hx-warm);border-color:var(--border);color:var(--text-muted)}
.hx-root .hx-button.hx-danger{color:#935043;background:#fff2eb;border-color:#ebd6cb}.hx-root .hx-icon{display:inline-flex;flex:0 0 auto;align-items:center;justify-content:center}.hx-root .hx-icon svg{width:19px;height:19px;stroke-linecap:round;stroke-linejoin:round}
.hx-root .hx-icon-tile{width:43px;height:43px;border-radius:15px;display:flex;align-items:center;justify-content:center;background:var(--hx-sage);color:var(--accent-ink)}.hx-root .hx-icon-tile.hx-blue{background:var(--hx-blue);color:var(--text-muted)}.hx-root .hx-icon-tile.hx-warm{background:var(--hx-warm);color:var(--text-muted)}
.hx-root .hx-overview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:13px;margin:14px 0 25px}
.hx-root .hx-stat,.hx-root .hx-card{border:1px solid var(--hx-line);border-radius:21px;background:var(--hx-paper);min-width:0;padding:20px}
.hx-root .hx-stat{display:flex;gap:13px;align-items:flex-start}.hx-root .hx-value{font-size:calc(28px * var(--appearance-font-scale, 1));line-height:1.2;font-weight:600;letter-spacing:-.5px;margin:6px 0}.hx-root .hx-value small{font-size:calc(13px * var(--appearance-font-scale, 1));font-weight:400;letter-spacing:0}
.hx-root .hx-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;margin:14px 0 26px}.hx-root .hx-section-head{flex-wrap:wrap;margin-bottom:14px}.hx-root .hx-chart{width:100%;display:block;height:auto;margin:8px 0 4px}.hx-root .hx-chart text{font:calc(12px * var(--appearance-font-scale, 1)) var(--sans);fill:var(--accent-ink)}.hx-root .hx-chart .hx-axis{stroke:var(--border);stroke-width:1}.hx-root .hx-chart .hx-sleep-bar{fill:var(--accent-ink)}.hx-root .hx-chart .hx-exercise-bar{fill:var(--accent-soft)}
.hx-root .hx-empty{padding:28px 12px;border:1px dashed var(--border);border-radius:14px;text-align:center;color:var(--hx-muted);font-size:calc(13px * var(--appearance-font-scale, 1));background:var(--bg-card)}.hx-root .hx-record-list{list-style:none;padding:0;margin:0}.hx-root .hx-record{padding:15px 0;border-bottom:1px solid var(--border)}.hx-root .hx-record:last-child{border:0;padding-bottom:0}.hx-root .hx-record:first-child{padding-top:0}.hx-root .hx-record-main{min-width:0;overflow-wrap:anywhere;flex:1}.hx-root .hx-record-name{font-weight:600}.hx-root .hx-record-note{margin-top:4px;color:var(--hx-muted);font-size:calc(12px * var(--appearance-font-scale, 1));white-space:pre-wrap;overflow-wrap:anywhere}.hx-root .hx-record .hx-actions{gap:5px;margin-top:9px}.hx-root .hx-record .hx-button{padding:5px 10px;min-height:34px;font-size:calc(12px * var(--appearance-font-scale, 1))}.hx-root .hx-record-time{font-size:calc(17px * var(--appearance-font-scale, 1));flex:0 0 auto}.hx-root .hx-footnote{font-size:calc(12px * var(--appearance-font-scale, 1));color:var(--hx-muted);margin-top:10px}
.hx-root .hx-dialog{padding:0;width:min(500px,calc(100vw - 28px));max-width:calc(100vw - 28px);max-height:calc(100dvh - 32px);overflow:auto;border:1px solid var(--hx-line);border-radius:23px;background:var(--hx-paper);color:var(--hx-ink);box-shadow:0 24px 90px color-mix(in srgb, var(--accent) 20%, transparent);margin:auto}.hx-root .hx-dialog::backdrop{background:color-mix(in srgb, var(--accent) 35%, transparent);backdrop-filter:blur(3px)}.hx-root .hx-form{padding:25px}.hx-root .hx-form h2{margin-bottom:7px}.hx-root .hx-form fieldset{padding:0;margin:17px 0 0;border:0;min-width:0}.hx-root .hx-form label{display:block;margin:13px 0 5px;font-size:calc(13px * var(--appearance-font-scale, 1));font-weight:500}.hx-root .hx-form input,.hx-root .hx-form select,.hx-root .hx-form textarea{display:block;width:100%;max-width:100%;padding:10px 11px;border:1px solid var(--border);border-radius:11px;background:var(--bg-card);color:var(--hx-ink);font:inherit;min-height:42px}.hx-root .hx-form textarea{resize:vertical;min-height:78px}.hx-root .hx-form .hx-form-grid{display:grid;grid-template-columns:1fr 1fr;gap:12px}.hx-root .hx-form .hx-actions{justify-content:flex-end;margin-top:22px}.hx-root .hx-error{color:#974d3b;font-size:calc(13px * var(--appearance-font-scale, 1));white-space:pre-wrap;overflow-wrap:anywhere;margin-top:12px}.hx-root .hx-error:empty{display:none}.hx-root .hx-form-hint{color:var(--hx-muted);font-size:calc(12px * var(--appearance-font-scale, 1));margin-top:10px}
@media(max-width:760px){.health-shell.hx-root{padding:18px 14px;border-radius:20px}.hx-root .hx-overview{grid-template-columns:1fr;gap:10px}.hx-root .hx-stat{padding:15px;align-items:center}.hx-root .hx-value{display:inline-block;margin:2px 8px 2px 0;font-size:calc(24px * var(--appearance-font-scale, 1))}.hx-root .hx-grid{grid-template-columns:1fr}.hx-root .hx-card{padding:16px}.hx-root h1{font-size:calc(24px * var(--appearance-font-scale, 1))}.hx-root .hx-header{gap:14px}.hx-root .hx-form{padding:20px}.hx-root .hx-form .hx-form-grid{gap:8px}}

.hx-root .hx-button.hx-primary{background:var(--accent);color:var(--on-accent);border-color:var(--accent)}.hx-root .hx-chart .hx-sleep-bar{fill:var(--chart-1)}.hx-root .hx-chart .hx-exercise-bar{fill:var(--chart-2)}@media(max-width:700px){.hx-root .hx-button{white-space:normal}.hx-root .hx-form .hx-form-grid{grid-template-columns:1fr}}
`;

function numberLabel(value) { return value === null ? '—' : Number(value.toFixed(1)).toString(); }
function dayDescription(day, kind) {
  const value = kind === 'sleep' ? day.sleepHours : day.exerciseMinutes;
  return `${day.date}：${value === null ? '未记录' : numberLabel(value) + (kind === 'sleep' ? ' 小时' : ' 分钟')}`;
}
function chart(summary, kind, escape) {
  const sleep = kind === 'sleep';
  const key = sleep ? 'sleepHours' : 'exerciseMinutes';
  const values = summary.days.map(day => day[key]);
  if (values.every(value => value === null)) return '<div class="hx-empty">最近 7 天还没有记录<br>添加记录后，这里会显示真实趋势</div>';
  const max = sleep ? 16 : Math.max(30, Math.ceil(Math.max(...values.map(value => value ?? 0)) / 30) * 30);
  const marks = summary.days.map((day, index) => {
    const value = day[key];
    const x = 48 + index * 52;
    const height = value === null ? 0 : value / max * 122;
    const bar = value === null ? `<text x="${x}" y="153" text-anchor="middle">—</text>` : `<rect data-hx-bar class="hx-${kind}-bar" x="${x - 13}" y="${164 - height}" width="26" height="${height}" rx="6"><title>${escape(dayDescription(day, kind))}</title></rect><text x="${x}" y="${155 - height}" text-anchor="middle">${numberLabel(value)}</text>`;
    return `${bar}<text x="${x}" y="189" text-anchor="middle">${day.date.slice(5).replace('-', '/')}</text>`;
  }).join('');
  return `<svg class="hx-chart" viewBox="0 0 400 205" role="img" aria-label="${escape(summary.days.map(day => dayDescription(day, kind)).join('；'))}"><text x="15" y="18">${sleep ? '小时' : '分钟'} · 最高刻度 ${max}</text><path class="hx-axis" d="M24 164h356M24 103h356M24 42h356"/>${marks}</svg><p class="hx-footnote">— 表示未记录，不等于 0。${sleep ? '日期按起床日归属。' : '同一天的运动时长合计。'}</p>`;
}

/**
 * Initialize after DOM ready. Main integration must call this render in place of
 * legacy renderHealth, and MOVE (not clone) the actual .health-shell into settings.
 * api.commit must persist a cloned draft and reject/return false on failure.
 * Render reads current state every time and never initializes/resets domain state.
 */
export function initializeHealthExperience(api) {
  const document = globalThis.document;
  if (!document) throw new Error('健康页面需要浏览器 DOM');
  const existing = controllers.get(document);
  if (existing) { existing.update(api); existing.controller.render(); return existing.controller; }
  let currentApi = api;
  let shell = null;
  let dialog = null;
  let editor = null;
  let pending = false;
  let opener = null;
  const boundShells = new WeakSet();
  const escape = value => currentApi.escape(String(value ?? ''));
  const icon = name => `<span class="hx-icon" aria-hidden="true">${currentApi.icon(name)}</span>`;
  const action = (name, label, tone = '', attributes = '', glyph = 'plus') => `<button type="button" class="hx-button ${tone}" data-hx-action="${name}" ${attributes}>${icon(glyph)}${label}</button>`;

  function recordList(state, kind) {
    const list = records(state, RECORD_KEYS[kind]).filter(record => record && typeof record === 'object')
      .slice().sort((a, b) => String(b.date ?? '').localeCompare(String(a.date ?? '')));
    if (!list.length) return `<div class="hx-empty">还没有${kind === 'sleep' ? '睡眠' : '运动'}记录。<br>从今天的一条记录开始。</div>`;
    return `<ul class="hx-record-list">${list.map(record => {
      const sleep = kind === 'sleep';
      const attributes = `data-hx-kind="${kind}" data-hx-id="${escape(record.id)}"`;
      const value = measurement(sleep ? record.durationHr : record.duration, sleep ? 16 : 600);
      const title = sleep ? `${record.bedtime ?? '—'} → ${record.wakeup ?? '—'}` : record.type;
      const detail = sleep ? `起床日 ${record.date} · 主观质量：${QUALITY[record.quality] || '未记录'}` : `${record.date} · ${INTENSITY[record.intensity] || '未记录'}强度`;
      return `<li class="hx-record"><div class="hx-row"><div class="hx-record-main"><div class="hx-record-name">${escape(title)}</div><div class="hx-subtle">${escape(detail)}</div></div><div class="hx-record-time">${numberLabel(value)} <small>${sleep ? 'h' : 'min'}</small></div></div>${!sleep && record.note ? `<p class="hx-record-note">${escape(record.note)}</p>` : ''}<div class="hx-actions">${action('edit', '编辑', '', attributes, 'edit')}${action('delete', '删除', '', attributes, 'trash')}</div></li>`;
    }).join('')}</ul>`;
  }

  function render() {
    const found = document.querySelector('.health-shell');
    if (!found) return;
    shell = found;
    if (!document.getElementById('ms-health-experience-style')) {
      const style = document.createElement('style');
      style.id = 'ms-health-experience-style';
      style.textContent = STYLES;
      document.head.append(style);
    }
    shell.classList.add('hx-root');
    if (!boundShells.has(shell)) {
      shell.innerHTML = '<div data-hx-view></div><dialog class="hx-dialog" data-hx-dialog aria-labelledby="ms-hx-dialog-title"></dialog>';
      shell.addEventListener('click', onClick);
      shell.addEventListener('submit', onSubmit);
      const localDialog = shell.querySelector('[data-hx-dialog]');
      localDialog.addEventListener('cancel', event => { if (pending) event.preventDefault(); });
      localDialog.addEventListener('close', () => {
        // Native close events are queued: a new editor may already be open.
        if (!localDialog.open) { editor = null; restoreFocus(); }
      });
      boundShells.add(shell);
    }
    dialog = shell.querySelector('[data-hx-dialog]');
    const state = currentApi.getState();
    const today = currentApi.today();
    const summary = buildHealthSummary(state, today);
    const current = summary.days.at(-1);
    shell.querySelector('[data-hx-view]').innerHTML = `
      <header class="hx-header"><div><div class="hx-kicker">DAILY WELLBEING</div><h1>照顾好自己的节奏</h1><p class="hx-subtle">记录睡眠与运动，回看每天的生活轨迹</p></div><div class="hx-actions">${action('add-sleep', '记录睡眠', 'hx-warm', '', 'moon')}${action('add-exercise', '记录运动', 'hx-blue', '', 'activity')}</div></header>
      <section aria-labelledby="ms-hx-overview-title"><div class="hx-section-head"><h2 id="ms-hx-overview-title">今日概览</h2><span class="hx-subtle">${escape(today)}</span></div><div class="hx-overview">
      <article class="hx-stat"><span class="hx-icon-tile hx-warm">${icon('moon')}</span><div><span class="hx-subtle">今日睡眠</span><div class="hx-value">${numberLabel(current.sleepHours)} <small>${current.sleepHours === null ? '未记录' : '小时'}</small></div><p class="hx-subtle">以今天的起床日期为准</p></div></article>
      <article class="hx-stat"><span class="hx-icon-tile hx-blue">${icon('activity')}</span><div><span class="hx-subtle">今日运动</span><div class="hx-value">${numberLabel(current.exerciseMinutes)} <small>${current.exerciseMinutes === null ? '未记录' : '分钟'}</small></div><p class="hx-subtle">${current.exerciseCount ? `来自 ${current.exerciseCount} 条运动记录` : '记录你喜欢的运动'}</p></div></article>
      <article class="hx-stat"><span class="hx-icon-tile">${icon('calendar')}</span><div><span class="hx-subtle">7 日平均睡眠</span><div class="hx-value">${numberLabel(summary.averageSleepHours)} <small>${summary.sleepCount ? '小时' : '未记录'}</small></div><p class="hx-subtle">${summary.sleepCount ? `仅按已记录的 ${summary.sleepCount} 天计算` : '有记录后再计算平均值'}</p></div></article>
      </div></section>
      <section aria-labelledby="ms-hx-trends-title"><div class="hx-section-head"><h2 id="ms-hx-trends-title">最近 7 天</h2><span class="hx-subtle">${escape(summary.days[0].date)} — ${escape(today)}</span></div><div class="hx-grid">
      <article class="hx-card" data-hx-chart="sleep"><h3>睡眠时长</h3>${chart(summary, 'sleep', escape)}</article>
      <article class="hx-card" data-hx-chart="exercise"><div class="hx-section-head"><h3>运动时长</h3><span class="hx-subtle">${summary.exerciseCount ? `${summary.exerciseCount} 次 · 共 ${summary.exerciseMinutes} 分钟` : '等待第一条记录'}</span></div>${chart(summary, 'exercise', escape)}</article>
      </div></section>
      <section aria-labelledby="ms-hx-records-title"><div class="hx-section-head"><h2 id="ms-hx-records-title">我的记录</h2><span class="hx-subtle">可随时编辑或删除</span></div><div class="hx-grid">
      <article class="hx-card"><div class="hx-section-head"><h3>睡眠记录</h3>${action('add-sleep', '添加')}</div>${recordList(state, 'sleep')}</article>
      <article class="hx-card"><div class="hx-section-head"><h3>运动记录</h3>${action('add-exercise', '添加')}</div>${recordList(state, 'exercise')}</article>
      </div></section><p class="hx-footnote">仅用于个人生活记录，不构成医疗建议。新增运动记录 +2 SP；编辑和删除不改变已获得的积分。</p>`;
  }

  function restoreFocus() {
    if (opener?.isConnected) opener.focus();
    else shell?.querySelector('[data-hx-action="add-sleep"]')?.focus();
    opener = null;
  }
  function field(name, label, type, value, extra = '') {
    return `<label for="ms-hx-${name}">${label}</label><input id="ms-hx-${name}" name="${name}" type="${type}" value="${escape(value)}" ${extra}>`;
  }
  function select(name, label, values, selected) {
    return `<label for="ms-hx-${name}">${label}</label><select id="ms-hx-${name}" name="${name}" required>${Object.entries(values).map(([value, text]) => `<option value="${value}" ${value === selected ? 'selected' : ''}>${text}</option>`).join('')}</select>`;
  }
  function showEditor(kind, record, removing = false) {
    const sleep = kind === 'sleep';
    editor = { kind, editId: record?.id, removing };
    const title = `${removing ? '删除' : record ? '编辑' : '记录'}${sleep ? '睡眠' : '运动'}`;
    const data = record || (sleep ? { date: currentApi.today(), bedtime: '23:00', wakeup: '07:00', quality: 'fair' } : { date: currentApi.today(), type: '散步', duration: 30, intensity: 'medium', note: '' });
    let fields;
    if (removing) {
      fields = `<p>确定删除 ${escape(record.date)} 的这条${sleep ? '睡眠' : '运动'}记录吗？此操作无法撤销。${sleep ? '' : '已获得的 SP 不会扣回。'}</p>`;
    } else if (sleep) {
      fields = `${field('date', '起床日期', 'date', data.date, 'required')}<div class="hx-form-grid"><div>${field('bedtime', '入睡时间', 'time', data.bedtime, 'required step="60"')}</div><div>${field('wakeup', '起床时间', 'time', data.wakeup, 'required step="60"')}</div></div>${select('quality', '主观睡眠质量', QUALITY, data.quality)}<p class="hx-form-hint">入睡时间晚于起床时间时，按前一天入睡计算。同一起床日只保留一条记录；已有记录请直接编辑。</p>`;
    } else {
      fields = `${field('date', '运动日期', 'date', data.date, 'required')}${field('type', '运动类型', 'text', data.type, 'required')}<div class="hx-form-grid"><div>${field('duration', '时长（分钟）', 'number', data.duration, 'required min="1" max="600" step="1"')}</div><div>${select('intensity', '主观运动强度', INTENSITY, data.intensity)}</div></div><label for="ms-hx-note">备注（可选）</label><textarea id="ms-hx-note" name="note" rows="3">${escape(data.note)}</textarea><p class="hx-form-hint">${record ? '编辑不会重复获得 SP。' : '保存一条新运动记录可获得 2 SP。'}</p>`;
    }
    dialog.innerHTML = `<form class="hx-form" data-hx-form><h2 id="ms-hx-dialog-title">${title}</h2><p class="hx-subtle">${sleep ? '按起床日记录，一次看见完整的睡眠' : '把每一次活动，留在自己的记录里'}</p><fieldset>${fields}<div class="hx-actions">${action('cancel', '取消', '', '', 'plus').replace(icon('plus'), '')}<button class="hx-button ${removing ? 'hx-danger' : 'hx-primary'}" type="submit">${removing ? '确认删除' : '保存记录'}</button></div></fieldset><p class="hx-error" data-hx-error role="alert"></p><p class="hx-subtle" data-hx-status role="status"></p></form>`;
    dialog.showModal();
    (removing ? dialog.querySelector('[data-hx-action="cancel"]') : dialog.querySelector('input'))?.focus();
  }

  function onClick(event) {
    const button = event.target.closest('[data-hx-action]');
    if (!button || !shell.contains(button) || pending) return;
    const actionName = button.dataset.hxAction;
    if (actionName === 'cancel') { dialog.close(); return; }
    opener = button;
    if (actionName === 'add-sleep' || actionName === 'add-exercise') {
      showEditor(actionName === 'add-sleep' ? 'sleep' : 'exercise');
    } else if (actionName === 'edit' || actionName === 'delete') {
      const kind = button.dataset.hxKind;
      const record = records(currentApi.getState(), RECORD_KEYS[kind]).find(item => item && String(item.id) === button.dataset.hxId);
      if (!record) { currentApi.toast('记录已不存在，请刷新后重试'); render(); return; }
      showEditor(kind, record, actionName === 'delete');
    }
  }

  async function onSubmit(event) {
    if (!event.target.matches('[data-hx-form]')) return;
    event.preventDefault();
    if (pending || !editor) return;
    const form = event.target;
    if (!form.reportValidity()) return;
    const operation = { ...editor };
    const values = Object.fromEntries(new FormData(form));
    const error = form.querySelector('[data-hx-error]');
    const status = form.querySelector('[data-hx-status]');
    error.textContent = '';
    try {
      if (!operation.removing) (operation.kind === 'sleep' ? validateSleepRecord : validateExerciseRecord)(values);
      pending = true;
      form.querySelector('fieldset').disabled = true;
      status.textContent = '正在保存…';
      const options = operation.editId != null ? { editId: operation.editId } : {
        id: globalThis.crypto.randomUUID?.() || Array.from(globalThis.crypto.getRandomValues(new Uint8Array(16)), byte => byte.toString(16).padStart(2, '0')).join('')
      };
      const result = await currentApi.commit(draft => {
        if (operation.removing) deleteHealthRecord(draft, operation.kind, operation.editId);
        else (operation.kind === 'sleep' ? upsertSleepRecord : upsertExerciseRecord)(draft, values, options);
      });
      if (result === false || result?.ok === false) throw new Error('保存失败，请重试');
      dialog.close();
      currentApi.toast(operation.removing ? '记录已删除' : operation.kind === 'exercise' && operation.editId == null ? '记录已保存（+2 SP）' : '记录已保存');
      render();
    } catch (failure) {
      error.textContent = failure?.message || '保存失败，请重试';
    } finally {
      pending = false;
      form.querySelector('fieldset').disabled = false;
      status.textContent = '';
    }
  }

  const controller = { render };
  controllers.set(document, { controller, update: nextApi => { currentApi = nextApi; } });
  render();
  return controller;
}
