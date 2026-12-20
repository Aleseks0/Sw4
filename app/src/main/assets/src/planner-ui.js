import { requestPlanTotals } from './leave-range.js?v=1.0.110';
import { openSignaturePad } from './signature-pad.js?v=1.0.110';
import { mountMonthlyOvertime } from './monthly-overtime-ui.js?v=1.0.110';
import { normalizeUserProfile, unitLabel } from './user-profile.js?v=1.0.110';
import { drawDocumentRequest } from './document-requests.js?v=1.0.110';
import {
  restAroundDay,
  simulateReplacement,
  requestDates,
  requestText,
} from './planner-tools.js?v=1.0.110';
import { shiftHours, overtimeHours } from './model.js?v=1.0.110';
import { monthChecklist } from './insights.js?v=1.0.110';
import { appendOpenLink } from './checklist-link.js?v=1.0.110';
import { SHIFT_TYPES } from './data.js?v=1.0.110';
import { canvasPDF } from './schedule-export.js?v=1.0.110';
const $ = (id) => document.getElementById(id),
  el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
const fmt = (n) => Number(n).toLocaleString('cs-CZ', { maximumFractionDigits: 2 }),
  when = (n) =>
    new Date(n).toLocaleString('cs-CZ', {
      day: 'numeric',
      month: 'numeric',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
const choices = [
  ['overtime', 'Vhodný přesčas'],
  ['swap', 'Změna směny'],
  ['rest', 'Volno mezi směnami'],
  ['request', 'Žádost do PDF'],
  ['payslip', 'Porovnat výplatní pásku'],
  ['close', 'Kontrola před uzavřením'],
];
export function setupPlanner({
  getState,
  getPeriod,
  getEntries,
  getDay,
  openOvertime,
  updateOvertime,
  saveReplacement,
  openSalary,
  openLock,
  openConfirmation,
  openRest,
  openDate,
  exportPDF,
  extraTools = [],
  openAttachments,
}) {
  const dialog = el('dialog');
  dialog.id = 'plannerDialog';
  dialog.innerHTML =
    '<div class="dialog-body"><header><h2>Plánování a žádosti</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><label>Co potřebujete?<select id="plannerSection"></select></label><div id="plannerContent"></div></div>';
  document.body.append(dialog);
  dialog.querySelector('.close').onclick = () => dialog.close();
  for (const [value, label] of choices.concat(extraTools))
    $('plannerSection').add(new Option(label, value));
  function button(root, text, fn, id) {
    const b = el('button', text, 'outline');
    b.type = 'button';
    if (id) b.id = id;
    b.onclick = fn;
    root.append(b);
    return b;
  }
  const kind = el('label', 'Typ přesčasu');
  const type = el('select');
  type.name = 'type';
  type.add(new Option('Denní', 'daily'));
  type.add(new Option('Noční (včetně rozdělení mezi měsíce)', 'night'));
  kind.append(type);
  $('overtimeForm').querySelector('footer').before(kind);
  let monthlyTool = null;
  dialog.addEventListener('close', () => monthlyTool?.stop());
  const launch = (section = 'overtime', date) => {
    const extra = extraTools.find((item) => item[0] === section);
    if (extra) {
      dialog.close();
      extra[2]();
      return;
    }
    selected = date || getPeriod() + '-01';
    $('plannerSection').value = section;
    show();
    dialog.showModal();
  };
  let selected = '';
  function dayValue() {
    return selected || getDay() || getPeriod() + '-01';
  }
  function status(root, fn) {
    try {
      return fn();
    } catch (e) {
      root.textContent = e.message;
    }
  }
  function show() {
    monthlyTool?.stop();
    monthlyTool = null;
    const extra = extraTools.find((item) => item[0] === $('plannerSection').value);
    if (extra) {
      dialog.close();
      extra[2]();
      return;
    }
    const root = $('plannerContent');
    root.replaceChildren();
    const section = $('plannerSection').value;
    if (section === 'overtime') {
      monthlyTool = mountMonthlyOvertime(root, {
        getState,
        getPeriod,
        onSelect: (offer) => {
          dialog.close();
          openOvertime(offer.draft.date);
          const f = $('overtimeForm');
          f.elements.date.value = offer.draft.date;
          f.elements.type.value = offer.draft.type;
          f.elements.start.value = offer.draft.start;
          f.elements.hours.value = offer.draft.length;
          f.elements.breakMode.value = 'custom';
          f.elements.breakMinutes.value = 0;
          f.elements.breakPaid.checked = false;
          f.elements.breakStart.value = '';
          updateOvertime();
        },
      });
    }
    if (section === 'rest') {
      root.innerHTML =
        '<label>Den<input type="date" id="restDay"></label><div id="restDayResult"></div>';
      const showRest = () =>
        status($('restDayResult'), () => {
          const output = $('restDayResult');
          output.replaceChildren();
          const gaps = restAroundDay(getEntries(), $('restDay').value);
          if (!gaps.length)
            output.append(
              el('p', 'Pro tento den není doložen celý blok volna mezi dvěma uloženými směnami.'),
            );
          for (const gap of gaps) {
            const card = el('div', '', 'planner-card');
            card.append(
              el('strong', `Volno ${fmt(gap.hours)} h`),
              el('p', when(gap.start) + ' – ' + when(gap.end)),
            );
            output.append(card);
          }
          output.append(
            el(
              'p',
              'Uvedeny jsou celé bloky zasahující do vybraného dne, i přes hranici měsíce. Volno započtené do fondu zde přerušuje odpočinek. SmV jej nepřerušuje.',
              'tariff-hint',
            ),
          );
          button(output, 'Otevřít týdenní kontrolu', () => {
            dialog.close();
            openRest();
          });
        });
      $('restDay').value = dayValue();
      $('restDay').onchange = showRest;
      showRest();
    }
    if (section === 'swap') {
      root.innerHTML =
        '<p>Nahraďte svou plánovanou směnu jiným termínem a zkontrolujte rozdíly. Potvrzenou skutečnost upravujte přes její detail. Dohodu s kolegou ani schválení zaměstnavatele aplikace nepotvrzuje.</p><form id="replacementForm" class="form-grid"><label>Původní směna<select name="source" required></select></label><label>Nový den<input name="date" type="date" required></label><label>Začátek<input name="start" type="time" required></label><label>Započtená délka (h)<input name="hours" type="number" min="0.1" max="12" step="0.1" required></label><label>Typ<select name="type"><option value="daily">Denní</option><option value="night">Noční</option></select></label><button class="primary">Zobrazit dopad</button></form><div id="replacementResult" role="status"></div>';
      const f = $('replacementForm'),
        sources = getState().shifts.filter(
          (s) =>
            ['daily', 'night'].includes(s.type) &&
            !s.actualRecorded &&
            !overtimeHours(s) &&
            s.date.startsWith(getPeriod()),
        );
      for (const s of sources)
        f.elements.source.add(new Option(`${s.date} · ${s.start} · ${fmt(shiftHours(s))} h`, s.id));
      const fill = () => {
        const s = sources.find((s) => s.id === f.elements.source.value);
        if (s) {
          for (const [key, value] of Object.entries({
            date: s.date,
            start: s.start || '06:30',
            hours: shiftHours(s),
            type: s.type,
          }))
            f.elements[key].value = value;
        }
      };
      f.elements.source.onchange = fill;
      fill();
      if (!sources.length)
        root.append(el('p', 'V tomto měsíci není nepotvrzená pracovní směna bez přesčasu.'));
      const invalidate = () => {
        $('replacementResult').replaceChildren();
      };
      f.addEventListener('input', invalidate);
      f.onsubmit = (e) => {
        e.preventDefault();
        const output = $('replacementResult');
        output.replaceChildren();
        status(output, () => {
          const params = {
              date: f.elements.date.value,
              start: f.elements.start.value,
              hours: Number(f.elements.hours.value),
              type: f.elements.type.value,
            },
            id = f.elements.source.value,
            sim = simulateReplacement(getState(), id, params);
          for (const impact of sim.impacts) {
            const card = el('div', '', 'planner-card');
            card.append(
              el('strong', impact.period),
              el(
                'p',
                `Hodiny ve fondu: ${fmt(impact.before.regular)} → ${fmt(impact.after.regular)} h. Čistá výplata: ${fmt(impact.before.net)} → ${fmt(impact.after.net)} Kč (odhad).`,
              ),
            );
            output.append(card);
          }
          if (sim.problems.length) {
            for (const problem of sim.problems) output.append(el('p', problem, 'rest-preview'));
            return;
          }
          output.append(
            el('p', 'Bez nového upozornění na odpočinek v původním plánu i skutečnosti.'),
          );
          const fingerprint = JSON.stringify(getState().shifts);
          button(
            output,
            'Potvrdit změnu v plánu',
            () =>
              status(output, () => {
                if (JSON.stringify(getState().shifts) !== fingerprint)
                  throw Error('Evidence se změnila. Zobrazte dopad znovu.');
                const fresh = simulateReplacement(getState(), id, params);
                if (fresh.problems.length) throw Error(fresh.problems.join(' '));
                saveReplacement(fresh.proposed, () => dialog.close());
              }),
            'applyReplacement',
          );
        });
      };
    }
    if (section === 'request') request(root);
    if (section === 'payslip') {
      root.append(
        el(
          'p',
          'Zadejte skutečné částky z výplatní pásky. Výpočet ukáže rozdíly v jednotlivých položkách.',
        ),
      );
      button(root, 'Otevřít porovnání za ' + getPeriod(), () => {
        dialog.close();
        openSalary(getPeriod(), true);
      });
    }
    if (section === 'close') {
      const check = monthChecklist(getState(), getPeriod());
      root.append(el('h3', getPeriod()));
      if (check.balanceNote) root.append(el('p', check.balanceNote));
      for (const text of check.items) {
        const line = el('p', '⚠ ' + text);
        appendOpenLink(line, check.targets[text], (date) => {
          dialog.close();
          openDate(date);
        });
        root.append(line);
      }
      if (!check.items.length)
        root.append(el('p', 'V uložené evidenci nebyly nalezeny nedostatky.'));
      button(root, 'Zkontrolovat a potvrdit směny', () => {
        dialog.close();
        openConfirmation();
      });
      button(root, 'Doplnit průměry a pásku', () => {
        dialog.close();
        openSalary(getPeriod());
      });
      button(root, 'Kontrola odpočinku', () => {
        dialog.close();
        openRest();
      });
      button(root, 'Pokračovat k uzavření měsíce', () => {
        dialog.close();
        openLock(getPeriod());
      });
    }
  }
  function request(root) {
    let requestSignature = null;
    root.innerHTML =
      '<p>Žádost podle dodané předlohy · A6 na šířku (148 × 105 mm), čtvrtina A4. Vytvoření dokumentu nemění směny.</p><form id="pdfRequestForm"><div class="form-grid"><label>Typ<select name="kind"><option value="vacation">Dovolená</option><option value="compensatory">Náhradní volno</option><option value="recovery">Regenerační volno</option><option value="unpaid">Neplacené volno</option><option value="swap">Žádost o změnu rozvržení pracovní doby</option></select></label><label>Jméno<input name="name" maxlength="100" required></label><label>Osobní číslo<input name="personalNumber" maxlength="40"></label><label>Datum podpisu<input name="signingDate" type="date" required><small>U zpětné žádosti můžete zvolit dřívější datum podpisu.</small></label><label>Počet směn<input name="shiftCount" type="number" min="0" step="1"></label><label>Počet hodin<input name="requestedHours" type="number" min="0" step="0.01"></label><label>Pracoviště<input name="unit" maxlength="120"></label><label>Od<input name="from" type="date" required></label><label>Do<input name="to" type="date" required></label></div><button type="button" class="outline" id="chooseRequestDays">Vybrat dny z kalendáře</button><div id="requestDayChoices" class="planner-days"></div><label>Upřesnění (u změny směny uveďte původní i nový čas a kolegu)<textarea name="note" maxlength="1000" rows="3"></textarea></label><button class="primary">Připravit náhled žádosti</button></form><p id="pdfRequestStatus" role="status"></p><div id="pdfRequestPreview"></div>';
    const f = $('pdfRequestForm');
    f.elements.signingDate.value = new Date().toLocaleDateString('sv-SE');
    f.elements.note.closest('label').hidden = true;
    const extra = document.createElement('div');
    extra.className = 'form-grid';
    extra.innerHTML =
      '<label>Původní směna<select name="oldType"><option>denní</option><option>noční</option></select></label><label>Původní datum<input name="oldDate" type="date"></label><label>Původní počet hodin<input name="oldHours" type="number" min="0" max="24" step="0.25"></label><label>Nová směna<select name="newType"><option>denní</option><option>noční</option></select></label><label>Nové datum<input name="newDate" type="date"></label><label>Nový počet hodin<input name="newHours" type="number" min="0" max="24" step="0.25"></label><label>Ze strany zaměstnavatele<input name="employerReason" maxlength="100"></label><label>Ze strany zaměstnance<input name="employeeReason" maxlength="100"></label>';
    f.querySelector('button.primary').before(extra);
    const toggle = () => {
      extra.hidden = f.elements.kind.value !== 'swap';
      for (const n of ['oldDate', 'newDate', 'oldHours', 'newHours'])
        f.elements[n].required = !extra.hidden;
    };
    f.elements.kind.addEventListener('change', toggle);
    toggle();
    button(root, 'Přílohy k žádosti', () => {
      dialog.close();
      openAttachments?.({
        kind: 'request',
        date: f.elements.from.value,
        label: (
          'Žádost: ' +
          f.elements.kind.selectedOptions[0].text +
          ' ' +
          f.elements.from.value +
          '–' +
          f.elements.to.value
        ).slice(0, 120),
      });
    });
    const profile = normalizeUserProfile(getState().userProfile, getState());
    f.elements.name.value = profile.name;
    f.elements.personalNumber.value = profile.personalNumber;
    f.elements.unit.value = unitLabel(profile);
    f.elements.unit.required = true;
    f.elements.from.value = dayValue();
    f.elements.to.value = dayValue();
    if (window.smenyRequestDraft) {
      const d = window.smenyRequestDraft;
      requestSignature = d.signatureCanvas || null;
      if (d.signingDate) f.elements.signingDate.value = d.signingDate;
      f.elements.kind.value = d.kind;
      f.elements.from.value = d.from;
      f.elements.to.value = d.to;
      f.elements.shiftCount.value = d.count;
      f.elements.requestedHours.value = d.hours;
      window.smenyRequestDraft = null;
    }
    let dayRange = '';
    const clear = () => {
      $('pdfRequestPreview').replaceChildren();
    };
    f.addEventListener('input', () => {
      requestSignature = null;
      clear();
    });
    const autoLabel = el('label', '', 'check'),
      autoTotals = el('input');
    autoTotals.type = 'checkbox';
    autoTotals.id = 'requestAutoTotals';
    autoTotals.checked = true;
    autoLabel.append(
      autoTotals,
      document.createTextNode('Počet směn a hodin automaticky z původního plánu'),
    );
    const totalHint = el('p', '', 'tariff-hint');
    totalHint.id = 'requestTotalsHint';
    $('chooseRequestDays').before(autoLabel, totalHint);
    function totals() {
      if (!autoTotals.checked) {
        totalHint.textContent = 'Počet směn a hodin zadáváte ručně.';
        return;
      }
      if (f.elements.kind.value === 'swap') {
        totalHint.textContent = 'U změny směny vyplňte původní a nový čas.';
        return;
      }
      try {
        const dates = [...$('requestDayChoices').querySelectorAll('input:checked')].map(
            (n) => n.value,
          ),
          t = requestPlanTotals(getState(), {
            from: f.elements.from.value,
            to: f.elements.to.value,
            kind: f.elements.kind.value,
            dates,
          });
        f.elements.shiftCount.value = t.count;
        f.elements.requestedHours.value = t.hours;
        totalHint.textContent = t.count
          ? `Podle ${t.matching ? 'volna a směn v původním plánu' : 'pracovních směn v původním plánu'}: ${t.count} směn · ${fmt(t.hours)} h. Samostatné přesčasy se nezapočítávají.`
          : 'Pro vybrané dny nejsou v původním plánu směny. Hodnoty můžete zadat ručně.';
      } catch (error) {
        totalHint.textContent = error.message;
      }
    }
    function chooseDays() {
      clear();
      requestSignature = null;
      const output = $('requestDayChoices');
      output.replaceChildren();
      dayRange = '';
      try {
        const dates = requestDates(f.elements.from.value, f.elements.to.value);
        dayRange = f.elements.from.value + ':' + f.elements.to.value;
        for (const date of dates) {
          const label = el('label', '', 'planner-day'),
            box = el('input');
          box.type = 'checkbox';
          box.value = date;
          box.checked = true;
          const shifts = getEntries().filter((s) => s.date === date);
          label.append(
            box,
            document.createTextNode(
              new Date(date + 'T12:00:00').toLocaleDateString('cs-CZ') +
                ' · ' +
                (shifts.map((s) => SHIFT_TYPES[s.type]).join(', ') || 'volno'),
            ),
          );
          output.append(label);
        }
        totals();
        $('pdfRequestStatus').textContent = 'Vybrané období je připravené. Dny můžete upravit.';
      } catch (error) {
        $('pdfRequestStatus').textContent = error.message;
      }
    }
    f.elements.from.onchange = f.elements.to.onchange = chooseDays;
    f.elements.kind.addEventListener('change', totals);
    autoTotals.onchange = () => {
      requestSignature = null;
      clear();
      totals();
    };
    for (const name of ['shiftCount', 'requestedHours'])
      f.elements[name].addEventListener('input', () => {
        autoTotals.checked = false;
        totals();
      });
    $('requestDayChoices').addEventListener('change', () => {
      requestSignature = null;
      clear();
      totals();
    });
    $('chooseRequestDays').onclick = chooseDays;
    const initialSignature = requestSignature;
    chooseDays();
    requestSignature = initialSignature;
    toggle();
    f.onsubmit = async (e) => {
      e.preventDefault();
      clear();
      try {
        if (dayRange !== f.elements.from.value + ':' + f.elements.to.value)
          throw Error('Nejprve vyberte dny z kalendáře.');
        const dates = [...$('requestDayChoices').querySelectorAll('input:checked')].map(
          (n) => n.value,
        );
        if (!dates.length) throw Error('Vyberte alespoň jeden den.');
        const values = {
          ...Object.fromEntries(new FormData(f)),
          dates,
          signatureCanvas: requestSignature,
        };
        values.from = [...dates].sort()[0];
        values.to = [...dates].sort().at(-1);
        if (requestDates(values.from, values.to).length !== dates.length)
          throw Error(
            'Pro formulář vyberte souvislé období. Pro oddělené termíny vytvořte samostatné žádosti.',
          );
        if (values.kind === 'swap' && !values.note)
          values.note = values.employeeReason || values.employerReason || 'Změna rozvrhu';
        requestText(values);
        const canvas = await drawDocumentRequest(values),
          preview = $('pdfRequestPreview');
        const image = el('img');
        image.src = canvas.toDataURL('image/png');
        image.alt = 'Náhled vyplněného formuláře';
        image.style.width = '100%';
        preview.append(image);
        button(
          preview,
          'Podepsat žádost',
          async () => {
            try {
              const signed = await openSignaturePad();
              if (!signed) return;
              values.signatureCanvas = signed;
              requestSignature = signed;
              const updated = await drawDocumentRequest(values);
              image.src = updated.toDataURL('image/png');
              $('pdfRequestStatus').textContent = 'Modrý podpis vložen do této žádosti.';
            } catch (error) {
              $('pdfRequestStatus').textContent = error.message;
            }
          },
          'signRequest',
        );
        button(
          preview,
          'Odstranit podpis',
          async () => {
            delete values.signatureCanvas;
            requestSignature = null;
            const updated = await drawDocumentRequest(values);
            image.src = updated.toDataURL('image/png');
          },
          'removeRequestSignature',
        );
        const layout = document.createElement('label');
        layout.textContent = 'Tisk na A4';
        const copies = document.createElement('select');
        for (const n of [1, 2, 3, 4])
          copies.add(new Option(n + ' žádost' + (n === 1 ? '' : n < 5 ? 'i' : ''), String(n)));
        layout.append(copies);
        preview.append(layout);
        const pdf = async () => {
          const form = await drawDocumentRequest(values);
          const sheet = document.createElement('canvas');
          sheet.width = 2960;
          sheet.dataset.pdfPagePixels = '2100';
          sheet.height = 2100;
          const c = sheet.getContext('2d');
          c.fillStyle = '#fff';
          c.fillRect(0, 0, 2960, 2100);
          for (let i = 0; i < Number(copies.value); i++)
            c.drawImage(form, (i % 2) * 1480, Math.floor(i / 2) * 1050, 1480, 1050);
          return canvasPDF(sheet, { pdfWidth: 841.89, pdfHeight: 595.276, margin: 0 });
        };
        for (const [mode, title] of [
          ['save', 'Uložit PDF'],
          ['share', 'Odeslat e-mailem / sdílet PDF…'],
          ['print', 'Vytisknout…'],
        ])
          button(preview, title, async () => {
            try {
              exportPDF(await pdf(), mode);
            } catch (error) {
              $('pdfRequestStatus').textContent = error.message;
            }
          });
        $('pdfRequestStatus').textContent =
          'Zkontrolujte náhled vyplněného formuláře. Tisk 100 % / skutečná velikost.';
      } catch (error) {
        $('pdfRequestStatus').textContent = error.message;
      }
    };
  }
  $('plannerSection').onchange = show;
  button($('calendarActionItems'), 'Plánování a žádosti', () => launch(), 'openPlanner');
  const overview = $('overviewExtras');
  if (overview)
    button(overview, 'Plánování a žádosti', () => {
      $('overviewMoreDialog').close();
      launch();
    });
  button($('menuPanel'), 'Plánování a žádosti', () => launch(), 'menuPlanner');
  button(
    $('dayDialog').querySelector('.dialog-body'),
    'Volno mezi směnami',
    () => {
      const date = getDay();
      $('dayDialog').close();
      launch('rest', date);
    },
    'dayRestDetails',
  );
  button(
    $('dayDialog').querySelector('.dialog-body'),
    'Žádost pro tento den',
    () => {
      const date = getDay();
      $('dayDialog').close();
      launch('request', date);
    },
    'dayPDFRequest',
  );
  return { open: launch };
}
export function drawRequest(text) {
  const canvas = document.createElement('canvas');
  canvas.width = 1480;
  canvas.height = 1050;
  const c = canvas.getContext('2d');
  c.fillStyle = '#fff';
  c.fillRect(0, 0, 1480, 1050);
  c.strokeStyle = '#111';
  c.lineWidth = 3;
  c.strokeRect(25, 25, 1430, 1000);
  c.fillStyle = '#111';
  const source = text.split('\n'),
    title = source.shift();
  let size = 40;
  c.font = 'bold ' + size + 'px serif';
  while (c.measureText(title).width > 1330) c.font = 'bold ' + --size + 'px serif';
  c.textAlign = 'center';
  c.fillText(title, 740, 92);
  c.textAlign = 'left';
  let font = 32,
    lines = [];
  do {
    c.font = font + 'px serif';
    lines = [];
    for (const line of source) {
      let part = '';
      for (const ch of line) {
        if (c.measureText(part + ch).width > 1320) {
          lines.push(part);
          part = '';
        }
        part += ch;
      }
      lines.push(part);
    }
    if (lines.length * (font + 8) <= 830) break;
    font--;
  } while (font > 12);
  const step = Math.min(font + 8, 830 / Math.max(1, lines.length));
  lines.forEach((line, i) => c.fillText(line, 70, 155 + i * step));
  return canvas;
}
