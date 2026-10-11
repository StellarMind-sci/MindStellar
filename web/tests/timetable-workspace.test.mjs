import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampSelectedWeek,
  createPlan,
  getCardFieldGroups,
  movePlan,
  normalizeWeekRule,
  normalizeWorkspace,
} from '../modules/timetable-workspace.mjs';

const NOW = '2026-09-11T00:00:00.000Z';

test('normalizes an editable plan without changing legacy course records', () => {
  const source = {
    selectedSemesterId: 'legacy-1',
    semesters: [{ id: 'legacy-1', name: '旧学期', startDate: '2026-09-01' }],
    courses: [{ id: 'course-1', semesterId: 'legacy-1', courseName: '离散数学' }],
    plans: [{ id: 'plan-1', name: '学习计划', template: 'study', cards: [] }],
    selectedPlanId: 'plan-1',
  };

  const workspace = normalizeWorkspace(source, NOW);
  assert.equal(workspace.selectedPlanId, 'plan-1');
  assert.equal(workspace.plans[0].timelineMode, 'clock');
  assert.deepEqual(workspace.courses, source.courses);
  assert.deepEqual(workspace.semesters, source.semesters);
});

test('keeps course-only fields out of a general time card editor', () => {
  const courseNames = getCardFieldGroups('course').flatMap(group => group.fields).map(field => field.id);
  const generalNames = getCardFieldGroups('general').flatMap(group => group.fields).map(field => field.id);

  assert.ok(courseNames.includes('teacher'));
  assert.ok(courseNames.includes('teachingWeeks'));
  assert.ok(generalNames.includes('participants'));
  assert.equal(generalNames.includes('teacher'), false);
  assert.equal(generalNames.includes('teachingWeeks'), false);
});

test('changing card type preserves hidden course data for a reversible edit', () => {
  const course = createPlan({cards:[{type:'course',teacher:'王老师',className:'计科1班'}]}).cards[0];
  const general = createPlan({cards:[{...course,type:'general'}]}).cards[0];
  const restored = createPlan({cards:[{...general,type:'course'}]}).cards[0];
  assert.equal(restored.teacher,'王老师');
  assert.equal(restored.className,'计科1班');
});

test('builds a selectable odd-week rule and keeps plan ordering explicit', () => {
  const rule = normalizeWeekRule({ mode: 'odd', weeks: [2, 3, 99] }, 8);
  assert.deepEqual(rule.weeks, [1, 3, 5, 7]);

  const first = createPlan({ id: 'plan-a', name: 'A' }, NOW);
  const second = createPlan({ id: 'plan-b', name: 'B' }, NOW);
  const workspace = normalizeWorkspace({ plans: [first, second], selectedPlanId: 'plan-a' }, NOW);
  assert.deepEqual(movePlan(workspace, 'plan-b', 0).plans.map(plan => plan.id), ['plan-b', 'plan-a']);
});

test('copies legacy semester courses into an editable study plan without altering the source', async () => {
  const { copyLegacySemesterToPlan } = await import('../modules/timetable-workspace.mjs');
  const legacy = {
    semesters: [{ id: 'semester-a', name: '2026 秋季', startDate: '2026-09-01', endDate: '2027-01-15' }],
    courses: [{ id: 'course-a', semesterId: 'semester-a', courseName: '离散数学', teacher: '王老师', location: '逸夫楼 201', className: '计科 1 班', weekday: 3, startTime: '08:00', endTime: '09:40', weeks: [1, 3, 5] }],
  };
  const copied = copyLegacySemesterToPlan(legacy, 'semester-a', NOW);
  assert.equal(copied.name, '2026 秋季');
  assert.equal(copied.cards[0].type, 'course');
  assert.equal(copied.cards[0].teacher, '王老师');
  assert.deepEqual(copied.cards[0].weekRule.weeks, [1, 3, 5]);
  assert.deepEqual(legacy.courses[0].weeks, [1, 3, 5]);
});
test('clamps selected week for every range control entry', () => {
  assert.equal(clampSelectedWeek(-1, 20), 1);
  assert.equal(clampSelectedWeek(26, 20), 20);
  assert.equal(clampSelectedWeek(6.9, 20), 6);
});
