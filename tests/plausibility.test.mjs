// Plausibility warnings for suspicious entries. Run: node --test tests/
process.env.TZ = 'Europe/Prague';

import test from 'node:test';
import assert from 'node:assert/strict';

const src = '../app/src/main/assets/src/';
const { checkPlausibility, weekStartOf, LIMITS } = await import(src + 'plausibility.js');
const { monthChecklist } = await import(src + 'insights.js');
const { DEFAULT_STATE, DEFAULT_SETTINGS } = await import(src + 'model.js');

const shift = (date, type, extra = {}) => ({ id: `${date}-${type}-${extra.start || ''}`, date, type, length: 8, ...extra });
const night = (date, extra = {}) => shift(date, 'night', { length: 11, start: '18:30', ...extra });
const window = { from: '2026-01-01', to: '2026-02-01', today: '2026-01-05' };
const types = (shifts, options = window) => checkPlausibility(shifts, options).map((i) => i.type);

test.describe('ordinary rosters raise no warning', () => {
  test('8 h day shift and 11 h night shift', () => {
    assert.deepEqual(types([shift('2026-01-07', 'daily', { start: '06:30' }), night('2026-01-09')]), []);
  });
  test('a full 2d2n4 cycle week', () => {
    const week = [
      shift('2026-01-05', 'daily'),
      shift('2026-01-06', 'daily'),
      night('2026-01-07'),
      night('2026-01-08'),
    ];
    assert.deepEqual(types(week), []);
  });
  test('leave, sickness and compensatory time are not scrutinised as duty', () => {
    const entries = ['vacation', 'sickness', 'recovery', 'shiftOff'].map((t, i) => shift(`2026-01-1${i}`, t));
    assert.deepEqual(types(entries), []);
  });
  test('an empty month', () => assert.deepEqual(types([]), []));
});

test.describe('duplicates', () => {
  test('the same duty entered twice is reported once with both ids', () => {
    const a = shift('2026-01-07', 'daily', { id: 'a', start: '06:30' }),
      b = shift('2026-01-07', 'daily', { id: 'b', start: '06:30' });
    const issues = checkPlausibility([a, b], window);
    assert.equal(issues.length, 1);
    assert.equal(issues[0].type, 'duplicate');
    assert.deepEqual(issues[0].ids, ['a', 'b']);
  });
  test('different start times or types are distinct entries', () => {
    assert.deepEqual(types([shift('2026-01-07', 'daily', { id: 'a', start: '06:30' }), shift('2026-01-07', 'daily', { id: 'b', start: '14:00' })]), []);
    assert.deepEqual(types([shift('2026-01-07', 'daily', { id: 'a' }), shift('2026-01-07', 'vacation', { id: 'b' })]), []);
  });
  test('two doctor visits on one day are legitimate', () => {
    assert.deepEqual(types([shift('2026-01-07', 'doctor', { id: 'a', length: 2 }), shift('2026-01-07', 'doctor', { id: 'b', length: 2 })]), []);
  });
  test('three copies give two reports', () => {
    const copies = ['a', 'b', 'c'].map((id) => shift('2026-01-07', 'daily', { id }));
    assert.equal(types(copies).filter((t) => t === 'duplicate').length, 2);
  });
});

test.describe('shift length and breaks', () => {
  test('exactly the limit is accepted, more is reported', () => {
    assert.deepEqual(types([shift('2026-01-07', 'daily', { length: 12 })]), []);
    const [issue] = checkPlausibility([shift('2026-01-07', 'daily', { length: 13 })], window);
    assert.equal(issue.type, 'longShift');
    assert.equal(issue.hours, 13);
  });
  test('overtime counts towards the shift length', () => {
    assert.ok(types([shift('2026-01-07', 'daily', { overtime: 5 })]).includes('longShift'));
  });
  test('a long duty without a break is reported', () => {
    const s = shift('2026-01-07', 'daily', { start: '06:30', manualEnd: '14:30' }); // 8 h span, 8 h paid
    const issues = checkPlausibility([{ ...s, breakMinutes: 0, breakPaid: false, breakCount: 1 }], window);
    assert.ok(issues.some((i) => i.type === 'missingBreak'));
  });
  test('a 6 h duty needs no break', () => {
    const s = shift('2026-01-07', 'daily', { length: 6, start: '06:30', manualEnd: '12:30', breakMinutes: 0, breakPaid: false, breakCount: 1 });
    assert.ok(!types([s]).includes('missingBreak'));
  });
  test('standalone overtime has no automatic break by design', () => {
    const s = shift('2026-01-07', 'daily', { length: 8, standaloneOvertime: true, overtime: 8 });
    assert.ok(!types([s]).includes('missingBreak'));
  });
});

test.describe('leave inside a duty', () => {
  test('doctor plus vacation hours above the planned hours', () => {
    const issues = checkPlausibility([shift('2026-01-07', 'daily', { doctorHours: 5, vacationHours: 5 })], window);
    assert.deepEqual(issues.map((i) => i.type), ['leaveExceedsShift']);
  });
  test('exactly the planned hours is fine', () => {
    assert.deepEqual(types([shift('2026-01-07', 'daily', { doctorHours: 3, vacationHours: 5 })]), []);
  });
});

test.describe('implausible dates', () => {
  test('reported even outside the checked window', () => {
    const issues = checkPlausibility([shift('2099-01-01', 'vacation'), shift('1990-05-05', 'daily')], window);
    assert.deepEqual(issues.map((i) => i.type), ['implausibleDate', 'implausibleDate']);
  });
  test('planning up to a year ahead is normal', () => {
    assert.deepEqual(types([shift('2026-12-24', 'vacation')], { ...window, from: undefined, to: undefined }), []);
  });
  test('entries without a valid date are ignored rather than crashing', () => {
    assert.deepEqual(types([{ id: 'x', type: 'daily' }, { id: 'y', date: 'nonsense', type: 'daily' }]), []);
  });
});

test.describe('heavy weeks', () => {
  const week = (hours) => ['05', '06', '07', '08', '09', '10', '11'].slice(0, hours.length).map((d, i) =>
    shift(`2026-01-${d}`, 'daily', { length: hours[i] }));
  test('five 12 h duties are exactly 60 h and accepted', () => {
    assert.deepEqual(types(week([12, 12, 12, 12, 12])), []);
  });
  test('above 60 h per week is reported with the week start', () => {
    const issues = checkPlausibility(week([12, 12, 12, 12, 12, 8]), window);
    const heavy = issues.find((i) => i.type === 'heavyWeek');
    assert.equal(heavy.date, '2026-01-05');
    assert.equal(heavy.hours, 68);
  });
  test('paid leave hours do not count as work', () => {
    const entries = week([12, 12, 12, 12, 12]).concat(shift('2026-01-10', 'daily', { id: 'v', length: 8, vacationHours: 8 }));
    assert.deepEqual(types(entries), []);
  });
  test('the week boundary follows the configured first weekday', () => {
    assert.equal(weekStartOf('2026-01-07', 1), '2026-01-05'); // Monday
    assert.equal(weekStartOf('2026-01-07', 0), '2026-01-04'); // Sunday
    assert.equal(weekStartOf('2026-01-04', 1), '2025-12-29');
  });
  test('weeks outside the window are not reported', () => {
    const entries = week([12, 12, 12, 12, 12, 12]).map((s) => ({ ...s, date: s.date.replace('2026-01', '2026-03') }));
    assert.deepEqual(types(entries), []);
  });
});

test.describe('month checklist', () => {
  const state = (shifts) => ({ ...DEFAULT_STATE, settings: { ...DEFAULT_SETTINGS, tariffAuto: false, tariff: 30000 }, shifts });
  test('suspicious entries appear with a count and readable lines', () => {
    const { items } = monthChecklist(state([shift('2026-01-07', 'daily', { length: 13 })]), '2026-01');
    assert.ok(items.includes('Podezřelé záznamy: 1.'));
    assert.ok(items.some((t) => t.includes('13 h') && t.includes('12 h')));
  });
  test('at most five details are listed', () => {
    const many = Array.from({ length: 8 }, (_, i) => shift(`2026-01-0${i + 1}`, 'daily', { length: 13 }));
    const { items } = monthChecklist(state(many), '2026-01');
    assert.ok(items.includes('Podezřelé záznamy: 8.'));
    assert.ok(items.includes('… a dalších 3.'));
  });
  test('each line points at the day it is about', () => {
    const { items, targets } = monthChecklist(
      state([shift('2026-01-07', 'daily', { length: 13 }), shift('2026-01-20', 'daily', { length: 14 })]),
      '2026-01',
    );
    assert.equal(targets['Podezřelé záznamy: 2.'], '2026-01-07'); // the first one
    const lines = items.filter((t) => targets[t] && !t.startsWith('Podezřelé'));
    assert.deepEqual(lines.map((t) => targets[t]), ['2026-01-07', '2026-01-20']);
  });
  test('a clean month has no such lines', () => {
    const { items } = monthChecklist(state([shift('2026-01-07', 'daily', { start: '06:30' })]), '2026-01');
    assert.ok(!items.some((t) => t.startsWith('Podezřelé')));
  });
});

test('limits are frozen so a test cannot drift them', () => {
  assert.throws(() => { 'use strict'; LIMITS.maxShiftHours = 99; }, TypeError);
});
