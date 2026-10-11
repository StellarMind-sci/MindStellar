import test from 'node:test';
import assert from 'node:assert/strict';
import { applyTimetableImport } from '../modules/import-policy.mjs';

const NOW = '2026-09-06T00:00:00.000Z';

const existingSemester = {
  id: 'semester-current',
  name: '当前学期',
  startDate: '2026-09-01',
  endDate: '2027-01-15',
  createdAt: NOW,
  updatedAt: NOW,
};

const existingCourse = {
  semesterId: 'semester-current',
  id: 'course-old',
  courseName: '旧课程',
  weekday: 1,
  startPeriod: 1,
  endPeriod: 2,
  weeks: [1],
  createdAt: NOW,
  updatedAt: NOW,
};

const incoming = {
  schema: 'mindstellar.timetable.v1',
  semester: {
    id: 'semester-current',
    name: '当前学期',
    startDate: '2026-09-01',
    endDate: '2027-01-15',
    createdAt: NOW,
    updatedAt: NOW,
  },
  courses: [{
    id: 'course-new',
    courseName: '新课程',
    weekday: 2,
    startPeriod: 3,
    endPeriod: 4,
    weeks: [1],
    createdAt: NOW,
    updatedAt: NOW,
  }],
};

function state() {
  return {
    timetable: {
      selectedSemesterId: 'semester-current',
      semesters: [existingSemester],
      courses: [existingCourse],
    },
  };
}

test('append import keeps existing courses and adds incoming rows', () => {
  const result = applyTimetableImport(state(), incoming, 'append', NOW);

  assert.equal(result.timetable.courses.length, 2);
  assert.deepEqual(result.timetable.courses.map(course => course.id), ['course-old', 'course-new']);
});

test('replace-semester import replaces only the selected semester rows', () => {
  const original = state();
  original.timetable.semesters.push({
    ...existingSemester,
    id: 'semester-other',
    name: '其他学期',
  });
  original.timetable.courses.push({
    ...existingCourse,
    id: 'course-other',
    semesterId: 'semester-other',
    weekday: 3,
  });

  const result = applyTimetableImport(original, incoming, 'replace-semester', NOW);

  assert.deepEqual(result.timetable.courses.map(course => course.id), ['course-new', 'course-other']);
  assert.equal(result.timetable.semesters.length, 2);
});

test('cancel import returns the original state untouched', () => {
  const original = state();
  const result = applyTimetableImport(original, incoming, 'cancel', NOW);

  assert.strictEqual(result, original);
  assert.deepEqual(original.timetable.courses.map(course => course.id), ['course-old']);
});

test('invalid import mode is rejected before writing state', () => {
  assert.throws(() => applyTimetableImport(state(), incoming, 'overwrite-all', NOW), /导入模式|mode/i);
});
