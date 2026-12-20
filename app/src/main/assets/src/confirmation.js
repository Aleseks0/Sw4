import { restIntervals } from './rest.js?v=1.0.110';
import { lockedEntry } from './workflow.js?v=1.0.110';
import { saveShiftEvidence, cleanShift } from './productivity.js?v=1.0.110';
export function confirmationStatus(state, shift, now = Date.now()) {
  if (shift?.type === 'shiftOff')
    return { eligible: false, reason: 'SmV je vyrovnávací volno, nikoli odpracovaná směna.' };
  if (!shift) return { eligible: false, reason: 'Záznam již není v evidenci.' };
  if (shift.actualRecorded) return { eligible: false, reason: 'Skutečnost již byla potvrzena.' };
  if (lockedEntry(state, shift))
    return { eligible: false, reason: 'Měsíc je uzavřený. Nejprve jej odemkněte.' };
  const interval = restIntervals([shift])[0];
  if (!interval) return { eligible: false, reason: 'Záznam nemá platné časy.' };
  if (interval.end > now)
    return { eligible: false, reason: 'Záznam ještě neskončil. Potvrďte jej po skončení.' };
  return { eligible: true, reason: 'Lze potvrdit uložený průběh.', end: interval.end };
}
export function confirmShifts(state, ids, now = Date.now()) {
  const chosen = new Set(ids);
  if (!chosen.size) throw Error('Vyberte alespoň jeden záznam.');
  for (const id of chosen) {
    const shift = state.shifts.find((s) => s.id === id),
      status = confirmationStatus(state, shift, now);
    if (!status.eligible) throw Error((shift?.date ? shift.date + ': ' : '') + status.reason);
  }
  return state.shifts.map((s) =>
    chosen.has(s.id)
      ? {
          ...saveShiftEvidence(s, cleanShift(s), 'actual'),
          actualRecordedAt: new Date(now).toISOString(),
        }
      : s,
  );
}
