import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createTimetableImporter,
  parseHtmlTimetable,
} from '../modules/timetable-importers.mjs';
import { extractPdfText, parsePdfTimetableText } from '../modules/pdf-timetable-adapter.mjs';

const NOW = '2026-09-06T00:00:00.000Z';

const html = '<table data-semester-name="2026-2027 学年第 1 学期">'
  + '<tbody>'
  + '<tr data-weekday="1" data-start-period="1" data-end-period="2" data-weeks="1-5">'
  + '<td data-field="courseName">大学物理</td>'
  + '<td data-field="teacher">张老师</td>'
  + '<td data-field="location">教学楼 A203</td>'
  + '</tr>'
  + '<tr data-weekday="3" data-start-period="3" data-end-period="4" data-weeks="2,4,6">'
  + '<td data-field="courseName">高等数学</td>'
  + '</tr>'
  + '</tbody></table>';

test('parseHtmlTimetable normalizes copied table rows into standard courses', () => {
  const timetable = parseHtmlTimetable(html, NOW);

  assert.equal(timetable.schema, 'mindstellar.timetable.v1');
  assert.equal(timetable.semester.name, '2026-2027 学年第 1 学期');
  assert.equal(timetable.courses.length, 2);
  assert.equal(timetable.courses[0].courseName, '大学物理');
  assert.equal(timetable.courses[0].teacher, '张老师');
  assert.deepEqual(timetable.courses[1].weeks, [2, 4, 6]);
});

test('parseHtmlTimetable maps copied Chinese table headers into standard courses', () => {
  const copiedTable = '<table><tr><th>课程名称</th><th>星期</th><th>节次</th><th>周次</th><th>教师</th><th>地点</th><th>班级</th></tr>'
    + '<tr><td>离散数学</td><td>周二</td><td>第3-4节</td><td>第1-8周</td><td>王老师</td><td>明德楼 201</td><td>计算机 1 班</td></tr></table>';

  const timetable = parseHtmlTimetable(copiedTable, NOW);

  assert.equal(timetable.courses.length, 1);
  assert.equal(timetable.courses[0].courseName, '离散数学');
  assert.equal(timetable.courses[0].weekday, 2);
  assert.equal(timetable.courses[0].startPeriod, 3);
  assert.equal(timetable.courses[0].endPeriod, 4);
  assert.deepEqual(timetable.courses[0].weeks, [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(timetable.courses[0].teacher, '王老师');
  assert.equal(timetable.courses[0].location, '明德楼 201');
  assert.equal(timetable.courses[0].className, '计算机 1 班');
});

test('parsePdfTimetableText parses text PDF lines into standard courses', () => {
  const text = [
    '学期：2026-2027 学年第 1 学期',
    '周一 第1-2节 大学物理 | 张老师 | 教学楼 A203 | 第1-5周',
    '周三 第3-4节 高等数学 | 李老师 | 教学楼 B101 | 第2,4,6周',
  ].join('\n');

  const timetable = parsePdfTimetableText(text, NOW);

  assert.equal(timetable.courses.length, 2);
  assert.equal(timetable.courses[0].weekday, 1);
  assert.equal(timetable.courses[0].startPeriod, 1);
  assert.equal(timetable.courses[0].endPeriod, 2);
  assert.deepEqual(timetable.courses[1].weeks, [2, 4, 6]);
});

test('parsePdfTimetableText splits merged PDF text into separate course rows', () => {
  const text = '学期：2026-2027-1 学生：向逸飞 ' +
    '周一 第1-2节 高等数学 | 张老师 | 教学楼A | 第1-16周 ' +
    '周二 第3-4节 英语 | 李老师 | 教学楼B | 第1-16周';

  const timetable = parsePdfTimetableText(text, NOW);

  assert.equal(timetable.semester.name, '2026-2027-1');
  assert.equal(timetable.courses.length, 2);
  assert.equal(timetable.courses[0].courseName, '高等数学');
  assert.equal(timetable.courses[1].weekday, 2);
});

test('extractPdfText preserves PDF.js line boundaries', async () => {
  const text = await extractPdfText({ arrayBuffer: async () => new Uint8Array([1]) }, {
    getDocument: () => ({ promise: Promise.resolve({
      numPages: 1,
      getPage: async () => ({ getTextContent: async () => ({ items: [
        { str: '周一 第1-2节 高等数学', hasEOL: true },
        { str: '| 张老师 | 第1-16周', hasEOL: true },
      ] }) }),
    }) }),
  });

  assert.equal(text, '周一 第1-2节 高等数学\n| 张老师 | 第1-16周');
});

test('createTimetableImporter returns validated AI data and source-specific errors', () => {
  const importer = createTimetableImporter();
  const valid = importer.fromAI(JSON.stringify({
    schema: 'mindstellar.timetable.v1',
    semester: { name: '当前学期' },
    courses: [{
      courseName: '英语',
      weekday: 2,
      startPeriod: 1,
      endPeriod: 2,
      weeks: [1],
    }],
  }), NOW);

  assert.equal(valid.ok, true);
  assert.equal(valid.source, 'ai');
  assert.equal(valid.timetable.courses[0].courseName, '英语');

  const invalid = importer.fromAI('{ not json }', NOW);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.source, 'ai');
  assert.match(invalid.error, /JSON|数据/i);
});

test('createTimetableImporter reports PDF OCR boundary without overwriting data', () => {
  const importer = createTimetableImporter({
    parsePdf: () => {
      throw new Error('扫描 PDF 暂需 OCR，请使用文字型 PDF');
    },
  });

  const result = importer.fromPdf({ name: 'scan.pdf' }, NOW);

  assert.deepEqual(result, {
    ok: false,
    source: 'pdf',
    error: '扫描 PDF 暂需 OCR，请使用文字型 PDF',
  });
});
test('createTimetableImporter converts rejected PDF workers into a finite source error', async () => {
  const importer = createTimetableImporter({
    parsePdf: () => Promise.reject(new Error('PDF.js worker failed')),
  });

  assert.deepEqual(await importer.fromPdf({}, NOW), {
    ok: false,
    source: 'pdf',
    error: 'PDF.js worker failed',
  });
});