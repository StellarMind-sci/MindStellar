import test from 'node:test';
import assert from 'node:assert/strict';
import {parseKnowledgeCSV,knowledgeSections,knowledgeLanguage} from '../modules/knowledge-formats.mjs';
test('CSV preserves quoted delimiters, line breaks, escaped quotes and trailing cells',()=>{assert.deepEqual(parseKnowledgeCSV('\uFEFF姓名,备注,\r\n小明,"第一行\n第二行, ""引号""",\r\n'),[['姓名','备注',''],['小明','第一行\n第二行, "引号"','']]);assert.throws(()=>parseKnowledgeCSV('a,"unterminated'),/引号/);});
test('code files and fences never become Markdown chapters',()=>{assert.equal(knowledgeLanguage('test.py'),'python');assert.equal(knowledgeLanguage('test.java'),'java');assert.equal(knowledgeLanguage('test.cpp'),'cpp');assert.equal(knowledgeSections({name:'test.py',text:'# title\n## comment\nprint(1)'}).items.length,1);const s=knowledgeSections({name:'test.md',text:'# 标题\n## 一\n```python\n## comment\n```\n## 二\n正文'});assert.deepEqual(s.items.map(x=>x.title),['一','二']);assert.match(s.items[0].body,/## comment/);});
