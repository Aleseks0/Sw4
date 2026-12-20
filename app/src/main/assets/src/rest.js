import { shiftHours, paidLeaveHours, overtimeHours, shiftBounds } from './model.js?v=1.0.110';

const HOUR = 3600000,
  DAY = 24 * HOUR;
const iso = (date) =>
  `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
const day = (value, offset = 0) => {
  const d = new Date(`${value}T00:00:00`);
  d.setDate(d.getDate() + offset);
  return d;
};
const hours = (value) => Math.round((value / HOUR) * 100) / 100;
const roundRest = (value) => Math.round(value * 100) / 100;

// User's planning rule: every entry credited to the monthly fund occupies its
// displayed interval for rest checks, including leave and partial leave. This
// is a custom rest-check rule and does not change worked hours or salary.
export function restIntervals(shifts) {
  return shifts
    .flatMap((s, index) => {
      const isWork = ['daily', 'night'].includes(s.type),
        total = shiftHours(s),
        credited = Math.max(0, total - overtimeHours(s));
      if (!isWork && credited <= 0) return [];
      const paid = isWork ? total : credited,
        leave = paidLeaveHours(s),
        away = leave.doctor + leave.vacation + Math.max(0, Number(s.compensatoryHours) || 0);
      if (paid <= 0) return [];
      const bounds = shiftBounds(s);
      if (!bounds) return [];
      const { start, end } = bounds;
      return [
        {
          id: s.id || `${s.date}:${s.start}:${index}`,
          date: s.date,
          start: +start,
          end: +end,
          partial: false,
          fundLeave: !isWork || away > 0,
          overtime: isWork && overtimeHours(s) > 0,
        },
      ];
    })
    .sort((a, b) => a.start - b.start || a.end - b.end);
}
function freeSpans(intervals, start, end) {
  const gaps = [];
  let cursor = start;
  for (const item of intervals) {
    if (item.end <= start) continue;
    if (item.start >= end) break;
    if (item.start > cursor) gaps.push({ start: cursor, end: Math.min(item.start, end) });
    cursor = Math.max(cursor, item.end);
    if (cursor >= end) break;
  }
  if (cursor < end) gaps.push({ start: cursor, end });
  return gaps;
}

// Adult baseline only: §90 (11 h in a duty day's 24 h), §92 (35 h).
// Short breaks inside a split duty day are not misclassified as daily rest.
// §90(2)(a): identify recorded overtime with a reduced rest >=8h and
// a known following uninterrupted break covering compensation. Other exceptions
// remain warnings; an absent next shift is not proof of a completed plan.
export function checkRest(shifts, { from, to, weekStart = 1, weeklyUnavailable = [] } = {}) {
  const intervals = restIntervals(shifts),
    issues = [],
    weeks = [],
    reductions = [],
    weeklyReductions = [],
    reservations = [];
  const lower = from ? +day(from) : -Infinity,
    upper = to ? +day(to) : Infinity;
  const relevant = (start, end) => start < upper && end > lower;
  let cluster = [];
  const inspect = () => {
    if (!cluster.length) return;
    const start = cluster[0].start,
      end = Math.max(...cluster.map((x) => x.end));
    if (end - start > 13 * HOUR) {
      const free = freeSpans(cluster, start, start + DAY),
        longest = Math.max(0, ...free.map((x) => x.end - x.start));
      const offender = cluster.find((x) => x.end > start + 13 * HOUR) || cluster.at(-1),
        previous = cluster.filter((x) => x.start < offender.start);
      const next = intervals.find((item) => item.start >= end),
        tail = start + DAY - end,
        missing = 11 * HOUR - tail;
      const gap = next ? next.start - end : null;
      const overlaps = cluster.some((item, index) =>
        cluster.slice(0, index).some((other) => other.end > item.start),
      );
      // The initial shortened rest ends at the first 24h boundary. Reserve the
      // following (11h + deficit) after that boundary, not just 11h after work.
      // For a single continuous break this needs 22h in total. A known following
      // shift bounds the break; do not infer compensation from an unfinished plan.
      const compensated =
        tail >= 8 * HOUR &&
        tail < 11 * HOUR &&
        cluster.some((item) => item.overtime) &&
        !cluster.some((item) => item.partial) &&
        !overlaps &&
        next &&
        next.start >= start + DAY + 11 * HOUR + missing;
      const issue = {
        type: 'daily',
        key: `daily:${cluster[0].id}:${offender.id}`,
        start,
        end,
        date: offender.date,
        ids: cluster.map((x) => x.id),
        available: hours(longest),
        required: 11,
        missing: hours(Math.max(0, 11 * HOUR - longest)),
        followingGap: gap === null ? null : hours(gap),
        workEnd: end,
        hasOvertime: cluster.some((item) => item.overtime),
        earliest: previous.length ? Math.max(...previous.map((x) => x.end)) + 11 * HOUR : null,
        partial: cluster.some((x) => x.partial),
      };
      if (compensated) {
        reductions.push({
          ...issue,
          type: 'dailyReduced',
          available: hours(tail),
          missing: hours(missing),
          compensationRequired: hours(11 * HOUR + missing),
          compensationAvailable: hours(next.start - (start + DAY)),
          nextStart: next.start,
        });
        // A weekly block already includes one normal daily rest. Exclude the
        // initial shortened daily rest + compensation deficit (together 11h),
        // so the same time is not counted again towards a weekly 35h block.
        reservations.push({ start: end, end: end + 11 * HOUR });
      } else issues.push(issue);
    }
  };
  for (const item of intervals) {
    const overlaps = intervals.filter(
      (other) =>
        other !== item &&
        other.start <= item.start &&
        other.end > item.start &&
        (other.start < item.start || other.id < item.id),
    );
    if (overlaps.length && relevant(item.start, item.end))
      issues.push({
        type: 'overlap',
        key: `overlap:${overlaps
          .map((x) => x.id)
          .sort()
          .join(',')}:${item.id}`,
        date: item.date,
        start: item.start,
        end: item.end,
        ids: [...overlaps.map((x) => x.id), item.id],
        partial: item.partial || overlaps.some((x) => x.partial),
      });
    if (cluster.length && item.start - Math.max(...cluster.map((x) => x.end)) >= 11 * HOUR) {
      inspect();
      cluster = [];
    }
    cluster.push(item);
  }
  inspect();
  const weeklyIntervals = intervals
    .concat(reservations, weeklyUnavailable)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  // Keep complete, recorded gaps alongside the week-clipped accounting spans.
  // Month/week boundaries are not interruptions of a continuous rest. Only
  // gaps bounded by recorded work can establish their complete duration.
  const knownGaps = (items) =>
    items.length
      ? freeSpans(items, items[0].start, Math.max(...items.map((item) => item.end)))
      : [];
  const completeGaps = knownGaps(weeklyIntervals),
    rawCompleteGaps = knownGaps(intervals);
  if (from && to) {
    const weekday =
      Number.isInteger(Number(weekStart)) && Number(weekStart) >= 0 && Number(weekStart) <= 6
        ? Number(weekStart)
        : 1;
    let current = day(from);
    current.setDate(current.getDate() - ((current.getDay() - weekday + 7) % 7));
    const expandedUpper = day(to, 7);
    for (; +current < +expandedUpper; current.setDate(current.getDate() + 7)) {
      const start = +current,
        next = new Date(current);
      next.setDate(next.getDate() + 7);
      const end = +next;
      const work = intervals.filter((x) => x.start < end && x.end > start),
        gaps = freeSpans(weeklyIntervals, start, end),
        rawGaps = freeSpans(intervals, start, end),
        rawLongest = Math.max(0, ...rawGaps.map((x) => x.end - x.start)),
        longest = Math.max(0, ...gaps.map((x) => x.end - x.start));
      // A rest crossing the configured week's boundary needs assignment by the
      // employer; do not report it as a proven violation or count it twice.
      const expanded = freeSpans(weeklyIntervals, start - 35 * HOUR, end + 35 * HOUR);
      const boundary =
        completeGaps.some((x) => {
          const overlap = Math.min(x.end, end) - Math.max(x.start, start);
          // A short tail of a block already providing >=35h outside this week is
          // not an additional weekly rest. Keep it out of the boundary exception.
          return (
            overlap > 0 && x.end - x.start >= 35 * HOUR && x.end - x.start - overlap < 35 * HOUR
          );
        }) ||
        expanded.some(
          (x) =>
            x.end - x.start >= 35 * HOUR &&
            Math.min(x.end, end) - Math.max(x.start, start) >= 24 * HOUR,
        );
      const status = !work.length
        ? 'unplanned'
        : longest >= 35 * HOUR
          ? 'planned'
          : boundary
            ? 'boundary'
            : 'short';
      const boundedGaps = gaps
          .filter(
            (gap) =>
              intervals.some((item) => item.end <= gap.start) &&
              intervals.some((item) => item.start >= gap.end),
          )
          .sort((a, b) => b.end - b.start - (a.end - a.start)),
        boundedAvailable = boundedGaps.length
          ? hours(boundedGaps[0].end - boundedGaps[0].start)
          : 0;
      const completeRest = rawCompleteGaps
        .filter((gap) => gap.start < end && gap.end > start)
        .sort((a, b) => b.end - b.start - (a.end - a.start))[0];
      const continuousRest = completeRest
        ? {
            ...completeRest,
            hours: hours(completeRest.end - completeRest.start),
            withinWeek: hours(
              Math.min(completeRest.end, end) - Math.max(completeRest.start, start),
            ),
          }
        : null;
      const week = {
        start,
        end,
        continuousRest,
        boundedAvailable,
        boundedRestStart: boundedGaps[0]?.start,
        boundedRestEnd: boundedGaps[0]?.end,
        date: iso(current),
        until: iso(day(iso(next), -1)),
        available: hours(longest),
        rawAvailable: hours(rawLongest),
        required: 35,
        status,
        hasOvertime: work.some((x) => x.overtime),
        ids: work.map((x) => x.id),
      };
      weeks.push(week);
    }
  }
  for (let i = 0; i < weeks.length; i++) {
    const week = weeks[i];
    if (week.status !== 'short') continue;
    const next = weeks[i + 1];
    if (
      week.boundedAvailable >= 24 &&
      week.hasOvertime &&
      next &&
      next.status === 'planned' &&
      next.boundedAvailable >= 70 - week.boundedAvailable
    ) {
      weeklyReductions.push({
        ...week,
        compensationRequired: roundRest(70 - week.boundedAvailable),
        followingAvailable: next.boundedAvailable,
      });
      week.status = 'compensated';
    } else
      issues.push({
        ...week,
        type: 'weekly',
        key: `weekly:${week.date}`,
        missing: roundRest(35 - week.available),
        partial: false,
      });
  }
  return {
    intervals,
    issues: issues.filter((issue) => relevant(issue.start, issue.end)),
    weeks: weeks.filter((week) => relevant(week.start, week.end)),
    weeklyReductions: weeklyReductions.filter((week) => relevant(week.start, week.end)),
    reductions: reductions.filter((item) => relevant(item.start, item.end)),
  };
}
export function issueFingerprint(issue) {
  return `${issue.key}:${issue.start}:${issue.end}:${issue.available ?? ''}`;
}
