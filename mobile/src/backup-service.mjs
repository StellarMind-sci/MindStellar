import {
  backupFileName,
  createBackupDocument,
  parseBackupText,
  shouldCreateDailyBackup
} from './backup-policy.mjs';

function isoNow(now) {
  return typeof now === 'function' ? now() : new Date().toISOString();
}

function todayOf(now, today) {
  return typeof today === 'function' ? today() : isoNow(now).slice(0, 10);
}

export function createBackupService({
  repository,
  filesystem,
  share,
  now = () => new Date().toISOString(),
  today,
  confirmImport = async () => true,
  directoryData = 'DATA',
  directoryCache = 'CACHE',
  encodingUtf8 = 'utf8'
}) {
  async function writeBackup(state, suffix, directory) {
    const date = todayOf(now, today);
    const path = `backups/${backupFileName(date, suffix)}`;
    const document = createBackupDocument(state, isoNow(now));
    if (filesystem?.writeFile) {
      const result = await filesystem.writeFile({
        path,
        directory,
        data: JSON.stringify(document, null, 2),
        encoding: encodingUtf8,
        recursive: true
      });
      return { path, uri: result?.uri, document };
    }
    if (filesystem?.writeJson) return { path, ...(await filesystem.writeJson(path, document)), document };
    return { path, document };
  }

  async function ensureDailyBackup() {
    await repository.flush();
    const date = todayOf(now, today);
    const lastBackupDate = await repository.getMeta('lastBackupDate');
    if (!shouldCreateDailyBackup(lastBackupDate, date)) return { created: false, date };
    const state = await repository.loadState();
    const result = await writeBackup(state, 'daily', directoryData);
    await repository.setMeta('lastBackupDate', date);
    return { created: true, date, path: result.path };
  }

  async function exportBackup() {
    await repository.flush();
    const state = await repository.loadState();
    const result = await writeBackup(state, 'export', directoryCache);
    if (share?.share && result.uri) {
      await share.share({
        title: 'MindStellar 备份',
        text: 'MindStellar 数据备份',
        url: result.uri,
        dialogTitle: '导出备份'
      });
    }
    return result;
  }

  async function importBackup(text) {
    const parsed = parseBackupText(text);
    if (!parsed.valid) throw new Error(parsed.reason);
    if (!(await confirmImport())) return { imported: false, cancelled: true };
    await repository.flush();
    const current = await repository.loadState();
    const guard = await writeBackup(current, 'before-import', directoryData);
    const restored = await repository.replaceState(parsed.state);
    return { imported: true, backupPath: guard.path, state: restored };
  }

  return { ensureDailyBackup, exportBackup, importBackup };
}
