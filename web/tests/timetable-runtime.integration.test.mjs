import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const runtimePath = path.resolve(testDirectory, '../scripts/timetable-management-runtime.js');

function createDocument(host) {
  const nodes = new Map([['page-timetable', host]]);
  return {
    readyState: 'complete',
    head: { appendChild(node) { nodes.set(node.id, node); } },
    body: { appendChild(node) { nodes.set(node.id, node); } },
    addEventListener() {},
    createElement() { return { id: '', textContent: '', setAttribute() {}, addEventListener() {} }; },
    getElementById(id) { return nodes.get(id) || null; },
    querySelectorAll() { return []; },
  };
}

test('standalone timetable runtime replaces the loading fallback with a clamped plan view', () => {
  const source = fs.readFileSync(runtimePath, 'utf8');
  const host = { dataset: {}, innerHTML: 'loading fallback', addEventListener() {} };
  const state = {
    timetable: {
      currentWeek: 9,
      selectedPlanId: 'plan-verification',
      plans: [{ id: 'plan-verification', name: 'Verification Plan', template: 'study', weekCount: 3, timeline: [], cards: [] }],
    },
  };
  const context = {
    document: createDocument(host),
    queueMicrotask(callback) { callback(); },
    window: { __mindstellarPageBridge: { getState: () => state, save() {} } },
  };

  vm.runInNewContext(source, context, { filename: runtimePath });

  assert.match(host.innerHTML, /Verification Plan/);
  assert.match(host.innerHTML, /value="3"[^>]*data-v2-week-progress/);
  assert.equal(typeof context.window.MindStellarModules.createTimetableImporter, 'function');
  assert.equal(typeof context.window.MindStellarModules.applyTimetableImport, 'function');
});
