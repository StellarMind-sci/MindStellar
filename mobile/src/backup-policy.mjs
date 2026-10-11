export const BACKUP_APP_ID = 'com.mindstellar.study';
export const BACKUP_APP_NAME = 'MindStellar';
export const BACKUP_SCHEMA_VERSION = 1;

function isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function clone(value) {
  if (typeof structuredClone === 'function') return structuredClone(value);
  return JSON.parse(JSON.stringify(value));
}

export function createBackupDocument(state, exportedAt = new Date().toISOString()) {
  return {
    appId: BACKUP_APP_ID,
    appName: BACKUP_APP_NAME,
    schemaVersion: BACKUP_SCHEMA_VERSION,
    exportedAt,
    state: clone(state)
  };
}

export function validateBackup(value) {
  if (!isObject(value)) return { valid: false, reason: '备份必须是 JSON 对象' };
  if (value.appId && value.appId !== BACKUP_APP_ID) return { valid: false, reason: '不是 MindStellar 备份' };
  const state = value.state || value;
  if (!isObject(state)) return { valid: false, reason: '缺少有效状态数据' };
  if (!Array.isArray(state.tasks) || !Array.isArray(state.sessions)) return { valid: false, reason: '任务或专注记录格式错误' };
  if (!isObject(state.goals) || !isObject(state.streak)) return { valid: false, reason: '目标或连续打卡数据格式错误' };
  if (value.state && value.schemaVersion !== BACKUP_SCHEMA_VERSION) return { valid: false, reason: '备份版本不受支持' };
  return { valid: true, state: clone(state) };
}

export function parseBackupText(text) {
  try {
    const parsed = JSON.parse(text);
    const result = validateBackup(parsed);
    return result.valid ? result : { valid: false, reason: result.reason };
  } catch {
    return { valid: false, reason: '不是有效 JSON 文件' };
  }
}

export function shouldCreateDailyBackup(lastBackupDate, today) {
  return lastBackupDate !== today;
}

export function backupFileName(date, suffix = 'daily') {
  return `mindstellar-${date}-${suffix}.json`;
}
