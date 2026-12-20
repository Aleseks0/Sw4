import { localIso, SHIFT_TYPES } from './data.js?v=1.0.110';
import { shiftHours, plannedHours, paidLeaveHours, shiftMinuteTimeline, round } from './model.js?v=1.0.110';

// Plausibility checks complement the rest checks in rest.js (daily and weekly
// rest, overlaps). They look for entries that are probably typing mistakes or
// that clash with common working-time rules. Findings are warnings only: no
// check changes pay, and every threshold is a named constant.
export const LIMITS = Object.freeze({
  maxShiftHours: 12, // paid hours of one duty, overtime included (Labour Code §83)
  breakAfterHours: 6, // a break is due after at most 6 h of work (§88)
  minBreakMinutes: 30,
  maxWeekHours: 60, // an unlikely week; the 48 h average is judged over months
  maxDaysAhead: 366,
  earliestYear: 2000,
});
const WORK = ['daily', 'night'];
const label = (s) => SHIFT_TYPES[s.type] || s.type;
const day = (iso, offset = 0) => {
  const d = new Date(`${iso}T12:00:00`);
  d.setDate(d.getDate() + offset);
  return d;
};
const dateOf = (s) => (typeof s?.date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s.date) ? s.date : null);
const czDate = (iso) => `${Number(iso.slice(8))}. ${Number(iso.slice(5, 7))}.`;

export function weekStartOf(iso, weekStart = 1) {
  const d = day(iso),
    first = Number.isInteger(Number(weekStart)) && weekStart >= 0 && weekStart <= 6 ? Number(weekStart) : 1;
  d.setDate(d.getDate() - ((d.getDay() - first + 7) % 7));
  return localIso(d);
}

export function checkPlausibility(shifts, { from, to, weekStart = 1, today = localIso() } = {}) {
  const issues = [],
    inWindow = (date) => (!from || date >= from) && (!to || date < to),
    entries = shifts.filter((s) => dateOf(s));
  const add = (type, s, message, extra = {}) =>
    issues.push({ type, date: s.date, ids: [s.id].filter(Boolean), message, ...extra });

  const seen = new Map();
  for (const s of entries) {
    if (s.type === 'shiftOff' || s.type === 'doctor') continue;
    const key = [s.date, s.type, s.start || '', s.length, Boolean(s.standaloneOvertime)].join('|'),
      first = seen.get(key);
    if (first && inWindow(s.date))
      add('duplicate', s, `${czDate(s.date)}: dvakrát stejný záznam (${label(s)}).`, {
        ids: [first.id, s.id].filter(Boolean),
      });
    else if (!first) seen.set(key, s);
  }

  // A mistyped year is reported wherever it is, as nobody opens that month.
  const latest = localIso(day(today, LIMITS.maxDaysAhead));
  for (const s of entries)
    if (s.date < `${LIMITS.earliestYear}-01-01` || s.date > latest)
      add('implausibleDate', s, `${czDate(s.date)} ${s.date.slice(0, 4)}: datum je příliš vzdálené. Nejde o překlep?`);

  for (const s of entries) {
    if (!inWindow(s.date)) continue;
    const work = WORK.includes(s.type);
    if (work) {
      const hours = shiftHours(s);
      if (hours > LIMITS.maxShiftHours)
        add('longShift', s, `${czDate(s.date)}: ${label(s)} má ${round(hours)} h, což je víc než ${LIMITS.maxShiftHours} h.`, { hours });
      if (!s.standaloneOvertime && hours > LIMITS.breakAfterHours) {
        const timeline = shiftMinuteTimeline(s);
        if (timeline && timeline.pauseMinutes < LIMITS.minBreakMinutes)
          add('missingBreak', s, `${czDate(s.date)}: ${label(s)} přes ${LIMITS.breakAfterHours} h bez přestávky aspoň ${LIMITS.minBreakMinutes} min.`, {
            pauseMinutes: Math.round(timeline.pauseMinutes),
          });
      }
      const requested = Math.max(0, Number(s.doctorHours) || 0) + Math.max(0, Number(s.vacationHours) || 0),
        planned = plannedHours(s);
      if (!s.wholeOvertime && requested > planned + 0.01)
        add('leaveExceedsShift', s, `${czDate(s.date)}: dovolená a lékař (${round(requested)} h) přesahují hodiny směny (${round(planned)} h).`);
    }
  }

  // Worked hours per week; a duty belongs to the week in which it starts.
  const weeks = new Map();
  for (const s of entries) {
    if (!WORK.includes(s.type)) continue;
    const leave = paidLeaveHours(s),
      worked = Math.max(0, shiftHours(s) - leave.vacation - leave.doctor - (Number(s.compensatoryHours) || 0)),
      key = weekStartOf(s.date, weekStart),
      week = weeks.get(key) || { hours: 0, ids: [] };
    week.hours += worked;
    if (s.id) week.ids.push(s.id);
    weeks.set(key, week);
  }
  for (const [start, week] of weeks) {
    const end = localIso(day(start, 7));
    if (week.hours <= LIMITS.maxWeekHours || !(!to || start < to) || !(!from || end > from)) continue;
    issues.push({
      type: 'heavyWeek',
      date: start,
      ids: week.ids,
      hours: round(week.hours),
      message: `Týden od ${czDate(start)}: odpracováno ${round(week.hours)} h, což je víc než ${LIMITS.maxWeekHours} h.`,
    });
  }
  return issues.sort((a, b) => a.date.localeCompare(b.date) || a.type.localeCompare(b.type));
}
