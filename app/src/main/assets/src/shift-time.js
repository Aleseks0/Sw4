function localDate(d) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}
function clock(d) {
  return d.toTimeString().slice(0, 5);
}
export function anchoredStart(shift) {
  const at = new Date(shift.actualStartAt);
  return Number.isFinite(+at) &&
    localDate(at) === shift.date &&
    clock(at) === (shift.start || (shift.type === 'night' ? '18:30' : '06:30'))
    ? at
    : null;
}
function anchoredEnd(shift, start) {
  const at = new Date(shift.actualEndAt);
  return anchoredStart(shift) && Number.isFinite(+at) && at > start && clock(at) === shift.manualEnd
    ? at
    : null;
}
export function clockAfter(start, time, inclusive = false) {
  let at = new Date(`${localDate(start)}T${time}:00`);
  if (inclusive ? at < start : at <= start) {
    const repeated = new Date(+at + 3600000);
    if (
      clock(repeated) === time &&
      localDate(repeated) === localDate(start) &&
      (inclusive ? repeated >= start : repeated > start)
    )
      at = repeated;
    else at.setDate(at.getDate() + 1);
  }
  return at;
}
function manualEndPoint(shift, start) {
  const exact = anchoredEnd(shift, start);
  if (exact) return exact;
  if (customBreak(shift) || anchoredStart(shift)) return clockAfter(start, shift.manualEnd);
  const at = new Date(`${shift.date}T${shift.manualEnd}:00`);
  if (at <= start) at.setDate(at.getDate() + 1);
  return at;
}
export function measuredStandaloneBounds(shift) {
  if (!shift.standaloneOvertime) return null;
  const start = anchoredStart(shift),
    end = new Date(shift.actualEndAt);
  if (
    !start ||
    !Number.isFinite(+end) ||
    end <= start ||
    (shift.manualEnd && clock(end) !== shift.manualEnd)
  )
    return null;
  return { start, end };
}
export function customBreak(shift) {
  if (
    !['daily', 'night'].includes(shift.type) ||
    shift.breakMinutes === undefined ||
    shift.breakMinutes === null ||
    shift.breakMinutes === ''
  )
    return null;
  const minutes = Number(shift.breakMinutes);
  return Number.isFinite(minutes) && minutes >= 0 && minutes <= 1440
    ? { minutes, paid: shift.breakPaid === true }
    : null;
}
export function unpaidBreakHours(shift, fallback) {
  const value = customBreak(shift);
  return value ? (value.paid ? 0 : value.minutes / 60) : fallback;
}
export function manualSpanHours(shift) {
  if ((customBreak(shift) || anchoredStart(shift)) && shift.date && shift.manualEnd) {
    const start =
        anchoredStart(shift) ||
        new Date(`${shift.date}T${shift.start || (shift.type === 'night' ? '18:30' : '06:30')}:00`),
      end = manualEndPoint(shift, start);
    return (end - start) / 3600000;
  }
  const minutes = (value) => {
    const [h, m] = String(value).split(':').map(Number);
    return h * 60 + m;
  };
  let span =
    minutes(shift.manualEnd) - minutes(shift.start || (shift.type === 'night' ? '18:30' : '06:30'));
  if (span <= 0) span += 1440;
  return span / 60;
}
// The wall-clock timeline is shared by display, rest, exports and confirmation.
// Paid hours are supplied by model.js so this module has no payroll dependency.
export function shiftTimeBounds(shift, paidHours) {
  const measured = measuredStandaloneBounds(shift);
  if (measured) return measured;
  const start =
    anchoredStart(shift) ||
    new Date(`${shift.date}T${shift.start || (shift.type === 'night' ? '18:30' : '06:30')}:00`);
  let end;
  if (shift.manualEnd) {
    end = manualEndPoint(shift, start);
    if (['daily', 'night'].includes(shift.type) && !shift.standaloneOvertime) {
      const following =
        Math.max(0, Number(shift.overtime) || 0) + Math.max(0, Number(shift.extraOvertime) || 0);
      if (customBreak(shift) || anchoredStart(shift)) end = new Date(+end + following * 3600000);
      else end.setMinutes(end.getMinutes() + following * 60);
    }
  } else {
    const pause = unpaidBreakHours(
      shift,
      ['vacation', 'doctor', 'recovery', 'indisposition', 'shiftOff'].includes(shift.type)
        ? 0
        : paidHours >= 11
          ? 1.5
          : 0.5,
    );
    if (customBreak(shift) || anchoredStart(shift))
      end = new Date(+start + Math.round((paidHours + pause) * 60) * 60000);
    else {
      end = new Date(start);
      end.setMinutes(end.getMinutes() + Math.round((paidHours + pause) * 60));
    }
  }
  if (!Number.isFinite(+start) || !Number.isFinite(+end) || end <= start) return null;
  return { start, end };
}
