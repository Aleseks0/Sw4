import { validDate } from './workflow.js?v=1.0.110';
import { plannedRequestGroups } from './request-groups.js?v=1.0.110';
export const REQUEST_STATUSES = {
  draft: 'K přípravě',
  prepared: 'Připravená',
  sent: 'Odeslaná',
  approved: 'Schválená',
  rejected: 'Zamítnutá',
};
export const requestIdentity = (r) =>
  JSON.stringify([r.kind, r.from, r.to, r.count, r.hours, [...r.ids].sort()]);
export function normalizeRequestStatuses(value) {
  const out = [];
  for (const item of Array.isArray(value) ? value.slice(0, 1000) : []) {
    const r = item?.request;
    if (
      !r ||
      !['vacation', 'compensatory', 'recovery'].includes(r.kind) ||
      !validDate(r.from) ||
      !validDate(r.to) ||
      r.to < r.from ||
      !Number.isFinite(r.hours) ||
      r.hours < 0 ||
      !Number.isInteger(r.count) ||
      r.count < 1 ||
      !Array.isArray(r.ids) ||
      r.ids.length > 366 ||
      r.ids.some((id) => typeof id !== 'string' || id.length > 200) ||
      !Object.hasOwn(REQUEST_STATUSES, item.status) ||
      !Number.isFinite(Date.parse(item.updatedAt))
    )
      continue;
    const request = {
        kind: r.kind,
        from: r.from,
        to: r.to,
        count: r.count,
        hours: r.hours,
        ids: [...r.ids],
      },
      key = requestIdentity(request);
    if (out.some((x) => x.key === key)) continue;
    out.push({
      key,
      request,
      status: item.status,
      updatedAt: item.updatedAt,
      note: String(item.note || '').slice(0, 500),
    });
  }
  return out;
}
export function requestWorkflowRows(state, period) {
  const saved = normalizeRequestStatuses(state.requestStatuses),
    groups = plannedRequestGroups(state.shifts),
    keys = new Set(groups.map(requestIdentity));
  const rows = groups.map((request) => {
    const key = requestIdentity(request),
      stored = saved.find((s) => s.key === key);
    return {
      key,
      request,
      status: stored?.status || 'draft',
      updatedAt: stored?.updatedAt || '',
      note: stored?.note || '',
      changed: false,
    };
  });
  for (const stored of saved) if (!keys.has(stored.key)) rows.push({ ...stored, changed: true });
  return rows
    .filter((row) => !period || row.request.from.startsWith(period))
    .sort((a, b) => b.request.from.localeCompare(a.request.from));
}
export function setRequestStatus(
  state,
  request,
  status,
  note = '',
  now = new Date().toISOString(),
) {
  if (!Object.hasOwn(REQUEST_STATUSES, status)) throw Error('Vyberte platný stav žádosti.');
  const key = requestIdentity(request);
  if (
    !plannedRequestGroups(state.shifts).some((r) => requestIdentity(r) === key) &&
    !normalizeRequestStatuses(state.requestStatuses).some((r) => r.key === key)
  )
    throw Error('Plán se změnil. Otevřete přehled žádostí znovu.');
  const entry = normalizeRequestStatuses([{ request, status, note, updatedAt: now }])[0];
  if (!entry) throw Error('Žádost nemá platné údaje.');
  const previous = normalizeRequestStatuses(state.requestStatuses).filter((r) => r.key !== key);
  if (previous.length >= 1000) throw Error('Evidence již obsahuje 1000 žádostí.');
  return [...previous, entry];
}
