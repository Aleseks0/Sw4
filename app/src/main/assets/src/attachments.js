import { shiftPeriods } from './periods.js?v=1.0.110';
import { validDate } from './workflow.js?v=1.0.110';
export const ATTACHMENT_LIMITS = Object.freeze({ file: 256 * 1024, total: 512 * 1024, count: 20 });
export const ATTACHMENT_MIMES = Object.freeze([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);
const cleanName = (value) =>
  String(value || 'priloha')
    .replace(/[\\/\u0000-\u001f\u007f]/g, '_')
    .trim()
    .slice(0, 120) || 'priloha';
function bytesFromBase64(text) {
  if (
    typeof text !== 'string' ||
    text.length > Math.ceil(ATTACHMENT_LIMITS.file / 3) * 4 ||
    !text.length ||
    text.length % 4 ||
    !/^[A-Za-z0-9+/]*={0,2}$/.test(text)
  )
    throw Error('Neplatný obsah přílohy.');
  const raw = atob(text),
    bytes = Uint8Array.from(raw, (c) => c.charCodeAt(0));
  if (!bytes.length || bytes.length > ATTACHMENT_LIMITS.file)
    throw Error('Příloha je příliš velká (nejvýše 256 kB).');
  return bytes;
}
export function attachmentMime(bytes) {
  if (bytes.length >= 5 && String.fromCharCode(...bytes.slice(0, 5)) === '%PDF-')
    return 'application/pdf';
  if (bytes.length >= 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255)
    return 'image/jpeg';
  if (bytes.length >= 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((n, i) => bytes[i] === n))
    return 'image/png';
  if (
    bytes.length >= 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === 'RIFF' &&
    String.fromCharCode(...bytes.slice(8, 12)) === 'WEBP'
  )
    return 'image/webp';
  return null;
}
export function normalizeAttachmentTarget(value) {
  if (
    value?.kind === 'shift' &&
    typeof value.shiftId === 'string' &&
    value.shiftId.length &&
    value.shiftId.length <= 200
  )
    return { kind: 'shift', shiftId: value.shiftId };
  if (
    value?.kind === 'request' &&
    validDate(value.date) &&
    typeof value.label === 'string' &&
    value.label.trim() &&
    value.label.length <= 120
  )
    return { kind: 'request', date: value.date, label: value.label.trim() };
  throw Error('Vyberte směnu nebo den a název žádosti.');
}
export function normalizeAttachments(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > ATTACHMENT_LIMITS.count)
    throw Error('Přílohy v záloze mají neplatný formát nebo překračují limit.');
  let size = 0;
  const ids = new Set();
  return value.map((item) => {
    if (
      !item ||
      typeof item.id !== 'string' ||
      !item.id ||
      item.id.length > 200 ||
      ids.has(item.id) ||
      typeof item.addedAt !== 'string' ||
      !Number.isFinite(Date.parse(item.addedAt))
    )
      throw Error('Záloha obsahuje neplatnou přílohu.');
    const bytes = bytesFromBase64(item.base64),
      mime = attachmentMime(bytes);
    if (!mime || mime !== item.mime)
      throw Error('Příloha není podporovaný PDF dokument nebo obrázek.');
    size += bytes.length;
    if (size > ATTACHMENT_LIMITS.total) throw Error('Přílohy dohromady překračují 512 kB.');
    ids.add(item.id);
    return {
      id: item.id,
      name: cleanName(item.name),
      mime,
      size: bytes.length,
      base64: item.base64,
      target: normalizeAttachmentTarget(item.target),
      addedAt: new Date(item.addedAt).toISOString(),
    };
  });
}
export function attachmentTargetProblem(state, target) {
  target = normalizeAttachmentTarget(target);
  if (target.kind === 'shift') {
    const shift = state.shifts.find((s) => s.id === target.shiftId);
    if (!shift) return 'Směna již není v evidenci.';
    if (state.activeShiftTimer?.shiftId === shift.id)
      return 'Nejprve dokončete nebo zrušte měření této směny.';
    if (
      [...shiftPeriods(shift), ...shiftPeriods(shift.planSnapshot || {})].some(
        (p) => state.closedMonths?.[p],
      )
    )
      return 'Měsíc směny je uzavřený. Nejprve jej odemkněte.';
  } else if (state.closedMonths?.[target.date.slice(0, 7)])
    return 'Měsíc žádosti je uzavřený. Nejprve jej odemkněte.';
  return '';
}
export function addAttachment(state, document, target, id, now = new Date()) {
  const problem = attachmentTargetProblem(state, target);
  if (problem) throw Error(problem);
  const current = normalizeAttachments(state.documentAttachments),
    next = normalizeAttachments(
      current.concat({ ...document, id, target, addedAt: now.toISOString() }),
    );
  return next;
}
export function removeAttachment(state, id) {
  const current = normalizeAttachments(state.documentAttachments),
    item = current.find((x) => x.id === id);
  if (!item) return current;
  // Orphaned attachments stay recoverable after a shift is deleted. Removing an
  // orphaned document is allowed; existing locked or timed shifts stay protected.
  const orphan =
      item.target.kind === 'shift' && !state.shifts.some((s) => s.id === item.target.shiftId),
    problem = orphan ? '' : attachmentTargetProblem(state, item.target);
  if (problem) throw Error(problem);
  return current.filter((x) => x.id !== id);
}
export function attachmentBlob(item) {
  const value = normalizeAttachments([item])[0];
  return new Blob([bytesFromBase64(value.base64)], { type: value.mime });
}
export function attachmentUsage(state) {
  const list = normalizeAttachments(state.documentAttachments);
  return {
    count: list.length,
    bytes: list.reduce((sum, item) => sum + item.size, 0),
    remaining: ATTACHMENT_LIMITS.total - list.reduce((sum, item) => sum + item.size, 0),
  };
}
