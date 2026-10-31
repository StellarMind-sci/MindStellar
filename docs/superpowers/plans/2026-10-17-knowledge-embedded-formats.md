# Embedded knowledge and document formats implementation plan

> **For agentic workers:** Execute inline with superpowers:executing-plans; one independent review after implementation.

**Goal:** Implement all 10 browser comments plus CSV, Python/Java/C++ highlighting, LaTeX math and EPUB within MindStellar.
**Architecture:** Same-origin embedded workspace with main app shell and shared advisor service; reusable embedded advisor UI mode; offline document format runtime.
**Tech Stack:** Current ES modules, IndexedDB, esbuild, JSZip; local highlight.js and KaTeX; Chrome behavior tests.
**Spec:** docs/superpowers/specs/2026-10-17-knowledge-embedded-formats-design.md

## Constraints / review focus
Preserve preexisting changes and user storage. No commits/push. Same theme/SVG icons; no new redundant prose. Strict current-page mapping and no new browser tab. No executable EPUB content, external resource loading or formula HTML. Pending AI/mic cancel on close or disable. Switching app pages preserves dirty knowledge documents. Original files remain unchanged by rendering. Same-origin frame policy must not permit cross-origin embedding.

## Tasks
- [ ] Main shell: failing browser tests for installed plugin sidebar, nonoverlapping controls, embedded navigation and knowledge settings; implement root HTML/settings and narrow server frame allowance; GREEN.
- [ ] Knowledge chrome: remove rail/eyebrow/footer prose, icon tabs/settings, move metadata; preserve online/backup; responsive browser screenshots.
- [ ] Formats: failing CSV/code/math/EPUB fixtures; offline parsers/highlighters/renderers, reading order/assets/navigation, shared indexing and backup; malicious sample and save/reload tests.
- [ ] Shared composer: embedded mode in ai-advisor-window, shared main API, attachments/voice/model/usage/modes/cancel plus historical knowledge records; test real UI with controlled transport and permissions.
- [ ] Regression and independent review; fix actionable findings, original-number acceptance record, update running formal service and provide only main app acceptance entry.
