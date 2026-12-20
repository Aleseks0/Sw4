import {
  shiftHours,
  overtimeHours,
  paidLeaveHours,
  nightMonthHours,
  round,
} from './model.js?v=1.0.110';

const text = (value, max) =>
  typeof value === 'string'
    ? value
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : '';
export function normalizeServiceTags(value) {
  return { serviceType: text(value?.serviceType, 80), station: text(value?.station, 120) };
}
const match = (value, query) =>
  !query || value.toLocaleLowerCase('cs-CZ').includes(query.toLocaleLowerCase('cs-CZ'));
export function serviceEntryHours(shift, period) {
  if (!['daily', 'night'].includes(shift?.type) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(period || ''))
    return { worked: 0, overtime: 0, regularWorked: 0 };
  const full = shiftHours(shift),
    fullOT = overtimeHours(shift),
    base = Math.max(0, full - fullOT);
  const month =
    shift.type === 'night'
      ? nightMonthHours(shift, period)
      : shift.date?.startsWith(period + '-')
        ? { hours: full, overtime: fullOT, regular: base }
        : { hours: 0, overtime: 0, regular: 0 };
  const share = base ? month.regular / base : 0,
    leave = paidLeaveHours(shift);
  const worked = round(
    Math.max(
      0,
      month.hours -
        (leave.doctor + leave.vacation + Math.max(0, Number(shift.compensatoryHours) || 0)) * share,
    ),
  );
  const overtime = round(Math.min(worked, Math.max(0, month.overtime)));
  return { worked, overtime, regularWorked: round(Math.max(0, worked - overtime)) };
}
export function serviceTagReport(shifts, period, { serviceType = '', station = '' } = {}) {
  const filters = normalizeServiceTags({ serviceType, station }),
    entries = [],
    groups = new Map();
  for (const shift of shifts || []) {
    const tags = normalizeServiceTags(shift),
      hours = serviceEntryHours(shift, period);
    if (
      hours.worked <= 0 ||
      !match(tags.serviceType, filters.serviceType) ||
      !match(tags.station, filters.station)
    )
      continue;
    entries.push({ shift, ...tags, ...hours });
    const key = JSON.stringify([tags.serviceType, tags.station]),
      group = groups.get(key) || { ...tags, count: 0, worked: 0, overtime: 0, regularWorked: 0 };
    group.count++;
    for (const field of ['worked', 'overtime', 'regularWorked'])
      group[field] = round(group[field] + hours[field]);
    groups.set(key, group);
  }
  const rows = [...groups.values()].sort(
    (a, b) =>
      a.serviceType.localeCompare(b.serviceType, 'cs') || a.station.localeCompare(b.station, 'cs'),
  );
  const totals = entries.reduce(
    (sum, row) => {
      sum.count++;
      for (const field of ['worked', 'overtime', 'regularWorked'])
        sum[field] = round(sum[field] + row[field]);
      return sum;
    },
    { count: 0, worked: 0, overtime: 0, regularWorked: 0 },
  );
  return {
    period,
    rows,
    entries: entries.sort(
      (a, b) =>
        (a.shift.date || '').localeCompare(b.shift.date || '') ||
        (a.shift.start || '').localeCompare(b.shift.start || ''),
    ),
    totals,
  };
}
