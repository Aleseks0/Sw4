import { normalizeServiceTags, serviceTagReport } from './service-tags.js?v=1.0.110';
import { SHIFT_TYPES } from './data.js?v=1.0.110';
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
const fmt = (value) => Number(value).toLocaleString('cs-CZ', { maximumFractionDigits: 2 });
export function installServiceTagFields(form) {
  if (!form || form.querySelector('[name="serviceType"]')) return;
  const details = el('details', '', 'editor-advanced wide');
  details.dataset.serviceTags = '';
  details.append(el('summary', 'Druh služby a stanoviště'));
  const grid = el('div', '', 'form-grid');
  for (const [name, title, max, placeholder] of [
    ['serviceType', 'Druh služby', 80, 'např. okrsek, doprava, mimořádná akce'],
    ['station', 'Stanoviště', 120, 'např. název okrsku či adresa'],
  ]) {
    const label = el('label', title),
      input = el('input');
    input.name = name;
    input.maxLength = max;
    input.placeholder = placeholder;
    label.append(input);
    grid.append(label);
  }
  details.append(
    grid,
    el(
      'p',
      'Volitelné značky pro hledání a souhrn. Nemění fond, odpočinek ani výpočet výplaty.',
      'tariff-hint',
    ),
  );
  const footer = form.querySelector('footer');
  if (footer) footer.before(details);
  else form.append(details);
}
export function setServiceTagFields(form, shift) {
  if (!form) return;
  installServiceTagFields(form);
  const tags = normalizeServiceTags(shift);
  for (const key of ['serviceType', 'station']) form.elements.namedItem(key).value = tags[key];
  const details = form.querySelector('[data-service-tags]');
  if (details) details.open = Boolean(tags.serviceType || tags.station);
}
export function readServiceTags(form) {
  return normalizeServiceTags({
    serviceType: form?.elements.namedItem('serviceType')?.value,
    station: form?.elements.namedItem('station')?.value,
  });
}
export function setupServiceTags({ getState, getPeriod, getEntries, openShift }) {
  const dialog = el('dialog');
  dialog.id = 'serviceTagsDialog';
  dialog.innerHTML =
    '<div class="dialog-body"><header><h2>Služby a stanoviště</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><div class="form-grid"><label>Měsíc<input id="serviceTagsPeriod" type="month" required></label><label>Druh služby<input id="serviceTagsType" maxlength="80" placeholder="Všechny služby"></label><label>Stanoviště<input id="serviceTagsStation" maxlength="120" placeholder="Všechna stanoviště"></label></div><p class="tariff-hint">Přehled používá právě zobrazenou evidenci. Započítává jen odpracované hodiny, bez lékaře, dovolené a náhradního volna. Noční směny se dělí mezi měsíce stejně jako ve výplatě.</p><div id="serviceTagsReport" aria-live="polite"></div></div>';
  document.body.append(dialog);
  const $ = (id) => dialog.querySelector('#' + id);
  dialog.querySelector('.close').onclick = () => dialog.close();
  function render() {
    const root = $('serviceTagsReport');
    root.replaceChildren();
    const period = $('serviceTagsPeriod').value;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) {
      root.append(el('p', 'Vyberte platný měsíc.'));
      return;
    }
    const report = serviceTagReport(getEntries ? getEntries() : getState().shifts, period, {
      serviceType: $('serviceTagsType').value,
      station: $('serviceTagsStation').value,
    });
    root.append(
      el(
        'p',
        `${report.totals.count} záznamů · odpracováno ${fmt(report.totals.worked)} h · z toho přesčas ${fmt(report.totals.overtime)} h`,
      ),
    );
    if (!report.entries.length) {
      root.append(el('p', 'Vybraným filtrům neodpovídají žádné odpracované směny.'));
      return;
    }
    for (const row of report.rows) {
      const card = el('div', '', 'planner-card');
      card.append(
        el('strong', row.serviceType || 'Druh služby nezadaný'),
        el('p', row.station || 'Stanoviště nezadané'),
        el(
          'p',
          `${row.count} záznamů · ${fmt(row.worked)} h · z toho přesčas ${fmt(row.overtime)} h`,
        ),
      );
      root.append(card);
    }
    const details = el('details', '', 'editor-advanced');
    details.append(el('summary', 'Jednotlivé směny'));
    for (const row of report.entries) {
      const button = el(
        'button',
        `${row.shift.date} · ${SHIFT_TYPES[row.shift.type] || 'Směna'} · ${fmt(row.worked)} h${row.overtime ? ` · P ${fmt(row.overtime)} h` : ''} · ${[row.serviceType, row.station].filter(Boolean).join(' / ') || 'bez označení'}`,
        'outline workflow-result',
      );
      button.type = 'button';
      button.onclick = () => {
        dialog.close();
        openShift?.(row.shift, row.shift.date);
      };
      details.append(button);
    }
    root.append(details);
  }
  for (const id of ['serviceTagsPeriod', 'serviceTagsType', 'serviceTagsStation'])
    $(id).addEventListener('input', render);
  return {
    open() {
      for (const [id, value] of [
        ['serviceTagsPeriod', getPeriod()],
        ['serviceTagsType', ''],
        ['serviceTagsStation', ''],
      ])
        $(id).value = value;
      render();
      dialog.showModal();
    },
    render,
  };
}
