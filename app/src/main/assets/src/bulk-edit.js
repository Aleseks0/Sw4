import { SHIFT_TYPES, holidayName } from './data.js?v=1.0.110';
import { shiftHours, overtimeHours } from './model.js?v=1.0.110';
import { cleanShift } from './productivity.js?v=1.0.110';
import { shiftPeriods } from './periods.js?v=1.0.110';
import { planningProblems } from './planner-tools.js?v=1.0.110';

const own = (object, key) => Object.prototype.hasOwnProperty.call(object, key);
const work = (type) => ['daily', 'night'].includes(type);
export function bulkEditStatus(state, shift) {
  if (!shift) return { eligible: false, reason: 'Záznam již není v evidenci.' };
  if (shift.actualRecorded)
    return { eligible: false, reason: 'Potvrzenou skutečnost upravte samostatně v detailu.' };
  if (
    [...shiftPeriods(shift), ...(shift.planSnapshot ? shiftPeriods(shift.planSnapshot) : [])].some(
      (p) => state.closedMonths?.[p],
    )
  )
    return { eligible: false, reason: 'Měsíc je uzavřený.' };
  if (state.activeShiftTimer?.shiftId === shift.id)
    return { eligible: false, reason: 'Nejprve dokončete měření této směny.' };
  return { eligible: true, reason: '' };
}
export function previewBulkEdit(state, ids, patch) {
  const selected = new Set(ids);
  if (!selected.size) throw Error('Vyberte alespoň jeden záznam.');
  if (selected.size > 366) throw Error('Najednou lze upravit nejvýše 366 záznamů.');
  if (!patch || !['type', 'start', 'hours', 'note'].some((key) => own(patch, key)))
    throw Error('Vyberte alespoň jednu hodnotu ke změně.');
  if (own(patch, 'type') && !own(SHIFT_TYPES, patch.type))
    throw Error('Vyberte platný typ směny nebo volna.');
  if (own(patch, 'start') && !/^([01]\d|2[0-3]):[0-5]\d$/.test(patch.start))
    throw Error('Zadejte platný čas začátku.');
  if (own(patch, 'hours') && (!Number.isFinite(patch.hours) || patch.hours < 0 || patch.hours > 24))
    throw Error('Zadejte platnou délku od 0 do 24 hodin.');
  if (own(patch, 'note') && (typeof patch.note !== 'string' || patch.note.length > 500))
    throw Error('Poznámka může mít nejvýše 500 znaků.');
  if (patch.noteMode && !['replace', 'append'].includes(patch.noteMode))
    throw Error('Neplatný způsob úpravy poznámky.');
  const structural = ['type', 'start', 'hours'].some((key) => own(patch, key)),
    changes = [];
  const proposed = state.shifts.map((source) => {
    if (!selected.has(source.id)) return source;
    const status = bulkEditStatus(state, source);
    if (!status.eligible) throw Error(source.date + ': ' + status.reason);
    if (structural && overtimeHours(source) > 0)
      throw Error(
        source.date + ': záznam s přesčasem upravte samostatně, aby byly zachovány jeho příplatky.',
      );
    if (
      structural &&
      (state.compensatoryLinks || []).some(
        (link) => link.sourceId === source.id || link.leaveId === source.id,
      )
    )
      throw Error(source.date + ': záznam má přiřazené náhradní volno. Upravte jej samostatně.');
    const next = cleanShift(source);
    if (structural) {
      next.type = patch.type ?? source.type;
      next.start = patch.start ?? source.start ?? (next.type === 'night' ? '18:30' : '06:30');
      next.length =
        patch.hours ??
        (next.type === 'shiftOff'
          ? Number(source.length) || 0
          : source.type === 'shiftOff'
            ? Number(state.settings?.dailyHours) || 8
            : shiftHours(source));
      if (next.length === 0 && next.type !== 'shiftOff')
        throw Error(source.date + ': nulová délka je povolená pouze pro SmV.');
      if (work(next.type) && next.length > 12)
        throw Error(source.date + ': pracovní směna může mít nejvýše 12 započtených hodin.');
      if (next.type === 'holidayPaid' && !holidayName(next.date))
        throw Error(source.date + ': placený svátek lze zvolit pouze ve svátek.');
      // Changing a start/length creates a fresh planned interval. Preserve paid
      // duration instead of reinterpreting an old wall-clock end at a new start.
      next.manualEnd = '';
      for (const key of Object.keys(next))
        if (
          key.startsWith('excel') ||
          [
            'actualStartAt',
            'actualEndAt',
            'breakStart',
            'overtimeRuleParts',
            'overtimeAutoRate',
            'overtimeRuleReason',
          ].includes(key)
        )
          delete next[key];
      if (!work(next.type)) {
        for (const key of [
          'doctorHours',
          'vacationHours',
          'compensatoryHours',
          'breakMinutes',
          'breakPaid',
          'wholeOvertime',
          'standaloneOvertime',
          'overtimeRateMode',
          'overtimeManualRate',
          'holidayWorked',
          'holidayHours',
        ])
          delete next[key];
        next.overtime = 0;
        next.extraOvertime = 0;
      } else {
        const partial =
          (Number(next.doctorHours) || 0) +
          (Number(next.vacationHours) || 0) +
          (Number(next.compensatoryHours) || 0);
        if (partial > next.length + 0.001)
          throw Error(
            source.date + ': části volna jsou delší než nová směna. Nejprve je upravte jednotlivě.',
          );
        if (!work(source.type)) {
          for (const key of ['doctorHours', 'vacationHours', 'compensatoryHours']) delete next[key];
          next.overtime = 0;
          next.extraOvertime = 0;
        }
      }
    }
    if (own(patch, 'note'))
      next.note =
        patch.noteMode === 'append'
          ? [source.note, patch.note.trim()].filter(Boolean).join('\n')
          : patch.note;
    if (String(next.note || '').length > 500)
      throw Error(source.date + ': výsledná poznámka je delší než 500 znaků.');
    if (JSON.stringify(next) !== JSON.stringify(source))
      changes.push({ before: source, after: next });
    return next;
  });
  if ([...selected].some((id) => !state.shifts.some((s) => s.id === id)))
    throw Error('Některý vybraný záznam již není v evidenci. Vyberte jej znovu.');
  if (!changes.length) throw Error('Vybrané hodnoty jsou již nastavené.');
  return { proposed, changes, problems: planningProblems(state, proposed) };
}
