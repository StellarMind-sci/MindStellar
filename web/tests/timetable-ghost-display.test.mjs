import test from 'node:test';
import assert from 'node:assert/strict';
import {createCanvas} from '@napi-rs/canvas';
import {createPlan} from '../modules/timetable-workspace.mjs';
import {renderTimetableImage} from '../modules/timetable-image.mjs';
import {renderGrid} from '../modules/timetable-presentation.mjs';

test('future cards use the same enabled fields in webpage and actual PNG drawing',async()=>{
 const plan=createPlan({name:'未来安排',startDate:'2026-09-07',weekCount:4,timeline:[{startTime:'09:00',endTime:'10:00'}],cards:[{id:'future',title:'未来课程',type:'course',startTime:'09:17',endTime:'10:00',weekdays:[1],weekRule:{mode:'custom',weeks:[2]},teacher:'应显示的教师',note:'应显示的备注',display:{teacher:true,note:true,startTime:false,endTime:false,weeks:false}}]});
 const canvas=createCanvas(1,1),ctx=canvas.getContext('2d'),drawn=[];
 const fill=ctx.fillText.bind(ctx);ctx.fillText=(value,...args)=>{drawn.push(String(value));return fill(value,...args);};
 canvas.toBlob=callback=>callback(new Blob([canvas.toBuffer('image/png')],{type:'image/png'}));
 const blob=await renderTimetableImage(plan,1,{document:{createElement:()=>canvas}});assert.ok(blob.size>1000);
 assert.ok(drawn.includes('应显示的教师'));assert.ok(drawn.includes('应显示的备注'));
 assert.ok(!drawn.some(s=>s.includes('09:17')));assert.ok(drawn.includes('非本周'));
 const html=renderGrid(plan,1);assert.ok(html.includes('应显示的教师'));assert.ok(html.includes('应显示的备注'));
 assert.ok(!html.replace(/(?:aria-label|title)="[^"]*"/g,'').includes('09:17'));
});
