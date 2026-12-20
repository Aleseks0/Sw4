import { bulkEditStatus, previewBulkEdit } from './bulk-edit.js?v=1.0.110';
import { SHIFT_TYPES, localIso } from './data.js?v=1.0.110';
import { shiftHours, shiftEnd } from './model.js?v=1.0.110';
const $ = (id) => document.getElementById(id),
  el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
const describe = (s) =>
  `${s.date} · ${SHIFT_TYPES[s.type]} · ${s.type === 'shiftOff' ? 'SmV ' + (Number(s.length) || 0) + ' h (evidence)' : `${s.start || '06:30'}–${shiftEnd(s)} · ${shiftHours(s)} h`}${s.note ? ' · ' + s.note : ''}`;
export function setupBulkEdit({ getState, getPeriod, saveChanges }) {
  const dialog = el('dialog');
  dialog.id = 'bulkEditDialog';
  dialog.innerHTML =
    '<div class="dialog-body"><header><h2>Hromadná úprava plánu</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><p>Označte uložené záznamy, které chcete změnit. Potvrzená skutečnost, uzavřené měsíce a právě měřená směna jsou chráněné.</p><form id="bulkEditForm"><div class="form-grid"><label>Od<input id="bulkEditFrom" type="date" required></label><label>Do<input id="bulkEditTo" type="date" required></label></div><button type="button" class="outline" id="bulkEditToggle">Vybrat všechny dostupné</button><div id="bulkEditEntries" class="planner-days"></div><h3>Co změnit</h3><div class="form-grid"><label class="check"><input type="checkbox" name="applyType">Změnit typ</label><label>Typ<select name="type"></select></label><label class="check"><input type="checkbox" name="applyStart">Změnit začátek</label><label>Začátek<input name="start" type="time" value="06:30"></label><label class="check"><input type="checkbox" name="applyHours">Změnit započtenou délku</label><label>Hodiny<input name="hours" type="number" min="0" max="24" step="any" value="8"></label><label class="check"><input type="checkbox" name="applyNote">Změnit poznámku</label><label>Způsob<select name="noteMode"><option value="replace">Nahradit poznámku</option><option value="append">Připojit na konec</option></select></label></div><label>Poznámka<textarea name="note" maxlength="500" rows="3"></textarea></label><p class="tariff-hint">Změna času nebo délky vytvoří nový interval bez původního ručního konce. Vlastní přestávka se zachová; při změně na volno se dílčí volno a nastavení přestávky odstraní. SmV nepřidává hodiny do fondu. Přesčasy a záznamy s přiřazeným NV měňte jednotlivě.</p><button type="submit" class="primary">Zkontrolovat celý návrh</button></form><div id="bulkEditPreview" role="status"></div></div>';
  document.body.append(dialog);
  dialog.querySelector('.close').onclick = () => dialog.close();
  const form = $('bulkEditForm');
  for (const [value, label] of Object.entries(SHIFT_TYPES))
    form.elements.type.add(new Option(label, value));
  const clear = () => {
    $('bulkEditPreview').replaceChildren();
  };
  form.addEventListener('input', clear);
  function fill() {
    clear();
    const list = $('bulkEditEntries');
    list.replaceChildren();
    const from = $('bulkEditFrom').value,
      to = $('bulkEditTo').value;
    if (!from || !to || from > to) {
      list.textContent = 'Zadejte platné období Od–Do.';
      return;
    }
    const entries = getState()
      .shifts.filter((s) => s.date >= from && s.date <= to)
      .sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          String(a.start || '').localeCompare(String(b.start || '')),
      );
    for (const s of entries) {
      const row = el('label', '', 'planner-day'),
        box = el('input');
      box.type = 'checkbox';
      box.value = s.id;
      const status = bulkEditStatus(getState(), s);
      box.disabled = !status.eligible;
      const words = el('span', describe(s));
      if (!status.eligible) words.append(el('small', ' ' + status.reason));
      row.append(box, words);
      list.append(row);
    }
    if (!entries.length) list.textContent = 'V tomto období nejsou žádné uložené záznamy.';
  }
  for (const id of ['bulkEditFrom', 'bulkEditTo']) $(id).onchange = fill;
  $('bulkEditToggle').onclick = () => {
    const boxes = [...$('bulkEditEntries').querySelectorAll('input:not(:disabled)')],
      checked = boxes.some((b) => !b.checked);
    boxes.forEach((b) => (b.checked = checked));
    clear();
  };
  function sync() {
    for (const [toggle, name] of [
      ['applyType', 'type'],
      ['applyStart', 'start'],
      ['applyHours', 'hours'],
      ['applyNote', 'note'],
    ])
      form.elements[name].disabled = !form.elements[toggle].checked;
    form.elements.noteMode.disabled = !form.elements.applyNote.checked;
  }
  form.addEventListener('change', sync);
  sync();
  form.onsubmit = (e) => {
    e.preventDefault();
    const output = $('bulkEditPreview');
    output.replaceChildren();
    try {
      const ids = [...$('bulkEditEntries').querySelectorAll('input:checked')].map((n) => n.value),
        patch = {};
      if (form.elements.applyType.checked) patch.type = form.elements.type.value;
      if (form.elements.applyStart.checked) patch.start = form.elements.start.value;
      if (form.elements.applyHours.checked) patch.hours = Number(form.elements.hours.value);
      if (form.elements.applyNote.checked) {
        patch.note = form.elements.note.value;
        patch.noteMode = form.elements.noteMode.value;
      }
      const preview = previewBulkEdit(getState(), ids, patch),
        fingerprint = JSON.stringify(getState());
      output.append(el('h3', 'Náhled ' + preview.changes.length + ' změn'));
      for (const change of preview.changes) {
        const card = el('div', '', 'planner-card');
        card.append(
          el('p', 'Před: ' + describe(change.before)),
          el('p', 'Po: ' + describe(change.after)),
        );
        output.append(card);
      }
      if (preview.problems.length) {
        for (const problem of preview.problems) output.append(el('p', problem, 'rest-preview'));
        return;
      }
      output.append(
        el(
          'p',
          'Celý návrh prošel kontrolou původního plánu i skutečnosti. Kontrola vychází z uložených směn.',
        ),
      );
      const save = el('button', 'Uložit všechny změny', 'primary');
      save.type = 'button';
      save.id = 'saveBulkEdit';
      save.onclick = () => {
        try {
          if (JSON.stringify(getState()) !== fingerprint)
            throw Error('Evidence se změnila. Zkontrolujte celý návrh znovu.');
          const fresh = previewBulkEdit(getState(), ids, patch);
          if (fresh.problems.length) throw Error(fresh.problems.join(' '));
          saveChanges(fresh.proposed, () => dialog.close());
        } catch (error) {
          output.replaceChildren(el('p', error.message, 'rest-preview'));
        }
      };
      output.append(save);
    } catch (error) {
      output.textContent = error.message;
    }
  };
  function open(from, to) {
    const p = getPeriod(),
      end = new Date(p + '-01T12:00:00');
    end.setMonth(end.getMonth() + 1);
    end.setDate(0);
    form.reset();
    sync();
    $('bulkEditFrom').value = from || p + '-01';
    $('bulkEditTo').value = to || localIso(end);
    fill();
    dialog.showModal();
  }
  return { open };
}
