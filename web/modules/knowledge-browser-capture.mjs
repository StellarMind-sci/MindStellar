import {scopedKnowledgeKey} from './knowledge-account.mjs';
const recentKey = scopedKnowledgeKey('mindstellar.knowledge.recentDocuments.v1');
function recentIds() {
  try {
    const ids = JSON.parse(localStorage.getItem(recentKey) || '[]');
    return Array.isArray(ids) ? ids : [];
  } catch { return []; }
}

export function rememberKnowledgeDocument(id) {
  try { localStorage.setItem(recentKey, JSON.stringify([id, ...recentIds().filter(item => item !== id)].slice(0, 20))); } catch {}
}

export function isCaptureNote(doc) {
  return doc?.type === 'note' && !doc.deleted && !doc.nativeHidden && /\.(md|markdown|txt)$/i.test(doc.name);
}

function website(value) {
  try {
    const url = new URL(value);
    if (['http:', 'https:'].includes(url.protocol) && !url.username && !url.password) return url.href;
  } catch {}
  throw Error('请输入有效的网页地址。');
}

export function captureText({kind, title, text, url}) {
  const body = text.trim();
  if (!body) throw Error('正文为空，请选择有文字的网页内容。');
  const source = website(url);
  if (kind === 'page') return '# ' + (title.trim() || new URL(source).hostname) + '\n\n' + body + '\n\n来源：' + source;
  return body + '\n\n来源：' + (title.trim() ? title.trim() + ' · ' : '') + source;
}

export function chooseBrowserCapture(payload, {folders, docs, append, create}) {
  const box = document.querySelector('#browser-capture');
  if (box.open) throw Error('请先完成当前的知识库导入。');
  const form = box.querySelector('form'), fields = form.elements;
  const selection = payload.kind === 'selection', file = payload.kind === 'file';
  const label = file ? '保存下载文件' : selection ? '保存选中文字' : '保存网页';
  box.querySelector('h2').textContent = label;
  const order = recentIds();
  const rows = docs.filter(d => isCaptureNote(d) && (!d.welcome || d.dirty)).sort((a,b) => {
    const rank = d => { const i = order.indexOf(d.id); return i < 0 ? order.length : i; };
    return rank(a) - rank(b) || (b.modified || 0) - (a.modified || 0);
  }).slice(0, 20);
  const options = (control, entries) => control.replaceChildren(...entries.map(([value, text]) => new Option(text, value)));
  options(fields.target, [...rows.map(d => [d.id, d.name]), ['', '新建 Markdown 文档']]);
  fields.target.closest('label').hidden = !selection;
  options(fields.folder, folders.map(f => [f.id || '', f.name]));
  fields.pageTitle.value = payload.title || '';
  fields.text.value = payload.text || '';
  fields.url.value = payload.url || '';
  fields.pageTitle.closest('label').hidden = payload.kind !== 'page';
  fields.text.closest('label').hidden = file;
  fields.url.closest('label').hidden = file;
  fields.filename.value = file ? payload.file.name : ((payload.title || '').replace(/[<>:"/\\|?*\u0000-\u001f]/g, ' ').trim().slice(0, 120) || '网页摘录') + '.md';
  const destination = () => {
    const existing = selection && !!fields.target.value;
    fields.folder.closest('label').hidden = existing;
    fields.filename.closest('label').hidden = existing;
  };
  fields.target.onchange = destination;
  destination();
  const error = box.querySelector('[role=alert]');
  error.textContent = '';
  return new Promise(resolve => {
    let result = null, busy = false;
    fields.cancel.onclick = () => box.close();
    box.oncancel = event => { if (busy) event.preventDefault(); };
    box.onclose = () => { form.onsubmit = null; resolve(result); };
    form.onsubmit = async event => {
      event.preventDefault();
      if (busy) return;
      busy = true;
      fields.controls.disabled = true;
      fields.cancel.disabled = true;
      fields.submitCapture.disabled = true;
      error.textContent = '';
      try {
        const content = file ? '' : captureText({...payload, title:fields.pageTitle.value, text:fields.text.value, url:fields.url.value});
        if (selection && fields.target.value) result = await append(fields.target.value, content);
        else {
          let name = fields.filename.value.trim();
          if (!name || /[<>:"/\\|?*\u0000-\u001f]/.test(name) || /[. ]$/.test(name) || /^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(name)) throw Error('请换一个有效的文件名。');
          if (!file && !/\.md$/i.test(name)) name += '.md';
          const attachment = file && name !== payload.file.name
            ? new File([payload.file], name, {type:payload.file.type, lastModified:payload.file.lastModified}) : payload.file;
          result = await create({name, parentId:fields.folder.value || null, file:file ? attachment : null, text:content, url:file ? payload.url : website(fields.url.value)});
        }
        box.close();
      } catch (failure) {
        error.textContent = failure?.name === 'Error' && /[\u3400-\u9fff]/.test(failure.message) ? failure.message : '保存失败，请检查知识库目录或存储空间后重试。';
      } finally {
        busy = false;
        fields.controls.disabled = false;
        fields.cancel.disabled = false;
        fields.submitCapture.disabled = false;
      }
    };
    box.showModal();
  });
}
