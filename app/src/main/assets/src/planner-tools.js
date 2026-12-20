import { availabilityConflicts } from './availability.js?v=1.0.110';
import { localIso } from './data.js?v=1.0.110';
import { restIntervals } from './rest.js?v=1.0.110';
import { planChangeIssues, explainOvertime, applyOvertimeRules } from './planning.js?v=1.0.110';
import { plannedShifts } from './productivity.js?v=1.0.110';
import { copyShiftDraft } from './quick-tools.js?v=1.0.110';
import { shiftPeriods, calculatePeriod } from './periods.js?v=1.0.110';
import { overtimeHours } from './model.js?v=1.0.110';
export function validPlannerDate(value) {
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(value || '') && localIso(new Date(value + 'T12:00:00')) === value
  );
}
export function planningProblems(state, proposed) {
  const effective = planChangeIssues(state.shifts, proposed, state.settings),
    plan =
      state.shifts.some((s) => s.actualRecorded) || proposed.some((s) => s.actualRecorded)
        ? planChangeIssues(plannedShifts(state.shifts), plannedShifts(proposed), state.settings)
        : effective;
  const locked = state.shifts
    .filter((s) => JSON.stringify(proposed.find((x) => x.id === s.id)) !== JSON.stringify(s))
    .concat(proposed.filter((s) => !state.shifts.some((x) => x.id === s.id)))
    .some((s) => shiftPeriods(s).some((p) => state.closedMonths?.[p]));
  return [
    ...new Set([
      ...effective.messages,
      ...plan.messages,
      ...effective.issues
        .concat(plan.issues)
        .map((i) =>
          i.type === 'weekly'
            ? 'Nedostatek týdenního odpočinku od ' + i.date
            : i.type === 'overlap'
              ? 'Časový překryv ' + i.date
              : 'Nedostatek denního odpočinku ' + i.date,
        ),
      ...(locked ? ['Měsíc je uzavřený.'] : []),
    ]),
  ];
}
export function suggestOvertime(state, date, hours) {
  if (!validPlannerDate(date)) throw Error('Zadejte platné datum.');
  if (
    !Number.isFinite(hours) ||
    hours <= 0 ||
    hours > 12 ||
    Math.abs(hours * 60 - Math.round(hours * 60)) > 1e-7
  )
    throw Error('Zadejte délku od 1 minuty do 12 hodin.');
  if (state.closedMonths?.[date.slice(0, 7)]) throw Error('Měsíc je uzavřený.');
  const results = [];
  for (const minute of [390, 1110]) {
    const start = `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
    const draft = {
      id: 'suggestion-' + date + '-' + minute,
      date,
      start,
      type: minute === 1110 ? 'night' : 'daily',
      length: hours,
      standaloneOvertime: true,
      overtime: hours,
      breakMinutes: 0,
      breakPaid: false,
      overtimeBasis: 'unknown',
    };
    if (
      !availabilityConflicts(draft, state.personalAvailability).length &&
      !planningProblems(state, state.shifts.concat(draft)).length
    )
      results.push({
        draft,
        rate: explainOvertime(draft, state.shifts.concat(draft), state.settings).rate,
      });
  }
  return results;
}
export function restAroundDay(shifts, date) {
  if (!validPlannerDate(date)) throw Error('Zadejte platné datum.');
  const start = +new Date(date + 'T00:00:00'),
    next = new Date(date + 'T00:00:00');
  next.setDate(next.getDate() + 1);
  const end = +next;
  const items = restIntervals(shifts),
    gaps = [];
  let cursor = null;
  for (const item of items) {
    if (cursor !== null && item.start > cursor && cursor < end && item.start > start)
      gaps.push({ start: cursor, end: item.start, hours: (item.start - cursor) / 3600000 });
    cursor = Math.max(cursor ?? item.end, item.end);
  }
  return gaps;
}
export function simulateReplacement(state, id, { date, start, hours, type }) {
  const source = state.shifts.find((s) => s.id === id);
  if (
    !source ||
    !['daily', 'night'].includes(source.type) ||
    source.actualRecorded ||
    overtimeHours(source) > 0
  )
    throw Error('Vyberte nepotvrzenou pracovní směnu bez přesčasu.');
  if (
    !validPlannerDate(date) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(start) ||
    !['daily', 'night'].includes(type) ||
    !Number.isFinite(hours) ||
    hours <= 0 ||
    hours > 12
  )
    throw Error('Zkontrolujte datum, čas a délku nové směny (nejvýše 12 h).');
  const draft = {
    ...copyShiftDraft(source, date),
    id: source.id,
    start,
    type,
    length: hours,
    manualEnd: '',
  };
  for (const key of ['breakStart', 'actualStartAt', 'actualEndAt']) delete draft[key];
  if (
    (Number(draft.doctorHours) || 0) +
      (Number(draft.vacationHours) || 0) +
      (Number(draft.compensatoryHours) || 0) >
    hours
  )
    throw Error('Části volna jsou delší než nová směna. Nejprve je upravte.');
  const proposed = state.shifts.map((s) => (s.id === id ? draft : s)),
    problems = planningProblems(state, proposed),
    priced = applyOvertimeRules(proposed, state.settings);
  const periods = [...new Set([...shiftPeriods(source), ...shiftPeriods(draft)])].sort();
  const impacts = periods.map((period) => ({
    period,
    before: calculatePeriod(
      state,
      period,
      state.shifts.filter((s) => shiftPeriods(s).includes(period)),
    ),
    after: calculatePeriod(
      { ...state, shifts: priced },
      period,
      priced.filter((s) => shiftPeriods(s).includes(period)),
    ),
  }));
  return { proposed, problems, impacts };
}
export function requestDates(from, to) {
  if (!validPlannerDate(from) || !validPlannerDate(to) || to < from)
    throw Error('Zadejte platné období.');
  const dates = [];
  for (let d = new Date(from + 'T12:00:00'); localIso(d) <= to; d.setDate(d.getDate() + 1)) {
    if (dates.length >= 62) throw Error('Vyberte nejvýše 62 dnů najednou.');
    dates.push(localIso(d));
  }
  return dates;
}
export function requestText({
  kind,
  name,
  unit,
  note,
  dates,
  personalNumber,
  shiftCount,
  requestedHours,
}) {
  const names = {
    vacation: 'dovolenou',
    compensatory: 'náhradní volno',
    recovery: 'regenerační volno',
    unpaid: 'neplacené volno',
    swap: 'změnu rozvržení pracovní doby',
  };
  if (
    !names[kind] ||
    !dates?.length ||
    dates.length > 62 ||
    dates.some((d) => !validPlannerDate(d))
  )
    throw Error('Vyberte typ žádosti a alespoň jeden den.');
  if (kind === 'swap' && !note?.trim())
    throw Error('U změny směny upřesněte původní i nový čas a případného kolegu.');
  if (
    !name?.trim() ||
    name.length > 100 ||
    String(unit || '').length > 120 ||
    String(note || '').length > 1000
  )
    throw Error('Vyplňte jméno a zkontrolujte délku textu.');
  const titles = {
    recovery: 'VOLNO K REGENERACI PRACOVNÍCH SIL',
    compensatory: 'NÁHRADNÍ VOLNO',
    vacation: 'DOVOLENÁ',
    unpaid: 'NEPLACENÉ VOLNO',
    swap: 'ŽÁDOST O ZMĚNU ROZVRŽENÍ PRACOVNÍ DOBY',
  };
  return [
    titles[kind],
    '',
    'Příjmení, jméno, titul: ' + name.trim(),
    'Osobní číslo: ' + (personalNumber || '................................'),
    '',
    'Útvar MP: ' + (unit || 'OŘ MP Praha 6'),
    '',
    'Žádá o ' +
      names[kind] +
      ' v době od ' +
      new Date([...dates].sort()[0] + 'T12:00:00').toLocaleDateString('cs-CZ') +
      ' do ' +
      new Date([...dates].sort().at(-1) + 'T12:00:00').toLocaleDateString('cs-CZ'),
    'Vybrané dny: ' +
      dates.map((d) => new Date(d + 'T12:00:00').toLocaleDateString('cs-CZ')).join(', '),
    'tj. počet plánovaných směn: ' +
      (shiftCount || '........') +
      ', tj. ' +
      (requestedHours || '........') +
      ' počet hodin',
    '',
    note || '',
    '',
    '.................................                 ........................................',
    'datum                                             podpis zaměstnance',
    '',
    '',
    '.................................                 ........................................',
    'datum                                             podpis vedoucího zaměstnance',
  ].join('\n');
}
