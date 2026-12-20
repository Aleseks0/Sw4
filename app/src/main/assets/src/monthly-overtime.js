import { suggestOvertime, planningProblems, validPlannerDate } from './planner-tools.js?v=1.0.110';
import { availabilityConflicts } from './availability.js?v=1.0.110';
import { explainOvertime } from './planning.js?v=1.0.110';

const cancelled = () => {
  const error = new Error('Vyhledávání bylo zastaveno.');
  error.name = 'AbortError';
  return error;
};
const checkSignal = (signal) => {
  if (signal?.aborted) throw cancelled();
};
const yieldDefault = () => new Promise((resolve) => setTimeout(resolve, 0));
export function overtimeMonthDates(period) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period || '') || !validPlannerDate(period + '-01'))
    throw Error('Vyberte platný měsíc.');
  const last = new Date(period + '-01T12:00:00');
  last.setMonth(last.getMonth() + 1);
  last.setDate(0);
  return Array.from(
    { length: last.getDate() },
    (_, i) => period + '-' + String(i + 1).padStart(2, '0'),
  );
}
export function overtimeRecommendationSignature(state) {
  return JSON.stringify([
    state.shifts,
    state.settings,
    state.personalAvailability || [],
    Object.keys(state.closedMonths || {}).sort(),
  ]);
}
export function groupOvertimeStarts(offers) {
  const groups = [];
  for (const offer of [...offers].sort((a, b) => a.draft.start.localeCompare(b.draft.start))) {
    const previous = groups.at(-1),
      [h, m] = offer.draft.start.split(':').map(Number),
      minute = h * 60 + m;
    if (previous && previous.rate === offer.rate && minute === previous.lastMinute + 30) {
      previous.to = offer.draft.start;
      previous.lastMinute = minute;
      previous.offers.push(offer);
    } else
      groups.push({
        from: offer.draft.start,
        to: offer.draft.start,
        rate: offer.rate,
        lastMinute: minute,
        offers: [offer],
      });
  }
  return groups;
}
export function recheckOvertimeOffer(state, offer) {
  const draft = offer?.draft;
  if (
    !draft ||
    !validPlannerDate(draft.date) ||
    !/^([01]\d|2[0-3]):[0-5]\d$/.test(draft.start) ||
    !(draft.length > 0 && draft.length <= 12)
  )
    throw Error('Návrh již není platný. Vyhledejte možnosti znovu.');
  if (state.closedMonths?.[draft.date.slice(0, 7)]) throw Error('Měsíc je uzavřený.');
  if (availabilityConflicts(draft, state.personalAvailability).length)
    throw Error('Tento čas zasahuje do osobního omezení. Vyhledejte možnosti znovu.');
  const problems = planningProblems(state, state.shifts.concat(draft));
  if (problems.length) throw Error(problems.join(' '));
  return {
    ...offer,
    rate: explainOvertime(draft, state.shifts.concat(draft), state.settings).rate,
  };
}
export async function recommendOvertimeMonth(
  state,
  period,
  hours,
  { signal, onProgress = () => {}, yieldTask = yieldDefault } = {},
) {
  const dates = overtimeMonthDates(period);
  if (
    !Number.isFinite(hours) ||
    hours <= 0 ||
    hours > 12 ||
    Math.abs(hours * 60 - Math.round(hours * 60)) > 1e-7
  )
    throw Error('Zadejte délku od jedné minuty do 12 hodin.');
  if (state.closedMonths?.[period]) throw Error('Měsíc je uzavřený.');
  // The scan is a single read-only snapshot. A result never silently combines
  // different versions of the plan while it yields between calendar days.
  const snapshot = {
    shifts: structuredClone(state.shifts || []),
    settings: structuredClone(state.settings || {}),
    closedMonths: Object.fromEntries(
      Object.keys(state.closedMonths || {}).map((key) => [key, true]),
    ),
    personalAvailability: structuredClone(state.personalAvailability || []),
  };
  const signature = overtimeRecommendationSignature(state),
    days = [];
  let offerCount = 0;
  for (const [index, date] of dates.entries()) {
    checkSignal(signal);
    await yieldTask();
    checkSignal(signal);
    const offers = suggestOvertime(snapshot, date, hours).filter((offer) => {
      // A spring clock jump has no 02:00/02:30 local start; do not offer a
      // normalized timestamp under a clock label that does not exist that day.
      const start = new Date(offer.draft.date + 'T' + offer.draft.start + ':00');
      return start.toTimeString().slice(0, 5) === offer.draft.start;
    });
    checkSignal(signal);
    if (offers.length) {
      days.push({ date, offers, groups: groupOvertimeStarts(offers) });
      offerCount += offers.length;
    }
    onProgress({
      completed: index + 1,
      total: dates.length,
      date,
      availableDays: days.length,
      offerCount,
    });
  }
  return { period, hours, days, offerCount, signature };
}
