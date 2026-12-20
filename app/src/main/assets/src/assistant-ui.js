import {
  annualSummary,
  monthChecklist,
  overtimeReport,
  requestText,
  nativePayload,
} from './insights.js?v=1.0.110';
import { shiftPeriods } from './periods.js?v=1.0.110';
import { appendOpenLink } from './checklist-link.js?v=1.0.110';
import { yearStatistics } from './statistics.js?v=1.0.110';
import { renderStatistics } from './statistics-ui.js?v=1.0.110';
import { localIso, MONTHS } from './data.js?v=1.0.110';
const $ = (id) => document.getElementById(id),
  fmt = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 }),
  money = new Intl.NumberFormat('cs-CZ', {
    style: 'currency',
    currency: 'CZK',
    maximumFractionDigits: 0,
  });
export function setupAssistant({
  getState,
  getPeriod,
  persist,
  openSalary,
  openRequests,
  openDate,
  extraOptions = [],
  showExtra,
  hideExtra = () => {},
}) {
  const entry = document.createElement('div');
  entry.className = 'assistant-card';
  entry.innerHTML =
    '<button type="button" class="outline" id="openAssistant" aria-label="Přehledy a pomocník">Pomocník<span id="assistantIssueCount" class="assistant-badge" hidden></span></button><button type="button" class="outline" id="quickNextPay">Příští výplata</button>';
  document.body.append(entry);
  entry.hidden = true;
  const dialog = document.createElement('dialog');
  dialog.id = 'assistantDialog';
  dialog.innerHTML = `<div class="dialog-body"><header><h2 id="assistantTitle">Přehledy</h2><button type="button" class="close" id="closeAssistant" aria-label="Zavřít">×</button></header><label hidden>Oblast<select id="assistantSection"><option value="check">Kontrola měsíce</option><option value="overtime">Limity přesčasů</option><option value="pay">Příští výplata</option><option value="year">Roční souhrn</option><option value="stats">Statistiky</option><option value="request">Žádosti a výměny</option><option value="android">Upozornění a widget</option></select></label><div id="assistantContent"></div></div>`;
  document.body.append(dialog);
  dialog.addEventListener('close', hideExtra);
  for (const [value, text] of extraOptions) $('assistantSection').add(new Option(text, value));
  function el(tag, text, cls) {
    const node = document.createElement(tag);
    node.textContent = text;
    if (cls) node.className = cls;
    return node;
  }
  function list(root, items, targets = {}) {
    const ul = el('ul', '');
    for (const text of items) {
      const li = el('li', text);
      appendOpenLink(li, targets[text], (date) => {
        dialog.close();
        openDate(date);
      });
      ul.append(li);
    }
    root.append(ul);
  }
  function check(root, p = getPeriod()) {
    const result = monthChecklist(getState(), p);
    root.append(el('h3', 'Kontrola ' + p));
    list(
      root,
      result.items.length ? result.items : ['V zadaných údajích nebyly nalezeny nedostatky.'],
      result.targets,
    );
    root.append(
      el(
        'p',
        'Kontrola vychází z uložené evidence. Neověřuje schválení rozpisu zaměstnavatelem.',
        'tariff-hint',
      ),
    );
  }
  function show() {
    hideExtra();
    const root = $('assistantContent');
    root.replaceChildren();
    const state = getState(),
      p = getPeriod(),
      year = Number(p.slice(0, 4)),
      options = state.assistantOptions || {},
      section = $('assistantSection').value;
    if (extraOptions.some(([value]) => value === section)) {
      showExtra?.(section, root);
      return;
    }
    if (section === 'check') check(root);
    if (section === 'overtime') {
      root.innerHTML =
        '<h3>Roční přesčasy</h3><form id="limitsForm" class="settings-grid"><label>Začátek vyrovnávacího období<input name="anchor" type="date" required></label><label>Délka období<select name="weeks"><option value="26">26 týdnů</option><option value="52">52 týdnů (jen podle kolektivní smlouvy)</option></select></label><button class="primary">Uložit období</button></form><div id="limitsResult"></div>';
      const f = $('limitsForm');
      f.elements.anchor.value = options.anchor || `${year}-01-01`;
      f.elements.weeks.value = String(options.weeks === 52 ? 52 : 26);
      const report = overtimeReport(state, year, {
          anchor: f.elements.anchor.value,
          weeks: Number(f.elements.weeks.value),
        }),
        out = $('limitsResult');
      list(out, [
        `${year}: celkem ${report.total} h · nařízené ${report.ordered} h z 150 h · dohodnuté ${report.agreed} h · neurčené ${report.unknown} h.`,
        `${report.anchor} až ${report.until} (konec není zahrnut): ${report.windowHours} h / ${report.limit} h; průměr ${report.average} h týdně. Náhradní volno podle evidence: ${report.compensated} h.`,
      ]);
      list(out, report.warnings);
      out.append(
        el(
          'p',
          '§ 93 zákoníku práce: nařízené přesčasy nejvýše 8 h v jednotlivém týdnu a 150 h ročně; celkové přesčasy v průměru nejvýše 8 h týdně za 26 týdnů, za 52 jen podle kolektivní smlouvy. Přesčas s poskytnutým náhradním volnem se do průměru nezahrnuje. Z průměru se odečítají jen hodiny označené jako náhradní volno a zároveň potvrzené níže jako již poskytnuté. Období nastavte podle zaměstnavatele. Přehled zahrnuje i budoucí plán. Průměr používá celé zvolené období; nevyplněné budoucí směny neznamenají nulové přesčasy. Do období patří celý přesčas podle data začátku; roční noční přesčas se dělí mezi měsíce.',
          'tariff-hint',
        ),
      );
      const link = el('a', 'Pravidla MPSV');
      link.href = 'https://ppropo.mpsv.cz/VIII5Praceprescas';
      link.target = '_blank';
      link.rel = 'noopener';
      out.append(link);
      const table = el('div', '', 'assistant-table');
      for (const s of report.byShift) {
        const row = el('label', `${s.date} · ${s.hours} h `),
          select = el('select', '');
        select.setAttribute('aria-label', 'Způsob sjednání přesčasu ' + s.date);
        for (const [v, t] of [
          ['unknown', 'Neurčeno'],
          ['ordered', 'Nařízený'],
          ['agreed', 'Dohodnutý'],
        ]) {
          const o = el('option', t);
          o.value = v;
          select.append(o);
        }
        select.value = s.basis;
        select.disabled = shiftPeriods(state.shifts.find((x) => x.id === s.id))
          .concat(shiftPeriods(state.shifts.find((x) => x.id === s.id).planSnapshot || {}))
          .some((p) => state.closedMonths?.[p]);
        select.onchange = () => {
          const item = state.shifts.find((x) => x.id === s.id);
          if (
            [...shiftPeriods(item), ...shiftPeriods(item.planSnapshot || {})].some(
              (p) => state.closedMonths?.[p],
            )
          )
            return;
          item.overtimeBasis = select.value;
          persist('Způsob sjednání přesčasu');
          show();
        };
        row.append(select);
        const provided = el('label', 'Náhradní volno za tento přesčas již poskytnuto'),
          checkbox = el('input', '');
        checkbox.type = 'checkbox';
        checkbox.checked = Boolean(state.shifts.find((x) => x.id === s.id).overtimeLeaveProvided);
        checkbox.disabled =
          select.disabled || (state.compensatoryLinks || []).some((l) => l.sourceId === s.id);
        if (checkbox.disabled && !select.disabled)
          provided.append(document.createTextNode(' (poskytnutí podle propojeného volna)'));
        checkbox.onchange = () => {
          if (checkbox.disabled) return;
          state.shifts.find((x) => x.id === s.id).overtimeLeaveProvided = checkbox.checked;
          persist('Poskytnutí náhradního volna');
          show();
        };
        provided.prepend(checkbox);
        row.append(provided);
        table.append(row);
      }
      out.append(table);
      f.onsubmit = (e) => {
        e.preventDefault();
        state.assistantOptions = {
          ...options,
          anchor: f.elements.anchor.value,
          weeks: Number(f.elements.weeks.value),
        };
        persist('Vyrovnávací období');
        show();
      };
    }
    if (section === 'pay') {
      const now = new Date(),
        current = localIso(now).slice(0, 7),
        calc = annualSummary(state, now.getFullYear())[now.getMonth()];
      root.append(el('h3', 'Příští výplata za ' + current));
      list(root, [
        `Odhad čistého: ${money.format(calc.net)}`,
        `Hrubý plat: ${money.format(calc.gross)} · příplatky: ${money.format(calc.premiums)}`,
        `Přesčas: ${calc.overtime} h · tarifní část ${money.format(calc.overtimeWages)} · příplatek ${money.format(calc.overtimePremium)}`,
        `Potvrzená skutečnost: ${calc.confirmed} z ${calc.total} záznamů.`,
      ]);
      root.append(
        el(
          'p',
          'Předpokládá výplatu za aktuální měsíc v následujícím měsíci. U nepotvrzených směn používá plán. Skutečný výplatní termín určuje zaměstnavatel.',
          'tariff-hint',
        ),
      );
      const b = el('button', 'Podrobný výpočet', 'primary');
      b.onclick = () => {
        dialog.close();
        openSalary(current);
      };
      root.append(b);
    }
    if (section === 'stats') {
      const label = el('label', 'Rok'),
        select = el('select', '');
      select.id = 'statsYear';
      const years = new Set([
        year,
        new Date().getFullYear(),
        ...state.shifts.map((s) => Number(s.date.slice(0, 4))).filter(Number.isFinite),
      ]);
      for (const y of [...years].sort()) {
        const o = el('option', String(y));
        o.value = y;
        select.append(o);
      }
      select.value = String(year);
      label.append(select);
      const result = el('div', '', 'stats');
      const draw = () => renderStatistics(result, yearStatistics(getState(), Number(select.value)), money);
      select.onchange = draw;
      root.append(label, result);
      draw();
      return;
    }
    if (section === 'year') {
      const label = el('label', 'Rok'),
        select = el('select', '');
      select.id = 'summaryYear';
      const years = new Set([
        year,
        new Date().getFullYear(),
        ...state.shifts.map((s) => Number(s.date.slice(0, 4))),
      ]);
      for (const y of [...years].sort()) {
        const o = el('option', String(y));
        o.value = y;
        select.append(o);
      }
      select.value = String(year);
      label.append(select);
      root.append(label);
      const result = el('div', '');
      root.append(result);
      function draw() {
        result.replaceChildren();
        const rows = annualSummary(state, Number(select.value)),
          data = rows.filter((r) => r.hasData);
        list(result, [
          `Evidence ${fmt.format(data.reduce((n, r) => n + r.hours, 0))} h · skutečně odpracováno ${fmt.format(data.reduce((n, r) => n + r.worked, 0))} h · přesčasy ${fmt.format(data.reduce((n, r) => n + r.overtime, 0))} h`,
          `Náhrady ${fmt.format(data.reduce((n, r) => n + r.replacementHours, 0))} h · odhad čistého za měsíce s evidencí ${money.format(data.reduce((n, r) => n + r.net, 0))}`,
        ]);
        const modeLabel = el('label', 'Graf'),
          mode = el('select', '');
        for (const [key, name] of [
          ['worked', 'Odpracované hodiny'],
          ['overtime', 'Přesčasy'],
          ['absenceTotal', 'Volno započtené do fondu'],
          ['net', 'Odhad čistého příjmu'],
        ]) {
          const o = el('option', name);
          o.value = key;
          mode.append(o);
        }
        modeLabel.append(mode);
        result.append(modeLabel);
        const chart = el('div', '', 'assistant-chart');
        chart.setAttribute('role', 'img');
        chart.setAttribute('aria-label', 'Měsíční srovnání s hodnotami');
        result.append(chart);
        function bars() {
          chart.replaceChildren();
          const max = Math.max(1, ...data.map((r) => r[mode.value]));
          for (const r of rows) {
            const row = el('div', '', 'assistant-bar'),
              name = el('span', MONTHS[Number(r.period.slice(5)) - 1]),
              bar = el('i', ''),
              value = el(
                'span',
                r.hasData
                  ? mode.value === 'net'
                    ? money.format(r.net)
                    : fmt.format(r[mode.value]) + ' h'
                  : 'bez evidence',
              );
            bar.style.width = (r.hasData ? (r[mode.value] / max) * 100 : 0) + '%';
            const track = el('div', '');
            track.append(bar);
            row.append(name, track, value);
            row.title = r.closed ? 'Uzavřený měsíc' : 'Odhad podle evidence a plánu';
            row.tabIndex = 0;
            row.onclick = () => {
              dialog.close();
              openSalary(r.period);
            };
            row.onkeydown = (e) => {
              if (e.key === 'Enter') row.click();
            };
            chart.append(row);
          }
        }
        mode.onchange = bars;
        bars();
        result.append(
          el(
            'p',
            'Zvolte měsíc pro detail. Otevřené měsíce jsou odhady; měsíce bez evidence se do součtu příjmů nezahrnují.',
            'tariff-hint',
          ),
        );
      }
      select.onchange = draw;
      draw();
    }
    if (section === 'request') {
      const pdfButton = el('button', 'Žádost s výběrem dnů · PDF / tisk', 'primary');
      pdfButton.type = 'button';
      pdfButton.onclick = () => {
        dialog.close();
        openRequests?.();
      };

      root.innerHTML =
        '<form id="requestForm" class="settings-grid"><label>Žádost<select name="type"><option value="vacation">Dovolená</option><option value="swap">Výměna směny</option></select></label><label>Od / moje směna<input name="from" type="date" required></label><label>Do / směna kolegy<input name="to" type="date" required></label><label>Kolega či kolegyně<input name="colleague" maxlength="100"></label><label>Čas směny<input name="shift" placeholder="např. 6:30–19:00" maxlength="80"></label><label>Poznámka<textarea name="note" maxlength="1000"></textarea></label><button class="primary">Připravit text</button></form><label>Text ke sdílení<textarea id="requestResult" rows="7" readonly></textarea></label><div class="actions"><button type="button" class="outline" id="copyRequest">Kopírovat</button><button type="button" class="primary" id="shareRequest">Sdílet…</button></div><p id="requestStatus" role="status"></p><p class="tariff-hint">Připravení žádosti nemění plán. Příjemce vyberete sami při sdílení.</p>';
      root.prepend(pdfButton);
      const f = $('requestForm');
      f.elements.from.value = f.elements.to.value = p + '-01';
      f.onsubmit = (e) => {
        e.preventDefault();
        try {
          $('requestResult').value = requestText(Object.fromEntries(new FormData(f)));
          $('requestStatus').textContent = 'Text připraven.';
        } catch (error) {
          $('requestStatus').textContent = error.message;
        }
      };
      $('copyRequest').onclick = async () => {
        try {
          if (!$('requestResult').value) throw Error('Nejprve připravte text.');
          if (window.SmenyAssistant?.copyText)
            window.SmenyAssistant.copyText($('requestResult').value);
          else await navigator.clipboard.writeText($('requestResult').value);
          $('requestStatus').textContent = 'Text zkopírován.';
        } catch (e) {
          $('requestStatus').textContent = e.message;
        }
      };
      $('shareRequest').onclick = async () => {
        const text = $('requestResult').value;
        if (!text) {
          $('requestStatus').textContent = 'Nejprve připravte text.';
          return;
        }
        try {
          if (window.SmenyAssistant?.shareText) window.SmenyAssistant.shareText(text);
          else if (navigator.share) await navigator.share({ text, title: 'Žádost – Směny' });
          else $('requestStatus').textContent = 'Sdílení není dostupné. Použijte Kopírovat.';
        } catch (e) {
          $('requestStatus').textContent = 'Sdílení bylo zrušeno nebo není dostupné.';
        }
      };
    }
    if (section === 'android') {
      root.innerHTML =
        '<h3>Upozornění před směnou</h3><form id="notificationForm"><label class="check"><input name="notifications" type="checkbox"> Zapnout upozornění</label><div class="settings-grid">' +
        [
          ['daily', 'Denní'],
          ['night', 'Noční'],
          ['overtime', 'Samostatný přesčas'],
        ]
          .map(
            ([k, t]) =>
              `<label class="check"><input name="${k}Enabled" type="checkbox"> ${t}</label><label>Minut předem<input name="${k}Minutes" type="number" min="0" max="10080" required></label>`,
          )
          .join('') +
        '</div><button class="primary">Uložit upozornění</button></form><p id="nativeStatus" role="status"></p><h3>Widget na plochu</h3><p>Nejbližší směna, čas do začátku a hodiny aktuálního měsíce. Klepnutí otevře aplikaci.</p><button type="button" class="outline" id="pinWidget">Přidat widget</button><p class="tariff-hint">Widget lze také přidat podržením prstu na ploše → Widgety → Směny nové. Odpočet se obnovuje přibližně po 30 minutách. Plánuje se nejbližších 60 upozornění, další se doplní po otevření aplikace. Upozornění mohou systémové úspory baterie zpozdit. Po změně rozpisu se aktualizují automaticky; po vynuceném zastavení otevřete aplikaci znovu.</p>';
      const f = $('notificationForm');
      f.elements.notifications.checked = Boolean(options.notifications);
      for (const k of ['daily', 'night', 'overtime']) {
        f.elements[k + 'Enabled'].checked = options[k + 'Enabled'] !== false;
        f.elements[k + 'Minutes'].value = options[k + 'Minutes'] ?? 60;
      }
      $('nativeStatus').textContent = window.SmenyAssistant
        ? 'Nastavení se použije pro Android.'
        : 'Upozornění a widget jsou dostupné v aplikaci pro Android.';
      f.onsubmit = (e) => {
        e.preventDefault();
        const next = { ...options, notifications: f.elements.notifications.checked };
        for (const k of ['daily', 'night', 'overtime']) {
          next[k + 'Enabled'] = f.elements[k + 'Enabled'].checked;
          next[k + 'Minutes'] = Number(f.elements[k + 'Minutes'].value);
        }
        state.assistantOptions = next;
        persist('Nastavení upozornění');
        if (next.notifications) window.SmenyAssistant?.requestNotifications();
        $('nativeStatus').textContent = window.SmenyAssistant
          ? 'Uloženo. Povolení oznámení ověřte v nastavení Androidu.'
          : 'Uloženo pro použití v Androidu.';
      };
      $('pinWidget').onclick = () => {
        if (window.SmenyAssistant) window.SmenyAssistant.pinWidget();
        else $('nativeStatus').textContent = 'Widget přidáte z aplikace pro Android.';
      };
    }
  }
  let lastNative = '';
  function render() {
    const state = getState(),
      result = monthChecklist(state, getPeriod());
    const report = overtimeReport(state, Number(getPeriod().slice(0, 4)), state.assistantOptions),
      count = result.items.length + report.warnings.length;
    const badge = $('assistantIssueCount');
    badge.hidden = !count;
    badge.textContent = String(count);
    $('openAssistant').title = count
      ? `${count} bodů k ověření v kontrolách měsíce a přesčasů`
      : 'Přehledy, kontroly a nástroje';
    try {
      const payload = JSON.stringify(nativePayload(state));
      if (payload !== lastNative && window.SmenyAssistant) {
        window.SmenyAssistant.sync(payload);
        lastNative = payload;
      }
    } catch {}
  }
  $('openAssistant').onclick = () => {
    show();
    dialog.showModal();
  };
  $('quickNextPay').onclick = () => {
    $('assistantSection').value = 'pay';
    show();
    dialog.showModal();
  };
  $('closeAssistant').onclick = () => dialog.close();
  $('assistantSection').onchange = show;
  return {
    render,
    checklist: monthChecklist,
    open(section) {
      $('assistantSection').value = section;
      $('assistantTitle').textContent =
        $('assistantSection').selectedOptions[0]?.textContent || 'Přehled';
      show();
      dialog.showModal();
    },
  };
}
