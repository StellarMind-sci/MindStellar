function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

export function editCompletedSession(sessions, sessionId, patch = {}, now = new Date().toISOString()) {
  if (!Array.isArray(sessions)) throw new Error('学习记录必须是数组');
  const index = sessions.findIndex(session => session && session.id === sessionId);
  if (index < 0) throw new Error('找不到要编辑的学习记录');
  if (patch.focus !== undefined
    && (!Number.isInteger(Number(patch.focus)) || Number(patch.focus) < 1 || Number(patch.focus) > 5)) {
    throw new Error('专注度必须是 1-5');
  }
  const next = clone(sessions);
  const current = next[index];
  next[index] = {
    ...current,
    taskId: patch.taskId === undefined ? current.taskId || null : (patch.taskId || null),
    log: patch.log === undefined ? current.log || '' : String(patch.log),
    focus: patch.focus === undefined ? current.focus || 3 : Number(patch.focus),
    updatedAt: now,
  };
  return next;
}
