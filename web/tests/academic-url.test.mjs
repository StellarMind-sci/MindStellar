import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeAcademicUrl} from '../modules/academic-url.mjs';
test('academic URLs distinguish empty, domain, invalid and unsafe input',()=>{
 assert.throws(()=>normalizeAcademicUrl('  '),/先选择/);
 assert.equal(normalizeAcademicUrl(' jw.ahnu.edu.cn/path '),'https://jw.ahnu.edu.cn/path');
 assert.equal(normalizeAcademicUrl('http://jw.ahnu.edu.cn/'),'http://jw.ahnu.edu.cn/');
 for(const input of ['javascript:alert(1)','file:///C:/x','https://a b.cn','https://u:p@a.cn','not-a-url','https://-bad.cn'])assert.throws(()=>normalizeAcademicUrl(input));
});
