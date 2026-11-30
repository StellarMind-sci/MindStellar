import {normalizeReminders,validateRule} from './reminders-domain.mjs';
export function normalizePresentation(value={}) {
 const next={...value};
 if(next.silent){next.sound=false;next.speech=false;}
 return next;
}
export function patchSelectedRules(state,ids,patch) {
 const allowed=['paused','location','note','timezone','presentation'];
 if(Object.keys(patch).some(key=>!allowed.includes(key)))throw Error('请选择可批量修改的字段');
 const selected=new Set(ids),data=normalizeReminders(state.reminders);
 const rules=data.rules.map(rule=>{
  if(!selected.has(rule.id))return rule;
  const next={...rule,...patch};
  if(patch.presentation)next.presentation=normalizePresentation({...data.settings,...rule.presentation,...patch.presentation});
  validateRule(next);
  return next;
 });
 state.reminders={...data,rules};
}
