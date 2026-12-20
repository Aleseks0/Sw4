import { localIso } from './data.js?v=1.0.110';
import { leaveSummary } from './model.js?v=1.0.110';

// Warn in the last quarter of the year about leave that has not been planned.
// Whether unused leave carries over depends on the employer, so the text asks
// the user to check rather than claim that it lapses.
export const LEAVE_ALERT_DAYS = 92;

const DAY = 86400000;
export function daysToYearEnd(today) {
  const [y, m, d] = today.split('-').map(Number);
  return Math.round((Date.UTC(y, 11, 31) - Date.UTC(y, m - 1, d)) / DAY);
}
const plural = (n, one, few, many) => (n === 1 ? one : n >= 2 && n <= 4 ? few : many);
const hours = (n) => String(Math.round(n * 100) / 100).replace('.', ',');

export function leaveExpiryWarnings(state, today = localIso()) {
  const left = daysToYearEnd(today);
  if (left > LEAVE_ALERT_DAYS || left < 0) return [];
  const year = Number(today.slice(0, 4));
  // Without any entry in the year there is no evidence the leave is being tracked.
  if (!state.shifts.some((s) => typeof s.date === 'string' && s.date.startsWith(`${year}-`))) return [];
  const summary = leaveSummary(state, year),
    days = `${left} ${plural(left, 'den', 'dny', 'dní')}`,
    warnings = [];
  if (summary.vacationLeft > 0)
    warnings.push({
      type: 'vacation',
      amount: summary.vacationLeft,
      message: `Do konce roku zbývá ${days} a nenaplánováno je ještě ${hours(summary.vacationLeft)} h dovolené (nárok ${hours(state.vacationTotal)} h, vyčerpáno ${hours(summary.vacationUsed)} h, naplánováno ${hours(summary.vacationPlanned)} h).`,
    });
  if (summary.recoveryLeft > 0)
    warnings.push({
      type: 'recovery',
      amount: summary.recoveryLeft,
      message: `Do konce roku zbývá ${days} a nenaplánováno je ještě ${summary.recoveryLeft} ${plural(summary.recoveryLeft, 'den', 'dny', 'dní')} regenerace (nárok ${summary.recoveryTotal}).`,
    });
  if (warnings.length)
    warnings.push({
      type: 'note',
      amount: 0,
      message: 'U zaměstnavatele ověřte, zda lze nevyčerpané volno převést do dalšího roku.',
    });
  return warnings;
}
