// Unit tests for the payroll and scheduling logic. Run: node --test tests/
// Expected values are derived by hand in the comments, not copied from output.
// The app computes with the local clock, so the zone is fixed before import.
process.env.TZ = 'Europe/Prague';

import test from 'node:test';
import assert from 'node:assert/strict';

const src = '../app/src/main/assets/src/';
const model = await import(src + 'model.js');
const data = await import(src + 'data.js');
const tariffs = await import(src + 'tariffs.js');
const rest = await import(src + 'rest.js');
const {
  DEFAULT_SETTINGS, calculate, fundForMonth, shiftHours, overtimeHours, plannedHours,
  paidLeaveHours, premiumHours, nightMonthHours, shiftEnd, wageRound, round, parseTime,
  formatTime, cycleShift, cycleMonthShifts, leaveSummary,
} = model;

// A fixed salary keeps results independent of the tariff tables.
const SETTINGS = {
  ...DEFAULT_SETTINGS,
  tariffAuto: false,
  tariff: 30000,
  employment: 100,
  averageHourly: 300,
  sicknessAverage: 0,
  personal: 0,
  risk: 0,
  other: 0,
  allowances: [],
  children: 0,
  disability: 0,
};
const shift = (date, type, extra = {}) => ({ id: `${date}-${type}`, date, type, length: 8, ...extra });
const night = (date, extra = {}) => shift(date, 'night', { length: 11, start: '18:30', ...extra });

test.describe('rounding and time helpers', () => {
  test('wageRound rounds up to whole crowns but ignores float noise', () => {
    assert.equal(wageRound(681.818), 682);
    assert.equal(wageRound(10), 10);
    assert.equal(wageRound(10.0000001), 10); // below the 6-decimal resolution
    assert.equal(wageRound(10.000002), 11);
    assert.equal(wageRound('abc'), 0);
  });
  test('round keeps two decimals', () => {
    assert.equal(round(1.234), 1.23);
    assert.equal(round(1.236), 1.24);
    assert.equal(round(undefined), 0);
  });
  test('parseTime and formatTime wrap around midnight', () => {
    assert.equal(parseTime('06:30'), 6.5);
    assert.equal(formatTime(6.5), '06:30');
    assert.equal(formatTime(25.5), '01:30');
    assert.equal(formatTime(-0.5), '23:30');
  });
});

test.describe('Czech holidays and monthly fund', () => {
  test('Easter Monday', () => {
    assert.equal(data.easterMonday(2024), '2024-04-01');
    assert.equal(data.easterMonday(2025), '2025-04-21');
    assert.equal(data.easterMonday(2026), '2026-04-06');
  });
  test('Good Friday is the Friday before Easter Monday', () => {
    assert.equal(data.holidayName('2026-04-03'), 'Velký pátek');
    assert.equal(data.holidayName('2026-04-06'), 'Velikonoční pondělí');
  });
  test('fixed holidays and ordinary days', () => {
    assert.ok(data.holidayName('2026-01-01'));
    assert.ok(data.holidayName('2026-05-01'));
    assert.ok(data.holidayName('2026-12-24'));
    assert.equal(data.holidayName('2026-01-07'), '');
  });
  test('fund counts every weekday, holidays included', () => {
    // January 2026 starts on Thursday: 22 weekdays, New Year's Day is one.
    assert.deepEqual(fundForMonth('2026-01', SETTINGS), { weekdays: 22, holidays: 1, total: 176 });
    // May 2026: 21 weekdays (1 May and 8 May fall on Friday).
    assert.deepEqual(fundForMonth('2026-05', SETTINGS), { weekdays: 21, holidays: 2, total: 168 });
  });
  test('fund scales with employment and daily hours', () => {
    assert.equal(fundForMonth('2026-01', { ...SETTINGS, employment: 50 }).total, 88);
    assert.equal(fundForMonth('2026-01', { ...SETTINGS, dailyHours: 7.5 }).total, 165);
  });
});

test.describe('shift hours', () => {
  test('plain daily shift is paid for its length', () => {
    const s = shift('2026-01-07', 'daily');
    assert.equal(shiftHours(s), 8);
    assert.equal(overtimeHours(s), 0);
    assert.equal(shiftEnd({ ...s, start: '06:30' }), '15:00'); // 8 h plus a 30 min break
  });
  test('night shift 18:30 + 11 h + 90 min break ends at 07:00', () => {
    const s = night('2026-01-07');
    assert.equal(shiftHours(s), 11);
    assert.equal(shiftEnd(s), '07:00');
  });
  test('manual end beyond the length becomes overtime', () => {
    // 06:30-19:00 is 12.5 h; a 12.5 h span has a 90 min break, so 11 h are paid.
    const s = shift('2026-01-07', 'daily', { start: '06:30', manualEnd: '19:00' });
    assert.equal(shiftHours(s), 11);
    assert.equal(overtimeHours(s), 3);
    assert.equal(plannedHours(s), 8);
  });
  test('manual end before the length shortens the shift', () => {
    const s = shift('2026-01-07', 'daily', { start: '06:30', manualEnd: '15:00' });
    assert.equal(shiftHours(s), 8);
    const early = shift('2026-01-07', 'daily', { start: '06:30', manualEnd: '12:30' });
    assert.equal(shiftHours(early), 5.5); // 6 h span less a 30 min break
  });
  test('standalone overtime is entirely overtime', () => {
    const s = shift('2026-01-07', 'daily', { length: 4, standaloneOvertime: true, overtime: 4 });
    assert.equal(shiftHours(s), 4);
    assert.equal(overtimeHours(s), 4);
    assert.equal(plannedHours(s), 0);
  });
  test('compensatory time off (shiftOff) is neither worked nor paid', () => {
    const s = shift('2026-01-07', 'shiftOff');
    assert.equal(shiftHours(s), 0);
    assert.equal(overtimeHours(s), 0);
  });
  test('vacation and doctor entries are paid leave', () => {
    assert.deepEqual(paidLeaveHours(shift('2026-01-07', 'vacation')), { vacation: 8, doctor: 0 });
    assert.deepEqual(paidLeaveHours(shift('2026-01-07', 'doctor', { length: 2.5 })), { vacation: 0, doctor: 2.5 });
  });
  test('doctor hours inside a shift are capped by the planned hours', () => {
    const s = shift('2026-01-07', 'daily', { doctorHours: 3.25 });
    assert.deepEqual(paidLeaveHours(s), { vacation: 0, doctor: 3.25 });
    assert.equal(paidLeaveHours({ ...s, doctorHours: 20 }).doctor, 8);
  });
});

test.describe('weekend and night premiums', () => {
  test('a Saturday day shift is entirely weekend', () => {
    assert.deepEqual(premiumHours(shift('2026-01-03', 'daily'), '2026-01'), { weekend: 8, night: 0 });
  });
  test('a weekday day shift has no premium hours', () => {
    assert.deepEqual(premiumHours(shift('2026-01-07', 'daily'), '2026-01'), { weekend: 0, night: 0 });
  });
  test('weekday night shift: 22-06 is 8 h, the break 23:30-01:00 removes 1.5 h', () => {
    assert.deepEqual(premiumHours(night('2026-01-07'), '2026-01'), { weekend: 0, night: 6.5 });
  });
  test('a night shift over a month end is split without losing hours', () => {
    // 31 Jan 2026 is a Saturday. 18:30-23:30 = 5 h, break 23:30-01:00,
    // then 01:00-07:00 = 6 h; the break straddles midnight.
    const s = night('2026-01-31'),
      jan = nightMonthHours(s, '2026-01'),
      feb = nightMonthHours(s, '2026-02');
    assert.equal(jan.hours, 5);
    assert.equal(feb.hours, 6);
    assert.equal(jan.hours + feb.hours, shiftHours(s));
    assert.equal(jan.night, 1.5); // 22:00-24:00 minus the 30 min of break before midnight
    assert.equal(feb.night, 5); // 00:00-06:00 minus 60 min of break after midnight
    assert.equal(jan.weekend + feb.weekend, 11); // Saturday and Sunday
  });
  test('night shifts keep their paid hours on both clock-change nights', () => {
    for (const date of ['2026-03-28', '2026-10-24']) {
      const s = night(date),
        month = date.slice(0, 7);
      assert.equal(shiftHours(s), 11, date);
      assert.equal(nightMonthHours(s, month).hours, 11, date);
      assert.equal(shiftEnd(s), '07:00', date);
    }
  });
});

test.describe('calculate: gross to net', () => {
  test('an empty month is the base salary less contributions and tax', () => {
    const c = calculate([], SETTINGS, '2026-01');
    assert.equal(c.base, 30000);
    assert.equal(c.gross, 30000);
    assert.equal(c.social, 2130); // 7.1 %
    assert.equal(c.health, 1350); // 4.5 %
    assert.equal(c.taxBase, 30000);
    assert.equal(c.taxBeforeCredit, 4500); // 15 %
    assert.equal(c.tax, 1930); // 4500 - 2570 basic credit
    assert.equal(c.net, 24590); // 30000 - 2130 - 1350 - 1930
  });
  test('part-time employment scales the base', () => {
    assert.equal(calculate([], { ...SETTINGS, employment: 50 }, '2026-01').base, 15000);
  });
  test('tax base is rounded up to whole hundreds', () => {
    const c = calculate([], { ...SETTINGS, tariff: 30050 }, '2026-01');
    assert.equal(c.gross, 30050);
    assert.equal(c.taxBase, 30100);
  });
  test('the tax credit can be switched off', () => {
    const c = calculate([], { ...SETTINGS, taxCredit: false }, '2026-01');
    assert.equal(c.tax, 4500);
    assert.equal(c.net, 30000 - 2130 - 1350 - 4500);
  });
  test('overtime at 25 %: wage share plus premium', () => {
    // 4 h * 30000 / 176 = 681.82 -> 682; premium 4 h * 300 * 25 % = 300.
    const c = calculate([shift('2026-01-07', 'daily', { overtime: 4, overtimeRate: 25 })], SETTINGS, '2026-01');
    assert.equal(c.overtime, 4);
    assert.deepEqual(c.overtimeBreakdown, [{ rate: 25, hours: 4, wages: 682, premium: 300 }]);
    assert.equal(c.gross, 30982);
  });
  test('overtime taken as time off earns no money', () => {
    const c = calculate(
      [shift('2026-01-07', 'daily', { overtime: 4, overtimeRate: 25, overtimeAsLeave: true })],
      SETTINGS,
      '2026-01',
    );
    assert.equal(c.overtime, 4);
    assert.equal(c.overtimeWages + c.overtimePremium, 0);
    assert.equal(c.gross, 30000);
  });
  test('weekend premium is 25 % of the average hourly wage per hour', () => {
    const c = calculate([shift('2026-01-03', 'daily')], SETTINGS, '2026-01');
    assert.equal(c.weekendHours, 8);
    assert.equal(c.weekendPremium, 600); // 8 * 300 * 25 %
    assert.equal(c.gross, 30600);
  });
  test('night premium uses the configured rate, 20 % for MP Praha', () => {
    const shifts = [night('2026-01-07')];
    const plain = calculate(shifts, SETTINGS, '2026-01');
    assert.equal(plain.nightHours, 6.5);
    assert.equal(plain.nightPremium, 195); // 6.5 * 300 * 10 %
    const prague = calculate(shifts, SETTINGS, '2026-01', { mpPrague: true });
    assert.equal(prague.nightPremium, 390); // 6.5 * 300 * 20 %
  });
  test('MP Praha pays a worked public holiday at the average hourly wage', () => {
    const c = calculate([shift('2026-01-01', 'daily')], SETTINGS, '2026-01', { mpPrague: true });
    assert.equal(c.holidayPremium, 2400); // 8 h * 300
    assert.equal(c.gross, 32400);
  });
  test('vacation and sickness reduce the base and are paid separately', () => {
    const shifts = [shift('2026-01-07', 'vacation'), shift('2026-01-08', 'sickness')];
    const c = calculate(shifts, { ...SETTINGS, sicknessAverage: 2000 }, '2026-01');
    assert.equal(c.vacation, 8);
    assert.equal(c.sickness, 8);
    assert.equal(c.baseReduction, 2728); // 16 / 176 * 30000 = 2727.27 rounded up
    assert.equal(c.vacationPay, 2400); // 8 h * 300
    assert.equal(c.sicknessPay, 2000); // one 8 h day at the daily average
    assert.equal(c.gross, 31672); // 30000 - 2728 + 2400 + 2000
    assert.equal(c.social, 2249);
    assert.equal(c.health, 1426);
    assert.equal(c.tax, 2185); // 15 % of 31700 = 4755, less 2570
  });
  test('bonus and allowances add to the gross pay; untaxed ones are outside the tax base', () => {
    const c = calculate(
      [],
      { ...SETTINGS, allowances: [{ amount: 1000, taxed: true }, { amount: 500, taxed: false }] },
      '2026-01',
      { bonus: 2000 },
    );
    assert.equal(c.customAllowances, 1500);
    assert.equal(c.gross, 33500);
    assert.equal(c.taxable, 33000);
    assert.equal(c.taxBase, 33000);
  });
  test('two children: credits exceed the tax, the rest is paid as a bonus', () => {
    // 3000 tax - 2570 = 430; credits 1267 + 1860 = 3127; bonus = 3127 - 430.
    const c = calculate([], { ...SETTINGS, tariff: 20000, children: 2 }, '2026-01');
    assert.equal(c.childTaxCredit, 3127);
    assert.equal(c.tax, 0);
    assert.equal(c.childTaxBonus, 2697);
    assert.equal(c.net, 20000 - 1420 - 900 + 2697);
  });
  test('no child tax bonus below the minimum monthly income', () => {
    const c = calculate([], { ...SETTINGS, tariff: 10000, children: 2 }, '2026-01');
    assert.equal(c.childTaxBonus, 0);
  });
  test('disability credit lowers the tax', () => {
    assert.equal(calculate([], { ...SETTINGS, disability: 1 }, '2026-01').tax, 1930 - 210);
    assert.equal(calculate([], { ...SETTINGS, disability: 3 }, '2026-01').tax, 1930 - 420);
  });
  test('hours across month boundaries are not counted twice', () => {
    const s = night('2026-01-31');
    const jan = calculate([s], SETTINGS, '2026-01');
    const feb = calculate([s], SETTINGS, '2026-02');
    assert.equal(round(jan.hours + feb.hours), 11);
  });
  test('regular hours beyond the fund are reported as excess', () => {
    const days = Array.from({ length: 23 }, (_, i) => shift(`2026-01-${String(i + 1).padStart(2, '0')}`, 'daily'));
    const c = calculate(days, SETTINGS, '2026-01');
    assert.equal(c.regular, 184);
    assert.equal(c.excess, 8); // 184 - 176
    assert.equal(c.remaining, 0);
  });
});

test.describe('tariffs', () => {
  test('known values and the change of tables in April 2026', () => {
    assert.equal(tariffs.tariffFor('2026-03', 1, 1, 1), 13540);
    assert.equal(tariffs.tariffFor('2026-04', 1, 1, 1), 14760);
    assert.equal(tariffs.tariffEffectiveFrom('2026-04', 1), '2026-04');
  });
  test('unknown grade, step or period gives null', () => {
    assert.equal(tariffs.tariffFor('2026-04', 99, 1, 1), null);
    assert.equal(tariffs.tariffFor('2026-04', 1, 99, 1), null);
    assert.equal(tariffs.tariffFor('2024-12', 1, 1, 1), null);
  });
  test('pay never falls when the step or grade increases', () => {
    const { min, max, maxStep } = tariffs.tariffGradeRange(1);
    for (const period of ['2025-06', '2026-03', '2026-06'])
      for (let grade = min; grade <= max; grade++)
        for (let step = 2; step <= maxStep; step++) {
          const lower = tariffs.tariffFor(period, grade, step - 1, 1),
            higher = tariffs.tariffFor(period, grade, step, 1);
          if (lower !== null && higher !== null) assert.ok(higher >= lower, `${period} g${grade} s${step}`);
        }
  });
  test('step follows years of practice', () => {
    const expected = [[0, 1], [0.99, 1], [1, 2], [3, 3], [5, 4], [10, 6], [40, 12]];
    for (const [years, step] of expected) assert.equal(tariffs.stepForPractice(years, 1), step, `${years} years`);
  });
  test('practice years advance on the anniversary month', () => {
    const settings = { creditedYears: 2, practiceReferencePeriod: '2026-01', practiceAnniversaryMonth: 6 };
    assert.equal(tariffs.practiceYearsForPeriod(settings, '2026-05'), 2);
    assert.equal(tariffs.practiceYearsForPeriod(settings, '2026-06'), 3);
    assert.equal(tariffs.practiceYearsForPeriod(settings, '2027-06'), 4);
  });
  test('automatic tariff uses the table for the period', () => {
    const auto = { ...SETTINGS, tariffAuto: true, grade: 1, creditedYears: 0, practiceReferencePeriod: '2026-01' };
    assert.equal(calculate([], auto, '2026-03').tariff, 13540);
    assert.equal(calculate([], auto, '2026-04').tariff, 14760);
  });
});

test.describe('rest between shifts', () => {
  const duty = (date, type, start, length) => ({ id: `${date}${type}`, date, type, start, length });
  const window = { from: '2026-01-01', to: '2026-01-31' };
  test('less than 11 h between duties is reported', () => {
    // The night ends 07:00 on 8 Jan, the next duty starts 14:00: 7 h of rest.
    const { issues } = rest.checkRest([duty('2026-01-07', 'night', '18:30', 11), duty('2026-01-08', 'daily', '14:00', 8)], window);
    assert.equal(issues.length, 1);
    assert.equal(issues[0].type, 'daily');
    assert.equal(issues[0].available, 7);
    assert.equal(issues[0].required, 11);
    assert.equal(issues[0].missing, 4);
  });
  test('enough rest is not reported', () => {
    const { issues } = rest.checkRest([duty('2026-01-07', 'night', '18:30', 11), duty('2026-01-09', 'daily', '06:30', 8)], window);
    assert.deepEqual(issues, []);
  });
  test('intervals use the real start and end of each duty', () => {
    const [first] = rest.restIntervals([duty('2026-01-07', 'night', '18:30', 11)]);
    assert.equal(new Date(first.start).toISOString(), '2026-01-07T17:30:00.000Z'); // 18:30 CET
    assert.equal(new Date(first.end).toISOString(), '2026-01-08T06:00:00.000Z'); // 07:00 CET
  });
});

test.describe('automatic shift cycles', () => {
  const cycle = { shiftPattern: '2d2n4', cycleStart: '2026-01-01' };
  const types = (from, count, settings) =>
    Array.from({ length: count }, (_, i) => {
      const date = `2026-01-${String(from + i).padStart(2, '0')}`;
      return cycleShift(date, settings)?.type ?? '-';
    });
  test('2 days, 2 nights, 4 off, repeating every 8 days', () => {
    assert.deepEqual(types(1, 10, cycle), ['daily', 'daily', 'night', 'night', '-', '-', '-', '-', 'daily', 'daily']);
  });
  test('the phase is stable before the cycle start and across month ends', () => {
    assert.equal(cycleShift('2025-12-31', cycle), null); // phase 7
    assert.equal(cycleShift('2025-12-27', cycle)?.type, 'night'); // 5 days before the start: phase 3
    // 1 Feb is 31 days after the start: phase 7, so 2 Feb is the first day shift.
    assert.equal(cycleShift('2026-02-01', cycle), null);
    assert.equal(cycleShift('2026-02-02', cycle)?.type, 'daily');
  });
  test('night duties use 18:30, 11 h and a 90 min break', () => {
    const s = cycleShift('2026-01-03', cycle);
    assert.equal(s.length, 11);
    assert.equal(s.start, '18:30');
    assert.equal(s.breakMinutes, 90);
  });
  test('4d4 uses the configured shift length', () => {
    const settings = { shiftPattern: '4d4', cycleStart: '2026-01-01', defaultShiftHours: 12 };
    const month = cycleMonthShifts('2026-01', settings);
    assert.equal(month.length, 16);
    assert.ok(month.every((s) => s.type === 'daily' && s.length === 12));
  });
  test('manual pattern and invalid dates generate nothing', () => {
    assert.equal(cycleShift('2026-01-01', { shiftPattern: 'manual' }), null);
    assert.equal(cycleShift('2026-02-30', cycle), null);
  });
  test('existing entries are not duplicated', () => {
    const existing = [{ date: '2026-01-01' }];
    const dates = cycleMonthShifts('2026-01', cycle, existing).map((s) => s.date);
    assert.ok(!dates.includes('2026-01-01'));
    assert.ok(dates.includes('2026-01-02'));
  });
});

test.describe('leave balances', () => {
  const base = { vacationTotal: 200, recoveryTotal: 5, recoveryByYear: {} };
  test('past and future vacation are tracked separately', () => {
    const state = { ...base, shifts: [shift('2020-01-07', 'vacation'), shift('2099-01-07', 'vacation')] };
    const past = leaveSummary(state, 2020);
    assert.equal(past.vacationUsed, 8);
    assert.equal(past.vacationLeft, 192);
    const future = leaveSummary(state, 2099);
    assert.equal(future.vacationPlanned, 8);
    assert.equal(future.vacationUsed, 0);
  });
  test('annual recovery allowance overrides the default', () => {
    const state = { ...base, recoveryByYear: { 2020: 3 }, shifts: [shift('2020-02-03', 'recovery')] };
    const summary = leaveSummary(state, 2020);
    assert.equal(summary.recoveryTotal, 3);
    assert.equal(summary.recoveryUsed, 1);
    assert.equal(summary.recoveryLeft, 2);
    assert.equal(leaveSummary(state, 2019).recoveryTotal, 5);
  });
  test('overtime taken as time off builds compensatory credit', () => {
    const state = {
      ...base,
      shifts: [
        shift('2020-03-02', 'daily', { overtime: 4, overtimeAsLeave: true }),
        shift('2020-03-10', 'compensatory', { length: 3 }),
      ],
    };
    const summary = leaveSummary(state, 2020);
    assert.equal(summary.credit, 4);
    assert.equal(summary.taken, 3);
    assert.equal(summary.compLeft, 1);
  });
});
