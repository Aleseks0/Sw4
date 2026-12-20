import {
  normalizeAvailability,
  availabilityBounds,
  availabilityForPeriod,
} from './availability.js?v=1.0.110';
const $ = (id) => document.getElementById(id),
  el = (tag, text, cls) => {
    const n = document.createElement(tag);
    if (text) n.textContent = text;
    if (cls) n.className = cls;
    return n;
  };
const when = (value) =>
  new Date(value).toLocaleString('cs-CZ', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
export function setupAvailability({ getState, getPeriod, persist }) {
  const dialog = el('dialog');
  dialog.id = 'availabilityDialog';
  dialog.innerHTML =
    '<div class="dialog-body"><header><h2>Osobní dostupnost</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><p>Označte dobu, kdy nechcete sloužit. Návrhy přesčasů ji vynechají. Osobní omezení nemění uložené směny, odpočinek, fond ani výplatu.</p><form id="availabilityForm"><div class="form-grid"><label>Od<input name="from" type="date" required></label><label>Čas od (nepovinný)<input name="fromTime" type="time"></label><label>Do<input name="to" type="date" required></label><label>Čas do (nepovinný)<input name="toTime" type="time"></label><label class="wide">Důvod nebo poznámka<input name="reason" maxlength="200" placeholder="např. rodina, osobní plán"></label></div><p class="tariff-hint">Prázdné časy znamenají celé zvolené dny. Jde o jeden souvislý interval od začátku do konce. Pokud zadáte stejný den a konec před začátkem, omezení pokračuje do následujícího dne.</p><div class="actions"><button type="submit" class="primary" id="saveAvailability">Přidat osobní omezení</button><button type="button" class="outline" id="newAvailability" hidden>Zrušit úpravu</button></div></form><p id="availabilityStatus" role="status"></p><label class="check"><input id="allAvailability" type="checkbox"> Zobrazit i ostatní měsíce</label><div id="availabilityList"></div></div>';
  document.body.append(dialog);
  dialog.querySelector('.close').onclick = () => dialog.close();
  const f = $('availabilityForm');
  let editingId = null,
    deleteId = null;
  function reset() {
    editingId = null;
    deleteId = null;
    f.reset();
    f.elements.from.value = f.elements.to.value = getPeriod() + '-01';
    $('saveAvailability').textContent = 'Přidat osobní omezení';
    $('newAvailability').hidden = true;
  }
  function save(values, label) {
    const state = getState(),
      before = state.personalAvailability;
    state.personalAvailability = values;
    const result = persist(label);
    if (result === false) {
      state.personalAvailability = before;
      return false;
    }
    return true;
  }
  function status(message) {
    $('availabilityStatus').textContent = message;
  }
  function fill(item) {
    editingId = item.id;
    for (const key of ['from', 'to', 'fromTime', 'toTime', 'reason'])
      f.elements[key].value = item[key] || '';
    $('newAvailability').hidden = false;
    $('saveAvailability').textContent = 'Uložit osobní omezení';
    status('Upravujete vybraný interval.');
    f.elements.from.focus();
  }
  function list() {
    const state = getState(),
      output = $('availabilityList');
    output.replaceChildren();
    const all = normalizeAvailability(state.personalAvailability),
      rows = $('allAvailability').checked
        ? all.sort((a, b) => availabilityBounds(a).start - availabilityBounds(b).start)
        : availabilityForPeriod(all, getPeriod());
    if (!rows.length)
      output.append(el('p', 'Pro vybrané období není uložené žádné osobní omezení.'));
    for (const item of rows) {
      const bounds = availabilityBounds(item),
        card = el('section', '', 'planner-card');
      card.append(el('strong', when(bounds.start) + ' – ' + when(bounds.end)));
      if (item.reason) card.append(el('p', item.reason));
      const actions = el('div', '', 'actions'),
        edit = el('button', 'Upravit', 'outline'),
        remove = el(
          'button',
          deleteId === item.id ? 'Potvrdit odstranění' : 'Odstranit',
          'outline',
        );
      edit.type = remove.type = 'button';
      edit.onclick = () => fill(item);
      remove.onclick = () => {
        if (deleteId !== item.id) {
          deleteId = item.id;
          list();
          status('Znovu stiskněte Potvrdit odstranění u vybraného intervalu.');
          return;
        }
        if (
          save(
            all.filter((x) => x.id !== item.id),
            'Odstranění osobního omezení',
          )
        ) {
          if (editingId === item.id) reset();
          deleteId = null;
          list();
          status('Osobní omezení odstraněno.');
        }
      };
      actions.append(edit, remove);
      card.append(actions);
      output.append(card);
    }
  }
  f.onsubmit = (e) => {
    e.preventDefault();
    try {
      if (!f.reportValidity()) return;
      const values = Object.fromEntries(new FormData(f)),
        bounds = availabilityBounds(values);
      if (!(bounds.end > bounds.start)) throw Error('Zkontrolujte období.');
      const existing = normalizeAvailability(getState().personalAvailability);
      if (!editingId && existing.length >= 500)
        throw Error('Je uloženo nejvýše 500 osobních omezení. Starší odstraňte.');
      const item = {
        ...values,
        id:
          editingId ||
          'availability-' +
            (globalThis.crypto?.randomUUID?.() ||
              Date.now() + '-' + Math.random().toString(36).slice(2)),
      };
      const next = normalizeAvailability(existing.filter((x) => x.id !== item.id).concat(item));
      if (!save(next, editingId ? 'Úprava osobního omezení' : 'Nové osobní omezení')) return;
      reset();
      list();
      status('Osobní omezení uloženo.');
    } catch (error) {
      status(error.message);
    }
  };
  $('newAvailability').onclick = () => {
    reset();
    status('');
    list();
  };
  $('allAvailability').onchange = list;
  return {
    open() {
      reset();
      $('allAvailability').checked = false;
      status('');
      list();
      dialog.showModal();
    },
  };
}
