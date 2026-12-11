import { Capacitor, registerPlugin } from '@capacitor/core';
import { App } from '@capacitor/app';
import { CapacitorSQLite, SQLiteConnection } from '@capacitor-community/sqlite';
import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { createBackupService } from './backup-service.mjs';
import { createTimetableShareService } from './timetable-share-service.mjs';
import { createRepository } from './sqlite-repository.mjs';
import { normalizeState } from './state-codec.mjs';
import { createBackHandler } from './back-navigation.mjs';
import { createDialogNavigation } from './dialog-navigation.mjs';

export const DATABASE_NAME = 'mindstellar';

function isNativePlatform() {
  return typeof Capacitor.isNativePlatform === 'function' && Capacitor.isNativePlatform();
}

function safeError(error) {
  return error instanceof Error ? error : new Error(String(error));
}

function registerNativeBackHandler() {
  const backHandler = createBackHandler({
    ...createDialogNavigation({ document, window }),
    getCurrentPage: () => document.querySelector('.page.active')?.id?.replace(/^page-/, '') || '',
    getDefaultPage: () => window.__mindstellarDefaultPage || 'timetable',
    navigate: page => window.switchPage?.(page),
    exitApp: () => App.exitApp(),
    dismissTransient: () => window.MindStellarExperience?.navigation?.dismissTransient?.() || false,
    navigateBack: () => window.MindStellarExperience?.navigation?.handleBack?.() || false,
  });
  App.addListener('backButton', () => backHandler())
    .catch(error => console.warn('Android 返回键监听失败', error));
}
async function createDatabaseConnection() {
  const sqlite = new SQLiteConnection(CapacitorSQLite);
  let db;
  try {
    db = await sqlite.createConnection(DATABASE_NAME, false, 'no-encryption', 1, false);
  } catch (error) {
    const existing = await sqlite.isConnection(DATABASE_NAME, false);
    if (!existing?.result) throw error;
    db = await sqlite.retrieveConnection(DATABASE_NAME, false);
  }
  await db.open();
  return { sqlite, db };
}

export async function startNativeStorage({
  defaults,
  legacyState,
  legacyVoiceEnabled,
  legacyPrimaryAbsent = false,
  onError = () => {}
} = {}) {
  const legacy = normalizeState({
    ...(legacyState || {}),
    settings: {
      ...(legacyState?.settings || {}),
      voiceEnabled: legacyVoiceEnabled !== undefined
        ? legacyVoiceEnabled
        : legacyState?.settings?.voiceEnabled !== false
    }
  }, defaults);

  if (!isNativePlatform()) {
    return {
      mode: 'web',
      state: legacy,
      settings: legacy.settings,
      saveState: async () => {},
      flush: async () => {}
    };
  }

  registerNativeBackHandler();
  const localDirectory = registerPlugin('MindStellarDirectory');
  window.__mindstellarDirectory = {request:async message => (await localDirectory.request(message)).data};
  const { sqlite, db } = await createDatabaseConnection();
  const repository = createRepository({ sqlite: db, defaults, onError });
  await repository.init();

  let state = await repository.loadState();
  const hadNativeData = await repository.hasData();
  if (!hadNativeData) {
    await repository.replaceState(legacy);
    state = await repository.loadState();
  }

  const backupService = createBackupService({
    repository,
    filesystem: Filesystem,
    share: Share,
    directoryData: Directory.Data,
    directoryCache: Directory.Cache,
    encodingUtf8: Encoding.UTF8,
    confirmImport: async () => window.confirm('导入将覆盖当前数据，确定吗？')
  });
  await backupService.ensureDailyBackup();

  const timetableShareService = createTimetableShareService({
    filesystem: Filesystem, share: Share, directoryCache: Directory.Cache, encodingUtf8: Encoding.UTF8
  });

  const flush = () => repository.flush();
  const flushSafely = () => flush().catch(error => onError(safeError(error)));
  App.addListener('appStateChange', ({ isActive }) => {
    if (!isActive) flushSafely();
  });
  window.addEventListener('pagehide', flushSafely);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') flushSafely();
  });

  return {
    mode: 'sqlite',
    primaryWasEmpty: !hadNativeData && legacyPrimaryAbsent === true,
    state,
    settings: state.settings || {},
    saveState: snapshot => repository.saveState(snapshot),
    flush,
    exportBackup: () => backupService.exportBackup(),
    importBackup: text => backupService.importBackup(text),
    shareTimetablePlan: plan => timetableShareService.sharePlan(plan),
    shareTimetableImage: image => timetableShareService.shareImage(image),
    shareTimetableFile: file => timetableShareService.shareFile(file),
    shareText: payload => Share.share({title:String(payload.title||'知星'),text:String(payload.text||''),dialogTitle:'分享文字'}),
    repository,
    sqlite
  };
}

export const nativeBridgeReady = true;
