import { localIso } from './data.js?v=1.0.110';
import { shiftBounds } from './model.js?v=1.0.110';
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
function validDate(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    localIso(new Date(value + 'T12:00:00')) === value
  );
}
const clock = (d) => d.toTimeString().slice(0, 5);
function localTime(date, time, last = false) {
  const value = new Date(`${date}T${time}:00`);
  if (!Number.isFinite(+value) || localIso(value) !== date || clock(value) !== time)
    throw Error('Zadaný čas v tento den neexistuje kvůli změně času.');
  // A personal restriction covers both occurrences of an ambiguous autumn
  // clock time: its beginning uses the first occurrence and its end the last.
  if (last) {
    const second = new Date(+value + 3600000);
    if (localIso(second) === date && clock(second) === time) return second;
  }
  return value;
}
export function normalizeAvailabilityBlock(value, index = 0) {
  if (
    !value ||
    typeof value !== 'object' ||
    !validDate(value.from) ||
    !validDate(value.to) ||
    value.to < value.from
  )
    return null;
  if (
    (value.fromTime != null && typeof value.fromTime !== 'string') ||
    (value.toTime != null && typeof value.toTime !== 'string')
  )
    return null;
  const fromTime = typeof value.fromTime === 'string' ? value.fromTime : '',
    toTime = typeof value.toTime === 'string' ? value.toTime : '';
  if ((fromTime && !TIME.test(fromTime)) || (toTime && !TIME.test(toTime))) return null;
  const result = {
    id:
      typeof value.id === 'string' && value.id.trim()
        ? value.id.trim().slice(0, 120)
        : `availability-${index}`,
    from: value.from,
    to: value.to,
    fromTime,
    toTime,
    reason: typeof value.reason === 'string' ? value.reason.trim().slice(0, 200) : '',
  };
  try {
    const bounds = availabilityBounds(result);
    return bounds && bounds.end > bounds.start ? result : null;
  } catch {
    return null;
  }
}
export function normalizeAvailability(values) {
  const ids = new Set();
  return (Array.isArray(values) ? values : []).slice(0, 500).flatMap((value, index) => {
    const item = normalizeAvailabilityBlock(value, index);
    if (!item) return [];
    const base = item.id;
    let suffix = 0;
    while (ids.has(item.id)) item.id = `${base.slice(0, 95)}-${index}-${suffix++}`;
    ids.add(item.id);
    return [item];
  });
}
export function availabilityBounds(block) {
  if (!validDate(block?.from) || !validDate(block?.to) || block.to < block.from)
    throw Error('Zadejte platné datum začátku a konce osobního omezení.');
  if ((block.fromTime && !TIME.test(block.fromTime)) || (block.toTime && !TIME.test(block.toTime)))
    throw Error('Zadejte platný čas.');
  const start = localTime(block.from, block.fromTime || '00:00'),
    last = new Date(block.to + 'T12:00:00');
  if (!block.toTime) {
    last.setDate(last.getDate() + 1);
    return { start: +start, end: +localTime(localIso(last), '00:00') };
  }
  if (block.from === block.to && block.fromTime && block.toTime <= block.fromTime)
    last.setDate(last.getDate() + 1);
  const end = localTime(localIso(last), block.toTime, true);
  if (end <= start) throw Error('Konec osobního omezení musí následovat po začátku.');
  return { start: +start, end: +end };
}
export function availabilityConflicts(shift, blocks) {
  const work = shiftBounds(shift);
  if (!work) return [];
  return normalizeAvailability(blocks).filter((block) => {
    const interval = availabilityBounds(block);
    return +work.start < interval.end && +work.end > interval.start;
  });
}
export function availabilityForPeriod(blocks, period) {
  if (!/^\d{4}-\d{2}$/.test(period)) return [];
  const from = +new Date(period + '-01T00:00:00'),
    next = new Date(period + '-01T00:00:00');
  if (!Number.isFinite(from)) return [];
  next.setMonth(next.getMonth() + 1);
  return normalizeAvailability(blocks)
    .filter((block) => {
      const bounds = availabilityBounds(block);
      return bounds.start < +next && bounds.end > from;
    })
    .sort((a, b) => availabilityBounds(a).start - availabilityBounds(b).start);
}
