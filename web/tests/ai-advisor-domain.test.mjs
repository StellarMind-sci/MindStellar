import {migrateSkillTreeState,mutateSkillTreeState} from '../modules/skill-tree-domain.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createPlan } from '../modules/timetable-workspace.mjs';

// A missing implementation is an assertion failure, not a test-loader error.
let domain = {};
try { domain = await import('../modules/ai-advisor-domain.mjs'); }
catch (error) { if (error.code !== 'ERR_MODULE_NOT_FOUND' || !error.message.includes('ai-advisor-domain.mjs')) throw error; }
function api(name) {
  assert.equal(typeof domain[name], 'function', `missing domain behavior: ${name}`);
  return domain[name];
}
const now = '2026-10-07T10:00:00+09:00';
const options = { now, id: 'proposal-1' };
const clone = value => structuredClone(value);
function fixture() {
  return {
    settings: { plugins: { 'ai-advisor': { status: 'installed', enabled: true, visible: true }, 'knowledge-base': { status: 'not-installed', enabled: false } } },
    aiAdvisor: api('createAdvisorDefaults')(),
    tasks: [{ id: 'task-1', title: '数学', subject: '数学', priority: 'medium', deadline: '2026-10-08', skillNodes: [], completed: false, completedAt: null, createdAt: now }],
    goals: { dailyHours: 4, dailyTasks: 3 }, sessions: [],
    timetable: {
      selectedSemesterId: 'sem-1', semesters: [{ id: 'sem-1', name: '秋季', startDate: '2026-09-01', endDate: '2027-01-31', createdAt: now, updatedAt: now }],
      courses: [{ id: 'course-1', semesterId: 'sem-1', courseName: '数学', teacher: '张老师', location: 'A101', weekday: 3, startPeriod: 1, endPeriod: 2, startTime: '08:00', endTime: '09:40', weeks: [1, 2, 3], weekType: 'all', createdAt: now, updatedAt: now }],
      selectedPlanId: 'plan-1', plans: [createPlan({ id: 'plan-1', name: '自习', weekCount: 3, cards: [{ id: 'card-1', type: 'general', title: '复习', startTime: '14:00', endTime: '15:00', weekdays: [3], weekRule: { mode: 'custom', weeks: [1, 2] } }] }, now)],
    },
    sleepRecords: [], exerciseRecords: [], sp: 5, spHistory: [],
    keyDates: [{ label: '保留旧日期', date: '2026-10-20' }], events: [],
    dayRecords: {}, unrelated: { keep: true },
  };
}
function propose(state, tool, args, opt = {now}) { return api('proposeAdvisorTool')(state, { name:tool, arguments:args }, opt); }
function apply(state, proposal, decision = 'approve') { return api('applyAdvisorProposal')(state, proposal, { decision, now }); }
function transact(state, tool, args) { const p = propose(state, tool, args); return apply(state, p); }

test('defaults contain complete separate non-secret config and safe autonomy', () => {
  const data = api('createAdvisorDefaults')();
  assert.deepEqual(Object.keys(data).sort(), ['activeConversationId','activity','annotations','config','conversations','jobs','messages','proposals','usage','version','window']);
  for (const key of ['provider','model','baseUrl','protocol','region']) assert.equal(typeof data.config[key], 'string');
  assert.equal(data.config.autonomy.enabled, false);
  assert.equal(data.config.autonomy.intervalMinutes, 60);
  assert.deepEqual(data.config.autonomy.timeWindow, { start: '09:00', end: '22:00' });
  assert.deepEqual(data.config.autonomy.events, []);
  assert.deepEqual(Object.keys(data.config.permissions).sort(), ['browserOperate','browserRead','events','health','learning','plugins','settings','timetable']);
  assert.equal(data.config.permissions.browserRead,false);
  assert.equal(data.config.permissions.browserOperate,false);
  assert.equal(data.config.browserImportantPolicy,'ask');
  assert.ok(Array.isArray(data.config.capabilities));
  assert.equal(typeof data.config.voice.stt, 'object');
  assert.equal(JSON.stringify(data).includes('apiKey'), false);
  data.config.autonomy.events.push('session.completed');
  assert.deepEqual(api('createAdvisorDefaults')().config.autonomy.events, []);
});

test('normalization strips nested secrets, preserves approved and cancelled history, is detached', () => {
  const input = { config: { model: 'my-model', apiKey: 'SECRET', voice: { stt: { token: 'SECRET' } } }, messages: [{ role: 'user', content: 'hello', apiKey: 'SECRET' }], proposals: [{ id:'old', status:'approved' }, { id:'cancelled', status:'cancelled' }] };
  const data = api('normalizeAdvisorData')(input);
  assert.equal(data.config.model, 'my-model');
  assert.equal(JSON.stringify(data).includes('SECRET'), false);
  assert.deepEqual(data.proposals.map(p => p.status), ['approved','cancelled']);
  data.messages[0].content = 'changed';
  assert.equal(input.messages[0].content, 'hello');
});

test('information read respects categories and never exposes full state or credentials', () => {
  const state = fixture(); state.aiAdvisor.config.permissions.health = false;
  state.secret = 'SECRET'; state.aiAdvisor.config.apiKey = 'SECRET';
  const result = api('readAdvisorContext')(state, state.aiAdvisor.config);
  assert.equal(result.learning.tasks[0].title, '数学');
  assert.deepEqual(result.events.keyDates, [{ label:'保留旧日期', date:'2026-10-20' }]);
  assert.equal(result.health, undefined);
  assert.equal(JSON.stringify(result).includes('SECRET'), false);
  result.learning.tasks[0].title = 'outside';
  assert.equal(state.tasks[0].title, '数学');
  assert.throws(() => propose(state,'information_read',{categories:['__proto__']}));
});

test('tools expose function-style JSON schemas with actual business fields, not generic paths', () => {
  const tools = api('getAdvisorTools')(fixture().aiAdvisor.config);
  const names = tools.map(t => t.function.name);
  for (const name of ['information_read','task_create','task_update','timetable_update_course','timetable_update_plan_block','sleep_create','sleep_update','sleep_delete','exercise_create','exercise_update','exercise_delete','keydate_create','keydate_update','keydate_delete','event_create','event_update','event_delete','plugin_install','report_annotate','reminder','jobs_create','jobs_update','jobs_cancel','trigger_config']) assert.ok(names.includes(name), name);
  for (const tool of tools) {
    assert.equal(tool.type, 'function');
    assert.match(tool.function.name, /^[a-zA-Z0-9_-]{1,64}$/);
    assert.equal(tool.function.parameters.type, 'object');
    assert.equal(tool.function.parameters.additionalProperties, false);
    assert.equal(tool.function.parameters.properties.path, undefined);
  }
  const annotation = tools.find(t => t.function.name === 'report_annotate').function.parameters;
  assert.equal(annotation.properties.annotations.items.properties.score.maximum, 100);
  assert.equal(annotation.properties.annotations.items.properties.score.minimum, 0);
  const disabled = fixture(); disabled.aiAdvisor.config.permissions.health = false;
  assert.equal(api('getAdvisorTools')(disabled.aiAdvisor.config).some(t => t.function.name.startsWith('sleep_')), false);
});

test('task preview leaves state byte-identical; approval writes task and retains history', () => {
  const state = fixture(), before = JSON.stringify(state);
  const p = propose(state, 'task_create', { title: '英语', subject:'英语', deadline:'2026-10-09' });
  assert.equal(JSON.stringify(state), before);
  assert.equal(p.status, 'pending'); assert.equal(p.tool, 'task_create');
  assert.equal(p.after.tasks.at(-1).title, '英语');
  const next = apply(state, p);
  assert.equal(state.tasks.length, 1);
  assert.equal(next.tasks.at(-1).title, '英语');
  assert.equal(next.tasks.at(-1).completed, false);
  assert.equal(next.aiAdvisor.proposals.at(-1).status, 'approved');
  assert.deepEqual(next.unrelated, { keep:true });
  assert.throws(() => apply(next, p), /already|decided|历史|处理/i);
});

test('cancel retains cancellation history without changing business state, even after uninstall', () => {
  const state = fixture(), p = propose(state, 'task_update', { id:'task-1', title:'新标题' });
  state.settings.plugins['ai-advisor'].status = 'not-installed';
  const next = apply(state, p, 'cancel');
  assert.deepEqual(next.tasks, state.tasks);
  assert.equal(next.aiAdvisor.proposals[0].status, 'cancelled');
  assert.throws(() => apply(next, p), /already|decided|历史|处理/i);
});

test('editable preview is recalculated; tampered after snapshot cannot inject data', () => {
  const state = fixture(), p = propose(state, 'task_update', { id:'task-1', title:'原预览' });
  p.args.title = '用户修改';
  p.after.tasks = [{ id:'injected', title:'不能直接提交' }];
  const next = apply(state, p);
  assert.equal(next.tasks[0].title, '用户修改');
  assert.equal(next.tasks[0].id, 'task-1');
});

test('approve rechecks installation, capabilities and category permission, atomically rejects', () => {
  for (const change of [
    s => s.settings.plugins['ai-advisor'].status = 'not-installed',
    s => s.settings.plugins['ai-advisor'].enabled = false,
    s => s.aiAdvisor.config.capabilities = [],
    s => s.aiAdvisor.config.permissions.learning = false,
  ]) {
    const state = fixture(), p = propose(state, 'task_update', { id:'task-1', title:'修改' });
    change(state); const before = JSON.stringify(state);
    assert.throws(() => apply(state, p));
    assert.equal(JSON.stringify(state), before);
  }
});

test('snapshot conflicts reject stale business changes but unrelated changes survive', () => {
  const state = fixture(), p = propose(state, 'task_update', { id:'task-1', title:'修改' });
  state.tasks[0].title = '另一个用户修改';
  assert.throws(() => apply(state, p), /conflict|快照|冲突/i);
  const clean = fixture(), p2 = propose(clean, 'task_update', { id:'task-1', title:'修改' });
  clean.unrelated.keep = 'new';
  assert.equal(apply(clean, p2).unrelated.keep, 'new');
});

test('fixed arguments reject path, eval, prototype pollution and invalid tasks', () => {
  const state = fixture();
  for (const args of [{title:'x',path:'settings'}, {title:'x',eval:'process.exit()'}, JSON.parse('{"title":"x","__proto__":{"polluted":true}}'), {title:'x',skillNodes:[{constructor:{prototype:{polluted:true}}}]}, {title:''}, {title:'x',deadline:'2026-02-30'}]) assert.throws(() => propose(state,'task_create',args));
  assert.throws(() => propose(state,'constructor',{}));
  assert.equal({}.polluted, undefined);
});

test('course update uses real timetable course format and codec validation', () => {
  const state = fixture();
  const next = transact(state,'timetable_update_course',{id:'course-1',courseName:'高等数学',weekday:4,weeks:[2,3],location:'B203'});
  assert.equal(next.timetable.courses[0].courseName,'高等数学');
  assert.deepEqual(next.timetable.courses[0].weeks,[2,3]);
  assert.equal(next.timetable.courses[0].semesterId,'sem-1');
  assert.equal(next.timetable.plans[0].cards[0].title,'复习');
  for (const patch of [{weekday:8},{weeks:[]},{startPeriod:9,endPeriod:2},{id:'missing'}]) assert.throws(() => propose(state,'timetable_update_course',{id:'course-1',...patch}));
});

test('plan block update uses plans.cards and validates time, weekdays and weekRule', () => {
  const state = fixture();
  const next = transact(state,'timetable_update_plan_block',{planId:'plan-1',blockId:'card-1',title:'英语自习',startTime:'15:00',endTime:'16:30',weekdays:[2,4],weekRule:{mode:'custom',weeks:[2]}});
  const card = next.timetable.plans[0].cards[0];
  assert.equal(card.title,'英语自习'); assert.deepEqual(card.weekdays,[2,4]); assert.deepEqual(card.weekRule,{mode:'custom',weeks:[2]});
  assert.equal(next.timetable.courses[0].courseName,'数学');
  for (const patch of [{endTime:'14:00'},{weekdays:[0]},{weekRule:{mode:'custom',weeks:[4]}},{blockId:'missing'}]) assert.throws(() => propose(state,'timetable_update_plan_block',{planId:'plan-1',blockId:'card-1',...patch}));
});

test('sleep CRUD derives real duration, rejects duplicate wake day and invalid health input', () => {
  const state = fixture(), input = {date:'2026-10-07',bedtime:'23:30',wakeup:'07:30',quality:'good'};
  const p = propose(state,'sleep_create',input); assert.deepEqual(state.sleepRecords,[]);
  const added = apply(state,p); const id = added.sleepRecords[0].id;
  assert.equal(added.sleepRecords[0].durationHr,8);
  assert.throws(() => propose(added,'sleep_create',input));
  const edited = transact(added,'sleep_update',{id,wakeup:'08:30'}); assert.equal(edited.sleepRecords[0].durationHr,9);
  assert.deepEqual(transact(edited,'sleep_delete',{id}).sleepRecords,[]);
  assert.throws(() => propose(state,'sleep_create',{...input,wakeup:'99:00'}));
});

test('exercise CRUD preserves existing SP policy and does not award on preview/edit/delete', () => {
  const state = fixture(), p = propose(state,'exercise_create',{date:'2026-10-07',type:'跑步',duration:30,intensity:'medium',note:'公园'});
  assert.equal(state.sp,5); assert.deepEqual(state.spHistory,[]);
  const added = apply(state,p), id = added.exerciseRecords[0].id;
  assert.equal(added.sp,7); assert.equal(added.spHistory[0].delta,2);
  const edited = transact(added,'exercise_update',{id,duration:40}); assert.equal(edited.sp,7); assert.equal(edited.spHistory.length,1);
  const removed = transact(edited,'exercise_delete',{id}); assert.equal(removed.sp,7); assert.deepEqual(removed.exerciseRecords,[]);
  assert.throws(() => propose(state,'exercise_create',{date:'2026-10-07',type:'跑步',duration:601,intensity:'medium'}));
});

test('keydate CRUD supports legacy index identifiers and never replaces old dates', () => {
  const state = fixture();
  const added = transact(state,'keydate_create',{label:'汇报',date:'2026-10-21'});
  assert.equal(added.keyDates[0].label,'保留旧日期'); assert.equal(added.keyDates[1].label,'汇报');
  const edited = transact(added,'keydate_update',{index:0,label:'原日期编辑'});
  assert.equal(edited.keyDates[0].date,'2026-10-20');
  assert.equal(transact(edited,'keydate_delete',{index:1}).keyDates.length,1);
});

test('event CRUD writes existing title/date/priority/completed/records schema', () => {
  const state = fixture();
  const added = transact(state,'event_create',{title:'汇报',date:'2026-10-09',priority:'high'}), id = added.events[0].id;
  assert.deepEqual(added.events[0].records,[]);
  const edited = transact(added,'event_update',{id,completed:true}); assert.equal(edited.events[0].completed,true); assert.ok(edited.events[0].completedAt);
  assert.deepEqual(transact(edited,'event_delete',{id}).events,[]);
  assert.throws(() => propose(state,'event_create',{title:'汇报',date:'invalid'}));
});

test('plugin install enables only known actual IDs and preserves other settings', () => {
  const state = fixture(); state.settings.homepageTabs = ['report'];
  const next = transact(state,'plugin_install',{id:'knowledge-base'});
  assert.equal(next.settings.plugins['knowledge-base'].status,'installed');
  assert.equal(next.settings.plugins['knowledge-base'].enabled,true);
  assert.deepEqual(next.settings.homepageTabs,['report']);
  assert.throws(() => propose(state,'plugin_install',{id:'remote-executable'}));
  assert.throws(() => propose(state,'plugin_install',{id:'__proto__'}));
});

test('report annotation snapshots immutable range and batch blockId/comment/score; history keeps latest', () => {
  const state = fixture(), range = {start:'2026-10-07',end:'2026-10-07'};
  const args = {range,annotations:[{blockId:'learning',comment:'先完成一项',score:40}]};
  const p = propose(state,'report_annotate',args);
  range.start = '2026-10-01'; args.annotations[0].comment = 'outside mutation';
  assert.equal(p.args.range.start,'2026-10-07');
  assert.equal(p.args.annotations[0].comment,'先完成一项');
  assert.equal(Object.isFrozen(p.args.range),true);
  const next = apply(state,p);
  const second = transact(next,'report_annotate',{...p.args,annotations:[{blockId:'learning',comment:'已进步',score:70}]});
  assert.equal(second.aiAdvisor.annotations.length,2);
  assert.equal(second.aiAdvisor.annotations[0].comment,'先完成一项');
  assert.equal(second.aiAdvisor.annotations[1].score,70);
  assert.equal(second.aiAdvisor.annotations[1].blockId,'learning');
  assert.equal(second.aiAdvisor.annotations[1].status,'approved');
  assert.equal(typeof second.aiAdvisor.annotations[1].advisorName,'string');
  assert.deepEqual(second.aiAdvisor.annotations[1].range,{start:'2026-10-07',end:'2026-10-07'});
  assert.equal(second.dayRecords['2026-10-07'],undefined);
  for (const patch of [{annotations:[{blockId:'learning',comment:'x',score:101}]},{annotations:[{blockId:'learning',comment:'x',score:-1}]},{annotations:[{blockId:'missing',comment:'x',score:40}]},{range:{start:'2026-10-09',end:'2026-10-01'}}]) assert.throws(() => propose(state,'report_annotate',{...p.args,...patch}));
});

test('reminder preview is a real confirmed activity, never an unapproved notification', () => {
  const state = fixture(), p = propose(state,'reminder',{text:'休息一下'});
  assert.deepEqual(state.aiAdvisor.activity,[]);
  const next = apply(state,p);
  assert.equal(next.aiAdvisor.activity.at(-1).type,'reminder');
  assert.equal(next.aiAdvisor.activity.at(-1).text,'休息一下');
});

test('job create/update/cancel require preview and keep cancelled job history', () => {
  const state = fixture(), p = propose(state,'jobs_create',{title:'提醒',prompt:'检查学习',schedule:{type:'daily',time:'08:00'}});
  assert.deepEqual(state.aiAdvisor.jobs,[]);
  const added = apply(state,p), id = added.aiAdvisor.jobs[0].id;
  const edited = transact(added,'jobs_update',{id,title:'新提醒',schedule:{type:'weekly',time:'08:30',weekdays:[1,3]}});
  assert.equal(edited.aiAdvisor.jobs[0].title,'新提醒');
  const cancelled = transact(edited,'jobs_cancel',{id});
  assert.equal(cancelled.aiAdvisor.jobs[0].status,'cancelled');
  assert.equal(cancelled.aiAdvisor.proposals.length,3);
});

test('trigger config is previewed and validates whitelist, interval, window and conditions', () => {
  const state = fixture(), p = propose(state,'trigger_config',{enabled:true,intervalMinutes:30,events:['session.completed'],timeWindow:{start:'10:00',end:'21:00'},conditions:[{type:'daily-goal-below',thresholdPercent:40,before:'16:30'}],capabilities:['reminder']});
  assert.equal(state.aiAdvisor.config.autonomy.enabled,false);
  const next = apply(state,p);
  assert.equal(next.aiAdvisor.config.autonomy.intervalMinutes,30);
  for (const patch of [{intervalMinutes:0},{events:['eval']},{capabilities:['arbitrary_path']},{timeWindow:{start:'99:00',end:'22:00'}}]) assert.throws(() => propose(state,'trigger_config',patch));
});

test('createAdvisorJob validates once/daily/weekly schedule rather than accepting malformed work', () => {
  const make = api('createAdvisorJob');
  for (const schedule of [{type:'once',at:'2026-10-08T08:00:00+09:00'},{type:'daily',time:'08:00'},{type:'weekly',time:'08:00',weekdays:[1,3]}]) {
    const job = make({title:'提醒',prompt:'检查进度',schedule},{now,id:'job-1'});
    assert.equal(job.status,'active'); assert.equal(job.id,'job-1'); assert.deepEqual(job.schedule,schedule);
  }
  for (const schedule of [{type:'once',at:'invalid'},{type:'once',at:'2026-10-08'},{type:'daily',time:'24:00'},{type:'weekly',time:'08:00',weekdays:[]},{type:'weekly',time:'08:00',weekdays:[8]},{type:'cron',expression:'* * * * *'}]) assert.throws(() => make({title:'x',prompt:'x',schedule},{now}));
  assert.throws(() => make({title:'',prompt:'x',schedule:{type:'daily',time:'08:00'}},{now}));
});

function evaluate(state, at, extra = {}) { return api('evaluateAdvisorTriggers')(state,{now:at,events:[],...extra}); }
function enableAutonomy(state, patch = {}) {
  Object.assign(state.aiAdvisor.config.autonomy,{enabled:true,intervalMinutes:60,events:[],conditions:[],...patch});
}
test('triggers are pure, deterministic and off by default', () => {
  const state = fixture(), before = JSON.stringify(state);
  assert.deepEqual(evaluate(state,now),[]);
  assert.equal(JSON.stringify(state),before);
  assert.throws(() => evaluate(state,'invalid'));
});

test('interval trigger respects window, last activity, seen keys and installation', () => {
  const state = fixture(); enableAutonomy(state);
  assert.deepEqual(evaluate(state,'2026-10-07T08:59:00+09:00'),[]);
  assert.deepEqual(evaluate(state,'2026-10-07T22:00:00+09:00'),[]);
  const due = evaluate(state,'2026-10-07T10:00:00+09:00');
  assert.equal(due.length,1); assert.equal(due[0].kind,'interval'); assert.equal(typeof due[0].prompt,'string');
  assert.deepEqual(evaluate(state,'2026-10-07T10:00:00+09:00',{seen:[due[0].id]}),[]);
  state.aiAdvisor.activity.push({type:'trigger',triggerId:due[0].id,createdAt:'2026-10-07T10:00:00+09:00'});
  assert.deepEqual(evaluate(state,'2026-10-07T10:59:00+09:00'),[]);
  assert.equal(evaluate(state,'2026-10-07T11:00:00+09:00')[0].kind,'interval');
  state.settings.plugins['ai-advisor'].enabled = false;
  assert.deepEqual(evaluate(state,'2026-10-07T12:00:00+09:00'),[]);
});

test('configured watched events at maximum frequency are deduplicated, with no daily four-run cap', () => {
  const state = fixture(); enableAutonomy(state,{frequency:'events',events:['session.completed']});
  const events = [
    {id:'a',type:'session.completed',createdAt:now},
    {id:'a',type:'session.completed',createdAt:now},
    {id:'b',type:'task.completed',createdAt:now},
    {id:'c',type:'session.completed',createdAt:now},
  ];
  const due = evaluate(state,now,{events});
  assert.deepEqual(due.map(x=>x.event.id),['a','c']);
  assert.deepEqual(evaluate(state,now,{events,seen:due.map(x=>x.id)}),[]);
  state.aiAdvisor.activity = Array.from({length:8},(_,i)=>({type:'trigger',key:'old-'+i,createdAt:now}));
  assert.equal(evaluate(state,now,{events}).length,2);
});

test('daily goal 40 percent condition observes today focus data and the 16:30 boundary', () => {
  const state = fixture();
  enableAutonomy(state,{frequency:'events',conditions:[{type:'daily-goal-below',thresholdPercent:40,before:'16:30'}]});
  state.sessions = [
    {mode:'focus30',startAt:'2026-10-07T10:00:00+09:00',durationSec:3600},
    {mode:'rest',startAt:'2026-10-07T11:00:00+09:00',durationSec:99999},
    {mode:'focus30',startAt:'2026-10-06T10:00:00+09:00',durationSec:99999},
  ];
  const due = evaluate(state,'2026-10-07T16:29:00+09:00');
  assert.equal(due.length,1); assert.equal(due[0].kind,'condition');
  assert.deepEqual(evaluate(state,'2026-10-07T16:30:00+09:00'),[]);
  state.sessions[0].durationSec = 5760; // Exactly 40% of four hours.
  assert.deepEqual(evaluate(state,'2026-10-07T16:29:00+09:00'),[]);
});

test('once, daily and weekly jobs run with autonomy off and outside autonomy hours; never mutate run state', () => {
  const state = fixture(), make = api('createAdvisorJob');
  state.aiAdvisor.jobs = [
    make({title:'一次',prompt:'x',schedule:{type:'once',at:'2026-10-07T08:00:00+09:00'}},{now,id:'once'}),
    make({title:'每日',prompt:'x',schedule:{type:'daily',time:'08:00'}},{now,id:'daily'}),
    make({title:'周三',prompt:'x',schedule:{type:'weekly',time:'08:00',weekdays:[3]}},{now,id:'weekly'}),
    make({title:'周一',prompt:'x',schedule:{type:'weekly',time:'08:00',weekdays:[1]}},{now,id:'monday'}),
  ];
  const before = JSON.stringify(state);
  const due = evaluate(state,'2026-10-07T08:05:00+09:00');
  assert.deepEqual(due.map(x=>x.jobId),['once','daily','weekly']);
  assert.equal(JSON.stringify(state),before);
  assert.deepEqual(evaluate(state,'2026-10-07T08:05:00+09:00',{seen:due.map(x=>x.id)}),[]);
  state.aiAdvisor.jobs[0].lastRunAt = '2026-10-07T08:05:00+09:00';
  state.aiAdvisor.jobs[1].lastRunAt = '2026-10-07T08:05:00+09:00';
  state.aiAdvisor.jobs[2].status = 'cancelled';
  assert.deepEqual(evaluate(state,'2026-10-07T08:06:00+09:00'),[]);
  assert.equal(evaluate(state,'2026-10-08T08:00:00+09:00')[0].jobId,'daily');
});

test('tool read is immediate read-only data; disallowed state cannot propose mutations', () => {
  const state = fixture(), before = JSON.stringify(state);
  const result = propose(state,'information_read',{categories:['learning']});
  assert.equal(result.learning.tasks[0].id,'task-1');
  assert.equal(JSON.stringify(state),before);
  state.aiAdvisor.config.capabilities = ['information_read'];
  assert.throws(() => propose(state,'task_create',{title:'unauthorized'}));
  state.settings.plugins['ai-advisor'].status = 'not-installed';
  assert.throws(() => propose(state,'information_read',{categories:['learning']}));
});

test('knowledge context reads only installed pluginData and skillProgress, never unrelated storage', () => {
  const state = fixture();
  state.settings.plugins['knowledge-base'] = {status:'installed',enabled:true};
  state.settings.plugins['skill-tree'] = {status:'installed',enabled:true};
  state.pluginData = {'knowledge-base':{nodes:[{id:'n1',name:'集合'}],cards:[],resources:[]},unknown:{apiKey:'SECRET'}};
  state.skillProgress = {math:{hoursAccumulated:2,unlocked:true}};
  const context = api('readAdvisorContext')(state,state.aiAdvisor.config);
  assert.equal(context.plugins.pluginData['knowledge-base'].nodes[0].name,'集合');
  assert.equal(context.plugins.skillProgress,undefined);assert.deepEqual(context.plugins.skillTree,{});
  assert.equal(context.plugins.pluginData.unknown,undefined);
  state.settings.plugins['knowledge-base'].status = 'not-installed';
  assert.equal(api('readAdvisorContext')(state).plugins.pluginData['knowledge-base'],undefined);
});

test('knowledge card interactions require installed plugin, use real cards schema and preserve review history', () => {
  const state = fixture();
  state.settings.plugins['knowledge-base'] = {status:'installed',enabled:true};
  state.pluginData = {'knowledge-base':{nodes:[{id:'node-1',name:'集合'}],cards:[],resources:[]}};
  const p = propose(state,'knowledge_create_card',{nodeId:'node-1',front:'集合是什么？',back:'确定对象的全体',difficulty:3,tags:['数学'],source:'课堂'});
  assert.deepEqual(state.pluginData['knowledge-base'].cards,[]);
  const added = apply(state,p), card = added.pluginData['knowledge-base'].cards[0];
  assert.equal(typeof card.createdAt,'number');
  assert.equal(card.nextDueDate,'2026-10-07');
  assert.deepEqual([card.lastIntervalDays,card.consecutiveCorrect,card.reviewCount],[0,0,0]);
  assert.deepEqual(card.history,[]);
  card.reviewCount = 2; card.history.push({at:1,rating:'good',intervalDays:3});
  const edited = transact(added,'knowledge_update_card',{id:card.id,back:'更新答案'});
  assert.equal(edited.pluginData['knowledge-base'].cards[0].back,'更新答案');
  assert.equal(edited.pluginData['knowledge-base'].cards[0].reviewCount,2);
  assert.equal(edited.pluginData['knowledge-base'].cards[0].history.length,1);
  assert.throws(() => propose(state,'knowledge_create_card',{nodeId:'missing',front:'x',back:'x'}));
  state.settings.plugins['knowledge-base'].enabled = false;
  assert.throws(() => apply(state,p));
});

test('knowledge apply rejects refreshed external snapshot conflicts without overwriting data', () => {
  const state = fixture(); state.settings.plugins['knowledge-base'] = {status:'installed',enabled:true};
  state.pluginData = {'knowledge-base':{nodes:[{id:'node-1',name:'集合'}],cards:[],resources:[]}};
  const p = propose(state,'knowledge_create_card',{nodeId:'node-1',front:'x',back:'y'});
  state.pluginData['knowledge-base'].cards.push({id:'external',front:'外部修改'});
  assert.throws(() => apply(state,p),/conflict|快照|冲突/i);
  assert.equal(state.pluginData['knowledge-base'].cards.length,1);
});

test('skill note interaction writes only manualNotes and preserves hours, points and history', () => {
  const state = fixture(); state.settings.plugins['skill-tree'] = {status:'installed',enabled:true};
  state.skillProgress = {math:{hoursAccumulated:2,spInjected:4,manualNotes:'旧笔记',unlocked:true,history:[{date:'2026-10-06',hours:2,source:'pomodoro'}]}};
  migrateSkillTreeState(state,[]);
  const p = propose(state,'skill_update_note',{nodeId:'math',manualNotes:'注意定义'});
  assert.equal(state.skillProgress.math.manualNotes,'旧笔记');
  assert.throws(()=>apply(state,p),/命令服务/);const next=structuredClone(state);mutateSkillTreeState(next,p.command,{actor:'advisor'});
  assert.equal(next.skillTree.nodes.find(n=>n.id==='math').notes,'注意定义');assert.equal(next.skillProgress.math.manualNotes,'旧笔记');
  assert.equal(next.skillProgress.math.hoursAccumulated,2);
  assert.equal(next.skillProgress.math.spInjected,4);
  assert.equal(next.skillProgress.math.history.length,1);
  assert.throws(() => propose(state,'skill_update_note',{nodeId:'__proto__',manualNotes:'bad'}));
  assert.throws(() => propose(state,'skill_update_note',{nodeId:'math',manualNotes:'bad',hoursAccumulated:100}));
});

test('knowledge resource context allowlists metadata and never sends file bytes or opaque arbitrary fields', () => {
  const state = fixture(); state.settings.plugins['knowledge-base'] = {status:'installed',enabled:true};
  state.pluginData = {'knowledge-base':{nodes:[],cards:[],resources:[{id:'r1',nodeId:'node-1',name:'教材',type:'pdf',url:'https://example.com/book',fileId:'f1',fileData:'SECRET_BYTES',data:'SECRET_BYTES',bytes:[1,2,3],base64:'SECRET_BYTES',content:'SECRET_BYTES'}]}};
  const context = api('readAdvisorContext')(state);
  assert.equal(context.plugins.pluginData['knowledge-base'].resources[0].name,'教材');
  assert.equal(JSON.stringify(context).includes('SECRET_BYTES'),false);
  assert.equal(context.plugins.pluginData['knowledge-base'].resources[0].bytes,undefined);
});

test('editable style, connection metadata and launcher survive normalization without credentials', () => {
  const defaults = api('createAdvisorDefaults')();
  assert.equal(defaults.config.style,'supportive');
  assert.equal(typeof defaults.config.systemPrompt,'string');
  assert.ok(defaults.config.systemPrompt.length > 0);
  assert.equal(typeof defaults.config.authMode,'string');
  assert.equal(defaults.config.maxTokens,null);
  assert.equal(defaults.config.connection.configured,false);
  assert.equal(defaults.window.dock,'none');
  const saved = api('normalizeAdvisorData')({
    config:{providerId:'anthropic',style:'custom',customStyles:[{id:'me',name:'严谨',prompt:'简明'}],systemPrompt:'我的可编辑系统提示',authMode:'api-key',maxTokens:4096,connection:{configured:true,credentialStored:true,status:'connected',models:[{id:'model-1',name:'Model'}],apiKey:'SECRET'}},
    window:{dock:'none',launcher:{x:17,y:23}},
  });
  assert.equal(saved.config.provider,'anthropic');
  assert.equal(saved.config.providerId,'anthropic');
  assert.equal(saved.config.systemPrompt,'我的可编辑系统提示');
  assert.equal(saved.config.customStyles[0].prompt,'简明');
  assert.equal(saved.config.maxTokens,4096);
  assert.equal(saved.config.connection.models[0].id,'model-1');
  assert.equal(JSON.stringify(saved).includes('SECRET'),false);
  assert.deepEqual(saved.window.launcher,{x:17,y:23});
});

test('timer.ended and job.executed are independent subscribed event triggers', () => {
  const state = fixture();
  enableAutonomy(state,{frequency:'events',events:['timer.ended','job.executed']});
  const p = propose(state,'trigger_config',{events:['timer.ended','job.executed']});
  const next = apply(state,p);
  const due = evaluate(next,now,{events:[{id:'timer-1',type:'timer.ended',createdAt:now},{id:'job-1',type:'job.executed',createdAt:now},{id:'session-1',type:'session.completed',createdAt:now}]});
  assert.deepEqual(due.map(item => item.event.type),['timer.ended','job.executed']);
});

test('task skill node identifiers cannot carry prototype keys into the legacy skill progress map', () => {
  const state = fixture();
  for (const nodeId of ['__proto__','constructor','prototype']) assert.throws(() => propose(state,'task_create',{title:'任务',skillNodes:[nodeId]}));
});

test('new knowledge card keeps caller calendar date across the UTC midnight boundary', () => {
  const state = fixture(); state.settings.plugins['knowledge-base'] = {status:'installed',enabled:true};
  state.pluginData = {'knowledge-base':{nodes:[{id:'node-1',name:'集合'}],cards:[],resources:[]}};
  const at = '2026-10-08T00:05:00+09:00';
  const p = propose(state,'knowledge_create_card',{nodeId:'node-1',front:'x',back:'y'},{now:at});
  assert.equal(p.after.knowledgeBase.cards[0].nextDueDate,'2026-10-08');
  const next = api('applyAdvisorProposal')(state,p,{decision:'approve',now:at});
  assert.equal(next.pluginData['knowledge-base'].cards[0].nextDueDate,'2026-10-08');
});

test('denied report health block cannot bypass permission through a mixed annotation batch', () => {
  const state = fixture(); state.aiAdvisor.config.permissions.health = false;
  assert.throws(() => propose(state,'report.annotate',{range:{start:'2026-10-07',end:'2026-10-07'},annotations:[{blockId:'learning',comment:'允许',score:70},{blockId:'health',comment:'禁止',score:80}]}));
  assert.deepEqual(state.aiAdvisor.annotations,[]);
});

test('persisted report proposals reject a changed range and stale source aggregates on approval', () => {
  const state = fixture(), p = propose(state,'report.annotate',{range:{start:'2026-10-07',end:'2026-10-07'},annotations:[{blockId:'learning',comment:'x',score:70}]});
  const persisted = JSON.parse(JSON.stringify(p));
  persisted.args.range.start = '2026-10-06';
  assert.throws(() => apply(state,persisted),/conflict|快照|冲突/i);
  state.sessions.push({mode:'focus30',startAt:now,durationSec:600});
  assert.throws(() => apply(state,p),/conflict|快照|冲突/i);
});

test('configured autonomy budgets and capability denial never suppress explicit jobs', () => {
  const state = fixture(); enableAutonomy(state,{frequency:'events',events:['timer.ended'],budget:{maxRunsPerDay:1,maxTokensPerDay:null}});
  const job = api('createAdvisorJob')({title:'定时',prompt:'独立',schedule:{type:'daily',time:'08:00'}},{now,id:'job-budget'});
  state.aiAdvisor.jobs.push(job);
  const events = [{id:'one',type:'timer.ended',createdAt:now},{id:'two',type:'timer.ended',createdAt:now}];
  assert.deepEqual(evaluate(state,now,{events}).map(item => item.kind),['job','event']);
  state.aiAdvisor.activity.push({type:'trigger',triggerId:'old',createdAt:now,kind:'event'});
  assert.deepEqual(evaluate(state,now,{events}).map(item => item.kind),['job']);
  state.aiAdvisor.config.autonomy.budget.maxRunsPerDay = null;
  state.aiAdvisor.config.autonomy.budget.maxTokensPerDay = 100;
  state.aiAdvisor.usage.daily['2026-10-07'] = {totalTokens:100};
  assert.deepEqual(evaluate(state,now,{events}).map(item => item.kind),['job']);
  state.aiAdvisor.config.autonomy.budget.maxTokensPerDay = null;
  state.aiAdvisor.config.autonomy.capabilities = [];
  assert.deepEqual(evaluate(state,now,{events}).map(item => item.kind),['job']);
});

test('overnight autonomy window and recurring job day use the explicit now offset', () => {
  const state = fixture(); enableAutonomy(state,{timeWindow:{start:'22:00',end:'06:00'}});
  assert.equal(evaluate(state,'2026-10-08T00:05:00+09:00')[0].kind,'interval');
  assert.deepEqual(evaluate(state,'2026-10-08T06:00:00+09:00'),[]);
  state.aiAdvisor.config.autonomy.enabled = false;
  state.aiAdvisor.jobs.push(api('createAdvisorJob')({title:'凌晨',prompt:'x',schedule:{type:'daily',time:'00:00'}},{now,id:'midnight'}));
  assert.equal(evaluate(state,'2026-10-08T00:05:00+09:00')[0].id,'job:midnight:2026-10-08');
});

test('OAI JSON argument strings and dotted aliases run real tools without changing the input', () => {
  const state = fixture(), before = JSON.stringify(state);
  const p = api('proposeAdvisorTool')(state,{id:'call-1',name:'task.create',arguments:'{"title":"从模型调用"}'},{now});
  assert.equal(p.id,'call-1'); assert.equal(p.tool,'task_create');
  assert.equal(apply(state,p).tasks.at(-1).title,'从模型调用');
  assert.equal(JSON.stringify(state),before);
});

test('knowledge previews and history contain no resource file bytes while draft preserves them', () => {
  const state = fixture(); state.settings.plugins['knowledge-base'] = {status:'installed',enabled:true};
  state.pluginData = {'knowledge-base':{nodes:[{id:'node-1'}],cards:[],resources:[{id:'r1',name:'PDF',fileData:'FILE_BYTES',url:'data:application/pdf;base64,FILE_BYTES'}]}};
  const p = propose(state,'knowledge_create_card',{nodeId:'node-1',front:'x',back:'y'});
  assert.equal(JSON.stringify(p).includes('FILE_BYTES'),false);
  const next = apply(state,p);
  assert.equal(next.pluginData['knowledge-base'].resources[0].fileData,'FILE_BYTES');
  assert.equal(JSON.stringify(next.aiAdvisor.proposals).includes('FILE_BYTES'),false);
});

test('category context rejects opaque nested source fields instead of blindly sending full timetable and health objects', () => {
  const state = fixture();
  state.timetable.privateBlob = 'PRIVATE_BYTES';
  state.timetable.courses[0].fileData = 'PRIVATE_BYTES';
  state.timetable.plans[0].cards[0].privateBlob = 'PRIVATE_BYTES';
  state.sleepRecords.push({id:'s1',date:'2026-10-07',bedtime:'23:00',wakeup:'07:00',quality:'good',durationHr:8,fileData:'PRIVATE_BYTES'});
  state.events.push({id:'e1',title:'汇报',date:'2026-10-08',privateBlob:'PRIVATE_BYTES',records:[{date:'2026-10-07',time:'10:00',text:'准备材料',bytes:'PRIVATE_BYTES'}]});
  state.settings.plugins['skill-tree'] = {status:'installed',enabled:true};
  state.skillProgress = {math:{hoursAccumulated:1,manualNotes:'定义',privateBlob:'PRIVATE_BYTES',history:[{date:'2026-10-07',hours:1,source:'pomodoro',bytes:'PRIVATE_BYTES'}]}};
  const context = api('readAdvisorContext')(state);
  assert.equal(JSON.stringify(context).includes('PRIVATE_BYTES'),false);
  assert.equal(context.timetable.courses[0].courseName,'数学');
  assert.equal(context.events.events[0].records[0].text,'准备材料');
  assert.equal(context.plugins.skillProgress,undefined);
});

test('event trigger metadata never forwards arbitrary event payload or file bytes', () => {
  const state = fixture(); enableAutonomy(state,{frequency:'events',events:['timer.ended']});
  const due = evaluate(state,now,{events:[{id:'t1',type:'timer.ended',createdAt:now,payload:{fileData:'PRIVATE_BYTES'},blob:'PRIVATE_BYTES'}]});
  assert.equal(due[0].event.id,'t1');
  assert.equal(JSON.stringify(due).includes('PRIVATE_BYTES'),false);
});

test('secret field variants are removed from histories and custom styles while connection flags remain', () => {
  const secretFields = ['sessionToken','session_token','access_token','refresh_token','sttApiKey','usageApiKey'];
  const secrets = Object.fromEntries(secretFields.map(name => [name,'CREDENTIAL_BYTES']));
  const data = api('normalizeAdvisorData')({config:{customStyles:[{id:'custom',name:'我的风格',prompt:'简短',...secrets}],connection:{credentialStored:true}},messages:[{role:'assistant',content:'正常',...secrets}],activity:[{id:'a1',...secrets}]});
  assert.equal(JSON.stringify(data).includes('CREDENTIAL_BYTES'),false);
  assert.equal(data.config.connection.credentialStored,true);
  assert.equal(data.config.customStyles[0].prompt,'简短');
});

test('notifications are opt-in non-secret config and preserve the user enabled switch', () => {
  const data = api('createAdvisorDefaults')();
  assert.deepEqual(data.config.notifications,{enabled:false});
  const saved = api('normalizeAdvisorData')({config:{notifications:{enabled:true}}});
  assert.deepEqual(saved.config.notifications,{enabled:true});
  assert.equal(data.config.notifications.enabled,false);
});

test('learning context includes real SP, streak and known SP history fields under learning permission', () => {
  const state = fixture();
  state.sp = 17;
  state.streak = {count:4,lastActiveDate:'2026-10-07',protectedDates:['2026-10-05'],repairedDates:['2026-10-06'],privateBlob:'PRIVATE_BYTES'};
  state.spHistory = [{date:now,delta:2,reason:'锻炼',balance:17,privateBlob:'PRIVATE_BYTES'}];
  const context = api('readAdvisorContext')(state);
  assert.equal(context.learning.sp,17);
  assert.deepEqual(context.learning.streak,{count:4,lastActiveDate:'2026-10-07',protectedDates:['2026-10-05'],repairedDates:['2026-10-06']});
  assert.deepEqual(context.learning.spHistory,[{date:now,delta:2,reason:'锻炼',balance:17}]);
  assert.equal(JSON.stringify(context).includes('PRIVATE_BYTES'),false);
  context.learning.streak.count = 999;
  context.learning.spHistory[0].balance = 999;
  assert.equal(state.streak.count,4); assert.equal(state.spHistory[0].balance,17);
  state.aiAdvisor.config.permissions.learning = false;
  assert.equal(api('readAdvisorContext')(state).learning,undefined);
});

test('privacy exercise preview projects both snapshots but keeps complete local SP conflict history', () => {
  const state = fixture(); state.aiAdvisor.config.permissions.learning = false;
  state.spHistory = [{date:now,delta:5,reason:'DENIED_LEARNING_TASK_NAME',balance:5}];
  state.exerciseRecords = [{id:'old-exercise',date:'2026-10-06',type:'散步',duration:20,intensity:'low',note:'放松',privateBlob:'OPAQUE_BYTES'}];
  const original = JSON.stringify(state);
  const p = propose(state,'exercise_create',{date:'2026-10-07',type:'跑步',duration:30,intensity:'medium',note:'公园'});
  assert.equal(p.before.sp,5); assert.equal(p.after.sp,7);
  assert.equal(p.before.spHistory[0].reason,'DENIED_LEARNING_TASK_NAME');
  assert.equal(p.after.spHistory[0].reason,'DENIED_LEARNING_TASK_NAME');
  const preview = api('projectAdvisorToolPreview')(p,state.aiAdvisor.config);
  assert.deepEqual(Object.keys(preview).sort(),['after','before','createdAt','id','spDelta','status','tool']);
  assert.equal(preview.spDelta,2);
  assert.equal(preview.before.exerciseRecords[0].type,'散步');
  assert.equal(preview.after.exerciseRecords.at(-1).type,'跑步');
  for (const side of ['before','after']) {
    assert.equal(preview[side].sp,undefined); assert.equal(preview[side].spHistory,undefined);
  }
  assert.equal(JSON.stringify(preview).includes('DENIED_LEARNING_TASK_NAME'),false);
  assert.equal(JSON.stringify(preview).includes('OPAQUE_BYTES'),false);
  preview.after.exerciseRecords[0].type = 'outside';
  assert.equal(p.after.exerciseRecords[0].type,'散步');
  assert.equal(JSON.stringify(state),original);
  const approved = apply(state,p), cancelled = apply(state,p,'cancel');
  assert.equal(approved.sp,7); assert.equal(cancelled.sp,5);
  assert.equal(approved.aiAdvisor.proposals[0].before.spHistory[0].reason,'DENIED_LEARNING_TASK_NAME');
  assert.equal(cancelled.aiAdvisor.proposals[0].before.spHistory[0].reason,'DENIED_LEARNING_TASK_NAME');
  const changedSP = clone(state); changedSP.sp = 6;
  assert.throws(() => apply(changedSP,p),/conflict/i);
  const changedHistory = clone(state); changedHistory.spHistory[0].reason = 'different local task';
  assert.throws(() => apply(changedHistory,p),/conflict/i);
});

test('privacy exercise preview exposes learning SP only with permission and edit/delete delta stays zero', () => {
  const state = fixture();
  const created = transact(state,'exercise_create',{date:'2026-10-07',type:'跑步',duration:30,intensity:'medium'});
  for (const [tool,args] of [['exercise_update',{id:created.exerciseRecords[0].id,duration:40}],['exercise_delete',{id:created.exerciseRecords[0].id}]]) {
    const p = propose(created,tool,args), visible = api('projectAdvisorToolPreview')(p,created.aiAdvisor.config);
    assert.equal(visible.before.sp,7); assert.equal(visible.after.sp,7);
    assert.equal(visible.before.spHistory[0].reason,'锻炼 跑步 30min');
    assert.equal(visible.spDelta,0);
    const config = clone(created.aiAdvisor.config); config.permissions.learning = false;
    const hidden = api('projectAdvisorToolPreview')(p,config);
    assert.equal(hidden.spDelta,0); assert.equal(hidden.after.spHistory,undefined);
    config.permissions.health = false;
    assert.deepEqual(api('projectAdvisorToolPreview')(p,config).before,{});
    assert.deepEqual(api('projectAdvisorToolPreview')(p,config).after,{});
    assert.equal(api('projectAdvisorToolPreview')(p,config).spDelta,undefined);
  }
});

function privacyAnnotation(blockId) {
  return {id:'old-'+blockId,range:{start:'2026-10-06',end:'2026-10-07'},blockId,comment:'COMMENT_'+blockId,score:0,createdAt:now,advisorName:'顾问',status:'approved',references:{comment:'NESTED_PRIVATE'},proposal:{after:{comment:'NESTED_PRIVATE'}}};
}
test('privacy report preview filters each historical block in before and after without deleting local annotations', () => {
  const state = fixture();
  const blocks = ['learning','goals','subjects','scores','health','tasks','logs','events','unknown'];
  state.aiAdvisor.annotations = blocks.map(privacyAnnotation);
  state.aiAdvisor.config.permissions.health = false; state.aiAdvisor.config.permissions.events = false;
  const p = propose(state,'report_annotate',{range:{start:'2026-10-07',end:'2026-10-07'},annotations:[{blockId:'tasks',comment:'新任务反馈',score:85}]});
  assert.equal(p.before.annotations.length,9); assert.equal(p.after.annotations.length,10);
  const original = JSON.stringify(p), preview = api('projectAdvisorToolPreview')(p,state.aiAdvisor.config);
  for (const side of ['before','after']) {
    assert.deepEqual(preview[side].annotations.slice(0,6).map(row => row.blockId),['learning','goals','subjects','scores','tasks','logs']);
    for (const annotation of preview[side].annotations) {
      assert.deepEqual(Object.keys(annotation).sort(),['advisorName','blockId','comment','createdAt','id','range','score','status']);
      assert.deepEqual(Object.keys(annotation.range).sort(),['end','start']);
    }
    assert.equal(preview[side].data.health,undefined); assert.equal(preview[side].data.events,undefined);
  }
  assert.equal(preview.after.annotations.at(-1).comment,'新任务反馈');
  for (const marker of ['COMMENT_health','COMMENT_events','COMMENT_unknown','NESTED_PRIVATE']) assert.equal(JSON.stringify(preview).includes(marker),false);
  assert.equal(JSON.stringify(p),original);
  const approved = apply(state,p), cancelled = apply(state,p,'cancel');
  assert.equal(approved.aiAdvisor.annotations.find(row => row.blockId === 'health').comment,'COMMENT_health');
  assert.deepEqual(cancelled.aiAdvisor.annotations,state.aiAdvisor.annotations);
  assert.equal(approved.aiAdvisor.proposals[0].before.annotations.length,9);
  const changed = clone(state); changed.aiAdvisor.annotations.find(row => row.blockId === 'health').comment = 'concurrent edit';
  assert.throws(() => apply(changed,p),/conflict/i);
});

test('privacy report preview supports health alone and revoked learning hides comments in nested report data', () => {
  const state = fixture(); state.aiAdvisor.annotations = ['learning','health','events'].map(privacyAnnotation);
  const p = propose(state,'report_annotate',{range:{start:'2026-10-07',end:'2026-10-07'},annotations:[{blockId:'health',comment:'运动反馈',score:80}]});
  const config = clone(state.aiAdvisor.config); config.permissions.learning = false; config.permissions.events = false;
  const preview = api('projectAdvisorToolPreview')(p,config);
  assert.deepEqual(preview.before.annotations.map(row => row.blockId),['health']);
  assert.deepEqual(preview.after.annotations.map(row => row.blockId),['health','health']);
  assert.equal(preview.before.data.learning,undefined);
  assert.equal(JSON.stringify(preview).includes('COMMENT_learning'),false);
  assert.equal(JSON.stringify(preview).includes('COMMENT_events'),false);
  config.permissions.health = false;
  const hidden = api('projectAdvisorToolPreview')(p,config);
  assert.deepEqual(hidden.after.annotations,[]); assert.deepEqual(hidden.after.data,{});
});

test('privacy context keeps actual day-record fields but excludes nested historical proposals and annotations', () => {
  const state = fixture(); state.aiAdvisor.config.permissions.health = false;
  const record = {systemScore:70,aiScore:75,aiScoreNote:'合法学习反馈',goalSettled:true};
  state.dayRecords = {'2026-10-07':{...record,annotations:[privacyAnnotation('health')],references:{snapshot:{comment:'CONTEXT_PRIVATE'}},proposals:[{after:{comment:'CONTEXT_PRIVATE'}}],privateBlob:'CONTEXT_PRIVATE'}};
  state.aiAdvisor.annotations = [privacyAnnotation('health')];
  state.aiAdvisor.messages = [{content:'CONTEXT_PRIVATE'}]; state.aiAdvisor.proposals = [{after:{comment:'CONTEXT_PRIVATE'}}];
  state.tasks[0].references = {comment:'CONTEXT_PRIVATE'};
  state.tasks[0].subject = {snapshot:{comment:'CONTEXT_PRIVATE'}};
  const context = api('readAdvisorContext')(state);
  assert.deepEqual(context.learning.dayRecords,{'2026-10-07':record});
  assert.equal(context.learning.tasks[0].subject,undefined);
  assert.equal(JSON.stringify(context).includes('CONTEXT_PRIVATE'),false);
  assert.equal(JSON.stringify(context).includes('COMMENT_health'),false);
  assert.equal(context.proposals,undefined); assert.equal(context.messages,undefined);
  assert.equal(state.dayRecords['2026-10-07'].annotations.length,1);
});

test('privacy knowledge preview projects binary-free before and after with typed review history', () => {
  const state = fixture(); state.settings.plugins['knowledge-base'] = {status:'installed',enabled:true};
  state.pluginData = {'knowledge-base':{
    nodes:[{id:'node-1',name:'集合',fileData:'BINARY_PRIVATE'}],
    cards:[{id:'card-kb',nodeId:'node-1',front:'集合？',back:'对象全体',tags:['数学'],history:[{at:1,rating:'good',intervalDays:3,bytes:'BINARY_PRIVATE',references:{comment:'BINARY_PRIVATE'}}],apiKey:'SECRET_PRIVATE',fileData:'BINARY_PRIVATE'}],
    resources:[{id:'r1',name:'教材',type:'pdf',url:'https://example.com/book',fileData:'BINARY_PRIVATE',base64:'BINARY_PRIVATE',bytes:[1,2],content:'BINARY_PRIVATE'},{id:'r2',url:'data:application/pdf;base64,BINARY_PRIVATE'}],
  }};
  const p = propose(state,'knowledge_update_card',{id:'card-kb',back:'新的答案'});
  const preview = api('projectAdvisorToolPreview')(p,state.aiAdvisor.config);
  for (const side of ['before','after']) {
    assert.deepEqual(preview[side].knowledgeBase.cards[0].history,[{at:1,rating:'good',intervalDays:3}]);
    assert.equal(preview[side].knowledgeBase.resources[0].url,'https://example.com/book');
    assert.equal(preview[side].knowledgeBase.resources[1].url,undefined);
  }
  assert.equal(preview.before.knowledgeBase.cards[0].back,'对象全体');
  assert.equal(preview.after.knowledgeBase.cards[0].back,'新的答案');
  for (const marker of ['BINARY_PRIVATE','SECRET_PRIVATE']) {
    assert.equal(JSON.stringify(preview).includes(marker),false);
    assert.equal(JSON.stringify(api('readAdvisorContext')(state)).includes(marker),false);
  }
  const approved = apply(state,p);
  assert.equal(approved.pluginData['knowledge-base'].resources[0].fileData,'BINARY_PRIVATE');
  assert.equal(approved.pluginData['knowledge-base'].cards[0].history[0].bytes,'BINARY_PRIVATE');
});

test('privacy preview fails closed without current config or revoked capability and never echoes raw args', () => {
  const state = fixture(), p = propose(state,'task_update',{id:'task-1',title:'私有任务'});
  p.summary = 'DO_NOT_ECHO'; p.args.extra = {comment:'DO_NOT_ECHO'};
  const config = clone(state.aiAdvisor.config); config.capabilities = [];
  for (const settings of [config,undefined,{}]) {
    const safe = api('projectAdvisorToolPreview')(p,settings);
    assert.deepEqual(safe.before,{}); assert.deepEqual(safe.after,{});
    assert.equal(JSON.stringify(safe).includes('私有任务'),false);
    assert.equal(JSON.stringify(safe).includes('DO_NOT_ECHO'),false);
  }
  assert.throws(() => api('projectAdvisorToolPreview')({...p,tool:'arbitrary_eval'},state.aiAdvisor.config),/Unknown|Invalid/i);
});

test('privacy neutral controls never forward unrelated activity or unclassified job text when any category is denied', () => {
  const state = fixture(); state.aiAdvisor.config.permissions.learning = false;
  state.aiAdvisor.activity = [{id:'old',type:'reminder',text:'DENIED_HISTORY',createdAt:now,status:'approved',proposal:{after:{text:'DENIED_HISTORY'}}}];
  state.aiAdvisor.jobs.push(api('createAdvisorJob')({title:'DENIED_HISTORY',prompt:'DENIED_HISTORY',schedule:{type:'daily',time:'08:00'}},{now,id:'old-job'}));
  for (const [tool,args] of [['reminder',{text:'当前提醒'}],['jobs_update',{id:'old-job',enabled:false}],['jobs_cancel',{id:'old-job'}]]) {
    const p = propose(state,tool,args), safe = api('projectAdvisorToolPreview')(p,state.aiAdvisor.config);
    assert.equal(JSON.stringify(safe).includes('DENIED_HISTORY'),false);
    if (tool.startsWith('jobs_')) {
      assert.equal(safe.before.jobs[0].id,'old-job'); assert.equal(safe.after.jobs[0].title,undefined);
      assert.equal(safe.after.jobs[0].prompt,undefined);
    } else { assert.deepEqual(safe.before.activity,[]); assert.equal(safe.after.activity[0].text,undefined); }
  }
});

test('privacy preview covers every registered mutation with whitelisted snapshots and no secret or opaque references', () => {
  const state = fixture();
  state.sleepRecords = [{id:'sleep-1',date:'2026-10-06',bedtime:'23:00',wakeup:'07:00',quality:'good',durationHr:8,reference:{text:'OPAQUE_PRIVATE'}}];
  state.exerciseRecords = [{id:'exercise-1',date:'2026-10-06',type:'散步',duration:20,intensity:'low',note:'放松',apiKey:'SECRET_PRIVATE',reference:{text:'OPAQUE_PRIVATE'}}];
  state.events = [{id:'event-1',title:'会议',date:'2026-10-08',priority:'medium',completed:false,records:[{date:'2026-10-07',time:'10:00',text:'准备材料',reference:{text:'OPAQUE_PRIVATE'}}]}];
  state.settings.plugins['knowledge-base'] = {status:'installed',enabled:true};
  state.settings.plugins['skill-tree'] = {status:'installed',enabled:true};
  state.pluginData = {'knowledge-base':{nodes:[{id:'node-1'}],cards:[{id:'kb-1',nodeId:'node-1',front:'定义',back:'答案',history:[]}],resources:[]}};
  state.skillProgress = {math:{hoursAccumulated:2,spInjected:4,manualNotes:'旧笔记',unlocked:true,history:[],reference:{text:'OPAQUE_PRIVATE'}}};
  state.aiAdvisor.jobs = [api('createAdvisorJob')({title:'定时提醒',prompt:'回看学习',schedule:{type:'daily',time:'08:00'}},{now,id:'job-1'})];
  const calls = {
    task_create:{title:'英语'},task_update:{id:'task-1',title:'复习数学'},
    timetable_update_course:{id:'course-1',teacher:'李老师'},timetable_update_plan_block:{planId:'plan-1',blockId:'card-1',title:'新计划'},
    sleep_create:{date:'2026-10-07',bedtime:'23:00',wakeup:'07:00',quality:'good'},sleep_update:{id:'sleep-1',quality:'fair'},sleep_delete:{id:'sleep-1'},
    exercise_create:{date:'2026-10-07',type:'跑步',duration:30,intensity:'medium'},exercise_update:{id:'exercise-1',duration:40},exercise_delete:{id:'exercise-1'},
    keydate_create:{label:'考试',date:'2026-10-09'},keydate_update:{index:0,label:'新日期'},keydate_delete:{index:0},
    event_create:{title:'汇报',date:'2026-10-09'},event_update:{id:'event-1',completed:true},event_delete:{id:'event-1'},
    plugin_install:{id:'knowledge-base'},report_annotate:{range:{start:'2026-10-07',end:'2026-10-07'},annotations:[{blockId:'tasks',comment:'任务反馈',score:80},{blockId:'health',comment:'健康反馈',score:85}]},
    reminder:{text:'当前提醒'},jobs_create:{title:'新工作',prompt:'新提示',schedule:{type:'once',at:'2026-10-08T08:00:00+09:00'}},jobs_update:{id:'job-1',prompt:'新提示'},jobs_cancel:{id:'job-1'},
    trigger_config:{enabled:true,events:['timer.ended']},knowledge_create_card:{nodeId:'node-1',front:'问题',back:'答案'},knowledge_update_card:{id:'kb-1',back:'新答案'},
  };
  const registered = api('getAdvisorTools')(state.aiAdvisor.config).map(row => row.function.name).filter(name => name !== 'information_read'&&!name.startsWith('skill_')); // Skill tool projection is covered by skill-tree-advisor tests.
  assert.deepEqual(Object.keys(calls).sort(),registered.sort());
  const original = JSON.stringify(state);
  for (const [tool,args] of Object.entries(calls)) {
    const local = propose(state,tool,args,{now,id:'coverage-'+tool});
    const input = clone(local);
    input.args.reference = {text:'OPAQUE_PRIVATE'}; input.summary = 'OPAQUE_PRIVATE';
    for (const side of ['before','after']) {
      input[side].reference = {text:'OPAQUE_PRIVATE'}; input[side].apiKey = 'SECRET_PRIVATE';
    }
    const safe = api('projectAdvisorToolPreview')(input,state.aiAdvisor.config);
    assert.equal(safe.tool,tool); assert.equal(safe.status,'pending');
    assert.ok(Object.keys(safe.before).length,tool+' before'); assert.ok(Object.keys(safe.after).length,tool+' after');
    for (const marker of ['OPAQUE_PRIVATE','SECRET_PRIVATE']) assert.equal(JSON.stringify(safe).includes(marker),false,tool);
    const config = clone(state.aiAdvisor.config); config.capabilities = [];
    assert.deepEqual(api('projectAdvisorToolPreview')(input,config).before,{});
    assert.deepEqual(api('projectAdvisorToolPreview')(input,config).after,{});
    if (tool === 'report_annotate') assert.deepEqual(safe.after.annotations.map(row => row.blockId),['tasks','health']);
    if (tool === 'reminder') assert.equal(safe.after.activity[0].text,'当前提醒');
    if (tool === 'jobs_create') assert.equal(safe.after.jobs.at(-1).prompt,'新提示');
    if (tool === 'timetable_update_plan_block') assert.deepEqual(safe.after.timetable.plans[0].cards[0].weekRule,{mode:'custom',weeks:[1,2]});
  }
  assert.equal(JSON.stringify(state),original);
});
