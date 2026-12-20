import { canImportPrague6 } from './user-profile.js?v=1.0.110';
import { localIso, SHIFT_TYPES, SHIFT_CODES, CALENDAR_LEGEND } from './data.js?v=1.0.110';
import {
  shiftHours,
  shiftEnd,
  shiftBounds,
  shiftMinuteTimeline,
  leaveSummary,
  overtimeHours,
} from './model.js?v=1.0.110';
import { confirmationStatus } from './confirmation.js?v=1.0.110';
import { compensatoryLedger } from './workflow.js?v=1.0.110';
const $ = (id) => document.getElementById(id),
  el = (tag, text, cls) => {
    const n = document.createElement(tag);
    n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
export function setupNavigation({
  getState,
  getPeriod,
  switchView,
  persist,
  openShift,
  assistant,
  confirmation,
  openSalary,
  showOvertime,
  getSettingsDirty,
  resetSettingsDraft,
  setCategory,
}) {
  let category = 'pay',
    detailId = null,
    detailMode = 'effective';
  function proxy(id) {
    $(id)?.click();
  }
  function tool(section) {
    assistant.open(section);
  }
  const groups = [
    [
      'EVIDENCE A VOLNO',
      [
        ['Dovolená a další volno', 'Nárok na regeneraci, plán a čerpání', () => switchView('leave')],
        ['Kontrola měsíce', 'Chybějící údaje a podezřelé záznamy', () => tool('check')],
        ['Příští výplata', 'Odhad za letošní měsíc podle zadaných směn', () => tool('pay')],
        ['Roční souhrn', 'Měsíce roku, hodiny a výplaty', () => tool('year')],
        ['Statistiky', 'Vývoj příjmu, přesčasy a příplatkové hodiny', () => tool('stats')],
        ['Náhradní volno', 'Propojení a termíny', () => tool('credit')],
        ['Limity přesčasů', 'Nařízené, dohodnuté a průměry', () => tool('overtime')],
        ['Žádosti a výměny směn', 'Připravit text ke sdílení', () => tool('request')],
        ['Vyhledat v historii', 'Datum, druh nebo poznámka', () => tool('search')],
        ['Oblíbené směny', 'Časy a poznámky na jedno klepnutí', () => tool('templates')],
        ['Historie změn', 'Vrátit nebo zopakovat změnu', () => proxy('openChangeHistory')],
      ],
    ],
    [
      'NASTAVENÍ',
      [
        ['Plat a platnost nastavení', 'Tarif, praxe, příplatky a daně', () => settings('pay')],
        ['Pracovní režim a dovolená', 'Perioda, fond a nároky', () => settings('work')],
        ['Zámek aplikace', 'Otisk nebo zámek telefonu', () => proxy('settings-security')],
        ['Zálohy a obnova', 'Automatické kopie i ruční export', () => settings('data')],
        ['Upozornění a widget', 'Denní, noční, přesčas a odchod', () => tool('android')],
      ],
    ],
    [
      'POMOC A INFORMACE',
      [
        ['Krátký návod', 'Plán, skutečnost a značky', () => proxy('reopenQuickGuide')],
        ['O aplikaci Směny', 'Verze a autor', () => proxy('openAbout')],
      ],
    ],
  ];
  const menu = $('menuPanel');
  menu.innerHTML =
    '<header class="view-title"><div><p class="section-kicker">VŠE NA SVÉM MÍSTĚ</p><h1>Menu</h1></div></header>';
  for (const [label, items] of groups) {
    const group = el('section', '', 'menu-group'),
      heading = el('h2', label, 'section-kicker');
    group.append(heading);
    for (const [title, subtitle, fn] of items) {
      const button = el('button', '', 'menu-link');
      button.type = 'button';
      const words = el('span', '');
      words.append(el('strong', title), el('small', subtitle));
      button.append(words, el('span', '›'));
      button.onclick = fn;
      group.append(button);
    }
    menu.append(group);
  }
  const appearance = el('section', '', 'menu-group');
  appearance.innerHTML =
    '<h2 class="section-kicker">VZHLED</h2><label class="theme-choice">Barevný režim<select id="themeChoice"><option value="system">Podle telefonu</option><option value="light">Světlý · klidný přehled</option><option value="dark">Tmavý · pracovní panel</option></select></label>';
  menu.append(appearance);
  $('themeChoice').onchange = () => {
    getState().uiTheme = $('themeChoice').value;
    applyTheme();
    persist('Vzhled aplikace', false);
  };
  const todayActions = el('div', '', 'overview-priority');
  todayActions.id = 'overviewPriority';
  $('overviewPanel').querySelector('.fund-card').after(todayActions);
  const leave = el('button', '', 'menu-link overview-volno');
  leave.type = 'button';
  leave.id = 'overviewLeave';
  leave.innerHTML =
    '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 4C9 3 4 7 5 13c1 6 8 7 11 2 2-3 2-7 3-11ZM4 21l10-11"/></svg><span><strong>Volno a náhrady</strong><small id="overviewLeaveSummary"></small></span><span>›</span>';
  leave.onclick = () => switchView('leave');
  todayActions.after(leave);
  $('overviewExtras').append($('creditQuickSummary'));
  const extras = document.createElement('dialog');
  extras.id = 'overviewMoreDialog';
  extras.innerHTML =
    '<div class="dialog-body"><header><h2>Další údaje a přidání</h2><button type="button" class="close" aria-label="Zavřít">×</button></header></div>';
  extras.querySelector('.dialog-body').append($('overviewExtras'));
  extras.querySelector('.close').onclick = () => extras.close();
  document.body.append(extras);
  const more = el('button', '••• Další', 'outline overview-more');
  more.type = 'button';
  more.id = 'overviewMore';
  leave.after(more);
  more.onclick = () => extras.showModal();
  const bottom = el('div', '', 'overview-bottom');
  leave.before(bottom);
  bottom.append(leave, more);
  $('overviewExtras').prepend($('backupReminder'));
  for (const id of ['addShift', 'addOvertime'])
    $(id).addEventListener('click', () => extras.close());
  const legendDialog = document.createElement('dialog');
  legendDialog.id = 'calendarLegendDialog';
  legendDialog.innerHTML =
    '<div class="dialog-body"><header><h2>Barvy a značky</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><p>Číslo označuje délku v hodinách, například D11 nebo PVL4. P4 je přesčas 4 hodiny; příplatek 25 % nebo 50 % je uvedený pod ním. D11/PVL označuje směnu s částí volna u lékaře. ✓ potvrzená skutečnost, +2 další záznamy. Horní proužek označuje periodu. Barevné části ukazují poměr práce a volna.</p></div>';
  const legend = document.querySelector('.calendar-legend');
  legend.replaceChildren();
  for (const [type, label] of CALENDAR_LEGEND) {
    const item = el('span', '', 'legend-code ' + type);
    item.append(el('strong', SHIFT_CODES[type]), document.createTextNode(label));
    legend.append(item);
  }
  const cycle = el('span', '', 'legend-code cycle');
  cycle.id = 'cycleLegend';
  cycle.append(el('strong', '▔'), document.createTextNode('Cyklus 4/4'));
  legend.append(cycle);
  legendDialog.querySelector('.dialog-body').append(legend);
  document.body.append(legendDialog);
  legendDialog.querySelector('.close').onclick = () => legendDialog.close();
  const legendButton = el('button', 'D · N · PVL · ŘD · NV · další značky  ›', 'compact-legend');
  legendButton.type = 'button';
  legendButton.onclick = () => legendDialog.showModal();
  $('calendar').after(legendButton);
  const mode = document.querySelector('.calendar-mode');
  $('calendarActionItems').prepend(mode);
  $('calendarActionItems').append($('todayMonth'));
  $('calendarMetrics').firstElementChild.querySelector('small').textContent = 'Fond';
  $('calendarActionItems').append($('calMissing').parentElement);
  $('calendarPanel').querySelector('.calendar-card').append($('calendarRestSummary'));
  const confirm = el('button', '', 'compact-confirm');
  confirm.id = 'calendarConfirm';
  confirm.type = 'button';
  confirm.onclick = () => confirmation.openBulk();
  $('calendarPanel').querySelector('.calendar-card').append(confirm);
  $('gross').closest('article').hidden = true;
  $('overtime').closest('article').hidden = true;
  const net = $('net').closest('article');
  net.tabIndex = 0;
  net.role = 'button';
  net.setAttribute('aria-label', 'Otevřít výpočet výplaty pro aktuální měsíc');
  net.onclick = () => openSalary(localIso().slice(0, 7));
  net.onkeydown = (e) => {
    if (e.key === 'Enter') net.click();
  };
  $('hours').closest('article').querySelector('small').textContent = 'Odpracováno';
  const draft = el('div', '', 'settings-draft');
  draft.dataset.setupExclude = '';
  draft.innerHTML =
    '<p id="settingsDraftStatus" role="status"></p><button type="button" class="text-action" id="discardSettingsDraft">Zrušit rozepsané změny</button>';
  $('settingsForm').before(draft);
  $('discardSettingsDraft').onclick = () => {
    resetSettingsDraft();
    applySettingsCategory();
  };
  function settings(value) {
    category = value;
    switchView('settings');
    applySettingsCategory();
  }
  function applySettingsCategory() {
    const fields = [...$('settingsForm').querySelectorAll(':scope>fieldset')];
    fields.forEach(
      (f, i) =>
        (f.hidden =
          category === 'data' ||
          !(
            (category === 'pay' && [0, 1, 2].includes(i)) ||
            (category === 'tax' && [0, 3].includes(i)) ||
            (category === 'work' && [4, 5].includes(i))
          )),
    );
    $('settingsForm').hidden = category === 'data';
    for (const section of $('settingsPanel').querySelectorAll(
      ':scope>.backup,:scope>section.backup',
    ))
      section.hidden =
        category !== 'data' ||
        (Boolean(section.querySelector('#openExcelImport')) && !canImportPrague6(getState()));
    document
      .querySelectorAll('[data-settings-category]')
      .forEach((b) => b.classList.toggle('active', b.dataset.settingsCategory === category));
    draft.hidden = !getSettingsDirty();
    $('discardSettingsDraft').hidden = !getSettingsDirty();
    $('settingsDraftStatus').textContent = getSettingsDirty()
      ? 'Máte neuložené změny. Jiná aktualizace je nepřepíše.'
      : '';
  }
  document.querySelectorAll('[data-settings-category]').forEach(
    (b) =>
      (b.onclick = () => {
        category = b.dataset.settingsCategory;
        applySettingsCategory();
      }),
  );
  $('settingsForm').addEventListener(
    'invalid',
    (e) => {
      const field = e.target.closest('fieldset');
      if (field) {
        const index = [...$('settingsForm').querySelectorAll(':scope>fieldset')].indexOf(field);
        category = index === 3 ? 'tax' : [4, 5].includes(index) ? 'work' : 'pay';
        applySettingsCategory();
      }
    },
    true,
  );
  const summary = document.createElement('dialog');
  summary.id = 'shiftSummaryDialog';
  summary.innerHTML =
    '<div class="dialog-body"><header><div><p class="section-kicker" id="shiftDetailStatus"></p><h2 id="shiftDetailTitle"></h2></div><button type="button" class="close" aria-label="Zavřít">×</button></header><div id="shiftDetailContent" class="shift-detail-summary"></div><footer><button type="button" class="outline" id="editShiftFromDetail">Upravit skutečnost</button><button type="button" class="primary" id="confirmShiftFromDetail">Potvrdit směnu</button></footer><details class="editor-advanced"><summary>Další akce</summary><button type="button" class="text-action" id="editPlanFromDetail">Upravit původní plán</button></details></div>';
  document.body.append(summary);
  summary.querySelector('.close').onclick = () => summary.close();
  function current() {
    return getState().shifts.find((s) => s.id === detailId);
  }
  $('editShiftFromDetail').onclick = () => {
    const s = current();
    summary.close();
    if (s) openShift(s, s.date, detailMode === 'plan' ? 'plan' : 'actual');
  };
  $('editPlanFromDetail').onclick = () => {
    const s = current();
    summary.close();
    if (s) openShift(s, s.date, 'plan');
  };
  $('confirmShiftFromDetail').onclick = () => {
    summary.close();
    confirmation.openSingle(detailId);
  };
  function openShiftDetail(s, mode = 'effective') {
    detailId = s.id;
    detailMode = mode;
    summary.dataset.shiftId = s.id;
    summary.dataset.mode = mode;
    const real = current() || s,
      source = mode === 'plan' ? real.planSnapshot || s : real;
    $('shiftDetailStatus').textContent =
      mode === 'plan'
        ? 'PŮVODNÍ PLÁN'
        : source.actualRecorded
          ? '✓ POTVRZENÁ SKUTEČNOST'
          : 'ULOŽENÝ PLÁN';
    $('shiftDetailTitle').textContent = SHIFT_TYPES[source.type] || 'Směna';
    const content = $('shiftDetailContent');
    content.replaceChildren();
    for (const [label, value] of [
      ['Datum', new Date(source.date + 'T12:00:00').toLocaleDateString('cs-CZ')],
      [
        'Začátek – konec',
        source.type === 'shiftOff'
          ? 'Celodenní vyrovnávací volno'
          : `${source.start || (source.type === 'night' ? '18:30' : '06:30')}–${shiftEnd(source)}`,
      ],
      ['Započteno', shiftHours(source) + ' h'],
      ...(source.type === 'shiftOff'
        ? [['Evidence SmV', (Number(source.length) || 0) + ' h · bez přičítání do fondu']]
        : []),
      ['Přesčas', overtimeHours(source) + ' h'],
      ...(source.breakMinutes != null && ['daily', 'night'].includes(source.type)
        ? [
            [
              'Přestávka',
              `${source.breakCount > 1 ? source.breakCount + ' přestávky · celkem ' : ''}${source.breakMinutes} min · ${source.breakPaid ? 'započtená' : 'nezapočtená'}${source.breakStart ? ' od ' + source.breakStart : ''}`,
            ],
          ]
        : []),
      ...(source.doctorHours ? [['Lékař', source.doctorHours + ' h']] : []),
      ...(source.vacationHours ? [['Dovolená', source.vacationHours + ' h']] : []),
      ...(source.compensatoryHours ? [['Náhradní volno', source.compensatoryHours + ' h']] : []),
      ...(source.serviceType ? [['Druh služby', source.serviceType]] : []),
      ...(source.station ? [['Stanoviště', source.station]] : []),
      ...(source.note ? [['Poznámka', source.note]] : []),
    ]) {
      const row = el('div', '', 'salary-detail-row');
      row.append(el('span', label), el('strong', value));
      content.append(row);
    }
    if (overtimeHours(source) > 0) {
      const explain = el(
        'button',
        `Příplatek ${source.overtimeRate || 25} % · proč tato sazba?`,
        'outline',
      );
      explain.type = 'button';
      explain.onclick = () => showOvertime(source);
      content.append(explain);
    }
    const timing = shiftMinuteTimeline(source);
    if (timing?.overflowMinutes > 0)
      content.append(
        el(
          'p',
          'Započtená délka přesahuje skutečný časový úsek. Fondové hodiny jsou zachované; prémie odpovídají skutečnému intervalu. Zkontrolujte časy.',
          'rest-preview',
        ),
      );
    const status = confirmationStatus(getState(), real);
    $('confirmShiftFromDetail').hidden = Boolean(real.actualRecorded || source.type === 'shiftOff');
    $('confirmShiftFromDetail').disabled = !status.eligible;
    $('editShiftFromDetail').textContent =
      mode === 'plan'
        ? 'Upravit původní plán'
        : source.actualRecorded
          ? 'Upravit skutečnost'
          : 'Zapsat jiný průběh';
    if (!status.eligible && !source.actualRecorded)
      content.append(el('p', status.reason, 'tariff-hint'));
    summary.showModal();
  }
  function advanced(title, names) {
    const details = el('details', '', 'editor-advanced wide'),
      head = el('summary', title);
    details.append(head);
    const grid = el('div', '', 'form-grid');
    for (const name of names) {
      const input = $('shiftForm').elements.namedItem(name);
      const label = input?.closest('label');
      if (label) grid.append(label);
    }
    details.append(grid);
    $('shiftForm').querySelector('.form-grid').append(details);
    return details;
  }
  const leaveAdvanced = advanced('Přidat část volna', [
      'vacationHours',
      'compensatoryHours',
    ]),
    otAdvanced = advanced('Přesčas, svátek a příplatky', [
      'wholeOvertime',
      'overtimeBasis',
      'overtime',
      'overtimeRate',
      'overtimeAsLeave',
      'extraOvertime',
      'extraAsLeave',
      'holidayWorked',
      'holidayHours',
    ]);
  $('shiftForm').addEventListener(
    'invalid',
    (e) => {
      let details = e.target.closest('details');
      while (details) {
        details.open = true;
        details = details.parentElement.closest('details');
      }
    },
    true,
  );
  $('shiftForm').addEventListener('input', () => {
    $('confirmEditorShift').hidden = true;
  });
  $('globalSearch').onclick = () => tool('search');
  $('calendarAddShift').onclick = () =>
    openShift(null, localIso().startsWith(getPeriod()) ? localIso() : getPeriod() + '-01');
  $('calendarImport').onclick = () => proxy('openExcelImport');
  $('calendarRestSummary').onclick = () => proxy('openRestCheck');
  $('salaryCurrentMonth').onclick = () => openSalary(localIso().slice(0, 7));

  function applyTheme() {
    const choice = getState().uiTheme || 'dark';
    if (choice === 'system') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = choice;
    $('themeChoice').value = choice;
    const dark =
      choice === 'dark' ||
      (choice === 'system' && matchMedia('(prefers-color-scheme:dark)').matches);
    document.querySelector('meta[name=theme-color]').content = dark ? '#141b23' : '#f4f6ef';
  }
  function renderOverview() {
    const now = new Date(),
      state = getState(),
      today = localIso(now);
    more.textContent = $('backupReminder').hidden ? '••• Další' : '••• Další · záloha';
    const work = state.shifts.filter((s) => ['daily', 'night'].includes(s.type));
    const current = work.some((s) => {
      const i = shiftBounds(s);
      return i && i.start <= now && i.end > now;
    });
    const upcoming = work.some((s) => {
      const i = shiftBounds(s);
      return s.date === today && i && i.start > now;
    });
    const finished = work.some((s) => s.date === today);
    $('overviewTodayDate').textContent = now.toLocaleDateString('cs-CZ', {
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    });
    $('overviewGreeting').textContent = current
      ? 'Právě jste ve směně.'
      : upcoming
        ? 'Dnes vás čeká směna.'
        : finished
          ? 'Dnešní směna je za vámi.'
          : 'Dnes máte volno.';
    $('overviewTodayStatus').textContent = current
      ? 'Ve směně'
      : upcoming
        ? 'Směna'
        : finished
          ? 'Hotovo'
          : 'Volno';
    const pending = state.shifts.filter((s) => confirmationStatus(state, s).eligible);
    todayActions.replaceChildren();
    if (pending.length) {
      const b = el('button', '', 'priority-action');
      b.innerHTML =
        '<span>✓</span><span><strong>Potvrdit ' +
        pending.length +
        ' ukončených záznamů</strong><small>Zkontrolovat skutečný průběh</small></span><span>›</span>';
      b.onclick = () => confirmation.openBulk(pending.map((s) => s.date).sort()[0], today);
      todayActions.append(b);
    }
    const ls = leaveSummary(state, now.getFullYear()),
      nv = compensatoryLedger(state);
    $('overviewLeaveSummary').textContent = `Dovolená ${ls.vacationLeft} h`;
    if (nv.totals.remaining)
      $('overviewLeaveSummary').textContent += ` · NV ${nv.totals.remaining} h`;
  }
  applyTheme();
  return {
    render() {
      applyTheme();
      applySettingsCategory();
    },
    renderOverview,
    applySettingsCategory,
    showAllSettings() {
      for (const f of $('settingsForm').querySelectorAll(':scope>fieldset')) f.hidden = false;
      $('settingsForm').hidden = false;
    },
    openShiftDetail,
    editorOpened(s) {
      leaveAdvanced.open = Boolean(
        s && (Number(s.vacationHours) || Number(s.compensatoryHours)),
      );
      otAdvanced.open = Boolean(s && (overtimeHours(s) || s.holidayWorked || s.wholeOvertime));
      $('confirmEditorShift').hidden = true;
    },
    settings,
  };
}
