import { confirmationStatus, confirmShifts } from './confirmation.js?v=1.0.110';
import { SHIFT_TYPES, localIso } from './data.js?v=1.0.110';
import { shiftHours, shiftEnd } from './model.js?v=1.0.110';
const $ = (id) => document.getElementById(id),
  el = (tag, text, cls) => {
    const n = document.createElement(tag);
    n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
export function setupConfirmation({ getState, getPeriod, persist, canSave, openShift }) {
  let singleId = null;
  const single = document.createElement('dialog');
  single.id = 'confirmShiftDialog';
  single.innerHTML =
    '<div class="dialog-body"><header><h2>Potvrdit skutečnost</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><p id="confirmShiftDescription"></p><p>Potvrďte, že uložené časy odpovídají skutečnosti. Pokud směna proběhla jinak, nejprve upravte její průběh. Původní plán zůstane zachovaný.</p><p id="confirmShiftStatus" role="status"></p><footer><button type="button" class="outline" id="editBeforeConfirmation">Upravit průběh</button><button type="button" class="primary" id="confirmSingleShift">Potvrdit</button></footer></div>';
  document.body.append(single);
  single.querySelector('.close').onclick = () => single.close();
  const bulk = document.createElement('dialog');
  bulk.id = 'bulkConfirmDialog';
  bulk.innerHTML =
    '<div class="dialog-body"><header><h2>Potvrdit směny za období</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><p>Zkontrolujte uložené časy, poznámky a části volna. Potvrďte jen záznamy, které odpovídají skutečnosti. Původní plán zůstane zachovaný.</p><div class="form-grid"><label>Od<input id="bulkConfirmFrom" type="date"></label><label>Do<input id="bulkConfirmTo" type="date"></label></div><button type="button" class="outline" id="toggleBulkConfirmation">Vybrat všechny dostupné</button><div id="bulkConfirmList"></div><p id="bulkConfirmStatus" role="status"></p><footer><button type="button" class="outline" id="cancelBulkConfirmation">Zrušit</button><button type="button" class="primary" id="saveBulkConfirmation" disabled>Potvrdit vybrané</button></footer></div>';
  document.body.append(bulk);
  bulk.querySelector('.close').onclick = () => bulk.close();
  $('cancelBulkConfirmation').onclick = () => bulk.close();
  const batch = el('button', 'Potvrdit směny', 'outline');
  batch.type = 'button';
  batch.id = 'openBulkConfirmation';
  $('calendarActionItems').append(batch);
  batch.onclick = () => openBulk();
  const editor = el('button', '✓ Potvrdit odpracování', 'outline');
  editor.type = 'button';
  editor.id = 'confirmEditorShift';
  $('shiftEvidenceHint').after(editor);
  editor.onclick = () => openSingle(editor.dataset.shiftId);
  const today = el('button', '✓ Potvrdit odpracování', 'outline');
  today.type = 'button';
  today.id = 'confirmTodayShift';
  $('todayNote').after(today);
  today.hidden = true;
  today.onclick = () => openSingle(today.dataset.shiftId);
  function describe(s) {
    const pieces = [
      `${s.date} · ${SHIFT_TYPES[s.type] || s.type} · ${s.start || (s.type === 'night' ? '18:30' : '06:30')}–${shiftEnd(s)} · ${shiftHours(s)} h`,
    ];
    for (const [key, label] of [
      ['doctorHours', 'lékař'],
      ['vacationHours', 'dovolená'],
      ['compensatoryHours', 'náhradní volno'],
    ])
      if (Number(s[key]) > 0) pieces.push(`${label} ${s[key]} h`);
    if (s.note) pieces.push(s.note);
    return pieces.join(' · ');
  }
  function openSingle(id) {
    const state = getState(),
      shift = state.shifts.find((s) => s.id === id),
      status = confirmationStatus(state, shift);
    singleId = id;
    $('confirmShiftDescription').textContent = shift ? describe(shift) : 'Záznam již neexistuje.';
    $('confirmShiftStatus').textContent = status.eligible ? '' : status.reason;
    $('confirmSingleShift').disabled = !status.eligible;
    $('editBeforeConfirmation').disabled = !shift;
    single.showModal();
  }
  function save(ids, dialog, statusId) {
    try {
      const state = getState(),
        proposed = confirmShifts(state, ids);
      if (!canSave(proposed)) return;
      state.shifts = proposed;
      dialog.close();
      if ($('shiftDialog').open) $('shiftDialog').close();
      if ($('dayDialog').open) $('dayDialog').close();
      persist(`Potvrzení skutečnosti: ${ids.length} záznamů`);
    } catch (error) {
      $(statusId).textContent = error.message;
    }
  }
  $('confirmSingleShift').onclick = () => save([singleId], single, 'confirmShiftStatus');
  $('editBeforeConfirmation').onclick = () => {
    const s = getState().shifts.find((s) => s.id === singleId);
    single.close();
    if ($('shiftDialog').open) $('shiftDialog').close();
    if (s) openShift(s, s.date, 'actual');
  };
  function updateCount() {
    const available = [...$('bulkConfirmList').querySelectorAll('input:not(:disabled)')];
    $('toggleBulkConfirmation').disabled = !available.length;
    $('toggleBulkConfirmation').textContent =
      available.length && available.every((b) => b.checked)
        ? 'Zrušit výběr'
        : 'Vybrat všechny dostupné';
    const count = $('bulkConfirmList').querySelectorAll('input:checked').length;
    $('saveBulkConfirmation').disabled = !count;
    $('saveBulkConfirmation').textContent = `Potvrdit vybrané (${count})`;
  }
  function fillBulk() {
    const from = $('bulkConfirmFrom').value,
      to = $('bulkConfirmTo').value,
      list = $('bulkConfirmList');
    list.replaceChildren();
    $('bulkConfirmStatus').textContent = '';
    if (!from || !to || from > to) {
      $('bulkConfirmStatus').textContent = 'Zadejte platné období Od–Do.';
      updateCount();
      return;
    }
    const state = getState(),
      entries = state.shifts
        .filter((s) => s.date >= from && s.date <= to)
        .sort(
          (a, b) =>
            a.date.localeCompare(b.date) ||
            String(a.start || '').localeCompare(String(b.start || '')),
        );
    for (const s of entries) {
      const row = el('label', '', 'confirm-record'),
        box = el('input', '');
      box.type = 'checkbox';
      box.value = s.id;
      const status = confirmationStatus(state, s);
      box.disabled = !status.eligible;
      box.onchange = updateCount;
      const text = el('span', describe(s));
      if (!status.eligible) text.append(el('small', status.reason));
      row.append(box, text);
      list.append(row);
    }
    if (!entries.length) list.textContent = 'V tomto období nejsou žádné záznamy.';
    updateCount();
  }
  function openBulk(from, to) {
    const p = getPeriod();
    $('bulkConfirmFrom').value = from || p + '-01';
    const end = new Date(p + '-01T12:00:00');
    end.setMonth(end.getMonth() + 1);
    end.setDate(0);
    const last = localIso(end);
    $('bulkConfirmTo').value = to || (p === localIso().slice(0, 7) ? localIso() : last);
    fillBulk();
    bulk.showModal();
  }
  for (const id of ['bulkConfirmFrom', 'bulkConfirmTo']) $(id).onchange = fillBulk;
  $('toggleBulkConfirmation').onclick = () => {
    const boxes = [...$('bulkConfirmList').querySelectorAll('input:not(:disabled)')],
      checked = boxes.some((b) => !b.checked);
    boxes.forEach((b) => (b.checked = checked));
    updateCount();
  };
  $('saveBulkConfirmation').onclick = () =>
    save(
      [...$('bulkConfirmList').querySelectorAll('input:checked')].map((b) => b.value),
      bulk,
      'bulkConfirmStatus',
    );
  return {
    openSingle,
    openBulk,
    editor(id) {
      const s = getState().shifts.find((s) => s.id === id);
      editor.hidden = !s || Boolean(s.actualRecorded);
      editor.dataset.shiftId = id || '';
      editor.disabled = s ? !confirmationStatus(getState(), s).eligible : true;
      editor.title = s ? confirmationStatus(getState(), s).reason : '';
      editor.textContent =
        s && ['daily', 'night'].includes(s.type)
          ? '✓ Potvrdit odpracování'
          : '✓ Potvrdit skutečný průběh';
    },
    today(shift) {
      today.hidden = !shift || !confirmationStatus(getState(), shift).eligible;
      today.dataset.shiftId = shift?.id || '';
    },
    decorateDay(shifts) {
      [...$('dayShifts').children].forEach((button, i) => {
        const s = shifts[i];
        if (!s || s.actualRecorded) return;
        const row = el('div', '', 'day-confirm-row'),
          confirm = el('button', '✓ Potvrdit', 'outline');
        confirm.type = 'button';
        confirm.disabled = !confirmationStatus(getState(), s).eligible;
        confirm.title = confirmationStatus(getState(), s).reason;
        confirm.onclick = () => openSingle(s.id);
        button.replaceWith(row);
        row.append(button, confirm);
      });
    },
  };
}
