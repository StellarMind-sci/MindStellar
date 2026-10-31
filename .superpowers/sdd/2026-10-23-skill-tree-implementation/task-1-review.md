# Task1 independent review — skill_core_review
Spec: FAIL. Quality: changes required. No Critical, six Important, two Minor. Reviewer used only targeted in-memory reproductions; no full-suite repeat.
All lines refer to web/modules/skill-tree-domain.mjs at review snapshot.

1. Important 460–462 /155–162/279: damaged legacy cycle fallback clears all prerequisite edges and archives nodes. Restoring a from a→b→a immediately grants ordinary learning permanently. Preserve pending-repair relationship state and block learnable restore until explicit valid repair. Core must enforce, not only UI.
2. Important424/441–455: missing old prerequisite gets synthesized as target0 ordinary node before old-status computation, thus treated as unlocked. Original getSkillStatus(missing) returns locked. Compute migrated eligibility from original definitions; placeholder must not earn historical access.
3. Important167–169: existing source x totalMinutes10 allocations[] rejected by conservation; totalMinutes0 rejected positive. Support clearing all skill links while retaining actual log duration and zero-minute allocation revision. Sum equality required only when associations exist.
4. Important181–183: correcting x from archived a10 to eligible b10 fails usable(a) while zeroing old a. Permit reduction/removal of historical allocations from archived nodes, retaining revisions; only adding/increasing must check ordinary eligibility.
5. Important82–85: template.save after domain archive selects its non-individually-archived nodes but excludes domain, producing invalid template. Use consistent effective availability and closed domain/node/prerequisite/route reference scope.
6. Important376–379/54–55: validator accepts retired phase targetMinutes0 completedtrue; new successor gains qualification from impossible completed draft. Validate lifecycle consistency, at least reject zero-target completed phases.
7. Minor190–191, binding spec3.1: historical source correction writes lastLearnedNodeId, replacing more recent actual learning. Distinguish new source and corrections (or use source learning times). Must fix before final to satisfy recent-real-learning.
8. Minor84, binding static layout: template domain extraction drops position though nodes retain it. Preserve domain positions in saved/applied static templates.

Confirmed positive: advisor growth restrictions and accumulated target confirmation exist; exact CRUD permissions, plugin checks, real host durability and UI/KB are later-task dependencies, not Task1 defects.
