import { normalizeUserProfile } from './user-profile.js?v=1.0.110';
import { normalizeAvailabilityBlock } from './availability.js?v=1.0.110';
import { normalizeAttachments } from './attachments.js?v=1.0.110';
import { normalizeBalancingPeriod } from './balancing.js?v=1.0.110';
const KEYS = [
    'requestStatuses',
    'annualOvertimeAgreements',
    'cycleExcludedDates',
    'cycleExcludedMonths',
    'userProfile',
    'personalAvailability',
    'documentAttachments',
    'balancingPeriod',
    'activeShiftTimer',
    'settings',
    'settingsBaseline',
    'vacationTotal',
    'recoveryTotal',
    'recoveryByYear',
    'shiftTemplates',
    'compensatoryLinks',
    'compensatoryDueDates',
  ],
  MAP_KEYS = ['settingsHistory', 'salaryHistory', 'overtimeGoals'];
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b),
  copy = (x) => (x === undefined ? null : structuredClone(x));
export function makeChange(before, after, label) {
  const old = new Map(before.shifts.map((s) => [s.id, s])),
    next = new Map(after.shifts.map((s) => [s.id, s])),
    shiftChanges = [];
  for (const id of new Set([...old.keys(), ...next.keys()]))
    if (!same(old.get(id), next.get(id)))
      shiftChanges.push({ id, before: copy(old.get(id)), after: copy(next.get(id)) });
  const fields = KEYS.filter((key) => !same(before[key], after[key])).map((key) => ({
    key,
    before: copy(before[key]),
    after: copy(after[key]),
  }));
  const mapChanges = [];
  for (const key of MAP_KEYS) {
    const left = before[key] || {},
      right = after[key] || {};
    for (const period of new Set([...Object.keys(left), ...Object.keys(right)]))
      if (!same(left[period], right[period]))
        mapChanges.push({ key, period, before: copy(left[period]), after: copy(right[period]) });
  }
  if (!shiftChanges.length && !fields.length && !mapChanges.length) return null;
  const added = shiftChanges.filter((x) => !x.before).length,
    removed = shiftChanges.filter((x) => !x.after).length;
  return {
    at: new Date().toISOString(),
    label:
      label ||
      (shiftChanges.length
        ? added
          ? `Přidání ${added} směn`
          : removed
            ? `Smazání ${removed} směn`
            : 'Úprava směn'
        : mapChanges.some((x) => x.key === 'salaryHistory')
          ? 'Výplatní údaje'
          : 'Nastavení a nároky'),
    shiftChanges,
    fields,
    mapChanges,
  };
}
export function applyChange(state, change, direction = 'before') {
  const next = structuredClone(state),
    map = new Map(next.shifts.map((s) => [s.id, s]));
  for (const item of change.shiftChanges) {
    const value = item[direction];
    if (value) map.set(item.id, structuredClone(value));
    else map.delete(item.id);
  }
  next.shifts = [...map.values()];
  for (const item of change.fields)
    next[item.key] =
      item.key === 'userProfile' ? normalizeUserProfile(item[direction]) : copy(item[direction]);
  for (const item of change.mapChanges || []) {
    next[item.key] ??= {};
    if (item[direction] === null) delete next[item.key][item.period];
    else next[item.key][item.period] = copy(item[direction]);
  }
  return next;
}
export function trimHistory(entries) {
  let result = entries.slice(-20);
  while (result.length && JSON.stringify(result).length > 240000) result.shift();
  return result;
}
export function normalizeHistory(value) {
  const object = (value) => value && typeof value === 'object' && !Array.isArray(value),
    validField = (item) =>
      KEYS.includes(item.key) &&
      (['cycleExcludedDates', 'cycleExcludedMonths'].includes(item.key)
        ? [item.before, item.after].every(
            (value) =>
              value === null || (Array.isArray(value) && value.every((v) => typeof v === 'string')),
          )
        : item.key === 'userProfile'
          ? [item.before, item.after].every((value) => value === null || object(value))
          : item.key === 'personalAvailability'
            ? [item.before, item.after].every(
                (value) =>
                  Array.isArray(value) &&
                  value.length <= 500 &&
                  value.every((block) => normalizeAvailabilityBlock(block) !== null),
              )
            : item.key === 'balancingPeriod'
              ? [item.before, item.after].every(
                  (value) => value === null || normalizeBalancingPeriod(value) !== null,
                )
              : item.key === 'activeShiftTimer'
                ? [item.before, item.after].every(
                    (value) =>
                      value === null ||
                      (object(value) &&
                        typeof value.shiftId === 'string' &&
                        Number.isFinite(Date.parse(value.startedAt)) &&
                        (!value.stoppedAt ||
                          (Number.isFinite(Date.parse(value.stoppedAt)) &&
                            Date.parse(value.stoppedAt) > Date.parse(value.startedAt)))),
                  )
                : ['vacationTotal', 'recoveryTotal'].includes(item.key)
                  ? [item.before, item.after].every(
                      (value) => typeof value === 'number' && Number.isFinite(value) && value >= 0,
                    )
                  : [item.before, item.after].every((value) =>
                      [
                        'requestStatuses',
                        'shiftTemplates',
                        'compensatoryLinks',
                        'personalAvailability',
                        'documentAttachments',
                      ].includes(item.key)
                        ? Array.isArray(value)
                        : object(value),
                    ));
  const validDocuments = (entry) => {
    try {
      for (const field of entry.fields || [])
        if (field.key === 'documentAttachments')
          for (const value of [field.before, field.after]) normalizeAttachments(value);
      return true;
    } catch {
      return false;
    }
  };
  const valid = (entry) =>
    entry &&
    typeof entry.label === 'string' &&
    entry.label.length < 250 &&
    Number.isFinite(Date.parse(entry.at)) &&
    Array.isArray(entry.shiftChanges) &&
    entry.shiftChanges.every(
      (item) =>
        item &&
        typeof item.id === 'string' &&
        ['before', 'after'].every(
          (key) =>
            item[key] === null ||
            (item[key] && item[key].id === item.id && /^\d{4}-\d{2}-\d{2}$/.test(item[key].date)),
        ),
    ) &&
    Array.isArray(entry.fields) &&
    entry.fields.every(validField) &&
    validDocuments(entry) &&
    (!entry.mapChanges ||
      (Array.isArray(entry.mapChanges) &&
        entry.mapChanges.every(
          (item) =>
            MAP_KEYS.includes(item.key) &&
            /^\d{4}-(0[1-9]|1[0-2])$/.test(item.period) &&
            [item.before, item.after].every(
              (value) =>
                value === null ||
                (object(value) &&
                  (item.key !== 'overtimeGoals' ||
                    (Number.isFinite(value.hours) && value.hours >= 0 && value.hours <= 744))),
            ),
        )));
  return {
    past: trimHistory((Array.isArray(value?.past) ? value.past : []).filter(valid)),
    future: trimHistory((Array.isArray(value?.future) ? value.future : []).filter(valid)),
  };
}
