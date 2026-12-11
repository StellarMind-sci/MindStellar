# Skill tree core implementation evidence

Status: Initial implementation, requires further review and completion. No commit or cleanup performed.

Files: web/modules/skill-tree-domain.mjs, skill-tree-service.mjs, skill-tree-templates.mjs; web/tests/skill-tree-domain.test.mjs, skill-tree-service.test.mjs.

RED: node --test web/tests/skill-tree-domain.test.mjs failed with ERR_MODULE_NOT_FOUND before module implementation (1 test failed).
GREEN: node --test web/tests/skill-tree-domain.test.mjs web/tests/skill-tree-service.test.mjs: 4 tests, 4 passed, 0 failed. Covers minute conservation/retry, rewards, 10SP=180min, cap rejection without spending, new phase zero/history, cycle rejection/archived prerequisite, failed commit preservation and retry.

Exports: createSkillTreeData, evaluateNode, mutateSkillTreeState, migrateSkillTreeState, validateSkillTreeData; createSkillTreeService; BUILTIN_SKILL_TREE_TEMPLATES, skillTreeTemplates.

Commands use type and data for create, id/patch for update, nodeId for growth; learning.allocate uses sourceId,totalMinutes,allocations[{nodeId,phaseId?,minutes}],startNodeId. SP uses sp/operationId. Calibration uses phaseId/proposalId/percent/confirmed/expectedRevision. phase.next/target uses targetMinutes/goal, target accumulated changes require confirmed user. Settings uses patch. References use reference/referenceId. Templates use templateId/mode/treeId. evaluateNode returns phase,progress,actualMinutes,spMinutes,calibrationMinutes,canLearn,missingPrerequisites. Nodes may be ungrouped (domainId absent).

Known remaining work: legacy branches/prerequisites/resources/old 50% eligibility mapping; more meaningful coverage for calibration conflict, target confirmation, sanitized templates, revision/disabled service guard and same-source corrections; strict restoration format validation. Domain mutator expects disposable transaction draft on errors. Service relies on host commit rollback contract. Advisor permission validation must occur in advisor adapter before actor=advisor commands; domain blocks calibration/phase activation and accumulated target changes.
