import { calculate, round } from './model.js?v=1.0.110';
import { settingsForPeriod, calculatePeriod, shiftPeriods } from './periods.js?v=1.0.110';
import { applyOvertimeRules } from './planning.js?v=1.0.110';
import { holidayName, localIso } from './data.js?v=1.0.110';
const validPeriod = (value) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '');
const EPSILON = 1e-7;

// These entries model money, not a proposed schedule. Ordinary weekdays avoid
// adding weekend, night or holiday premiums to the explicitly chosen OT rate.
// Split the requested total into <=8 paid-hour segments rather than inventing
// one multi-day shift. Existing shifts and their recorded rates are untouched.
export function incomeScenarioEntries(period, hours, rate) {
  if (!validPeriod(period)) throw Error('Vyberte platný měsíc.');
  if (
    !Number.isFinite(hours) ||
    hours < 0 ||
    hours > 64 ||
    Math.abs(hours * 2 - Math.round(hours * 2)) > EPSILON
  )
    throw Error('Simulujte 0 až 64 hodin po půlhodinách.');
  if (![25, 50].includes(rate)) throw Error('Vyberte příplatek 25 nebo 50 %.');
  const days = [],
    cursor = new Date(period + '-01T12:00:00');
  while (localIso(cursor).startsWith(period)) {
    const date = localIso(cursor);
    if (cursor.getDay() > 0 && cursor.getDay() < 6 && !holidayName(date)) days.push(date);
    cursor.setDate(cursor.getDate() + 1);
  }
  const entries = [];
  let remaining = hours;
  while (remaining > EPSILON) {
    const length = Math.min(8, remaining),
      date = days[entries.length];
    if (!date) throw Error('Pro tento měsíc nelze sestavit finanční scénář.');
    entries.push({
      id: `income-simulation-${rate}-${entries.length}`,
      date,
      type: 'daily',
      start: '08:00',
      length,
      overtime: length,
      standaloneOvertime: true,
      breakMinutes: 0,
      breakPaid: false,
      overtimeAsLeave: false,
      overtimeRateMode: 'manual',
      overtimeManualRate: rate,
      overtimeBasis: 'agreed',
    });
    remaining = round(remaining - length);
  }
  return applyOvertimeRules(entries, {});
}

export function incomeGoal(state, period, { target, maxHours = 64, rates = [25, 50] } = {}) {
  if (!validPeriod(period)) throw Error('Vyberte platný měsíc.');
  if (!Number.isFinite(target) || target < 0 || target > 10000000)
    throw Error('Zadejte cílovou čistou výplatu od 0 do 10 000 000 Kč.');
  if (
    !Number.isFinite(maxHours) ||
    maxHours < 0 ||
    maxHours > 64 ||
    Math.abs(maxHours * 2 - Math.round(maxHours * 2)) > EPSILON
  )
    throw Error('Horní mez simulace je 0 až 64 hodin po půlhodinách.');
  if (!Array.isArray(rates) || !rates.length || rates.some((rate) => ![25, 50].includes(rate)))
    throw Error('Vyberte příplatek 25 nebo 50 %.');
  const entries = (state.shifts || []).filter((s) => shiftPeriods(s).includes(period)),
    baseline = calculatePeriod(state, period, entries);
  if (state.closedMonths?.[period])
    return { period, target, maxHours, baseline, closed: true, scenarios: [] };
  const settings = settingsForPeriod(state, period),
    options = {
      ...state.salaryHistory?.[period],
      bonus: Number(state.salaryHistory?.[period]?.bonus) || 0,
    };
  const average = Number(options.averageHourly ?? settings.averageHourly);
  if (target > baseline.net && !(average > 0))
    throw Error('Nejprve doplňte průměrný hodinový výdělek pro tento měsíc v detailu výplaty.');
  const scenarios = [...new Set(rates)].map((rate) => {
    let hours = 0,
      calculation = baseline;
    // The payroll model rounds tax/insurance separately. Scan every half hour,
    // including threshold crossings, instead of dividing by an average net rate.
    for (; hours < maxHours && calculation.net < target; ) {
      hours = round(hours + 0.5);
      const additional = incomeScenarioEntries(period, hours, rate);
      calculation = calculate(entries.concat(additional), settings, period, options);
    }
    return {
      rate,
      hours,
      calculation,
      reached: calculation.net >= target,
      netDifference: round(calculation.net - baseline.net),
      grossDifference: round(calculation.gross - baseline.gross),
    };
  });
  return { period, target, maxHours, baseline, closed: false, scenarios };
}
