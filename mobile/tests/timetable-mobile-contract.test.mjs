import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeState,
  stateToRows,
  rowsToState,
} from '../src/state-codec.mjs';

const NOW = '2026-09-07T00:00:00.000Z';

const semester = {
  id: 'semester-2026-2027-1',
  name: '2026-2027 学年第 1 学期',
  startDate: '2026-09-01',
  endDate: '2027-01-15',
  createdAt: NOW,
  updatedAt: NOW,
};

const course = {
  id: 'course-physics-1',
  semesterId: semester.id,
  courseName: '大学物理',
  weekday: 1,
  startPeriod: 1,
  endPeriod: 2,
  weeks: [1, 2, 3],
  createdAt: NOW,
  updatedAt: NOW,
};

test('mobile SQLite rows preserve timetable semester and course records', () => {
  const input = normalizeState({
    timetable: {
      selectedSemesterId: semester.id,
      semesters: [semester],
      courses: [course],
    },
  }, { timetable: { selectedSemesterId: null, semesters: [], courses: [] } }, NOW);

  const rows = stateToRows(input, NOW);
  const timetableRows = rows.entities.filter(row => row.collection.startsWith('timetable'));

  assert.deepEqual(timetableRows.map(row => row.collection), [
    'timetableSemesters',
    'timetableCourses',
  ]);
  assert.equal(timetableRows[0].id, semester.id);
  assert.equal(timetableRows[1].id, course.id);
  assert.equal(timetableRows[1].createdAt, NOW);
  assert.equal(timetableRows[1].updatedAt, NOW);

  const restored = rowsToState(rows, {
    timetable: { selectedSemesterId: null, semesters: [], courses: [] },
  }, NOW);

  assert.equal(restored.timetable.selectedSemesterId, semester.id);
  assert.deepEqual(restored.timetable.semesters.map(item => item.id), [semester.id]);
  assert.equal(restored.timetable.courses[0].courseName, '大学物理');
  assert.equal(restored.timetable.courses[0].createdAt, NOW);
  assert.equal(restored.timetable.courses[0].updatedAt, NOW);
});

test('normalizing legacy mobile state adds an empty timetable without dropping existing data', () => {
  const result = normalizeState({
    tasks: [{ id: 'task-1', title: '保留旧任务' }],
  }, {
    tasks: [],
    timetable: { selectedSemesterId: null, semesters: [], courses: [] },
  }, NOW);

  assert.equal(result.tasks[0].title, '保留旧任务');
  assert.deepEqual(result.timetable, {
    selectedSemesterId: null,
    selectedPlanId: null,
    currentWeek: 1,
    semesters: [],
    courses: [],
    plans: [],
  });
});

test('mobile SQLite rows preserve editable timetable plans and their selected state', () => {
  const input = normalizeState({
    timetable: {
      selectedPlanId: 'plan-autumn',
      currentWeek: 3,
      plans: [{
        id: 'plan-autumn', name: '秋季学习计划', template: 'study',
        timelineMode: 'clock', cards: [{ id: 'card-1', type: 'course', title: '离散数学' }],
      }],
    },
  }, { timetable: { selectedSemesterId: null, semesters: [], courses: [] } }, NOW);

  const rows = stateToRows(input, NOW);
  assert.ok(rows.entities.some(row => row.collection === 'timetablePlans' && row.id === 'plan-autumn'));

  const restored = rowsToState(rows, { timetable: { selectedSemesterId: null, semesters: [], courses: [] } }, NOW);
  assert.equal(restored.timetable.selectedPlanId, 'plan-autumn');
  assert.equal(restored.timetable.currentWeek, 3);
  assert.equal(restored.timetable.plans[0].cards[0].title, '离散数学');
});
