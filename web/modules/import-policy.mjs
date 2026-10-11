import { normalizeTimetable, validateTimetable } from './timetable-codec.mjs';

const IMPORT_MODES = new Set(['append', 'replace-semester', 'cancel']);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function createTimetableState(state) {
  const next = clone(state || {});
  if (!next.timetable || typeof next.timetable !== 'object') {
    next.timetable = {};
  }
  if (!Array.isArray(next.timetable.semesters)) next.timetable.semesters = [];
  if (!Array.isArray(next.timetable.courses)) next.timetable.courses = [];
  return next;
}

function addUniqueCourseIds(courses, incoming, now) {
  const ids = new Set(courses.map(course => course.id));
  return incoming.map((course, index) => {
    let id = course.id;
    let suffix = 1;
    while (ids.has(id)) {
      id = course.id + '-import-' + suffix;
      suffix += 1;
    }
    ids.add(id);
    return {
      ...course,
      id,
      updatedAt: now,
      createdAt: course.createdAt || now,
    };
  });
}

export function applyTimetableImport(state, timetable, mode, now = new Date().toISOString()) {
  if (!IMPORT_MODES.has(mode)) {
    throw new Error('不支持的导入模式：' + mode);
  }
  if (mode === 'cancel') return state;

  const validation = validateTimetable(timetable);
  if (!validation.valid) throw new Error('课表导入失败：' + validation.reason);
  const incoming = normalizeTimetable(validation.timetable, now);
  const next = createTimetableState(state);
  const targetId = incoming.semester.id;
  const currentId = next.timetable.selectedSemesterId || targetId;
  const semesterIndex = next.timetable.semesters.findIndex(semester => semester.id === targetId);

  if (semesterIndex === -1) {
    next.timetable.semesters.push(incoming.semester);
  } else if (mode === 'replace-semester') {
    next.timetable.semesters[semesterIndex] = {
      ...next.timetable.semesters[semesterIndex],
      ...incoming.semester,
      createdAt: next.timetable.semesters[semesterIndex].createdAt || incoming.semester.createdAt,
      updatedAt: now,
    };
  }

  if (mode === 'replace-semester') {
    next.timetable.courses = next.timetable.courses.filter(course => {
      const courseSemesterId = course.semesterId || currentId;
      return courseSemesterId !== targetId;
    });
  }

  const prepared = incoming.courses.map(course => ({ ...course, semesterId: targetId }));
  next.timetable.courses = mode === 'append'
    ? next.timetable.courses.concat(addUniqueCourseIds(next.timetable.courses, prepared, now))
    : prepared.concat(next.timetable.courses);
  next.timetable.selectedSemesterId = targetId;
  return next;
}

export { IMPORT_MODES };
