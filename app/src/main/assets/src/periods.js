import { calculate } from './model.js?v=1.0.110';
import { restIntervals } from './rest.js?v=1.0.110';
import { localIso } from './data.js?v=1.0.110';
const clone = (value) => structuredClone(value);
export const PAYROLL_KEYS = [
  'tariffTable',
  'grade',
  'step',
  'creditedYears',
  'practiceAnniversaryMonth',
  'practiceReferencePeriod',
  'tariff',
  'manualTariff',
  'tariffAuto',
  'employment',
  'dailyHours',
  'personal',
  'risk',
  'other',
  'allowances',
  'averageHourly',
  'sicknessAverage',
  'sicknessAveragePerShift',
  'weekendRate',
  'nightRate',
  'taxCredit',
  'disability',
  'children',
];
const payroll = (settings) =>
  Object.fromEntries(
    PAYROLL_KEYS.filter((key) => settings[key] !== undefined).map((key) => [
      key,
      clone(settings[key]),
    ]),
  );
const validPeriod = (value) => /^\d{4}-(0[1-9]|1[0-2])$/.test(value || '');
export function initializePeriods(state) {
  state.settingsBaseline ??= payroll(state.settings);
  if (
    !state.settingsHistory ||
    Array.isArray(state.settingsHistory) ||
    typeof state.settingsHistory !== 'object'
  )
    state.settingsHistory = {};
  if (
    !state.closedMonths ||
    Array.isArray(state.closedMonths) ||
    typeof state.closedMonths !== 'object'
  )
    state.closedMonths = {};
  return state;
}
export function settingsForPeriod(state, period) {
  if (state.closedMonths?.[period]?.settings)
    return { ...clone(state.settings), ...payroll(state.closedMonths[period].settings) };
  let selected = state.settingsBaseline ?? state.settings;
  for (const key of Object.keys(state.settingsHistory || {})
    .filter(validPeriod)
    .sort())
    if (key <= period) selected = state.settingsHistory[key];
    else break;
  return { ...clone(state.settings), ...payroll(selected) };
}
export function saveSettingsVersion(state, period, settings) {
  if (!validPeriod(period)) throw Error('Vyberte měsíc platnosti nastavení.');
  initializePeriods(state);
  state.settingsHistory[period] = payroll(settings);
  state.settings = clone(settings);
}
export function shiftPeriods(shift) {
  const start = shift.date?.slice(0, 7);
  if (!validPeriod(start)) return [];
  const interval = restIntervals([shift])[0],
    last = interval ? localIso(new Date(interval.end - 1)).slice(0, 7) : start;
  const result = [start];
  let cursor = new Date(start + '-01T12:00:00');
  while (result.at(-1) < last && result.length < 120) {
    cursor.setMonth(cursor.getMonth() + 1);
    result.push(localIso(cursor).slice(0, 7));
  }
  return result;
}
export function lockedShiftChanges(state, proposed) {
  const old = new Map(state.shifts.map((shift) => [shift.id, shift])),
    next = new Map(proposed.map((shift) => [shift.id, shift])),
    locked = new Set();
  for (const id of new Set([...old.keys(), ...next.keys()])) {
    const before = old.get(id),
      after = next.get(id);
    if (JSON.stringify(before) === JSON.stringify(after)) continue;
    for (const shift of [before, before?.planSnapshot, after, after?.planSnapshot].filter(Boolean))
      for (const period of shiftPeriods(shift))
        if (state.closedMonths?.[period]) locked.add(period);
  }
  return [...locked].sort();
}
export function calculatePeriod(state, period, shifts) {
  if (state.closedMonths?.[period]?.calculation)
    return clone(state.closedMonths[period].calculation);
  return calculate(shifts, settingsForPeriod(state, period), period, {
    ...state.salaryHistory?.[period],
    bonus: Number(state.salaryHistory?.[period]?.bonus) || 0,
  });
}
export function closeMonth(state, period, shifts) {
  initializePeriods(state);
  if (state.closedMonths[period]) return;
  const settings = settingsForPeriod(state, period),
    calculation = calculatePeriod(state, period, shifts);
  state.closedMonths[period] = {
    closedAt: new Date().toISOString(),
    settings,
    calculation,
    shifts: clone(shifts),
    salaryHistory: clone(state.salaryHistory?.[period] || {}),
  };
}
export function unlockMonth(state, period) {
  if (state.closedMonths) delete state.closedMonths[period];
}
