import { shiftHours } from './model.js?v=1.0.110';
export const PAYSLIP_FIELDS = [
  ['gross', 'Hrubý plat'],
  ['net', 'Čistý plat'],
  ['overtimeWages', 'Tarifní část přesčasu'],
  ['overtimePremium', 'Příplatek za přesčas'],
  ['weekendPremium', 'Víkendy'],
  ['nightPremium', 'Noční'],
  ['holidayPremium', 'Svátek'],
  ['vacationPay', 'Dovolená'],
  ['doctorPay', 'Lékař'],
  ['recoveryPay', 'Regenerace'],
  ['indispositionPay', 'Indispoziční volno'],
  ['sicknessPay', 'Nemoc'],
  ['personalPay', 'Osobní příplatek'],
  ['riskPay', 'Rizikový příplatek'],
  ['bonus', 'Odměny'],
  ['social', 'Sociální pojištění'],
  ['health', 'Zdravotní pojištění'],
  ['tax', 'Daň'],
  ['regularWorked','Odpracováno bez přesčasů','h'], ['ot25','Přesčas 25 %','h'], ['ot50','Přesčas 50 %','h'],
  ['vacation','Dovolená','h'], ['otherHours','Náhrady','h'], ['otherPay','Náhrady celkem'],
  ['averageHourly','Průměr pro dovolenou','Kč/h'], ['sicknessAverage','Průměr pro nemoc','Kč/den'],
  ['tariff','Měsíční tarif'], ['paidTariff','Vyplacený tarif'], ['taxable','Základ daně před zaokrouhlením'],
  ['untaxedAllowances','Nedaněno'], ['pension','Penzijní srážka'], ['savings','Spoření'],
  ['housing','Bydlení a doprava'], ['maintenance','Údržba'], ['insurance','PPoj + ZPoj'],
];
export function cleanShift(shift) {
  const result = structuredClone(shift);
  delete result.planSnapshot;
  delete result.actualRecorded;
  delete result.actualRecordedAt;
  return result;
}
export function plannedShifts(shifts) {
  return shifts.flatMap((shift) =>
    shift.actualRecorded
      ? shift.planSnapshot
        ? [cleanShift(shift.planSnapshot)]
        : []
      : [cleanShift(shift)],
  );
}
export function saveShiftEvidence(existing, draft, mode) {
  const cleaned = cleanShift(draft);
  if (mode === 'actual')
    return {
      ...cleaned,
      actualRecorded: true,
      actualRecordedAt: new Date().toISOString(),
      planSnapshot: existing?.actualRecorded
        ? structuredClone(existing.planSnapshot)
        : existing
          ? cleanShift(existing)
          : null,
    };
  if (existing?.actualRecorded) return { ...structuredClone(existing), planSnapshot: cleaned };
  return cleaned;
}
export function comparePayslip(calculation, payslip = {}) {
  const c = calculation;
  const ot = rate => c.overtimeBreakdown?.reduce((n,g)=>n+(g.rate===rate?g.hours:0),0);
  const estimates = {...c, paidTariff:c.base-c.baseReduction, regularWorked:c.worked-c.overtime,
    ot25:ot(25), ot50:ot(50), otherHours:c.doctor+c.recovery+c.indisposition,
    otherPay:c.doctorPay+c.recoveryPay+c.indispositionPay};
  return PAYSLIP_FIELDS.map(([key, label, unit='Kč']) => {
    const value = payslip[key],
      actual = value === null || value === undefined || value === '' ? null : Number(value),
      estimate = Number.isFinite(estimates[key]) ? Math.round(estimates[key]*100)/100 : null;
    return {
      key,
      label,
      unit, estimate,
      actual: Number.isFinite(actual) ? actual : null,
      difference:
        estimate !== null && actual !== null && Number.isFinite(actual)
          ? Math.round((actual - estimate) * 100) / 100
          : null,
    };
  });
}
export function backupDue(state, now = Date.now()) {
  if (
    !state.shifts.length &&
    !Object.keys(state.settingsHistory || {}).length &&
    !Object.keys(state.closedMonths || {}).length
  )
    return false;
  if (Number(state.backupReminderSnoozedUntil) > now) return false;
  const last = Date.parse(state.lastBackupAt || '');
  return !Number.isFinite(last) || now - last >= 14 * 86400000;
}
export function evidenceSummary(shifts) {
  shifts = shifts.filter((s) => s.type !== 'shiftOff');
  return {
    recorded: shifts.filter((s) => s.actualRecorded).length,
    total: shifts.length,
    plannedHours: plannedShifts(shifts).reduce((n, s) => n + shiftHours(s), 0),
  };
}
export function mergePlannedShifts(existing, nextPlans) {
  const actual = existing.filter((s) => s.actualRecorded),
    used = new Set(),
    result = [];
  for (const plan of nextPlans) {
    const match =
      actual.find((s) => !used.has(s.id) && s.id === plan.id) ||
      actual.find(
        (s) =>
          !used.has(s.id) &&
          !s.standaloneOvertime &&
          (s.planSnapshot
            ? Boolean(plan.excelSource) &&
              s.planSnapshot.date === plan.date &&
              s.planSnapshot.excelSource === plan.excelSource &&
              s.planSnapshot.excelPerson === plan.excelPerson
            : s.date === plan.date),
      );
    if (match) {
      used.add(match.id);
      result.push({
        ...structuredClone(match),
        planSnapshot: { ...cleanShift(plan), id: match.id },
      });
    } else result.push(cleanShift(plan));
  }
  for (const item of actual)
    if (!used.has(item.id)) result.push({ ...structuredClone(item), planSnapshot: null });
  return result;
}
