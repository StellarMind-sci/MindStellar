/** Static examples only. Instantiation always creates fresh node and phase IDs. */
export const BUILTIN_SKILL_TREE_TEMPLATES = [{
  id: 'builtin-learning',
  title: '学习与实践',
  domains: [{id: 'basics', title: '基础'}],
  nodes: [{
    id: 'understand',
    domainId: 'basics',
    title: '理解基础',
    targetMinutes: 600,
    prerequisites: [],
    position: {x: 80, y: 80}
  }, {
    id: 'practice',
    domainId: 'basics',
    title: '独立实践',
    targetMinutes: 1200,
    prerequisites: [{nodeId: 'understand', threshold: 100}],
    position: {x: 340, y: 80}
  }],
  routes: []
}];

export const skillTreeTemplates = BUILTIN_SKILL_TREE_TEMPLATES;
