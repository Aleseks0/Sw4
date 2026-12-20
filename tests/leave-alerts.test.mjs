process.env.TZ = 'Europe/Prague';
import test from 'node:test';
import assert from 'node:assert/strict';

const src = '../app/src/main/assets/src/';
const { leaveExpiryWarnings, daysToYearEnd, LEAVE_ALERT_DAYS } = await import(src + 'leave-alerts.js');
const { monthChecklist } = await import(src + 'insights.js');
const { DEFAULT_STATE, DEFAULT_SETTINGS } = await import(src + 'model.js');

const shift = (date, type = 'daily', extra = {}) => ({ id: `${date}-${type}`, date, type, length: 8, ...extra });
const state = (shifts, extra = {}) => ({
  ...DEFAULT_STATE,
  settings: { ...DEFAULT_SETTINGS, tariffAuto: false, tariff: 30000 },
  vacationTotal: 200,
  recoveryTotal: 5,
  shifts,
  ...extra,
});
const types = (warnings) => warnings.map((w) => w.type);

test('days to the end of the year', () => {
  assert.equal(daysToYearEnd('2026-12-31'), 0);
  assert.equal(daysToYearEnd('2026-12-20'), 11);
  assert.equal(daysToYearEnd('2026-01-01'), 364);
  assert.equal(daysToYearEnd('2024-01-01'), 365); // leap year
});

test('no warning before the last quarter of the year', () => {
  const s = state([shift('2026-03-02')]);
  assert.deepEqual(leaveExpiryWarnings(s, '2026-06-15'), []);
  assert.equal(daysToYearEnd('2026-09-30'), LEAVE_ALERT_DAYS);
  assert.deepEqual(types(leaveExpiryWarnings(s, '2026-09-29')), []);
  assert.ok(leaveExpiryWarnings(s, '2026-09-30').length > 0);
});

test('unplanned vacation and recovery are reported with the numbers', () => {
  const s = state([shift('2026-03-02'), shift('2026-04-06', 'vacation'), shift('2026-05-04', 'recovery')]);
  const w = leaveExpiryWarnings(s, '2026-12-20');
  assert.deepEqual(types(w), ['vacation', 'recovery', 'note']);
  assert.match(w[0].message, /zbývá 11 dní/);
  assert.match(w[0].message, /192 h dovolené \(nárok 200 h, vyčerpáno 8 h, naplánováno 0 h\)/);
  assert.match(w[1].message, /4 dny regenerace \(nárok 5\)/);
  assert.equal(w[0].amount, 192);
  assert.match(w[2].message, /ověřte/);
});

test('planned future leave counts as planned, not as lapsing', () => {
  const s = state([shift('2026-03-02'), shift('2099-01-01', 'daily')]);
  const used = state(
    [shift('2026-03-02'), ...Array.from({ length: 25 }, (_, i) => shift(`2026-12-${String(i + 1).padStart(2, '0')}`, 'vacation'))],
    { vacationTotal: 200, recoveryTotal: 0 },
  );
  assert.deepEqual(types(leaveExpiryWarnings(used, '2026-12-01')), []); // 25 x 8 h = 200 h
  assert.ok(leaveExpiryWarnings(s, '2026-12-01').length > 0);
});

test('an annual recovery allowance overrides the default', () => {
  const s = state([shift('2026-03-02'), shift('2026-05-04', 'recovery'), shift('2026-06-01', 'recovery')], {
    recoveryByYear: { 2026: 2 },
    vacationTotal: 0,
  });
  assert.deepEqual(leaveExpiryWarnings(s, '2026-12-20'), []);
});

test('a year without any entries gives no warning', () => {
  assert.deepEqual(leaveExpiryWarnings(state([shift('2025-03-02')]), '2026-12-20'), []);
  assert.deepEqual(leaveExpiryWarnings(state([]), '2026-12-20'), []);
});

test('the month check shows it only in the current month', () => {
  const s = state([shift('2026-12-07'), shift('2026-11-03')]);
  const december = monthChecklist(s, '2026-12', { today: '2026-12-20' }).items;
  assert.ok(december.some((t) => t.includes('nenaplánováno je ještě')));
  const november = monthChecklist(s, '2026-11', { today: '2026-12-20' }).items;
  assert.ok(!november.some((t) => t.includes('nenaplánováno je ještě')));
});
