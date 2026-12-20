process.env.TZ = 'Europe/Prague';
import test from 'node:test';
import assert from 'node:assert/strict';

const src = '../app/src/main/assets/src/';
const { yearStatistics, SHORT_MONTHS } = await import(src + 'statistics.js');
const { DEFAULT_STATE, DEFAULT_SETTINGS, calculate } = await import(src + 'model.js');

const settings = { ...DEFAULT_SETTINGS, tariffAuto: false, tariff: 30000, averageHourly: 300 };
const shift = (date, type = 'daily', extra = {}) => ({ id: `${date}-${type}`, date, type, length: 8, ...extra });
const state = (shifts) => ({ ...DEFAULT_STATE, settings, shifts });

test('twelve months, with names and short names', () => {
  const stats = yearStatistics(state([]), 2026);
  assert.equal(stats.months.length, 12);
  assert.equal(stats.months[0].label, 'Leden');
  assert.equal(stats.months[11].short, 'pro');
  assert.equal(SHORT_MONTHS.length, 12);
  assert.equal(stats.monthsWithData, 0);
  assert.equal(stats.averageNet, 0);
  assert.equal(stats.highest, null);
  assert.deepEqual(stats.shares, { night: 0, weekend: 0, overtime: 0 });
});

test('months without entries stay out of totals and the average', () => {
  const shifts = [shift('2026-01-07'), shift('2026-03-04')];
  const stats = yearStatistics(state(shifts), 2026);
  assert.deepEqual(stats.months.filter((m) => m.hasData).map((m) => m.period), ['2026-01', '2026-03']);
  const jan = calculate([shifts[0]], settings, '2026-01').net,
    mar = calculate([shifts[1]], settings, '2026-03').net;
  assert.equal(stats.totals.net, jan + mar);
  assert.equal(stats.averageNet, Math.round((jan + mar) / 2));
});

test('shares are relative to worked hours (night, weekend) and to all hours (overtime)', () => {
  // Saturday day shift: 8 h worked, all weekend. One weekday shift with 4 h overtime.
  const shifts = [shift('2026-01-03'), shift('2026-01-07', 'daily', { overtime: 4, overtimeRate: 25 })];
  const stats = yearStatistics(state(shifts), 2026);
  assert.equal(stats.totals.weekend, 8);
  assert.equal(stats.totals.worked, 20); // 8 + 12 worked, overtime included
  assert.equal(stats.shares.weekend, 40);
  assert.equal(stats.totals.overtime, 4);
  assert.equal(stats.shares.overtime, 20); // 4 of 20 hours
});

test('best and worst month are reported only when they differ in data', () => {
  const stats = yearStatistics(state([shift('2026-01-07'), shift('2026-02-04', 'daily', { overtime: 8, overtimeRate: 25 })]), 2026);
  assert.equal(stats.lowest.period, '2026-01');
  assert.equal(stats.highest.period, '2026-02');
  assert.equal(yearStatistics(state([shift('2026-01-07')]), 2026).highest, null);
});

test('another year sees none of this data', () => {
  assert.equal(yearStatistics(state([shift('2026-01-07')]), 2025).monthsWithData, 0);
});
