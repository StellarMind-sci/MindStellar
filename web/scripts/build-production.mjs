import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {readdir, readFile} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const web = fileURLToPath(new URL('../', import.meta.url));
const dist = path.resolve(web, '../tmp/sites-public/dist');
const expected = JSON.parse(await readFile(new URL('../release-inputs/2.4.1/sha256.json', import.meta.url)));
const env = {...process.env, MINDSTELLAR_PRODUCTION_BUILD: '2.4.1'};

for (const step of ['build-imports', 'build-plugins', 'build-workspace', 'build-knowledge-formats', 'build-deferred', 'build-browser-extension', 'build-public-site']) {
  const result = spawnSync(process.execPath, [path.join(web, 'scripts', step + '.mjs')], {cwd: web, env, stdio: 'inherit'});
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status ?? 1);
}

const pending = new Set(Object.keys(expected));
const errors = [];
async function verify(dir) {
  for (const entry of await readdir(dir, {withFileTypes: true})) {
    const file = path.join(dir, entry.name);
    if (entry.isDirectory()) { await verify(file); continue; }
    const name = path.relative(dist, file).split(path.sep).join('/');
    if (!pending.delete(name)) { errors.push('Unexpected: ' + name); continue; }
    const hash = createHash('sha256').update(await readFile(file)).digest('hex');
    if (hash !== expected[name]) errors.push('SHA-256 mismatch: ' + name);
  }
}
await verify(dist);
for (const name of pending) errors.push('Missing: ' + name);
if (errors.length) throw new Error(errors.join('\n'));
console.log('Verified ' + Object.keys(expected).length + ' production files in ' + dist);

