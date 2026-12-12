import test from 'node:test';
import assert from 'node:assert/strict';
import {navigationItems,workspaceStats,goalMessage,reorderNavigation} from '../modules/workspace-navigation.mjs';
test('extension navigation shows only installed and enabled plugins in saved order',()=>{
 const state={settings:{plugins:{'ai-advisor':{status:'installed',enabled:false},'knowledge-base':{status:'installed',enabled:true},'skill-tree':{status:'not-installed',enabled:true}},workspaceNavigation:{order:['knowledge-base','reminders']}}};
 assert.deepEqual(navigationItems(state).extensions.map(x=>x.id),['knowledge-base','reminders','health','events']);
});
test('reorder retains hidden plugins so reinstall restores a users position',()=>{
 assert.deepEqual(reorderNavigation(['health','ai-advisor','events','reminders'],'reminders','health'),['reminders','health','ai-advisor','events']);
});
test('statistics use valid saved study including free learning, never rest',()=>{
 const state={sessions:[{mode:'free',durationSec:900,startAt:'2026-11-08T12:00:00'},{mode:'focus30',durationSec:1800,startAt:'2026-11-07T12:00:00'},{mode:'break-custom',durationSec:600,startAt:'2026-11-08T12:00:00'},{mode:'free',durationSec:-4,startAt:'2026-11-08'}],streak:{count:2},sp:48};
 assert.deepEqual(workspaceStats(state,'2026-11-08'),{todaySeconds:900,totalSeconds:2700,streak:2,sp:48});
});
test('goal atmosphere handles unset empty and achieved without NaN or expanded content',()=>{
 assert.match(goalMessage({goals:{dailyHours:0,dailyTasks:0}},'2026-11-08',9),/目标/);
 assert.match(goalMessage({goals:{dailyHours:1,dailyTasks:1},sessions:[],tasks:[]},'2026-11-08',9),/开始/);
 assert.match(goalMessage({goals:{dailyHours:1,dailyTasks:0},sessions:[{mode:'free',durationSec:3600,startAt:'2026-11-08T10:00:00'}]},'2026-11-08',12),/达成/);
});

test('reordering a row down moves it past its neighbor',()=>assert.deepEqual(reorderNavigation(['a','b','c'],'a','b'),['b','a','c']));
