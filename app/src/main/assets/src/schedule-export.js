import { restIntervals } from './rest.js?v=1.0.110';
import { shiftHours, shiftEnd } from './model.js?v=1.0.110';
import { SHIFT_TYPES, localIso } from './data.js?v=1.0.110';
const escapeICS = (value) =>
  String(value || '')
    .replace(/\\/g, '\\\\')
    .replace(/\r?\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
const stamp = (date) =>
  new Date(date)
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d{3}Z$/, 'Z');
function fold(line) {
  let out = '',
    current = '',
    length = 0;
  for (const char of line) {
    const size = new TextEncoder().encode(char).length;
    if (length + size > 75) {
      out += current + '\r\n';
      current = ' ';
      length = 1;
    }
    current += char;
    length += size;
  }
  return out + current;
}
export function scheduleICS(shifts, mode = 'effective', now = Date.now()) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Smeny//Rozpis//CS',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
  ];
  for (const shift of shifts) {
    if (shift.type === 'shiftOff') {
      const day = new Date(shift.date + 'T12:00:00');
      day.setDate(day.getDate() + 1);
      lines.push(
        'BEGIN:VEVENT',
        `UID:${escapeICS(shift.id)}-${mode}@cz.smeny.vyvoj`,
        `DTSTAMP:${stamp(now)}`,
        `DTSTART;VALUE=DATE:${shift.date.replace(/-/g, '')}`,
        `DTEND;VALUE=DATE:${localIso(day).replace(/-/g, '')}`,
        'SUMMARY:SmV – směnové volno',
        'TRANSP:TRANSPARENT',
        `DESCRIPTION:${escapeICS(shift.note)}`,
        'END:VEVENT',
      );
      continue;
    }
    const interval = restIntervals([shift])[0];
    if (!interval) continue;
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeICS(shift.id)}-${mode}@cz.smeny.vyvoj`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(interval.start)}`,
      `DTEND:${stamp(interval.end)}`,
      `SUMMARY:${escapeICS((shift.wholeOvertime || shift.standaloneOvertime ? 'Přesčas' : SHIFT_TYPES[shift.type] || 'Směna') + (mode === 'plan' ? ' – plán' : shift.actualRecorded ? ' – skutečnost' : ' – plán'))}`,
      `DESCRIPTION:${escapeICS(shift.note)}`,
      'END:VEVENT',
    );
  }
  return lines.concat('END:VCALENDAR').map(fold).join('\r\n') + '\r\n';
}
export function scheduleRows(shifts, period) {
  const [year, month] = period.split('-').map(Number),
    days = new Date(year, month, 0).getDate(),
    rows = [];
  for (let d = 1; d <= days; d++) {
    const date = `${period}-${String(d).padStart(2, '0')}`,
      entries = shifts.filter((s) => s.date === date);
    if (!entries.length)
      rows.push({ date, type: 'Volno / bez záznamu', time: '', hours: '', note: '' });
    for (const shift of entries) {
      const interval = restIntervals([shift])[0],
        end = interval
          ? new Date(interval.end).toLocaleTimeString('cs-CZ', {
              hour: '2-digit',
              minute: '2-digit',
            })
          : shiftEnd(shift);
      rows.push({
        date,
        type:
          shift.wholeOvertime || shift.standaloneOvertime
            ? 'Přesčas'
            : SHIFT_TYPES[shift.type] || 'Směna',
        time:
          shift.type === 'shiftOff'
            ? 'Celodenní volno'
            : `${shift.start || (shift.type === 'night' ? '18:30' : '06:30')}–${end}`,
        hours: `${shiftHours(shift)} h`,
        note: (shift.actualRecorded ? 'Skutečnost · ' : '') + (shift.note || ''),
      });
    }
  }
  // Preserve a preceding month's overnight entry as an explicit row.
  for (const shift of shifts.filter((s) => s.date < period + '-01'))
    rows.unshift({
      date: shift.date,
      type: 'Noční přes hranici měsíce',
      time: `${shift.start || '18:30'}–${shiftEnd(shift)}`,
      hours: `${shiftHours(shift)} h`,
      note: shift.note || '',
    });
  return rows;
}
export function drawSchedule(shifts, period, mode = 'effective') {
  const rows = scheduleRows(shifts, period),
    canvas = document.createElement('canvas');
  canvas.width = 1240;
  canvas.height = 220 + rows.length * 56;
  canvas.dataset.scheduleRows = String(rows.length);
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#225f49';
  ctx.fillRect(0, 0, 1240, 115);
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 38px sans-serif';
  ctx.fillText(
    'Směny · ' +
      new Date(period + '-01T12:00:00').toLocaleDateString('cs-CZ', {
        month: 'long',
        year: 'numeric',
      }),
    36,
    58,
  );
  ctx.font = '22px sans-serif';
  ctx.fillText(
    mode === 'plan' ? 'Původní plán' : 'Skutečnost, kde je zadaná; ostatní směny podle plánu',
    36,
    92,
  );
  ctx.fillStyle = '#17352a';
  ctx.font = 'bold 21px sans-serif';
  const columns = [36, 200, 510, 760, 880];
  ['Datum', 'Směna', 'Čas', 'Hodiny', 'Poznámka'].forEach((s, i) =>
    ctx.fillText(s, columns[i], 155),
  );
  const fit = (text, width) => {
    let t = String(text);
    while (t.length && ctx.measureText(t).width > width) t = t.slice(0, -1);
    return t === String(text) ? t : t.slice(0, -1) + '…';
  };
  rows.forEach((row, i) => {
    const y = 178 + i * 56;
    ctx.fillStyle = i % 2 ? '#f0f5f2' : '#fff';
    ctx.fillRect(24, y, 1192, 56);
    ctx.fillStyle = '#17352a';
    ctx.font = '21px sans-serif';
    [
      new Date(row.date + 'T12:00:00').toLocaleDateString('cs-CZ'),
      row.type,
      row.time,
      row.hours,
      row.note,
    ].forEach((s, j) => ctx.fillText(fit(s, [150, 300, 240, 105, 320][j]), columns[j], y + 35));
  });
  return canvas;
}
export function canvasPDF(canvas, { pdfWidth = 595, pdfHeight = 842, margin = 20 } = {}) {
  const fixedPage = Number(canvas.dataset.pdfPagePixels),
    width = canvas.width,
    pageHeight =
      Number.isInteger(fixedPage) && fixedPage > 0
        ? fixedPage
        : Math.round((width * pdfHeight) / pdfWidth),
    pages = [];
  const rowCount = Number(canvas.dataset.scheduleRows),
    perPage = Math.max(1, Math.floor((pageHeight - 220) / 56));
  if (Number.isInteger(rowCount) && rowCount > 0) {
    for (let offset = 0; offset < rowCount; offset += perPage) {
      const count = Math.min(perPage, rowCount - offset),
        part = document.createElement('canvas');
      part.width = width;
      part.height = 220 + count * 56;
      const ctx = part.getContext('2d');
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, width, part.height);
      ctx.drawImage(canvas, 0, 0, width, 178, 0, 0, width, 178);
      ctx.drawImage(canvas, 0, 178 + offset * 56, width, count * 56, 0, 178, width, count * 56);
      pages.push({
        width,
        height: part.height,
        jpeg: Uint8Array.from(atob(part.toDataURL('image/jpeg', 0.94).split(',')[1]), (c) =>
          c.charCodeAt(0),
        ),
      });
    }
  } else
    for (let y = 0; y < canvas.height; y += pageHeight) {
      const part = document.createElement('canvas');
      part.width = width;
      part.height = Math.min(pageHeight, canvas.height - y);
      part.getContext('2d').drawImage(canvas, 0, y, width, part.height, 0, 0, width, part.height);
      pages.push({
        width,
        height: part.height,
        jpeg: Uint8Array.from(atob(part.toDataURL('image/jpeg', 0.94).split(',')[1]), (c) =>
          c.charCodeAt(0),
        ),
      });
    }
  const enc = new TextEncoder(),
    chunks = [],
    offsets = [0];
  let length = 0;
  const add = (bytes) => {
      chunks.push(bytes);
      length += bytes.length;
    },
    text = (s) => add(enc.encode(s));
  text('%PDF-1.4\n');
  const objects = [];
  objects[1] = '<< /Type /Catalog /Pages 2 0 R >>';
  objects[2] = `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}] >>`;
  pages.forEach((p, i) => {
    const n = 3 + i * 3,
      w = Math.min(pdfWidth - 2 * margin, ((pdfHeight - 2 * margin) * p.width) / p.height),
      h = (w * p.height) / p.width;
    objects[n] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pdfWidth} ${pdfHeight}] /Resources << /XObject << /Im ${n + 1} 0 R >> >> /Contents ${n + 2} 0 R >>`;
    objects[n + 1] = { jpeg: p.jpeg, width: p.width, height: p.height };
    const commands = `q ${w.toFixed(2)} 0 0 ${h.toFixed(2)} ${((pdfWidth - w) / 2).toFixed(2)} ${(pdfHeight - margin - h).toFixed(2)} cm /Im Do Q`;
    objects[n + 2] = `<< /Length ${commands.length} >>\nstream\n${commands}\nendstream`;
  });
  for (let n = 1; n < objects.length; n++) {
    offsets[n] = length;
    text(`${n} 0 obj\n`);
    const obj = objects[n];
    if (typeof obj === 'string') text(obj + '\n');
    else {
      text(
        `<< /Type /XObject /Subtype /Image /Width ${obj.width} /Height ${obj.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${obj.jpeg.length} >>\nstream\n`,
      );
      add(obj.jpeg);
      text('\nendstream\n');
    }
    text('endobj\n');
  }
  const xref = length;
  text(`xref\n0 ${objects.length}\n0000000000 65535 f \n`);
  for (let n = 1; n < objects.length; n++)
    text(String(offsets[n]).padStart(10, '0') + ' 00000 n \n');
  text(`trailer\n<< /Size ${objects.length} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
  const result = new Uint8Array(length);
  let cursor = 0;
  for (const chunk of chunks) {
    result.set(chunk, cursor);
    cursor += chunk.length;
  }
  return result;
}
