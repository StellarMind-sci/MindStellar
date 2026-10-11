import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
const context = vm.createContext({});
const path = new URL('../demos/timetable-demo-model.js', import.meta.url);
if (fs.existsSync(path)) vm.runInContext(fs.readFileSync(path, 'utf8'), context);
const model = context.TimetableDemo;

test('duration controls card geometry including partial slots', () => {
  assert.ok(model, 'Scheduling model is required');
  const short = model.geometry({ start: '08:00', end: '08:30' }, 480);
  const long = model.geometry({ start: '08:15', end: '09:15' }, 480);
  assert.equal(long.height, short.height * 2);
  assert.equal(long.top, short.height / 2);
});
test('only future cards become ghosts and occupied areas stay clear', () => {
  assert.ok(model);
  const card = (id, weeks, start = '08:00', end = '09:00', day = 0) => ({ id, weeks, start, end, day });
  const cards = [card('current', [2]), card('blocked', [3]), card('ended', [1]), card('future', [4, 6], '09:00', '10:00'), card('other-day', [3], '08:00', '09:00', 1)];
  const visible = model.visibleCards(cards, 2);
  assert.equal(visible.map(c => c.id).join(','), 'current,other-day,future');
  assert.equal(visible.find(c => c.id === 'future').nextWeek, 4);
  assert.equal(visible.find(c => c.id === 'future').ghost, true);
  assert.equal(visible.find(c => c.id === 'current').ghost, false);
});
test('nearest ghost wins when future cards overlap each other', () => {
  assert.ok(model);
  const cards = [{ id: 'later', day: 0, start: '08:00', end: '10:00', weeks: [6] }, { id: 'near', day: 0, start: '09:00', end: '11:00', weeks: [3] }];
  assert.equal(model.visibleCards(cards, 2).map(c => c.id).join(','), 'near');
});
test('week and numeric time inputs reject invalid values', () => {
  assert.ok(model);
  assert.equal(model.parseWeeks('1-3,5,7-9').join(','), '1,2,3,5,7,8,9');
  for (const value of ['0,21', '4-2', '', '1x']) assert.throws(() => model.parseWeeks(value));
  assert.equal(model.normalizeTime('830'), '08:30');
  assert.equal(model.normalizeTime('8:05'), '08:05');
  for (const value of ['25:00', '8:99', '']) assert.throws(() => model.normalizeTime(value));
});
test('timeline rejects overlap, reversed times and empty lists', () => {
  assert.ok(model);
  assert.equal(model.validateSlots([['08:00', '08:45'], ['09:00', '09:45']]), true);
  for (const slots of [[['08:00', '09:10'], ['09:00', '09:45']], [['09:00', '08:00']], []]) assert.throws(() => model.validateSlots(slots));
});
test('plans own independent cards and timeline data', () => {
  assert.ok(model);
  const plans = model.createPlans();
  const secondCount = plans[1].cards.length;
  plans[0].cards.push({ id: 'new' });
  plans[0].slots[0][0] = '07:00';
  assert.equal(plans[1].cards.length, secondCount);
  assert.notEqual(plans[1].slots[0][0], '07:00');
  assert.ok(plans[0].cards[0].teacher);
  assert.ok(plans[0].cards[0].display);
});
test('sample cards never overlap within a shared teaching week', () => {
  assert.ok(model);
  for (const plan of model.createPlans()) {
    for (let i = 0; i < plan.cards.length; i++) {
      const card = plan.cards[i];
      const other = plan.cards.slice(i + 1).find(other => model.overlap(card, other) && card.weeks.some(week => other.weeks.includes(week)));
      assert.equal(other, undefined, card.id + ' must remain editable without a pre-existing conflict');
    }
  }
});

test('demo plans are explicitly marked samples with a populated seven-day showcase', () => {
  const plans = model.createPlans();
  assert.ok(plans.every(plan => plan.isSample === true && plan.name.includes('样例')));
  const showcase = plans[0];
  assert.equal(new Set(showcase.cards.map(card => card.day)).size, 7);
  assert.ok(showcase.cards.every(card => card.notes.includes('样例')));
  assert.ok(showcase.cards.some(card => card.type === '通用安排'));
  assert.ok(showcase.cards.some(card => card.weeks.includes(2)));
  assert.ok(showcase.cards.some(card => !card.weeks.includes(2) && card.weeks.some(week => week > 2)));
});

test('recreating samples returns fresh records and never writes formal or persistent state', () => {
  const formal = { timetablePlans: [{ id: 'mine', cards: [] }] };
  context.state = formal;
  context.localStorage = { setItem() { throw Error('samples must remain standalone'); } };
  const one = model.createPlans(); one[0].cards[0].name = '编辑样例';
  one[0].cards[0].weeks.push(20); one[0].cards[0].display.teacher = true;
  const two = model.createPlans();
  assert.notEqual(two[0].cards[0].name, '编辑样例');
  assert.equal(two[0].cards[0].weeks.includes(20), false);
  assert.equal(two[0].cards[0].display.teacher, false);
  assert.equal(formal.timetablePlans[0].id, 'mine');
  assert.equal(formal.timetablePlans[0].cards.length, 0);
});
