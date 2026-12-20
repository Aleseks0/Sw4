import {
  MP_UNITS,
  normalizeUserProfile,
  validateUserProfile,
  profileSummary,
  needsProfileCycle,
} from './user-profile.js?v=1.0.110';
const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
export function createProfileFields(initial = {}) {
  const element = el('div', '', 'profile-fields');
  element.innerHTML =
    '<div class="form-grid"><label>Jméno a příjmení, titul<input name="profileName" maxlength="100" autocomplete="name" required></label><label>Osobní číslo (nepovinné)<input name="profilePersonalNumber" maxlength="40" autocomplete="off"></label><label>Strážník MP Praha<select name="profileMP" required><option value="">Vyberte…</option><option value="yes">Ano, MP Praha</option><option value="no">Ne, jiný zaměstnavatel</option></select></label><label data-profile-unit>Útvar MP<select name="profileUnit"><option value="">Vyberte útvar…</option></select></label><label data-profile-other-unit>Název útvaru / pracoviště (nepovinný)<input name="profileOtherUnit" maxlength="120"></label><label data-profile-role>Služba<select name="profileRole"><option value="">Vyberte službu…</option><option value="precinct">Okrsek</option><option value="shift">Směnový</option></select></label><label data-profile-cycle>Začátek periody<input name="profileCycleStart" type="date"><small>První pracovní den; ve směnovém režimu první denní směna.</small></label><label>E-mail příjemce žádostí (nepovinný)<input name="profileEmail" type="email" maxlength="254" autocomplete="email" placeholder="komu zasílat PDF žádosti"></label></div><p class="tariff-hint" data-profile-summary></p><p class="tariff-hint">PDF žádosti převezmou jméno, osobní číslo, útvar a příjemce z profilu. Odeslání potvrdíte v e-mailové aplikaci.</p>';
  const field = (name) => element.querySelector('[name="' + name + '"]');
  for (const unit of MP_UNITS) field('profileUnit').add(new Option(unit.label, unit.value));
  const current = () => ({
    name: field('profileName').value,
    personalNumber: field('profilePersonalNumber').value,
    mpPraha:
      field('profileMP').value === 'yes' ? true : field('profileMP').value === 'no' ? false : null,
    unit: field('profileUnit').value,
    otherUnit: field('profileOtherUnit').value,
    role: field('profileRole').value,
    cycleStart: field('profileCycleStart').value,
    requestEmail: field('profileEmail').value,
  });
  function refresh() {
    const value = current(),
      mp = value.mpPraha === true;
    for (const [selector, shown] of [
      ['[data-profile-unit]', mp],
      ['[data-profile-role]', mp],
      ['[data-profile-other-unit]', value.mpPraha === false],
      ['[data-profile-cycle]', needsProfileCycle(value)],
    ]) {
      const label = element.querySelector(selector);
      label.hidden = !shown;
      for (const input of label.querySelectorAll('input,select')) input.disabled = !shown;
    }
    field('profileUnit').required = mp;
    field('profileRole').required = mp;
    field('profileCycleStart').required = needsProfileCycle(value);
    element.querySelector('[data-profile-summary]').textContent = profileSummary(value);
  }
  function set(raw) {
    const p = normalizeUserProfile(raw);
    for (const [name, value] of Object.entries({
      profileName: p.name,
      profilePersonalNumber: p.personalNumber,
      profileMP: p.mpPraha === true ? 'yes' : p.mpPraha === false ? 'no' : '',
      profileUnit: p.unit,
      profileOtherUnit: p.otherUnit,
      profileRole: p.role,
      profileCycleStart: p.cycleStart,
      profileEmail: p.requestEmail,
    }))
      field(name).value = value;
    refresh();
  }
  element.addEventListener('input', refresh);
  element.addEventListener('change', refresh);
  set(initial);
  return {
    element,
    read(options = {}) {
      const raw = current();
      return options.validate === false ? normalizeUserProfile(raw) : validateUserProfile(raw);
    },
    set,
    refresh,
  };
}
export function setupUserProfile({ getState, getPeriod, onSave }) {
  const dialog = el('dialog');
  dialog.id = 'userProfileDialog';
  dialog.innerHTML =
    '<div class="dialog-body"><header><h2>Profil uživatele</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><p>Údaje pro žádosti a nastavení pracovního režimu.</p><form id="userProfileForm"><p data-profile-effective class="tariff-hint"></p><p data-profile-status role="status"></p><footer><button type="button" class="outline" data-profile-cancel>Zrušit</button><button class="primary" type="submit">Uložit profil</button></footer></form></div>';
  document.body.append(dialog);
  const fields = createProfileFields(),
    form = dialog.querySelector('form');
  form.prepend(fields.element);
  dialog.querySelector('.close').onclick = dialog.querySelector('[data-profile-cancel]').onclick =
    () => dialog.close();
  form.onsubmit = async (event) => {
    event.preventDefault();
    const status = dialog.querySelector('[data-profile-status]');
    status.textContent = '';
    try {
      if (!form.reportValidity()) return;
      const value = fields.read();
      const result = await onSave(value);
      if (result !== false) dialog.close();
    } catch (error) {
      status.textContent = error.message;
    }
  };
  return {
    open() {
      fields.set(normalizeUserProfile(getState().userProfile, getState()));
      dialog.querySelector('[data-profile-status]').textContent = '';
      dialog.querySelector('[data-profile-effective]').textContent =
        'Pracovní nastavení se použije od ' +
        getPeriod() +
        '. Uložené směny se automaticky nepřepisují.';
      dialog.showModal();
    },
    fields,
  };
}
