// The app works offline from a list of files in sw.js. A file missing from it
// makes the first offline launch fail, so the list is checked against the disk
// and against every import. Run: node --test tests/
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assets = path.join(root, 'app/src/main/assets');
const read = (file) => fs.readFileSync(file, 'utf8');
const sw = read(path.join(assets, 'src/sw.js'));
const listed = [...sw.matchAll(/^\s*'(\/[^']+)',?\s*$/gm)].map((m) => m[1]);

const onDisk = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) walk(full);
    else onDisk.push('/' + path.relative(assets, full).split(path.sep).join('/'));
  }
})(assets);

// Files that need not be cached: the worker itself, licences and notices.
const exempt = (file) =>
  file === '/src/sw.js' || /\.(md|txt)$/.test(file) || file.endsWith('.LICENSE.txt');

test('the file list has no duplicates and names only existing files', () => {
  assert.equal(new Set(listed).size, listed.length);
  assert.deepEqual(listed.filter((f) => !onDisk.includes(f)), []);
});

test('every runtime file on disk is cached', () => {
  assert.deepEqual(onDisk.filter((f) => !exempt(f) && !listed.includes(f)), []);
});

test('every import resolves to a cached file', () => {
  const missing = [];
  for (const file of listed.filter((f) => f.endsWith('.js'))) {
    const source = read(path.join(assets, file));
    for (const m of source.matchAll(/(?:from\s*|import\s*\(\s*|import\s+)['"](\.{0,2}\/[^'"?]+)(?:\?[^'"]*)?['"]/g)) {
      const target = m[1].startsWith('/')
        ? m[1]
        : '/' + path.posix.join(path.posix.dirname(file).slice(1), m[1]);
      if (!listed.includes(target)) missing.push(`${file} -> ${target}`);
    }
  }
  assert.deepEqual(missing, []);
});

test('the cache name changes format only as smeny-v<number>', () => {
  assert.match(sw, /^const CACHE = 'smeny-v\d+';/m);
});

test('the README names the version that build.gradle builds', () => {
  const gradle = read(path.join(root, 'app/build.gradle')),
    version = gradle.match(/versionName '(\d+\.\d+\.\d+)/)[1],
    readme = read(path.join(root, 'README.md'));
  assert.ok(readme.includes(`**Směny ${version}**`), `README should say Směny ${version}`);
});
