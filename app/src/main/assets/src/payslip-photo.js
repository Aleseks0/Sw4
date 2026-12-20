// OCR suggestions are never accounting entries. They require explicit review.
const normalize = (text) =>
  String(text || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
const labels = [
  ['gross', /\bhrub[ayoei]\w*\s+(?:plat|mzda|prijem)|\bhruba\b/],
  ['net', /\bcist[ayoei]\w*\s+(?:plat|mzda|prijem)|\bcista\b/],
  ['overtimePremium', /(?:priplatek.*prescas|prescas.*priplatek)/],
  ['overtimeWages', /(?:tarif.*prescas|prescas.*tarif)/],
  ['weekendPremium', /vikend|sobot.*nedel|sobota|nedele/],
  ['nightPremium', /\bnocni\b|\bza\s+noc\b/],
  ['holidayPremium', /(?:priplatek.*svatek|svatek.*priplatek)/],
  ['vacationPay', /dovolena|dovolenou|\brd\b/],
  ['doctorPay', /lekar|\bpvl\b/],
  ['recoveryPay', /regenerac|\breg\b/],
  ['indispositionPay', /indispozic|\biv\b/],
  ['sicknessPay', /nemoc|nemocenske|neschopnost/],
  ['personalPay', /osobni\s+(?:priplatek|ohodnoceni)/],
  ['riskPay', /rizikov|zvlastni\s+priplatek/],
  ['bonus', /odmen[ay]|mimoradn.*odmen/],
  ['social', /socialni\s+(?:pojisteni|pojistne)|\bsoc\.?\s*poj/],
  ['health', /zdravotni\s+(?:pojisteni|pojistne)|\bzdrav\.?\s*poj/],
  ['tax', /dan\s+po\s+sleve|zaloha\s+na\s+dan|dan\s+z\s+prijmu|\bdan\b/],
];
export function parsePayslipAmount(value) {
  const raw = String(value ?? '')
    .trim()
    .replace(/(?:Kč|CZK)/gi, '')
    .replace(/[\s\u00a0\u202f]/g, '')
    .replace(/[−–]/g, '-');
  if (!raw) return null;
  let text = raw;
  if (text.includes(',')) {
    if (!/^[+-]?(?:\d{1,3}(?:\.\d{3})+|\d+),\d{1,2}$/.test(text)) return null;
    text = text.replace(/\./g, '').replace(',', '.');
  } else if (/^[+-]?\d{1,3}(?:\.\d{3})+$/.test(text)) text = text.replace(/\./g, '');
  else if (!/^[+-]?\d+(?:\.\d{1,2})?$/.test(text)) return null;
  const number = Number(text);
  return Number.isFinite(number) && number >= 0 && number <= 10000000
    ? Math.round(number * 100) / 100
    : null;
}
export function parsePayslipPhotoText(text) {
  const raw = normalize(text).slice(0,100000); if (/hru\W*prij|cis\W*prij|tarif\W*stup|mestska policie|prum\W*dov/.test(raw)) return parseMP(raw);
  const candidates = new Map(),
    ambiguous = new Set();
  for (const rawLine of String(text || '')
    .slice(0, 100000)
    .split(/\r?\n/)) {
    const line = normalize(rawLine);
    // Employer contributions, bases and credits are not employee deductions.
    if (
      /zamestnavatel|vymerovaci|zaklad\s+(?:dane|pojist)|sleva\s+na\s+dan|dan\s+pred\s+slevou|danov[ey]\s+(?:bonus|zvyhodneni)|sazba|prumer|k\s+vyplate|na\s+ucet/.test(
        line,
      )
    )
      continue;
    const hit = labels.find(([, pattern]) => pattern.test(line));
    if (!hit) continue;
    const numeric = [
      ...rawLine.matchAll(
        /(?<![\p{L}\d])[+−–-]?(?:\d{1,3}(?:[ \u00a0\u202f.]\d{3})+|\d+)(?:[,.]\d{1,2})?(?!\d)/gu,
      ),
    ].filter(
      (match) => !/^\s*(?:%|h\b|hod\b|hodin\b)/i.test(rawLine.slice(match.index + match[0].length)),
    );
    const last = numeric.at(-1);
    if (!last) continue;
    const amount = parsePayslipAmount(last[0]);
    if (amount === null) continue;
    const [key] = hit,
      existing = candidates.get(key);
    if (existing && existing.value !== amount) {
      ambiguous.add(key);
      candidates.delete(key);
      continue;
    }
    if (!ambiguous.has(key)) candidates.set(key, { key, value: amount, line: rawLine.trim() });
  }
  return {
    values: Object.fromEntries([...candidates].map(([key, item]) => [key, item.value])),
    sources: Object.fromEntries([...candidates].map(([key, item]) => [key, item.line])),
    ambiguous: [...ambiguous],
  };
}

// MP Praha prints four independent columns on the same baseline.
const mpFields = [
  ['averageHourly', /prum\W*dov/], ['sicknessAverage', /prum\W*nem/],
  ['tariff', /tarif\W*mzda/], ['paidTariff', /plat\W*tarif/],
  ['ot25', /prescas\s*25\s*%/], ['ot50', /prescas\s*50\s*%/],
  ['overtimeWages', /za\s*prescas/], ['overtimePremium', /prescas/],
  ['nightPremium', /nocni/], ['holidayPremium', /svatek/], ['weekendPremium', /so\s*[+t]\s*ne/],
  ['gross', /hru\W*prij/], ['net', /cis\W*prij/], ['bonus', /odmeny/],
  ['social', /soc\W*poj/], ['health', /zdrav\W*poj/], ['tax', /dan\s*srazena/],
  ['taxable', /zaklad\s*dane/], ['untaxedAllowances', /nedaneno/],
  ['pension', /penz\W*pripoj/], ['savings', /sporeni/],
  ['housing', /pris\W*byd\W*dop/], ['maintenance', /pripl\W*na\s*udr/],
  ['insurance', /ppoj\W*zpoj/],
];
function parseMP(raw) {
  const values = {}, sources = {}, ambiguous = new Set(), warnings = [];
  const months = 'leden unor brezen duben kveten cerven cervenec srpen zari rijen listopad prosinec'.split(' ');
  const match = raw.match(new RegExp('\\b('+months.join('|')+')\\s+(20\\d\\d)\\b'));
  const period = match && match[2]+'-'+String(months.indexOf(match[1])+1).padStart(2,'0');
  let table = false, days = false;
  for (const line of raw.split(/\r?\n/)) {
    if (/hodiny|plat\W*tarif|odpracovane/.test(line)) table = true;
    if (/\bdny\b/.test(line)) days = true;
    const fields = [...mpFields];
    if (table) fields.push(['personalPay',/osobni/], ['riskPay',/zvlastni/]);
    if (table && !days) fields.push(['regularWorked',/odpracovane/],['vacation',/dovolena/],['otherHours',/nahrady/]);
    if (days) fields.push(['vacationPay',/dovolena/],['otherPay',/nahrady/]);
    for (const [key,label] of fields) {
      const row = key === 'overtimePremium' ? line.replace(/za\s*prescas/g,'').replace(/prescas\s*(25|50)\s*%/g,'') : line;
      const token = new RegExp('\\b'+label.source+'[ .:;=]*([0-9]+(?: [0-9]{3})*(?:[.,] *[0-9]{1,2})?)(?![0-9%])').exec(row.replace(/_/g,' '));
      if (!token || ambiguous.has(key)) continue;
      if (days && ['vacationPay','otherPay'].includes(key) && /[.,]/.test(token[1])) continue;
      const amount = parsePayslipAmount(token[1]);
      if (amount === null) continue;
      if (key in values && values[key] !== amount) {
        ambiguous.add(key); delete values[key]; delete sources[key]; continue;
      }
      values[key] = amount;
      sources[key] = token[0];
    }
  }
  const {gross,health,social,tax,net,pension,savings} = values;
  if (Number.isFinite(gross-health-social-tax-net) && gross-health-social-tax !== net)
    warnings.push('Čistý příjem nesedí po odečtení pojistného a daně. Ověřte částky a další úpravy.');
  if (Number.isFinite(net-pension-savings) && net-pension !== savings)
    warnings.push('Zkontrolujte další srážky a spoření.');
  return {values,sources,ambiguous:[...ambiguous],period,warnings,mp:true};
}
