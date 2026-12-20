import { localIso } from './data.js?v=1.0.110';
const $ = (id) => document.getElementById(id),
  el = (tag, text, cls) => {
    const n = document.createElement(tag);
    n.textContent = text || '';
    if (cls) n.className = cls;
    return n;
  };
export function setupSimpleControls({
  getPeriod,
  getDay,
  openShift,
  openDoctor,
  openOvertime,
  openLeave,
  openRequests,
}) {
  const add = el('dialog');
  add.id = 'quickAddDialog';
  add.innerHTML =
    '<div class="dialog-body"><header><h2>Přidat do plánu</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><p id="quickAddDate"></p><div class="quick-add-options"></div></div>';
  document.body.append(add);
  add.querySelector('.close').onclick = () => add.close();
  let selected = '';
  const currentDate = () => (localIso().startsWith(getPeriod()) ? localIso() : getPeriod() + '-01');
  const launch = (date) => {
    selected = date || currentDate();
    $('quickAddDate').textContent = new Date(selected + 'T12:00:00').toLocaleDateString('cs-CZ');
    add.showModal();
  };
  for (const [id, title, description, fn] of [
    ['quickAddShift', 'Směna', 'Denní, noční nebo oblíbená směna', () => openShift(null, selected)],
    ['quickAddDoctor', 'Lékař během směny', 'Zadat počet hodin u lékaře', () => openDoctor(selected)],
    ['quickAddOvertime', 'Přesčas', 'Před směnou, po směně nebo samostatně', () => openOvertime(selected)],
    [
      'quickAddLeave',
      'Volno',
      'Dovolená, náhradní volno nebo regenerace',
      () => openLeave(selected),
    ],
  ]) {
    const b = el('button', '', 'menu-link');
    b.type = 'button';
    b.id = id;
    const text = el('span');
    text.append(el('strong', title), el('small', description));
    b.append(text, el('span', '›'));
    b.onclick = () => {
      add.close();
      fn();
    };
    add.querySelector('.quick-add-options').append(b);
  }
  const calendar = el('button', '＋ Přidat', 'primary');
  calendar.id = 'calendarQuickAdd';
  calendar.type = 'button';
  calendar.onclick = () => launch(getDay());
  $('calendarAddShift').before(calendar);
  $('calendarAddShift').hidden = $('calendarAddOvertime').hidden = true;
  $('addShift').hidden = $('addOvertime').hidden = true;
  const overview = el('button', '＋ Přidat', 'primary');
  overview.id = 'overviewQuickAdd';
  overview.type = 'button';
  overview.onclick = () => launch(localIso());
  $('overviewPanel').querySelector('.overview-bottom').before(overview);
  const requests = el('button', '', 'menu-link');
  requests.type = 'button';
  requests.id = 'openRequestWorkflow';
  requests.innerHTML =
    '<span><strong>Moje žádosti</strong><small>PDF, podpis, stav vyřízení a přílohy</small></span><span>›</span>';
  requests.onclick = openRequests;
  const firstGroup = $('menuPanel').querySelector('.menu-group');
  firstGroup.querySelector('h2').after(requests);
  const overviewRequests = requests.cloneNode(true);
  overviewRequests.id = 'overviewRequestWorkflow';
  overviewRequests.onclick = openRequests;
  $('overviewMore').closest('.overview-bottom').before(overviewRequests);
  for (const b of firstGroup.querySelectorAll('button'))
    if (b.querySelector('strong')?.textContent === 'Žádosti a výměny směn') {
      b.querySelector('strong').textContent = 'Žádost o změnu směny';
      b.querySelector('small').textContent = 'Původní a nový termín, PDF a podpis';
    }
  // Existing input nodes and their listeners are preserved when grouped.
  function compact(formId, dialogId, names, extraNodes = []) {
    const form = $(formId),
      details = el('details', '', 'simple-advanced'),
      summary = el('summary', 'Další nastavení'),
      grid = el('div', '', 'form-grid');
    details.id = formId + 'Advanced';
    details.append(summary, grid);
    form.querySelector('footer').before(details);
    for (const name of names) {
      const input = form.elements.namedItem(name),
        label = input?.closest('label');
      if (label) {
        const existing = label.closest('details');
        if (existing && existing !== details) {
          details.append(existing);
        } else if (!existing) grid.append(label);
      }
    }
    for (const node of extraNodes) if (node) details.append(node);
    const reveal = () => {
      details.open =
        (formId === 'shiftForm' &&
          $('shiftDialogTitle').textContent === 'Upravit směnu' &&
          form.elements.breakMode?.value === 'custom') ||
        names.some((name) => {
          const n = form.elements.namedItem(name);
          return (
            n &&
            (n.type === 'checkbox'
              ? n.checked
              : n.tagName === 'SELECT'
                ? !['auto', 'unknown', ''].includes(n.value)
                : Number.isFinite(Number(n.value))
                  ? Number(n.value) !== 0
                  : Boolean(n.value))
          );
        });
    };
    new MutationObserver(() => {
      if ($(dialogId).open) reveal();
    }).observe($(dialogId), { attributes: true, attributeFilter: ['open'] });
    form.addEventListener(
      'invalid',
      (e) => {
        for (let d = e.target.closest('details'); d; d = d.parentElement.closest('details'))
          d.open = true;
      },
      true,
    );
  }
  const breaks = $('shiftForm').elements.breakMode?.closest('details');
  compact(
    'shiftForm',
    'shiftDialog',
    [
      'wholeOvertime',
      'serviceType',
      'station',
      'manualEnd',
      'vacationHours',
      'compensatoryHours',
      'overtime',
      'overtimeRate',
      'overtimeAsLeave',
      'extraOvertime',
      'extraAsLeave',
      'holidayWorked',
      'holidayHours',
      'overtimeBasis',
    ],
    [breaks, $('explainShiftOvertime'), $('shiftOvertimeRule')],
  );
  compact(
    'overtimeForm',
    'overtimeDialog',
    ['serviceType', 'station', 'rateChoice', 'asLeave'],
    [$('overtimeForm').elements.breakMode?.closest('details'), $('explainDraftOvertime')],
  );
  const dayButton = el('button', '＋ Přidat', 'primary');
  dayButton.type = 'button';
  dayButton.id = 'dayQuickAdd';
  $('addDayShift').before(dayButton);
  $('addDayShift').hidden = true;
  dayButton.onclick = () => {
    const date = getDay() || currentDate();
    $('dayDialog').close();
    launch(date);
  };
  return { open: launch };
}
