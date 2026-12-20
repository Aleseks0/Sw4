import { localIso } from './data.js?v=1.0.110';
export const MP_UNITS = Object.freeze([
  ...Array.from({ length: 15 }, (_, i) => ({ value: `or${i + 1}`, label: `OŘ MP Praha ${i + 1}` })),
  { value: 'patrol', label: 'Hlídkový útvar' },
  { value: 'river', label: 'Poříční útvar' },
  { value: 'dogs', label: 'Psovodi' },
]);
const clean = (value, max) =>
  typeof value === 'string'
    ? value
        .replace(/[\u0000-\u001f\u007f]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, max)
    : '';
export function validProfileDate(value) {
  return (
    typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}$/.test(value) &&
    localIso(new Date(value + 'T12:00:00')) === value
  );
}
export function normalizeUserProfile(raw, legacyState = {}) {
  const object = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {},
    legacy = !raw && legacyState.isPrague6Officer === true;
  const mpPraha = typeof object.mpPraha === 'boolean' ? object.mpPraha : legacy ? true : null;
  const chosen = MP_UNITS.some((item) => item.value === object.unit)
    ? object.unit
    : legacy
      ? 'or6'
      : '';
  return {
    name: clean(object.name, 100),
    personalNumber: clean(object.personalNumber, 40),
    mpPraha,
    unit: mpPraha === false ? 'other' : chosen,
    otherUnit: clean(object.otherUnit, 120),
    role:
      mpPraha === true
        ? ['precinct', 'shift'].includes(object.role)
          ? object.role
          : legacy
            ? 'precinct'
            : ''
        : '',
    requestEmail: clean(object.requestEmail ?? legacyState.requestRecipient, 254),
    cycleStart: validProfileDate(object.cycleStart)
      ? object.cycleStart
      : validProfileDate(legacyState.settings?.cycleStart)
        ? legacyState.settings.cycleStart
        : '',
  };
}
export function unitLabel(profile) {
  const p = normalizeUserProfile(profile);
  return p.mpPraha === true
    ? MP_UNITS.find((item) => item.value === p.unit)?.label || ''
    : p.otherUnit;
}
export function canImportPrague6(state) {
  const profile = normalizeUserProfile(state?.userProfile, state);
  return profile.mpPraha === true && profile.unit === 'or6' && profile.role === 'precinct';
}
export function needsProfileCycle(profile) {
  return (
    profile?.mpPraha === true &&
    (profile.role === 'shift' || (profile.role === 'precinct' && profile.unit === 'or6'))
  );
}
export function validateUserProfile(raw) {
  const p = normalizeUserProfile(raw);
  if (typeof p.mpPraha !== 'boolean') throw Error('Vyberte, zda jste strážník MP Praha.');
  if (!p.name) throw Error('Vyplňte jméno uživatele.');
  if (p.mpPraha && !p.unit) throw Error('Vyberte útvar MP.');
  if (p.mpPraha && !p.role) throw Error('Vyberte okrsek, nebo směnovou službu.');
  if (p.requestEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.requestEmail))
    throw Error('Zadejte platný e-mail příjemce žádostí.');
  if (needsProfileCycle(p) && !validProfileDate(p.cycleStart))
    throw Error('Zvolte první den pracovní periody.');
  return p;
}
export function profileDefaults(raw) {
  const p = normalizeUserProfile(raw);
  if (p.mpPraha && p.role === 'shift')
    return {
      shiftPattern: '2d2n4',
      cycleStart: p.cycleStart,
      dailyHours: 7.5,
      employment: 100,
      defaultShiftStart: '06:30',
      defaultNightStart: '18:30',
      defaultShiftHours: 11,
      defaultBreakMinutes: 90,
      defaultBreakCount: 2,
    };
  if (p.mpPraha && p.unit === 'or6' && p.role === 'precinct')
    return {
      shiftPattern: '4d4',
      cycleStart: p.cycleStart,
      dailyHours: 8,
      employment: 100,
      defaultShiftStart: '06:30',
      defaultNightStart: '18:30',
      defaultShiftHours: 8,
      defaultBreakMinutes: 30,
      defaultBreakCount: 1,
    };
  return {
    shiftPattern: 'manual',
    cycleStart: '',
    dailyHours: 8,
    employment: 100,
    defaultShiftStart: '06:30',
    defaultNightStart: '18:30',
    defaultShiftHours: 8,
    defaultBreakMinutes: 30,
    defaultBreakCount: 1,
  };
}
export function profileSummary(raw) {
  const p = normalizeUserProfile(raw);
  if (p.mpPraha === null) return 'Vyberte zaměstnavatele. Podle volby se zobrazí další nastavení.';
  if (!p.mpPraha)
    return 'Ruční plánování s výchozím fondem 8 hodin denně. Konkrétní úvazek upravíte v nastavení podle zaměstnavatele. Import rozpisu OŘ MP Praha 6 není dostupný.';
  if (p.role === 'shift')
    return '2 denní + 2 noční + 4 dny volna. Denní od 6:30, noční od 18:30; 11 hodin práce a dvě přestávky v součtu 90 minut. Fond pro výplatu: 7,5 hodiny denně při plném úvazku.';
  if (p.role === 'precinct' && p.unit === 'or6')
    return 'Okrsek OŘ MP Praha 6: pracovní perioda 4 + 4, začátek směny 6:30. Fond pro výplatu: 8 hodin denně při plném úvazku. Import rozpisu je dostupný.';
  return 'Vyberte službu. Pro okrsek mimo OŘ MP Praha 6 se použije ruční plánování s výchozím fondem 8 hodin denně. Konkrétní úvazek upravíte v nastavení; import rozpisu OŘ 6 není dostupný.';
}
