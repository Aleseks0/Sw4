process.env.TZ = 'Europe/Prague';
import test from 'node:test';
import assert from 'node:assert/strict';

const src = '../app/src/main/assets/src/';
const { analyzePayslip } = await import(src + 'payslip-diff.js');
const { comparePayslip } = await import(src + 'productivity.js');
const { calculate, DEFAULT_SETTINGS } = await import(src + 'model.js');

const row = (key, estimate, actual, unit = 'Kč', label = key) => ({
  key, label, unit, estimate, actual,
  difference: estimate !== null && actual !== null ? Math.round((actual - estimate) * 100) / 100 : null,
});
const byKey = (analysis, key) => analysis.entries.find((e) => e.key === key);

test('a payslip equal to the calculation is reported as matching', () => {
  const a = analyzePayslip([row('gross', 30000, 30000), row('net', 24590, 24590)]);
  assert.equal(a.summary.different, 0);
  assert.match(a.headline, /odpovídá výpočtu \(2 z 2/);
});

test('one crown of rounding is not a finding, two crowns is', () => {
  const a = analyzePayslip([row('tax', 1930, 1931), row('social', 2130, 2132)]);
  assert.equal(byKey(a, 'tax').status, 'rounding');
  assert.equal(byKey(a, 'social').status, 'difference');
});

test('hours have a tighter tolerance than money', () => {
  const a = analyzePayslip([row('ot25', 4, 4.04, 'h'), row('ot50', 4, 4.5, 'h')]);
  assert.equal(byKey(a, 'ot25').status, 'rounding');
  assert.equal(byKey(a, 'ot50').status, 'difference');
});

test('when gross pay differs, deductions and net pay are consequences, not causes', () => {
  const a = analyzePayslip([
    row('gross', 30600, 30000), row('net', 24800, 24400), row('tax', 2000, 1920),
    row('social', 2172, 2130), row('weekendPremium', 600, 0, 'Kč', 'Víkendy'),
  ]);
  for (const key of ['net', 'tax', 'social']) assert.equal(byKey(a, key).status, 'consequence', key);
  assert.equal(byKey(a, 'weekendPremium').status, 'difference');
  assert.match(byKey(a, 'weekendPremium').hint, /soboty|sobot/);
  assert.equal(a.summary.consequences, 3);
  assert.match(a.headline, /Čistý plat na pásce je o 400 Kč nižší/);
  assert.match(a.headline, /víkendy \(−600 Kč\)/);
});

test('without a gross difference, a deduction difference stays a finding', () => {
  const a = analyzePayslip([row('gross', 30000, 30000), row('tax', 1930, 1800)]);
  assert.equal(byKey(a, 'tax').status, 'difference');
});

test('findings come first, largest difference first, matches last', () => {
  const a = analyzePayslip([
    row('bonus', 0, 0), row('nightPremium', 195, 100), row('weekendPremium', 600, 0), row('riskPay', 10, 10),
  ]);
  assert.deepEqual(a.entries.map((e) => e.key), ['weekendPremium', 'nightPremium', 'bonus', 'riskPay']);
});

test('items without an estimate are counted but never called different', () => {
  const a = analyzePayslip([row('pension', null, 500), row('savings', null, 900)]);
  assert.equal(a.summary.noEstimate, 2);
  assert.match(a.headline, /nemá odhad/);
});

test('rows without a payslip value are ignored; nothing entered gives guidance', () => {
  const a = analyzePayslip([row('gross', 30000, null), row('net', 24590, null)]);
  assert.equal(a.entries.length, 0);
  assert.match(a.headline, /Zadejte částky/);
});

test('the headline names at most three causes', () => {
  const a = analyzePayslip(['a', 'b', 'c', 'd', 'e'].map((k, i) => row(k, 1000, 1000 - (i + 1) * 100)));
  assert.equal((a.headline.match(/Kč\)/g) || []).length, 3);
});

test('works on real rows from the calculation', () => {
  const settings = { ...DEFAULT_SETTINGS, tariffAuto: false, tariff: 30000, averageHourly: 300 };
  const calc = calculate([], settings, '2026-01');
  const exact = analyzePayslip(comparePayslip(calc, { gross: 30000, net: 24590, tax: 1930 }));
  assert.equal(exact.summary.different, 0);
  const wrong = analyzePayslip(comparePayslip(calc, { gross: 30000, net: 24000 }));
  assert.equal(byKey(wrong, 'net').status, 'difference');
  assert.match(wrong.headline, /o 590 Kč nižší/);
});
