import { balanceCoversMonth } from './balancing.js?v=1.0.110';
import { providedCompensatoryMap } from './workflow.js?v=1.0.110';
import { localIso, SHIFT_TYPES } from './data.js?v=1.0.110';
import { overtimeHours, nightMonthHours, round } from './model.js?v=1.0.110';
import { restIntervals, checkRest } from './rest.js?v=1.0.110';
import { shiftPeriods, calculatePeriod } from './periods.js?v=1.0.110';
import { checkPlausibility } from './plausibility.js?v=1.0.110';
import { leaveExpiryWarnings } from './leave-alerts.js?v=1.0.110';
export function entriesForPeriod(shifts, p) {
  return shifts.filter((s) => shiftPeriods(s).includes(p));
}
export function monthChecklist(state, p, { today = localIso() } = {}) {
  const entries = entriesForPeriod(state.shifts, p),
    calc = calculatePeriod(state, p, entries),
    items = [];
  const unconfirmed = entries.filter((s) => s.type !== 'shiftOff' && !s.actualRecorded).length,
    balancing = balanceCoversMonth(state.balancingPeriod, p);
  if (!entries.length) items.push('Měsíc neobsahuje žádné záznamy.');
  const unspecified = entries.filter(
    (s) => overtimeHours(s) > 0 && !['ordered', 'agreed'].includes(s.overtimeBasis),
  ).length;
  if (unspecified) items.push(`Přesčas bez určení nařízený / dohodnutý: ${unspecified} záznamů.`);
  if (state.activeShiftTimer && entries.some((s) => s.id === state.activeShiftTimer.shiftId))
    items.push('Měření směny není dokončeno a zapsáno do skutečnosti.');
  if (unconfirmed) items.push(`Nepotvrzená skutečnost: ${unconfirmed} záznamů.`);
  if (!balancing && calc.remaining > 0) items.push(`Do fondu chybí ${calc.remaining} h.`);
  if (!balancing && calc.excess > 0)
    items.push(`Nad fondem bez označení přesčasu: ${calc.excess} h.`);
  const averages = state.closedMonths?.[p]?.salaryHistory ?? state.salaryHistory?.[p] ?? {};
  if (
    calc.vacation + calc.doctor + calc.recovery + (calc.indisposition || 0) > 0 &&
    !(Number(averages.averageHourly) > 0)
  )
    items.push('Pro náhrady není uložen měsíční průměr z výplatní pásky.');
  if (calc.sickness > 0 && !(Number(averages.sicknessAverage) > 0))
    items.push('Pro nemoc není uložen měsíční průměr z výplatní pásky.');
  const end = new Date(p + '-01T12:00:00');
  end.setMonth(end.getMonth() + 1);
  const rest = checkRest(state.shifts, {
    from: p + '-01',
    to: localIso(end),
    weekStart: Number(state.settings.restWeekStart ?? 1),
  });
  if (rest.issues.length) items.push(`Upozornění na odpočinek: ${rest.issues.length}.`);
  const suspicious = checkPlausibility(state.shifts, {
    from: p + '-01',
    to: localIso(end),
    weekStart: Number(state.settings.restWeekStart ?? 1),
  });
  // Shown once, in the current month, so that it does not repeat in every month's check.
  if (p === today.slice(0, 7))
    for (const warning of leaveExpiryWarnings(state, today)) items.push(warning.message);
  const targets = {};
  if (suspicious.length) {
    const summary = `Podezřelé záznamy: ${suspicious.length}.`;
    items.push(summary);
    targets[summary] = suspicious[0].date;
    for (const issue of suspicious.slice(0, 5)) {
      items.push(issue.message);
      targets[issue.message] = issue.date;
    }
    if (suspicious.length > 5) items.push(`… a dalších ${suspicious.length - 5}.`);
  }
  return {
    items,
    targets,
    calc,
    unconfirmed,
    total: entries.filter((s) => s.type !== 'shiftOff').length,
    balanceNote: balancing
      ? 'Měsíční saldo ' +
        round(calc.regular - calc.fund.total) +
        ' h se posuzuje ve zvoleném vyrovnávacím období.'
      : '',
  };
}
export function annualSummary(state, year) {
  return Array.from({ length: 12 }, (_, i) => {
    const p = `${year}-${String(i + 1).padStart(2, '0')}`,
      entries = entriesForPeriod(state.shifts, p),
      calc = calculatePeriod(state, p, entries);
    return {
      period: p,
      ...calc,
      absenceTotal: round(Math.max(0, calc.hours - calc.worked)),
      hasData: entries.some((s) => s.type !== 'shiftOff') || Boolean(state.closedMonths?.[p]),
      closed: Boolean(state.closedMonths?.[p]),
      confirmed: entries.filter((s) => s.type !== 'shiftOff' && s.actualRecorded).length,
      total: entries.filter((s) => s.type !== 'shiftOff').length,
    };
  });
}
export function overtimeReport(state, year, options = {}) {
  const weeks = options.weeks === 52 ? 52 : 26,
    anchor = options.anchor || `${year}-01-01`,
    end = new Date(anchor + 'T00:00:00');
  end.setDate(end.getDate() + weeks * 7);
  const until = localIso(end);
  let ordered = 0,
    agreed = 0,
    unknown = 0,
    total = 0,
    windowHours = 0,
    compensated = 0;
  const byShift = [],
    orderedWeeks = new Map(),
    provided = providedCompensatoryMap(state);
  for (const s of state.shifts) {
    const ot = overtimeHours(s);
    if (!ot) continue;
    let annual = 0;
    if (s.type === 'night') {
      for (const p of shiftPeriods(s))
        if (p.startsWith(year + '-')) annual += nightMonthHours(s, p).overtime;
    } else if (s.date.startsWith(year + '-')) annual = ot;
    if (s.overtimeBasis === 'ordered') {
      const day = new Date(s.date + 'T12:00:00'),
        weekday = Number(state.settings.restWeekStart ?? 1);
      day.setDate(day.getDate() - ((day.getDay() - weekday + 7) % 7));
      const key = localIso(day);
      orderedWeeks.set(key, (orderedWeeks.get(key) || 0) + ot);
    }
    total += annual;
    if (s.overtimeBasis === 'ordered') ordered += annual;
    else if (s.overtimeBasis === 'agreed') agreed += annual;
    else unknown += annual;
    // Entire event belongs to the period of its start; show this explicit convention in the UI.
    if (s.date >= anchor && s.date < until) {
      const leave = provided.get(s.id) || 0;
      windowHours += ot - leave;
      compensated += leave;
    }
    if (annual)
      byShift.push({
        id: s.id,
        date: s.date,
        hours: round(annual),
        basis: s.overtimeBasis || 'unknown',
      });
  }
  const warnings = [];
  for (const [date, hours] of orderedWeeks) {
    const end = new Date(date + 'T12:00:00');
    end.setDate(end.getDate() + 6);
    if ((date.startsWith(year + '-') || localIso(end).startsWith(year + '-')) && hours > 8)
      warnings.push(`Týden od ${date}: nařízené přesčasy ${round(hours)} h překračují 8 h.`);
  }
  if (ordered >= 135)
    warnings.push(
      ordered > 150
        ? 'Nařízené přesčasy překračují 150 h za rok.'
        : 'Nařízené přesčasy se blíží 150 h za rok.',
    );
  if (unknown)
    warnings.push(`${round(unknown)} h nemá označeno, zda byly nařízené, nebo dohodnuté.`);
  if (windowHours >= weeks * 8 * 0.9)
    warnings.push(
      windowHours > weeks * 8
        ? 'Průměr přesčasů překračuje 8 h týdně ve zvoleném období.'
        : 'Průměr přesčasů se blíží 8 h týdně.',
    );
  return {
    ordered: round(ordered),
    agreed: round(agreed),
    unknown: round(unknown),
    total: round(total),
    windowHours: round(windowHours),
    compensated: round(compensated),
    average: round(windowHours / weeks),
    weeks,
    anchor,
    until,
    limit: weeks * 8,
    warnings,
    byShift,
  };
}
export function requestText({ type, from, to, colleague = '', note = '', shift = '' }) {
  if (
    ![from, to].every(
      (d) => /^\d{4}-\d{2}-\d{2}$/.test(d) && localIso(new Date(d + 'T12:00:00')) === d,
    ) ||
    (type !== 'swap' && to < from)
  )
    throw Error('Zadejte platné datum od a do.');
  const fmt = (d) => new Date(d + 'T12:00:00').toLocaleDateString('cs-CZ');
  return (
    (type === 'swap'
      ? `Dobrý den, žádám o výměnu směny ${fmt(from)}${shift ? ' (' + shift + ')' : ''} za směnu ${fmt(to)}${colleague ? ' s kolegou/kolegyní ' + colleague.trim() : ''}.`
      : `Dobrý den, žádám o čerpání dovolené od ${fmt(from)} do ${fmt(to)}.`) +
    (note.trim() ? '\n' + note.trim() : '') +
    '\nProsím o schválení. Děkuji.'
  );
}
export function nativePayload(state, now = Date.now()) {
  const shiftsById = new Map(),
    workByDate = new Map();
  for (const shift of state.shifts) {
    if (!shiftsById.has(shift.id)) shiftsById.set(shift.id, shift);
    if (['daily', 'night'].includes(shift.type) && !workByDate.has(shift.date))
      workByDate.set(shift.date, shift);
  }
  const options = state.assistantOptions || {},
    commute = Math.max(0, Math.min(600, Number(options.commuteMinutes) || 0)),
    intervals = restIntervals(state.shifts.filter((s) => ['daily', 'night'].includes(s.type)))
      .filter((i) => i.end > now)
      .sort((a, b) => a.start - b.start),
    events = [];
  for (const i of intervals) {
    const s = shiftsById.get(i.id) || workByDate.get(localIso(new Date(i.start)));
    if (!s) continue;
    const kind =
        overtimeHours(s) > 0 && (s.wholeOvertime || s.standaloneOvertime)
          ? 'overtime'
          : s.type === 'night'
            ? 'night'
            : 'daily',
      lead = Number(options[kind + 'Minutes'] ?? 60),
      at = i.start - lead * 60000;
    if (
      options.notifications &&
      options[kind + 'Enabled'] !== false &&
      at > now &&
      events.length < 60
    )
      events.push({
        at,
        start: i.start,
        title: kind === 'overtime' ? 'Přesčas' : kind === 'night' ? 'Noční směna' : 'Denní směna',
        text: new Date(i.start).toLocaleString('cs-CZ'),
      });
  }
  if (options.notifications && options.commuteReminder && commute > 0) {
    for (const i of intervals) {
      const s = shiftsById.get(i.id),
        kind =
          s?.wholeOvertime || s?.standaloneOvertime
            ? 'overtime'
            : s?.type === 'night'
              ? 'night'
              : 'daily',
        at = i.start - commute * 60000;
      if (options[kind + 'Enabled'] !== false && at > now)
        events.push({
          at,
          start: i.start,
          title: 'Čas vyrazit na směnu',
          text: new Date(i.start).toLocaleString('cs-CZ'),
        });
    }
  }
  events.sort((a, b) => a.at - b.at);
  events.splice(60);
  const next = intervals[0],
    dateNow = new Date(now),
    p = localIso(dateNow).slice(0, 7),
    periodEntries = new Map();
  const keys = Array.from({ length: 12 }, (_, n) =>
    localIso(new Date(dateNow.getFullYear(), dateNow.getMonth() + n, 1)).slice(0, 7),
  );
  for (const key of keys) periodEntries.set(key, []);
  for (const shift of state.shifts)
    for (const key of shiftPeriods(shift)) periodEntries.get(key)?.push(shift);
  const summaryByMonth = {};
  let calc;
  for (const key of keys) {
    const value = calculatePeriod(state, key, periodEntries.get(key));
    if (key === p) calc = value;
    summaryByMonth[key] = `${key}: ${value.hours} h · přesčas ${value.overtime} h`;
  }
  const label = (i) => {
    const s = shiftsById.get(i.id);
    return `${s?.wholeOvertime || s?.standaloneOvertime ? 'Přesčas' : SHIFT_TYPES[s?.type] || 'Směna'} · ${new Date(i.start).toLocaleString('cs-CZ')}`;
  };
  return {
    enabled: Boolean(options.notifications),
    events,
    summaryByMonth,
    upcoming: intervals.slice(0, 120).map((i) => ({
      start: i.start,
      end: i.end,
      departure: commute ? i.start - commute * 60000 : 0,
      label: label(i),
    })),
    next: next
      ? {
          start: next.start,
          end: next.end,
          departure: commute ? next.start - commute * 60000 : 0,
          label: label(next),
        }
      : null,
    summary: `${p}: ${calc.hours} h · přesčas ${calc.overtime} h`,
  };
}
