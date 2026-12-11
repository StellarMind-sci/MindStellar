# Knowledge workspace backup implementation plan

> **For agentic workers:** Use superpowers:executing-plans inline.

**Goal:** Export and restore knowledge workspace documents, unsaved note drafts, media and immutable AI citations through the formal UI.
**Architecture:** A versioned JSON archive encodes binary files with checksums. Validation and ID remapping happen before a single additive IndexedDB transaction. Restored documents are detached copies, never handles into original files. The existing document toolbar remains unchanged; a low-frequency sidebar footer entry opens backup controls on desktop and mobile.
**Tech Stack:** Browser IndexedDB, Web Crypto, Blob/File, Node test runner and Chrome CDP.
**Spec:** docs/superpowers/specs/2026-10-16-knowledge-base-design.md section 8; user Oct17 defers Office/PDF complete editing to an engine plugin.

## Constraints
Preserve existing data and user changes; no commit/push. No external uploads, credentials or filesystem permissions in backups. Expose explicit scope: current knowledge workspace only, not legacy review/main app preferences. Imported records use fresh IDs; citations keep immutable content. Snapshot memory drafts without writing original files. Pending replies restore interrupted. Archive limit 100 MiB (JSON) and 10000 total records, with actionable error. Restore is allowed only when knowledge plugin enabled; export allowed when paused.

## Review focus
- Malformed/tampered archives leave storage unchanged.
- Existing IDs and repeated imports never overwrite current data.
- Restore or export during active edits keeps current draft intact.
- Binary bytes and media links survive reload.
- Missing references or oversized inputs are rejected before writes.

## Task 1 archive/store
- [x] Write failing tests for binary roundtrip/checksum, metadata whitelist, draft/media/reference remapping, invalid schema/version/missing refs/duplicate IDs and caps.
- [x] Implement web/modules/knowledge-backup.mjs: createKnowledgeBackup(snapshot), readKnowledgeBackup(file), prepareKnowledgeRestore(archive).
- [x] Add snapshotRecords() and importRecords(records) atomic additive transaction in knowledge-workspace-store.mjs.
- [x] Verify Node tests and real IndexedDB rollback in browser.

## Task 2 UI and acceptance
- [x] Add sidebar footer backup dialog with export/download and file restore preview; visible counts, scope, size limits and additive import confirmation.
- [x] Capture live docs synchronously, combine with one DB snapshot; integrate restored copies immediately without reload or losing active edits.
- [x] Browser tests exercise actual UI, downloaded archive, failed import, additive restore and refresh; inspect desktop/mobile screenshots.
- [x] Run related tests, independent final review, fix important findings, write acceptance entry and keep verified local service running.

## Execution notes
No commits: user has not authorized publication. Questions typed but not sent to AI are session-only and not claimed as backed up; saved turns and citation content are included. Engine integration is explicitly deferred by user, not represented by lightweight conversions.

Verification: 7 Node archive tests and 1 browser acceptance test pass. Related regression 64/64 passes; UI rechecked after mobile entry and theme assertions. Independent review found three issues, each reproduced RED then fixed GREEN: 4 MiB media validation stack overflow, omission of other-window persisted records, restored non-note group lost on reload. Focused 8/8 pass; final related regression 64/64 passes (44.05s). No deferred findings or rulings.
