import { localIso } from './data.js?v=1.0.110';
import { calculate, nightMonthHours, round } from './model.js?v=1.0.110';
import { calculatePeriod, settingsForPeriod, shiftPeriods } from './periods.js?v=1.0.110';
import { applyOvertimeRules } from './planning.js?v=1.0.110';
import { plannedShifts } from './productivity.js?v=1.0.110';
import { checkRest } from './rest.js?v=1.0.110';

const TOTAL_KEYS = ['net', 'gross', 'hours', 'worked', 'overtime', 'replacementHours'];
const PERIOD = /^\d{4}-(0[1-9]|1[0-2])$/;
const dayOrder = (date) => (a, b) =>
  (a.date === date ? 1 : 0) - (b.date === date ? 1 : 0) ||
  (a.start || '').localeCompare(b.start || '');
function monthEnd(period) {
  const d = new Date(period + '-01T12:00:00');
  d.setMonth(d.getMonth() + 1);
  return localIso(d);
}

/**
 * Read-only values derived from one explicit state revision.
 * Call invalidate() after changing state, settings, snapshots, or a backup restore.
 * The cache never writes to the supplied state. Returned arrays/objects must not
 * be edited by views; every calculation and plan repricing is shared per revision.
 */
export function createDerived(getState) {
  let modes = new Map(),
    annuals = new Map();
  function invalidate() {
    modes = new Map();
    annuals = new Map();
  }
  function modeData(mode = 'effective') {
    if (mode !== 'effective' && mode !== 'plan') throw Error('Neplatný režim evidence.');
    if (modes.has(mode)) return modes.get(mode);
    const state = getState();
    let source;
    if (mode === 'effective') source = [...state.shifts];
    else {
      const plan = plannedShifts(state.shifts),
        priced = applyOvertimeRules(plan, state.settings);
      source = priced.map((shift, index) => {
        const original = plan[index];
        // Repricing must never alter a plan which belongs to a frozen month.
        const periods = [
          ...shiftPeriods(original),
          ...(original.planSnapshot ? shiftPeriods(original.planSnapshot) : []),
        ];
        return periods.some((period) => state.closedMonths?.[period]) ? original : shift;
      });
    }
    const data = {
      source,
      periods: new Map(),
      days: new Map(),
      calculations: new Map(),
      rest: new Map(),
    };
    modes.set(mode, data);
    for (const shift of source) {
      const period = shift.date.slice(0, 7);
      if (!data.periods.has(period)) data.periods.set(period, []);
      data.periods.get(period).push(shift);
      if (!data.days.has(shift.date)) data.days.set(shift.date, []);
      data.days.get(shift.date).push(shift);
      // Keep the established payroll/calendar convention: only a night that
      // crosses a month is also listed on the first day of the following month.
      if (shift.type === 'night') {
        const next = new Date(shift.date + 'T12:00:00');
        next.setDate(next.getDate() + 1);
        const date = localIso(next),
          nextPeriod = date.slice(0, 7);
        if (nextPeriod !== period && nightMonthHours(shift, nextPeriod).hours > 0) {
          if (!data.periods.has(nextPeriod)) data.periods.set(nextPeriod, []);
          data.periods.get(nextPeriod).push(shift);
          if (!data.days.has(date)) data.days.set(date, []);
          data.days.get(date).push(shift);
        }
      }
    }
    for (const [date, entries] of data.days) entries.sort(dayOrder(date));
    return data;
  }
  function entries(mode = 'effective') {
    return modeData(mode).source;
  }
  function forPeriod(period, mode = 'effective') {
    if (!PERIOD.test(period)) throw Error('Neplatný měsíc evidence.');
    const data = modeData(mode);
    if (!data.periods.has(period)) data.periods.set(period, []);
    return data.periods.get(period);
  }
  function onDay(date, mode = 'effective') {
    const data = modeData(mode);
    if (!data.days.has(date)) data.days.set(date, []);
    return data.days.get(date);
  }
  function calculation(period, mode = 'effective') {
    const data = modeData(mode);
    if (!data.calculations.has(period)) {
      const state = getState(),
        selected = forPeriod(period, mode);
      const value =
        mode === 'effective'
          ? calculatePeriod(state, period, selected)
          : calculate(
              selected,
              settingsForPeriod(state, period),
              period,
              state.closedMonths?.[period]?.salaryHistory ?? state.salaryHistory?.[period] ?? {},
            );
      data.calculations.set(period, value);
    }
    return data.calculations.get(period);
  }
  function annual(year) {
    const numericYear = Number(year);
    if (!Number.isInteger(numericYear) || numericYear < 1000 || numericYear > 9999)
      throw Error('Neplatný rok evidence.');
    if (annuals.has(numericYear)) return annuals.get(numericYear);
    const state = getState(),
      months = Array.from({ length: 12 }, (_, index) => {
        const period = `${numericYear}-${String(index + 1).padStart(2, '0')}`,
          selected = forPeriod(period),
          closed = Boolean(state.closedMonths?.[period]);
        return {
          period,
          calc: calculation(period),
          hasData: Number(state.salaryHistory?.[period]?.bonus) > 0 || selected.some((s) => s.type !== 'shiftOff') || closed,
          closed,
          confirmed: selected.filter((shift) => shift.type !== 'shiftOff' && shift.actualRecorded)
            .length,
          total: selected.filter((s) => s.type !== 'shiftOff').length,
        };
      });
    const recorded = months.filter((month) => month.hasData),
      totals = Object.fromEntries(
        TOTAL_KEYS.map((key) => [
          key,
          round(recorded.reduce((sum, month) => sum + (Number(month.calc[key]) || 0), 0)),
        ]),
      );
    const result = { months, totals };
    annuals.set(numericYear, result);
    return result;
  }
  function rest(period, mode = 'effective') {
    if (!PERIOD.test(period)) throw Error('Neplatný měsíc evidence.');
    const data = modeData(mode);
    if (!data.rest.has(period))
      data.rest.set(
        period,
        checkRest(data.source, {
          from: period + '-01',
          to: monthEnd(period),
          weekStart: Number(getState().settings.restWeekStart ?? 1),
        }),
      );
    return data.rest.get(period);
  }
  return { invalidate, entries, forPeriod, onDay, calculation, annual, rest };
}
