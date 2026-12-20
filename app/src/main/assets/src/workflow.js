import { overtimeHours, manualOvertime, shiftHours, round } from './model.js?v=1.0.110';
import { localIso, SHIFT_TYPES, SHIFT_CODES } from './data.js?v=1.0.110';
import { shiftPeriods } from './periods.js?v=1.0.110';
export const validDate = (value) =>
  /^\d{4}-\d{2}-\d{2}$/.test(value || '') && localIso(new Date(value + 'T12:00:00')) === value;
export function entitledLeave(s) {
  const ot = overtimeHours(s);
  if (s.wholeOvertime || s.standaloneOvertime) return s.overtimeAsLeave ? ot : 0;
  return round(
    Math.min(
      ot,
      (s.overtimeAsLeave ? Number(s.overtime) || 0 : 0) +
        (s.extraAsLeave ? Number(s.extraOvertime) || 0 : 0) +
        (s.manualOvertimeAsLeave
          ? Math.max(0, manualOvertime(s) - (Number(s.extraOvertime) || 0))
          : 0),
    ),
  );
}
export function leaveCapacity(s) {
  return s.type === 'compensatory'
    ? shiftHours(s)
    : ['daily', 'night'].includes(s.type)
      ? Math.max(0, Math.min(shiftHours(s) - overtimeHours(s), Number(s.compensatoryHours) || 0))
      : 0;
}
export function lockedEntry(state, s) {
  return (
    !!s &&
    [...shiftPeriods(s), ...shiftPeriods(s.planSnapshot || {})].some((p) => state.closedMonths?.[p])
  );
}
export function defaultDueDate(date) {
  const d = new Date(date + 'T12:00:00'),
    day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + 3);
  d.setDate(Math.min(day, new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()));
  return localIso(d);
}
// Build indexes for one operation only. No global cache can outlive edits or restores.
function compensatoryIndex(state, today) {
  const shiftsById = new Map(),
    linksBySource = new Map(),
    sourceHours = new Map(),
    leaveHours = new Map(),
    linkIds = new Map();
  for (const shift of state.shifts) if (!shiftsById.has(shift.id)) shiftsById.set(shift.id, shift);
  for (const link of state.compensatoryLinks || []) {
    const hours = Number(link.hours) || 0;
    if (!linksBySource.has(link.sourceId)) linksBySource.set(link.sourceId, []);
    linksBySource.get(link.sourceId).push(link);
    sourceHours.set(link.sourceId, (sourceHours.get(link.sourceId) || 0) + hours);
    leaveHours.set(link.leaveId, (leaveHours.get(link.leaveId) || 0) + hours);
    linkIds.set(link.id, (linkIds.get(link.id) || 0) + 1);
  }
  return { today, shiftsById, linksBySource, sourceHours, leaveHours, linkIds };
}
function indexedLinkIssues(index, link) {
  const source = index.shiftsById.get(link.sourceId),
    leave = index.shiftsById.get(link.leaveId),
    issues = [];
  if (!source) issues.push('Přesčas již není v evidenci.');
  if (!leave) issues.push('Volno již není v evidenci.');
  if (!Number.isFinite(link.hours) || link.hours <= 0) issues.push('Neplatný počet hodin.');
  if (index.linkIds.get(link.id) > 1) issues.push('Propojení má duplicitní identifikátor.');
  if (source && leave && leave.date < source.date) issues.push('Volno předchází přesčasu.');
  if (source && (index.sourceHours.get(link.sourceId) || 0) > entitledLeave(source) + 0.001)
    issues.push('Přiřazeno více hodin, než činí nárok z přesčasu.');
  if (leave && (index.leaveHours.get(link.leaveId) || 0) > leaveCapacity(leave) + 0.001)
    issues.push('Přiřazeno více hodin, než obsahuje volno.');
  if (link.provided && leave?.date > index.today)
    issues.push('Budoucí volno nemůže být potvrzené jako poskytnuté.');
  return issues;
}
function indexedProvided(index, shift) {
  const links = index.linksBySource.get(shift.id) || [];
  if (!links.length) return shift.overtimeLeaveProvided ? entitledLeave(shift) : 0;
  return round(
    Math.min(
      entitledLeave(shift),
      links.reduce(
        (hours, link) =>
          hours + (link.provided && !indexedLinkIssues(index, link).length ? link.hours : 0),
        0,
      ),
    ),
  );
}
export function linkIssues(state, link, today = localIso()) {
  return indexedLinkIssues(compensatoryIndex(state, today), link);
}
export function providedCompensatoryHours(state, shift, today = localIso()) {
  return indexedProvided(compensatoryIndex(state, today), shift);
}
export function providedCompensatoryMap(state, today = localIso()) {
  const index = compensatoryIndex(state, today),
    provided = new Map();
  for (const shift of state.shifts)
    if (entitledLeave(shift) > 0) provided.set(shift.id, indexedProvided(index, shift));
  return provided;
}
// unlinkedTaken is the capacity of recorded leave without a valid link,
// including plans. It is informational and never counts as provided credit.
function ledgerTotals(sources, leaves, links, allLinks = links) {
  const totals = {
    entitled: 0,
    provided: 0,
    planned: 0,
    remaining: 0,
    unassigned: 0,
    unlinkedTaken: 0,
  };
  for (const source of sources)
    for (const key of ['entitled', 'provided', 'planned', 'remaining', 'unassigned'])
      totals[key] += source[key];
  const assignedByLeave = new Map();
  for (const link of allLinks)
    if (!link.issues.length)
      assignedByLeave.set(link.leaveId, (assignedByLeave.get(link.leaveId) || 0) + link.hours);
  for (const leave of leaves)
    totals.unlinkedTaken += Math.max(
      0,
      leaveCapacity(leave) - (assignedByLeave.get(leave.id) || 0),
    );
  for (const key of Object.keys(totals)) totals[key] = round(totals[key]);
  return totals;
}
export function compensatoryLedger(state, today = localIso()) {
  const index = compensatoryIndex(state, today),
    soon = localIso(new Date(+new Date(today + 'T12:00:00') + 14 * 86400000));
  const links = (state.compensatoryLinks || []).map((link) => ({
    ...link,
    issues: indexedLinkIssues(index, link),
  }));
  const sources = state.shifts
    .filter((shift) => entitledLeave(shift) > 0)
    .map((shift) => {
      const entitled = entitledLeave(shift),
        sourceLinks = index.linksBySource.get(shift.id) || [];
      const assigned = round(index.sourceHours.get(shift.id) || 0),
        provided = indexedProvided(index, shift);
      const planned = round(
        sourceLinks.reduce(
          (hours, link) =>
            hours + (!link.provided && !indexedLinkIssues(index, link).length ? link.hours : 0),
          0,
        ),
      );
      const legacyProvided = !sourceLinks.length && Boolean(shift.overtimeLeaveProvided);
      const due = state.compensatoryDueDates?.[shift.id] || defaultDueDate(shift.date);
      return {
        shift,
        entitled,
        assigned,
        provided,
        planned,
        remaining: round(Math.max(0, entitled - provided)),
        unassigned: round(Math.max(0, entitled - assigned - (legacyProvided ? provided : 0))),
        due,
        overdue: due < today && entitled > provided,
        dueSoon: due >= today && due <= soon && entitled > provided,
        locked: lockedEntry(state, shift),
        legacyProvided,
      };
    });
  const leaves = state.shifts.filter((shift) => leaveCapacity(shift) > 0),
    totals = ledgerTotals(sources, leaves, links);
  return { sources, leaves, links, totals, balance: totals.remaining };
}
// A cohort of entitlement generated by overtime beginning in the selected year.
// Links can be fulfilled in later years, so do not truncate them at 31 December.
export function annualCompensatory(state, year, today = localIso()) {
  const ledger = compensatoryLedger(state, today),
    prefix = String(year) + '-';
  const sources = ledger.sources.filter((source) => source.shift.date.startsWith(prefix));
  const sourceIds = new Set(sources.map((source) => source.shift.id)),
    links = ledger.links.filter((link) => sourceIds.has(link.sourceId));
  const leaveIds = new Set(links.map((link) => link.leaveId)),
    leaves = ledger.leaves.filter((leave) => leaveIds.has(leave.id));
  const totals = ledgerTotals(sources, leaves, links, ledger.links);
  return {
    year: Number(year),
    basis: 'entitlementStartYear',
    sources,
    leaves,
    links,
    totals,
    balance: totals.remaining,
  };
}
export function addCompensatoryLink(state, input, today = localIso()) {
  const hours = Number(input.hours),
    source = state.shifts.find((s) => s.id === input.sourceId),
    leave = state.shifts.find((s) => s.id === input.leaveId);
  if (!source || !leave || entitledLeave(source) <= 0 || leaveCapacity(leave) <= 0)
    throw Error('Vyberte přesčas s náhradním volnem a záznam čerpání volna.');
  if (lockedEntry(state, source) || lockedEntry(state, leave))
    throw Error('Před změnou odemkněte příslušný měsíc.');
  if (
    source.overtimeLeaveProvided &&
    !(state.compensatoryLinks || []).some((l) => l.sourceId === source.id)
  )
    throw Error('Nejprve zrušte starší potvrzení poskytnutí bez přiřazení.');
  const link = {
    id: input.id || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    sourceId: source.id,
    leaveId: leave.id,
    hours: round(hours),
    provided: Boolean(input.provided),
  };
  const proposed = { ...state, compensatoryLinks: [...(state.compensatoryLinks || []), link] },
    issues = linkIssues(proposed, link, today);
  if (issues.length) throw Error(issues.join(' '));
  state.compensatoryLinks = proposed.compensatoryLinks;
  return link;
}
export function removeCompensatoryLink(state, id) {
  const link = (state.compensatoryLinks || []).find((l) => l.id === id);
  if (!link) return;
  if (
    [link.sourceId, link.leaveId].some((id) =>
      lockedEntry(
        state,
        state.shifts.find((s) => s.id === id),
      ),
    )
  )
    throw Error('Před změnou odemkněte příslušný měsíc.');
  state.compensatoryLinks = state.compensatoryLinks.filter((l) => l.id !== id);
}
const TEMPLATE_KEYS = ['type', 'length', 'start', 'manualEnd', 'note'];
export function makeTemplate(shift, name, id) {
  name = String(name || '').trim();
  if (!name || name.length > 80) throw Error('Zadejte název šablony (nejvýše 80 znaků).');
  if (!SHIFT_TYPES[shift.type]) throw Error('Neplatný typ směny.');
  if (
    !(
      Number(shift.length) >= 0 &&
      (shift.type === 'shiftOff' || Number(shift.length) > 0) &&
      Number(shift.length) <= 24
    )
  )
    throw Error('Neplatná délka směny.');
  for (const k of ['start', 'manualEnd'])
    if (shift[k] && !/^([01]\d|2[0-3]):[0-5]\d$/.test(shift[k])) throw Error('Neplatný čas směny.');
  return {
    id: id || `${Date.now()}-${Math.random().toString(36).slice(2)}`,
    name,
    ...Object.fromEntries(
      TEMPLATE_KEYS.map((k) => [k, k === 'length' ? Number(shift[k]) : String(shift[k] || '')]),
    ),
  };
}
const folded = (s) =>
  String(s || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
export function searchShifts(
  shifts,
  { query = '', from = '', to = '', type = 'all', mode = 'all' } = {},
) {
  const words = folded(query).split(/\s+/).filter(Boolean);
  return shifts
    .filter(
      (s) =>
        (!from || s.date >= from) &&
        (!to || s.date <= to) &&
        (type === 'all' || (type === 'overtime' && overtimeHours(s) > 0) || s.type === type) &&
        (mode === 'all' ||
          (mode === 'actual' && s.actualRecorded) ||
          (mode === 'plan' && !s.actualRecorded)) &&
        words.every((w) =>
          folded(
            [
              s.date,
              s.note,
              s.serviceType,
              s.station,
              SHIFT_TYPES[s.type],
              SHIFT_CODES[s.type],
              s.doctorHours ? 'PVL' : '',
              s.vacationHours ? 'ŘD' : '',
              s.compensatoryHours ? 'NV' : '',
              s.start,
              s.manualEnd,
              overtimeHours(s) ? 'přesčas' : '',
              s.actualRecorded ? 'skutečnost' : 'plán',
            ].join(' '),
          ).includes(w),
        ),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) || String(a.start || '').localeCompare(String(b.start || '')),
    );
}
const importComparable = (s) => ({
  date: s.date,
  type: s.type,
  length: Number(s.length),
  start: s.start || '',
  manualEnd: s.manualEnd || '',
  note: s.note || '',
  vacationHours: Number(s.vacationHours) || 0,
  doctorHours: Number(s.doctorHours) || 0,
  compensatoryHours: Number(s.compensatoryHours) || 0,
  overtime: Number(s.overtime) || 0,
  extraOvertime: Number(s.extraOvertime) || 0,
  wholeOvertime: Boolean(s.wholeOvertime),
  holidayWorked: Boolean(s.holidayWorked),
});
export function diffPlans(before, after) {
  const remaining = [...before],
    added = [],
    changed = [],
    unchanged = [];
  for (const next of after) {
    const index = remaining.findIndex((s) => s.date === next.date);
    if (index < 0) {
      added.push(next);
      continue;
    }
    const previous = remaining.splice(index, 1)[0],
      pair = {
        before: previous,
        after: next,
        fields: Object.keys(importComparable(previous))
          .filter(
            (key) =>
              JSON.stringify(importComparable(previous)[key]) !==
              JSON.stringify(importComparable(next)[key]),
          )
          .map((key) => ({
            key,
            before: importComparable(previous)[key],
            after: importComparable(next)[key],
          })),
      };
    if (JSON.stringify(importComparable(previous)) === JSON.stringify(importComparable(next)))
      unchanged.push(pair);
    else changed.push(pair);
  }
  return { added, changed, removed: remaining, unchanged };
}
export function validateWorkflow(raw) {
  const result = { shiftTemplates: [], compensatoryLinks: [], compensatoryDueDates: {} };
  for (const item of Array.isArray(raw.shiftTemplates) ? raw.shiftTemplates.slice(0, 100) : [])
    try {
      if (typeof item.id === 'string')
        !result.shiftTemplates.some((t) => t.id === item.id) &&
          result.shiftTemplates.push(makeTemplate(item, item.name, item.id));
    } catch {}
  for (const l of Array.isArray(raw.compensatoryLinks) ? raw.compensatoryLinks.slice(0, 20000) : [])
    if (
      l &&
      typeof l.id === 'string' &&
      typeof l.sourceId === 'string' &&
      typeof l.leaveId === 'string' &&
      typeof l.hours === 'number' &&
      Number.isFinite(l.hours) &&
      l.hours > 0 &&
      !result.compensatoryLinks.some((x) => x.id === l.id)
    )
      result.compensatoryLinks.push({
        id: l.id,
        sourceId: l.sourceId,
        leaveId: l.leaveId,
        hours: l.hours,
        provided: l.provided === true,
      });
  if (raw.compensatoryDueDates && typeof raw.compensatoryDueDates === 'object')
    for (const [id, date] of Object.entries(raw.compensatoryDueDates))
      if (validDate(date) && !['__proto__', 'prototype', 'constructor'].includes(id))
        result.compensatoryDueDates[id] = date;
  return result;
}
export function lockedWorkflowChanges(before, after) {
  const locked = new Set(),
    changedIds = new Set(),
    oldLinks = before.compensatoryLinks || [],
    newLinks = after.compensatoryLinks || [];
  const relevant = (s) =>
    s
      ? Object.fromEntries(
          [
            'date',
            'type',
            'length',
            'start',
            'manualEnd',
            'overtime',
            'extraOvertime',
            'compensatoryHours',
            'wholeOvertime',
            'standaloneOvertime',
            'overtimeAsLeave',
            'extraAsLeave',
            'manualOvertimeAsLeave',
            'breakMinutes',
            'breakPaid',
            'breakStart',
            'actualStartAt',
            'actualEndAt',
          ].map((k) => [k, s[k] ?? null]),
        )
      : null;
  for (const l of [...oldLinks, ...newLinks]) {
    const linkChanged =
      JSON.stringify(oldLinks.find((x) => x.id === l.id)) !==
      JSON.stringify(newLinks.find((x) => x.id === l.id));
    const linkedShiftChanged = [l.sourceId, l.leaveId].some(
      (id) =>
        JSON.stringify(relevant(before.shifts.find((s) => s.id === id))) !==
        JSON.stringify(relevant(after.shifts.find((s) => s.id === id))),
    );
    if (linkChanged || linkedShiftChanged) {
      changedIds.add(l.sourceId);
      changedIds.add(l.leaveId);
    }
  }
  for (const id of new Set([
    ...Object.keys(before.compensatoryDueDates || {}),
    ...Object.keys(after.compensatoryDueDates || {}),
  ]))
    if (before.compensatoryDueDates?.[id] !== after.compensatoryDueDates?.[id]) changedIds.add(id);
  for (const s of [...before.shifts, ...after.shifts])
    if (changedIds.has(s.id))
      for (const p of [...shiftPeriods(s), ...shiftPeriods(s.planSnapshot || {})])
        if (before.closedMonths?.[p]) locked.add(p);
  return [...locked];
}
