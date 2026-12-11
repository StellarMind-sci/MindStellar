import {readFileSync,writeFileSync,copyFileSync} from 'node:fs';
const root=new URL('../../',import.meta.url);
let text=readFileSync(new URL('web/modules/data-management.mjs',root),'utf8');
const newline=text.includes('\r\n')?'\r\n':'\n';text=text.replaceAll('\r\n','\n');
function replace(old,next){if(!text.includes(old))throw new Error('Missing patch anchor: '+old.slice(0,90));text=text.replace(old,next);}
replace("export const RESTORE_GUARD_KEY = 'mindstellar.data-management.before-restore.v1';", "export const RESTORE_GUARD_KEY = 'mindstellar.data-management.before-restore.v1';\nexport const RAW_PROTECTION_SCHEMA = 'mindstellar.raw-protection.v1';");
replace('const validateSnapshot = value => {','const validateSnapshot = (value, {allowRaw = false} = {}) => {');
replace('    previewDataBackup(JSON.stringify(value.data));\n    return value;', `    if (value.kind === 'raw-protection') {
      if (!allowRaw || !object(value.data) || typeof value.validationError !== 'string' || !value.validationError
        || Object.keys(value).some(key => !['date','createdAt','kind','validationError','data'].includes(key))) throw new Error('原始保护副本信息无效，未将其作为可恢复备份读取。');
    } else {
      if (value.kind !== undefined && value.kind !== 'validated-backup') throw new Error('本地副本类型无效。');
      previewDataBackup(JSON.stringify(value.data));
    }
    return value;`);
replace("  const capture = () => ({ date: today(), createdAt: new Date().toISOString(), data: previewDataBackup(JSON.stringify(api.getState())).data });", `  const capture = ({allowRaw = false} = {}) => {
    // Serialize once before validation: the guard preserves exactly the current JSON,
    // including unknown fields. It is never silently normalized into a restore target.
    const serialized = JSON.stringify(api.getState());
    const snapshot = {date: today(), createdAt: new Date().toISOString()};
    try { return {...snapshot, data: previewDataBackup(serialized).data}; }
    catch (error) {
      if (!allowRaw) throw error;
      const data = JSON.parse(serialized);
      if (!object(data)) throw new Error('当前数据无法保存为原始保护副本，未更改数据。');
      return {...snapshot, kind:'raw-protection', validationError:messageOf(error), data};
    }
  };`);
replace('async function sendFile(data, filename, share = false)', 'async function sendFile(data, filename, share = false, raw = false)');
replace("      saved: '备份文件已保存。', downloaded: '已请求浏览器下载；请在下载列表中确认文件。',", "      saved: raw ? '原始保护副本已保存，不能直接恢复。' : '备份文件已保存。', downloaded: raw ? '已请求下载原始保护副本；请在下载列表确认，文件不能直接恢复。' : '已请求浏览器下载；请在下载列表中确认文件。',");
replace('return guard === null ? null : validateSnapshot(guard);','return guard === null ? null : validateSnapshot(guard, {allowRaw:true});');
replace('      write(RESTORE_GUARD_KEY, capture());', `      const guard = capture({allowRaw:true});
      try { write(RESTORE_GUARD_KEY, guard); }
      catch (error) { throw new Error('无法保存恢复前保护副本，未更改当前数据。请释放浏览器存储空间或允许本地存储后重试。', {cause:error}); }`);
replace(`      api.toast?.(result?.warning || '完整数据已恢复；恢复前保护副本仍可导出。');
      return { status: 'restored', ...(result?.warning ? { warning: result.warning } : {}) };`, `      const warning = [result?.warning, guard.kind === 'raw-protection' ? '恢复前数据未通过校验，已保留原始保护副本；该副本仅供导出排查，不能直接恢复。' : ''].filter(Boolean).join(' ');
      api.toast?.(warning ? '完整数据已恢复；' + warning : '完整数据已恢复；恢复前保护副本仍可导出。');
      return { status: 'restored', ...(warning ? { warning } : {}) };`);
replace('      return sendFile(guard.data, `mindstellar-before-restore-${guard.date}.json`);', `      return guard.kind === 'raw-protection'
        ? sendFile({schema:RAW_PROTECTION_SCHEMA, ...guard}, \`mindstellar-before-restore-raw-\${guard.date}.json\`, false, true)
        : sendFile(guard.data, \`mindstellar-before-restore-\${guard.date}.json\`);`);
replace('课表、提醒、重要日子与设置','课表、提醒、重要事件与设置');
replace("${button('guard-export', '导出保护副本')}${button('guard-preview', '预览保护副本')}", "${button('guard-export', '导出保护副本')}${guard.kind === 'raw-protection' ? '<span class=\"msdm-muted\">原始保护副本 · 未通过校验，仅供排查，不能直接恢复</span>' : button('guard-preview', '预览保护副本')}");
writeFileSync(new URL('web/modules/data-management.mjs',root),text.replaceAll('\n',newline));
const importPath=new URL('web/modules/timetable-importers.mjs',root);
let imports=readFileSync(importPath,'utf8');
const anchor=' const data=JSON.parse(text);';
if(!imports.includes(anchor))throw new Error('Missing import anchor');
imports=imports.replace(anchor,anchor+"\n if(data?.schema==='mindstellar.raw-protection.v1')throw new Error('这是未经校验的原始保护副本，仅供排查，不能直接恢复；请使用通过校验的完整备份。');");
writeFileSync(importPath,imports);
const testPath=new URL('web/tests/data-management.test.mjs',root);
copyFileSync(testPath,new URL('root-baseline/data-management.test.mjs',import.meta.url));
let tests=readFileSync(testPath,'utf8');
const oldTest="await assert.rejects(s.service.restoreBackup(JSON.stringify(state('新任务'))), /quota/);";
if(!tests.includes(oldTest))throw new Error('Missing guard failure expectation');
writeFileSync(testPath,tests.replace(oldTest,"await assert.rejects(s.service.restoreBackup(JSON.stringify(state('新任务'))), /保护副本.*未更改/);"));
console.log('Applied bounded recovery patch.');