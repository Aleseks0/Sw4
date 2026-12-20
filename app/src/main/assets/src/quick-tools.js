import { setServiceTagFields } from './service-tags-ui.js?v=1.0.110';
import { calculate, shiftHours, shiftBounds } from './model.js?v=1.0.110';
import { cleanShift } from './productivity.js?v=1.0.110';
import { settingsForPeriod } from './periods.js?v=1.0.110';
import { holidayName, localIso, SHIFT_TYPES } from './data.js?v=1.0.110';

export function copyShiftDraft(source, date) {
  const value = new Date(date + 'T12:00:00');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || !Number.isFinite(+value) || localIso(value) !== date)
    throw Error('Zadejte platné datum.');
  if (source.type === 'holidayPaid' && !holidayName(date))
    throw Error('Placený svátek lze kopírovat pouze na den svátku.');
  const draft = cleanShift(source);
  delete draft.id;
  for (const key of Object.keys(draft))
    if (
      key.startsWith('excel') ||
      [
        'overtimeRuleParts',
        'overtimeAutoRate',
        'overtimeRuleReason',
        'actualStartAt',
        'actualEndAt',
      ].includes(key)
    )
      delete draft[key];
  draft.date = date;
  if (!holidayName(date)) {
    draft.holidayWorked = false;
    draft.holidayHours = 0;
  }
  return draft;
}
export function overtimeStartAfter(source) {
  const bounds = shiftBounds(source);
  if (!bounds || !['daily', 'night'].includes(source.type))
    throw Error('Vyberte pracovní směnu s platným koncem.');
  return { date: localIso(bounds.end), start: bounds.end.toTimeString().slice(0, 5) };
}
export function compareOvertimeVariants(state, period, entries) {
  const closed = state.closedMonths?.[period],
    shifts = closed?.shifts || entries;
  const variant = (asLeave) =>
    shifts.map((source) => {
      const s = structuredClone(source);
      s.overtimeAsLeave = asLeave;
      s.manualOvertimeAsLeave = asLeave;
      s.extraAsLeave = asLeave;
      if (s.overtimeRuleParts)
        s.overtimeRuleParts = s.overtimeRuleParts.map((p) => ({ ...p, asLeave }));
      return s;
    });
  const options = closed?.salaryHistory || state.salaryHistory?.[period] || {},
    settings = settingsForPeriod(state, period);
  const paid = calculate(variant(false), settings, period, options),
    leave = calculate(variant(true), settings, period, options);
  return { paid, leave, hours: paid.overtime, netDifference: paid.net - leave.net };
}

const $ = (id) => document.getElementById(id);
export function setupQuickTools({
  getState,
  getEntries,
  getDayEntries,
  getPeriod,
  openShift,
  openOvertime,
  updateOvertime,
  deleteShift,
}) {
  function dialog(id, title) {
    const n = document.createElement('dialog');
    n.id = id;
    n.innerHTML =
      '<div class="dialog-body"><header><h2></h2><button type="button" class="close" aria-label="Zavřít">×</button></header><div class="quick-content"></div></div>';
    n.querySelector('h2').textContent = title;
    n.querySelector('.close').onclick = () => n.close();
    document.body.append(n);
    return n;
  }
  function action(root, id, text, fn) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = 'outline quick-action';
    b.textContent = text;
    b.onclick = fn;
    root.append(b);
    return b;
  }
  const quick = dialog('quickDayDialog', 'Rychlé akce dne'),
    copy = dialog('copyShiftDialog', 'Kopírovat směnu'),
    comparison = dialog('overtimeComparisonDialog', 'Proplatit, nebo náhradní volno?');
  let selectedSource = null;
  const copyContent = copy.querySelector('.quick-content');
  copyContent.innerHTML =
    '<p>Vznikne nový plán. Před uložením se zkontroluje fond, překryvy a odpočinek.</p><form id="copyShiftForm"><label>Datum nové směny<input type="date" id="copyShiftDate" required></label><p id="copyShiftStatus" role="status"></p><button type="submit" class="primary">Pokračovat do úpravy</button></form>';
  function startCopy(source, date) {
    selectedSource = structuredClone(source);
    $('copyShiftDate').value = date || localIso();
    $('copyShiftStatus').textContent = '';
    copy.showModal();
  }
  $('copyShiftForm').onsubmit = (e) => {
    e.preventDefault();
    if (!e.target.reportValidity()) return;
    try {
      const draft = copyShiftDraft(selectedSource, $('copyShiftDate').value);
      copy.close();
      if (draft.standaloneOvertime) {
        openOvertime(draft.date);
        const f = $('overtimeForm');
        setServiceTagFields(f, draft);
        if (f.elements.type) f.elements.type.value = draft.type;
        f.elements.start.value = draft.start || '06:30';
        f.elements.hours.value = shiftHours(draft);
        f.elements.basis.value = draft.overtimeBasis || 'unknown';
        f.elements.rateChoice.value =
          draft.overtimeRateMode === 'manual' ? String(draft.overtimeManualRate) : 'auto';
        f.elements.asLeave.checked = Boolean(draft.overtimeAsLeave);
        f.elements.note.value = draft.note || '';
        if (f.elements.breakMode) {
          f.elements.breakMode.value = draft.breakMinutes == null ? 'auto' : 'custom';
          f.elements.breakMinutes.value = draft.breakMinutes ?? 30;
          f.elements.breakPaid.checked = Boolean(draft.breakPaid);
          f.elements.breakStart.value = draft.breakStart || '';
        }
        updateOvertime();
      } else openShift(draft, draft.date, 'plan');
    } catch (error) {
      $('copyShiftStatus').textContent = error.message;
    }
  };
  function after(source) {
    const point = overtimeStartAfter(source);
    openOvertime(point.date);
    const f = $('overtimeForm');
    setServiceTagFields(f, source);
    f.elements.date.value = point.date;
    f.elements.start.value = point.start;
    f.elements.note.value = 'Navazující přesčas';
    if (f.elements.breakMode) {
      f.elements.breakMode.value = 'custom';
      f.elements.breakMinutes.value = 0;
      f.elements.breakPaid.checked = false;
      f.elements.breakStart.value = '';
    }
    updateOvertime();
  }
  const note = document.createElement('label');
  note.textContent = 'Poznámka';
  const input = document.createElement('input');
  input.name = 'note';
  input.maxLength = 500;
  note.append(input);
  $('overtimeForm').querySelector('footer').before(note);
  const summary = $('shiftSummaryDialog');
  action(
    summary.querySelector('.editor-advanced'),
    'copyShiftFromDetail',
    'Kopírovat na jiný den',
    () => {
      const s = detailSource();
      if (s) {
        summary.close();
        startCopy(s);
      }
    },
  );
  const beforeButton = action(
    summary.querySelector('.editor-advanced'),
    'overtimeBeforeShift',
    'Přesčas před začátkem směny',
    () => {
      const shift = getState().shifts.find(item => item.id === summary.dataset.shiftId);
      if (!shift) return;
      summary.close();
      openOvertime(shift.date);
      const form = $('overtimeForm');
      setServiceTagFields(form, shift);
      form.elements.placement.value = shift.id;
      form.elements.placement.dispatchEvent(new Event('input',{bubbles:true}));
      form.elements.hours.focus();
    },
  );
  const afterButton = action(
    summary.querySelector('.editor-advanced'),
    'overtimeAfterShift',
    'Přesčas od konce této směny',
    () => {
      const s = detailSource();
      if (s) {
        summary.close();
        after(s);
      }
    },
  );
  function detailSource() {
    const s = getState().shifts.find((s) => s.id === summary.dataset.shiftId);
    return summary.dataset.mode === 'plan' ? s?.planSnapshot || s : s;
  }
  new MutationObserver(() => {
    const s = detailSource();
    beforeButton.hidden = !s || !['daily','night'].includes(s.type) || s.wholeOvertime || s.standaloneOvertime;
    afterButton.hidden = !s || !['daily', 'night'].includes(s.type);
  }).observe(summary, { attributes: true, attributeFilter: ['open'] });
  function showDay(date) {
    const root = quick.querySelector('.quick-content');
    root.replaceChildren();
    quick.querySelector('h2').textContent = new Date(date + 'T12:00:00').toLocaleDateString(
      'cs-CZ',
    );
    action(root, 'quickAddShift', '＋ Přidat směnu', () => {
      quick.close();
      openShift(null, date);
    });
    action(root, 'quickAddOvertime', '＋ Přidat přesčas', () => {
      quick.close();
      openOvertime(date);
    });
    action(root, 'quickAddLeave', '＋ Přidat volno', () => {
      quick.close();
      openShift(
        {
          date,
          type: 'vacation',
          length: Number(settingsForPeriod(getState(), date.slice(0, 7)).dailyHours) || 8,
          start: '06:30',
        },
        date,
        'plan',
      );
    });
    const entries = getDayEntries(date);
    for (const [i, s] of entries.entries()) {
      const label = `${SHIFT_TYPES[s.type] || 'Směna'} ${s.start || ''} · ${shiftHours(s)} h`;
      action(root, 'quickDelete' + i, 'Smazat: ' + label, () => {
        quick.close();
        deleteShift(s.id);
      });
      action(root, 'quickCopy' + i, 'Kopírovat: ' + label, () => {
        quick.close();
        startCopy(s, date);
      });
      if (['daily', 'night'].includes(s.type))
        action(root, 'quickAfter' + i, 'Přesčas po: ' + label, () => {
          quick.close();
          after(s);
        });
    }
    quick.showModal();
  }
  const grid = $('calendar');
  let hold = null,
    origin = null,
    blockUntil = 0;
  const cancel = () => {
    clearTimeout(hold);
    hold = null;
    origin = null;
  };
  grid.addEventListener('pointerdown', (e) => {
    cancel();
    blockUntil = 0;
    const day = e.target.closest('.day:not(.outside)');
    if (!day || e.button !== 0 || !e.isPrimary) return;
    origin = { x: e.clientX, y: e.clientY, id: e.pointerId };
    hold = setTimeout(() => {
      blockUntil = Date.now() + 1000;
      showDay(day.dataset.date);
      cancel();
    }, 550);
  });
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (origin && origin.id !== e.pointerId) cancel();
    },
    true,
  );
  window.addEventListener('pointermove', (e) => {
    if (origin && Math.hypot(e.clientX - origin.x, e.clientY - origin.y) > 10) cancel();
  });
  for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, cancel);
  document.addEventListener('visibilitychange', cancel);
  grid.addEventListener(
    'click',
    (e) => {
      if (Date.now() < blockUntil) {
        e.preventDefault();
        e.stopImmediatePropagation();
        blockUntil = 0;
      }
    },
    true,
  );
  grid.addEventListener('contextmenu', (e) => {
    const day = e.target.closest('.day:not(.outside)');
    if (day) {
      e.preventDefault();
      if (!quick.open) {
        cancel();
        showDay(day.dataset.date);
      }
    }
  });
  action($('calendarActionItems'), 'openQuickDay', 'Rychlé akce dne…', () =>
    showDay(localIso().startsWith(getPeriod()) ? localIso() : getPeriod() + '-01'),
  );
  function compare(period) {
    const result = compareOvertimeVariants(getState(), period, getEntries(period)),
      root = comparison.querySelector('.quick-content');
    root.replaceChildren();
    const p = document.createElement('p');
    p.textContent = `${period} · Co kdyby se všechny přesčasy tohoto měsíce (${result.hours} h) proplatily, nebo poskytly jako náhradní volno?`;
    root.append(p);
    const table = document.createElement('table');
    table.className = 'scenario-table';
    for (const cells of [
      ['Odhad', 'Proplatit', 'Náhradní volno'],
      ['Čistá výplata', result.paid.net, result.leave.net],
      ['Hrubá výplata', result.paid.gross, result.leave.gross],
    ]) {
      const row = document.createElement('tr');
      cells.forEach((v, i) => {
        const cell = document.createElement(i ? 'td' : 'th');
        cell.textContent =
          typeof v === 'number'
            ? v.toLocaleString('cs-CZ', {
                style: 'currency',
                currency: 'CZK',
                maximumFractionDigits: 0,
              })
            : v;
        row.append(cell);
      });
      table.append(row);
    }
    root.append(table);
    const note = document.createElement('p');
    note.className = 'tariff-hint';
    note.textContent = `Rozdíl čisté výplaty: ${result.netDifference.toLocaleString('cs-CZ')} Kč. Varianta volna představuje ${result.hours} h nároku místo proplacení přesčasu podle výpočtu aplikace. Budoucí termín čerpání a jeho výplata nejsou součástí porovnání. Jde o simulaci, která nemění evidenci, vazby náhradního volna ani uzavřený měsíc.`;
    root.append(note);
    comparison.showModal();
  }
  action(
    $('calendarActionItems'),
    'compareMonthOvertime',
    'Porovnat proplacení / náhradní volno',
    () => compare(getPeriod()),
  );
  return { compare };
}
