import {chooseDirectory,chooseFiles,openPath,revealPath,warmupNativeShell} from '../server/native-shell.mjs';
import {mkdtemp,rm,access} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import path from 'node:path';
import test from 'node:test';
import assert from 'node:assert/strict';

test('native bridge compiles once and bounds aborted dialogs without starting them',{skip:process.platform!=='win32'},async()=>{
 const first=await warmupNativeShell();assert.equal(await warmupNativeShell(),first);await access(first);
 const controller=new AbortController();controller.abort();
 await assert.rejects(chooseDirectory({signal:controller.signal}),/cancelled/);
 await assert.rejects(chooseFiles({signal:controller.signal}),/cancelled/);
});
test('native open and reveal reject missing paths promptly',{skip:process.platform!=='win32'},async()=>{
 const directory=await mkdtemp(path.join(tmpdir(),'MindStellar-native-test-'));
 try {await assert.rejects(openPath(path.join(directory,'missing.txt')),/native_shell_failed/);await assert.rejects(revealPath(path.join(directory,'missing.txt'),{selectFile:true}),/native_shell_failed/);}finally{await rm(directory,{recursive:true,force:true});}
});
