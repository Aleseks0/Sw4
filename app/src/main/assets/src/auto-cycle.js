import { cycleMonthShifts } from './model.js?v=1.0.110';
import { plannedShifts } from './productivity.js?v=1.0.110';
import { shiftPeriods } from './periods.js?v=1.0.110';
export function automaticMonthShifts(state, period, currentPeriod) {
  if (
    !/^\d{4}-(0[1-9]|1[0-2])$/.test(period) ||
    period < currentPeriod ||
    state.closedMonths?.[period] ||
    (state.cycleExcludedMonths || []).includes(period) ||
    !state.userProfile?.mpPraha ||
    state.userProfile.role !== 'shift' ||
    state.settings.shiftPattern !== '2d2n4'
  )
    return [];
  return cycleMonthShifts(
    period,
    state.settings,
    state.shifts.concat(plannedShifts(state.shifts)),
  ).filter(
    (s) =>
      !(state.cycleExcludedDates || []).includes(s.date) &&
      shiftPeriods(s).every((p) => !state.closedMonths?.[p]),
  );
}
