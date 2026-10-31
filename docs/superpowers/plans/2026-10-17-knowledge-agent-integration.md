# Knowledge + Agent integration implementation plan

> **For agentic workers:** Use superpowers:executing-plans inline with one final independent review.

**Goal:** Fulfil browser comments 1–8 in the formal MindStellar runtime, including bounded retrieval, explicit references, agent workspace tools and online import.
**Architecture:** Shared local knowledge library/retrieval layer consumed by both advisor surfaces; narrow main-service integration; public document downloader on the existing authenticated loopback backend.
**Tech Stack:** Existing ES modules/IndexedDB/WebCrypto, esbuild, PDF.js/parser dependencies; Node tests and Chrome CDP.
**Spec:** docs/superpowers/specs/2026-10-17-knowledge-agent-integration-design.md

## Constraints
Use existing theme/SVG patterns. Preserve user dirty code. No git commit/push. No external upload or paid model calls. Native Office/PDF text editing deferred to engine plugin. Legacy records retained but obsolete navigation removed. Backup retains new data. Read-only exploration complete; user requested implementation explicitly.

## Review focus
- No irrelevant full-library data or unbounded retrieval enters everyday chat.
- Disabled/uninstalled permission revokes retrieval and pending tools.
- AI updates cannot overwrite open unsaved drafts or newer documents.
- URL redirects and DNS cannot reach local/private services; limits hold for streamed bodies.
- Selection/reference and edit/delete/restore survive reload and backup without losing source provenance.

## Task 1 shared library and retrieval
- [x] RED tests for chunk offsets/page identity, cosine ranking, budgets, explicit refs, absent match, mutations and revision conflict.
- [x] knowledge-retrieval.mjs, knowledge-library.mjs, knowledge-library-tools.mjs; store atomic document update; lazy extraction bundle with real parsers.
- [x] GREEN tests including actual PDF/modern Office extraction, note style/annotation persistence and deletion exclusion.

## Task 2 online resources
- [x] RED public download tests: private destinations, redirects, size, format, cancellation.
- [x] public-documents.mjs, bounded public-only network path, authenticated backend action, client transport; websearch reused.
- [x] GREEN + local backend integration and real public document download.

## Task 3 workspace comments 1,2,4–8
- [x] RED browser tests for moved controls, create/search/replace, rightclick/selection, source import and disabled states.
- [x] sidebar toolbar / footer layout, interaction module, PDF selection layer, quote actions, document metadata rendering.
- [x] GREEN screenshots desktop/mobile/dark and reload behavior.

## Task 4 advisors and main integration (3.1–3.5)
- [x] RED retrieval/tool tests in main service + bottom controller; exact references, bounded prompts, updates/import, permission/abort.
- [x] Share library tool/retrieval APIs; main and bottom picker + configurable-name refs; main plugin integration and rebuild.
- [x] GREEN true main→knowledge→advisor workflow with controlled model tools.

## Task 5 acceptance
- [x] Update backup schema for new metadata, tests; preserve historical snapshots.
- [x] Related/full regression, independent review, fix Important/Critical with RED→GREEN.
- [x] Numbered acceptance record, screenshots, verify live formal entry; no publication.

完成记录：docs/knowledge-agent-integration-acceptance-2026-10-17.md。全量回归失败已列明，不表示整站测试全绿。
