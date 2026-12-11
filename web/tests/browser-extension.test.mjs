import test from 'node:test';
import assert from 'node:assert/strict';
import {systemForUrl} from '../academic-bridge/systems.mjs';
test('system/version recognition reuses EAMS collector while retaining AHNU verification scope',()=>{assert.equal(systemForUrl('https://jw.ahnu.edu.cn/student/for-std/course-table').id,'ahnu');const generic=systemForUrl('https://teaching.example.edu/student/for-std/course-table');assert.equal(generic.id,'generic-eams');assert.equal(generic.adapterVersion,'1.0.0');assert.equal(generic.verification.fullWorkflow,false);assert.equal(systemForUrl('http://teaching.example.edu/student/for-std/course-table'),null);assert.equal(systemForUrl('https://teaching.example.edu/other'),null);});
