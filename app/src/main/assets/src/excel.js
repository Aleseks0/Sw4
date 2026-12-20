const MONTHS = [
  'LEDEN',
  'ÚNOR',
  'BŘEZEN',
  'DUBEN',
  'KVĚTEN',
  'ČERVEN',
  'ČERVENEC',
  'SRPEN',
  'ZÁŘÍ',
  'ŘÍJEN',
  'LISTOPAD',
  'PROSINEC',
];
const decoder = new TextDecoder();
const directChildren = (element, name) =>
  [...element.children].filter((child) => child.localName === name);
const child = (element, name) => directChildren(element, name)[0];
const xml = (text) => {
  const doc = new DOMParser().parseFromString(text, 'application/xml');
  if (doc.querySelector('parsererror')) throw new Error('Soubor Excel obsahuje neplatná XML data.');
  return doc;
};
const columnIndex = (reference) =>
  [...(reference.match(/^[A-Z]+/)?.[0] || '')].reduce(
    (value, letter) => value * 26 + letter.charCodeAt(0) - 64,
    0,
  ) - 1;
const textValue = (node) => node?.textContent?.trim() || '';

export async function readOkrskari(file) {
  if (!file || !file.name.toLowerCase().endsWith('.xlsx'))
    throw new Error('Vyberte soubor Excel ve formátu .xlsx.');
  if (file.size > 25 * 1024 * 1024) throw new Error('Soubor je příliš velký (maximum 25 MB).');
  await import('./fflate.js?v=1.0.110');
  let files;
  try {
    files = window.fflate.unzipSync(new Uint8Array(await file.arrayBuffer()));
  } catch {
    throw new Error('Soubor nelze otevřít jako Excel .xlsx.');
  }
  const get = (path) => {
    const data = files[path];
    if (!data) throw new Error(`V souboru chybí ${path}.`);
    return xml(decoder.decode(data));
  };
  const workbook = get('xl/workbook.xml'),
    rels = get('xl/_rels/workbook.xml.rels');
  const sheet = [...workbook.getElementsByTagName('sheet')].find(
    (item) =>
      item
        .getAttribute('name')
        ?.normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toUpperCase() === 'OKRSKARI',
  );
  if (!sheet) throw new Error('V souboru chybí list OKRSKÁŘI.');
  const id =
    sheet.getAttribute('r:id') ||
    sheet.getAttributeNS(
      'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
      'id',
    );
  const relation = [...rels.getElementsByTagName('Relationship')].find(
    (item) => item.getAttribute('Id') === id,
  );
  if (!relation) throw new Error('Nelze najít data listu OKRSKÁŘI.');
  const target = relation.getAttribute('Target');
  const path = target.startsWith('/') ? target.slice(1) : `xl/${target.replace(/^\.\//, '')}`;
  const strings = files['xl/sharedStrings.xml']
    ? [...get('xl/sharedStrings.xml').getElementsByTagName('si')].map(textValue)
    : [];
  const sheetXml = get(path),
    rows = [];
  for (const row of sheetXml.getElementsByTagName('row')) {
    const rowNumber = Number(row.getAttribute('r')) - 1;
    if (!Number.isInteger(rowNumber) || rowNumber < 0) continue;
    const values = [];
    for (const cell of directChildren(row, 'c')) {
      const index = columnIndex(cell.getAttribute('r') || '');
      if (index < 0) continue;
      const type = cell.getAttribute('t'),
        raw = textValue(child(cell, 'v'));
      if (type === 's') values[index] = strings[Number(raw)] || '';
      else if (type === 'inlineStr') values[index] = textValue(child(cell, 'is'));
      else if (type === 'str' || type === 'e') values[index] = raw;
      else if (raw !== '') values[index] = Number.isFinite(Number(raw)) ? Number(raw) : raw;
    }
    rows[rowNumber] = values;
  }
  return analyzeOkrskari(rows);
}

function cell(rows, row, col) {
  return rows[row]?.[col];
}
function monthHeaders(header) {
  return header.flatMap((value, index) => {
    if (typeof value !== 'string') return [];
    const match = value
      .trim()
      .toUpperCase()
      .match(/^([\p{L}]+)\s+(20\d\d)$/u);
    const month = MONTHS.indexOf(match?.[1]);
    return month < 0
      ? []
      : [{ column: index, period: `${match[2]}-${String(month + 1).padStart(2, '0')}` }];
  });
}
function firstTime(value) {
  const match = String(value || '').match(/(?:^|\s)(\d{1,2}):(\d{2})\s*[-–]/);
  return match ? `${match[1].padStart(2, '0')}:${match[2]}` : null;
}
function previousDate(date) {
  const day = new Date(`${date}T12:00:00`);
  day.setDate(day.getDate() - 1);
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
}
function classify(code, note) {
  const upper = note.toUpperCase(),
    key = code.toUpperCase();
  const direct = {
    PVL: 'doctor',
    REG: 'recovery',
    IV: 'indisposition',
    SMV: 'shiftOff',
    ŘD: 'vacation',
    NV: 'compensatory',
    SV: 'holidayPaid',
    PN: 'sickness',
    P: 'overtime',
  };
  if (direct[key]) return direct[key];
  if (/^SMV(?:$|\s)/u.test(upper)) return 'shiftOff';
  if (/^IV(?:$|\s)/u.test(upper)) return 'indisposition';
  if (/^REG(?:$|\s)/u.test(upper)) return 'recovery';
  if (/PVL\s*\/\s*\d|\d+\s*PVL/u.test(upper)) return key === 'N' ? 'night' : 'daily';
  if (/^PVL(?:$|\s)/u.test(upper)) return 'doctor';
  if (key === 'STV' || /^STV(?:$|\s)/u.test(upper)) return 'otherLeave';
  if (/ŘD\s*\/\s*\d|\d+\s*ŘD/u.test(upper)) return 'daily';
  if (upper.includes('ŘD')) return 'vacation';
  if (/(?:^|\W)PNÚ?(?:\W|$)/u.test(upper)) return 'sickness';
  if (/(?:^|\W)NV(?:\W|$)/u.test(upper)) return 'compensatory';
  if (code.toUpperCase() === 'X') return 'holidayPaid';
  if (code.toUpperCase() === 'N') return 'night';
  if (code.toUpperCase() === 'D') return 'daily';
  if (['OČR', 'PVL', 'PV', 'PVR', 'PVP', 'ÚMČ'].some((marker) => upper.startsWith(marker)))
    return 'otherLeave';
  return 'daily';
}
export function analyzeOkrskari(rows) {
  const headers = monthHeaders(rows[0] || []);
  if (!headers.length) throw new Error('Na listu OKRSKÁŘI nebyly nalezeny měsíce plánu.');
  const months = [];
  const people = new Map();
  for (let mi = 0; mi < headers.length; mi++) {
    const { column, period } = headers[mi],
      end = headers[mi + 1]?.column ?? (rows[0]?.length || 0);
    const days = [];
    for (let col = column + 1; col < end; col++) {
      const day = cell(rows, 0, col);
      if (
        Number.isInteger(day) &&
        day >= 1 &&
        day <= 31 &&
        new Date(Number(period.slice(0, 4)), Number(period.slice(5, 7)) - 1, day).getDate() === day
      )
        days.push({ col, day });
    }
    if (!days.length) continue;
    const roster = [];
    for (let row = 1; row < rows.length; row++) {
      const name = String(cell(rows, row, column) || '')
          .trim()
          .replace(/\s+/g, ' '),
        match = name.match(/^(\d{4})\s+(.+)$/u);
      if (!match) continue;
      const employee = { id: match[1], name: match[2], shifts: [] };
      const hourOffset = [1, 2].sort(
        (a, b) =>
          days.filter(({ col }) => {
            const h = cell(rows, row + b, col);
            return typeof h === 'number' && h > 0 && h <= 24;
          }).length -
          days.filter(({ col }) => {
            const h = cell(rows, row + a, col);
            return typeof h === 'number' && h > 0 && h <= 24;
          }).length,
      )[0];
      for (const { col, day } of days) {
        const hours = cell(rows, row + hourOffset, col);
        const code = String(cell(rows, row + hourOffset - 1, col) || '').trim();
        const time = String(cell(rows, row + hourOffset + 1, col) || '').trim();
        const note = hourOffset === 1 ? String(cell(rows, row + 3, col) || '').trim() : '';
        const date = `${period}-${String(day).padStart(2, '0')}`;
        const classified = classify(code, note);
        if ((typeof hours !== 'number' || hours <= 0 || hours > 24) && classified !== 'shiftOff')
          continue;
        let type = classified === 'overtime' ? 'daily' : classified,
          start = firstTime(time) || (type === 'night' ? '18:30' : '06:30');
        const continuation = type === 'night' && start === '00:00';
        const actualDate = continuation ? previousDate(date) : date;
        if (continuation) start = '18:30';
        const length =
          type === 'shiftOff'
            ? typeof hours === 'number' && hours >= 0 && hours <= 24
              ? hours
              : 0
            : type === 'night' && (continuation || hours === 5)
              ? 11
              : hours;
        const leading = hourOffset === 2 ? cell(rows, row, col) : '';
        const marker =
          note ||
          (typeof leading === 'string' && !['D', 'N', 'X'].includes(leading.trim().toUpperCase())
            ? leading.trim()
            : '') ||
          (!['D', 'N', 'X', ''].includes(code.toUpperCase()) ? code : '');
        const partial = note.match(/ŘD\s*\/\s*(\d+(?:[,.]\d+)?)|(?:^|\s)(\d+(?:[,.]\d+)?)\s*ŘD/u);
        const vacationHours =
          type === 'daily' && partial
            ? Math.min(hours, Number((partial[1] || partial[2]).replace(',', '.')))
            : 0;
        const doctorPart = note.match(
            /PVL\s*\/\s*(\d+(?:[,.]\d+)?)|(?:^|\s)(\d+(?:[,.]\d+)?)\s*PVL/u,
          ),
          doctorHours =
            ['daily', 'night'].includes(type) && doctorPart
              ? Math.min(
                  length - vacationHours,
                  Number((doctorPart[1] || doctorPart[2]).replace(',', '.')),
                )
              : 0;
        employee.shifts.push({
          date: actualDate,
          type,
          length,
          start,
          note: marker,
          vacationHours,
          ...(doctorHours ? { doctorHours } : {}),
          ...(classified === 'overtime' ? { standaloneOvertime: true, overtime: length } : {}),
          sourceDay: date,
          sourceHours: typeof hours === 'number' ? hours : 0,
        });
      }
      roster.push(employee);
      people.set(employee.id, employee.name);
    }
    months.push({ period, people: roster });
  }
  if (!months.length) throw new Error('Na listu OKRSKÁŘI nebyly nalezeny směny.');
  // Excel rozděluje noční na dvě buňky. Podle druhé části lze potvrdit i neobvyklý začátek (např. 17:30).
  for (let i = 1; i < months.length; i++)
    for (const person of months[i].people) {
      const previous = months[i - 1].people.find((item) => item.id === person.id);
      if (!previous) continue;
      for (const continuation of person.shifts.filter(
        (shift) => shift.type === 'night' && shift.sourceDay !== shift.date,
      )) {
        const first = previous.shifts.find(
          (shift) =>
            shift.type === 'night' &&
            shift.date === continuation.date &&
            shift.sourceDay === shift.date,
        );
        if (!first) continue;
        const total = first.sourceHours + continuation.sourceHours;
        first.length = total;
        continuation.length = total;
        continuation.start = first.start;
      }
    }
  return {
    months,
    people: [...people]
      .map(([id, name]) => ({ id, name }))
      .sort((a, b) => a.name.localeCompare(b.name, 'cs')),
  };
}
export function selectedPlan(plan, personId, period) {
  return (
    plan.months
      .find((month) => month.period === period)
      ?.people.find((person) => person.id === personId)?.shifts || []
  );
}
