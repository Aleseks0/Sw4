import { shiftHours, round } from './model.js?v=1.0.110';
import { localIso } from './data.js?v=1.0.110';
const supported = new Set(['vacation', 'compensatory', 'recovery']);
const next = (date) => {
  const d = new Date(date + 'T12:00:00');
  d.setDate(d.getDate() + 1);
  return localIso(d);
};
export function plannedRequestGroups(shifts, period) {
  const groups = [];
  for (const kind of supported) {
    let group = null;
    for (const s of shifts
      .filter((s) => s.type === kind)
      .sort((a, b) => a.date.localeCompare(b.date))) {
      const join =
        group &&
        kind !== 'recovery' &&
        s.date.slice(0, 7) === group.from.slice(0, 7) &&
        (s.date === group.to || s.date === next(group.to));
      if (!join) {
        group = { kind, from: s.date, to: s.date, count: 0, hours: 0, ids: [] };
        groups.push(group);
      }
      group.to = s.date;
      group.count++;
      group.hours = round(group.hours + shiftHours(s));
      group.ids.push(s.id);
    }
  }
  return groups
    .filter((g) => !period || (g.from <= period + '-31' && g.to >= period + '-01'))
    .sort((a, b) => a.from.localeCompare(b.from) || a.kind.localeCompare(b.kind));
}
