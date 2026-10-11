import test from 'node:test';
import assert from 'node:assert/strict';
import {
  normalizeTimetable,
  validateTimetable,
  parseAIJson,
  detectTimetableConflicts,
} from '../modules/timetable-codec.mjs';

const NOW = '2026-09-06T00:00:00.000Z';

function baseTimetable() {
  return {
    schema: 'mindstellar.timetable.v1',
    semester: {
      name: '2026-2027 学年第 1 学期',
      startDate: '2026-09-01',
      endDate: '2027-01-15',
    },
    courses: [{
      courseName: '大学物理',
      weekday: 1,
      startPeriod: 1,
      endPeriod: 2,
      weeks: [1, 2, 3, 4, 5],
    }],
  };
}

test('normalizeTimetable completes row ids and timestamps without mutating input', () => {
  const input = baseTimetable();
  const result = normalizeTimetable(input, NOW);

  assert.equal(result.schema, 'mindstellar.timetable.v1');
  assert.ok(result.semester.id);
  assert.equal(result.semester.createdAt, NOW);
  assert.equal(result.semester.updatedAt, NOW);
  assert.ok(result.courses[0].id);
  assert.equal(result.courses[0].createdAt, NOW);
  assert.equal(result.courses[0].updatedAt, NOW);
  assert.equal(input.semester.id, undefined);
  assert.equal(input.courses[0].updatedAt, undefined);
});

test('validateTimetable rejects a weekday outside Monday to Sunday', () => {
  const invalid = baseTimetable();
  invalid.courses[0].weekday = 8;

  const result = validateTimetable(invalid);

  assert.equal(result.valid, false);
  assert.match(result.reason, /星期|weekday/i);
});

test('validateTimetable rejects invalid periods and week numbers', () => {
  const invalid = baseTimetable();
  invalid.courses[0].startPeriod = 0;
  invalid.courses[0].weeks = [0, 53];

  const result = validateTimetable(invalid);

  assert.equal(result.valid, false);
  assert.match(result.reason, /节次|周次|period|week/i);
});

test('parseAIJson accepts only strict timetable JSON', () => {
  const parsed = parseAIJson(JSON.stringify(baseTimetable()), NOW);

  assert.equal(parsed.schema, 'mindstellar.timetable.v1');
  assert.equal(parsed.courses[0].courseName, '大学物理');
});

test('parseAIJson accepts one fenced JSON document', () => {
  const fence = String.fromCharCode(96).repeat(3);
  const text = fence + 'json\n' + JSON.stringify(baseTimetable()) + '\n' + fence;

  assert.equal(parseAIJson(text, NOW).schema, 'mindstellar.timetable.v1');
});

test('parseAIJson rejects natural-language wrappers and multiple documents', () => {
  const fence = String.fromCharCode(96).repeat(3);

  assert.throws(() => parseAIJson('这是课表：\n' + JSON.stringify(baseTimetable()), NOW), /JSON|数据/i);
  assert.throws(() => parseAIJson(fence + 'json\n' + JSON.stringify(baseTimetable()) + '\n' + fence + '\n' + JSON.stringify(baseTimetable()), NOW), /JSON|数据/i);
});

test('detectTimetableConflicts reports overlapping periods only when weeks intersect', () => {
  const courses = [
    {
      id: 'physics',
      courseName: '大学物理',
      weekday: 1,
      startPeriod: 1,
      endPeriod: 2,
      weeks: [1, 2, 3],
    },
    {
      id: 'math',
      courseName: '高等数学',
      weekday: 1,
      startPeriod: 2,
      endPeriod: 3,
      weeks: [3, 4],
    },
    {
      id: 'english',
      courseName: '英语',
      weekday: 1,
      startPeriod: 1,
      endPeriod: 2,
      weeks: [8, 9],
    },
  ];

  const conflicts = detectTimetableConflicts(courses);

  assert.equal(conflicts.length, 1);
  assert.deepEqual(conflicts[0].courseIds, ['physics', 'math']);
  assert.deepEqual(conflicts[0].overlapWeeks, [3]);
  assert.deepEqual(conflicts[0].periodRange, [2, 2]);
});
