const SCHEMA = 'mindstellar.timetable.v1';
const MAX_PERIOD = 20;
const MAX_WEEK = 52;

function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isTimestamp(value) {
  return typeof value === 'string' && value.trim() !== '' && Number.isFinite(Date.parse(value));
}

function isDateOnly(value) {
  return typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function stableId(prefix, parts) {
  let hash = 2166136261;
  const input = parts.map(part => String(part ?? '')).join('|');
  for (let index = 0; index < input.length; index += 1) {
    hash ^= input.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return prefix + '-' + (hash >>> 0).toString(36);
}

function uniqueSortedNumbers(values) {
  return [...new Set(values)].sort((a, b) => a - b);
}

function normalizeSemester(input, now) {
  const semester = isObject(input) ? input : {};
  const id = typeof semester.id === 'string' && semester.id.trim()
    ? semester.id.trim()
    : stableId('semester', [semester.name, semester.startDate, semester.endDate]);
  const createdAt = semester.createdAt || now;
  return {
    id,
    name: String(semester.name || '').trim(),
    startDate: String(semester.startDate || ''),
    endDate: String(semester.endDate || ''),
    createdAt,
    updatedAt: semester.updatedAt || createdAt,
  };
}

function normalizeCourse(input, semesterId, now, index) {
  const course = isObject(input) ? input : {};
  const weeks = Array.isArray(course.weeks)
    ? uniqueSortedNumbers(course.weeks.map(Number).filter(Number.isFinite))
    : [];
  const courseName = String(course.courseName || '').trim();
  const weekday = Number(course.weekday);
  const startPeriod = Number(course.startPeriod);
  const endPeriod = Number(course.endPeriod);
  const id = typeof course.id === 'string' && course.id.trim()
    ? course.id.trim()
    : stableId('course', [
      semesterId,
      courseName,
      weekday,
      startPeriod,
      endPeriod,
      weeks.join(','),
      index,
    ]);
  const createdAt = course.createdAt || now;
  return {
    id,
    semesterId,
    courseName,
    teacher: String(course.teacher || '').trim(),
    location: String(course.location || '').trim(),
    weekday,
    startPeriod,
    endPeriod,
    startTime: String(course.startTime || '').trim(),
    endTime: String(course.endTime || '').trim(),
    weeks,
    weekType: ['all', 'odd', 'even'].includes(course.weekType) ? course.weekType : 'all',
    className: String(course.className || '').trim(),
    note: String(course.note || '').trim(),
    createdAt,
    updatedAt: course.updatedAt || createdAt,
  };
}

function validationFailure(reason) {
  return { valid: false, reason, timetable: undefined };
}

function validateNormalized(timetable) {
  if (!isObject(timetable) || timetable.schema !== SCHEMA) {
    return validationFailure('schema 必须为 mindstellar.timetable.v1');
  }
  const semester = timetable.semester;
  if (!isObject(semester) || !semester.id || !semester.name) {
    return validationFailure('学期必须包含 id 和名称');
  }
  if (semester.startDate && !isDateOnly(semester.startDate)) {
    return validationFailure('学期开始日期格式无效');
  }
  if (semester.endDate && !isDateOnly(semester.endDate)) {
    return validationFailure('学期结束日期格式无效');
  }
  if (semester.startDate && semester.endDate && semester.startDate > semester.endDate) {
    return validationFailure('学期开始日期不能晚于结束日期');
  }
  if (!isTimestamp(semester.createdAt) || !isTimestamp(semester.updatedAt)) {
    return validationFailure('学期缺少有效的 createdAt 或 updatedAt');
  }
  if (!Array.isArray(timetable.courses)) {
    return validationFailure('courses 必须是数组');
  }
  for (let index = 0; index < timetable.courses.length; index += 1) {
    const course = timetable.courses[index];
    if (!isObject(course) || !course.id || !course.courseName) {
      return validationFailure('第 ' + (index + 1) + ' 条课程缺少 id 或课程名称');
    }
    if (!Number.isInteger(course.weekday) || course.weekday < 1 || course.weekday > 7) {
      return validationFailure('第 ' + (index + 1) + ' 条课程的星期必须是 1-7');
    }
    if (!Number.isInteger(course.startPeriod) || !Number.isInteger(course.endPeriod)
      || course.startPeriod < 1 || course.endPeriod < 1
      || course.startPeriod > MAX_PERIOD || course.endPeriod > MAX_PERIOD
      || course.startPeriod > course.endPeriod) {
      return validationFailure('第 ' + (index + 1) + ' 条课程的节次范围无效');
    }
    if (!Array.isArray(course.weeks) || course.weeks.length === 0
      || course.weeks.some(week => !Number.isInteger(week) || week < 1 || week > MAX_WEEK)) {
      return validationFailure('第 ' + (index + 1) + ' 条课程的周次必须为 1-52 的非空整数数组');
    }
    if (!isTimestamp(course.createdAt) || !isTimestamp(course.updatedAt)) {
      return validationFailure('第 ' + (index + 1) + ' 条课程缺少有效的 createdAt 或 updatedAt');
    }
  }
  return { valid: true, reason: '', timetable };
}

export function normalizeTimetable(value, now = new Date().toISOString()) {
  if (!isObject(value) || value.schema !== SCHEMA) {
    throw new Error('schema 必须为 mindstellar.timetable.v1');
  }
  const semester = normalizeSemester(value.semester, now);
  const courses = Array.isArray(value.courses)
    ? value.courses.map((course, index) => normalizeCourse(course, semester.id, now, index))
    : [];
  const result = { schema: SCHEMA, semester, courses };
  const validation = validateNormalized(result);
  if (!validation.valid) throw new Error(validation.reason);
  return clone(result);
}

export function validateTimetable(value) {
  if (!isObject(value)) return validationFailure('课表数据必须是对象');
  try {
    const normalized = normalizeTimetable(value);
    return validateNormalized(normalized);
  } catch (error) {
    return validationFailure(error instanceof Error ? error.message : String(error));
  }
}

export function parseAIJson(text, now = new Date().toISOString()) {
  if (typeof text !== 'string' || !text.trim()) {
    throw new Error('AI 文件为空，请导出严格 JSON');
  }
  const source = text.trim();
  const fenced = source.match(/^(`{3}|~{3})[ \t]*(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n\1$/i);
  const json = fenced ? fenced[2].trim() : source;
  let value;
  try {
    value = JSON.parse(json);
  } catch {
    throw new Error('AI 数据不是有效 JSON，请删除自然语言说明后重试');
  }
  const validation = validateTimetable(value);
  if (!validation.valid) throw new Error('AI 课表校验失败：' + validation.reason);
  return normalizeTimetable(validation.timetable, now);
}

export function detectTimetableConflicts(courses) {
  if (!Array.isArray(courses)) return [];
  const conflicts = [];
  for (let leftIndex = 0; leftIndex < courses.length; leftIndex += 1) {
    const left = courses[leftIndex];
    for (let rightIndex = leftIndex + 1; rightIndex < courses.length; rightIndex += 1) {
      const right = courses[rightIndex];
      if (!left || !right || left.weekday !== right.weekday) continue;
      const start = Math.max(Number(left.startPeriod), Number(right.startPeriod));
      const end = Math.min(Number(left.endPeriod), Number(right.endPeriod));
      if (!Number.isInteger(start) || !Number.isInteger(end) || start > end) continue;
      const rightWeeks = new Set(Array.isArray(right.weeks) ? right.weeks : []);
      const overlapWeeks = uniqueSortedNumbers(
        (Array.isArray(left.weeks) ? left.weeks : []).filter(week => rightWeeks.has(week)),
      );
      if (!overlapWeeks.length) continue;
      conflicts.push({
        courseIds: [left.id || String(leftIndex), right.id || String(rightIndex)],
        semesterId: left.semesterId || right.semesterId || null,
        weekday: left.weekday,
        periodRange: [start, end],
        overlapWeeks,
      });
    }
  }
  return conflicts;
}

export { SCHEMA };
