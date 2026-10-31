# Task 1 report — skill tree core

Status: core implementation ready for independent review. No commit, push, cleanup, or host/UI edits performed. This report covers Task 1 only, not end-to-end feature acceptance.

## Changed files

- web/modules/skill-tree-domain.mjs
- web/modules/skill-tree-service.mjs
- web/modules/skill-tree-templates.mjs
- web/tests/skill-tree-domain.test.mjs
- web/tests/skill-tree-service.test.mjs
- .superpowers/sdd/2026-10-23-skill-tree-implementation/task-1-report.md

The compressed first implementation was replaced by readable domain helpers and explicit command branches. Unrelated existing workspace changes were preserved.

## Evidence

TDD additions were run against the previous implementation before fixes:

1. Domain initial expanded RED: `node --test web/tests/skill-tree-domain.test.mjs`: 11 tests, 4 pass, 7 fail. Failures covered phase reassignment on retry, revoked/new access distinction, archived calibration, advisor growth injection, ledger operation ID, damaged backup acceptance, actual legacy branch migration.
2. Service expanded RED: 5 tests, 3 pass, 2 fail. Snapshot sharing was a genuine service defect. SP test target initially caused an unintended cap rejection; corrected target to 108 minutes so 6 SP reaches exactly 100%.
3. Further domain RED verified legacy progress-status behavior, goal-only metadata edit, required calibration revision and strict restored fields; knowledge reference compatibility also failed before implementation.
4. Final fresh command: `node --test web/tests/skill-tree-domain.test.mjs web/tests/skill-tree-service.test.mjs`: **27 tests, 27 pass, 0 fail**, duration 264.9634 ms. (22 domain tests, 5 service tests.)

The real HTML's `SKILL_TREE_DATA` expression is extracted and evaluated read-only in a Node VM test. All 92 actual nodes and 9 branches migrate; resources, dependencies, 18-minute old SP baseline, notes/history snapshot, eligibility and idempotence are asserted. Cross-realm test fixture comparison uses JSON content comparison rather than prototype identity.

## Stable API and rules

Exports remain `createSkillTreeData`, `evaluateNode`, `mutateSkillTreeState`, `migrateSkillTreeState`, `validateSkillTreeData`, `createSkillTreeService`, `BUILTIN_SKILL_TREE_TEMPLATES`, `skillTreeTemplates`.

- `evaluateNode(data,id)` exposes phase, progress (0..100), real/SP/calibration minutes, missingPrerequisites and canLearn.
- Create: `{type:'node.create',data:{...}}` and equivalent tree/domain/route commands. Update: `{type:'node.update',id,patch}`. Nested prerequisites, resources, positions, domain ownership and route references are validated. Growth fields cannot be injected by CRUD.
- `node.update` accepts `goal` to change only the active phase description; it never changes target minutes or growth. Accumulated `phase.target` requires `actor:'user'` and `confirmed:true`, settles new milestones in the same operation. `phase.next` is user-only, requires current 100%, retires old phase and creates zero-progress phase.
- `learning.allocate` retains original contract `{sourceId,totalMinutes,allocations:[{nodeId,phaseId?,minutes}],startNodeId?,manual?}`. Allocations conserve minutes, duplicate node IDs fail. Repeating an identical source is a no-op; corrections retain original phase, ID and revisions. Removed allocations become zero-minute revisions. A source originally recorded in an old phase cannot silently move to a new phase on retry. Stable node-ID sort selects fallback last-learning location.
- `sp.contribute` retains `{nodeId,sp,operationId?}`; callers should always provide stable operationId. A repeated ID with different node/amount fails, identical retry is a no-op. Positive integer SP, pre-reward balance, active node, quota and rates are checked before spending. Rate changes never reinterpret stored transactions; lowering cap never deletes prior contributions. Ledger keeps delta/amount/balance and operationId. Deduction and each reward are separate entries sharing operationId.
- `calibration.apply` requires `{nodeId,phaseId,proposalId,percent,confirmed:true,expectedRevision}`. expectedRevision is now mandatory integer and must match. User only. A repeated matching proposal is a no-op; mismatching reuse fails. Records retain target/revision/sourceSnapshot and minute adjustment. Archived targets cannot calibrate. Locked calibration can qualify successors but cannot grant the node's own ordinary learning access.
- Access grants persist once acquired. A current stage once at 100% and later calibrated lower does not qualify a newly created successor. A genuinely retired completed phase does qualify successors while the next stage starts at zero.
- `settings.update` accepts only minutesPerSP and spCapPercent. `view.update` accepts selectedNodeId/currentRouteId/viewport{x,y,zoom}/positions/editMode; lastLearnedNodeId is written exclusively by learning.
- Advisor actor is restricted to structural, reference, template and empty-phase target operations. User growth, SP, view, settings, confirmed calibration and stage activation cannot be simulated through advisor dispatch. Per-tool/scope/permission checks remain the advisor adapter's responsibility.
- `reference.add` directly accepts existing knowledge reference `{kind,docId,sourceId,id,name,label,snapshot}` or canonical fields. Canonical storage is `{id,documentId,title?,label?,kind?,sourceId?,selection?,version?,revision?,snapshot?,status?}`. documentId is required; docId maps to documentId, name maps to title; conflicting docId/documentId fail. Snapshots are copied. Core does not query KB existence: unavailable/deleted documents retain their stable reference and historical snapshot for integration/UI to mark invalid. Removing a reference never deletes a document.
- Templates contain static structure/goals/layout only, regenerate IDs, remap domain/prerequisite/route references, and preserve shared route node identity. No notes, KB references, allocations, wallet, calibration or claims are copied. New-tree mode refuses an existing active tree; append uses explicit current/target tree.
- Tree/domain/node/route archives preserve IDs and history; tree restore refuses replacing another active tree, never touches wallet. Growth of archived nodes/trees/domains is rejected. Only changed eligible phases settle rewards, so unrelated archived records cannot claim as a side effect.
- Strict backup validation rejects unsupported fields, missing collections, invalid IDs/owners/phase and domain links, cycles, route references, target/rate/progress inputs, duplicate source records/claims/contributions/proposals, malformed revisions/grants, polluted templates and view references.
- Domain mutations work against a copy and publish only on success. Service commands serialize, clone caller intent before waiting, check expected revision in synchronous host mutator, supply throwing zero-argument guard, await durable host commit, then notify isolated subscriber snapshots. Exceptions/false host commits do not publish success. Host must uphold its documented draft/persistence rollback contract.

## Migration compatibility decision

The real old status function has an unusual rule: a zero-progress parent with status `unlocked` did not block children, whereas a parent with status `progress` below 50% did. Migration reproduces old status recursively to retain actual existing entries. Challenge nodes only receive a migrated grant when old `unlocked` was true and old prerequisites permitted it. **After migration, nodes without existing grants, including old challenge nodes, follow the new common prerequisite rule; no extra permanent old challenge lock or old SP unlock purchase is introduced.** Parent agent explicitly confirmed this interpretation of spec 9.5.

Snapshots preserve complete legacy definitions/progress/history without manufacturing focus event IDs. SP uses old actual 0.3 hours = 18 minutes. Migration never spends or rewards SP; already reached 50/100 thresholds are marked migrated claims. Reinitialization validates existing version 1 and never reruns migration. Unknown old progress IDs and missing prerequisite definitions are retained as recoverable draft nodes. Invalid targets become zero-minute drafts with warnings and original snapshots. If legacy graph validation finds cycles, migration archives the entire migrated node set and clears its active prerequisite edges, preserves original definitions/snapshots and warns; graph repair/restoration UI is a downstream integration responsibility.

## Remaining cross-task dependencies / practical limits

- Host bridge must route all learning paths through this service, disable old writable skillProgress/reward code, and invoke initialization with actual SKILL_TREE_DATA.
- Advisor adapter must enforce current install/enable, object scope, tool CRUD permissions and revocation before structural dispatch; this core deliberately does not invent a second permission registry.
- Knowledge adapter must show document invalidity and implement creation-before-link retry without deleting successful documents.
- Backup/restore and Android codec must actually call strict validation; this task exports and tests validation but does not modify their files.
- UI still needs real preview/confirmation surfaces, graph navigation and recovery/repair entries. No browser/manual/Android acceptance is claimed by these pure-core tests.
- Failed durable host persistence was verified with disposable-draft host doubles (false and throwing failures), including wallet/claims/history/notifications. Real browser host persistence and multi-tab integration require the host task's tests.


## Fix round 1 — independent review items 1–8

All eight review findings were reproduced with individual numbered regression tests before changing production code. RED command `node --test web/tests/skill-tree-domain.test.mjs web/tests/skill-tree-service.test.mjs`: **35 tests, 27 pass, 8 fail**. Each added test failed against its corresponding reported defect.

After repairs, fresh same command: **35 tests, 35 pass, 0 fail**, duration 306.3455 ms. `git diff --check -- web/modules/skill-tree-domain.mjs web/modules/skill-tree-service.mjs web/modules/skill-tree-templates.mjs web/tests/skill-tree-domain.test.mjs web/tests/skill-tree-service.test.mjs` returned no output. No other owned paths were expanded and no host/UI code changed.

1. Damaged legacy relations: migration now preserves original pending edges and quarantines nodes in the domain. Plain restore throws a repair instruction. Normal metadata or prerequisite update does not clear quarantine. A separate user-confirmed, graph-validated repair is required; repairs do not automatically restore nodes. Quarantined nodes cannot acquire ordinary access grants, even after their current runtime edges have been sanitized. The existing fallback still quarantines the entire migrated node set if the old graph is cyclic, preserving full source data; none can silently restore before repair.
2. Missing definitions: old eligibility is computed only from original definitions, before adding recoverable placeholders. Missing nodes have old status locked, never receive a migrated grant, and remain archived pending repair. Actual original zero-progress unlocked behavior is retained for genuine definitions.
3. Clearing associations: allocations=[] now preserves actual source duration independently; zero-minute source duration is also supported. Existing allocation rows become zero-minute revisions and stay traceable. Conservation is checked only when skill associations remain. Clearing all links ignores a stale startNodeId, since no new learning location is being selected.
4. Historical correction: reducing or removing an existing allocation is allowed even if its node/domain/tree is archived. Adding or increasing still requires available, ordinarily learnable nodes. Records remain bound to the original phase and retain revisions.
5. Template scope: extraction uses effective node availability, excluding children of archived domains/trees and pending-repair nodes. Domains, prerequisites and route references are filtered to a valid closed template scope. Saving after domain archive now succeeds with a valid remaining scope.
6. Impossible historical qualification: strict validation rejects any completed phase with targetMinutes <= 0, including retired phases. Such restored records cannot manufacture completed-history access.
7. Learning location: only a genuinely new source with skill allocations updates lastLearnedNodeId. Editing an older source, including reassignment or reductions, preserves the more recent actual-learning location.
8. Domain layout: template save retains each selected domain's position; apply remaps IDs while preserving that position.

### Additive schema / UI integration contract

`learningSources` is a **required array** on the aggregate in this unreleased format. createSkillTreeData initializes it to []; legacy migration creates source rows for migrated time baselines. No compatibility migration for previously deployed v1 is needed because this version has not shipped. Strict backups missing learningSources fail validation rather than silently discarding source history.

Each learningSources row is `{id: sourceId, totalMinutes: nonnegative number, createdAt: ISO string, revisions:[{at: ISO string,totalMinutes: nonnegative number}]}`. The latest revision must match totalMinutes. Allocations reference an existing source row; whenever nonzero skill allocations remain their sum must equal that source's totalMinutes. Zero allocated minutes can coexist with a positive real source duration. Retry with identical total and allocation rows is a no-op; corrections append source metadata revisions and allocation revisions as appropriate.

`migration.pendingRepairs` is an optional array (new migrations initialize []). Each row is `{nodeId, prerequisites:[{nodeId,threshold?}], reason:'missing-definition'|'invalid-prerequisites'}`. It preserves the pre-sanitization relationships independently of editable runtime prerequisites. Pending nodes must be archived; validation enforces this. Existing original snapshots/legacy metadata also remain intact. The pending edges are display/recovery evidence and may describe the very cycle being repaired; the active graph must still be valid.

The UI should display the pending reason and original prerequisites, let the user explicitly choose corrected predecessors, and submit `{type:'node.repair',id:nodeId,prerequisites:[...],confirmed:true}` as the user actor. The domain validates the corrected current graph, removes only that node's pending row, and leaves the node archived. Then the UI may offer the ordinary `{type:'node.restore',id}` operation. Merely setting prerequisites via node.update, restoring a parent domain/tree, or requesting node.restore never resolves a pending repair. node.repair by advisor or without explicit confirmed:true is rejected. Invalid replacement graphs fail atomically. Other pending predecessors remain unavailable until individually repaired/restored.

This section supersedes the earlier report's statement that damaged-graph recovery enforcement was deferred to UI: the domain now owns the safety boundary; UI only exposes the explicit repair workflow.

## Fix round 2 — retain verified legacy access during cycle quarantine

The new regression covers a healthy `a → b` branch where `a` has 60% progress and the old 50% rule granted `b` access, alongside an unrelated `x ↔ y` cycle. Migration still quarantines every node in the damaged graph, and archived/pending-repair nodes remain unavailable. After explicit user repair and restore of `a` and `b` with their original relationship, `b` retains its verified migrated access despite the new 100% prerequisite rule; `x` and `y` remain unavailable.

Root cause: the cycle fallback cleared all `accessGrants` after legacy eligibility had already been computed. Removed only that global clear; the existing quarantine, repair requirement, and `available()` gate remain in force.

RED: `node --test web/tests/skill-tree-domain.test.mjs web/tests/skill-tree-service.test.mjs` returned exit 1, **36 tests, 35 pass, 1 fail**. The new regression failed because the migrated `b` grant was absent (`false !== true`).

GREEN: the same command returned exit 0, **36 tests, 36 pass, 0 fail**, duration 430.2171 ms. No commit or push performed.
