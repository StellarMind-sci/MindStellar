import test from 'node:test';
import assert from 'node:assert/strict';
import {formatSourceSelection, safeSourceURL, sourceTokens, atomicSourceSelection} from '../modules/knowledge-source-editor.mjs';
test('format replaces italic markers even with inner selection',()=>{
 assert.deepEqual(formatSourceSelection('*hello*',1,6,'bold'),{text:'**hello**',start:2,end:7});
 assert.equal(formatSourceSelection('**hello**',2,7,'italic').text,'*hello*');
 assert.equal(formatSourceSelection('hello',0,5,'heading').text,'## hello');
 assert.equal(formatSourceSelection('a\nb',0,3,'list').text,'- a\n- b');
});
test('media selections encompass full marker; safe URLs only',()=>{
 const source='a {{media:abc}} z';
 assert.deepEqual(atomicSourceSelection(source,5,7),{start:2,end:15});
 assert.equal(safeSourceURL('javascript:alert(1)'),null);
 assert.equal(safeSourceURL('https://example.com'),'https://example.com');
 assert.equal(sourceTokens(source)[0].value,'abc');
});
