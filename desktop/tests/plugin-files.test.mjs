import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,rm,writeFile,truncate} from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import {createPluginFilesHandler} from '../modules/plugin-files.mjs';

test('official package IPC only reads allowlisted bytes for the trusted main frame',async t=>{
 const root=await mkdtemp(path.join(os.tmpdir(),'mindstellar-plugin-files-'));t.after(()=>rm(root,{recursive:true,force:true}));const text='{"manifest":{"id":"ai-advisor"},"files":{"entry":"unchanged bytes"}}';await writeFile(path.join(root,'ai-advisor.mindplugin'),text);
 const mainFrame={url:'file:///app.html'},webContents={mainFrame},event={sender:webContents,senderFrame:mainFrame},read=createPluginFilesHandler({webContents,entryUrl:mainFrame.url,pluginsRoot:root});
 assert.equal(await read(event,'ai-advisor'),text);
 for(const id of ['../ai-advisor','custom','ai-advisor.mindplugin','knowledge-base/../../secret'])await assert.rejects(read(event,id),/plugin_id_invalid/);
 await assert.rejects(read({...event,senderFrame:{url:mainFrame.url}},'ai-advisor'),/plugin_origin_denied/);
 await assert.rejects(read({...event,sender:{}},'ai-advisor'),/plugin_origin_denied/);
 await truncate(path.join(root,'ai-advisor.mindplugin'),32*1024*1024+1);await assert.rejects(read(event,'ai-advisor'),/plugin_size_invalid/);
});
