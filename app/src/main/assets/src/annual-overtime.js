import { overtimeReport } from './insights.js?v=1.0.110';
export function normalizeAnnualAgreements(raw) {
  return Object.fromEntries(
    Object.entries(raw && typeof raw === 'object' ? raw : {})
      .filter(
        ([year, v]) =>
          /^20\d{2}$/.test(year) &&
          v &&
          v.hours === 150 &&
          /^\d{4}-\d{2}-\d{2}$/.test(v.date || '') &&
          Number.isFinite(Date.parse(v.date + 'T12:00:00')) &&
          new Date(v.date + 'T12:00:00').toLocaleDateString('sv-SE') === v.date,
      )
      .map(([year, v]) => [year, { date: v.date, hours: 150, recordedAt: v.recordedAt || null }]),
  );
}
export function annualOvertimeStatus(state, year) {
  const report = overtimeReport(state, year, state.assistantOptions),
    actual = overtimeReport(
      { ...state, shifts: state.shifts.filter((s) => s.actualRecorded) },
      year,
      state.assistantOptions,
    ),
    agreement = normalizeAnnualAgreements(state.annualOvertimeAgreements)[year],
    warnings = [];
  if (report.ordered >= 150)
    warnings.push(
      report.ordered > 150
        ? 'Nařízené přesčasy překračují zákonných 150 h za rok.'
        : 'Dosaženo zákonných 150 h nařízeného přesčasu za rok.',
    );
  else if (report.ordered >= 135) warnings.push('Nařízené přesčasy se blíží 150 h za rok.');
  if (report.total >= 150 && !agreement)
    warnings.push('V evidenci je alespoň 150 h přesčasů. Ověřte dohodu pro další přesčasy.');
  if (agreement && report.agreed >= 150)
    warnings.push(
      'Dosažen evidovaný dohodnutý rozsah dalších 150 h. Ověřte další postup se zaměstnavatelem.',
    );
  if (report.unknown)
    warnings.push(report.unknown + ' h nemá označeno, zda jde o nařízený, nebo dohodnutý přesčas.');
  return { report, actual, agreement, warnings };
}
export function setupAnnualOvertime({ getState, persist }) {
  const $ = (id) => document.getElementById(id),
    card = document.createElement('section');
  card.className = 'planner-card';
  card.id = 'annualOvertimeCard';
  card.innerHTML =
    '<span id="annualOvertimeLabel">Přesčasy za rok</span><strong id="annualOvertimeTotal"></strong>';
  $('overviewPanel').querySelector('.fund-card').after(card);
  $('yearOvertime').closest('.overview-extra-row').hidden = true;
  const menuButton = document.createElement('button');
  menuButton.type = 'button';
  menuButton.id = 'openAnnualOvertime';
  menuButton.className = 'menu-link';
  menuButton.innerHTML =
    '<span><strong>Roční přesčasy a dohoda</strong><small>Rozpis, limity a evidence dalších 150 hodin</small></span><span>›</span>';
  $('menuPanel').querySelector('.menu-group').append(menuButton);
  const d = document.createElement('dialog');
  d.id = 'annualOvertimeDialog';
  d.innerHTML =
    '<div class="dialog-body"><header><h2>Roční přesčasy a dohoda</h2><button class="close" type="button">×</button></header><label>Rok<input id="annualOvertimeYear" type="number" min="2000" max="2100"></label><p id="annualOvertimeDetail"></p><p>150 h ročně je limit nařízeného přesčasu. Další přesčas vyžaduje dohodu; stále platí průměr nejvýše 8 h týdně za 26 týdnů, případně 52 týdnů jen podle kolektivní smlouvy. Záznam zde nenahrazuje uzavření dohody se zaměstnavatelem.</p><a href="https://ppropo.mpsv.cz/VIII5Praceprescas" target="_blank" rel="noopener">Pravidla MPSV · § 93</a><form id="annualOvertimeAgreementForm"><label>Datum již uzavřené dohody<input name="date" type="date" required></label><label class="check"><input name="confirmed" type="checkbox" required> Potvrzuji, že jsem se zaměstnavatelem uzavřel/a dohodu o dalších přesčasech v rozsahu 150 hodin pro uvedený rok.</label><button class="primary">Uložit potvrzení dohody</button><button type="button" class="outline" id="removeAnnualAgreement">Zrušit záznam dohody</button></form><p id="annualAgreementStatus" role="status"></p></div>';
  document.body.append(d);
  d.querySelector('.close').onclick = () => d.close();
  function detail() {
    const year = Number($('annualOvertimeYear').value);
    if (!Number.isInteger(year) || year < 2000 || year > 2100) return;
    const s = annualOvertimeStatus(getState(), year);
    $('annualOvertimeDetail').textContent =
      `${year}: ${s.report.total} h včetně plánu; potvrzeno ${s.actual.total} h. Nařízené ${s.report.ordered} / 150 h; dohodnuté ${s.report.agreed} h; neurčené ${s.report.unknown} h. ${s.agreement ? 'Dohoda dalších 150 h evidována od ' + s.agreement.date : 'Dohoda dalších 150 h není evidována.'}`;
    const f = $('annualOvertimeAgreementForm');
    f.elements.date.value = s.agreement?.date || new Date().toLocaleDateString('sv-SE');
    f.elements.confirmed.checked = Boolean(s.agreement);
    $('annualAgreementStatus').textContent = s.warnings.join(' ');
  }
  $('openAnnualOvertime').onclick = () => {
    $('annualOvertimeYear').value = new Date().getFullYear();
    detail();
    d.showModal();
  };
  $('annualOvertimeYear').onchange = detail;
  $('annualOvertimeAgreementForm').onsubmit = (e) => {
    e.preventDefault();
    const year = Number($('annualOvertimeYear').value),
      f = e.target;
    if (!f.reportValidity() || !Number.isInteger(year) || year < 2000 || year > 2100) return;
    const date = f.elements.date.value;
    if (date.slice(0, 4) > String(year) || date > new Date().toLocaleDateString('sv-SE')) {
      $('annualAgreementStatus').textContent =
        'Datum dohody nemůže být v budoucnosti ani po zvoleném roce.';
      return;
    }
    getState().annualOvertimeAgreements = {
      ...getState().annualOvertimeAgreements,
      [year]: { date, hours: 150, recordedAt: new Date().toISOString() },
    };
    if (persist('Evidence dohody o přesčasech')) detail();
  };
  $('removeAnnualAgreement').onclick = () => {
    const next = { ...getState().annualOvertimeAgreements };
    delete next[$('annualOvertimeYear').value];
    getState().annualOvertimeAgreements = next;
    if (persist('Zrušení evidence dohody')) detail();
  };
  return {
    render() {
      const year = new Date().getFullYear(),
        report = overtimeReport(getState(), year, getState().assistantOptions);
      $('annualOvertimeLabel').textContent = 'Přesčasy za rok ' + year;
      $('annualOvertimeTotal').textContent =
        report.total.toLocaleString('cs-CZ', { maximumFractionDigits: 2 }) + ' h';
    },
  };
}
