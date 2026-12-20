import { plannedShifts } from './productivity.js?v=1.0.110';
import { shiftHours, overtimeHours, round } from './model.js?v=1.0.110';
import { requestDates } from './planner-tools.js?v=1.0.110';
import { bulkEditStatus, previewBulkEdit } from './bulk-edit.js?v=1.0.110';
export const RANGE_LEAVE_TYPES = ['vacation', 'compensatory', 'recovery'];
export function leaveRangeEntries(state, from, to) {
  const dates = new Set(requestDates(from, to));
  return state.shifts
    .filter((s) => dates.has(s.date) && ['daily', 'night'].includes(s.type))
    .sort((a, b) => a.date.localeCompare(b.date) || String(a.start).localeCompare(String(b.start)))
    .map((shift) => {
      const status = bulkEditStatus(state, shift);
      let reason = status.reason;
      if (!reason && overtimeHours(shift) > 0) reason = 'Směnu s přesčasem upravte samostatně.';
      if (
        !reason &&
        (state.compensatoryLinks || []).some(
          (l) => l.sourceId === shift.id || l.leaveId === shift.id,
        )
      )
        reason = 'Směna má přiřazené náhradní volno.';
      return { shift, eligible: !reason, reason };
    });
}
export function previewLeaveRange(state, { from, to, type, ids }) {
  if (!RANGE_LEAVE_TYPES.includes(type))
    throw Error('Vyberte dovolenou, náhradní volno nebo regeneraci.');
  const entries = leaveRangeEntries(state, from, to),
    selected = new Set(ids);
  if (!selected.size) throw Error('Vyberte alespoň jednu naplánovanou směnu.');
  if ([...selected].some((id) => !entries.some((e) => e.shift.id === id && e.eligible)))
    throw Error('Některou směnu již nelze změnit. Obnovte výběr.');
  return previewBulkEdit(state, [...selected], { type });
}
// The original plan is authoritative; standalone overtime never creates leave entitlement.
export function requestPlanTotals(state, { from, to, kind, dates }) {
  const selected = new Set(dates || requestDates(from, to)),
    entries = plannedShifts(state.shifts).filter(
      (s) => selected.has(s.date) && !s.standaloneOvertime && !s.wholeOvertime,
    );
  const matching = entries.filter((s) => s.type === kind),
    source = entries.filter((s) => s.type === kind || ['daily', 'night'].includes(s.type));
  return {
    count: source.length,
    hours: round(source.reduce((sum, s) => sum + Math.max(0, shiftHours(s) - overtimeHours(s)), 0)),
    matching: matching.length > 0,
  };
}
