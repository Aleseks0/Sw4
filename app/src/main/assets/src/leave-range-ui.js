import { leaveRangeEntries, previewLeaveRange } from './leave-range.js?v=1.0.110';
import { compensatoryLedger, leaveCapacity } from './workflow.js?v=1.0.110';
import { SHIFT_TYPES } from './data.js?v=1.0.110';
import { shiftHours, leaveSummary } from './model.js?v=1.0.110';
const $ = (id) => document.getElementById(id),
  el = (tag, text, cls) => {
    const n = document.createElement(tag);
    n.textContent = text || '';
    if (cls) n.className = cls;
    return n;
  };
export function setupLeaveRange({ getState, getPeriod, saveChanges }) {
  const dialog = el('dialog');
  dialog.id = 'leaveRangeDialog';
  dialog.innerHTML =
    '<div class="dialog-body"><header><h2>Volno od–do</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><p>Změní pouze vybrané naplánované směny. Volné dny zůstanou volné, časy a započtené hodiny se převezmou z plánu.</p><form id="leaveRangeForm"><div class="form-grid"><label>Volno<select name="type"><option value="vacation">ŘD · Dovolená</option><option value="compensatory">NV · Náhradní volno</option><option value="recovery">REG · Regenerační volno</option></select></label><label>Od<input name="from" type="date" required></label><label>Do<input name="to" type="date" required></label></div><p id="leaveRangeHint" role="status"></p><div id="leaveRangeEntries" class="planner-days"></div><button type="submit" class="primary">Zkontrolovat volno</button></form><div id="leaveRangePreview" role="status"></div></div>';
  document.body.append(dialog);
  const f = $('leaveRangeForm');
  dialog.querySelector('.close').onclick = () => dialog.close();
  function clear() {
    $('leaveRangePreview').replaceChildren();
  }
  function fill() {
    clear();
    const list = $('leaveRangeEntries');
    list.replaceChildren();
    try {
      const entries = leaveRangeEntries(getState(), f.elements.from.value, f.elements.to.value);
      for (const { shift: s, eligible, reason } of entries) {
        const row = el('label', '', 'planner-day'),
          box = el('input');
        box.type = 'checkbox';
        box.value = s.id;
        box.checked = eligible;
        box.disabled = !eligible;
        row.append(
          box,
          el(
            'span',
            `${s.date} · ${SHIFT_TYPES[s.type]} · ${shiftHours(s)} h${reason ? ' · ' + reason : ''}`,
          ),
        );
        list.append(row);
      }
      $('leaveRangeHint').textContent = entries.length
        ? 'Označte směny, které chcete nahradit volnem.'
        : 'V období nejsou naplánované denní ani noční směny.';
    } catch (error) {
      $('leaveRangeHint').textContent = error.message;
    }
  }
  f.elements.from.onchange = f.elements.to.onchange = fill;
  f.addEventListener('input', clear);
  f.addEventListener('change', clear);
  f.onsubmit = (e) => {
    e.preventDefault();
    clear();
    const output = $('leaveRangePreview');
    try {
      const params = {
          from: f.elements.from.value,
          to: f.elements.to.value,
          type: f.elements.type.value,
          ids: [...$('leaveRangeEntries').querySelectorAll('input:checked:not(:disabled)')].map(
            (b) => b.value,
          ),
        },
        preview = previewLeaveRange(getState(), params),
        fingerprint = JSON.stringify(getState());
      const projected = { ...getState(), shifts: preview.proposed };
      for (const year of [
        ...new Set(preview.changes.map((c) => Number(c.after.date.slice(0, 4)))),
      ]) {
        const left = leaveSummary(projected, year);
        if (params.type === 'vacation')
          output.append(
            el(
              'p',
              `Po čerpání v roce ${year} zbývá ${Math.round((Number(projected.vacationTotal) - left.vacationUsed - left.vacationPlanned) * 100) / 100} h dovolené (podle zadaného ročního nároku).`,
            ),
          );
        if (params.type === 'recovery')
          output.append(
            el(
              'p',
              `Po čerpání v roce ${year} zbývá ${left.recoveryTotal - left.recoveryUsed - left.recoveryPlanned} směn regenerace (podle zadaného ročního nároku).`,
            ),
          );
      }
      if (params.type === 'compensatory')
        output.append(
          el(
            'p',
            `Po odečtení všech evidovaných čerpání NV orientačně zbývá ${Math.round((compensatoryLedger(projected).totals.entitled - projected.shifts.reduce((sum, s) => sum + leaveCapacity(s), 0)) * 100) / 100} h. Přiřazení přesčasů ověřte v přehledu NV.`,
          ),
        );
      output.append(
        el(
          'h3',
          `${SHIFT_TYPES[params.type]} · ${preview.changes.length} směn · ${preview.changes.reduce((sum, c) => sum + shiftHours(c.after), 0).toLocaleString('cs-CZ')} h`,
        ),
      );
      for (const c of preview.changes)
        output.append(el('p', `${c.after.date} · ${c.after.start} · ${shiftHours(c.after)} h`));
      if (preview.problems.length) {
        preview.problems.forEach((p) => output.append(el('p', p, 'rest-preview')));
        return;
      }
      const save = el('button', 'Uložit volno do plánu', 'primary');
      save.type = 'button';
      save.id = 'saveLeaveRange';
      save.onclick = () => {
        try {
          if (JSON.stringify(getState()) !== fingerprint)
            throw Error('Plán se změnil. Zkontrolujte volno znovu.');
          const fresh = previewLeaveRange(getState(), params);
          if (fresh.problems.length) throw Error(fresh.problems.join(' '));
          saveChanges(fresh.proposed, () => {
            dialog.close();
            window.smenyOfferPlannedRequests?.();
          });
        } catch (error) {
          output.replaceChildren(el('p', error.message));
        }
      };
      output.append(save);
    } catch (error) {
      output.textContent = error.message;
    }
  };
  return {
    open(date) {
      f.reset();
      f.elements.from.value = date || getPeriod() + '-01';
      f.elements.to.value = f.elements.from.value;
      fill();
      dialog.showModal();
    },
  };
}
