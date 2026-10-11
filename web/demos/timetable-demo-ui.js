const paths={
calendar:'<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M8 3v4m8-4v4M3 10h18M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01"/>',
plus:'<path d="M12 5v14M5 12h14"/>',
left:'<path d="m14 5-7 7 7 7"/>',right:'<path d="m10 5 7 7-7 7"/>',
import:'<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
clock:'<circle cx="12" cy="12" r="8.5"/><path d="M12 7v5l3 2"/>',
clockGear:'<path d="M11 19a8 8 0 1 1 8-9M11 5v6l-3 2"/><path d="m17 12 1.2 1.2 1.8-.1.4 1.8 1.4 1.1-.9 1.6.2 1.8-1.8.5-1.1 1.4-1.6-.9-1.8.2-.5-1.8-1.4-1.1.9-1.6-.2-1.8 1.8-.5z"/><circle cx="17.2" cy="17.2" r="1.6"/>',
card:'<rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 8h16M8 12h8M8 16h5"/>',
file:'<path d="M14 3H5v18h14V8zM14 3v5h5M8 12h8M8 16h6"/>',
spark:'<path d="m12 3 2.6 6.4L21 12l-6.4 2.6L12 21l-2.6-6.4L3 12l6.4-2.6z"/>'
};
const $=id=>document.getElementById(id);
function icons(root=document){root.querySelectorAll('[data-icon]').forEach(el=>el.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true">'+paths[el.dataset.icon]+'</svg>')}

const M = TimetableDemo;
const days = ['周一','周二','周三','周四','周五','周六','周日'];
const plans = M.createPlans();
let selected = 'autumn', week = 2, toastTimer, timelineDraft, closeTimer;
const current = () => plans.find(plan => plan.id === selected);
const cardById = id => current().cards.find(card => card.id === id);
function esc(value) { return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function dateFor(day, targetWeek = week) {
  const date = new Date(current().startDate + 'T12:00:00');
  date.setDate(date.getDate() + (targetWeek - 1) * 7 + day);
  return date;
}
function shortDate(date) { return (date.getMonth() + 1) + '/' + date.getDate(); }
function cardText(card) {
  let html = '<strong>' + esc(card.name) + '</strong>';
  if (card.ghost) {
    html += '<span class="ghost-label">非本周</span><span class="next-occurrence">下次：第 ' + card.nextWeek + ' 周<br>' + shortDate(dateFor(card.day, card.nextWeek)) + ' ' + card.start + '</span>';
  } else {
    if (card.display.place && card.place) html += '<small>@ ' + esc(card.place) + '</small>';
    if (card.display.teacher && card.teacher) html += '<small>' + esc(card.teacher) + '</small>';
    if (card.display.weeks) html += '<small>第 ' + card.weeks.join(',') + ' 周</small>';
    if (card.display.time) html += '<small>' + card.start + '–' + card.end + '</small>';
  }
  return '<span class="course-content">' + html + '</span>';
}
function renderTable() {
  const plan = current(), now = new Date(), cards = M.visibleCards(plan.cards, week);
  const origin = Math.min(...plan.slots.map(s => M.minutes(s[0])), ...cards.map(c => M.minutes(c.start)));
  const end = Math.max(...plan.slots.map(s => M.minutes(s[1])), ...cards.map(c => M.minutes(c.end)));
  const height = (end - origin) * 1.7;
  $('plan-title').textContent = plan.name;
  $('table-head').querySelectorAll('th:not(.time-head)').forEach(el => el.remove());
  days.forEach((day, index) => {
    const date = dateFor(index), today = date.toDateString() === now.toDateString(), th = document.createElement('th');
    th.className = today ? 'today-col' : '';
    th.innerHTML = day + (today ? '<i class="day-dot"></i>' : '') + '<small>' + shortDate(date) + '</small>';
    $('table-head').append(th);
  });
  const bands = plan.slots.map(slot => { const box = M.geometry({ start: slot[0], end: slot[1] }, origin); return '<div class="slot-band" style="top:' + box.top + 'px;height:' + box.height + 'px"></div>'; }).join('');
  const marks = plan.slots.map((slot, i) => { const box = M.geometry({ start: slot[0], end: slot[1] }, origin); return '<div class="slot-mark" style="top:' + box.top + 'px;height:' + box.height + 'px"><b>' + (i + 1) + '</b><small>' + slot[0] + '–' + slot[1] + '</small></div>'; }).join('');
  $('table-body').innerHTML = '<tr><th scope="row"><div class="time-track" style="height:' + height + 'px">' + marks + '</div></th>' + days.map((_, day) => '<td><div class="day-track" style="height:' + height + 'px">' + bands + cards.filter(c => c.day === day).map(card => {
    const box = M.geometry(card, origin);
    return '<button class="course' + (card.ghost ? ' ghost' : '') + '" data-course="' + esc(card.id) + '" style="--tint:' + card.color + ';top:' + box.top + 'px;height:' + box.height + 'px" title="' + esc(card.name + ' · ' + card.start + '–' + card.end + ' · 点击查看详情') + '">' + cardText(card) + '</button>';
  }).join('') + '</div></td>').join('') + '</tr>';
}
function setWeek(value) {
  week = Math.max(1, Math.min(20, Math.trunc(Number(value) || 1)));
  $('week-label').textContent = '第 ' + week + ' 周';
  $('week-range').value = week; $('week-input').value = week;
  $('week-range').style.setProperty('--fill', ((week - 1) / 19 * 100) + '%');
  $('prev').disabled = week === 1; $('next').disabled = week === 20; renderTable();
}
const today = new Date();
$('today').textContent = '今天 · ' + today.getFullYear() + '年' + (today.getMonth() + 1) + '月' + today.getDate() + '日 ' + ['周日', ...days.slice(0,6)][today.getDay()];
$('today').dateTime = today.getFullYear() + '-' + String(today.getMonth() + 1).padStart(2,'0') + '-' + String(today.getDate()).padStart(2,'0');
$('prev').onclick = () => setWeek(week - 1); $('next').onclick = () => setWeek(week + 1);
$('week-range').oninput = event => setWeek(event.target.value);
$('week-label').onclick = () => { $('week-label').hidden = true; $('week-input').hidden = false; $('week-input').focus(); $('week-input').select(); };
function finishWeek(commit = true) { if (commit) setWeek($('week-input').value); $('week-input').hidden = true; $('week-label').hidden = false; }
$('week-input').onblur = () => finishWeek();
$('week-input').onkeydown = event => { if (event.key === 'Enter' || event.key === 'Escape') { finishWeek(event.key === 'Enter'); $('week-label').focus(); } };
function closeMenus() { document.querySelectorAll('.popup').forEach(el => el.hidden = true); document.querySelectorAll('[data-menu]').forEach(el => el.setAttribute('aria-expanded','false')); }
document.querySelectorAll('[data-menu]').forEach(button => button.onclick = event => { event.stopPropagation(); const target = $(button.dataset.menu + '-menu'), open = target.hidden; closeMenus(); target.hidden = !open; button.setAttribute('aria-expanded', String(open)); });
function notify(text) { clearTimeout(toastTimer); $('toast').textContent = text; $('toast').hidden = false; toastTimer = setTimeout(() => $('toast').hidden = true, 3200); }
function openDrawer(title, html, withTabs = false) {
  clearTimeout(closeTimer); $('drawer').classList.remove('closing');
  closeMenus(); $('drawer-title').textContent = title; $('tabs').hidden = !withTabs;
  $('panel').innerHTML = html; $('panel').scrollTop = 0;
  if (!$('drawer').open) $('drawer').showModal();
}
function closeDrawer() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) { $('drawer').close(); return; }
  $('drawer').classList.add('closing');
  closeTimer = setTimeout(() => { $('drawer').close(); $('drawer').classList.remove('closing'); }, 160);
}
$('close').onclick = closeDrawer;
$('drawer').addEventListener('cancel', event => { event.preventDefault(); closeDrawer(); });
$('drawer').onclick = event => { if (event.target !== $('drawer')) return; const rect = $('drawer').getBoundingClientRect(); if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top) closeDrawer(); };
const sections = { plans: '时间表管理', cards: '时间卡设置', reminders: '提醒', help: '帮助', share: '分享' };
$('tabs').innerHTML = Object.entries(sections).map(([key,label]) => '<button class="tab" data-section="' + key + '" aria-selected="false">' + label + '</button>').join('');
function settings(section = 'plans') {
  let html = '';
  if (section === 'plans') html = '<h3>我的时间表</h3><p>每张时间表独立保存时间卡和时间轴。</p>' + plans.map(plan => '<div class="plan-row ' + (plan.id === selected ? 'active' : '') + '"><div>' + esc(plan.name) + '<small>' + (plan.id === selected ? '当前使用' : '点击切换预览') + '</small></div><button class="primary" data-select="' + plan.id + '">' + (plan.id === selected ? '使用中' : '切换') + '</button></div>').join('');
  if (section === 'cards') html = '<h3>' + esc(current().name) + ' · 时间卡</h3><p>这里列出已添加的全部时间卡，包括非本周和已结束的安排。点击查看详情、编辑或设置卡面信息。</p><div class="card-grid">' + current().cards.map(card => '<button class="card-tile" data-course="' + card.id + '" style="--tint:' + card.color + '"><strong>' + esc(card.name) + '</strong><small>' + days[card.day] + ' · ' + card.start + '–' + card.end + '<br>' + esc(card.type) + '</small></button>').join('') + '</div>' + (!current().cards.length ? '<p>尚未添加时间卡。</p>' : '') + '<div class="form-actions"><button class="primary" data-action="card">＋ 添加时间卡</button></div>';
  if (section === 'reminders') html = '<h3>提醒</h3><p>提醒功能暂未开放。</p>';
  if (section === 'help') html = '<h3>让时间表顺手一点</h3><p>点击时间表名称管理时间表，点击卡片查看和编辑。时间卡高度与时长成正比。<br>非本周卡片仅在未来仍有安排、且位置空闲时显示。<br>点击左上角“时间”增删节段；时间支持键入 0830 或 08:30。<br>这是交互演示，刷新后恢复示例数据；不会修改正式页面的数据。</p>';
  if (section === 'share') html = '<h3>分享这张时间表</h3><p>此演示仅展示分享入口。</p><button class="primary" data-notice="分享功能将在正式页面接入">分享时间表</button>';
  openDrawer('时间表设置', html, true);
  document.querySelectorAll('[data-section]').forEach(tab => tab.setAttribute('aria-selected', String(tab.dataset.section === section)));
}
$('settings').onclick = () => settings(); $('plan-manager').onclick = () => settings();
$('tabs').onclick = event => { const tab = event.target.closest('[data-section]'); if (tab) settings(tab.dataset.section); };
function details(id) {
  const card = cardById(id); if (!card) return;
  const fields = [['类型',card.type],['地点',card.place || '未设置'],['授课教师',card.teacher || '未设置'],['星期',days[card.day]],['起止时间',card.start + '–' + card.end],['适用周次','第 ' + card.weeks.join(', ') + ' 周'],['备注',card.notes || '无']];
  openDrawer('时间卡详情', '<h3>' + esc(card.name) + '</h3><dl class="details">' + fields.map(([label,value]) => '<dt>' + label + '</dt><dd>' + esc(value) + '</dd>').join('') + '</dl><div class="form-actions"><button class="danger" data-delete-card="' + id + '">删除时间卡</button><button class="primary" data-edit-card="' + id + '">编辑时间卡</button></div>');
}

function timeControl(value, label, attribute) {
  return '<div class="time-control"><input type="text" inputmode="numeric" autocomplete="off" aria-label="' + label + '" ' + attribute + ' value="' + esc(value) + '" placeholder="08:30 / 0830" required><button type="button" class="time-picker" aria-label="选择' + label + '" title="选择时间">◷</button><input class="native-time" type="time" value="' + esc(value) + '" tabindex="-1" aria-label="' + label + '选择器"></div>';
}
function editCard(id) {
  const card = id ? cardById(id) : { name: '', type: '课程', day: 0, start: current().slots[0][0], end: current().slots[0][1], place: '', teacher: '', weeks: [week], notes: '', color: M.colors[2], display: { place: true, teacher: false, weeks: false, time: false } };
  if (!card) return;
  const option = (value, label, selectedValue) => '<option value="' + esc(value) + '"' + (String(value) === String(selectedValue) ? ' selected' : '') + '>' + label + '</option>';
  const checks = [['place','地点','showPlace'],['teacher','授课教师','showTeacher'],['weeks','周数','showWeeks'],['time','起止时间','showTime']];
  openDrawer(id ? '编辑时间卡' : '添加时间卡',
    '<form id="card-form" data-id="' + (id || '') + '"><label class="field">名称<input name="name" value="' + esc(card.name) + '" maxlength="60" required></label>' +
    '<div class="row"><label class="field">类型<select name="type">' + ['课程','通用安排'].map(type => option(type,type,card.type)).join('') + '</select></label><label class="field">星期<select name="day">' + days.map((day,i) => option(i,day,card.day)).join('') + '</select></label></div>' +
    '<div class="row"><div class="field">开始时间' + timeControl(card.start,'开始时间','name="start"') + '</div><div class="field">结束时间' + timeControl(card.end,'结束时间','name="end"') + '</div></div>' +
    '<label class="field">适用周次<input name="weeks" value="' + card.weeks.join(',') + '" required><small>支持 1-8,10,12-16；可设置 1–20 周。</small></label>' +
    '<div class="row"><label class="field">地点<input name="place" maxlength="80" value="' + esc(card.place) + '"></label><label class="field">授课教师<input name="teacher" maxlength="40" value="' + esc(card.teacher) + '"></label></div>' +
    '<label class="field">卡片颜色<select name="color">' + M.colors.map((color,i) => option(color,['樱粉','晴蓝','浅绿','麦黄','淡紫','杏橙'][i],card.color)).join('') + '</select></label>' +
    '<label class="field">备注<textarea name="notes" rows="3" maxlength="500">' + esc(card.notes) + '</textarea></label>' +
    '<fieldset class="checks"><legend>卡面显示信息（名称始终显示）</legend>' + checks.map(([key,label,name]) => '<label><input type="checkbox" name="' + name + '"' + (card.display[key] ? ' checked' : '') + '>' + label + '</label>').join('') + '</fieldset>' +
    '<p class="hint">较短卡片可能无法显示全部信息，点击卡片可查看完整详情。修改仅在当前演示页面保留。</p><div id="form-error" class="error" role="alert"></div><div class="form-actions"><button type="button" data-cancel class="primary">取消</button><button type="submit" class="primary">保存</button></div></form>');
}
function create(kind) {
  if (kind === 'card') { editCard(); return; }
  openDrawer('另建时间表', '<form id="plan-form"><label class="field">时间表名称<input name="name" required maxlength="32" placeholder="例如：秋季学期"></label><label class="field">第 1 周周一<input type="date" name="startDate" value="' + current().startDate + '" required></label><p class="hint">新时间表从空白开始；演示中的修改刷新后重置。</p><div id="form-error" class="error" role="alert"></div><div class="form-actions"><button type="submit" class="primary">创建时间表</button></div></form>');
}
function renderSlotRows() {
  $('slot-list').innerHTML = timelineDraft.map((slot, i) => '<div class="slot"><label>第 ' + (i + 1) + ' 段</label>' +
    timeControl(slot[0], '第' + (i + 1) + '段开始时间','data-start') + timeControl(slot[1], '第' + (i + 1) + '段结束时间','data-end') +
    '<div class="slot-actions"><button type="button" data-insert-slot="' + i + '">＋ 在下方插入</button><button type="button" data-delete-slot="' + i + '"' + (timelineDraft.length === 1 ? ' disabled' : '') + '>删除此段</button></div></div>').join('');
}
function readSlotDraft() { timelineDraft = Array.from($('slot-list').querySelectorAll('.slot'), row => [row.querySelector('[data-start]').value, row.querySelector('[data-end]').value]); }
$('timeline').onclick = () => {
  timelineDraft = current().slots.map(slot => [...slot]);
  openDrawer('设置时间轴', '<form id="timeline-form"><p class="hint">输入 08:30 或 0830，也可点时钟选择时间。插入或删除节段不会删除卡片，已有卡片保留其实际起止时间。</p><div id="slot-list"></div><div id="form-error" class="error" role="alert"></div><div class="form-actions"><button type="button" data-cancel class="primary">取消</button><button class="primary" type="submit">保存</button></div></form>');
  renderSlotRows();
};
document.addEventListener('click', event => {
  if (!event.target.closest('.actions')) closeMenus();
  const match = selector => event.target.closest(selector);
  const action = match('[data-action]'); if (action) create(action.dataset.action);
  const course = match('[data-course]'); if (course) details(course.dataset.course);
  const edit = match('[data-edit-card]'); if (edit) editCard(edit.dataset.editCard);
  const remove = match('[data-delete-card]');
  if (remove && confirm('确定删除这张时间卡？')) { current().cards = current().cards.filter(card => card.id !== remove.dataset.deleteCard); renderTable(); settings('cards'); notify('已删除时间卡'); }
  const plan = match('[data-select]'); if (plan) { selected = plan.dataset.select; renderTable(); settings(); }
  const notice = match('[data-notice]'); if (notice) notify(notice.dataset.notice);
  if (match('[data-cancel]')) closeDrawer();
  const imp = match('[data-import]');
  if (imp) openDrawer('导入 · ' + imp.dataset.import, '<h3>' + imp.dataset.import + '</h3><p>此处展示导入入口，演示不会解析或上传资料。</p>' + (imp.dataset.import === 'AI 识别' ? '<label class="field">识别结果<textarea rows="6" placeholder="粘贴 AI 识别结果"></textarea></label>' : '<label class="field">选择本地文件<input type="file" accept="' + (imp.dataset.import === 'PDF 文件' ? '.pdf' : '.html,.htm') + '"></label>'));
  const insert = match('[data-insert-slot]'), removeSlot = match('[data-delete-slot]');
  if (insert || removeSlot) {
    readSlotDraft(); const index = Number(insert ? insert.dataset.insertSlot : removeSlot.dataset.deleteSlot);
    if (insert) {
      let start = '', end = '';
      try { const a = M.minutes(timelineDraft[index][1]), next = timelineDraft[index + 1]; const b = Math.min(a + 45, next ? M.minutes(next[0]) : 1439); if (b > a) { start = M.clock(a); end = M.clock(b); } } catch {}
      timelineDraft.splice(index + 1, 0, [start,end]);
    } else if (timelineDraft.length > 1) timelineDraft.splice(index,1);
    renderSlotRows(); if (insert) $('slot-list').querySelectorAll('.slot')[index + 1].querySelector('[data-start]').focus();
  }
  const picker = match('.time-picker');
  if (picker) {
    const control = picker.closest('.time-control'), input = control.querySelector('input[type=text]'), native = control.querySelector('input[type=time]');
    try { native.value = M.normalizeTime(input.value); } catch { native.value = '08:00'; }
    try { if (native.showPicker) native.showPicker(); else { input.focus(); input.select(); } } catch { input.focus(); input.select(); }
  }
});
document.addEventListener('keydown', event => { if (event.key === 'Escape') closeMenus(); });
$('panel').addEventListener('change', event => {
  if (event.target.matches('.native-time') && event.target.value) event.target.closest('.time-control').querySelector('input[type=text]').value = event.target.value;
});
$('panel').addEventListener('focusout', event => {
  if (event.target.matches('.time-control input[type=text]')) { try { event.target.value = M.normalizeTime(event.target.value); } catch {} }
});
$('panel').addEventListener('submit', event => {
  event.preventDefault(); const form = event.target, values = new FormData(form);
  try {
    if (form.id === 'card-form') {
      const id = form.dataset.id || 'card-' + crypto.randomUUID();
      const card = { id, name: String(values.get('name')).trim(), type: String(values.get('type')), day: Number(values.get('day')), start: M.normalizeTime(values.get('start')), end: M.normalizeTime(values.get('end')), weeks: M.parseWeeks(values.get('weeks')), place: String(values.get('place')).trim(), teacher: String(values.get('teacher')).trim(), notes: String(values.get('notes')).trim(), color: String(values.get('color')), display: { place: values.has('showPlace'), teacher: values.has('showTeacher'), weeks: values.has('showWeeks'), time: values.has('showTime') } };
      if (!card.name) throw new Error('请填写名称');
      if (M.minutes(card.start) >= M.minutes(card.end)) throw new Error('结束时间需晚于开始时间');
      const collision = current().cards.find(other => other.id !== id && M.overlap(card,other) && card.weeks.some(w => other.weeks.includes(w)));
      if (collision) throw new Error('与“' + collision.name + '”在相同周次发生时间冲突，请调整时间或周次');
      const index = current().cards.findIndex(other => other.id === id);
      if (index >= 0) current().cards[index] = card; else current().cards.push(card);
    }
    if (form.id === 'plan-form') {
      const name = String(values.get('name')).trim(), date = String(values.get('startDate'));
      if (!name) throw new Error('请填写时间表名称');
      if (new Date(date + 'T12:00:00').getDay() !== 1) throw new Error('请选择第 1 周的周一日期');
      const plan = { id: 'plan-' + crypto.randomUUID(), name, startDate: date, cards: [], slots: current().slots.map(slot => [...slot]) };
      plans.push(plan); selected = plan.id; week = 1;
    }
    if (form.id === 'timeline-form') {
      readSlotDraft(); const normalized = timelineDraft.map(slot => slot.map(M.normalizeTime));
      M.validateSlots(normalized); current().slots = normalized;
    }
    setWeek(week); $('drawer').close(); notify('已保存到当前演示');
  } catch (error) {
    $('form-error').textContent = error.message;
    $('form-error').scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }
});
icons(); setWeek(2);
