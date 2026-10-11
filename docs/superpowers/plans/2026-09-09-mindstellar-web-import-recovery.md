# MindStellar Web Import Recovery Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Make Web timetable import reliably parse HTML, text-PDF, and AI JSON through one preview-and-confirm flow, with clear recovery guidance when direct-file or URL security restrictions apply.

**Architecture:** Preserve `mindstellar.timetable.v1`, pure parser modules, conflict preview, and import policy. Add a guarded browser bridge so handlers never enter a perpetual loading state, broaden legitimate copied-HTML and fenced-JSON inputs, and make `http://127.0.0.1` the supported PDF.js runtime.

**Tech Stack:** Vanilla HTML/JavaScript, ES modules, PDF.js 4.10.38, Node built-in test runner.

**Spec:** `docs/superpowers/specs/2026-09-06-mindstellar-web-redesign-timetable-design.md`

## Global Constraints

- Modify only `web/` and this plan; do not modify `mobile/`, Capacitor, SQLite, or Android files.
- Successful data is normalized to `mindstellar.timetable.v1` and saved only after existing preview confirmation.
- URL fetching uses no credential workaround; CORS/login failures retain copy-table and HTML-upload fallbacks.
- Text PDFs use PDF.js; scanned/unreadable PDFs finish with OCR/AI recovery guidance.
- `file://` must never leave an import action in a perpetual loading state.

---

### Task 1: Guard the browser import runtime

**Files:**

- Modify: `web/知星MindStellar-v1.0.html`
- Create: `web/tests/import-runtime-contract.test.mjs`

**Interfaces:**

- `v1GetTimetableImporter()` returns `{ ok: true, importer }` or `{ ok: false, error }`.
- `v1GetTimetableImportDependencies()` returns modules only when the importer, conflict detector, and import policy are callable.
- HTML, URL, PDF, AI, preview, and confirm handlers call the guards before dereferencing the module bridge.

- [x] **Step 1: Write failing guard tests.**

~~~
test('guards file-protocol imports before a loading status is shown', () => {
  assert.match(html, /function v1GetTimetableImporter\(\)/);
  assert.match(html, /请通过本地服务器打开网页端/);
});
~~~

- [x] **Step 2: Run `node --test web/tests/import-runtime-contract.test.mjs`; verify it fails because the guard is absent.**

- [x] **Step 3: Add the minimal guard and use it in every import handler.**

~~~
function v1GetTimetableImporter() {
  const factory = v1Modules().createTimetableImporter;
  if (typeof factory === 'function') return { ok: true, importer: factory() };
  return { ok: false, error: '课表导入组件未加载。请通过本地服务器打开网页端。' };
}
~~~

Show the same recovery message in the dialog when `location.protocol === 'file:'`. Do not clear input or modify timetable state.

- [x] **Step 4: Run the focused runtime test; verify PASS.**

### Task 2: Normalize real HTML and AI inputs

**Files:**

- Modify: `web/modules/timetable-importers.mjs`
- Modify: `web/modules/timetable-codec.mjs`
- Modify: `web/tests/timetable-importers.test.mjs`
- Modify: `web/tests/timetable-codec.test.mjs`

**Interfaces:**

- `parseHtmlTimetable(html, now)` accepts explicit fields and copied table rows with Chinese headers.
- `parseAIJson(text)` accepts exactly one raw JSON document or one fenced JSON document, then validates the existing schema.
- Ambiguous/malformed input returns a structured source error and produces no timetable.

- [x] **Step 1: Write failing tests.**

~~~
test('parses copied Chinese table headers', () => {
  const value = parseHtmlTimetable('<table><tr><th>课程名称</th><th>星期</th><th>节次</th><th>周次</th></tr><tr><td>离散数学</td><td>周二</td><td>第3-4节</td><td>第1-8周</td></tr></table>', NOW);
  assert.equal(value.courses[0].courseName, '离散数学');
});

test('accepts one fenced AI JSON document', () => {
  assert.equal(parseAIJson('~~~json\n' + validJson + '\n~~~').schema, 'mindstellar.timetable.v1');
});
~~~

- [x] **Step 2: Run `node --test web/tests/timetable-importers.test.mjs web/tests/timetable-codec.test.mjs`; verify both tests fail.**

- [x] **Step 3: Implement narrow normalizers.** Map only the headers `课程名称`, `课程`, `星期`, `节次`, `周次`, `教师`, `地点`, and `班级` into existing fields. Strip one complete leading/trailing `json` or JSON code fence only; reject prose, multiple documents, malformed JSON, and invalid schema.

- [x] **Step 4: Run the focused parser tests; verify PASS.**

### Task 3: Bound PDF and URL failure states

**Files:**

- Modify: `web/modules/pdf-timetable-adapter.mjs`
- Modify: `web/知星MindStellar-v1.0.html`
- Modify: `web/tests/timetable-importers.test.mjs`
- Modify: `web/tests/import-runtime-contract.test.mjs`

**Interfaces:**

- `parsePdfFile(file, now, pdfjs)` resolves a timetable or structured error.
- The PDF handler catches errors and hands `{ ok: false, source: 'pdf', error }` to the shared preview/status code.
- URL fetch failure retains the typed URL and shows copy/upload alternatives.

- [x] **Step 1: Write failing recovery tests.**

~~~
test('returns a finite PDF.js worker error', async () => {
  const importer = createTimetableImporter({ parsePdf: () => Promise.reject(new Error('PDF.js worker failed')) });
  assert.deepEqual(await importer.fromPdf({}), { ok: false, source: 'pdf', error: 'PDF.js worker failed' });
});
~~~

- [x] **Step 2: Run `node --test web/tests/timetable-importers.test.mjs web/tests/import-runtime-contract.test.mjs`; verify the UI-handler assertion fails.**

- [x] **Step 3: Catch PDF.js file, worker, and text failures in `parseTimetablePdfInput`; display source-specific OCR/AI advice through `v1ShowImportPreview`. Keep URL fetch single-attempt and no credential bypass.**

- [x] **Step 4: Run the focused recovery tests; verify PASS.**

### Task 4: Complete Web verification and usage handoff

**Files:**

- Modify: `web/README.md`
- Test: `web/tests/*.test.mjs`

**Interfaces:**

- README documents `python -m http.server 8080 --directory web`, the `127.0.0.1` URL, direct-file behavior, URL fallback, text-PDF/OCR boundary, AI data expectations, and preview confirmation.

- [x] **Step 1: Add the concise runtime and recovery instructions.**

- [x] **Step 2: Run `node --test --test-reporter=dot web/tests/*.test.mjs`; verify every Web test passes.**

- [x] **Step 3: Parse standalone classic scripts.**

~~~
node -e "const fs=require('fs');const html=fs.readFileSync('web\\知星MindStellar-v1.0.html','utf8');const scripts=[...html.matchAll(/<script(?![^>]*type=[^>]*module)[^>]*>([\s\S]*?)<\/script>/gi)].map(match=>match[1]).filter(Boolean);scripts.forEach(script=>new Function(script));console.log(scripts.length);"
~~~

Expected: exit code 0.

- [x] **Step 4: If a Git repository is available, commit only the plan and Web import files with message `fix: recover web timetable import`.**
