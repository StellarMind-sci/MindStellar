import test from 'node:test';
import assert from 'node:assert/strict';
import {createSkillTreeService} from '../modules/skill-tree-service.mjs';
import {createSkillTreeHost} from '../modules/skill-tree-host.mjs';
import {createSkillTaskLinks} from '../modules/skill-tree-task-links.mjs';

async function fixture(){
 let state={sp:0,tasks:[],settings:{plugins:{'skill-tree':{status:'installed',enabled:true}}}},fail=false,refreshes=0;
 const api={getState:()=>state,toast:()=>{},commit:async(fn)=>{if(fail)return false;const next=structuredClone(state);fn(next);state=next;return true;}};
 const service=createSkillTreeService(api);await service.initialize();await service.dispatch({type:'node.create',data:{id:'a',title:'算法基础',targetMinutes:120}});
 const timer={running:false,duration:1800,remaining:1800,selectedSkillNodes:[]};let starts=0,navigations=0;
 const bridge={timer:()=>timer,hasOpenLog:()=>false,navigate:()=>navigations++,startFocus:()=>starts++,refresh:()=>refreshes++};
 return {api,service,timer,bridge,host:createSkillTreeHost(api,service,bridge),links:createSkillTaskLinks(api,service,bridge),stats:()=>({starts,navigations,refreshes}),fail:()=>fail=true};
}
test('start learning navigates and preselects without starting or replacing an active timer',async()=>{
 const f=await fixture();f.host.startLearning('a');assert.deepEqual(f.timer.selectedSkillNodes,['a']);assert.equal(f.timer.running,false);assert.equal(f.stats().starts,0);assert.equal(f.stats().navigations,1);
 f.timer.running=true;f.timer.selectedSkillNodes=['existing'];f.host.startLearning('a');assert.deepEqual(f.timer.selectedSkillNodes,['existing']);assert.equal(f.stats().starts,0);
});
test('node tasks persist in the shared task store, deduplicate and retain other node links',async()=>{
 const f=await fixture();const first=await f.links.createTask('a');const again=await f.links.createTask('a');assert.equal(first.id,again.id);assert.equal(f.api.getState().tasks.length,1);assert.deepEqual(first.skillNodes,['a']);
 await f.api.commit(d=>d.tasks.push({id:'existing',title:'已有任务',skillNodes:['legacy'],completed:false}));await f.links.linkTask('a','existing');await f.links.linkTask('a','existing');assert.deepEqual(f.api.getState().tasks[1].skillNodes,['legacy','a']);
 assert.equal(f.links.listForNode('a').length,2);await f.links.unlinkTask('a','existing');assert.deepEqual(f.api.getState().tasks[1].skillNodes,['legacy']);assert.equal(f.api.getState().skillTree.allocations.length,0);assert.equal(f.api.getState().sp,0);
 f.fail();await assert.rejects(f.links.linkTask('a','existing'),/保存/);assert.deepEqual(f.api.getState().tasks[1].skillNodes,['legacy']);
});
