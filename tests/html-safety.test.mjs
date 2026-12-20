// Tripwire against HTML injection. The app builds most of its interface with
// textContent. The few innerHTML templates that interpolate a value are listed
// below after review. A new interpolation fails this test until it has been
// checked: use textContent, or escape the value and add it here with the reason.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const src = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../app/src/main/assets/src');
const skip = new Set(['fflate.js', 'sw.js']);

// Reviewed expressions and why they are safe.
const REVIEWED = new Map([
  ['app.js', [
    'label[0].toUpperCase()+label.slice(1)', // toLocaleDateString output
    "kind", // tileType(): one of D, N, P, V ...
    "shift?'Upravit':'Přidat směnu'", // constants
    'd.label[0].toUpperCase()+d.label.slice(1)', // month name from toLocaleDateString
    "d.hasData?money.format(d.calc.net):'—'", // formatted number
    'tone', 'title', 'hint', // constants of the menu table
  ]],
]);
// Expressions that only insert a bundled icon or an escaped note.
const SAFE = [
  /^symbols\[[^\]]+\]$/,
  /^symbols\.[\w-]+$/,
  /^escapeHtml\(/,
  /^continuation \?/, // entry caption: constants and SHIFT_TYPES
  /^s\.type === 'shiftOff' \?/, // times and escapeHtml(s.note) only
];

function interpolations(source) {
  const found = [];
  const assign = /(innerHTML|outerHTML)\s*\+?=\s*(`(?:[^`\\]|\\.)*`)|insertAdjacentHTML\([^,]+,\s*(`(?:[^`\\]|\\.)*`)/gs;
  for (const m of source.matchAll(assign)) {
    const body = m[2] || m[3];
    for (const e of body.matchAll(/\$\{((?:[^{}]|\{[^{}]*\})*)\}/g)) found.push(e[1].trim());
  }
  return found;
}

test('HTML templates interpolate only reviewed expressions', () => {
  const unreviewed = [];
  for (const file of fs.readdirSync(src).filter((f) => f.endsWith('.js') && !skip.has(f))) {
    const reviewed = REVIEWED.get(file) || [];
    for (const expression of interpolations(fs.readFileSync(path.join(src, file), 'utf8')))
      if (!reviewed.includes(expression) && !SAFE.some((re) => re.test(expression)))
        unreviewed.push(`${file}: \${${expression}}`);
  }
  assert.deepEqual(unreviewed, []);
});

test('the scanner sees the interpolations it is meant to guard', () => {
  assert.deepEqual(interpolations('el.innerHTML = `<b>${user.name}</b>${symbols.plus}`;'), ['user.name', 'symbols.plus']);
  assert.deepEqual(interpolations("el.insertAdjacentHTML('beforeend', `<i>${x}</i>`)"), ['x']);
  assert.deepEqual(interpolations("el.textContent = `${a}`"), []);
  assert.ok(interpolations(fs.readFileSync(path.join(src, 'app.js'), 'utf8')).length >= 5);
});

test('no document.write, eval or inline event handlers in the bundled code', () => {
  const offenders = [];
  for (const file of fs.readdirSync(src).filter((f) => f.endsWith('.js') && !skip.has(f))) {
    const text = fs.readFileSync(path.join(src, file), 'utf8');
    if (/document\.write\(|\beval\(|new Function\(/.test(text)) offenders.push(file);
    if (/<[a-z][^>]*\son(click|load|error|change|input)=/i.test(text)) offenders.push(file + ' (inline handler)');
  }
  assert.deepEqual(offenders, []);
});
