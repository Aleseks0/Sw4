import { localIso } from './data.js?v=1.0.110';
import { shiftBounds, round } from './model.js?v=1.0.110';
import { shiftPeriods } from './periods.js?v=1.0.110';
import { customBreak } from './shift-time.js?v=1.0.110';
import { cleanShift } from './productivity.js?v=1.0.110';
export const minuteStamp = (value) =>
  new Date(Math.floor(+new Date(value) / 60000) * 60000).toISOString();
export function normalizeActivity(raw) {
  const overtimeGoals = {};
  for (const [p, v] of Object.entries(raw.overtimeGoals || {}))
    if (
      /^\d{4}-(0[1-9]|1[0-2])$/.test(p) &&
      v &&
      Number.isFinite(v.hours) &&
      v.hours >= 0 &&
      v.hours <= 744
    )
      overtimeGoals[p] = { hours: v.hours };
  const t = raw.activeShiftTimer;
  const valid =
    t &&
    typeof t.shiftId === 'string' &&
    raw.shifts?.some((s) => s.id === t.shiftId) &&
    Number.isFinite(Date.parse(t.startedAt)) &&
    (!t.stoppedAt ||
      (Number.isFinite(Date.parse(t.stoppedAt)) &&
        Date.parse(t.stoppedAt) > Date.parse(t.startedAt)));
  return {
    overtimeGoals,
    activeShiftTimer: valid
      ? { shiftId: t.shiftId, startedAt: t.startedAt, stoppedAt: t.stoppedAt || null }
      : null,
  };
}
export function startShiftTimer(state, id, now = new Date()) {
  if (state.activeShiftTimer) throw Error('Nejprve dokončete nebo zrušte současné měření.');
  const s = state.shifts.find((s) => s.id === id),
    bounds = s && shiftBounds(s);
  if (!s || !['daily', 'night'].includes(s.type) || s.actualRecorded)
    throw Error('Měření je dostupné pro nepotvrzenou pracovní směnu.');
  if (
    [...shiftPeriods(s), ...(s.planSnapshot ? shiftPeriods(s.planSnapshot) : [])].some(
      (p) => state.closedMonths?.[p],
    )
  )
    throw Error('Měsíc směny je uzavřený.');
  if (s.date !== localIso(now) && !(bounds && bounds.start <= now && bounds.end > now))
    throw Error('Měření lze zahájit v den směny nebo během naplánované noční směny.');
  return { shiftId: id, startedAt: minuteStamp(now), stoppedAt: null };
}
export function actualTimerDraft(state) {
  const t = state.activeShiftTimer,
    s = state.shifts.find((s) => s.id === t?.shiftId);
  if (!s || !t?.stoppedAt) throw Error('Nejprve ukončete měření.');
  const start = new Date(t.startedAt),
    end = new Date(t.stoppedAt),
    minutes = (end - start) / 60000;
  if (minutes <= 0 || minutes > 1440)
    throw Error(
      'Zkontrolujte délku měření. U měření přes 24 hodin jej zrušte a zapište skutečné časy ručně.',
    );
  const draft = cleanShift(s),
    pause = customBreak(s);
  draft.actualStartAt = t.startedAt;
  draft.actualEndAt = t.stoppedAt;
  draft.date = localIso(start);
  draft.start = start.toTimeString().slice(0, 5);
  draft.manualEnd = end.toTimeString().slice(0, 5);
  draft.breakMinutes = pause ? pause.minutes : minutes >= 690 ? 90 : 30;
  draft.breakPaid = pause?.paid || false;
  draft.extraOvertime = 0;
  draft.overtime = 0;
  draft.manualOvertimeAsLeave = Boolean(
    s.manualOvertimeAsLeave || s.extraAsLeave || s.overtimeAsLeave,
  );
  if (s.standaloneOvertime) {
    draft.length = Math.max(0, round((minutes - (draft.breakPaid ? 0 : draft.breakMinutes)) / 60));
    draft.overtime = draft.length;
  }
  return draft;
}
export function goalStatus(state, period, hours) {
  const target = state.overtimeGoals?.[period]?.hours;
  if (!Number.isFinite(target) || target < 0) return null;
  return {
    target,
    hours,
    remaining: round(Math.max(0, target - hours)),
    excess: round(Math.max(0, hours - target)),
  };
}

export function timerLockedPeriods(state) {
  const t = state.activeShiftTimer,
    s = state.shifts.find((s) => s.id === t?.shiftId);
  if (!t || !s) return [];
  const periods = [
    ...shiftPeriods(s),
    localIso(new Date(t.startedAt)).slice(0, 7),
    ...(t.stoppedAt ? [localIso(new Date(t.stoppedAt)).slice(0, 7)] : []),
  ];
  return [...new Set(periods.filter((p) => state.closedMonths?.[p]))];
}
