import {
  shiftTimeBounds,
  customBreak,
  unpaidBreakHours,
  manualSpanHours,
  anchoredStart,
  clockAfter,
  measuredStandaloneBounds,
} from './shift-time.js?v=1.0.110';
import { holidayName, localIso } from './data.js?v=1.0.110';
import { tariffFor, stepForPractice, practiceYearsForPeriod } from './tariffs.js?v=1.0.110';

export const DEFAULT_SETTINGS = {
  tariffTable: 1,
  grade: 1,
  step: 1,
  creditedYears: 0,
  practiceAnniversaryMonth: 1,
  practiceReferencePeriod: localIso().slice(0, 7),
  tariff: 14760,
  manualTariff: 14760,
  tariffAuto: true,
  employment: 100,
  dailyHours: 8,
  personal: 0,
  risk: 0,
  other: 0,
  allowances: [],
  averageHourly: 180,
  sicknessAverage: 0,
  sicknessAveragePerShift: true,
  weekendRate: 25,
  nightRate: 10,
  taxCredit: true,
  disability: 0,
  children: 0,
  cycleStart: '',
  shiftPattern: 'manual',
  defaultShiftStart: '06:30',
  defaultNightStart: '18:30',
  defaultShiftHours: 8,
  defaultBreakMinutes: 30,
  defaultBreakCount: 1,
  restWeekStart: 1,
};
export const DEFAULT_STATE = {
  version: 2,
  requestStatuses: [],
  userProfile: null,
  personalAvailability: [],
  documentAttachments: [],
  activeShiftTimer: null,
  balancingPeriod: null,
  overtimeGoals: {},
  onboardingCompleted: false,
  quickGuideSeen: false,
  isPrague6Officer: null,
  settingsBaseline: null,
  settingsHistory: {},
  closedMonths: {},
  shiftTemplates: [],
  compensatoryLinks: [],
  compensatoryDueDates: {},
  shifts: [],
  settings: { ...DEFAULT_SETTINGS },
  salaryHistory: {},
  vacationTotal: 200,
  recoveryTotal: 5,
  recoveryByYear: {},
};
export const wageRound = (n) => Math.ceil(Math.round((Number(n) || 0) * 1000000) / 1000000);
export const round = (n) => Math.round((Number(n) || 0) * 100) / 100;
export function parseTime(value) {
  const [h, m] = String(value || '0:0')
    .split(':')
    .map(Number);
  return h + m / 60;
}
export function formatTime(hours) {
  let minutes = Math.round(hours * 60);
  minutes = ((minutes % 1440) + 1440) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
}
export function plannedHours(shift) {
  if (shift.type === 'shiftOff') return 0;
  if (
    shift.standaloneOvertime ||
    (shift.note === 'Samostatný přesčas' && Number(shift.overtime) === Number(shift.length))
  )
    return 0;
  const selected = Math.max(0, Number(shift.length) || 8);
  if (!shift.manualEnd) return selected;
  const elapsed = manualSpanHours(shift);
  const pause = unpaidBreakHours(
    shift,
    ['vacation', 'doctor', 'recovery', 'indisposition', 'shiftOff'].includes(shift.type)
      ? 0
      : elapsed >= 11.5
        ? 1.5
        : 0.5,
  );
  return round(Math.min(selected, Math.max(0, elapsed - pause)));
}
export function manualOvertime(shift) {
  if (shift.type && !['daily', 'night'].includes(shift.type)) return 0;
  const added = Math.max(0, Number(shift.extraOvertime) || 0);
  if (!shift.manualEnd) return added;
  const elapsed = manualSpanHours(shift);
  const paid = Math.max(0, elapsed - unpaidBreakHours(shift, elapsed >= 11.5 ? 1.5 : 0.5));
  return round(Math.max(0, paid - (Number(shift.length) || 8)) + added);
}
export function shiftHours(shift) {
  if (shift.type === 'shiftOff') return 0;
  if (shift.type === 'indisposition') return plannedHours(shift);
  const measured = measuredStandaloneBounds(shift);
  if (measured) {
    const elapsed = (measured.end - measured.start) / 3600000;
    return round(Math.max(0, elapsed - unpaidBreakHours(shift, elapsed >= 11.5 ? 1.5 : 0.5)));
  }
  if (shift.type === 'doctor') return plannedHours(shift);
  return round(
    plannedHours(shift) + manualOvertime(shift) + Math.max(0, Number(shift.overtime) || 0),
  );
}
export function paidLeaveHours(shift) {
  if (shift.type === 'vacation') return { vacation: shiftHours(shift), doctor: 0 };
  if (shift.type === 'doctor') return { vacation: 0, doctor: shiftHours(shift) };
  if (!['daily', 'night'].includes(shift.type) || shift.wholeOvertime)
    return { vacation: 0, doctor: 0 };
  const planned = plannedHours(shift),
    doctor = round(Math.min(planned, Math.max(0, Number(shift.doctorHours) || 0)));
  return {
    vacation: round(Math.min(planned - doctor, Math.max(0, Number(shift.vacationHours) || 0))),
    doctor,
  };
}
export function overtimeHours(shift) {
  if (['doctor', 'recovery', 'indisposition', 'shiftOff'].includes(shift.type)) return 0;
  if (shift.standaloneOvertime) return shiftHours(shift);
  if (shift.wholeOvertime && ['daily', 'night'].includes(shift.type)) return shiftHours(shift);
  return round(manualOvertime(shift) + Math.max(0, Number(shift.overtime) || 0));
}
export function shiftBounds(shift) {
  if (shift.type === 'shiftOff') return null;
  const total = shiftHours(shift),
    paid = ['daily', 'night'].includes(shift.type)
      ? total
      : Math.max(0, total - overtimeHours(shift));
  return shiftTimeBounds(shift, paid);
}
export function shiftEnd(shift) {
  // Drafts and templates can ask for a clock time before a date is selected.
  const bounds = shiftBounds(shift.date ? shift : { ...shift, date: '2000-01-15' });
  if (bounds)
    return `${String(bounds.end.getHours()).padStart(2, '0')}:${String(bounds.end.getMinutes()).padStart(2, '0')}`;
  return shift.manualEnd || '';
}
export function shiftMinuteTimeline(shift) {
  const bounds = shiftBounds(shift);
  if (!bounds) return null;
  const requestedPaidMinutes = Math.max(
      0,
      customBreak(shift) || anchoredStart(shift)
        ? Math.round(shiftHours(shift) * 60)
        : shiftHours(shift) * 60,
    ),
    spanMinutes = (bounds.end - bounds.start) / 60000;
  // Preserve declared paid-hour credit even if a DST boundary or legacy data
  // leaves fewer physical minutes. Premiums still use only the actual span.
  const paidMinutes = Math.min(requestedPaidMinutes, spanMinutes),
    pauseMinutes = Math.max(0, spanMinutes - paidMinutes);
  const standardNight =
    shift.type === 'night' &&
    (shift.start || '18:30') === '18:30' &&
    Number(shift.length) === 11 &&
    pauseMinutes >= 90;
  // Generated fixed 11h/90min night duties retain the legacy month-allocation
  // convention until an actual break position is entered. The marker does not
  // assert physical positions for the two separate breaks.
  let pauseStart = Math.max(
    0,
    Math.min(
      paidMinutes,
      standardNight &&
        (!customBreak(shift) ||
          (shift.cycleBreakConvention === true &&
            Number(shift.breakMinutes) === 90 &&
            shift.breakPaid !== true))
        ? 300
        : Math.floor(paidMinutes / 2),
    ),
  );
  if (customBreak(shift) && shift.breakStart && pauseMinutes) {
    const at = clockAfter(bounds.start, shift.breakStart, true);
    if (Number.isFinite(+at))
      pauseStart = Math.max(0, Math.min(spanMinutes - pauseMinutes, (at - bounds.start) / 60000));
  }
  return {
    ...bounds,
    spanMinutes,
    requestedPaidMinutes,
    paidMinutes,
    pauseMinutes,
    pauseStart,
    creditScale: paidMinutes ? requestedPaidMinutes / paidMinutes : 0,
    overflowMinutes: Math.max(0, requestedPaidMinutes - spanMinutes),
  };
}
function minuteSummary(shift, period) {
  const timing = shiftMinuteTimeline(shift),
    zero = { hours: 0, regular: 0, overtime: 0, weekend: 0, night: 0, holiday: 0 };
  if (!timing || !timing.requestedPaidMinutes) return zero;
  const { start, spanMinutes, requestedPaidMinutes, pauseStart, pauseMinutes, creditScale } =
    timing;
  const regularLimit = Math.min(
      requestedPaidMinutes,
      Math.max(0, (shift.wholeOvertime ? 0 : plannedHours(shift)) * 60),
    ),
    groups = new Map();
  let credited = 0, lastDate, isHoliday;
  for (let i = 0; i < spanMinutes; i++) {
    const segmentEnd = Math.min(i + 1, spanMinutes),
      pauseOverlap = Math.max(
        0,
        Math.min(segmentEnd, pauseStart + pauseMinutes) - Math.max(i, pauseStart),
      ),
      workedMinutes = segmentEnd - i - pauseOverlap;
    if (workedMinutes <= 0) continue;
    const nextCredit = Math.min(requestedPaidMinutes, credited + workedMinutes * creditScale),
      regular = Math.max(0, Math.min(regularLimit, nextCredit) - Math.min(regularLimit, credited)),
      credit = nextCredit - credited;
    const cursor = new Date(+start + i * 60000),
      key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`,
      group = groups.get(key) || { regular: 0, overtime: 0, weekend: 0, night: 0, holiday: 0 };
    group.regular += regular;
    group.overtime += credit - regular;
    const day = cursor.getDay(),
      hour = cursor.getHours();
    if (lastDate !== cursor.getDate()) {
      lastDate = cursor.getDate();
      isHoliday = holidayName(localIso(cursor));
    }
    if (isHoliday) group.holiday += workedMinutes;
    if (day === 0 || day === 6) group.weekend += workedMinutes;
    if (hour >= 22 || hour < 6) group.night += workedMinutes;
    groups.set(key, group);
    credited = nextCredit;
  }
  // Round month partitions with a remainder in the last month so paid credit
  // and regular/OT totals cannot silently disappear through fractional DST allocation.
  const keys = [...groups.keys()];
  let regularAssigned = 0,
    overtimeAssigned = 0;
  for (const [index, key] of keys.entries()) {
    const group = groups.get(key),
      last = index === keys.length - 1;
    const regular = last ? round(regularLimit / 60 - regularAssigned) : round(group.regular / 60),
      overtime = last
        ? round((requestedPaidMinutes - regularLimit) / 60 - overtimeAssigned)
        : round(group.overtime / 60);
    regularAssigned = round(regularAssigned + regular);
    overtimeAssigned = round(overtimeAssigned + overtime);
    groups.set(key, {
      hours: round(regular + overtime),
      regular,
      overtime,
      weekend: round(group.weekend / 60),
      holiday: round(group.holiday / 60),
      night: round(group.night / 60),
    });
  }
  if (period) return groups.get(period) || zero;
  return {
    hours: round(requestedPaidMinutes / 60),
    regular: round(regularLimit / 60),
    overtime: round((requestedPaidMinutes - regularLimit) / 60),
    weekend: round([...groups.values()].reduce((n, g) => n + g.weekend, 0)),
    holiday: round([...groups.values()].reduce((n,g)=>n+g.holiday,0)),
    night: round([...groups.values()].reduce((n, g) => n + g.night, 0)),
  };
}
function nightMinuteSummary(shift, period) {
  return minuteSummary(shift, period);
}
export function nightMonthHours(shift, period) {
  return nightMinuteSummary(shift, period);
}
export function shiftsForCalendarDay(shifts, date) {
  const previous = new Date(`${date}T12:00:00`);
  previous.setDate(previous.getDate() - 1);
  const prior = localIso(previous),
    month = date.slice(0, 7);
  return shifts
    .filter(
      (s) =>
        s.date === date ||
        (s.type === 'night' &&
          s.date === prior &&
          s.date.slice(0, 7) !== month &&
          nightMonthHours(s, month).hours > 0),
    )
    .sort(
      (a, b) =>
        (a.date === date ? 1 : 0) - (b.date === date ? 1 : 0) ||
        (a.start || '').localeCompare(b.start || ''),
    );
}
export function fundForMonth(period, settings) {
  const [y, m] = period.split('-').map(Number);
  let weekdays = 0,
    holidays = 0;
  const days = new Date(y, m, 0).getDate();
  for (let day = 1; day <= days; day++) {
    const d = new Date(y, m - 1, day),
      dow = d.getDay();
    if (dow > 0 && dow < 6) {
      weekdays++;
      if (holidayName(localIso(d))) holidays++;
    }
  }
  return {
    weekdays,
    holidays,
    total: round(
      (weekdays * (Number(settings.dailyHours) || 8) * (Number(settings.employment) || 100)) / 100,
    ),
  };
}
export function premiumHours(shift, period) {
  if (!['daily', 'night'].includes(shift.type)) return { weekend: 0, night: 0 };
  const totalPaid = shiftHours(shift),
    leave = paidLeaveHours(shift),
    worked = Math.max(
      0,
      totalPaid - leave.vacation - leave.doctor - (Number(shift.compensatoryHours) || 0),
    );
  if (!worked) return { weekend: 0, night: 0 };
  if (shift.type === 'night') {
    const timed = nightMinuteSummary(shift, period),
      scale = worked / totalPaid;
    return { weekend: round(timed.weekend * scale), night: round(timed.night * scale) };
  }
  // Daily entries retain their existing payroll-month ownership; their
  // premium minutes nevertheless follow the same start/end as the calendar.
  const timed = minuteSummary(shift),
    scale = worked / totalPaid;
  return { weekend: round(timed.weekend * scale), night: round(timed.night * scale) };
}
export function overtimeParts(s, period, ot = overtimeHours(s)) {
    const fullOt = overtimeHours(s), parts = [];
    function addOvertime(hours, rate, leave) {
      if (hours > 0) parts.push({hours:round(hours), rate:leave ? null : Number(rate)||25});
    }
    const extra = manualOvertime(s),
      addedOvertime = Math.max(0, Number(s.extraOvertime) || 0),
      automaticOvertime = Math.max(0, extra - addedOvertime),
      overtimeShare = fullOt ? ot / fullOt : 0;
      if (
        s.overtimeAutoRate &&
        Array.isArray(s.overtimeRuleParts) &&
        (s.standaloneOvertime || s.wholeOvertime)
      ) {
        for (const part of s.overtimeRuleParts) {
          if (period && s.type === 'night' && part.period !== period) continue;
          addOvertime(part.hours, part.rate, part.asLeave);
        }
      } else if ((s.wholeOvertime || s.standaloneOvertime) && ['daily', 'night'].includes(s.type))
        addOvertime(ot, s.overtimeRate, s.overtimeAsLeave);
      else {
        addOvertime((Number(s.overtime) || 0) * overtimeShare, s.overtimeRate, s.overtimeAsLeave);
        addOvertime(
          automaticOvertime * overtimeShare,
          s.manualOvertimeRate || 25,
          s.manualOvertimeAsLeave,
        );
        addOvertime(addedOvertime * overtimeShare, s.extraOvertimeRate, s.extraAsLeave);
      }
    return parts;
}
export function calculate(shifts, settings, period, options = {}) {
  settings = { ...settings };
  for (const key of ['averageHourly', 'sicknessAverage']) {
    if (
      options[key] !== undefined &&
      options[key] !== null &&
      Number.isFinite(Number(options[key])) &&
      Number(options[key]) >= 0
    )
      settings[key] = Number(options[key]);
  }
  const fund = fundForMonth(period, settings),
    hourly = Number(settings.averageHourly) || 0,
    overtimeGroups = new Map();
  let hours = 0,
    overtime = 0,
    regular = 0,
    worked = 0,
    vacation = 0,
    recovery = 0,
    compensatory = 0,
    indisposition = 0,
    shiftOffHours = 0,
    sickness = 0,
    doctor = 0,
    holiday = 0,
    holidayPremium = 0,
    weekendHours = 0,
    nightHours = 0;
  const addOvertime = (hours, rate, asLeave) => {
    const amount = round(Math.max(0, Number(hours) || 0));
    if (!amount) return;
    const key = asLeave ? 'leave' : String(Number(rate) || 25),
      group = overtimeGroups.get(key) || { rate: asLeave ? null : Number(rate) || 25, hours: 0 };
    group.hours = round(group.hours + amount);
    overtimeGroups.set(key, group);
  };
  for (const s of shifts) {
    const fullTotal = shiftHours(s),
      fullOt = overtimeHours(s),
      fullBase = Math.max(0, fullTotal - fullOt),
      monthly = s.type === 'night' ? nightMonthHours(s, period) : null;
    const total = monthly?.hours ?? fullTotal,
      ot = monthly?.overtime ?? fullOt,
      base = monthly?.regular ?? fullBase;
    const leaveAll = paidLeaveHours(s),
      baseShare = fullBase ? base / fullBase : 0,
      leave = {
        vacation: round(leaveAll.vacation * baseShare),
        doctor: round(leaveAll.doctor * baseShare),
      };
    const compensatoryHours = round((Number(s.compensatoryHours) || 0) * baseShare);
    hours += total;
    overtime += ot;
    regular += base;
    vacation += leave.vacation;
    doctor += leave.doctor;
    if (s.type === 'indisposition') indisposition += total;
    else if (s.type === 'shiftOff') shiftOffHours += Math.max(0, Number(s.length) || 0);
    else if (s.type === 'recovery') recovery += total;
    else if (s.type === 'compensatory') compensatory += total;
    else if (s.type === 'sickness') sickness += total;
    else if (s.type === 'holidayPaid') holiday += total;
    else if (['daily', 'night'].includes(s.type))
      worked += Math.max(0, total - leave.vacation - leave.doctor - compensatoryHours);
    if (!['doctor', 'recovery', 'indisposition', 'shiftOff'].includes(s.type)) {
      for (const part of overtimeParts(s, period, ot)) addOvertime(part.hours,part.rate,part.rate===null);
      if (options.mpPrague && ['daily','night'].includes(s.type) && !(s.holidayWorked && Number(s.holidayHours)>0)) {
        const eligible = Math.max(0, fullTotal-leaveAll.vacation-leaveAll.doctor-(Number(s.compensatoryHours)||0));
        holidayPremium += hourly * (monthly || minuteSummary(s)).holiday * (fullTotal ? eligible/fullTotal : 0);
      } else if (s.holidayWorked) {
        const eligible = Math.max(0, total - leave.vacation - leave.doctor - compensatoryHours);
        holidayPremium +=
          hourly *
          Math.min(
            eligible,
            Math.max(
              0,
              (Number(s.holidayHours) || fullTotal) * (fullTotal ? total / fullTotal : 0),
            ),
          );
      }
    }
    const timed = premiumHours(s, period);
    weekendHours += timed.weekend;
    nightHours += timed.night;
  }
  hours = round(hours);
  overtime = round(overtime);
  regular = round(regular);
  weekendHours = round(weekendHours);
  nightHours = round(nightHours);
  const year = Number(period.slice(0, 4)),
    table = Number(settings.tariffTable) || 1,
    practiceYears = practiceYearsForPeriod(settings, period),
    step = settings.tariffAuto ? stepForPractice(practiceYears, table) : Number(settings.step),
    tariff = settings.tariffAuto
      ? (tariffFor(period, settings.grade, step, table) ??
        Number(settings.manualTariff ?? settings.tariff))
      : Number(settings.tariff);
  const base = wageRound(((tariff || 0) * (Number(settings.employment) || 100)) / 100);
  const overtimeHourly = fund.total ? base / fund.total : 0;
  const overtimeBreakdown = [...overtimeGroups.values()]
    .sort((a, b) => (a.rate ?? Infinity) - (b.rate ?? Infinity))
    .map((group) => ({
      ...group,
      wages: group.rate === null ? 0 : wageRound(group.hours * overtimeHourly),
      premium: group.rate === null ? 0 : wageRound((group.hours * hourly * group.rate) / 100),
    }));
  const overtimeWages = wageRound(overtimeBreakdown.reduce((sum, group) => sum + group.wages, 0)),
    overtimePremium = wageRound(overtimeBreakdown.reduce((sum, group) => sum + group.premium, 0));
  holidayPremium = wageRound(holidayPremium);
  const weekendPremium = wageRound(
      (hourly * weekendHours * (Number(settings.weekendRate) || 25)) / 100,
    ),
    nightRate = options.mpPrague ? 20 : Number(settings.nightRate) || 10,
    nightPremium = wageRound((hourly * nightHours * nightRate) / 100),
    premiums = wageRound(overtimePremium + holidayPremium + weekendPremium + nightPremium);
  const baseReduction = options.mpPrague && fund.total ? base-wageRound(base*Math.max(0,1-(sickness+doctor+vacation+recovery+indisposition)/fund.total)) : fund.total
      ? Math.min(
          base,
          wageRound(
            ((sickness + doctor + vacation + recovery + indisposition) / fund.total) * base,
          ),
        )
      : 0,
    sicknessPay = wageRound((sickness / 8) * (Number(settings.sicknessAverage) || 0)),
    doctorPay = wageRound(doctor * hourly),
    vacationPay = wageRound(vacation * hourly),
    recoveryPay = wageRound(recovery * hourly),
    indispositionPay = wageRound(indisposition * hourly),
    bonus = wageRound(Math.max(0, Number(options.bonus) || 0));
  const customAllowances = wageRound(
    (Array.isArray(settings.allowances) ? settings.allowances : []).reduce(
      (sum, item) => sum + wageRound(Math.max(0, Number(item.amount) || 0)),
      0,
    ),
  );
  const untaxedAllowances = wageRound(
    (settings.allowances || [])
      .filter((item) => item.taxed === false)
      .reduce((sum, item) => sum + wageRound(Math.max(0, Number(item.amount) || 0)), 0),
  );
  const absenceHours = round(sickness + doctor + vacation + recovery + indisposition),
    absenceRatio = fund.total ? Math.min(1, absenceHours / fund.total) : 0,
    allowanceFactor =
      1 -
      absenceRatio +
      (fund.total
        ? overtimeBreakdown
            .filter((group) => group.rate !== null)
            .reduce((sum, group) => sum + group.hours, 0) / fund.total
        : 0),
    allowancePay = amount => {
      const monthly = Math.max(0,Number(amount)||0);
      if (!options.mpPrague || !fund.total) return wageRound(monthly*allowanceFactor);
      // The regular component and each paid overtime rate round independently.
      return overtimeBreakdown.reduce((sum, group) => group.rate === null ? sum :
        sum + wageRound(monthly * group.hours / fund.total), wageRound(monthly * (1-absenceRatio)));
    },
    personalPay = allowancePay(settings.personal),
    riskPay = allowancePay(settings.risk);
  const gross = wageRound(
    base -
      baseReduction +
      sicknessPay +
      doctorPay +
      vacationPay +
      recoveryPay +
      indispositionPay +
      personalPay +
      riskPay +
      (Number(settings.other) || 0) +
      customAllowances +
      overtimeWages +
      premiums +
      bonus,
  );
  const taxable = Math.max(0,gross-untaxedAllowances),
    social = wageRound(taxable * 0.071),
    health = wageRound(taxable * 0.045),
    taxBase = Math.ceil(Math.max(0, gross - untaxedAllowances) / 100) * 100,
    taxBeforeCredit = wageRound(taxBase * 0.15),
    taxCredit = settings.taxCredit ? 2570 : 0;
  const children = Math.max(0, Math.min(20, Math.floor(Number(settings.children) || 0))),
    childTaxCredit =
      (children >= 1 ? 1267 : 0) + (children >= 2 ? 1860 : 0) + Math.max(0, children - 2) * 2320;
  const disabilityCredit = [1, 2].includes(Number(settings.disability))
    ? 210
    : Number(settings.disability) === 3
      ? 420
      : 0;
  const taxAfterPersonal = Math.max(0, taxBeforeCredit - taxCredit - disabilityCredit),
    tax = wageRound(Math.max(0, taxAfterPersonal - childTaxCredit)),
    monthlyBonusMinimum = year === 2025 ? 10400 : 11200;
  const childTaxBonus =
      gross - untaxedAllowances >= monthlyBonusMinimum
        ? wageRound(Math.max(0, childTaxCredit - taxAfterPersonal))
        : 0,
    net = wageRound(gross - social - health - tax + childTaxBonus);
  return {
    averageHourly: hourly,
    sicknessAverage: Number(settings.sicknessAverage) || 0,
    replacementHours: round(sickness + doctor + vacation + recovery + indisposition),
    hours,
    overtime,
    regular,
    indisposition: round(indisposition),
    indispositionPay,
    shiftOffHours: round(shiftOffHours),
    worked: round(worked),
    vacation: round(vacation),
    recovery: round(recovery),
    compensatory: round(compensatory),
    sickness: round(sickness),
    doctor: round(doctor),
    holiday: round(holiday),
    fund,
    remaining: round(Math.max(0, fund.total - regular)),
    excess: round(Math.max(0, regular - fund.total)),
    weekendHours,
    nightRate,
    nightHours,
    overtimeBreakdown,
    overtimeWages,
    overtimePremium,
    holidayPremium,
    weekendPremium,
    nightPremium,
    premiums,
    recoveryPay,
    customAllowances,
    untaxedAllowances,
    vacationPay,
    tariff,
    step,
    practiceYears,
    base,
    baseReduction: round(baseReduction),
    sicknessPay,
    doctorPay,
    bonus,
    gross,
    social,
    health,
    taxable,
    taxBase,
    taxBeforeCredit,
    taxCredit,
    disabilityCredit,
    personalPay,
    riskPay,
    absenceHours,
    childTaxCredit,
    childTaxBonus,
    tax,
    net,
  };
}
export function leaveSummary(state, year) {
  const annual = state.recoveryByYear?.[year];
  const recoveryTotal = Number.isSafeInteger(annual) && annual >= 0 ? annual : state.recoveryTotal ?? 5;
  const shifts = state.shifts.filter((s) => s.date.startsWith(`${year}-`));
  const now = localIso();
  let vacationUsed = 0,
    vacationPlanned = 0,
    recoveryUsed = 0,
    recoveryPlanned = 0,
    credit = 0,
    taken = 0,
    sicknessHours = 0,
    doctorHours = 0,
    indispositionHours = 0,
    shiftOffHours = 0;
  for (const s of shifts) {
    const past = s.date <= now,
      h = shiftHours(s),
      leave = paidLeaveHours(s);
    if (leave.vacation)
      past ? (vacationUsed += leave.vacation) : (vacationPlanned += leave.vacation);
    if (s.type === 'recovery') past ? recoveryUsed++ : recoveryPlanned++;
    if (s.type === 'sickness') sicknessHours += h;
    if (s.type === 'indisposition') indispositionHours += h;
    if (s.type === 'shiftOff') shiftOffHours += Math.max(0, Number(s.length) || 0);
    doctorHours += leave.doctor;
    if (!['doctor', 'recovery', 'indisposition', 'shiftOff'].includes(s.type)) {
      credit +=
        (s.wholeOvertime || s.standaloneOvertime) && ['daily', 'night'].includes(s.type)
          ? s.overtimeAsLeave
            ? overtimeHours(s)
            : 0
          : (s.extraAsLeave ? Math.max(0, Number(s.extraOvertime) || 0) : 0) +
            (s.overtimeAsLeave ? Number(s.overtime) || 0 : 0) +
            (s.manualOvertimeAsLeave
              ? Math.max(0, manualOvertime(s) - (Number(s.extraOvertime) || 0))
              : 0);
      taken += s.type === 'compensatory' ? h : Number(s.compensatoryHours) || 0;
    }
  }
  return {
    vacationUsed: round(vacationUsed),
    vacationPlanned: round(vacationPlanned),
    vacationLeft: round(Math.max(0, state.vacationTotal - vacationUsed - vacationPlanned)),
    recoveryUsed,
    recoveryPlanned,
    recoveryTotal,
    recoveryLeft: Math.max(0, recoveryTotal - recoveryUsed - recoveryPlanned),
    credit: round(credit),
    taken: round(taken),
    compLeft: round(credit - taken),
    sicknessHours: round(sicknessHours),
    doctorHours: round(doctorHours),
    indispositionHours: round(indispositionHours),
    shiftOffHours: round(shiftOffHours),
    shiftOffDays: new Set(shifts.filter((s) => s.type === 'shiftOff').map((s) => s.date)).size,
  };
}

export function cycleShift(date, settings) {
  if (!['2d2n4', '4d4'].includes(settings.shiftPattern)) return null;
  const validDate = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value || '')) return false;
    const stamp = Date.parse(value + 'T00:00:00Z');
    return Number.isFinite(stamp) && new Date(stamp).toISOString().slice(0, 10) === value;
  };
  if (!validDate(date) || !validDate(settings.cycleStart)) return null;
  // Calendar days, rather than elapsed local hours, keep a phase stable across
  // month/year boundaries and both daylight-saving transitions.
  const diff =
    (Date.parse(date + 'T00:00:00Z') - Date.parse(settings.cycleStart + 'T00:00:00Z')) / 86400000;
  const phase = ((Math.round(diff) % 8) + 8) % 8;
  if (phase >= 4) return null;
  const rotating = settings.shiftPattern === '2d2n4',
    type = rotating && phase >= 2 ? 'night' : 'daily';
  const clock = (value, fallback) =>
    /^([01]\d|2[0-3]):[0-5]\d$/.test(value || '') ? value : fallback;
  const configuredLength = Number(settings.defaultShiftHours),
    length = rotating
      ? 11
      : Number.isFinite(configuredLength) && configuredLength >= 0.25 && configuredLength <= 12
        ? configuredLength
        : 8;
  const minutes = Number(settings.defaultBreakMinutes),
    breakMinutes = rotating
      ? 90
      : Number.isFinite(minutes) && minutes >= 0 && minutes <= 180
        ? minutes
        : 30;
  const count = Number(settings.defaultBreakCount),
    breakCount = rotating ? 2 : Number.isInteger(count) && count >= 1 && count <= 4 ? count : 1;
  // The two rotating-duty breaks total 90 unpaid minutes. Their exact positions
  // are not inferred. A paid duration plus explicit total pause also avoids
  // manufacturing an overtime hour at the autumn clock change.
  return {
    date,
    type,
    length,
    start:
      type === 'night'
        ? clock(settings.defaultNightStart, '18:30')
        : clock(settings.defaultShiftStart, '06:30'),
    manualEnd: '',
    breakMinutes,
    breakPaid: false,
    breakCount,
    ...(rotating && type === 'night' ? { cycleBreakConvention: true } : {}),
  };
}
export function cycleMonthShifts(period, settings, existing = []) {
  const [y, m] = period.split('-').map(Number),
    result = [];
  for (let d = 1; d <= new Date(y, m, 0).getDate(); d++) {
    const date = `${period}-${String(d).padStart(2, '0')}`,
      shift = cycleShift(date, settings);
    if (shift && !existing.some((s) => s.date === date)) result.push(shift);
  }
  return result;
}
