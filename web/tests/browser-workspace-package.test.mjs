import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import JSZip from 'jszip';
import {BROWSER_PACKAGE, BROWSER_EXTENSION_ORIGIN} from '../modules/browser-release.mjs';
import {OFFICIAL_PLUGIN_CATALOG} from '../modules/plugin-catalog.mjs';
import {readPackagedPlugin} from '../modules/packaged-plugin.mjs';

const archive = await JSZip.loadAsync(await readFile(new URL('../' + BROWSER_PACKAGE, import.meta.url)));

test('the release delivers a complete local entry with only packaged executable scripts', async () => {
  const manifest = JSON.parse(await archive.file('manifest.json').async('string'));
  assert.equal(manifest.side_panel.default_path, 'sidepanel.html');
  assert.equal(manifest.action.default_popup, undefined);
  assert.equal(archive.file('popup.html'), null);
  const html = await archive.file('workspace/index.html').async('string');
  for (const tag of html.matchAll(/<script\b([^>]*)>/gi)) {
    const source = /\bsrc="([^"]+)"/.exec(tag[1])?.[1];
    assert.ok(source && !/^(?:[\w-]+:|\/\/)/.test(source), tag[0]);
    assert.ok(archive.file('workspace/' + source.replace(/^\.\//, '')), source);
  }
});

test('all bundled official plugins can be installed offline with their original catalogue digests', async t => {
  const baseURI = BROWSER_EXTENSION_ORIGIN + '/workspace/index.html';
  t.mock.method(globalThis, 'fetch', async url => {
    assert.equal(url.protocol + '//' + url.host, BROWSER_EXTENSION_ORIGIN);
    const entry = archive.file(url.pathname.slice(1));
    assert.ok(entry, url.pathname);
    return new Response(await entry.async('uint8array'));
  });
  const original=Object.getOwnPropertyDescriptor(globalThis, 'document');
  Object.defineProperty(globalThis,'document',{configurable:true,value:{baseURI}});
  t.after(()=>{
    if(original) Object.defineProperty(globalThis,'document',original);
    else delete globalThis.document;
  });
  for (const entry of OFFICIAL_PLUGIN_CATALOG) {
    const pkg = await readPackagedPlugin(entry);
    assert.equal(pkg.manifest.id, entry.id);
    assert.equal(pkg.manifest.version, entry.version);
  }
});
