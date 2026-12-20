import { restIntervals, checkRest } from './rest.js?v=1.0.110';
import { nightMonthHours, shiftHours, overtimeHours } from './model.js?v=1.0.110';
import { holidayName, localIso } from './data.js?v=1.0.110';
const HOUR = 3600000;

export function holidayPlanIssue(shift, settings) {
  if (
    !['daily', 'night'].includes(shift.type) ||
    shift.standaloneOvertime ||
    shift.wholeOvertime ||
    !holidayName(shift.date)
  )
    return null;
  const anchor = settings.cycleStart,
    valid = /^\d{4}-\d{2}-\d{2}$/.test(anchor || '');
  const diff = valid
    ? Math.round(
        (Date.parse(shift.date + 'T00:00:00Z') - Date.parse(anchor + 'T00:00:00Z')) / 86400000,
      )
    : NaN;
  if (!Number.isFinite(diff))
    return 'Ve svátek nelze bez nastaveného začátku periody ověřit směnu v rámci fondu. Nastavte periodu, nebo přidejte pouze přesčas.';
  if (((diff % 8) + 8) % 8 >= 4)
    return 'Ve svátek mimo pracovní část periody nelze přidat směnu v rámci fondu, pouze přesčas.';
  return null;
}
function weekBounds(timestamp, weekStart) {
  const start = new Date(timestamp);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() - weekStart + 7) % 7));
  const end = new Date(start);
  end.setDate(end.getDate() + 7);
  return { start: +start, end: +end };
}
function selectedManualRate(shift) {
  return shift.overtimeRateMode === 'manual' && [25, 50].includes(Number(shift.overtimeManualRate))
    ? Number(shift.overtimeManualRate)
    : null;
}
export function explainOvertime(shift, shifts, settings = {}) {
  const interval = restIntervals([shift])[0],
    manualRate = selectedManualRate(shift);
  if (!interval || overtimeHours(shift) <= 0) return { rate: manualRate ?? 25, reason: 'none' };
  if (!shift.standaloneOvertime && !shift.wholeOvertime)
    return {
      rate: manualRate ?? 25,
      reason: manualRate !== null ? 'manual' : 'attached',
      start: interval.start,
    };
  const others = restIntervals(shifts.filter((s) => s.id !== shift.id));
  const byId = new Map(shifts.map((item) => [item.id, item]));
  const fund = others.filter((item) => {
    const original = byId.get(item.id);
    return original && shiftHours(original) - overtimeHours(original) > 0;
  });
  // Identify the original block of time off between fund entries, before any
  // independent overtime interrupts it. The rest after that overtime is still
  // part of this same block, not another weekly rest. Other overtime inside it
  // must not restart the first-35-hour clock.
  const previous =
    fund.filter((item) => item.end <= interval.start).sort((a, b) => b.end - a.end)[0] ||
    others.filter((item) => item.end <= interval.start).sort((a, b) => b.end - a.end)[0];
  const following = fund.find((item) => item.start > interval.start);

  const attached = others.some((item) => Math.abs(item.end - interval.start) < 1),
    boundary = previous ? previous.end + 35 * HOUR : null;
  const weekStart = Number(settings.restWeekStart ?? 1);
  let shiftRate = manualRate ?? 25,
    otherRestHours = null,
    otherRestStart = null,
    otherRestEnd = null;
  if (
    manualRate === null &&
    !attached &&
    previous &&
    interval.start >= previous.end &&
    interval.start < boundary
  ) {
    const week = weekBounds(interval.start, weekStart),
      plan = shifts.filter((item) => item.id !== shift.id).concat(shift);
    const weeklyUnavailable = [
      {
        start: Math.max(previous.end, week.start),
        end: Math.min(following?.start ?? Infinity, week.end),
      },
    ];
    const checked = checkRest(plan, {
      from: localIso(new Date(week.start)),
      to: localIso(new Date(week.end)),
      weekStart,
      weeklyUnavailable,
    }).weeks.find((item) => item.start === week.start);
    otherRestHours = checked?.boundedAvailable ?? 0;
    otherRestStart = checked?.boundedRestStart;
    otherRestEnd = checked?.boundedRestEnd;
    if (!checked || checked.boundedAvailable < 35) shiftRate = 50;
  }
  return {
    rate: shiftRate,
    otherRestHours,
    otherRestStart,
    otherRestEnd,
    reason:
      manualRate !== null
        ? 'manual'
        : attached
          ? 'attached'
          : !previous
            ? 'unknown'
            : interval.start >= boundary
              ? 'after35'
              : shiftRate === 25
                ? 'otherRest'
                : 'first35',
    start: interval.start,
    previousEnd: previous?.end,
    boundary,
    blockEnd: following?.start,
    weekStart: weekBounds(interval.start, weekStart).start,
    weekEnd: weekBounds(interval.start, weekStart).end,
  };
}
export function overtimeParts(shift, shifts, settings = {}) {
  if (
    !['daily', 'night'].includes(shift.type) ||
    (!shift.standaloneOvertime && !shift.wholeOvertime)
  )
    return [];
  const interval = restIntervals([shift])[0],
    total = overtimeHours(shift);
  if (!interval || total <= 0) return [];
  const shiftRate = explainOvertime(shift, shifts, settings).rate;
  if (shift.type !== 'night')
    return [
      {
        rate: shiftRate,
        period: shift.date.slice(0, 7),
        hours: total,
        asLeave: Boolean(shift.overtimeAsLeave),
      },
    ];
  const first = localIso(new Date(interval.start)).slice(0, 7),
    last = localIso(new Date(interval.end - 1)).slice(0, 7),
    cursor = new Date(first + '-01T12:00:00'),
    parts = [];
  for (let i = 0; i < 120; i++) {
    const p = localIso(cursor).slice(0, 7),
      hours = nightMonthHours(shift, p).overtime;
    if (hours > 0)
      parts.push({ rate: shiftRate, period: p, hours, asLeave: Boolean(shift.overtimeAsLeave) });
    if (p >= last) break;
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return parts;
}
export function applyOvertimeRules(shifts, settings = {}) {
  return shifts.map((shift) => {
    if (!['daily', 'night'].includes(shift.type) || !overtimeHours(shift)) {
      if (!shift.overtimeRuleParts && !shift.overtimeAutoRate) return shift;
      const next = { ...shift };
      delete next.overtimeRuleParts;
      delete next.overtimeAutoRate;
      return next;
    }
    const rate = selectedManualRate(shift) ?? 25,
      next = { ...shift, overtimeRate: rate, manualOvertimeRate: rate, extraOvertimeRate: rate };
    if (shift.standaloneOvertime || shift.wholeOvertime) {
      next.overtimeRuleParts = overtimeParts(shift, shifts, settings);
      next.overtimeAutoRate = true;
      if (next.overtimeRuleParts.length && next.overtimeRuleParts.every((part) => part.rate === 50))
        next.overtimeRate = 50;
    } else {
      delete next.overtimeRuleParts;
      delete next.overtimeAutoRate;
    }
    return next;
  });
}
export function planChangeIssues(before, proposed, settings = {}) {
  const changed = proposed.filter(
      (item) =>
        !before.some((old) => old.id === item.id && JSON.stringify(old) === JSON.stringify(item)),
    ),
    ids = new Set(changed.map((x) => x.id));
  const dates = proposed.map((x) => x.date).sort(),
    first = dates[0],
    last = dates.at(-1);
  if (!first || !last) return { messages: [], issues: [] };
  const end = new Date(last + 'T12:00:00');
  end.setDate(end.getDate() + 1);
  const range = { from: first, to: localIso(end), weekStart: Number(settings.restWeekStart ?? 1) },
    after = checkRest(proposed, range),
    prior = checkRest(before, range);
  const priorKeys = new Set(prior.issues.map((x) => `${x.key}:${x.start}:${x.end}:${x.available}`));
  return {
    messages: changed
      .map((item) => {
        const message = holidayPlanIssue(item, settings);
        return message
          ? `${new Date(item.date + 'T12:00:00').toLocaleDateString('cs-CZ')}: ${message}`
          : null;
      })
      .filter(Boolean),
    issues: after.issues.filter(
      (issue) =>
        issue.ids.some((id) => ids.has(id)) ||
        !priorKeys.has(`${issue.key}:${issue.start}:${issue.end}:${issue.available}`),
    ),
  };
}
