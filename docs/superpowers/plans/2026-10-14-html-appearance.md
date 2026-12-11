# HTML appearance Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Consistent full-app themes, Codex-inspired controls and persistent fonts.

**Architecture:** Appearance preferences own tokens and theme serialization; existing module CSS consumes shared tokens. No foreground input. UI changes remain independent of reminder domain.

**Tech Stack:** Native ES modules, HTML/CSS, Node test runner, esbuild, isolated Chrome.

**Spec:** docs/superpowers/specs/2026-10-14-html-appearance-reminders.md

## Global Constraints
Only HTML web; retain current checkout and all existing work. No commits/push/native changes. User's confirmed Q1–Q25 controls scope; no foreground control, no account sync. Requirements approval already given; proceed with implementation and integration. Use focused RED/GREEN for meaningful behavior; no tests solely for prose/icons. Shared files have explicit ownership.

## Review Focus
- Hostile imported values: reject invalid theme/rule data without losing saved state.
- Storage failures: no false success, no lost learning records.
- Background/reload and multiple tabs: no repeated notification storms.
- 390px width and 30px base: controls remain usable, no inaccessible dialog actions.
- Existing semantic/course colors and native data: preserve their meanings and schemas.

## Task A1: Theme preferences, controls and fonts
Files: web/modules/appearance-settings.mjs; new appearance-* modules; web/assets/fonts/; tests/appearance*.test.mjs.
Consumes: existing root render entry. Produces: initializeAppearanceSettings(), window.MindStellarAppearance.render(), exact tokens and data-appearance-scheme from spec.
- [ ] Write preference/import/migration/font-storage and browser UI failures with 10–30px bounds and no foreground field.
- [ ] Run focused tests and record actual failures.
- [ ] Implement two-scheme presets, theme CRUD/import/export, custom color popover, mode thumbnails, slider and font management.
- [ ] Run focused tests; ensure malformed import/storage failure preserves saved settings.
## Task A2: All module theme propagation
Files: CSS regions only of web/知星MindStellar-v1.0.html; web/scripts/soft-ui-runtime.js; learning-experience-styles.mjs; timetable-styles.mjs; CSS in health-experience.mjs, report-experience.mjs, data-management.mjs; ai-advisor-window-styles.mjs, ai-advisor-settings.mjs CSS; tests/theme*.test.mjs.
Consumes: A1 token names. Produces: all surfaces/fonts consume root palette, preserve semantic/content colors.
- [ ] Add real computed-style failure for learning clock, timetable, health/report/data/advisor and dark surfaces.
- [ ] Replace decorative literals / fixed module theme variables with shared variables; scale module typography once.
- [ ] Verify theme/semantic color tests and 390px large text behavior.
## Task A3: Final appearance integration and icons
Files: runtime entry only if needed, HTML non-CSS voice row; data-management content rendering; appearance browser integration tests.
- [ ] Remove redundant voice helper, add data management action/section SVGs.
- [ ] Build workspace, validate formal HTML color controls and font imports/reload.
- [ ] Independent review of A1/A2/A3 and fix concrete findings.
