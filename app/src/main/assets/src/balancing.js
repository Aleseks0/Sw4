import { localIso } from './data.js?v=1.0.110';
import { shiftHours, overtimeHours, shiftMinuteTimeline, round } from './model.js?v=1.0.110';
import { settingsForPeriod } from './periods.js?v=1.0.110';
const DAY = 86400000;
function ordinal(date) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) return NaN;
  const [y, m, d] = date.split('-').map(Number),
    stamp = Date.UTC(y, m - 1, d);
  return new Date(stamp).toISOString().slice(0, 10) === date ? stamp / DAY : NaN;
}
export function normalizeBalancingPeriod(value) {
  if (!value || !Number.isFinite(ordinal(value.from)) || !Number.isFinite(ordinal(value.to)))
    return null;
  const days = ordinal(value.to) - ordinal(value.from) + 1;
  if (days < 1 || days > (value.extended === true ? 364 : 182)) return null;
  return { from: value.from, to: value.to, extended: value.extended === true };
}
export function balanceCoversMonth(config, period) {
  const c = normalizeBalancingPeriod(config);
  if (!c) return false;
  const [y, m] = period.split('-').map(Number),
    last = localIso(new Date(y, m, 0));
  return c.from <= last && c.to >= period + '-01';
}
const overlap = (a, b, c, d) => Math.max(0, Math.min(b, d) - Math.max(a, c));
export function calculateBalancing(state, config, entries = state.shifts) {
  const c = normalizeBalancingPeriod(config);
  if (!c)
    throw Error(
      'Zadejte platné období nejvýše 26 týdnů. Až 52 týdnů je možné jen při sjednání v kolektivní smlouvě.',
    );
  const from = new Date(c.from + 'T00:00:00'),
    until = new Date(c.to + 'T00:00:00');
  until.setDate(until.getDate() + 1);
  let target = 0,
    regularMinutes = 0,
    overtimeMinutes = 0,
    ivMinutes = 0,
    smvHours = 0,
    invalid = 0;
  const smvDays = new Set();
  for (let day = ordinal(c.from); day <= ordinal(c.to); day++) {
    const iso = new Date(day * DAY).toISOString().slice(0, 10),
      dow = new Date(day * DAY).getUTCDay();
    if (dow === 0 || dow === 6) continue;
    const settings = settingsForPeriod(state, iso.slice(0, 7));
    target += ((Number(settings.dailyHours) || 8) * (Number(settings.employment) || 100)) / 100;
  }
  for (const s of entries) {
    if (s.type === 'shiftOff') {
      if (s.date >= c.from && s.date <= c.to) {
        smvHours += Math.max(0, Number(s.length) || 0);
        smvDays.add(s.date);
      }
      continue;
    }
    const timing = shiftMinuteTimeline(s);
    if (!timing) {
      invalid++;
      continue;
    }
    if (timing.end <= from || timing.start >= until) continue;
    const total = shiftHours(s),
      regularLimit = Math.max(0, total - overtimeHours(s)) * 60,
      { spanMinutes, pauseStart, pauseMinutes, creditScale } = timing;
    const rangeFrom = (from - timing.start) / 60000,
      rangeTo = (until - timing.start) / 60000;
    let credited = 0;
    for (let minute = 0; minute < spanMinutes; minute++) {
      const end = Math.min(minute + 1, spanMinutes),
        paid =
          (end - minute - overlap(minute, end, pauseStart, pauseStart + pauseMinutes)) *
          creditScale;
      if (paid <= 0) continue;
      const normal = Math.min(paid, Math.max(0, regularLimit - credited));
      credited += paid;
      const a = Math.max(minute, rangeFrom),
        b = Math.min(end, rangeTo),
        inside =
          b > a ? (b - a - overlap(a, b, pauseStart, pauseStart + pauseMinutes)) * creditScale : 0;
      if (inside <= 0) continue;
      regularMinutes += (normal * inside) / paid;
      overtimeMinutes += ((paid - normal) * inside) / paid;
      if (s.type === 'indisposition') ivMinutes += inside;
    }
  }
  const regular = round(regularMinutes / 60);
  return {
    from: c.from,
    to: c.to,
    days: ordinal(c.to) - ordinal(c.from) + 1,
    target: round(target),
    regular,
    overtime: round(overtimeMinutes / 60),
    indisposition: round(ivMinutes / 60),
    shiftOffHours: round(smvHours),
    shiftOffDays: smvDays.size,
    balance: round(regular - target),
    invalid,
  };
}
export function setupBalancing({
  getState,
  getPeriod,
  getEntries,
  getMode,
  getCalculation,
  persist,
}) {
  const $ = (id) => document.getElementById(id),
    dialog = document.createElement('dialog');
  dialog.id = 'balancingDialog';
  dialog.innerHTML =
    '<form id="balancingForm"><header><h2>Vyrovnávací období</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><p>Zadejte období stanovené zaměstnavatelem. SmV označuje vyrovnávací volno a nepřidává odpracované ani náhradové hodiny. Saldo se posuzuje v souhrnu období, nikoli vyplněním každého měsíce zvlášť.</p><div class="form-grid"><label>Od<input type="date" id="balancingFrom" required></label><label>Do včetně<input type="date" id="balancingTo" required></label><label class="check wide"><input type="checkbox" id="balancingExtended"> Období nad 26 týdnů je sjednané v kolektivní smlouvě (nejvýše 52 týdnů).</label><label class="wide">Zobrazený rozpis<select id="balancingMode"><option value="effective">Skutečnost a plán</option><option value="plan">Původní plán</option></select></label></div><p id="balancingStatus" role="status"></p><div id="balancingResult"></div><p class="tariff-hint">Orientační součet podle evidence a nastavené délky pracovní doby a úvazku; fond zahrnuje svátky stejně jako měsíční výpočet. Výslovně zadané přesčasy jsou uvedené zvlášť a nevyrovnávají běžný fond. SmV se z fondu ani podruhé neodečítá. Úplnost rozpisu a podmínky zaměstnavatele je potřeba ověřit. <a href="https://ppropo.mpsv.cz/VIII32Nerovnomernerozvrzenipraco" target="_blank" rel="noopener">Pravidla vyrovnávacího období · MPSV</a></p><footer><button type="button" class="outline" id="clearBalancing">Zrušit zvolené období</button><button type="submit" class="primary">Uložit a zobrazit saldo</button></footer></form>';
  document.body.append(dialog);
  dialog.querySelector('.close').onclick = () => dialog.close();
  const number = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 }),
    signed = (n) => (n > 0 ? '+' : '') + number.format(n) + ' h';
  function config() {
    return {
      from: $('balancingFrom').value,
      to: $('balancingTo').value,
      extended: $('balancingExtended').checked,
    };
  }
  function results() {
    const r = calculateBalancing(getState(), config(), getEntries($('balancingMode').value)),
      root = $('balancingResult');
    root.replaceChildren();
    for (const [label, value] of [
      ['Fond období', number.format(r.target) + ' h'],
      ['Započteno bez přesčasů', number.format(r.regular) + ' h'],
      ...(r.indisposition ? [['Z toho dřívější IV', number.format(r.indisposition) + ' h']] : []),
      ['Přesčas – samostatně', number.format(r.overtime) + ' h'],
      [
        'SmV – pouze evidence vyrovnání',
        r.shiftOffDays + ' dnů · ' + number.format(r.shiftOffHours) + ' h',
      ],
      ['Saldo období', signed(r.balance)],
    ]) {
      const row = document.createElement('div');
      row.className = 'salary-detail-row';
      const name = document.createElement('span'),
        amount = document.createElement('strong');
      name.textContent = label;
      amount.textContent = value;
      row.append(name, amount);
      root.append(row);
    }
    $('balancingStatus').textContent =
      (r.balance === 0
        ? 'Fond období je podle záznamů vyrovnaný.'
        : r.balance > 0
          ? 'Započteno nad fond období.'
          : 'Započteno méně než fond období.') +
      (r.invalid ? ' Některé záznamy nemají platné časy.' : '');
  }
  function open() {
    const state = getState(),
      p = getPeriod(),
      [y, m] = p.split('-').map(Number),
      saved = normalizeBalancingPeriod(state.balancingPeriod);
    $('balancingFrom').value = saved?.from || p + '-01';
    $('balancingTo').value = saved?.to || localIso(new Date(y, m, 0));
    $('balancingExtended').checked = saved?.extended || false;
    $('balancingMode').value = getMode();
    try {
      results();
    } catch (e) {
      $('balancingStatus').textContent = e.message;
    }
    dialog.showModal();
  }
  $('balancingForm').onsubmit = (e) => {
    e.preventDefault();
    if (!e.target.reportValidity()) return;
    try {
      calculateBalancing(getState(), config(), getEntries($('balancingMode').value));
      getState().balancingPeriod = normalizeBalancingPeriod(config());
      if (persist('Vyrovnávací období')) results();
    } catch (error) {
      $('balancingStatus').textContent = error.message;
    }
  };
  $('balancingMode').onchange = () => {
    try {
      results();
    } catch (e) {
      $('balancingStatus').textContent = e.message;
    }
  };
  $('clearBalancing').onclick = () => {
    getState().balancingPeriod = null;
    if (persist('Zrušení vyrovnávacího období')) dialog.close();
  };
  for (const [root, id] of [
    [$('calendarActionItems'), 'openBalancing'],
    [$('overviewExtras'), 'overviewBalancing'],
  ]) {
    const b = document.createElement('button');
    b.id = id;
    b.type = 'button';
    b.className = 'outline';
    b.textContent = 'SmV · vyrovnávací období';
    b.onclick = open;
    root.append(b);
  }
  return {
    render() {
      const c = getState().balancingPeriod;
      if (balanceCoversMonth(c, getPeriod())) {
        const p = getCalculation(getPeriod());
        $('calMissingLabel').textContent = 'Saldo měsíce ve vyrovnávacím období';
        $('calMissing').textContent = signed(p.regular - p.fund.total);
      }
      const current = localIso().slice(0, 7);
      if (balanceCoversMonth(c, current)) {
        const p = getCalculation(current);
        $('fundInfo').textContent = 'Saldo měsíce ' + signed(p.regular - p.fund.total);
        $('remainingLabel').textContent = 'Saldo měsíce ve vyrovnávacím období';
        $('remaining').textContent = signed(p.regular - p.fund.total);
      }
    },
  };
}
