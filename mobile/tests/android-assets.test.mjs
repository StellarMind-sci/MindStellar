import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {OFFICIAL_PLUGIN_CATALOG} from '../src/modules/plugin-catalog.mjs';

test('Android copied assets retain every offline plugin with its catalog hash',async()=>{
 for(const item of OFFICIAL_PLUGIN_CATALOG){
  assert.ok(item.url.startsWith('mindstellar-plugins/'),'keep JSON packages outside Capacitor Cordova injection directory');
  const bytes=await readFile(new URL('../android/app/src/main/assets/public/'+item.url,import.meta.url));
  assert.equal(createHash('sha256').update(bytes).digest('hex'),item.sha256,item.id);
 }
});
