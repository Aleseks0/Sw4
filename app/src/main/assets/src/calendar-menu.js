const $ = (id) => document.getElementById(id);
const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
export function setupCalendarMenu({ getState, getPeriod, openOvertime, openBulkEdit }) {
  const details = $('calendarActions'),
    root = $('calendarActionItems'),
    summary = details.querySelector('summary');
  summary.setAttribute('aria-label', 'Možnosti měsíce');
  const planned = $('openPlannedRequests'),
    attachments = $('openCalendarAttachments'),
    mode = $('calendarMode').closest('.calendar-mode');
  const hidden = el('div');
  hidden.hidden = true;
  hidden.id = 'calendarMenuData';
  hidden.append($('calMissing').parentElement);
  document.body.append(hidden);
  $('openPlanner')?.remove();
  $('openQuickDay')?.remove();
  const today = $('todayMonth');
  today.textContent = 'Dnes';
  today.setAttribute('aria-label', 'Přejít na aktuální měsíc');
  $('prevMonth').before(today);
  const tools = el('section', '', 'menu-group');
  tools.id = 'planningMenuTools';
  tools.append(el('h2', 'NÁSTROJE PLÁNOVÁNÍ', 'section-kicker'));
  for (const id of [
    'openOvertimeGoal',
    'openBalancing',
    'compareMonthOvertime',
    'calendarImport',
    'openRestCheck',
  ]) {
    const b = $(id);
    b.classList.add('menu-link');
    tools.append(b);
  }
  $('themeChoice').closest('section').before(tools);
  const main = el('div', '', 'month-menu-screen'),
    edit = el('div', '', 'month-menu-screen'),
    pdf = el('div', '', 'month-menu-screen');
  main.id = 'monthMenuMain';
  edit.id = 'monthMenuEdit';
  pdf.id = 'monthMenuPDF';
  // Move existing controls with their listeners so all validation stays intact.
  const lock = $('monthLock'),
    confirm = $('openBulkConfirmation'),
    history = $('openChangeHistory'),
    remove = $('deleteCalendarMonth'),
    exportSchedule = $('openScheduleExport');
  function decorate(b, title, note, icon) {
    b.classList.add('month-menu-action');
    b.replaceChildren();
    const badge = el('span', '', 'month-menu-icon'),
      words = el('span', '', 'month-menu-copy');
    const icons = {
      '▤': '<rect x="5" y="3" width="14" height="18" rx="2"/><path d="M8 8h8M8 12h8M8 16h5"/>',
      '+': '<path d="M12 5v14M5 12h14"/>',
      '✎': '<path d="m4 20 1-5L16 4l4 4L9 19Z M14 6l4 4"/>',
      '↗': '<path d="M14 3h7v7M10 14 21 3M10 4H4a1 1 0 0 0-1 1v15a1 1 0 0 0 1 1h15a1 1 0 0 0 1-1v-6"/>',
      '◇': '<rect x="5" y="10" width="14" height="11" rx="2"/><path d="M8 10V6a4 4 0 0 1 8 0v4M12 14v3"/>',
      '≡': '<path d="M8 6h12M8 12h12M8 18h12M3 6h1M3 12h1M3 18h1"/>',
      '✓': '<path d="m5 12 4 4L19 6"/>',
      '↶': '<path d="M4 3v6h6M4 9a8 8 0 1 1 2 10"/>',
      '×': '<path d="m6 6 12 12M18 6 6 18"/>',
      '⌁': '<path d="m9 15 7-7a3 3 0 0 1 4 4L10 22a5 5 0 0 1-7-7L14 4a4 4 0 0 1 6 6l-9 9"/>',
    };
    badge.innerHTML = '<svg viewBox="0 0 24 24">' + (icons[icon] || icons['▤']) + '</svg>';
    badge.setAttribute('aria-hidden', 'true');
    words.append(el('strong', title));
    if (note) words.append(el('small', note));
    b.append(badge, words, el('span', '›', 'month-menu-chevron'));
    return b;
  }
  function leaf(parent, b, title, note, icon) {
    decorate(b, title, note, icon);
    b.dataset.monthMenuLeaf = '';
    parent.append(b);
    return b;
  }
  function action(parent, id, title, note, icon, fn, isLeaf = true) {
    const b = el('button');
    b.type = 'button';
    b.id = id;
    b.onclick = fn;
    if (isLeaf) return leaf(parent, b, title, note, icon);
    decorate(b, title, note, icon);
    parent.append(b);
    return b;
  }
  function header(parent, title, back) {
    const h = el('div', '', 'month-menu-header');
    if (back) {
      const b = el('button', '‹', 'month-menu-back');
      b.type = 'button';
      b.setAttribute('aria-label', 'Zpět na možnosti měsíce');
      b.onclick = () => show('main');
      h.append(b);
    }
    const words = el('div');
    words.append(el('strong', title), el('small', '', 'month-menu-period'));
    h.append(words);
    parent.append(h);
  }
  header(main, 'Možnosti měsíce');
  header(edit, 'Upravit směny', true);
  header(pdf, 'PDF a sdílení', true);
  leaf(main, planned, 'Žádosti z volna', 'Vyplnit, podepsat a vytisknout', '▤');
  action(
    main,
    'calendarFindOvertime',
    'Najít přesčas',
    'Denní 6:30 / noční 18:30',
    '+',
    openOvertime,
  );
  action(
    main,
    'calendarEditActions',
    'Upravit směny',
    'Hromadné úpravy a potvrzení',
    '✎',
    () => show('edit'),
    false,
  );
  action(
    main,
    'calendarPDFOptions',
    'PDF a sdílení',
    'Rozpis a přílohy',
    '↗',
    () => show('pdf'),
    false,
  );
  lock.classList.add('month-menu-separated');
  leaf(main, lock, 'Uzavřít měsíc', 'Kontrola evidence před uzavřením', '◇');
  const modeBox = el('div', '', 'month-menu-mode');
  modeBox.append(el('span', 'Zobrazení kalendáře'));
  const toggle = el('div', '', 'month-menu-toggle');
  const select = $('calendarMode');
  select.hidden = true;
  select.tabIndex = -1;
  mode.hidden = true;
  hidden.append(mode);
  for (const [value, text] of [
    ['effective', 'Skutečnost a plán'],
    ['plan', 'Původní plán'],
  ]) {
    const b = el('button', text);
    b.type = 'button';
    b.dataset.calendarDisplay = value;
    b.onclick = () => {
      select.value = value;
      select.dispatchEvent(new Event('change', { bubbles: true }));
      refreshMode();
    };
    toggle.append(b);
  }
  function refreshMode() {
    for (const b of toggle.children) {
      const selected = b.dataset.calendarDisplay === select.value;
      b.classList.toggle('active', selected);
      b.setAttribute('aria-pressed', String(selected));
    }
  }
  select.addEventListener('change', refreshMode);
  modeBox.append(toggle);
  edit.append(modeBox);
  action(
    edit,
    'calendarBulkEdit',
    'Hromadně upravit',
    'Vybrat více dnů a změnit údaje',
    '≡',
    openBulkEdit,
  );
  leaf(edit, confirm, 'Potvrdit odpracované směny', '', '✓');
  leaf(edit, history, 'Historie změn', 'Vrátit nebo zopakovat úpravu', '↶');
  remove.classList.add('month-menu-separated', 'month-menu-danger');
  leaf(edit, remove, 'Smazat směny měsíce', 'Zobrazí potvrzení před smazáním', '×');
  leaf(pdf, exportSchedule, 'Exportovat rozpis', 'PDF, obrázek nebo kalendář ICS', '▤');
  leaf(pdf, attachments, 'Přílohy a potvrzení', 'Otevřít nebo sdílet dokument', '⌁');
  root.replaceChildren(main, edit, pdf);
  root.classList.add('calendar-menu-compact');
  function show(which) {
    main.hidden = which !== 'main';
    edit.hidden = which !== 'edit';
    pdf.hidden = which !== 'pdf';
    const [year, month] = getPeriod().split('-').map(Number),
      label = new Date(year, month - 1, 1).toLocaleDateString('cs-CZ', {
        month: 'long',
        year: 'numeric',
      });
    for (const n of root.querySelectorAll('.month-menu-period')) n.textContent = label;
    const closed = Boolean(getState().closedMonths?.[getPeriod()]);
    decorate(
      lock,
      closed ? 'Odemknout měsíc' : 'Uzavřít měsíc',
      closed ? 'Povolit změny v uzavřeném měsíci' : 'Kontrola evidence před uzavřením',
      '◇',
    );
    refreshMode();
  }
  details.addEventListener('toggle', () => {
    if (details.open) show('main');
  });
  root.addEventListener('click', (e) => {
    if (e.target.closest('[data-month-menu-leaf]')) details.open = false;
  });
  document.addEventListener('pointerdown', (e) => {
    if (details.open && !details.contains(e.target)) details.open = false;
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && details.open) {
      details.open = false;
      summary.focus();
      e.preventDefault();
    }
  });
  show('main');
}
