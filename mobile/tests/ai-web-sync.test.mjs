import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const script = path.join(root, 'scripts', 'sync-web-source.ps1');
const windowsOnly = { skip: process.platform !== 'win32' };

function fixture(t) {
  // Keep fixtures in the OS temp directory; never sync the changing workspace source.
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'mindstellar-ai-web-sync-'));
  t.after(() => fs.rmSync(directory, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 }));
  const source = path.join(directory, 'web', 'index.html');
  const destination = path.join(directory, 'mobile', 'src', 'index.html');
  const vendor = path.join(directory, 'web', 'assets', 'vendor');
  const output = path.join(directory, 'mobile', 'public', 'assets', 'vendor');
  for (const folder of [vendor, path.join(directory, 'web', 'modules'), path.join(directory, 'web', 'scripts')]) {
    fs.mkdirSync(folder, { recursive: true });
  }
  fs.writeFileSync(source, '<!-- MINDSTELLAR_WEB_V1 --><html><head></head><body><img src="./assets/vendor/openai.svg"></body></html>');
  fs.writeFileSync(path.join(directory, 'web', 'modules', 'example.mjs'), 'export const example = true;');
  fs.writeFileSync(path.join(directory, 'web', 'scripts', 'example.js'), 'globalThis.example = true;');
  const hash = createHash('sha256').update(fs.readFileSync(source)).digest('hex');
  return { directory, source, destination, vendor, output, hash };
}

function sync(input, hash = input.hash) {
  // Windows PowerShell must resolve its own modules, not inherit PowerShell 7's paths.
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => key.toUpperCase() !== 'PSMODULEPATH'));
  return spawnSync('powershell.exe', [
    '-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script,
    '-SourcePath', input.source, '-DestinationPath', input.destination,
    '-ExpectedSourceHash', hash,
  ], { encoding: 'utf8', timeout: 30_000, env });
}

test('web sync copies vendor assets recursively and preserves provenance bytes on repeated sync', windowsOnly, t => {
  const input = fixture(t);
  const files = {
    'openai.svg': Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><path d="M0 0"/></svg>\r\n'),
    'google.png': Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 255]),
    'dark/openrouter.svg': Buffer.from('<svg><!-- dark variant --></svg>'),
    'sources.json': Buffer.from('{\r\n  "schemaVersion": 1, "attribution": "标识来源", "providers": {"openai": {"file": "openai.svg"}}\r\n}\r\n'),
  };
  for (const [name, bytes] of Object.entries(files)) {
    const target = path.join(input.vendor, name);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, bytes);
  }
  fs.mkdirSync(input.output, { recursive: true });
  fs.writeFileSync(path.join(input.output, 'unrelated.txt'), 'preserve me');
  fs.writeFileSync(path.join(input.output, 'openai.svg'), 'stale asset');

  for (let attempt = 0; attempt < 2; attempt++) {
    const result = sync(input);
    assert.equal(result.status, 0, result.error?.message ?? result.stderr);
    assert.match(result.stdout, /SYNC_OK/);
    for (const [name, bytes] of Object.entries(files)) {
      const target = path.join(input.output, name);
      assert.ok(fs.existsSync(target), `Missing synced vendor file: ${name}`);
      assert.deepEqual(fs.readFileSync(target), bytes, `Vendor bytes changed: ${name}`);
    }
    assert.equal(fs.readFileSync(path.join(input.output, 'unrelated.txt'), 'utf8'), 'preserve me');
    assert.equal(fs.existsSync(path.join(input.output, 'vendor')), false, 'Do not add an extra vendor directory');
    assert.match(fs.readFileSync(input.destination, 'utf8'), /\.\/assets\/vendor\/openai\.svg/);
    assert.equal(fs.readFileSync(path.join(path.dirname(input.destination), 'modules', 'example.mjs'), 'utf8'), 'export const example = true;');
    assert.equal(fs.readFileSync(path.join(input.directory, 'mobile', 'public', 'scripts', 'example.js'), 'utf8'), 'globalThis.example = true;');
    files['openai.svg'] = Buffer.from('<svg><!-- updated official asset --></svg>');
    fs.writeFileSync(path.join(input.vendor, 'openai.svg'), files['openai.svg']);
  }
});

test('web sync rejects a source hash mismatch before writing vendor assets', windowsOnly, t => {
  const input = fixture(t);
  fs.writeFileSync(path.join(input.vendor, 'sources.json'), '{"schemaVersion":1}');
  fs.mkdirSync(input.output, { recursive: true });
  fs.writeFileSync(path.join(input.output, 'sources.json'), 'existing provenance');
  const result = sync(input, '0'.repeat(64));
  assert.notEqual(result.status, 0);
  assert.equal(fs.readFileSync(path.join(input.output, 'sources.json'), 'utf8'), 'existing provenance');
  assert.equal(fs.existsSync(input.destination), false);
});

test('web sync refreshes the knowledge page with a valid mobile return while preserving opener focus',windowsOnly,t=>{
  const input=fixture(t);fs.writeFileSync(path.join(input.directory,'web','knowledge-base.html'),fs.readFileSync(path.join(root,'..','web','knowledge-base.html')));
  const result=sync(input);assert.equal(result.status,0,result.stderr);
  const html=fs.readFileSync(path.join(input.directory,'mobile','public','knowledge-base.html'),'utf8');
  const definition=html.match(/function goBackToCockpit\(\)\s*\{[\s\S]*?\n\}/)?.[0];assert.ok(definition,'synced current page exposes its actual return action');
  const location={href:'knowledge-base.html'},window={opener:null};vm.runInNewContext(definition+';goBackToCockpit();',{window,location});assert.equal(location.href,'index.html');
  let focused=0,closed=0;window.opener={closed:false,focus:()=>focused++};window.close=()=>closed++;location.href='knowledge-base.html';vm.runInNewContext(definition+';goBackToCockpit();',{window,location});assert.equal(focused,1);assert.equal(closed,1);assert.equal(location.href,'knowledge-base.html');
});
