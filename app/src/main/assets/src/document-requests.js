const templates = {
  compensatory: { rect: [25, 30, 408, 296], x: 42.7, y: 0 },
  vacation: { rect: [418, 30, 809, 295], x: 446.5, y: 0 },
  recovery: { rect: [25, 305, 407, 569], x: 42.7, y: 249.9 },
  swap: { rect: [418, 303, 809, 568], x: 446.5, y: 0 },
};
const date = (d) => (d ? new Date(d + 'T12:00:00').toLocaleDateString('cs-CZ') : '');
export function requestSigningDate(value, now = new Date()) {
  const current = value ? new Date(value + 'T12:00:00') : new Date(now);
  if (
    !Number.isFinite(+current) ||
    (value && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || current.toLocaleDateString('sv-SE') !== value))
  )
    throw Error('Vyberte platné datum podpisu.');
  return current.toLocaleDateString('cs-CZ');
}
export async function drawDocumentRequest(v, { now = new Date() } = {}) {
  const key = v.kind === 'unpaid' ? 'compensatory' : v.kind,
    t = templates[key];
  if (!t) throw Error('Vyberte typ žádosti.');
  const signingDate = requestSigningDate(v.signingDate, now);
  const image = new Image();
  await new Promise((resolve, reject) => {
    image.onload = resolve;
    image.onerror = () => reject(Error('Šablonu nelze načíst.'));
    image.src = '/src/forms/' + key + '.png';
  });
  const canvas = document.createElement('canvas');
  canvas.width = 1480;
  canvas.height = 1050;
  const c = canvas.getContext('2d'),
    [left, top, right, bottom] = t.rect,
    scale = Math.min(1480 / (right - left), 1050 / (bottom - top));
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 1480, 1050);
  const ox = (1480 - (right - left) * scale) / 2,
    oy = (1050 - (bottom - top) * scale) / 2;
  c.drawImage(image, ox, oy, (right - left) * scale, (bottom - top) * scale);
  c.translate(ox, oy);
  c.scale(scale, scale);
  c.translate(-left, -top);
  const font = (size, bold) => `${bold ? 'bold ' : ''}${size}px "Times New Roman",serif`;
  function line(parts, x, y, width, height = 16, size = 12, center = false) {
    if (!parts.some((part) => part.text)) return;
    const measure = (f) =>
      parts.reduce((sum, part) => {
        c.font = font(f, part.bold);
        return sum + c.measureText(String(part.text || '')).width;
      }, 0);
    let f = size;
    while (measure(f) > width - 2 && f > 6) f -= 0.25;
    const measured = measure(f);
    if (measured > width - 2)
      throw Error('Text je pro formulář příliš dlouhý. Zkraťte jméno nebo upřesnění.');
    c.fillStyle = '#fff';
    c.fillRect(x, y, width, height);
    c.fillStyle = '#000';
    let cursor = x + (center ? (width - measured) / 2 : 1);
    for (const part of parts) {
      c.font = font(f, part.bold);
      const text = String(part.text || '');
      c.fillText(text, cursor, y + height - 4);
      cursor += c.measureText(text).width;
    }
  }
  const field = (text, x, y, width, height = 16, size = 12) =>
    line([{ text, bold: true }], x, y, width, height, size);
  // Keep the original signature captions and write the same local preparation
  // date in both date fields. It is independent of the requested leave dates.
  function signatureDate(x, y, width) {
    line([{ text: signingDate, bold: true }], x, y - 1, width, 14, 11, true);
  }
  const x = t.x,
    y = t.y;
  if (key === 'swap') {
    field(v.name, 551, 336, 133, 18);
    field(v.personalNumber, 752, 336, 50, 18);
    field(v.unit || 'OŘ MP Praha 6', 498, 359, 293, 17);
    field(v.oldType || 'denní', 542, 399, 59, 16, 11);
    field(v.newType || 'denní', 682, 399, 108, 16, 11);
    field(date(v.oldDate || v.from) + ' / ' + (v.oldHours || ''), 540, 419, 76, 17, 10);
    field(date(v.newDate || v.to) + ' / ' + (v.newHours || ''), 708, 419, 85, 17, 10);
    field(v.employerReason, 568, 439, 223, 17, 11);
    field(v.employeeReason || v.note, 562, 459, 229, 17, 11);
    signatureDate(446.5, 491, 146.7);
    signatureDate(446.5, 517.5, 149.5);
  } else {
    field(v.name, x + 108.9, 84.8 + y, 85, 18);
    field(v.personalNumber, x + 262.4, 84.8 + y, 62, 18);
    field(v.unit || 'OŘ MP Praha 6', x + 54, 109 + y, 290, 17);
    const lead = {
      vacation: 'Žádost o dovolenou',
      recovery: 'Žádost o volno k regeneraci',
      compensatory: 'Žádost o náhradní volno',
      unpaid: 'Žádost o neplacené volno',
    }[v.kind];
    line(
      [
        { text: lead + ' v době od ' },
        { text: date(v.from), bold: true },
        { text: ' do ' },
        { text: date(v.to), bold: true },
      ],
      x,
      130 + y,
      350,
      17,
      11.5,
    );
    line(
      [
        { text: 'tj. počet plánovaných směn ' },
        { text: v.shiftCount || '............', bold: Boolean(v.shiftCount) },
        { text: ', tj. ' },
        { text: v.requestedHours || '............', bold: Boolean(v.requestedHours) },
        { text: ' počet hodin.' },
      ],
      x,
      151 + y,
      350,
      17,
      12,
    );
    if (v.kind === 'unpaid') field('NEPLACENÉ VOLNO', x + 75, 47 + y, 230, 22, 16);
    signatureDate(x, 185.9 + y, 153);
    signatureDate(x, 241.1 + y, 153);
  }
  if (v.signatureCanvas) {
    const image = v.signatureCanvas,
      box =
        key === 'swap'
          ? { x: 623.5, y: 483, w: 152, h: 19 }
          : { x: x + 178.6, y: 169 + y, w: 153, h: 27 };
    const ratio = Math.min(box.w / image.width, box.h / image.height);
    c.drawImage(
      image,
      box.x + (box.w - image.width * ratio) / 2,
      box.y + box.h - image.height * ratio,
      image.width * ratio,
      image.height * ratio,
    );
  }
  return canvas;
}
