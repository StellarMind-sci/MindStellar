import {SKILL_TOOLS,isSkillTool,skillPreview,skillReadContext,projectSkillPreview} from './skill-tree-advisor.mjs';
import {LIBRARY_CAPABILITY_NAMES,libraryCapabilities,libraryReadAllowed} from './advisor-module-policy.mjs';
import {normalizeSettings,BASE_TABS,OPTIONAL_TABS,PLUGIN_ID} from './settings-state.mjs';
import {DEFAULT_SYSTEM_PROMPT,migrateAdvisorPrompts,availableAdvisorStyles,BUILTIN_STYLES} from './ai-advisor-prompts.mjs';
import { upsertSleepRecord, upsertExerciseRecord, deleteHealthRecord } from './health-experience.mjs';
import { normalizeTimetable, SCHEMA } from './timetable-codec.mjs';
import { createPlan } from './timetable-workspace.mjs';

// Pure domain boundary. Persistence, credentials, notifications and scheduling
// belong to the host. Model input can only select these fixed business tools.
const CATEGORIES = ['learning', 'timetable', 'health', 'events', 'plugins', 'settings'];
const PLUGINS = ['knowledge-base', 'skill-tree', 'ai-advisor'];
const BLOCKS = ['learning', 'goals', 'subjects', 'scores', 'health', 'tasks', 'logs', 'events'];
const EVENTS = ['timer.ended', 'job.executed', 'session.completed', 'task.completed', 'event.completed', 'health.recorded', 'timetable.changed', 'data.changed', 'app.opened', 'report.opened', 'skill.milestone'];
const UNSAFE = new Set(['__proto__', 'constructor', 'prototype']);
const SECRET = /^(?:api[-_]?key|key|token|session[-_]?token|access[-_]?token|refresh[-_]?token|authorization|credential[s]?|password|secret|secret[-_]?key|sttApiKey|usageApiKey)$/i;
const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const array = value => Array.isArray(value) ? value : [];
const own = (value, key) => Object.hasOwn(value, key);

function checkJSON(value, ancestors = new Set(), depth = 0) {
  if (depth > 40) throw new Error('Input nesting limit');
  if (value === null || ['string', 'boolean'].includes(typeof value)) return;
  if (typeof value === 'number' && Number.isFinite(value)) return;
  if (typeof value !== 'object' || ancestors.has(value)) throw new Error('Expected finite plain JSON');
  const proto = Object.getPrototypeOf(value);
  if (Array.isArray(value) ? proto !== Array.prototype : proto !== Object.prototype && proto !== null) throw new Error('Unsafe input prototype');
  ancestors.add(value);
  for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
    if (Array.isArray(value) && key === 'length') continue;
    if (UNSAFE.has(key) || !own(descriptor, 'value')) throw new Error('Unsafe input property: ' + key);
    checkJSON(descriptor.value, ancestors, depth + 1);
  }
  ancestors.delete(value);
}
function copy(value) { return value == null ? value : JSON.parse(JSON.stringify(value)); }
function publicJSON(value, depth = 0) {
  if (depth > 40) return null;
  if (value == null || typeof value !== 'object') return value;
  if (Array.isArray(value)) return value.map(item => publicJSON(item, depth + 1));
  const result = {};
  for (const [key, descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
    if (UNSAFE.has(key) || SECRET.test(key) || !own(descriptor, 'value')) continue;
    if (descriptor.value !== undefined && typeof descriptor.value !== 'function') result[key] = publicJSON(descriptor.value, depth + 1);
  }
  return result;
}
function mergeShape(base, input) {
  if (!object(input)) return copy(base);
  const result = {};
  for (const [key, value] of Object.entries(base)) {
    const source = own(input, key) ? input[key] : undefined;
    result[key] = object(value) ? mergeShape(value, source) : source === undefined ? copy(value) : publicJSON(source);
  }
  return result;
}
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (object(value)) return '{' + Object.keys(value).sort().map(key => JSON.stringify(key) + ':' + canonical(value[key])).join(',') + '}';
  return JSON.stringify(value);
}
function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) throw new Error('Invalid calendar date');
  const date = new Date(value + 'T12:00:00Z');
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 10) !== value) throw new Error('Invalid calendar date');
  return value;
}
function minutes(value) {
  if (typeof value !== 'string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value)) throw new Error('Invalid HH:MM time');
  const [hour, minute] = value.split(':').map(Number); return hour * 60 + minute;
}
function timestamp(value) {
  const date = new Date(value);
  if (value == null || !Number.isFinite(date.getTime())) throw new Error('Invalid now/timestamp');
  return date.toISOString();
}
function identifier(prefix) {
  return prefix + '-' + (globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2));
}
const str = (extra = {}) => ({ type: 'string', ...extra });
const num = (min, max, integer = false) => ({ type: integer ? 'integer' : 'number', minimum: min, maximum: max });
const bool = { type: 'boolean' };
const enumeration = values => str({ enum: values });
const strings = { type: 'array', items: str() };
const obj = (properties, required = []) => ({ type: 'object', properties, required, additionalProperties: false });
const date = str({ format: 'date' }), time = str({ pattern: '^(?:[01]\\d|2[0-3]):[0-5]\\d$' });
const rangeSchema = obj({ start: date, end: date }, ['start', 'end']);
const weekRule = obj({ mode: enumeration(['all', 'odd', 'even', 'custom']), weeks: { type: 'array', items: num(1, 52, true) } }, ['mode']);
const scheduleSchema = obj({ type: enumeration(['once', 'daily', 'weekly']), at: str({ format: 'date-time' }), time, weekdays: { type: 'array', items: num(1, 7, true), uniqueItems: true } }, ['type']);
const taskFields = { title: str({ minLength: 1 }), subject: str(), priority: enumeration(['low', 'medium', 'high']), deadline: { anyOf: [date, { type: 'null' }] }, skillNodes: strings };
const courseFields = { courseName: str({ minLength: 1 }), teacher: str(), location: str(), weekday: num(1,7,true), startPeriod: num(1,20,true), endPeriod: num(1,20,true), startTime: time, endTime: time, weeks: { type:'array', items:num(1,52,true), minItems:1 }, weekType: enumeration(['all','odd','even']), className:str(), note:str() };
const cardFields = { title:str({minLength:1}), category:str(), color:str(), startTime:time, endTime:time, location:str(), participants:str(), note:str(), teacher:str(), className:str(), weekdays:{type:'array',items:num(1,7,true),minItems:1,uniqueItems:true}, weekRule };
const sleepFields = { date, bedtime: time, wakeup: time, quality: enumeration(['poor','fair','good']) };
const exerciseFields = { date, type: str({minLength:1}), duration: num(1,600,true), intensity: enumeration(['low','medium','high']), note:str() };
const jobFields = { title:str({minLength:1}), prompt:str({minLength:1}), schedule:scheduleSchema, enabled:bool };
const knowledgeFields = {nodeId:str({minLength:1}),front:str({minLength:1}),back:str({minLength:1}),difficulty:num(1,5,true),tags:strings,source:str()};
const conditionSchema = obj({type:enumeration(['daily-goal-below']),thresholdPercent:num(0,100),before:time},['type','thresholdPercent','before']);
const autonomyFields = {
  enabled:bool, intervalMinutes:num(1,10080,true), frequency:enumeration(['interval','events','both']),
  timeWindow:obj({start:time,end:time},['start','end']), events:{type:'array',items:enumeration(EVENTS),uniqueItems:true},
  conditions:{type:'array',items:conditionSchema}, capabilities:strings,
  budget:obj({maxRunsPerDay:{anyOf:[num(1,100000,true),{type:'null'}]},maxTokensPerDay:{anyOf:[num(1,100000000,true),{type:'null'}]}}),
};
const PAGE_FIELDS = ['defaultPage','enabledModules','visibleTabs','tabOrder'];
const settingsFields = {
 pages:{defaultPage:enumeration([...BASE_TABS,...OPTIONAL_TABS,PLUGIN_ID]),enabledModules:{type:'array',items:enumeration(OPTIONAL_TABS),uniqueItems:true},visibleTabs:{type:'array',items:enumeration([...BASE_TABS,...OPTIONAL_TABS,PLUGIN_ID]),uniqueItems:true},tabOrder:{type:'array',items:enumeration([...BASE_TABS,...OPTIONAL_TABS,PLUGIN_ID]),uniqueItems:true}},
 goals:{dailyHours:num(0,24),dailyTasks:num(0,1000,true)},
 advisor:{advisorName:str({minLength:1}),style:str({minLength:1,description:'supportive, coach, analyst, or an existing custom style ID'}),systemPrompt:str({minLength:1,description:'System prompt template; {name} expands to the advisor name'}),notifications:obj({enabled:bool}),voice:obj({enabled:bool,rate:num(0.1,10),pitch:num(0,2)})},
};
const settingsSection=enumeration(Object.keys(settingsFields));
const TOOLS = [
  ...SKILL_TOOLS,
  ['settings_read','settings','读取获准的软件设置（pages页面、goals学习目标、advisor顾问偏好）；目标同时需要learning权限',obj({section:settingsSection},['section'])],
  ['settings_update','settings','预览软件设置修改；确认后生效。pages仅页面导航，goals仅学习目标，advisor仅名称/风格/提示词/通知/朗读偏好，不得更改权限或连接',obj({section:settingsSection,changes:obj({...settingsFields.pages,...settingsFields.goals,...settingsFields.advisor})},['section','changes'])],
  ['information_read',null,'读取获准的信息库类别',obj({categories:{type:'array',items:enumeration(CATEGORIES),uniqueItems:true}})],
  ['task_create','learning','预览新建学习任务',obj(taskFields,['title'])],
  ['task_update','learning','预览编辑学习任务',obj({id:str({minLength:1}),...taskFields},['id'])],
  ['timetable_update_course','timetable','预览编辑课程（节次/周次格式）',obj({id:str({minLength:1}),...courseFields},['id'])],
  ['timetable_update_plan_block','timetable','预览编辑计划表 cards 中的块',obj({planId:str({minLength:1}),blockId:str({minLength:1}),...cardFields},['planId','blockId'])],
  ['sleep_create','health','预览添加睡眠记录',obj(sleepFields,['date','bedtime','wakeup','quality'])],
  ['sleep_update','health','预览编辑睡眠记录',obj({id:str({minLength:1}),...sleepFields},['id'])],
  ['sleep_delete','health','预览删除睡眠记录',obj({id:str({minLength:1})},['id'])],
  ['exercise_create','health','预览添加运动记录（+2 SP）',obj(exerciseFields,['date','type','duration','intensity'])],
  ['exercise_update','health','预览编辑运动记录',obj({id:str({minLength:1}),...exerciseFields},['id'])],
  ['exercise_delete','health','预览删除运动记录',obj({id:str({minLength:1})},['id'])],
  ['keydate_create','events','预览添加关键日期',obj({label:str({minLength:1}),date},['label','date'])],
  ['keydate_update','events','按旧数据数组 index 预览编辑关键日期',obj({index:num(0,100000,true),label:str({minLength:1}),date},['index'])],
  ['keydate_delete','events','按旧数据数组 index 预览删除关键日期',obj({index:num(0,100000,true)},['index'])],
  ['event_create','events','预览添加事务',obj({title:str({minLength:1}),date,priority:taskFields.priority},['title','date'])],
  ['event_update','events','预览编辑事务',obj({id:str({minLength:1}),title:str({minLength:1}),date,priority:taskFields.priority,completed:bool},['id'])],
  ['event_delete','events','预览删除事务',obj({id:str({minLength:1})},['id'])],
  ['plugin_install','plugins','预览安装并启用已知插件',obj({id:enumeration(PLUGINS)},['id'])],
  ['report_annotate',null,'预览按不可变日期范围的报告块批量红笔批注',obj({range:rangeSchema,annotations:{type:'array',minItems:1,items:obj({blockId:enumeration(BLOCKS),comment:str({minLength:1}),score:num(0,100)},['blockId','comment','score'])},score:num(0,100)},['range','annotations'])],
  ['reminder',null,'预览提醒；确认后交由主执行者通知',obj({text:str({minLength:1})},['text'])],
  ['jobs_create',null,'预览新建独立定时工作',obj(jobFields,['title','prompt','schedule'])],
  ['jobs_update',null,'预览编辑定时工作',obj({id:str({minLength:1}),...jobFields},['id'])],
  ['jobs_cancel',null,'预览取消定时工作，保留历史',obj({id:str({minLength:1})},['id'])],
  ['trigger_config',null,'预览配置自主行动',obj(autonomyFields)],
  ['knowledge_create_card','plugins','预览在已安装知识库中创建真实复习卡片',obj(knowledgeFields,['nodeId','front','back'])],
  ['knowledge_update_card','plugins','预览编辑知识库卡片内容，保留复习历史',obj({id:str({minLength:1}),...knowledgeFields},['id'])],
  ['skill_update_note','plugins','预览编辑已安装技能树进度备注',obj({nodeId:str({minLength:1}),manualNotes:str()},['nodeId','manualNotes'])],
];
const TOOL_MAP = new Map(TOOLS.map(([name,category,description,parameters]) => [name,{name,category,description,parameters}]));
function validateSchema(value, schema, label = 'arguments') {
  if (schema.anyOf) {
    for (const variant of schema.anyOf) { try { validateSchema(value,variant,label); return; } catch {} }
    throw new Error('Invalid ' + label);
  }
  if (schema.type === 'null') { if (value !== null) throw new Error('Invalid ' + label); return; }
  if (schema.type === 'object') {
    if (!object(value)) throw new Error('Expected object ' + label);
    for (const key of schema.required || []) if (!own(value,key)) throw new Error('Missing ' + label + '.' + key);
    for (const key of Object.keys(value)) {
      if (!own(schema.properties,key)) throw new Error('Unknown field ' + label + '.' + key);
      validateSchema(value[key],schema.properties[key],label + '.' + key);
    }
  } else if (schema.type === 'array') {
    if (!Array.isArray(value) || value.length < (schema.minItems || 0)) throw new Error('Invalid array ' + label);
    value.forEach(item => validateSchema(item,schema.items,label));
    if (schema.uniqueItems && new Set(value.map(canonical)).size !== value.length) throw new Error('Duplicate ' + label);
  } else if (schema.type === 'number' || schema.type === 'integer') {
    if (typeof value !== 'number' || !Number.isFinite(value) || schema.type === 'integer' && !Number.isInteger(value) || value < schema.minimum || value > schema.maximum) throw new Error('Invalid number ' + label);
  } else if (typeof value !== schema.type) throw new Error('Invalid type ' + label);
  if (schema.enum && !schema.enum.includes(value)) throw new Error('Unknown ' + label);
  if (schema.minLength && !value.trim()) throw new Error('Empty ' + label);
  if (schema.format === 'date') validDate(value);
  if (schema.pattern && !new RegExp(schema.pattern).test(value)) throw new Error('Invalid ' + label);
}

export function createAdvisorDefaults() {
  return {
    version:1,
    config:{
      advisorName:'AI 顾问',provider:'openai',providerId:'openai',model:'',baseUrl:'',protocol:'openai',region:'global',
      style:'supportive',customStyles:[],hiddenStyles:[],stylePromptOverrides:{supportive:null,coach:null,analyst:null},systemPrompt:DEFAULT_SYSTEM_PROMPT,
      authMode:'api-key',accountId:'',connectionId:'',maxTokens:null,connection:{configured:false,credentialStored:false,cleanupRequired:false,status:'disconnected',error:null,checkedAt:null,models:[]},
      notifications:{enabled:false},interactiveCards:true,browserImportantPolicy:'ask',
      libraryPermissionsVersion:1,capabilities:[...TOOLS.map(item => item[0]),...LIBRARY_CAPABILITY_NAMES], permissions:{...Object.fromEntries(CATEGORIES.map(category => [category,category!=='settings'])),browserRead:false,browserOperate:false},
      autonomy:{enabled:false,intervalMinutes:60,frequency:'interval',timeWindow:{start:'09:00',end:'22:00'},events:[],conditions:[],capabilities:TOOLS.map(item => item[0]),budget:{maxRunsPerDay:null,maxTokensPerDay:null}},
      voice:{enabled:false,voiceURI:'',rate:1,pitch:1,stt:{mode:'off',consent:false,browserConsent:false,rememberedModelConsent:'',provider:'',model:'',baseUrl:'',protocol:'openai',region:'global'}},
    },
    messages:[],proposals:[],annotations:[],jobs:[],activity:[],conversations:[{id:'default',title:'日常对话'}],activeConversationId:'default',
    usage:{inputTokens:0,outputTokens:0,totalTokens:0,daily:{}},
    window:{x:null,y:null,width:440,height:600,minimized:false,maximized:false,dock:'none',launcher:{x:null,y:null}},
  };
}
function normalizeConfig(input) {
  const config = migrateAdvisorPrompts(mergeShape(createAdvisorDefaults().config,input));
  if (input?.providerId && !input.provider) config.provider = input.providerId;
  config.providerId = config.provider;
  config.hiddenStyles=array(config.hiddenStyles).filter(id=>['supportive','coach','analyst'].includes(id));
  if(!availableAdvisorStyles(config).length)config.hiddenStyles=[];
  if(!availableAdvisorStyles(config).some(([id])=>id===config.style))config.style=availableAdvisorStyles(config)[0][0];
  config.interactiveCards=config.interactiveCards!==false;
  const libraryGrants=libraryCapabilities(input);
  config.capabilities = array(config.capabilities).filter(name => TOOL_MAP.has(name)||libraryGrants.includes(name));
  config.libraryPermissionsVersion=1;
  for (const category of CATEGORIES) config.permissions[category] = config.permissions[category] === true;
  config.permissions.browserRead = config.permissions.browserRead === true;
  config.permissions.browserOperate = config.permissions.browserRead && config.permissions.browserOperate === true;
  if(config.browserImportantPolicy !== 'ask') config.browserImportantPolicy = 'deny';
  config.autonomy.enabled = config.autonomy.enabled === true;
  config.autonomy.capabilities = array(config.autonomy.capabilities).filter(name => TOOL_MAP.has(name)||LIBRARY_CAPABILITY_NAMES.includes(name));
  config.autonomy.events = array(config.autonomy.events).filter(name => EVENTS.includes(name));
  config.autonomy.conditions = array(config.autonomy.conditions);
  return config;
}
export function normalizeAdvisorData(input = {}) {
  const defaults = createAdvisorDefaults(), source = object(input) ? input : {};
  const result = {...defaults,config:normalizeConfig(source.config)};
  for (const key of ['messages','proposals','annotations','jobs','activity']) result[key] = publicJSON(array(source[key]));
  result.conversations=publicJSON(array(source.conversations)).filter(c=>typeof c?.id==='string'&&typeof c.title==='string');
  if(!result.conversations.some(c=>c.id==='default'))result.conversations.unshift({id:'default',title:'日常对话'});
  for(const c of result.conversations)if(!c.titleSource&&/^新对话(?: \d+)?$/.test(c.title)){c.titleSource='placeholder';c.autoTitleState??='eligible';}
  result.activeConversationId=result.conversations.some(c=>c.id===source.activeConversationId)?source.activeConversationId:'default';
  for(const message of [...result.messages,...result.proposals])if(!result.conversations.some(c=>c.id===message.conversationId))message.conversationId='default';
  result.usage = mergeShape(defaults.usage,source.usage);
  result.usage.daily = publicJSON(object(source.usage?.daily) ? source.usage.daily : {});
  if(object(source.usage?.account))result.usage.account=publicJSON(source.usage.account);
  result.window = mergeShape(defaults.window,source.window);
  for (const annotation of result.annotations) if (annotation.range) freeze(annotation.range);
  for (const proposal of result.proposals) {
    if (proposal.args?.range) freeze(proposal.args.range);
    if (proposal.before) freeze(proposal.before);
  }
  return result;
}
function installed(state, id = 'ai-advisor') {
  const plugin = state.settings?.plugins?.[id];
  return plugin?.status === 'installed' && plugin.enabled === true;
}
// Plugin-derived text remains private after a plugin is disabled/uninstalled. Legacy provenance fails closed.
export function advisorHistoryPluginsAllowed(message,plugins={}){
  if(!message.contextCategories?.includes('plugins'))return true;
  return Array.isArray(message.contextPluginIds)&&message.contextPluginIds.every(id=>['knowledge-base','skill-tree'].includes(id)&&plugins[id]?.status==='installed'&&plugins[id]?.enabled===true);
}
function blockCategory(block) { return block === 'health' ? 'health' : block === 'events' ? 'events' : 'learning'; }
function authorize(state, name, args = {}) {
  if (!installed(state)) throw new Error('AI advisor plugin is not installed/enabled');
  const tool = TOOL_MAP.get(name); if (!tool) throw new Error('Unknown tool');
  const config = normalizeConfig(state.aiAdvisor?.config);
  if (!config.capabilities.includes(name)) throw new Error('Capability denied: ' + name);
  const categories = tool.category ? [tool.category] : name === 'report_annotate' ? args.annotations.map(item => blockCategory(item.blockId)) : [];
  if (name === 'report_annotate' && own(args,'score')) categories.push('learning');
  if (name.startsWith('settings_') && args.section === 'goals') categories.push('learning');
  for (const category of categories) if (!config.permissions[category]) throw new Error('Data permission denied: ' + category);
  const dependency = name.startsWith('knowledge_') ? 'knowledge-base' : isSkillTool(name) ? 'skill-tree' : null;
  if (dependency && !installed(state,dependency)) throw new Error('Required plugin is not installed/enabled: ' + dependency);
  return config;
}
export function getAdvisorTools(config) {
  const settings = normalizeConfig(config);
  return TOOLS.filter(([name,category]) => settings.capabilities.includes(name) && (!category || settings.permissions[category]))
    .map(([name,,description,parameters]) => ({type:'function',function:{name,description,parameters:copy(parameters)}}));
}
function knowledgeContext(value) {
  const result = {
    nodes:array(value?.nodes).map(item => pick(item,['id','parentId','name','type','desc','order'])),
    cards:array(value?.cards).map(item => ({...pick(item,['id','nodeId','front','back','difficulty','tags','source','createdAt','nextDueDate','lastIntervalDays','consecutiveCorrect','reviewCount']),history:array(item?.history).map(review => pick(review,['at','rating','intervalDays']))})),
    resources:array(value?.resources).map(item => pick(item,['id','nodeId','title','name','type','url','fileId','fileName','fileSize','mimeType','createdAt','progress','tags','note'])),
  };
  for (const resource of result.resources) {
    if (resource.url) {
      try {
        const url = new URL(resource.url);
        if (!['http:','https:'].includes(url.protocol) || url.username || url.password) delete resource.url;
      } catch { delete resource.url; }
    }
  }
  return result;
}
function pick(value, keys) {
  const result = {};
  // Known leaf fields cannot smuggle arbitrary objects/history through a scalar
  // or primitive-list slot. Structured fields are projected separately below.
  const scalar = item => item === null || ['string','boolean'].includes(typeof item) || typeof item === 'number' && Number.isFinite(item);
  for (const key of keys) {
    if (UNSAFE.has(key) || SECRET.test(key) || value == null) continue;
    const descriptor = Object.getOwnPropertyDescriptor(value,key);
    if (!descriptor || !own(descriptor,'value')) continue;
    if (scalar(descriptor.value)) result[key] = descriptor.value;
    else if (Array.isArray(descriptor.value)) result[key] = descriptor.value.filter(scalar);
  }
  return result;
}
function timetableContext(value = {}) {
  const result = pick(value,['selectedSemesterId','selectedPlanId']);
  result.semesters = array(value.semesters).map(item => pick(item,['id','name','startDate','endDate','createdAt','updatedAt']));
  result.courses = array(value.courses).map(item => pick(item,['id','semesterId',...Object.keys(courseFields),'createdAt','updatedAt']));
  result.plans = array(value.plans).map(plan => {
    const next = pick(plan,['id','name','icon','color','template','active','archived','startDate','endDate','weekStartsOn','weekCount','timelineMode','createdAt','updatedAt']);
    next.timeline = array(plan.timeline).map(slot => pick(slot,['id','label','startTime','endTime','hidden']));
    next.cards = array(plan.cards).map(card => {
      const record = pick(card,['id','type',...Object.keys(cardFields),'createdAt','updatedAt']);
      if (object(card.weekRule)) record.weekRule = pick(card.weekRule,['mode','weeks']);
      record.display = pick(card.display,['title','color','category','note','weekdays','location','teacher','weeks','time','startTime','endTime','participants','className']);
      record.exceptions = array(card.exceptions).map(item => pick(item,['action','week','weekday','weekdays','date']));
      return record;
    });
    return next;
  });
  return result;
}
function skillContext(value = {}) {
  const result = {};
  for (const [id,progress] of Object.entries(value)) {
    if (UNSAFE.has(id) || own(Object.prototype,id)) continue;
    result[id] = pick(progress,['hoursAccumulated','spInjected','manualNotes','unlocked']);
    result[id].history = array(progress.history).map(item => pick(item,['date','hours','source']));
  }
  return result;
}
function dayRecordsContext(value = {}) {
  const result = {};
  for (const [day,descriptor] of Object.entries(Object.getOwnPropertyDescriptors(value))) {
    try { validDate(day); } catch { continue; }
    if (own(descriptor,'value')) result[day] = pick(descriptor.value,['systemScore','aiScore','aiScoreNote','goalSettled']);
  }
  return result;
}
export function readAdvisorContext(state, config = state.aiAdvisor?.config) {
  const settings = normalizeConfig(config), result = {};
  if (settings.permissions.learning) result.learning = {
    tasks:array(state.tasks).map(item => pick(item,['id','title','subject','priority','deadline','skillNodes','completed','completedAt','createdAt'])),
    sessions:array(state.sessions).map(item => pick(item,['id','mode','taskId','startAt','endAt','durationSec','focus','log','skillNodes'])),
    goals:pick(state.goals,['dailyHours','dailyTasks']),dayRecords:dayRecordsContext(state.dayRecords || {}),
    sp:typeof state.sp === 'number' && Number.isFinite(state.sp) ? state.sp : null,
    streak:pick(state.streak,['count','lastActiveDate','protectedDates','repairedDates']),
    spHistory:array(state.spHistory).map(item => pick(item,['date','delta','reason','balance'])),
  };
  if (settings.permissions.timetable) result.timetable = timetableContext(state.timetable || {});
  if (settings.permissions.health) result.health = {
    sleepRecords:array(state.sleepRecords).map(item => pick(item,['id',...Object.keys(sleepFields),'durationHr'])),
    exerciseRecords:array(state.exerciseRecords).map(item => pick(item,['id',...Object.keys(exerciseFields)])),
  };
  if (settings.permissions.events) result.events = {
    keyDates:array(state.keyDates).map(item => pick(item,['label','date'])),
    events:array(state.events).map(item => ({...pick(item,['id','title','date','priority','completed','completedAt','createdAt']),records:array(item.records).map(record => pick(record,['date','time','text']))})),
  };
  if (settings.permissions.plugins) {
    const catalog = {}, pluginData = {};
    for (const id of PLUGINS) {
      catalog[id] = pick(state.settings?.plugins?.[id],['status','enabled','version']);
      if (id === 'knowledge-base' && installed(state,id) && libraryReadAllowed(settings) && state.pluginData?.[id] !== undefined) pluginData[id] = knowledgeContext(state.pluginData[id]);
      if (id === 'skill-tree' && installed(state,id) && settings.capabilities.includes('skill_node_read') && state.pluginData?.[id] !== undefined) pluginData[id] = {nodes:array(state.pluginData[id].nodes).map(item => pick(item,['id','name','type','description','parentId']))};
    }
    result.plugins = {catalog,pluginData};
    if (installed(state,'skill-tree')) result.plugins.skillTree = publicJSON(skillReadContext(state,config));
  }
  if (settings.permissions.settings) result.settings = settingsContext(state,settings);
  return result;
}

function annotationContext(value, settings) {
  return array(value).filter(item => object(item) && BLOCKS.includes(item.blockId) && settings.permissions[blockCategory(item.blockId)] && item.status === 'approved' && typeof item.comment === 'string' && typeof item.score === 'number' && item.score >= 0 && item.score <= 100)
    .flatMap(item => {
      const range = pick(item.range,['start','end']);
      try { validateRange(range); } catch { return []; }
      return [{...pick(item,['id','blockId','comment','score','createdAt','advisorName','status']),range}];
    });
}
function projectStoredContext(data, settings) {
  const source = {
    tasks:data?.learning?.tasks,sessions:data?.learning?.sessions,goals:data?.learning?.goals,dayRecords:data?.learning?.dayRecords,
    sp:data?.learning?.sp,streak:data?.learning?.streak,spHistory:data?.learning?.spHistory,
    timetable:data?.timetable,sleepRecords:data?.health?.sleepRecords,exerciseRecords:data?.health?.exerciseRecords,
    keyDates:data?.events?.keyDates,events:data?.events?.events,
    settings:{plugins:data?.plugins?.catalog},pluginData:data?.plugins?.pluginData,skillProgress:data?.plugins?.skillProgress,
  };
  const context = readAdvisorContext(source,settings);
  if (settings.permissions.settings && object(data?.settings)) context.settings = projectSettings(data.settings,settings);
  return Object.fromEntries(CATEGORIES.filter(category => own(data || {},category) && own(context,category)).map(category => [category,context[category]]));
}
function previewSnapshot(value, name, proposalId, settings) {
  const snapshot = object(value) ? value : {}, category = TOOL_MAP.get(name).category;
  if (category && !settings.permissions[category]) return {};
  if (name === 'settings_update') return projectSettings(snapshot,settings);
  if (name.startsWith('task_')) return {tasks:readAdvisorContext(snapshot,settings).learning.tasks};
  if (name.startsWith('timetable_')) return {timetable:timetableContext(snapshot.timetable || {})};
  if (name.startsWith('sleep_')) return {sleepRecords:readAdvisorContext(snapshot,settings).health.sleepRecords};
  if (name.startsWith('exercise_')) {
    const result = {exerciseRecords:readAdvisorContext(snapshot,settings).health.exerciseRecords};
    if (settings.permissions.learning) {
      const learning = readAdvisorContext(snapshot,settings).learning;
      result.sp = learning.sp; result.spHistory = learning.spHistory;
    }
    return result;
  }
  if (name.startsWith('keydate_')) return {keyDates:readAdvisorContext(snapshot,settings).events.keyDates};
  if (name.startsWith('event_')) return {events:readAdvisorContext(snapshot,settings).events.events};
  if (name === 'plugin_install') return {plugins:Object.fromEntries(PLUGINS.map(id => [id,pick(snapshot.plugins?.[id],['status','enabled','visible','version'])]))};
  if (name.startsWith('knowledge_')) return {knowledgeBase:knowledgeContext(snapshot.knowledgeBase)};
  if (isSkillTool(name)) return projectSkillPreview(snapshot,settings);
  if (name === 'report_annotate') return {
    range:pick(snapshot.range,['start','end']),annotations:annotationContext(snapshot.annotations,settings),
    data:projectStoredContext(snapshot.data,settings),
  };
  // These controls have no category provenance. Omit unclassified free text
  // after any permission is revoked; the host owns conversation inheritance.
  const textAllowed = CATEGORIES.filter(key => key !== 'settings').every(key => settings.permissions[key]);
  if (name === 'reminder') return {activity:array(snapshot.activity).filter(item => item?.id === 'record-' + proposalId && item.type === 'reminder').map(item => pick(item,['id','type','status','createdAt',...(textAllowed ? ['text'] : [])]))};
  if (name.startsWith('jobs_')) return {jobs:array(snapshot.jobs).map(job => ({
    ...pick(job,['id','status','createdAt','updatedAt','lastRunAt','cancelledAt',...(textAllowed ? ['title','prompt'] : [])]),
    schedule:pick(job?.schedule,['type','at','time','weekdays']),
  }))};
  if (name === 'trigger_config') {
    const autonomy = snapshot.autonomy || {};
    return {autonomy:{
      ...pick(autonomy,['enabled','intervalMinutes','frequency']),timeWindow:pick(autonomy.timeWindow,['start','end']),
      events:array(autonomy.events).filter(type => EVENTS.includes(type)),
      conditions:array(autonomy.conditions).filter(item => item?.type === 'daily-goal-below').map(item => pick(item,['type','thresholdPercent','before'])),
      capabilities:array(autonomy.capabilities).filter(tool => TOOL_MAP.has(tool)),budget:pick(autonomy.budget,['maxRunsPerDay','maxTokensPerDay']),
    }};
  }
  throw new Error('Unknown preview tool');
}

/** Detached model-facing projection, NOT an approval/conflict snapshot. Pass
 * current config explicitly; missing permissions/capabilities fail closed.
 * Local proposals must remain intact and are the only input to apply.
 */
export function projectAdvisorToolPreview(proposal, config) {
  checkJSON(proposal);
  if (!object(proposal) || !TOOL_MAP.has(proposal.tool) || ['information_read','settings_read'].includes(proposal.tool)) throw new Error('Unknown preview tool');
  if (config !== undefined) checkJSON(config);
  const settings = normalizeConfig(config);
  settings.capabilities = array(config?.capabilities).filter(name => TOOL_MAP.has(name));
  settings.permissions = Object.fromEntries(CATEGORIES.map(category => [category,config?.permissions?.[category] === true]));
  const result = {...pick(proposal,['id','status','tool','createdAt','decidedAt']),before:{},after:{}};
  if (!settings.capabilities.includes(proposal.tool)) return result;
  result.before = previewSnapshot(proposal.before,proposal.tool,proposal.id,settings);
  result.after = previewSnapshot(proposal.after,proposal.tool,proposal.id,settings);
  if (proposal.tool.startsWith('exercise_') && settings.permissions.health) {
    const before = proposal.before?.sp, after = proposal.after?.sp;
    const numeric = value => ['number','string'].includes(typeof value) && String(value).trim() && Number.isFinite(Number(value));
    if (numeric(before) && numeric(after)) result.spDelta = Number(after) - Number(before);
  }
  return result;
}

function normalizeCall(call) {
  checkJSON(call);
  if (!object(call)) throw new Error('Expected toolCall');
  const name = String(call.name || call.function?.name || '').replaceAll('.','_');
  if (!TOOL_MAP.has(name)) throw new Error('Unknown tool: ' + name);
  let args = call.arguments ?? call.args ?? call.function?.arguments ?? {};
  if (typeof args === 'string') { try { args = JSON.parse(args); } catch { throw new Error('Tool arguments must be JSON'); } }
  checkJSON(args);
  validateSchema(args,TOOL_MAP.get(name).parameters);
  if (name === 'settings_update') {
    validateSchema(args.changes,obj(settingsFields[args.section]));
    if (!Object.keys(args.changes).length || Object.values(args.changes).some(value => object(value) && !Object.keys(value).length)) throw new Error('Empty settings changes');
  }
  for (const id of [args.id,args.nodeId,args.planId,args.blockId,...array(args.skillNodes)]) {
    if (id !== undefined && (UNSAFE.has(id) || own(Object.prototype,id))) throw new Error('Unsafe record/node identifier');
  }
  return {name,args:copy(args)};
}
function validateRange(range) {
  validDate(range.start); validDate(range.end);
  if (range.start > range.end || (Date.parse(range.end) - Date.parse(range.start)) / 86400000 > 3660) throw new Error('Invalid report range');
}
function validateAutonomy(value) {
  checkJSON(value); validateSchema(value,obj(autonomyFields));
  if (value.timeWindow && value.timeWindow.start === value.timeWindow.end) throw new Error('Time window cannot be empty');
  if (value.capabilities?.some(name => !TOOL_MAP.has(name))) throw new Error('Unknown autonomy capability');
}
function reportInputs(state,args) {
  const result = {range:copy(args.range),annotations:publicJSON(array(state.aiAdvisor?.annotations))};
  const permissions = Object.fromEntries(CATEGORIES.map(category => [category,false]));
  for (const annotation of args.annotations) permissions[blockCategory(annotation.blockId)] = true;
  if (own(args,'score')) permissions.learning = true;
  result.data = readAdvisorContext(state,{permissions});
  return result;
}
function advisorPreferences(config) {
  return {...pick(config,['advisorName','style','systemPrompt']),notifications:pick(config?.notifications,['enabled']),voice:pick(config?.voice,['enabled','rate','pitch'])};
}
function projectSettings(value,config) {
  const result={};
  if (!config.permissions.settings) return result;
  if (object(value?.pages)) result.pages=pick(value.pages,PAGE_FIELDS);
  if (object(value?.goals) && config.permissions.learning) result.goals=pick(value.goals,['dailyHours','dailyTasks']);
  if (object(value?.advisor)) result.advisor=advisorPreferences(value.advisor);
  return result;
}
function settingsContext(state,config) {
  return projectSettings({pages:pick(normalizeSettings(state.settings),PAGE_FIELDS),goals:pick(state.goals,['dailyHours','dailyTasks']),advisor:advisorPreferences(normalizeConfig(state.aiAdvisor?.config))},config);
}
function mutateSettings(draft,{section,changes}) {
  if (section === 'pages') {
    const normalized=normalizeSettings({...draft.settings,...changes});
    if (own(changes,'defaultPage') && normalized.defaultPage !== changes.defaultPage) throw new Error('Unavailable default page');
    for (const key of ['visibleTabs','tabOrder']) if (changes[key]?.some(tab => !normalized.visibleTabs.includes(tab))) throw new Error('Unavailable navigation tab');
    draft.settings={...draft.settings,...pick(normalized,PAGE_FIELDS)};
  } else if (section === 'goals') {
    draft.goals={...draft.goals,...changes};
  } else {
    const config=draft.aiAdvisor.config;
    if (changes.style && !availableAdvisorStyles(config).some(([id]) => id === changes.style)) throw new Error('Unknown advisor style');
    for (const key of ['advisorName','style','systemPrompt']) if (own(changes,key)) config[key]=changes[key];
    if (changes.notifications) config.notifications={...config.notifications,...changes.notifications};
    if (changes.voice) config.voice={...config.voice,...changes.voice};
  }
}
function view(state,name,args) {
  if (name === 'settings_update') return {[args.section]:settingsContext(state,normalizeConfig(state.aiAdvisor?.config))[args.section]};
  if (name.startsWith('task_')) return {tasks:publicJSON(array(state.tasks))};
  if (name.startsWith('timetable_')) return {timetable:publicJSON(state.timetable ?? null)};
  if (name.startsWith('sleep_')) return {sleepRecords:publicJSON(array(state.sleepRecords))};
  if (name.startsWith('exercise_')) return {exerciseRecords:publicJSON(array(state.exerciseRecords)),sp:state.sp ?? 0,spHistory:publicJSON(array(state.spHistory))};
  if (name.startsWith('keydate_')) return {keyDates:publicJSON(array(state.keyDates))};
  if (name.startsWith('event_')) return {events:publicJSON(array(state.events))};
  if (name === 'plugin_install') return {plugins:publicJSON(state.settings?.plugins || {})};
  if (name === 'report_annotate') return reportInputs(state,args);
  if (name === 'reminder') return {activity:publicJSON(array(state.aiAdvisor?.activity))};
  if (name.startsWith('jobs_')) return {jobs:publicJSON(array(state.aiAdvisor?.jobs))};
  if (name === 'trigger_config') return {autonomy:publicJSON(normalizeConfig(state.aiAdvisor?.config).autonomy)};
  if (name.startsWith('knowledge_')) return {knowledgeBase:knowledgeContext(state.pluginData?.['knowledge-base'])};
  if (name === 'skill_update_note') return {skillProgress:publicJSON(state.skillProgress || {})};
  throw new Error('No mutation view for ' + name);
}
function existing(list,id) {
  const item = array(list).find(item => item?.id === id);
  if (!item) throw new Error('Record no longer exists: ' + id);
  return item;
}
function without(input,fields) {
  return Object.fromEntries(Object.entries(input).filter(([key]) => !fields.includes(key)));
}
function clock(now) {
  const instant = new Date(timestamp(now));
  const match = typeof now === 'string' && now.match(/(Z|[+-]\d{2}:\d{2})$/);
  const zone = match ? match[1] : null;
  const offset = zone === 'Z' ? 0 : zone ? (zone[0] === '+' ? 1 : -1) * (Number(zone.slice(1,3)) * 60 + Number(zone.slice(4,6))) : -instant.getTimezoneOffset();
  const local = new Date(instant.getTime() + offset * 60000);
  const day = local.toISOString().slice(0,10), minute = local.getUTCHours() * 60 + local.getUTCMinutes();
  const suffix = offset === 0 ? 'Z' : (offset > 0 ? '+' : '-') + String(Math.floor(Math.abs(offset) / 60)).padStart(2,'0') + ':' + String(Math.abs(offset) % 60).padStart(2,'0');
  return {instant,day,minute,offset,weekday:local.getUTCDay() || 7,suffix};
}
function dayAt(value,current) {
  const instant = new Date(value);
  return Number.isFinite(instant.getTime()) ? new Date(instant.getTime() + current.offset * 60000).toISOString().slice(0,10) : null;
}
export function createAdvisorJob(input, {now = new Date(), id = identifier('job')} = {}) {
  checkJSON(input); validateSchema(input,obj(jobFields,['title','prompt','schedule']));
  const schedule = input.schedule;
  if (schedule.type === 'once') {
    if (typeof schedule.at !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(schedule.at)) throw new Error('once requires an explicit timestamp with zone');
    validDate(schedule.at.slice(0,10)); minutes(schedule.at.slice(11,16)); timestamp(schedule.at);
    if (own(schedule,'time') || own(schedule,'weekdays')) throw new Error('Unexpected once schedule fields');
  } else {
    minutes(schedule.time);
    if (own(schedule,'at')) throw new Error('Unexpected recurring timestamp');
    if (schedule.type === 'weekly') {
      if (!Array.isArray(schedule.weekdays) || !schedule.weekdays.length) throw new Error('weekly requires weekdays');
    } else if (own(schedule,'weekdays')) throw new Error('Unexpected daily weekdays');
  }
  if (typeof id !== 'string' || !id.trim() || UNSAFE.has(id)) throw new Error('Invalid job id');
  return {id,title:input.title.trim(),prompt:input.prompt.trim(),schedule:copy(schedule),status:input.enabled === false ? 'paused' : 'active',createdAt:timestamp(now),updatedAt:timestamp(now),lastRunAt:null};
}

function mutate(draft,name,args,proposalId,createdAt,calendarNow = createdAt) {
  const recordId = 'record-' + proposalId;
  if (name === 'settings_update') {
    mutateSettings(draft,args);
  } else if (name === 'task_create') {
    if (array(draft.tasks).some(item => item.id === recordId)) throw new Error('Duplicate task id');
    draft.tasks = [...array(draft.tasks),{id:recordId,title:args.title.trim(),subject:args.subject?.trim() || '其他',priority:args.priority || 'medium',deadline:args.deadline ?? null,skillNodes:args.skillNodes || [],completed:false,completedAt:null,createdAt}];
  } else if (name === 'task_update') {
    existing(draft.tasks,args.id);
    draft.tasks = draft.tasks.map(item => item.id === args.id ? {...item,...without(args,['id'])} : item);
  } else if (name === 'timetable_update_course') {
    const course = existing(draft.timetable?.courses,args.id);
    const semester = existing(draft.timetable?.semesters,course.semesterId);
    const updated = {...course,...without(args,['id']),updatedAt:createdAt};
    if (updated.startTime && updated.endTime && minutes(updated.startTime) >= minutes(updated.endTime)) throw new Error('Course end must follow start');
    const normalized = normalizeTimetable({schema:SCHEMA,semester,courses:[updated]},createdAt).courses[0];
    draft.timetable.courses = draft.timetable.courses.map(item => item.id === args.id ? {...item,...normalized} : item);
  } else if (name === 'timetable_update_plan_block') {
    const plan = existing(draft.timetable?.plans,args.planId), card = existing(plan.cards,args.blockId);
    const updated = {...card,...without(args,['planId','blockId']),updatedAt:createdAt};
    if (minutes(updated.startTime) >= minutes(updated.endTime)) throw new Error('Plan end must follow start');
    if (updated.weekRule?.mode === 'custom' && (!array(updated.weekRule.weeks).length || updated.weekRule.weeks.some(week => week > plan.weekCount))) throw new Error('Invalid plan teaching weeks');
    const normalized = createPlan({...plan,cards:[updated]},createdAt).cards[0];
    plan.cards = plan.cards.map(item => item.id === args.blockId ? {...item,...normalized} : item);
    plan.updatedAt = createdAt;
  } else if (name.startsWith('sleep_') || name.startsWith('exercise_')) {
    const kind = name.startsWith('sleep_') ? 'sleep' : 'exercise', key = kind === 'sleep' ? 'sleepRecords' : 'exerciseRecords';
    if (name.endsWith('_delete')) deleteHealthRecord(draft,kind,args.id);
    else {
      const editing = name.endsWith('_update');
      const input = editing ? {...existing(draft[key],args.id),...without(args,['id'])} : args;
      const fn = kind === 'sleep' ? upsertSleepRecord : upsertExerciseRecord;
      fn(draft,input,editing ? {editId:args.id,now:createdAt} : {id:recordId,now:createdAt});
    }
  } else if (name.startsWith('keydate_')) {
    const list = array(draft.keyDates);
    if (name === 'keydate_create') draft.keyDates = [...list,{label:args.label.trim(),date:args.date}];
    else {
      if (!list[args.index]) throw new Error('Key date no longer exists');
      draft.keyDates = name === 'keydate_delete' ? list.filter((_,index) => index !== args.index) : list.map((item,index) => index === args.index ? {...item,...without(args,['index'])} : item);
    }
  } else if (name.startsWith('event_')) {
    if (name === 'event_create') draft.events = [...array(draft.events),{id:recordId,title:args.title.trim(),date:args.date,priority:args.priority || 'medium',completed:false,completedAt:null,records:[],createdAt}];
    else {
      existing(draft.events,args.id);
      draft.events = name === 'event_delete' ? draft.events.filter(item => item.id !== args.id) : draft.events.map(item => {
        if (item.id !== args.id) return item;
        const updated = {...item,...without(args,['id'])};
        if (own(args,'completed')) updated.completedAt = args.completed ? item.completedAt || createdAt : null;
        return updated;
      });
    }
  } else if (name === 'plugin_install') {
    draft.settings ||= {}; draft.settings.plugins ||= {};
    draft.settings.plugins[args.id] = {...draft.settings.plugins[args.id],status:'installed',enabled:true,visible:true,version:draft.settings.plugins[args.id]?.version || '1.0'};
  } else if (name === 'report_annotate') {
    validateRange(args.range);
    if (new Set(args.annotations.map(item => item.blockId)).size !== args.annotations.length) throw new Error('Duplicate report block');
    const added = args.annotations.map((item,index) => ({
      id:recordId + '-' + index,range:freeze(copy(args.range)),blockId:item.blockId,comment:item.comment.trim(),score:item.score,
      createdAt,advisorName:draft.aiAdvisor.config.advisorName,status:'approved',
    }));
    draft.aiAdvisor.annotations.push(...added);
    // Optional overall score remains an additional scores-block annotation;
    // it never overwrites the legacy per-day score store.
    if (own(args,'score') && !args.annotations.some(item => item.blockId === 'scores')) draft.aiAdvisor.annotations.push({id:recordId + '-score',range:freeze(copy(args.range)),blockId:'scores',comment:'范围总体评分',score:args.score,createdAt,advisorName:draft.aiAdvisor.config.advisorName,status:'approved'});
  } else if (name === 'reminder') {
    draft.aiAdvisor.activity.push({id:recordId,type:'reminder',text:args.text.trim(),createdAt,status:'approved'});
  } else if (name === 'jobs_create') {
    if (draft.aiAdvisor.jobs.some(job => job.id === recordId)) throw new Error('Duplicate job id');
    draft.aiAdvisor.jobs.push(createAdvisorJob(args,{now:createdAt,id:recordId}));
  } else if (name === 'jobs_update' || name === 'jobs_cancel') {
    const job = existing(draft.aiAdvisor.jobs,args.id);
    if (job.status === 'cancelled') throw new Error('Job already cancelled');
    if (name === 'jobs_cancel') Object.assign(job,{status:'cancelled',cancelledAt:createdAt,updatedAt:createdAt});
    else {
      const updated = createAdvisorJob({title:job.title,prompt:job.prompt,schedule:job.schedule,enabled:job.status !== 'paused',...without(args,['id'])},{id:job.id,now:createdAt});
      Object.assign(job,updated,{createdAt:job.createdAt,lastRunAt:job.lastRunAt});
    }
  } else if (name === 'trigger_config') {
    const autonomy = {...draft.aiAdvisor.config.autonomy,...args};
    if (args.budget) autonomy.budget = {...draft.aiAdvisor.config.autonomy.budget,...args.budget};
    validateAutonomy(autonomy); draft.aiAdvisor.config.autonomy = autonomy;
  } else if (name.startsWith('knowledge_')) {
    const kb = draft.pluginData?.['knowledge-base'];
    if (!object(kb) || !Array.isArray(kb.nodes) || !Array.isArray(kb.cards)) throw new Error('Knowledge snapshot is unavailable');
    const previous = name === 'knowledge_update_card' ? existing(kb.cards,args.id) : null;
    const input = {...previous,...without(args,['id'])};
    if (UNSAFE.has(input.nodeId) || !kb.nodes.some(node => node.id === input.nodeId)) throw new Error('Unknown knowledge node');
    if (previous) kb.cards = kb.cards.map(card => card.id === args.id ? {...card,...without(args,['id'])} : card);
    else {
      if (kb.cards.some(card => card.id === recordId)) throw new Error('Duplicate knowledge card id');
      kb.cards.push({id:recordId,nodeId:input.nodeId,front:input.front.trim(),back:input.back.trim(),difficulty:input.difficulty ?? 3,tags:input.tags || [],source:input.source || '',createdAt:Date.parse(createdAt),nextDueDate:clock(calendarNow).day,lastIntervalDays:0,consecutiveCorrect:0,reviewCount:0,history:[]});
    }
  } else if (name === 'skill_update_note') {
    throw new Error('技能操作必须经技能命令服务提交');
  } else throw new Error('Unsupported mutation');
}

export function proposeAdvisorTool(state, toolCall, {now = new Date(), id} = {}) {
  const {name,args} = normalizeCall(toolCall), config = authorize(state,name,args);
  if (name === 'settings_read') return {[args.section]:settingsContext(state,config)[args.section]};
  if (name === 'information_read') {
    const context = readAdvisorContext(state,config);
    return args.categories ? Object.fromEntries(args.categories.filter(category => own(context,category)).map(category => [category,context[category]])) : context;
  }
  const proposalId = id || toolCall.id || identifier('proposal');
  if (typeof proposalId !== 'string' || !proposalId.trim() || UNSAFE.has(proposalId)) throw new Error('Invalid proposal id');
  const createdAt = timestamp(now);
  if(isSkillTool(name))return skillPreview(state,name,args,proposalId,createdAt);
  const before = view(state,name,args);
  const draft = copy(state); draft.aiAdvisor = normalizeAdvisorData(state.aiAdvisor);
  mutate(draft,name,args,proposalId,createdAt,now);
  if (args.range) freeze(args.range);
  return {id:proposalId,status:'pending',tool:name,args,before:freeze(before),after:view(draft,name,args),summary:TOOL_MAP.get(name).description,createdAt};
}

export function applyAdvisorProposal(state, proposal, {decision = 'approve', now = new Date()} = {}) {
  if (!object(proposal) || proposal.status !== 'pending' || !['approve','cancel'].includes(decision)) throw new Error('Invalid proposal decision');
  const data = normalizeAdvisorData(state.aiAdvisor);
  const prior = data.proposals.find(item => item.id === proposal.id);
  if (prior && prior.status !== 'pending') throw new Error('Proposal already decided');
  const decidedAt = timestamp(now);
  const result = copy(state); result.aiAdvisor = data;
  let recorded;
  if (decision === 'approve') {
    if(isSkillTool(proposal.tool))throw new Error('技能操作必须经技能命令服务提交');
    const recalculated = proposeAdvisorTool(state,{name:proposal.tool,arguments:proposal.args},{now:proposal.createdAt,id:proposal.id});
    if (canonical(recalculated.before) !== canonical(proposal.before)) throw new Error('Snapshot conflict: data changed since preview');
    mutate(result,recalculated.tool,recalculated.args,recalculated.id,decidedAt,now);
    recorded = {...recalculated,originMessageId:prior?.originMessageId||proposal.originMessageId,conversationId:prior?.conversationId||proposal.conversationId||'default',status:'approved',after:view(result,recalculated.tool,recalculated.args),decidedAt};
  } else {
    recorded = {...publicJSON(proposal),status:'cancelled',decidedAt};
  }
  result.aiAdvisor.proposals = data.proposals.filter(item => item.id !== proposal.id).concat(recorded);
  return result;
}

/** Pure decisions only: the host persists trigger IDs and job lastRunAt after
 * dispatch. Installation is authoritative; connection/credential availability
 * must additionally be checked by the host before any actual network work.
 * An explicit offset in now defines this evaluation's local calendar.
 */
export function evaluateAdvisorTriggers(state, {now = new Date(), events = [], seen = []} = {}) {
  const current = clock(now), data = normalizeAdvisorData(state.aiAdvisor);
  if (!installed(state)) return [];
  const config = data.config, autonomy = config.autonomy, result = [];
  const processed = new Set(array(seen));
  for (const activity of data.activity) {
    const id = activity.triggerId || activity.key || activity.id;
    if (id) processed.add(id);
  }
  const emit = trigger => {
    if (processed.has(trigger.id)) return;
    processed.add(trigger.id); result.push(trigger);
  };
  // Explicit jobs are not gated by autonomy enabled, window, budget or frequency.
  for (const job of data.jobs) {
    if (job.status !== 'active') continue;
    try {
      createAdvisorJob({title:job.title,prompt:job.prompt,schedule:job.schedule},{now:current.instant,id:job.id});
      const schedule = job.schedule;
      let due, key;
      if (schedule.type === 'once') {
        due = new Date(schedule.at); key = 'job:' + job.id + ':once:' + due.toISOString();
        if (job.lastRunAt) continue;
      } else {
        if (schedule.type === 'weekly' && !schedule.weekdays.includes(current.weekday)) continue;
        due = new Date(current.day + 'T' + schedule.time + ':00' + current.suffix);
        key = 'job:' + job.id + ':' + current.day;
        if (job.lastRunAt && dayAt(job.lastRunAt,current) === current.day) continue;
      }
      if (current.instant >= due) emit({id:key,prompt:job.prompt,kind:'job',jobId:job.id});
    } catch {
      // Invalid imported job configuration cannot execute or suppress other jobs.
    }
  }
  if (!autonomy.enabled) return result;
  validateAutonomy(autonomy);
  if (!autonomy.capabilities.some(name => config.capabilities.includes(name))) return result;
  const start = minutes(autonomy.timeWindow.start), end = minutes(autonomy.timeWindow.end);
  const within = start < end ? current.minute >= start && current.minute < end : current.minute >= start || current.minute < end;
  if (!within) return result;
  const actions = data.activity.filter(item => item.type === 'trigger' && item.kind !== 'job' && !item.jobId);
  const runsToday = actions.filter(item => dayAt(item.createdAt,current) === current.day).length;
  const budget = autonomy.budget;
  const tokensToday = Number(data.usage.daily[current.day]?.totalTokens || 0);
  if (budget.maxTokensPerDay !== null && tokensToday >= budget.maxTokensPerDay) return result;
  let remaining = budget.maxRunsPerDay === null ? Infinity : Math.max(0,budget.maxRunsPerDay - runsToday);
  const emitAutonomy = trigger => {
    if (remaining <= 0 || processed.has(trigger.id)) return;
    emit(trigger); remaining--;
  };
  if (autonomy.frequency === 'events' || autonomy.frequency === 'both') {
    for (const event of array(events)) {
      if (!object(event) || !autonomy.events.includes(event.type)) continue;
      const eventAt = event.createdAt ?? event.at;
      if (eventAt && (!Number.isFinite(Date.parse(eventAt)) || Date.parse(eventAt) > current.instant.getTime())) continue;
      // Event producers should supply stable IDs; type+timestamp is a fallback.
      if (!event.id && !eventAt) continue;
      emitAutonomy({id:'event:' + event.type + ':' + (event.id || eventAt),prompt:'响应事件 ' + event.type + '；按获准能力与类别检查是否需要帮助，任何修改先提案。',kind:'event',event:pick(event,['id','type','createdAt','at','taskId','jobId','timerId','nodeId','phaseId','claimId'])});
    }
  }
  if (config.permissions.learning) {
    for (const [index,condition] of autonomy.conditions.entries()) {
      if (condition.type !== 'daily-goal-below' || current.minute >= minutes(condition.before)) continue;
      const goal = Number(state.goals?.dailyHours);
      if (!Number.isFinite(goal) || goal <= 0) continue;
      const total = array(state.sessions).filter(session =>
        (String(session?.mode || '').startsWith('focus') || session?.mode === 'custom') && dayAt(session.startAt,current) === current.day
      ).reduce((sum,session) => {
        const seconds = Number(session.durationSec);
        return sum + (Number.isFinite(seconds) && seconds >= 0 ? seconds : 0);
      },0);
      if (total / (goal * 3600) * 100 < condition.thresholdPercent) {
        emitAutonomy({id:'condition:' + current.day + ':' + index + ':' + condition.thresholdPercent + ':' + condition.before,prompt:'今日学习时长低于日目标的 ' + condition.thresholdPercent + '%，且尚未到 ' + condition.before + '；提供支持，任何修改先提案。',kind:'condition'});
      }
    }
  }
  if (autonomy.frequency === 'interval' || autonomy.frequency === 'both') {
    const interval = autonomy.intervalMinutes * 60000;
    const last = actions.reduce((latest,item) => Math.max(latest,Number.isFinite(Date.parse(item.createdAt)) ? Date.parse(item.createdAt) : 0),0);
    if (!last || current.instant.getTime() - last >= interval) {
      const slot = Math.floor(current.instant.getTime() / interval);
      emitAutonomy({id:'interval:' + autonomy.intervalMinutes + ':' + slot,prompt:'按自主行动设置检查获准信息；没有可行动变化时保持安静，任何修改先提案。',kind:'interval'});
    }
  }
  return result;
}
