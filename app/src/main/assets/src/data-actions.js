import { diffPlans } from './workflow.js?v=1.0.110';
import { selectedPlan } from './excel.js?v=1.0.110';
import { nightMonthHours } from './model.js?v=1.0.110';

export function prepareExcelImport(shifts, plan, person, periods) {
  const selected = [...new Set(periods)].sort(),
    chosen = new Set(selected);
  const isReplaced = (shift) =>
    shift.excelSource === 'okrskari' &&
    shift.excelPerson === person &&
    chosen.has(shift.excelMonth);
  const replaced = shifts.filter(isReplaced),
    retained = shifts.filter((shift) => !isReplaced(shift));
  const occupied = new Set(
    retained.filter((shift) => !shift.standaloneOvertime).map((shift) => shift.date),
  );
  const seen = new Set(),
    candidates = [],
    conflicts = new Set();
  let joinedNights = 0;
  for (const period of selected)
    for (const shift of selectedPlan(plan, person, period)) {
      if (seen.has(shift.date)) {
        joinedNights++;
        continue;
      }
      seen.add(shift.date);
      if (occupied.has(shift.date)) {
        conflicts.add(shift.date);
        continue;
      }
      occupied.add(shift.date);
      candidates.push({ ...shift, excelMonth: period });
    }
  return {
    retained,
    candidates,
    replacedShifts: replaced,
    changes: diffPlans(replaced, candidates),
    replaced: replaced.length,
    conflicts: [...conflicts],
    joinedNights,
  };
}

function previousMonthEnd(period) {
  const date = new Date(`${period}-01T12:00:00`);
  date.setDate(0);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}
function nextPeriod(date) {
  const next = new Date(`${date}T12:00:00`);
  next.setDate(next.getDate() + 1);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
}

export function storedPeriods(state) {
  const periods = new Set(Object.keys(state.salaryHistory || {}));
  for (const shift of state.shifts.flatMap((s) => (s.planSnapshot ? [s, s.planSnapshot] : [s]))) {
    periods.add(shift.date.slice(0, 7));
    if (shift.type === 'night') {
      const next = nextPeriod(shift.date);
      if (next !== shift.date.slice(0, 7) && nightMonthHours(shift, next).hours > 0)
        periods.add(next);
    }
  }
  return [...periods].sort();
}

export function prepareMonthDeletion(state, periods) {
  const selected = new Set(periods),
    previousEnds = new Set([...selected].map(previousMonthEnd));
  const selectedShift = (shift) =>
    selected.has(shift.date.slice(0, 7)) ||
    (shift.type === 'night' &&
      previousEnds.has(shift.date) &&
      nightMonthHours(shift, nextPeriod(shift.date)).hours > 0);
  const removed = state.shifts.filter(
      (shift) => selectedShift(shift) || (shift.planSnapshot && selectedShift(shift.planSnapshot)),
    ),
    linkedActuals = removed.filter(
      (shift) =>
        shift.planSnapshot && shift.date.slice(0, 7) !== shift.planSnapshot.date.slice(0, 7),
    ).length;
  const removedSet = new Set(removed);
  const remaining = state.shifts.filter((shift) => !removedSet.has(shift));
  const salaryHistory = Object.fromEntries(
    Object.entries(state.salaryHistory || {}).filter(([period]) => !selected.has(period)),
  );
  const rewards = Object.keys(state.salaryHistory || {}).filter((period) =>
    selected.has(period),
  ).length;
  const adjacentNights = removed.filter((shift) => {
    if (shift.type !== 'night') return false;
    const startPeriod = shift.date.slice(0, 7);
    if (!selected.has(startPeriod)) return true;
    const following = nextPeriod(shift.date);
    return (
      following !== startPeriod &&
      !selected.has(following) &&
      nightMonthHours(shift, following).hours > 0
    );
  }).length;
  return {
    remaining,
    salaryHistory,
    removed: removed.length,
    rewards,
    adjacentNights,
    linkedActuals,
  };
}
