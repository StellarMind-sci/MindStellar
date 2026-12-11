# Knowledge File Editing Implementation Plan

> Required execution: native integration with independent modules delegated under dispatching-parallel-agents. User explicitly requests sustained autonomous completion.

**Goal:** Deliver every numbered item in the paired design and verify real interaction.
**Architecture:** Isolate tree, editor and proposal modules behind callbacks. Root workspace owns documents, saving, rendering and layout.
**Tech Stack:** existing browser ES modules, IndexedDB, local runtime, Chrome CDP tests.
**Spec:** ../specs/2026-10-18-knowledge-file-editing-design.md

## Constraints and review focus
Preserve dirty working tree; no git publication. Use existing theme/SVG; accessible controls. Cover nested directory cycles, stale revision, format-selection boundaries, malicious links and cross-document async races.

## Tasks
- [x] File tree module: migration, nested order, menus, batch operations, favorites; tests for cycle prevention, reload persistence, deletion confirmation. Agent owns new tree module/css/test only; root integrates callbacks.
- [x] Editor module: rich source edit, preview, history, formatting, links/media; tests selection conversion and raw-source preservation. Agent owns new editor module/css/test and formats inline renderer only; root integrates.
- [x] AI proposals: proposal repository and tool semantics; annotations rendering/export; tests original content unchanged before user save, stale suggestions refused, markdown safe. Agent owns library/tools/markup and new proposal modules/tests; root integrates UI.
- [x] Root: reproduce save stall, repair async/version flow; integrate above contracts, search UI, dock/resize, SVG logo. Tests user gestures, saving and reopening, dialog cancellation, layout persistence.
- [x] Rebuild bundled runtime if service imports change. Run relevant unit and real Chrome tests then integrated regression. Inspect desktop/narrow/dark screenshots. Independent review and numbered acceptance record.

Acceptance: ../../knowledge-file-editing-acceptance-2026-10-18.md. Known unrelated launcher palette assertion remains documented.
