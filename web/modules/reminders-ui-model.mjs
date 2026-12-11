export const repeatPresets = {once:'一次性',daily:'每天',weekdays:'工作日','odd-weeks':'单周','even-weeks':'双周','month-end':'每月底',custom:'自定义'};
export function repeatPreset(repeat={}) {
  if (repeat.until || repeat.count || (repeat.frequency==='weekdays' && JSON.stringify(repeat.weekdays)!=='[1,2,3,4,5]')) return 'custom';
  return Object.hasOwn(repeatPresets,repeat.frequency) ? repeat.frequency : 'custom';
}
export function reminderError(error) {
  const message=String(error?.message || error || '');
  if (/^[\u3400-\u9fff]/u.test(message) && !/[a-z]{4,}/i.test(message)) return message;
  if (/quota|storage|disk/i.test(message)) return '保存失败：浏览器存储空间不足或不可用。请释放空间后重试。';
  if (/timezone|time zone/i.test(message)) return '时区不可用，请在高级选项中重新选择城市。';
  if (/source/i.test(message)) return '关联对象不可用，请重新选择对象后保存。';
  return '操作未完成，请检查填写内容后重试；若仍失败，请刷新页面。';
}
export function timezoneOptions(current='') {
  const common={'':'跟随设备','Asia/Shanghai':'中国 · 北京 / 上海','Asia/Tokyo':'日本 · 东京','Asia/Hong_Kong':'中国 · 香港','Asia/Taipei':'中国 · 台北','Asia/Singapore':'新加坡','Asia/Seoul':'韩国 · 首尔','Europe/London':'英国 · 伦敦','Europe/Paris':'法国 · 巴黎','America/New_York':'美国 · 纽约','America/Los_Angeles':'美国 · 洛杉矶','Australia/Sydney':'澳大利亚 · 悉尼',UTC:'协调世界时'};
  const all=typeof Intl.supportedValuesOf==='function'?Intl.supportedValuesOf('timeZone'):[];
  for(const zone of all) if(!common[zone]) { let name='';try{name=new Intl.DateTimeFormat('zh-CN',{timeZone:zone,timeZoneName:'long'}).formatToParts(new Date()).find(x=>x.type==='timeZoneName')?.value || '';}catch{}common[zone]=`${name} · ${zone.replaceAll('_',' ')}`; }
  if(current && !common[current]) {try{new Intl.DateTimeFormat('zh-CN',{timeZone:current});common[current]=current;}catch{}}
  return common;
}
