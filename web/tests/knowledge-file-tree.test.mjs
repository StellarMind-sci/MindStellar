import test from 'node:test';
import assert from 'node:assert/strict';
import {createFileTreeModel} from '../modules/knowledge-file-tree.mjs';
const docs=[{id:'a',name:'A',group:'课程'},{id:'b',name:'B',group:'课程'},{id:'c',name:'C'}];
test('migrates groups, persists placement independent of document revisions',()=>{const m=createFileTreeModel({},docs);const folder=m.folders[0];assert.equal(folder.name,'课程');assert.deepEqual(m.filesUnder([folder.id]),['a','b']);m.move(['c'],folder.id);const restored=createFileTreeModel(m.snapshot(),docs);assert.deepEqual(restored.filesUnder([folder.id]),['a','b','c']);assert.equal(docs[2].group,undefined);});
test('rejects cycles and supports root order, nested selection dedup and recursive removal',()=>{const m=createFileTreeModel({},docs);const parent=m.folders[0].id;const child=m.addFolder('子目录',parent);assert.throws(()=>m.move([parent],child.id),/子目录/);m.move(['a'],child.id);assert.deepEqual(new Set(m.filesUnder([parent,child.id,'a'])),new Set(['a','b']));m.move(['c'],null,'a');assert.equal(m.parent('c'),null);m.remove([parent]);assert.equal(m.folders.length,0);assert.equal(m.parent('c'),null);});
test('restoration handles cyclic/corrupt metadata without hanging',()=>{const m=createFileTreeModel({folders:[{id:'x',name:'X',parentId:'y'},{id:'y',name:'Y',parentId:'x'}],files:{a:{parentId:'missing'}}},docs);assert.equal(m.parent('a'),null);assert.doesNotThrow(()=>m.path('x'));});
test('moving a selected folder and its file preserves nesting',()=>{const m=createFileTreeModel({},docs);const parent=m.folders[0].id;const target=m.addFolder('目标');m.move([parent,'a'],target.id);assert.equal(m.parent(parent),target.id);assert.equal(m.parent('a'),parent);});
test('manual reordering persists among peers and files can move back to root',()=>{const m=createFileTreeModel({},docs);const parent=m.folders[0].id;m.move(['b'],parent,'a');assert.deepEqual(m.children(parent).map(n=>n.id),['b','a']);m.move(['b'],null);assert.equal(m.parent('b'),null);assert.deepEqual(m.filesUnder([parent]),['a']);});

test('native inventory owns placement and empty folders while metadata preserves favorites',()=>{
 const docs=[{id:'native',name:'Native.md',group:'must not migrate',nativeLocation:{mountId:'root',relativePath:'empty/Native.md'},nativeParentId:'empty'}];
 const folders=[{id:'empty',name:'Empty',parentId:null,nativeLocation:{mountId:'root',relativePath:'empty'}}];
 const old={folders:[{id:'empty',name:'Stale',parentId:null,pinned:true},{id:'gone',name:'Gone',nativeLocation:{}}],files:{native:{parentId:'gone',favorite:true}}};
 const m=createFileTreeModel(old,docs,folders);
 assert.equal(m.parent('native'),'empty');assert.equal(m.files.native.favorite,true);assert.equal(m.folders[0].name,'Empty');assert.equal(m.folders[0].pinned,true);assert.equal(m.folders.length,1);
 const empty=createFileTreeModel(m.snapshot(),[],folders);assert.equal(empty.folders.length,1);assert.deepEqual(empty.children('empty'),[]);
 const refreshed=createFileTreeModel(m.snapshot(),[{...docs[0],nativeParentId:null}],folders);assert.equal(refreshed.parent('native'),null);
});
