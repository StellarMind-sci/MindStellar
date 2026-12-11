function filename(name) {
  return String(name || '计划表').replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').trim() || '计划表';
}
const FILE_EXTENSIONS = { 'image/png': 'png', 'text/plain': 'txt', 'application/json': 'json',
  'application/pdf':'pdf','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet':'xlsx',
  'text/markdown':'md','text/html':'html','text/csv':'csv','application/epub+zip':'epub',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document':'docx',
  'application/vnd.openxmlformats-officedocument.presentationml.presentation':'pptx',
  'image/jpeg':'jpg','image/webp':'webp','image/gif':'gif' };
function exportFilename(name, extension) {
  const stem = filename(name || '知星导出')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/(?:\.(?:png|txt|json|pdf|xlsx|md|html|csv|epub|docx|pptx|jpe?g|webp|gif))+$/gi, '')
    .replace(/\.+/g, '-')
    .replace(/^[\s-]+|[\s-]+$/g, '') || '知星导出';
  return stem + '.' + extension;
}
export function createTimetableShareService({ filesystem, share, directoryCache, encodingUtf8 } = {}) {
  if (!filesystem?.writeFile || !share?.share) throw new Error('Native share dependencies are required');
  return {
    async shareFile({ name = '知星导出', data, type } = {}) {
      if (typeof type !== 'string' || !Object.hasOwn(FILE_EXTENSIONS, type)) throw new Error('不支持的分享文件类型');
      if (typeof data !== 'string' || !data.length || data.length % 4 !== 0 ||
          !/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(data)) {
        throw new Error('分享文件必须是有效的原始 Base64');
      }
      const safeName = exportFilename(name, FILE_EXTENSIONS[type]);
      // All payloads are already base64, including UTF-8 text/JSON bytes.
      // Omitting encoding tells Capacitor to decode bytes instead of writing base64 text.
      const result = await filesystem.writeFile({
        path: 'timetables/' + safeName,
        data,
        directory: directoryCache,
        recursive: true
      });
      if (typeof result?.uri !== 'string' || !result.uri.trim()) throw new Error('缓存文件写入未返回有效 URI');
      // A Share result is not proof of a disk save; leave interpretation to the caller.
      return share.share({ title: safeName, files: [result.uri], dialogTitle: '分享文件' });
    },
    async shareImage({ name = '时间表', data } = {}) {
      if (typeof data !== 'string' || !/^iVBORw0KGgo[A-Za-z0-9+/]*={0,2}$/.test(data)) throw new Error('分享图片必须是 PNG Base64');
      const result = await filesystem.writeFile({
        path: 'timetables/' + filename(name) + '.png',
        data,
        directory: directoryCache,
        recursive: true
      });
      return share.share({ title:name, text:'知星时间表：' + name, files:[result.uri], dialogTitle:'分享时间表图片' });
    },
    async sharePlan(plan) {
      const name = String(plan?.name || '计划表');
      const result = await filesystem.writeFile({
        path: 'timetables/' + filename(name) + '.json',
        data: JSON.stringify(plan, null, 2),
        directory: directoryCache,
        encoding: encodingUtf8,
        recursive: true
      });
      return share.share({ title:name, text:'知星时间表：' + name, url:result.uri, dialogTitle:'分享计划表' });
    }
  };
}
