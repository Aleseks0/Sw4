import {overtimeParts as payParts} from './model.js?v=1.0.110';
import { normalizeRequestStatuses } from './request-workflow.js?v=1.0.110';
import { setupRequestWorkflow } from './request-workflow-ui.js?v=1.0.110';
import { setupSimpleControls } from './simple-controls.js?v=1.0.110';
import { setupLeaveRange } from './leave-range-ui.js?v=1.0.110';
import { setupCalendarMenu } from './calendar-menu.js?v=1.0.110';
import { setupAnnualOvertime, normalizeAnnualAgreements } from './annual-overtime.js?v=1.0.110';
import { setupCalendarDelete } from './calendar-delete.js?v=1.0.110';
import { automaticMonthShifts } from './auto-cycle.js?v=1.0.110';
import { setupPlannedRequests } from './planned-requests.js?v=1.0.110';
import {
  normalizeUserProfile,
  validateUserProfile,
  canImportPrague6,
  profileDefaults,
} from './user-profile.js?v=1.0.110';
import { createProfileFields, setupUserProfile } from './user-profile-ui.js?v=1.0.110';
import { setupBulkEdit } from './bulk-edit-ui.js?v=1.0.110';
import { setupAvailability } from './availability-ui.js?v=1.0.110';
import { normalizeAvailability, availabilityBounds } from './availability.js?v=1.0.110';
import { normalizeServiceTags } from './service-tags.js?v=1.0.110';
import {
  setupServiceTags,
  installServiceTagFields,
  setServiceTagFields,
  readServiceTags,
} from './service-tags-ui.js?v=1.0.110';
import { setupIncomeGoal } from './income-goal-ui.js?v=1.0.110';
import { setupPayslipPhoto } from './payslip-photo-ui.js?v=1.0.110';
import { setupAttachments } from './attachments-ui.js?v=1.0.110';
import { normalizeAttachments, attachmentTargetProblem } from './attachments.js?v=1.0.110';
import { setupPlanner } from './planner-ui.js?v=1.0.110';
import { setupBalancing, normalizeBalancingPeriod } from './balancing.js?v=1.0.110';
import { setupActivity, breakValues, timeAnchors } from './activity-ui.js?v=1.0.110';
import { normalizeActivity, timerLockedPeriods } from './activity.js?v=1.0.110';
import { customBreak } from './shift-time.js?v=1.0.110';
import { setupQuickTools } from './quick-tools.js?v=1.0.110';
import { confirmationStatus } from './confirmation.js?v=1.0.110';
import { createDerived } from './derived.js?v=1.0.110';
import { createStateStorage } from './state-storage.js?v=1.0.110';
import { setupNavigation } from './navigation-ui.js?v=1.0.110';
import { compensatoryLedger } from './workflow.js?v=1.0.110';
import { shiftBounds as modelShiftBounds, shiftMinuteTimeline } from './model.js?v=1.0.110';
import { setupConfirmation } from './confirmation-ui.js?v=1.0.110';
import { setupQuickGuide } from './quick-guide.js?v=1.0.110';
import { setupWorkflow, WORKFLOW_OPTIONS } from './workflow-ui.js?v=1.0.110';
import { validateWorkflow, lockedWorkflowChanges } from './workflow.js?v=1.0.110';
import { setupAssistant } from './assistant-ui.js?v=1.0.110';
import { monthChecklist } from './insights.js?v=1.0.110';
import { appendOpenLink } from './checklist-link.js?v=1.0.110';
import { analyzePayslip } from './payslip-diff.js?v=1.0.110';
import {
  plannedShifts,
  mergePlannedShifts,
  saveShiftEvidence,
  cleanShift,
  comparePayslip,
  PAYSLIP_FIELDS,
  backupDue,
  evidenceSummary,
} from './productivity.js?v=1.0.110';
import {
  makeChange,
  applyChange,
  trimHistory,
  normalizeHistory,
} from './change-history.js?v=1.0.110';
import { scheduleICS, drawSchedule, canvasPDF } from './schedule-export.js?v=1.0.110';
import {
  initializePeriods,
  settingsForPeriod,
  saveSettingsVersion,
  shiftPeriods,
  lockedShiftChanges,
  calculatePeriod,
  closeMonth,
  unlockMonth,
} from './periods.js?v=1.0.110';
import {
  applyOvertimeRules,
  planChangeIssues,
  overtimeParts,
  explainOvertime,
} from './planning.js?v=1.0.110';
import { checkRest, restIntervals } from './rest.js?v=1.0.110';
import { readBackupText, parseBackup } from './backup.js?v=1.0.110';
import {
  encryptBackup,
  decryptBackup,
  isEncryptedBackup,
  BackupPasswordError,
  MIN_PASSWORD_LENGTH,
} from './backup-crypto.js?v=1.0.110';
import {
  MONTHS,
  SHIFT_TYPES,
  SHIFT_CODES,
  holidayName,
  localIso,
  nameDay,
} from './data.js?v=1.0.110';
import {
  DEFAULT_STATE,
  DEFAULT_SETTINGS,
  cycleShift,
  cycleMonthShifts,
  leaveSummary,
  manualOvertime,
  nightMonthHours,
  overtimeHours,
  paidLeaveHours,
  plannedHours,
  shiftHours,
  shiftEnd,
  round,
  wageRound,
} from './model.js?v=1.0.110';
import {
  practiceYearsForPeriod,
  stepForPractice,
  tariffEffectiveFrom,
  tariffFor,
  tariffGradeRange,
} from './tariffs.js?v=1.0.110';
import { readOkrskari } from './excel.js?v=1.0.110';
import {
  prepareExcelImport,
  prepareMonthDeletion,
  storedPeriods,
} from './data-actions.js?v=1.0.110';

const $ = (id) => document.getElementById(id),
  $$ = (selector) => [...document.querySelectorAll(selector)];
let assistantUI,
  workflowUI,
  confirmationUI,
  guideUI,
  navigationUI,
  quickTools,
  activityUI,
  balancingUI,
  plannerUI,
  bulkUI,
  availabilityUI,
  serviceTagsUI,
  incomeUI,
  photoPayslipUI,
  attachmentsUI,
  profileUI,
  setupProfileFields,
  setupWorkDefaults = null,
  calendarDeleteUI,
  annualOvertimeUI;
let quickUndoEntry = null,
  quickUndoExpires = 0,
  quickUndoWindow = false;
let settingsDirty = false,
  settingsLoaded = false,
  servicesDirty = true,
  lastSaveFailed = false,
  pendingSave = null,
  pricingSignature = '',
  calendarLayout = 'month';
let setupActive = false,
  setupStep = 0,
  setupPages = [],
  setupBasePages = [],
  setupNodes = [],
  settingsPeriodExplicit = false;
const stateStore = createStateStorage(localStorage);
const number = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 2 });
const money = new Intl.NumberFormat('cs-CZ', {
  style: 'currency',
  currency: 'CZK',
  maximumFractionDigits: 0,
});
const moneyExact = new Intl.NumberFormat('cs-CZ', {
  style: 'currency',
  currency: 'CZK',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});
const allowedViews = ['overview', 'calendar', 'leave', 'salary', 'settings', 'menu'];
let state = loadState(),
  month = new Date(),
  activeView = allowedViews.includes(location.hash.slice(1)) ? location.hash.slice(1) : 'overview',
  editingId = null,
  selectedDay = '',
  calendarMode = 'effective',
  lastShiftDraft = null;
let historyState = loadHistory(),
  lastPersistedState = structuredClone(state),
  pendingExportKind = null;
let lastPersistedHistory = structuredClone(historyState);
const derived = createDerived(() => state);
month = new Date(month.getFullYear(), month.getMonth(), 1);

function loadState() {
  try {
    const raw = stateStore.readState();
    if (raw && Array.isArray(raw.shifts)) return normalizeState(raw);
  } catch {}
  return initializePeriods(structuredClone(DEFAULT_STATE));
}
function normalizeShift(shift, index) {
  const result = {
    ...shift,
    id: shift.id || `legacy-${shift.date}-${index}`,
    type: shift.type,
    ...normalizeServiceTags(shift),
  };
  if (result.planSnapshot)
    result.planSnapshot = {
      ...result.planSnapshot,
      id: result.id,
      type: result.planSnapshot.type,
      ...normalizeServiceTags(result.planSnapshot),
    };
  return result;
}
function normalizeState(raw) {
  const settings = {
      ...DEFAULT_SETTINGS,
      ...raw.settings,
      manualTariff: raw.settings?.manualTariff ?? raw.settings?.tariff ?? DEFAULT_SETTINGS.tariff,
      tariffAuto: raw.settings?.tariffAuto ?? false,
    },
    oldOther = Number(settings.other) || 0;
  settings.allowances = Array.isArray(settings.allowances) ? [...settings.allowances] : [];
  if (oldOther > 0) settings.allowances.push({ name: 'Další příplatky', amount: oldOther });
  settings.other = 0;
  if (raw.settings?.sicknessAveragePerShift !== true)
    settings.sicknessAverage = round((Number(settings.sicknessAverage) || 0) * 8);
  settings.sicknessAveragePerShift = true;
  const result = initializePeriods({
    ...structuredClone(DEFAULT_STATE),
    ...raw,
    ...validateWorkflow(raw),
    onboardingCompleted: raw.onboardingCompleted ?? true,
    shifts: raw.shifts.map(normalizeShift),
    settings,
  });
  delete result.changeHistory;
  Object.assign(result, normalizeActivity(result));
  result.balancingPeriod = normalizeBalancingPeriod(result.balancingPeriod);
  result.personalAvailability = normalizeAvailability(result.personalAvailability);
  result.documentAttachments = normalizeAttachments(result.documentAttachments);
  result.requestStatuses = normalizeRequestStatuses(result.requestStatuses);
  result.userProfile = normalizeUserProfile(result.userProfile, raw);
  result.annualOvertimeAgreements = normalizeAnnualAgreements(result.annualOvertimeAgreements);
  return result;
}
function priceUnlockedEntries(source) {
  const proposed = applyOvertimeRules(source, state.settings);
  return proposed.map((shift, index) =>
    [
      ...shiftPeriods(source[index]),
      ...(source[index].planSnapshot ? shiftPeriods(source[index].planSnapshot) : []),
    ].some((p) => state.closedMonths?.[p])
      ? source[index]
      : shift,
  );
}
function repriceOpenShifts() {
  const signature = JSON.stringify([state.shifts, state.settings, state.closedMonths]);
  if (signature === pricingSignature) return;
  state.shifts = priceUnlockedEntries(state.shifts);
  pricingSignature = JSON.stringify([state.shifts, state.settings, state.closedMonths]);
}
function loadHistory() {
  try {
    const value = stateStore.readHistory();
    if (Array.isArray(value?.past) && Array.isArray(value?.future)) return normalizeHistory(value);
  } catch {}
  return { past: [], future: [] };
}
function persist(label = '', record = true) {
  repriceOpenShifts();
  const change = record ? makeChange(lastPersistedState, state, label) : null;
  const nextHistory = change
    ? { past: trimHistory(historyState.past.concat(change)), future: [] }
    : historyState;
  try {
    stateStore.commit(state, nextHistory);
  } catch (error) {
    pendingSave = { state: structuredClone(state), history: structuredClone(nextHistory), label };
    state = structuredClone(lastPersistedState);
    historyState = structuredClone(lastPersistedHistory);
    derived.invalidate();
    lastSaveFailed = true;
    showStorageError(error);
    return false;
  }
  if (!settingsDirty) settingsLoaded = false;
  historyState = nextHistory;
  lastPersistedState = structuredClone(state);
  lastPersistedHistory = structuredClone(historyState);
  pendingSave = null;
  lastSaveFailed = false;
  derived.invalidate();
  servicesDirty = true;
  render();
  if (change && nextHistory.past.at(-1) === change) {
    quickUndoEntry = change;
    quickUndoExpires = Date.now() + 10000;
    quickUndoWindow = true;
    toast(change.label);
    queueMicrotask(() => {
      if (quickUndoEntry === change) quickUndoWindow = false;
    });
  } else if (change) {
    quickUndoEntry = null;
    quickUndoWindow = false;
    quickUndoExpires = 0;
    toast(change.label);
  } else if (historyState.past.at(-1) !== quickUndoEntry) {
    quickUndoEntry = null;
  }
  return true;
}
function showStorageError(error) {
  let dialog = $('storageErrorDialog');
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'storageErrorDialog';
    dialog.innerHTML =
      '<div class="dialog-body"><header><h2>Změna nebyla uložena</h2></header><p id="storageErrorMessage"></p><p>Připravená změna zůstává k opětovnému uložení. Uvolněte místo v úložišti telefonu a zkuste to znovu.</p><footer><button type="button" class="outline" id="discardPendingSave">Zahodit tuto změnu</button><button type="button" class="primary" id="retryPendingSave">Zkusit uložit znovu</button></footer></div>';
    document.body.append(dialog);
    $('retryPendingSave').onclick = () => {
      if (!pendingSave) return;
      state = structuredClone(pendingSave.state);
      historyState = structuredClone(pendingSave.history);
      dialog.close();
      persist('', false);
    };
    $('discardPendingSave').onclick = () => {
      pendingSave = null;
      lastSaveFailed = false;
      dialog.close();
      render();
    };
    dialog.addEventListener('cancel', (e) => e.preventDefault());
  }
  $('storageErrorMessage').textContent = error.message;
  if (!dialog.open) dialog.showModal();
}

function period() {
  return `${month.getFullYear()}-${String(month.getMonth() + 1).padStart(2, '0')}`;
}
function selectMonth(date) {
  if (!settingsDirty) {
    settingsLoaded = false;
    settingsPeriodExplicit = false;
  }
  const newYear = date.getFullYear(),
    changedYear = month.getFullYear() !== newYear;
  month = new Date(newYear, date.getMonth(), 1);
  if (changedYear)
    for (const id of ['salaryYear', 'leaveYear']) {
      const select = $(id);
      ensureYears(select, newYear);
      select.value = String(newYear);
    }
}
function periodShifts(p = period(), entries = state.shifts) {
  if (entries === state.shifts) return derived.forPeriod(p);
  const previous = new Date(`${p}-01T12:00:00`);
  previous.setDate(0);
  return entries.filter(
    (s) =>
      s.date.startsWith(p + '-') ||
      (s.type === 'night' && s.date === localIso(previous) && nightMonthHours(s, p).hours > 0),
  );
}
function calendarEntries() {
  return derived.entries(calendarMode);
}
function shiftsOnDay(date) {
  return derived.onDay(date, calendarMode);
}

function toast(text) {
  if (lastSaveFailed) return;
  if (/^(Přesčas|Směna) uložen/.test(text)) {
    const warning = activityUI?.goalWarning(period());
    if (warning) text += ' · ' + warning;
  }
  const el = $('toast');
  el.replaceChildren(document.createTextNode(text));
  const undo =
    quickUndoWindow &&
    quickUndoEntry &&
    historyState.past.at(-1) === quickUndoEntry &&
    Date.now() < quickUndoExpires;
  if (undo) {
    const entry = quickUndoEntry,
      button = document.createElement('button');
    button.type = 'button';
    button.id = 'quickUndo';
    button.textContent = 'Vrátit';
    button.onclick = () => {
      if (historyState.past.at(-1) !== entry || Date.now() >= quickUndoExpires) return;
      quickUndoEntry = null;
      undoRedo('before');
    };
    el.append(button);
  }
  el.classList.add('show');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(
    () => el.classList.remove('show'),
    undo ? Math.max(1, quickUndoExpires - Date.now()) : 2200,
  );
}
function id() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function ensureAutomaticMonth() {
  if (
    setupActive ||
    pendingSave ||
    lastSaveFailed ||
    JSON.stringify(state) !== JSON.stringify(lastPersistedState)
  )
    return;
  const added = automaticMonthShifts(state, period(), localIso().slice(0, 7)).map((s) => ({
    ...s,
    id: id(),
  }));
  if (!added.length) return;
  const proposed = state.shifts.concat(added),
    check = planChangeIssues(state.shifts, proposed, state.settings);
  if (check.messages.length || check.issues.length) {
    toast('Automatické doplnění vyžaduje kontrolu odpočinku. Použijte Doplnit směny v nastavení.');
    return;
  }
  state.shifts = proposed;
  persist('Směny podle periody · ' + monthLabel(period()));
}
function switchView(view) {
  if (view === 'calendar') ensureAutomaticMonth();
  if (activeView !== view) window.scrollTo(0,0);
  activeView = view;
  if (view!=='calendar') $('calendarActions').open = false;
  if (location.hash !== `#${view}`) history.replaceState(null, '', `#${view}`);
  for (const name of allowedViews) document.body.classList.toggle(`${name}-view`, view === name);
  for (const name of ['overview', 'calendar', 'leave', 'salary', 'settings', 'menu'])
    $(`${name}Panel`).hidden = name !== view;
  $$('[data-view]').forEach((b) =>
    b.classList.toggle(
      'active',
      b.dataset.view === (['settings', 'leave'].includes(view) ? 'menu' : view),
    ),
  );
  render();
}
$$('[data-view]').forEach((b) => b.addEventListener('click', () => switchView(b.dataset.view)));

function render() {
  refreshImportAccess();
  if (activeView === 'overview') renderOverview();
  if (activeView === 'calendar') {
    const p = derived.calculation(period(), calendarMode);
    const lockButton = $('monthLock');
    (lockButton.querySelector('strong') || lockButton).textContent = state.closedMonths?.[period()]
      ? 'Odemknout měsíc'
      : 'Uzavřít měsíc';
    $('monthTitle').textContent = monthLabel(period());
    const fundText = `${number.format(p.regular)} / ${number.format(p.fund.total)} h`;
    $('calPlanned').textContent = fundText;
    $('monthFund').textContent = fundText;
    $('monthBalanceLabel').textContent = p.excess ? 'Nad fond' : 'Zbývá';
    $('monthBalance').textContent = number.format(p.excess || p.remaining) + ' h';
    $('monthExtra').textContent = number.format(p.overtime) + ' h';
    $('calMissingLabel').textContent = p.excess ? 'Nad fond' : 'Zbývá doplánovat';
    $('calMissing').textContent = `${number.format(p.excess || p.remaining)} h`;
    $('calOvertime').textContent = `${number.format(p.overtime)} h`;
    $('calendarMetrics').title = `Fond ${p.fund.total} h`;
    renderCalendar();
  }
  if (activeView === 'leave') renderLeave();
  if (activeView === 'salary') renderSalary();
  if (activeView === 'settings') renderSettings();
  if (activeView === 'menu') navigationUI?.render();
  if (servicesDirty) {
    servicesDirty = false;
    assistantUI?.render();
    workflowUI?.render();
  }
  activityUI?.render();
  balancingUI?.render();
  guideUI?.maybeOpen();
}
function renderOverview() {
  annualOvertimeUI?.render();
  const op = localIso().slice(0, 7),
    p = derived.calculation(op),
    evidence = evidenceSummary(derived.forPeriod(op));
  $('overviewPeriod').textContent = monthLabel(op);
  $('overviewYear').textContent = op.slice(0, 4);
  $('yearOvertime').textContent =
    `${number.format(derived.annual(Number(op.slice(0, 4))).totals.overtime)} h`;
  $('hours').textContent = `${number.format(p.worked)} h`;
  $('shiftCount').textContent = `Náhrady ${number.format(p.replacementHours)} h`;
  $('planActualSummary').textContent =
    `Skutečnost potvrzena: ${evidence.recorded} z ${evidence.total} záznamů`;
  $('overtime').textContent = `${number.format(p.overtime)} h`;
  $('gross').textContent = money.format(p.gross);
  $('net').textContent = money.format(p.net);
  $('fund').textContent = `${number.format(p.regular)} / ${number.format(p.fund.total)} h`;
  $('fundInfo').textContent = p.excess
    ? `Nad fondem ${number.format(p.excess)} h`
    : p.remaining
      ? `Zbývá ${number.format(p.remaining)} h`
      : 'Fond naplánovaný';
  $('remainingLabel').textContent = p.excess ? 'Nad fondem bez přesčasů' : 'Zbývá naplánovat';
  $('remaining').textContent = `${number.format(p.excess || p.remaining)} h`;
  $('regularInfo').textContent = `Přesčas navíc ${number.format(p.overtime)} h`;
  $('overviewFundProgress').value =
    p.fund.total > 0 ? Math.min(100, (p.regular / p.fund.total) * 100) : 0;
  $('overviewFundProgress').setAttribute(
    'aria-valuetext',
    `${number.format(p.regular)} z ${number.format(p.fund.total)} hodin bez přesčasů`,
  );
  renderToday();
  renderBackupReminder();
  navigationUI?.renderOverview();
}

function tileType(shift) {
  if (!shift) return '';
  return shift.type === 'daily' ? 'D' : shift.type === 'night' ? 'N' : 'V';
}
function calendarParts(shift, date) {
  const format = hours => number.format(hours);
  if (shift.date !== date) {
    return [{text:'↳ N '+format(nightMonthHours(shift,date.slice(0,7)).hours)}];
  }
  const total = shiftHours(shift);
  const extra = shift.type === 'overtime' ? total : overtimeHours(shift);
  const base = Math.max(0,total-extra);
  const parts = [];
  if (base || !extra) parts.push({text:(SHIFT_CODES[shift.type] || 'V')+' '+format(base)});
  if (extra) {
    const groups = new Map();
    for (const {rate,hours} of payParts(shift)) groups.set(rate,(groups.get(rate)||0)+hours);
    if (!groups.size) groups.set(shift.overtimeAsLeave?null:shift.overtimeRate||25,extra);
    for (const [rate,hours] of groups) parts.push({text:'+'+format(hours),overtime:true,rate:rate??'nv',label:rate===null?'NV':rate+' %'});
  }
  if (['daily','night'].includes(shift.type)) {
    const leave = paidLeaveHours(shift);
    for (const [code,hours] of [['ŘD',leave.vacation],['NV',Number(shift.compensatoryHours)],['PVL',leave.doctor]]) {
      if (hours>0) parts.push({text:code+' '+format(hours),leave:true});
    }
  }
  return parts;
}
function shiftClock(shift) {
  const bounds = modelShiftBounds(shift);
  if (!bounds) return SHIFT_TYPES[shift.type];
  const clock = time => time.toTimeString().slice(0,5);
  return clock(bounds.start)+'–'+clock(bounds.end)+(localIso(bounds.end)!==localIso(bounds.start)?' (+1 den)':'');
}
function calendarDayStyle(date, holiday) {
  if (holiday) return 'public-holiday';
  return date.getDay() === 6 ? 'saturday' : date.getDay() === 0 ? 'sunday' : '';
}
function selectCalendarDay(date) {
  selectedDay = date;
  for (const cell of $('calendar').children) {
    cell.querySelector('.day-number').setAttribute('aria-pressed',cell.dataset.date === date);
  }
  const card = $('chosen');
  const label = new Date(date+'T12:00').toLocaleDateString('cs-CZ',{weekday:'long',day:'numeric',month:'long'});
  card.innerHTML = `<h3><button aria-label="Podrobnosti dne">${label[0].toUpperCase()+label.slice(1)}</button></h3>`;
  card.querySelector('button').onclick = () => openDay(date);
  const holiday = holidayName(date);
  if (holiday) {
    const name = document.createElement('div');
    name.className = 'holiday-caption';
    name.textContent = '★ '+holiday;
    card.append(name);
  }
  const items = shiftsOnDay(date);
  for (const shift of items.length ? items : [null]) {
    const kind = tileType(shift);
    const work = kind === 'D' || kind === 'N';
    const row = document.createElement('div');
    row.innerHTML = `<div class="entry"><span class="symbol ${kind}">${symbols[kind==='N'?'moon':work?'sun':shift?'palm-tree':'coffee']}</span><div><strong></strong><small></small></div><strong class="num"></strong></div>
      <div class="actions"><button>${symbols[shift?'pencil':'plus']}${shift?'Upravit':'Přidat směnu'}</button>
      </div>`;
    const overtimeOnly = shift && (shift.wholeOvertime || shift.standaloneOvertime || shift.type==='overtime');
    row.querySelector('strong').textContent = overtimeOnly ? 'Přesčas' : work ? (kind==='D'?'Denní':'Noční')+' směna' : shift ? SHIFT_TYPES[shift.type] : 'Volno';
    row.querySelector('small').textContent = shift ? shiftClock(shift) : 'Bez naplánované směny';
    row.querySelector('.num').textContent = shift ? number.format(shiftHours(shift))+' h' : '';
    row.querySelector('button').onclick = () => shift ? navigationUI.openShiftDetail(shift,calendarMode) : openShift(undefined,date);
    const actions = row.querySelector('.actions');
    if (shift) {
      const parts = calendarParts(shift,shift.date);
      const addNote = text => {
        const note = document.createElement('p');
        note.className = 'doctor-note';
        note.textContent = text;
        actions.before(note);
      };
      if (parts.length>1 || parts[0]?.overtime) addNote(parts.map(part=>part.text+' h'+(part.label?' ('+part.label+')':'')).join(' · '));
      if (shift.note) addNote(shift.note);
      if (shift.type !== 'shiftOff') {
        const real = state.shifts.find(item=>item.id===shift.id);
        const status = confirmationStatus(state,real);
        const confirm = document.createElement('button');
        confirm.className = 'main';
        confirm.textContent = real?.actualRecorded ? '✓ Potvrzeno' : 'Potvrdit směnu';
        confirm.disabled = !status.eligible;
        confirm.title = status.reason;
        confirm.onclick = () => confirmationUI.openSingle(shift.id);
        actions.append(confirm);
      }
    }
    card.append(row);
  }
}
function renderCalendar() {
  const pending = derived.forPeriod(period()).filter((s) => confirmationStatus(state, s).eligible);
  $('calendarConfirm').textContent = pending.length
    ? `✓ Potvrdit ${pending.length} ukončených záznamů  ›`
    : '✓ Evidence bez nepotvrzených záznamů';
  $('calendarConfirm').hidden = !pending.length;
  const rest = monthRestCheck(),
    restIds = new Set(rest.issues.flatMap((issue) => issue.ids));
  $('openRestCheck').textContent = rest.issues.length
    ? `⚠ Odpočinek: ${rest.issues.length}`
    : 'Kontrola odpočinku';
  $('openRestCheck').classList.toggle('has-issues', rest.issues.length > 0);
  const cal = $('calendar');
  cal.replaceChildren();
  const checked = derived.rest(period(), calendarMode);
  $('calendarRestSummary').textContent = checked.issues.length
    ? `⚠ Odpočinek: ${checked.issues.length}`
    : '✓ Odpočinek bez upozornění';
  $('calendarRestSummary').classList.toggle('has-issues', checked.issues.length > 0);
  const y = month.getFullYear(),
    m = month.getMonth(),
    first = (new Date(y, m, 1).getDay() + 6) % 7,
    days = new Date(y, m + 1, 0).getDate(),
    previous = new Date(y, m, 0).getDate(),
    cells = Math.ceil((first + days) / 7) * 7;
  cal.style.setProperty('--weeks', cells / 7);
  document.documentElement.style.setProperty('--weeks', cells / 7);
  for (let i = 0; i < cells; i++) {
    const current = i - first + 1;
    let d,
      date,
      outside = false;
    if (current < 1) {
      d = previous + current;
      date = new Date(y, m - 1, d);
      outside = true;
    } else if (current > days) {
      d = current - days;
      date = new Date(y, m + 1, d);
      outside = true;
    } else {
      d = current;
      date = new Date(y, m, d);
    }
    const iso = localIso(date),
      holiday = holidayName(iso),
      shifts = shiftsOnDay(iso);
    const cell = document.createElement('div');
    cell.className = `day${outside ? ' outside' : ''}${cycleOn(iso) ? ' cycle-on' : ''}${holiday ? ' holiday-day' : ''}`;
    cell.dataset.date = iso;
    const head = document.createElement('div');
    const dayButton = document.createElement('button');
    const kind = tileType(shifts[0]);
    dayButton.className = 'day-number '+kind;
    const numeral = document.createElement('span');
    numeral.className = 'date-label '+calendarDayStyle(date,holiday);
    numeral.textContent = d;
    dayButton.append(numeral);
    const parts = shifts.flatMap(shift=>calendarParts(shift,iso));
    for (const part of parts) {
      const mark = document.createElement('b');
      mark.textContent = part.text;
      if (part.overtime) {
        mark.className = 'extra-hours rate-'+part.rate;
        mark.title='Přesčas '+part.label;
        mark.setAttribute('aria-label',mark.title+' '+part.text+' h');
        dayButton.classList.add('with-overtime');
      } else if (part.leave) mark.className = 'leave-hours';
      dayButton.append(mark);
    }
    dayButton.title = [iso, holiday,...shifts.map(item=>SHIFT_TYPES[item.type]),...parts.map(part=>(part.overtime?'Přesčas '+part.label+' ':'')+part.text+' h')].filter(Boolean).join(' · ');
    dayButton.setAttribute('aria-label',dayButton.title);
    dayButton.onclick = () => selectedDay===iso ? openDay(iso) : selectCalendarDay(iso);
    head.append(dayButton);
    const nextDay = new Date(date);
    nextDay.setDate(nextDay.getDate() + 1);
    const personal = state.personalAvailability.filter((block) => {
      const bounds = availabilityBounds(block);
      return bounds.start < +nextDay && bounds.end > +date;
    });
    if (personal.length) {
      cell.classList.add('personal-unavailable');
      const mark = document.createElement('button');
      mark.className = 'personal-day-mark';
      mark.textContent = '•';
      mark.title = 'Osobní omezení: ' + personal.map((b) => b.reason || 'nedostupnost').join(', ');
      mark.setAttribute('aria-label', mark.title);
      mark.onclick = () => availabilityUI?.open();
      head.append(mark);
    }
    if (shifts.some((shift) => restIds.has(shift.id))) {
      cell.classList.add('rest-warning');
      const flag = document.createElement('button');
      flag.className = 'rest-day-flag';
      flag.textContent = '!';
      flag.setAttribute('aria-label', 'Zobrazit upozornění na odpočinek');
      flag.addEventListener('click', () => showRestCheck(monthRestCheck()));
      head.append(flag);
    }
    cell.append(head);
    cal.append(cell);
  }
  monthOptions.classList.toggle('has-issues',checked.issues.length>0);
  const today = localIso();
  selectCalendarDay(selectedDay.startsWith(period()) ? selectedDay : today.startsWith(period()) ? today : period()+'-01');
  legendKey.hidden = calendarLayout === 'list';
  $('cycleLegend').hidden = !state.settings.cycleStart;
  $('cycleLegend').lastChild.textContent =
    state.settings.shiftPattern === '2d2n4' ? 'Cyklus 2+2+4' : 'Cyklus 4+4';
  cal.hidden = calendarLayout === 'list';
  document.querySelector('.weekdays').hidden = calendarLayout === 'list';
  $('calendarAgenda').hidden = calendarLayout !== 'list';
  if (calendarLayout === 'list') {
    const agenda = $('calendarAgenda');
    agenda.replaceChildren();
    const index = Number(selectedDay.slice(-2));
    const firstDay = Math.max(1,Math.min(index-2,days-4));
    const pick = (d) => {
      selectedDay = period()+'-'+String(d).padStart(2,'0');
      renderCalendar();
    };
    for (let d=firstDay; d<firstDay+5; d++) {
      const date = localIso(new Date(y,m,d));
      const label = new Date(y,m,d).toLocaleDateString('cs-CZ',{weekday:'long',day:'numeric',month:'long'});
      const row = document.createElement('button');
      row.setAttribute('aria-pressed',date===selectedDay);
      const left = document.createElement('span'), right = document.createElement('span');
      const holiday = holidayName(date);
      left.className = calendarDayStyle(new Date(y,m,d),holiday);
      left.textContent = label[0].toUpperCase()+label.slice(1)+(holiday?' · '+holiday:'');
      right.textContent = shiftsOnDay(date).flatMap(s=>calendarParts(s,date)).map(part=>part.text+' h'+(part.label?' ('+part.label+')':'')).join(' · ') || 'Volno';
      row.append(left,right);
      row.onclick = () => date===selectedDay ? openDay(date) : pick(d);
      agenda.append(row);
    }
    const pager = document.createElement('div');
    for (const [label,target] of [['Dříve',Math.max(1,firstDay-3)],['Později',Math.min(days,firstDay+7)]]) {
      const button = document.createElement('button');
      button.textContent = label;
      button.onclick = () => pick(target);
      pager.append(button);
    }
    agenda.append(pager);
  }
}
function cycleOn(iso) {
  if (!state.settings.cycleStart) return false;
  const diff = Math.round(
    (Date.parse(iso + 'T00:00:00Z') - Date.parse(state.settings.cycleStart + 'T00:00:00Z')) /
      86400000,
  );
  return ((diff % 8) + 8) % 8 < 4;
}
function renderToday() {
  const now = new Date(),
    today = localIso(now),
    tomorrow = new Date(now);
  tomorrow.setDate(tomorrow.getDate() + 1);
  const todayData = state.shifts
    .filter((s) => s.date === today && s.type !== 'holidayPaid')
    .sort((a, b) => (a.start || '').localeCompare(b.start || ''));
  const timer = state.activeShiftTimer,
    measured = timer && state.shifts.find((s) => s.id === timer.shiftId);
  const running =
    measured ||
    state.shifts.find(
      (s) =>
        ['daily', 'night'].includes(s.type) &&
        shiftBounds(s).start <= now &&
        now < shiftBounds(s).end,
    );
  const current =
    running ||
    todayData.find((s) => ['daily', 'night'].includes(s.type) && now < shiftBounds(s).end) ||
    todayData[0];
  const next =
    running ||
    state.shifts
      .filter((s) => s.type !== 'holidayPaid' && shiftBounds(s).start > now)
      .sort((a, b) => shiftBounds(a).start - shiftBounds(b).start)[0];
  $('todayShift').textContent = current
    ? `${SHIFT_TYPES[current.type]} · ${number.format(shiftHours(current))} h`
    : 'VOLNO';
  const defaultStart = current?.type === 'night' ? '18:30' : '06:30',
    start = current?.start || defaultStart,
    time = $('todayShiftTime');
  time.hidden = !current || start === defaultStart;
  time.textContent = current && start !== defaultStart ? `${start}–${shiftEnd(current)}` : '';
  $('todayNote').textContent = notesForDay(current?.date || today);
  $('nameDay').textContent = nameDay(now);
  $('overviewNameDay').textContent = 'Svátek: ' + nameDay(now);
  confirmationUI?.today(current);
  const countdown = $('todayCountdown');
  countdown.textContent = '';
  if (current && ['daily', 'night'].includes(current.type)) {
    const { start, end } = shiftBounds(current);
    if (now < start) countdown.textContent = `Začíná za ${remainingTime(start - now)}`;
    else if (now < end) countdown.textContent = `Do konce ${remainingTime(end - now)}`;
    else countdown.textContent = 'Směna skončila';
  }
  const commute = Math.max(0, Math.min(600, Number(state.assistantOptions?.commuteMinutes) || 0));
  const departure = (s) => {
    const d = new Date(+shiftBounds(s).start - commute * 60000);
    return (
      'Vyrazit ' +
      d.toLocaleString('cs-CZ', {
        day: 'numeric',
        month: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    );
  };
  if (
    commute &&
    current &&
    ['daily', 'night'].includes(current.type) &&
    now < shiftBounds(current).start
  )
    $('todayNote').textContent = [departure(current), notesForDay(current.date)]
      .filter(Boolean)
      .join(' · ');
  const detail = $('overviewShiftDetail');
  if (next) {
    detail.dataset.shiftId = next.id;
    const shownDate = measured ? localIso(new Date(timer.startedAt)) : next.date,
      d = new Date(`${shownDate}T12:00:00`),
      prefix = shownDate === today ? 'Dnes, ' : shownDate === localIso(tomorrow) ? 'Zítra, ' : '';
    $('heroShiftLabel').textContent = measured
      ? timer.stoppedAt
        ? 'ČEKÁ NA KONTROLU'
        : 'MĚŘENÍ SMĚNY'
      : running
        ? 'PRÁVĚ PROBÍHÁ'
        : ['daily', 'night'].includes(next.type)
          ? 'NÁSLEDUJÍCÍ SMĚNA'
          : 'NÁSLEDUJÍCÍ ZÁZNAM';
    $('heroShiftType').textContent =
      `${next.wholeOvertime || next.standaloneOvertime ? 'Přesčas' : SHIFT_TYPES[next.type]} · ${measured ? 'plán ' : ''}${number.format(shiftHours(next))} h`;
    $('heroShiftType').hidden = false;
    $('nextShift').textContent =
      prefix +
      d.toLocaleDateString('cs-CZ', {
        day: 'numeric',
        month: 'long',
        ...(d.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
      });
    $('nextTime').textContent = measured
      ? `${new Date(timer.startedAt).toTimeString().slice(0, 5)} — ${timer.stoppedAt ? new Date(timer.stoppedAt).toTimeString().slice(0, 5) : 'měří se'}`
      : `${next.start || (next.type === 'night' ? '18:30' : '06:30')} — ${shiftEnd(next)}`;
    $('nextNote').textContent = notesForDay(next.date);
    $('nextNote').hidden = !$('nextNote').textContent;
    $('heroDeparture').textContent = measured
      ? `Naměřeno ${Math.max(0, Math.floor(((timer.stoppedAt ? Date.parse(timer.stoppedAt) : Date.now()) - Date.parse(timer.startedAt)) / 60000))} min`
      : running
        ? `Do konce ${remainingTime(shiftBounds(next).end - now)}`
        : commute && ['daily', 'night'].includes(next.type)
          ? departure(next)
          : next.actualRecorded
            ? '✓ Skutečnost potvrzena'
            : 'Uložený plán';
    detail.innerHTML = 'Detail <span aria-hidden="true">›</span>';
    detail.onclick = () => navigationUI?.openShiftDetail(next);
  } else {
    delete detail.dataset.shiftId;
    $('heroShiftLabel').textContent = 'VÁŠ PLÁN';
    $('heroShiftType').hidden = true;
    $('nextShift').textContent = 'Žádná další směna';
    $('nextTime').textContent = '';
    $('nextNote').hidden = true;
    $('heroDeparture').textContent = 'Plánujte podle svého rozpisu';
    detail.textContent = 'Přidat směnu';
    detail.onclick = () => $('addShift').click();
  }
  activityUI?.render();
}
function notesForDay(date) {
  return [
    ...new Set(
      state.shifts
        .filter((s) => s.date === date)
        .map((s) => String(s.note || '').trim())
        .filter(Boolean),
    ),
  ].join(' · ');
}
function shiftBounds(shift) {
  return modelShiftBounds(shift) || { start: new Date(NaN), end: new Date(NaN) };
}
function remainingTime(ms) {
  const minutes = Math.max(0, Math.ceil(ms / 60000)),
    hours = Math.floor(minutes / 60),
    rest = minutes % 60;
  return hours ? `${hours} h ${rest} min` : `${rest} min`;
}

function ensureYears(select, preferredYear) {
  const current = new Date().getFullYear(),
    value = Number(preferredYear ?? select.value) || month.getFullYear();
  select.replaceChildren();
  for (let y = Math.min(current - 3, value - 1); y <= Math.max(current + 3, value + 1); y++) {
    const o = new Option(String(y), String(y), y === value, y === value);
    select.add(o);
  }
}
function renderLeave() {
  ensureYears($('leaveYear'));
  const year = Number($('leaveYear').value),
    ledger = compensatoryLedger(state),
    s = leaveSummary(state, year),
    recoveryCount = s.recoveryUsed + s.recoveryPlanned,
    cards = [
      ...(s.indispositionHours
        ? [
            [
              'Indispoziční volno · starší záznamy',
              `${number.format(s.indispositionHours)} h`,
              'Historická evidence · oddělené od regenerace',
              0,
            ],
          ]
        : []),
      [
        'Směnové volno',
        `${s.shiftOffDays} dnů`,
        `${number.format(s.shiftOffHours)} h evidence vyrovnání · nepřičítá se do fondu`,
        0,
      ],
      [
        'Dovolená',
        `${number.format(s.vacationLeft)} h zbývá`,
        `${number.format(s.vacationUsed)} h vybráno · ${number.format(s.vacationPlanned)} h naplánováno`,
        state.vacationTotal
          ? ((s.vacationUsed + s.vacationPlanned) / state.vacationTotal) * 100
          : 0,
      ],
      [
        'Regenerační volno',
        `${number.format(s.recoveryLeft)} směn zbývá`,
        `${s.recoveryUsed} vybráno · ${s.recoveryPlanned} naplánováno`,
        s.recoveryTotal ? (recoveryCount / s.recoveryTotal) * 100 : recoveryCount ? 100 : 0,
      ],
      [
        'Náhradní volno',
        `${number.format(ledger.totals.remaining)} h zbývá poskytnout`,
        `${number.format(ledger.totals.entitled)} h nárok · ${number.format(ledger.totals.provided)} h poskytnuto · ${number.format(ledger.totals.planned)} h naplánováno (všechny roky)`,
        ledger.totals.entitled ? (ledger.totals.provided / ledger.totals.entitled) * 100 : 0,
      ],
      [
        'Nemoc',
        `${number.format(s.sicknessHours)} h`,
        `${number.format(s.sicknessHours)} hodin evidováno v tomto roce`,
        0,
      ],
      [
        'Lékař',
        `${number.format(s.doctorHours)} h`,
        `${number.format(s.doctorHours)} hodin placeného volna`,
        0,
      ],
    ];
  $('recoveryAnnual').value = s.recoveryTotal;
  $('recoveryStatus').textContent = 'Rok '+year+' · Čerpáno a plánováno: '+recoveryCount+' z '+s.recoveryTotal+
    (recoveryCount > s.recoveryTotal ? ' · Překročeno o '+(recoveryCount-s.recoveryTotal) : '');
  $('leaveCards').replaceChildren(
    ...cards.map(([title, value, detail, progress]) => {
      const a = document.createElement('article');
      a.className = 'leave-card';
      const h = document.createElement('h2'),
        strong = document.createElement('strong'),
        p = document.createElement('p'),
        bar = document.createElement('div'),
        fill = document.createElement('i');
      h.textContent = title;
      strong.textContent = value;
      p.textContent = detail;
      bar.className = 'progress';
      fill.style.width = `${Math.min(100, progress || 0)}%`;
      bar.append(fill);
      a.append(h, strong, p, bar);
      return a;
    }),
  );
  const rows = state.shifts
    .filter((s) => s.date.startsWith(`${year}-`))
    .flatMap((s) => {
      const leave = paidLeaveHours(s);
      if (['daily', 'night'].includes(s.type))
        return [
          leave.doctor ? { date: s.date, type: 'doctor', hours: leave.doctor } : null,
          leave.vacation ? { date: s.date, type: 'vacation', hours: leave.vacation } : null,
        ].filter(Boolean);
      return [
        'vacation',
        'recovery',
        'indisposition',
        'shiftOff',
        'compensatory',
        'sickness',
        'doctor',
      ].includes(s.type)
        ? [{ date: s.date, type: s.type, hours: shiftHours(s) }]
        : [];
    })
    .sort((a, b) => a.date.localeCompare(b.date));
  $('leaveList').replaceChildren(
    ...(rows.length
      ? rows.map((s) => {
          const r = document.createElement('div');
          r.className = 'leave-row';
          r.innerHTML = `<span>${new Date(`${s.date}T12:00`).toLocaleDateString('cs-CZ')}</span><strong>${SHIFT_TYPES[s.type]}</strong><span>${number.format(s.hours)} h</span>`;
          return r;
        })
      : [
          Object.assign(document.createElement('p'), {
            textContent: 'Zatím není naplánované žádné volno.',
          }),
        ]),
  );
}

function renderSalary() {
  ensureYears($('salaryYear'));
  const year = Number($('salaryYear').value),
    data = MONTHS.map((label, index) => {
      const p = `${year}-${String(index + 1).padStart(2, '0')}`,
        calc = derived.calculation(p);
      return { label, period: p, calc, hasData: derived.annual(year).months[index].hasData };
    }),
    max = Math.max(1, ...data.map((d) => d.calc.net)),
    total = derived.annual(year).totals.net;
  $('yearNet').textContent = money.format(total);

  $('salaryChart').replaceChildren();
  $('salaryTable').replaceChildren();
  const labels = 'Led Úno Bře Dub Kvě Čvn Čvc Srp Zář Říj Lis Pro'.split(' ');
  for (const [i,d] of data.entries()) {
    const bar = document.createElement('button');
    bar.setAttribute('aria-label',d.label+' · '+(d.hasData ? money.format(d.calc.net) : 'bez evidence'));
    const fill = document.createElement('span');
    fill.style.height = (d.hasData ? Math.max(2,100*d.calc.net/max) : 0)+'px';
    bar.append(fill,labels[i]);
    bar.onclick = () => openSalaryDetail(d.period);
    $('salaryChart').append(bar);
    const row = document.createElement('button');
    row.className = 'salary-month';
    row.dataset.period = d.period;
    row.innerHTML = `${d.label[0].toUpperCase()+d.label.slice(1)}<strong>${d.hasData?money.format(d.calc.net):'—'}</strong>`;
    row.onclick = () => {
      const top = row.getBoundingClientRect().top;
      if (expandedPay === d.period) {
        expandedPay = '';
        renderSalary();
      } else openSalaryDetail(d.period);
      const active = $('salaryTable').querySelector('[data-period="'+d.period+'"]');
      active.focus({preventScroll:true});
      window.scrollBy(0,active.getBoundingClientRect().top-top);
    };
    $('salaryTable').prepend(row);
  }
  if (!expandedPay.startsWith(year+'-')) expandedPay = '';
  const current = data[payIndex];
  highlightPay(current.period,current.calc.net);
  if (expandedPay) openSalaryDetail(expandedPay);
}
let payIndex = new Date().getMonth(), expandedPay = localIso().slice(0,7);
function highlightPay(key,net) {
  payIndex = Number(key.slice(5))-1;
  $('currentMonthLabel').textContent = MONTHS[payIndex]+' '+key.slice(0,4);
  $('currentMonthNet').textContent = money.format(net);
  Array.from($('salaryChart').children).forEach((bar,i)=>bar.setAttribute('aria-pressed',i===payIndex));
  for (const row of $('salaryTable').querySelectorAll('button.salary-month')) {
    row.setAttribute('aria-pressed',row.dataset.period===key);
    row.setAttribute('aria-expanded',row.dataset.period===expandedPay);
  }
}
function appendMonthlyRewards(content, period) {
  const entry = state.salaryHistory?.[period] || {};
  const items = Array.isArray(entry.rewards) ? entry.rewards.slice() : [];
  if (!items.length && Number(entry.bonus) > 0) {
    items.push({ name: 'Odměna', amount: Number(entry.bonus) });
  }
  const locked = Boolean(state.closedMonths?.[period]);
  const box = document.createElement('section');
  box.className = 'monthly-rewards';
  const editor = document.createElement('div');
  function button(label, action) {
    const control = document.createElement('button');
    control.type = 'button';
    control.className = 'outline';
    control.textContent = label;
    control.disabled = locked;
    control.onclick = action;
    return control;
  }
  function save(next) {
    if (!ensureMonthOpen(period)) return;
    state.salaryHistory ??= {};
    state.salaryHistory[period] = {
      ...state.salaryHistory[period],
      rewards: next,
      bonus: next.reduce((sum, item) => sum + Number(item.amount), 0),
    };
    if (persist('Odměny za měsíc')) openSalaryDetail(period);
  }
  function edit(index) {
    const form = document.createElement('form');
    form.innerHTML = '<label>Hrubá odměna (Kč)<input type="number" name="amount" min="1" step="1" max="9999999" required></label><label>Název odměny (volitelný)<input name="title" maxlength="60"></label><button type="submit" class="primary">Uložit odměnu</button>';
    const item = items[index];
    if (item) {
      form.elements.amount.value = item.amount;
      form.elements.namedItem('title').value = item.name;
      form.append(button('Odebrat odměnu', () => save(items.filter((_, i) => i !== index))));
    }
    form.append(button('Zrušit', () => editor.replaceChildren(add)));
    form.onsubmit = (event) => {
      event.preventDefault();
      const next = items.slice();
      next[index] = {
        name: form.elements.namedItem('title').value.trim() || 'Odměna',
        amount: form.elements.amount.valueAsNumber,
      };
      save(next);
    };
    editor.replaceChildren(form);
    form.elements.amount.focus();
  }
  const add = button('＋ Přidat odměnu', () => edit(items.length));
  items.forEach((item, index) => {
    const row = document.createElement('div');
    row.className = 'salary-detail-row';
    const name = document.createElement('span');
    name.textContent = item.name;
    const amount = document.createElement('b');
    amount.textContent = money.format(item.amount);
    row.append(name, amount, button('Upravit', () => edit(index)));
    box.append(row);
  });
  editor.append(add);
  box.append(editor);
  content.append(box);
}

function openSalaryDetail(period) {
  const [year, monthIndex] = period.split('-').map(Number),
    settings = settingsForPeriod(state, period),
    p = calculatePeriod(state, period, periodShifts(period)),
    inline = activeView === 'salary' && !$('salaryDetailDialog').open,
    content = inline ? document.createElement('div') : $('salaryDetailContent');
  $('inlinePay')?.remove();
  if (inline) {
    $('salaryDetailContent').replaceChildren();
    if (Number($('salaryYear').value)!==year) {
      $('salaryYear').value = year;
      expandedPay='';
      renderSalary();
    }
    expandedPay = period;
    highlightPay(period,p.net);
    $('salaryMonths').open = true;
    content.id = 'inlinePay';
    content.className = 'calc';
    $('salaryTable').querySelector('[data-period="'+period+'"]').after(content);
  }
  $('salaryDetailTitle').textContent =
    `${MONTHS[monthIndex - 1][0].toUpperCase()}${MONTHS[monthIndex - 1].slice(1)} ${year}`;
  content.replaceChildren();
  const section = (title) => {
    const h = document.createElement('h3');
    h.className = 'salary-detail-heading';
    h.textContent = title;
    content.append(h);
  };
  const row = (label, value, strong = false) => {
    const item = document.createElement('div');
    item.className = `salary-detail-row${strong ? ' total' : ''}`;
    const name = document.createElement('span'),
      amount = document.createElement('strong');
    name.textContent = label;
    amount.textContent = money.format(value === 0 ? 0 : value);
    item.append(name, amount);
    content.append(item);
  };
  section('Odpracované a započtené hodiny');
  const hours = document.createElement('p');
  hours.className = 'salary-detail-hours';
  hours.textContent = `Fond ${number.format(p.fund.total)} h · odpracováno ${number.format(p.worked)} h · náhrady ${number.format(p.replacementHours)} h · přesčas ${number.format(p.overtime)} h · dovolená ${number.format(p.vacation)} h · lékař ${number.format(p.doctor)} h · nemoc ${number.format(p.sickness)} h${p.indisposition ? ` · dřívější IV ${number.format(p.indisposition)} h` : ''} · SmV ${number.format(p.shiftOffHours || 0)} h (vyrovnání, nezapočteno do práce)`;
  content.append(hours);
  const lock = document.createElement('button');
  lock.type = 'button';
  lock.className = 'outline';
  lock.textContent = state.closedMonths?.[period]
    ? '🔒 Měsíc je uzavřený · odemknout'
    : 'Uzavřít tento měsíc';
  lock.addEventListener('click', () => openMonthLock(period));
  content.append(lock);
  const compare = document.createElement('button');
  compare.type = 'button';
  compare.id = 'compareSalaryOvertime';
  compare.className = 'outline';
  compare.textContent = 'Porovnat proplacení přesčasu / náhradní volno';
  compare.onclick = () => quickTools.compare(period);
  content.append(compare);
  section('Odměny za měsíc');
  appendMonthlyRewards(content, period);
  section('Průměry z výplatní pásky');
  const averagesForm = document.createElement('form');
  averagesForm.className = 'salary-averages';
  const fields = document.createElement('div');
  fields.className = 'settings-grid';
  for (const [key, label, value] of [
    ['averageHourly', 'Hodinový výdělek (Kč/h)', p.averageHourly],
    ['sicknessAverage', 'Průměr za nemoc (Kč/8 h)', p.sicknessAverage],
  ]) {
    const wrapper = document.createElement('label');
    wrapper.textContent = label;
    const input = document.createElement('input');
    input.name = key;
    input.type = 'number';
    input.min = '0';
    input.step = '0.01';
    input.required = true;
    input.disabled = Boolean(state.closedMonths?.[period]);
    input.value = String(value);
    wrapper.append(input);
    fields.append(wrapper);
  }
  const hint = document.createElement('p');
  hint.className = 'tariff-hint';
  hint.textContent = `V Nastavení: ${number.format(Number(settings.averageHourly) || 0)} Kč/h · nemoc ${number.format(Number(settings.sicknessAverage) || 0)} Kč/8 h. Uložené průměry platí pouze pro tento měsíc.`;
  const save = document.createElement('button');
  save.type = 'submit';
  save.className = 'primary';
  save.textContent = 'Uložit';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'outline';
  reset.textContent = 'Převzít z Nastavení';
  save.disabled = reset.disabled = Boolean(state.closedMonths?.[period]);
  reset.addEventListener('click', () => {
    if (!ensureMonthOpen(period)) return;
    const entry = state.salaryHistory?.[period];
    if (entry) {
      delete entry.averageHourly;
      delete entry.sicknessAverage;
    }
    persist();
    openSalaryDetail(period);
    toast('Použity průměry z Nastavení');
  });
  averagesForm.append(fields, hint, save, reset);
  averagesForm.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!ensureMonthOpen(period)) return;
    if (!averagesForm.reportValidity()) return;
    const values = new FormData(averagesForm);
    state.salaryHistory ??= {};
    state.salaryHistory[period] = {
      ...state.salaryHistory[period],
      averageHourly: Number(values.get('averageHourly')),
      sicknessAverage: Number(values.get('sicknessAverage')),
    };
    persist();
    openSalaryDetail(period);
    toast('Průměry pro měsíc uloženy');
  });
  content.append(averagesForm);
  appendPayslipComparison(content, period, p);
  section('Hrubá mzda');
  row(
    `Tarif ${money.format(p.tariff)} · tabulka č. ${settings.tariffTable || 1}, třída ${settings.grade}, stupeň ${p.step} (praxe ${number.format(p.practiceYears)} let) · úvazek ${number.format(settings.employment)} %`,
    p.base,
  );
  row('Krácení tarifu za nemoc, lékaře, dovolenou, regeneraci a IV', -p.baseReduction);
  row(
    `Náhrada za nemoc · ${number.format(p.sickness)} h · ${moneyExact.format(p.sicknessAverage)} / 8 h`,
    p.sicknessPay,
  );
  row(
    `Náhrada platu za lékaře · ${number.format(p.doctor)} h · ${moneyExact.format(p.averageHourly)} / h`,
    p.doctorPay,
  );
  if (p.indisposition || p.indispositionPay)
    row(
      `Náhrada za dřívější IV · ${number.format(p.indisposition || 0)} h · ${moneyExact.format(p.averageHourly)} / h`,
      p.indispositionPay || 0,
    );
  row(
    `Náhrada za regeneraci · ${number.format(p.recovery)} h · ${moneyExact.format(p.averageHourly)} / h`,
    p.recoveryPay,
  );
  row(
    `Náhrada za dovolenou · ${number.format(p.vacation)} h · ${moneyExact.format(p.averageHourly)} / h`,
    p.vacationPay,
  );
  row(
    `Osobní příplatek · −${number.format(p.absenceHours)} h nepřítomnosti, +${number.format(p.overtimeBreakdown.filter((group) => group.rate !== null).reduce((sum, group) => sum + group.hours, 0))} h placených přesčasů`,
    p.personalPay,
  );
  row(
    `Rizikový příplatek · −${number.format(p.absenceHours)} h nepřítomnosti, +${number.format(p.overtimeBreakdown.filter((group) => group.rate !== null).reduce((sum, group) => sum + group.hours, 0))} h placených přesčasů`,
    p.riskPay,
  );
  for (const item of settings.allowances || [])
    row(
      String(item.name || 'Vlastní příplatek') +
        (item.taxed === false ? ' · bez daně z příjmů' : ' · daněný'),
      wageRound(Math.max(0, Number(item.amount) || 0)),
    );
  for (const group of p.overtimeBreakdown) {
    const label =
      group.rate === null ? 'Přesčas s náhradním volnem' : `Přesčas ${number.format(group.rate)} %`;
    row(`${label} · tarifní část · ${number.format(group.hours)} h`, group.wages);
    if (group.rate !== null)
      row(
        `Příplatek za přesčas ${number.format(group.rate)} % · ${number.format(group.hours)} h`,
        group.premium,
      );
  }
  row(`Víkend 25 % · ${number.format(p.weekendHours)} h`, p.weekendPremium);
  row(`Noc ${p.nightRate??10} % · ${number.format(p.nightHours)} h`, p.nightPremium);
  row('Práce ve svátek 100 %', p.holidayPremium);
  row('Odměny', p.bonus);
  row('Hrubá mzda celkem', p.gross, true);
  section('Odvody a daň');
  row('Sociální pojištění 7,1 %', -p.social);
  row('Zdravotní pojištění 4,5 %', -p.health);
  row('Základ daně zaokrouhlený na 100 Kč', p.taxBase);
  row('Daň před slevou 15 %', p.taxBeforeCredit);
  row('Sleva na poplatníka', -Math.min(p.taxBeforeCredit, p.taxCredit));
  if (p.disabilityCredit)
    row(
      'Sleva na invaliditu · ' + settings.disability + '. stupeň',
      -Math.min(p.disabilityCredit, Math.max(0, p.taxBeforeCredit - p.taxCredit)),
    );
  row(
    `Daňové zvýhodnění na děti · ${Math.max(0, Math.floor(Number(settings.children) || 0))}`,
    -Math.min(p.childTaxCredit, Math.max(0, p.taxBeforeCredit - p.taxCredit - p.disabilityCredit)),
  );
  if (p.untaxedAllowances) row('Příplatky osvobozené od daně z příjmů', p.untaxedAllowances);
  row('Daň po slevách', -p.tax);
  if (p.childTaxBonus) row('Daňový bonus na děti', p.childTaxBonus);
  row('Čistá mzda', p.net, true);
  const note = document.createElement('p');
  note.className = 'salary-detail-note';
  note.textContent =
    'Přesčas podle § 127: tarifní část z měsíčního fondu, osobní a rizikový příplatek zahrnuté v jejich řádcích; příplatek 25/50 % z průměrného výdělku. Náhradní volno místo platu za přesčas. Orientační výpočet podle uloženého tarifu, směn a příplatků. Skutečná výplatní páska může obsahovat další zákonné položky.';
  content.append(note);
  if (inline) {
    const tools = document.createElement('details');
    tools.innerHTML = '<summary>Průměry z výplatní pásky a další možnosti</summary>';
    averagesForm.previousElementSibling.remove();
    tools.append(averagesForm,lock,compare);
    const rewards = content.querySelector('.monthly-rewards');
    rewards.previousElementSibling.remove();
    content.prepend(rewards);
    content.append(tools);
    rewards.after(content.querySelector('.import-slip'),content.querySelector('.payslip-comparison'));
  } else $('salaryDetailDialog').showModal();
}
$('closeSalaryDetail').addEventListener('click', () => $('salaryDetailDialog').close());
$('closeSalaryDetailFooter').addEventListener('click', () => $('salaryDetailDialog').close());
const recoveryDraft = new Map();
function showRecoveryYear() {
  const year = $('settingsRecoveryYear').value;
  const summary = leaveSummary(state, Number(year));
  const field = $('settingsRecoveryTotal');
  field.value = recoveryDraft.get(year) ?? summary.recoveryTotal;
  $('settingsRecoveryHint').textContent =
    `Rok ${year} · Vyčerpáno: ${summary.recoveryUsed} · Naplánováno: ${summary.recoveryPlanned}`;
}
$('settingsRecoveryYear').onchange = showRecoveryYear;
$('settingsRecoveryTotal').oninput = event => {
  const field = event.target;
  const year = $('settingsRecoveryYear');
  year.disabled = !field.validity.valid;
  if (field.validity.valid) recoveryDraft.set(year.value, field.valueAsNumber);
};

function renderSettings() {
  if (setupActive || settingsDirty || settingsLoaded) return;
  const form = $('settingsForm');
  if (!settingsPeriodExplicit || !$('settingsEffectiveFrom').value)
    $('settingsEffectiveFrom').value = period();
  const effective = settingsForPeriod(state, $('settingsEffectiveFrom').value);
  $('settingsHistoryList').textContent =
    Object.keys(state.settingsHistory || {})
      .sort()
      .map((p) => `Platnost od ${monthLabel(p)}`)
      .join(' · ') || 'Dosavadní nastavení zůstává výchozím pro starší měsíce.';
  for (const [key, value] of Object.entries(effective)) {
    const input = form.elements.namedItem(key);
    if (!input || !('value' in input)) continue;
    if (input.type === 'checkbox') input.checked = Boolean(value);
    else input.value = value ?? '';
  }
  form.elements.creditedYears.value = practiceYearsForPeriod(
    effective,
    $('settingsEffectiveFrom').value,
  );
  form.elements.cycleStart.required = ['2d2n4', '4d4'].includes(form.elements.shiftPattern.value);
  updateWorkModeHint();
  recoveryDraft.clear();
  $('settingsRecoveryYear').disabled = false;
  ensureYears($('settingsRecoveryYear'), month.getFullYear());
  showRecoveryYear();
  form.elements.vacationTotal.value = state.vacationTotal ?? DEFAULT_STATE.vacationTotal;
  updateTariffPreview();
  const rows = $('allowanceRows');
  rows.replaceChildren();
  for (const item of effective.allowances || []) addAllowanceRow(item);
  settingsLoaded = true;
  form.dataset.loadedPeriod = $('settingsEffectiveFrom').value;
  navigationUI?.applySettingsCategory();
}
function updateWorkModeHint() {
  const f = $('settingsForm'),
    pattern = f.elements.shiftPattern.value,
    norm = Number(f.elements.dailyHours.value) || 8;
  const text =
    pattern === '2d2n4'
      ? '2 denní + 2 noční + 4 dny volna. Denní od 6:30, noční od 18:30; 11 h práce a dvě přestávky celkem 90 minut.'
      : pattern === '4d4'
        ? '4 denní směny + 4 dny volna. Přednastavený začátek 6:30 a délka 8 hodin.'
        : 'Směny zadáváte ručně; datum periody může zvýrazňovat pracovní část cyklu 4 + 4.';
  $('workModeHint').textContent =
    text + ' Denní norma pro fond: ' + number.format(norm) + ' h při plném úvazku.';
}
function updateTariffPreview(clamp = false) {
  const form = $('settingsForm'),
    table = Number(form.elements.tariffTable.value) || 1;
  const range = tariffGradeRange(table),
    grade = form.elements.grade,
    stepField = form.elements.step;
  grade.min = range.min;
  grade.max = range.max;
  stepField.max = range.maxStep;
  if (clamp) {
    grade.value = String(
      Math.min(range.max, Math.max(range.min, Number(grade.value) || range.min)),
    );
    stepField.value = String(Math.min(range.maxStep, Math.max(1, Number(stepField.value) || 1)));
  }
  const footnote =
    table === 4 && Number(grade.value) >= 15
      ? ' Třídy 15 a 16 platí jen pro akademické pracovníky státních vysokých škol.'
      : '';
  const selectedPeriod = $('settingsEffectiveFrom').value || period(),
    effective = settingsForPeriod(state, selectedPeriod),
    year = Number(selectedPeriod.slice(0, 4)),
    automatic = form.elements.tariffAuto.checked;
  const practiceYears = practiceYearsForPeriod(
    {
      creditedYears: Number(form.elements.creditedYears.value) || 0,
      practiceReferencePeriod: selectedPeriod,
      practiceAnniversaryMonth: Number(form.elements.practiceAnniversaryMonth.value) || 1,
    },
    selectedPeriod,
  );
  if (automatic) {
    const step = stepForPractice(practiceYears, table);
    stepField.value = step;
    stepField.readOnly = true;
    const tariff = tariffFor(selectedPeriod, grade.value, step, table);
    if (tariff !== null) {
      form.elements.tariff.value = tariff;
      form.elements.tariff.readOnly = true;
      const effective = tariffEffectiveFrom(selectedPeriod, table);
      $('tariffHint').textContent =
        'Tabulka č. ' +
        table +
        ' pro ' +
        MONTHS[Number(selectedPeriod.slice(5)) - 1] +
        ' ' +
        year +
        ': třída ' +
        grade.value +
        ', stupeň ' +
        step +
        ', tarif ' +
        money.format(tariff) +
        ' (sazba od 1. ' +
        Number(effective.slice(5)) +
        '. ' +
        effective.slice(0, 4) +
        '). Praxe v tomto měsíci: ' +
        number.format(practiceYears) +
        ' let. Každý rok se navýší ve zvoleném měsíci.' +
        footnote;
    } else {
      form.elements.tariff.value = effective.manualTariff ?? effective.tariff;
      form.elements.tariff.readOnly = false;
      $('tariffHint').textContent =
        (year === 2025 || year === 2026
          ? 'Pro tabulku č. ' +
            table +
            ' zvolte platovou třídu ' +
            range.min +
            '–' +
            range.max +
            '.'
          : 'Pro rok ' + year + ' není ověřená tabulka č. ' + table + '. Zadejte tarif ručně.') +
        footnote;
    }
  } else {
    stepField.readOnly = false;
    form.elements.tariff.readOnly = false;
    $('tariffHint').textContent =
      'Ruční tarif. Automatické částky tabulek č. 1–4 jsou dostupné pro roky 2025 a 2026.' +
      footnote;
  }
}
$('settingsForm').addEventListener('input', (event) => {
  if (
    ['grade', 'creditedYears', 'practiceAnniversaryMonth', 'tariffAuto'].includes(event.target.name)
  )
    updateTariffPreview();
});
$('settingsEffectiveFrom').addEventListener('change', () => {
  if ($('settingsEffectiveFrom').value) {
    if (settingsDirty) {
      $('settingsDraftStatus').textContent = 'Nejprve uložte nebo zrušte rozepsané změny.';
      $('settingsEffectiveFrom').value = $('settingsForm').dataset.loadedPeriod;
      return;
    }
    settingsPeriodExplicit = true;
    settingsLoaded = false;
    renderSettings();
  }
});
$('settingsForm').elements.tariffTable.addEventListener('change', () => updateTariffPreview(true));
$('settingsForm').elements.practiceAnniversaryMonth.addEventListener('change', () =>
  updateTariffPreview(),
);
function addAllowanceRow(item = { name: '', amount: 0 }) {
  const row = document.createElement('div');
  row.className = 'allowance-row';
  const name = document.createElement('input');
  name.type = 'text';
  name.placeholder = 'Název příplatku';
  name.maxLength = 80;
  name.required = true;
  name.setAttribute('aria-label', 'Název příplatku');
  name.value = item.name;
  const amount = document.createElement('input');
  amount.type = 'number';
  amount.min = '0';
  amount.step = '1';
  amount.required = true;
  amount.setAttribute('aria-label', 'Částka příplatku v Kč');
  amount.value = item.amount;
  const remove = document.createElement('button');
  remove.type = 'button';
  remove.className = 'outline';
  remove.textContent = '×';
  remove.setAttribute('aria-label', 'Odebrat příplatek');
  remove.addEventListener('click', () => row.remove());
  const label = document.createElement('label');
  label.className = 'check';
  const taxed = document.createElement('input');
  taxed.type = 'checkbox';
  taxed.checked = item.taxed !== false;
  taxed.dataset.taxed = '';
  label.append(taxed, document.createTextNode('Daněný'));
  row.append(name, amount, label, remove);
  $('allowanceRows').append(row);
}
$('addAllowance').addEventListener('click', () => addAllowanceRow());

function openShift(shift = null, date = localIso(), mode) {
  const source = shift;
  mode ??= shift?.actualRecorded ? 'actual' : 'plan';
  if (shift?.actualRecorded && mode === 'plan' && shift.planSnapshot) shift = shift.planSnapshot;
  if (!shift) shift = cycleShift(date, state.settings);
  if (!shift && state.userProfile?.mpPraha === true)
    shift = {
      date,
      type: 'daily',
      length: Number(state.settings.defaultShiftHours) || 8,
      start: state.settings.defaultShiftStart || '06:30',
      breakMinutes: Number(state.settings.defaultBreakMinutes) || 0,
      breakPaid: false,
      breakCount: Number(state.settings.defaultBreakCount) || 1,
    };
  editingId = shift?.id || null;
  const f = $('shiftForm');
  f.reset();
  f.dataset.defaultBreakCount = String(shift?.breakCount || 1);
  f.dataset.cycleBreakConvention = String(Boolean(shift?.cycleBreakConvention));
  $('shiftEvidenceMode').value = mode;
  f.elements.date.value = shift?.date || date;
  f.elements.type.querySelector('[data-legacy-type]')?.remove();
  if (shift?.type === 'indisposition') {
    const legacy = new Option(SHIFT_TYPES.indisposition, 'indisposition');
    legacy.dataset.legacyType = '';
    legacy.hidden = true;
    f.elements.type.add(legacy);
  }
  f.elements.type.value = shift?.type || 'daily';
  const lengthSelect = f.elements.namedItem('length'),
    selectedLength = String(
      shift?.standaloneOvertime ? 8 : (shift?.length ?? (shift?.type === 'night' ? 11 : 8)),
    );
  lengthSelect.querySelector('[data-imported-length]')?.remove();
  if (![...lengthSelect.options].some((option) => option.value === selectedLength)) {
    const option = new Option(`${selectedLength} h`, selectedLength);
    option.dataset.importedLength = '';
    lengthSelect.add(option);
  }
  lengthSelect.value = selectedLength;
  f.elements.start.value = shift?.start || (shift?.type === 'night' ? '18:30' : '06:30');
  setServiceTagFields(f, shift);
  for (const key of ['manualEnd', 'note']) f.elements[key].value = shift?.[key] || '';
  f.elements.shiftOffHours.value = shift?.type === 'shiftOff' ? Number(shift.length) || 0 : 0;
  for (const key of [
    'doctorHours',
    'vacationHours',
    'overtime',
    'extraOvertime',
    'compensatoryHours',
    'holidayHours',
  ])
    f.elements[key].value = shift?.[key] || 0;
  f.elements.overtimeBasis.value = shift?.overtimeBasis || 'unknown';
  f.elements.overtimeRate.value =
    shift?.overtimeRateMode === 'manual' && [25, 50].includes(Number(shift.overtimeManualRate))
      ? String(shift.overtimeManualRate)
      : 'auto';
  f.elements.extraOvertimeRate.value = '25';
  for (const key of ['overtimeAsLeave', 'extraAsLeave', 'holidayWorked', 'wholeOvertime'])
    f.elements[key].checked = Boolean(shift?.[key]);
  activityUI?.editorOpened(shift);
  const automatic = formManualOvertime(f),
    explicit = Number(shift?.overtime) || 0;
  f.dataset.explicitOvertime = String(explicit);
  f.dataset.convertedManual = 'false';
  f.dataset.manualSettingsTouched = 'false';
  f.elements.overtime.value = String(round(explicit + automatic));
  if (automatic && !explicit)
    f.elements.overtimeAsLeave.checked = Boolean(shift?.manualOvertimeAsLeave);
  $('shiftEvidenceHint').textContent =
    mode === 'actual'
      ? 'Ukládáte skutečnost. Původní plán zůstane zachovaný.'
      : 'Ukládáte původní plán. Zapsaná skutečnost se tím nemění.';
  $('restorePlannedShift').hidden = !source?.actualRecorded;
  $('restorePlannedShift').textContent = source?.planSnapshot
    ? 'Vrátit evidenci k původnímu plánu'
    : 'Odstranit skutečnost bez původního plánu';
  $('shiftDialogTitle').textContent = editingId ? 'Upravit směnu' : shift?.type === 'doctor' ? 'Přidat lékaře' : 'Přidat směnu';
  $('shiftForm').querySelector('.eyebrow').textContent =
    mode === 'actual' ? 'SKUTEČNÝ PRŮBĚH' : 'PŮVODNÍ PLÁN';
  $('deleteShift').hidden = !editingId;
  confirmationUI?.editor(editingId);
  updateShiftSummary();
  navigationUI?.editorOpened(shift);
  $('shiftDialog').showModal();
}
function editingEvidence() {
  const source = state.shifts.find((s) => s.id === editingId);
  return $('shiftEvidenceMode').value === 'plan' && source?.actualRecorded && source.planSnapshot
    ? source.planSnapshot
    : source;
}
function formManualOvertime(f) {
  if (editingEvidence()?.standaloneOvertime) return 0;
  return manualOvertime({
    ...timeAnchors(f),
    ...breakValues(f),
    type: f.elements.type.value,
    length: Number(f.elements.namedItem('length').value),
    start: f.elements.start.value,
    manualEnd: f.elements.manualEnd.value,
    extraOvertime: 0,
  });
}
function syncManualOvertimeField(f) {
  f.elements.overtime.value = String(
    round((Number(f.dataset.explicitOvertime) || 0) + formManualOvertime(f)),
  );
}
function updateShiftSummary() {
  const f = $('shiftForm'),
    isDoctor = ['doctor', 'recovery', 'indisposition', 'shiftOff'].includes(f.elements.type.value),
    isNight = f.elements.type.value === 'night',
    isWork = ['daily', 'night'].includes(f.elements.type.value),
    existing = editingEvidence();
  const isStandalone = isWork && Boolean(existing?.standaloneOvertime),
    canSplit = isWork && !isStandalone && !f.elements.wholeOvertime.checked,
    legacyNight = isNight && existing?.type === 'night' && Number(existing.length) !== 11;
  if (isStandalone && f.dataset.actualStartAt && f.dataset.actualEndAt) {
    f.elements.overtime.value = shiftHours({
      ...timeAnchors(f),
      ...breakValues(f),
      standaloneOvertime: true,
      type: f.elements.type.value,
      date: f.elements.date.value,
      start: f.elements.start.value,
      length: Number(f.elements.overtime.value),
      overtime: Number(f.elements.overtime.value),
    });
  }
  $('shiftLengthLabel').textContent =
    f.elements.type.value === 'doctor' ? 'Počet hodin u lékaře' : 'Délka směny';
  f.elements.namedItem('length').disabled = isStandalone || (isNight && !legacyNight);
  f.elements.namedItem('length').closest('label').hidden =
    isStandalone || f.elements.type.value === 'shiftOff';
  if (isNight && !legacyNight) f.elements.namedItem('length').value = '11';
  const isOff = f.elements.type.value === 'shiftOff';
  $('shiftOffHoursLabel').hidden = !isOff;
  f.elements.shiftOffHours.disabled = !isOff;
  if (isOff) {
    const length = f.elements.namedItem('length'),
      value = String(Number(f.elements.shiftOffHours.value) || 0);
    if (![...length.options].some((o) => o.value === value)) {
      const option = new Option(value + ' h', value);
      option.dataset.importedLength = '';
      length.add(option);
    }
    length.value = value;
  }
  f.elements.start.disabled = isOff;
  f.elements.start.closest('label').hidden = isOff;
  f.elements.manualEnd.disabled = isStandalone || isOff;
  f.elements.manualEnd.closest('label').hidden = isStandalone || isOff;
  $('overtimeHoursTitle').textContent = isStandalone
    ? 'Počet hodin přesčasu (h)'
    : 'Přesčas ve směně (h)';
  f.elements.overtime.min = isStandalone ? '0.25' : '0';
  for (const key of [
    'wholeOvertime',
    'overtime',
    'overtimeRate',
    'overtimeAsLeave',
    'compensatoryHours',
    'holidayWorked',
    'holidayHours',
  ]) {
    f.elements[key].disabled = isDoctor;
    f.elements[key].closest('label').hidden =
      isDoctor ||
      (isStandalone &&
        ['wholeOvertime', 'compensatoryHours', 'holidayWorked', 'holidayHours'].includes(key));
  }
  f.elements.wholeOvertime.disabled = !isWork || isStandalone;
  f.elements.wholeOvertime.closest('label').hidden = !isWork || isStandalone;
  for (const key of ['doctorHours', 'vacationHours']) {
    f.elements[key].disabled = !canSplit;
    f.elements[key].closest('label').hidden = !canSplit;
  }
  const hasAddedOvertime = isWork && !isStandalone && Number(existing?.extraOvertime) > 0;
  for (const label of $$('[data-added-overtime]')) {
    label.hidden = !hasAddedOvertime;
    for (const input of label.querySelectorAll('input,select')) input.disabled = !hasAddedOvertime;
  }
  const rateChoice = f.elements.overtimeRate.value,
    manualRateChoice = ['25', '50'].includes(rateChoice),
    automatic = formManualOvertime(f),
    draft = {
      overtimeRateMode: manualRateChoice ? 'manual' : 'auto',
      overtimeManualRate: manualRateChoice ? Number(rateChoice) : null,
      ...timeAnchors(f),
      ...breakValues(f),
      id: editingId || 'rest-draft',
      date: f.elements.date.value,
      type: f.elements.type.value,
      length: Number(f.elements.namedItem('length').value),
      standaloneOvertime: isStandalone,
      start: f.elements.start.value,
      manualEnd: isStandalone ? '' : f.elements.manualEnd.value,
      doctorHours: canSplit ? Number(f.elements.doctorHours.value) : 0,
      vacationHours: canSplit ? Number(f.elements.vacationHours.value) : 0,
      overtime: isDoctor ? 0 : Math.max(0, round(Number(f.elements.overtime.value) - automatic)),
      extraOvertime: hasAddedOvertime ? Number(f.elements.extraOvertime.value) : 0,
      wholeOvertime: f.elements.wholeOvertime.checked && isWork,
    },
    extra = overtimeHours(draft),
    pause =
      customBreak(draft)?.minutes ??
      (['vacation', 'doctor', 'recovery', 'indisposition', 'shiftOff'].includes(draft.type)
        ? 0
        : shiftHours(draft) >= 11
          ? 90
          : 30);
  activityUI?.validateBreak(draft);
  const tooMuchLeave =
      canSplit &&
      Math.max(0, draft.doctorHours) + Math.max(0, draft.vacationHours) >
        plannedHours(draft) + 0.001,
    leave = paidLeaveHours(draft);
  for (const key of ['doctorHours', 'vacationHours'])
    f.elements[key].setCustomValidity(
      tooMuchLeave ? 'Součet lékaře a dovolené přesahuje délku směny.' : '',
    );
  $('shiftSummary').textContent = isOff
    ? `SmV · ${f.elements.namedItem('length').value} h evidovaného vyrovnávacího volna · 0 odpracovaných hodin`
    : tooMuchLeave
      ? 'Součet lékaře a dovolené přesahuje plánovanou délku směny.'
      : isStandalone
        ? `Přesčas ${number.format(shiftHours(draft))} h · konec ${shiftEnd(draft)} · ${Number(f.dataset.defaultBreakCount) > 1 ? f.dataset.defaultBreakCount + ' přestávky celkem' : 'pauza'} ${pause} min${customBreak(draft) ? (draft.breakPaid ? ' (započtená)' : ' (nezapočtená)') : ''}`
        : `Konec ${shiftEnd(draft)} · ${draft.wholeOvertime ? 'přesčas + ' : ''}${number.format(draft.wholeOvertime ? shiftHours(draft) : plannedHours(draft))} h${extra && !draft.wholeOvertime ? ` + přesčas ${number.format(extra)} h` : ''}${leave.doctor ? ` · lékař ${number.format(leave.doctor)} h` : ''}${leave.vacation ? ` · dovolená ${number.format(leave.vacation)} h` : ''} · ${Number(f.dataset.defaultBreakCount) > 1 ? f.dataset.defaultBreakCount + ' přestávky celkem' : 'pauza'} ${pause} min${customBreak(draft) ? (draft.breakPaid ? ' (započtená)' : ' (nezapočtená)') : ''}${isDoctor && !isOff ? ' · placené volno' : ''}`;
  f.elements.overtimeRate.disabled = !isWork;
  f.elements.extraOvertimeRate.disabled = true;
  const parts = overtimeParts(
    draft,
    state.shifts.filter((s) => s.id !== editingId).concat(draft),
    state.settings,
  );
  $('shiftOvertimeRule').textContent = manualRateChoice
    ? `Ruční příplatek ${rateChoice} % pro všechny přesčasy této směny.`
    : parts.length
      ? overtimePartsText(parts)
      : 'Automaticky: přesčas přímo navazující na směnu má příplatek 25 %.';
  lastShiftDraft = draft;
  $('explainShiftOvertime').hidden = !(extra > 0);
  renderDraftRest(draft);
}
$('shiftForm').addEventListener('input', (event) => {
  const f = event.currentTarget,
    key = event.target.name;
  if (['date', 'start'].includes(key)) {
    delete f.dataset.actualStartAt;
    delete f.dataset.actualEndAt;
  } else if (key === 'manualEnd' || (key === 'overtime' && editingEvidence()?.standaloneOvertime))
    delete f.dataset.actualEndAt;
  if (key === 'overtime') {
    if (formManualOvertime(f) > 0) {
      f.elements.manualEnd.value = '';
      f.dataset.convertedManual = 'true';
    }
    f.dataset.explicitOvertime = f.elements.overtime.value;
  } else if (
    [
      'manualEnd',
      'start',
      'length',
      'breakMode',
      'breakMinutes',
      'breakPaid',
      'breakStart',
    ].includes(key)
  ) {
    if (key === 'manualEnd' && f.dataset.convertedManual === 'true') {
      f.dataset.explicitOvertime = '0';
      f.dataset.convertedManual = 'false';
    }
    syncManualOvertimeField(f);
  } else if (['overtimeRate', 'overtimeAsLeave'].includes(key))
    f.dataset.manualSettingsTouched = 'true';
  updateShiftSummary();
});
$('shiftForm').elements.type.addEventListener('change', () => {
  const f = $('shiftForm');
  if (f.elements.type.value !== 'shiftOff' && Number(f.elements.namedItem('length').value) <= 0)
    f.elements.namedItem('length').value = '8';
  if (f.elements.type.value === 'night') {
    f.elements.start.value = '18:30';
    f.elements.namedItem('length').value = '11';
  }
  syncManualOvertimeField(f);
  updateShiftSummary();
});
$('saveShift').addEventListener('click', (event) => {
  event.preventDefault();
  const f = $('shiftForm');
  if (!f.reportValidity()) return;
  const previousEvidence = editingEvidence(),
    fd = new FormData(f),
    index = state.shifts.findIndex((s) => s.id === editingId),
    isDoctor = ['doctor', 'recovery', 'indisposition', 'shiftOff'].includes(fd.get('type')),
    isWork = ['daily', 'night'].includes(fd.get('type')),
    standalone = isWork && Boolean(previousEvidence?.standaloneOvertime),
    canSplit = isWork && !standalone && !f.elements.wholeOvertime.checked;
  const addedHours =
      isWork && !standalone ? Math.max(0, Number(f.elements.extraOvertime.value) || 0) : 0,
    automatic = isWork && !standalone ? formManualOvertime(f) : 0;
  const manualRate =
    automatic && (!state.shifts[index] || f.dataset.manualSettingsTouched === 'true')
      ? Number(f.elements.overtimeRate.value) || 25
      : previousEvidence?.manualOvertimeRate || 25;
  const manualAsLeave =
    automatic && (!state.shifts[index] || f.dataset.manualSettingsTouched === 'true')
      ? f.elements.overtimeAsLeave.checked
      : Boolean(previousEvidence?.manualOvertimeAsLeave);
  const rateChoice = f.elements.overtimeRate.value,
    manualRateChoice = isWork && ['25', '50'].includes(rateChoice);
  const shift = {
    ...(index >= 0 ? state.shifts[index] : {}),
    breakCount: Number(f.dataset.defaultBreakCount) || 1,
    ...(f.dataset.cycleBreakConvention === 'true' ? { cycleBreakConvention: true } : {}),
    ...timeAnchors(f),
    ...breakValues(f),
    ...readServiceTags(f),
    overtimeRateMode: manualRateChoice ? 'manual' : 'auto',
    overtimeManualRate: manualRateChoice ? Number(rateChoice) : null,
    id: editingId || id(),
    date: fd.get('date'),
    type: fd.get('type'),
    length:
      fd.get('type') === 'shiftOff'
        ? Number(fd.get('shiftOffHours')) || 0
        : standalone
          ? Number(fd.get('overtime')) || 0
          : fd.get('type') === 'night' && f.elements.namedItem('length').disabled
            ? 11
            : Number(fd.get('length')),
    wholeOvertime: isWork && !standalone && f.elements.wholeOvertime.checked,
    standaloneOvertime: standalone,
    extraOvertime: addedHours,
    extraOvertimeRate: Number(f.elements.extraOvertimeRate.value) || 25,
    extraAsLeave: addedHours > 0 && f.elements.extraAsLeave.checked,
    start: fd.get('start') || (fd.get('type') === 'night' ? '18:30' : '06:30'),
    manualEnd: standalone ? '' : fd.get('manualEnd'),
    doctorHours: canSplit ? Number(fd.get('doctorHours')) || 0 : 0,
    vacationHours: canSplit ? Number(fd.get('vacationHours')) || 0 : 0,
    overtime: isDoctor ? 0 : Math.max(0, round(Number(fd.get('overtime')) - automatic)),
    overtimeRate: Number(fd.get('overtimeRate')) || 25,
    overtimeAsLeave: !isDoctor && f.elements.overtimeAsLeave.checked,
    manualOvertimeRate: manualRate,
    manualOvertimeAsLeave: manualAsLeave,
    compensatoryHours: isDoctor || standalone ? 0 : Number(fd.get('compensatoryHours')) || 0,
    holidayWorked: !isDoctor && !standalone && f.elements.holidayWorked.checked,
    holidayHours: isDoctor || standalone ? 0 : Number(fd.get('holidayHours')) || 0,
    overtimeBasis: String(fd.get('overtimeBasis') || 'unknown'),
    note: String(fd.get('note') || '').trim(),
  };
  if ($('shiftEvidenceMode').value === 'plan') {
    delete shift.actualStartAt;
    delete shift.actualEndAt;
  }
  delete shift.excelSource;
  delete shift.excelPerson;
  delete shift.excelMonth;
  const evidence = saveShiftEvidence(
    index >= 0 ? state.shifts[index] : null,
    shift,
    $('shiftEvidenceMode').value,
  );
  const proposed = state.shifts.filter((s) => s.id !== editingId).concat(evidence);
  reviewRestChange(proposed, () => {
    if (activityUI?.reviewMatches()) state.activeShiftTimer = null;
    state.shifts = proposed;
    selectMonth(new Date(`${shift.date}T12:00:00`));
    $('shiftDialog').close();
    persist();
    toast('Směna uložena');
    if (
      ['vacation', 'compensatory', 'recovery'].includes(shift.type) &&
      $('shiftEvidenceMode').value === 'plan'
    )
      window.smenyOfferPlannedRequests?.();
  });
});
$('deleteShift').addEventListener('click', () => {
  if (!editingId) return;
  const chosen = editingId;
  $('shiftDialog').close();
  calendarDeleteUI.openShift(chosen);
});

function overtimePartsText(parts, manual = false) {
  return (
    (manual ? 'Ruční příplatek: ' : 'Příplatek podle plánu: ') +
    parts.map((part) => `${number.format(part.hours)} h × ${part.rate} %`).join(' · ')
  );
}
function beforeShiftTarget() {
  const key = $('overtimeForm').elements.placement.value;
  return key ? state.shifts.find(s=>String(s.id)===key) : null;
}

function refreshOvertimeTargets() {
  const f = $('overtimeForm').elements;
  f.placement.replaceChildren(new Option('Samostatně / po směně',''));
  for (const shift of state.shifts) {
    if (shift.date !== f.date.value || !['daily','night'].includes(shift.type) ||
        shift.standaloneOvertime || shift.wholeOvertime || !modelShiftBounds(shift)) continue;
    f.placement.add(new Option('Před směnou · '+SHIFT_TYPES[shift.type]+' '+shiftClock(shift),shift.id));
  }
  f.placement.closest('label').hidden = f.placement.options.length===1;
}

function positionOvertime(draft) {
  const target = beforeShiftTarget();
  if (!target) return draft;
  const end = modelShiftBounds(target).start;
  // No additional automatic pause on an extension of a scheduled shift.
  draft.breakMinutes ??= 0;
  const pause = draft.breakPaid ? 0 : draft.breakMinutes;
  const start = new Date(+end - (draft.length*60+pause)*60000);
  if (!Number.isFinite(+start)) return draft;
  draft.date = localIso(start);
  draft.start = start.toTimeString().slice(0,5);
  draft.type = draft.date !== target.date ? 'night' : target.type;
  draft.note = $('overtimeForm').elements.note.value.trim() || 'Přesčas před směnou';
  if (+new Date(draft.date+'T'+draft.start+':00') !== +start)
    draft.actualStartAt = start.toISOString();
  return draft;
}

function overtimeDraft() {
  const f = $('overtimeForm'),
    choice = f.elements.rateChoice.value,
    manual = ['25', '50'].includes(choice);
  return positionOvertime({
    ...breakValues(f),
    overtimeRateMode: manual ? 'manual' : 'auto',
    overtimeManualRate: manual ? Number(choice) : null,
    overtimeBasis: f.elements.basis.value,
    id: 'overtime-draft',
    date: f.elements.date.value,
    ...readServiceTags(f),
    type: f.elements.type?.value || 'daily',
    standaloneOvertime: true,
    length: Number(f.elements.hours.value) || 0,
    start: f.elements.start.value || '06:30',
    overtime: Number(f.elements.hours.value) || 0,
    overtimeAsLeave: f.elements.asLeave.checked,
    note: f.elements.note?.value.trim() || 'Samostatný přesčas',
  });
}
function updateOvertimePreview() {
  const draft = overtimeDraft();
  const target = beforeShiftTarget();
  const fields = $('overtimeForm').elements;
  fields.start.closest('label').hidden = Boolean(target);
  fields.start.disabled = Boolean(target);
  fields.type.closest('label').hidden = Boolean(target);
  fields.date.readOnly = Boolean(target);
  if (target) fields.date.value = target.date;
  else if (fields.placement.dataset.afterDate) {
    fields.date.value = fields.placement.dataset.afterDate;
    delete fields.placement.dataset.afterDate;
  }
  const info = $('beforeShiftTime');
  info.hidden = !target;
  fields.hours.setCustomValidity('');
  if (target) {
    const bounds = modelShiftBounds(draft);
    info.textContent = draft.length>0 && bounds
      ? 'Přesčas '+draft.date.split('-').reverse().join('.')+' · '+shiftClock(draft)
      : 'Zadejte počet hodin před začátkem směny.';
    if (draft.length>0 && (!bounds || +bounds.end!==+modelShiftBounds(target).start))
      fields.hours.setCustomValidity('Zkontrolujte délku přesčasu a přestávku.');
  }
  activityUI?.validateOvertimeBreak(draft);
  if (!draft.date || !(draft.length > 0)) {
    $('overtimeRulePreview').textContent =
      'Zadejte začátek a počet hodin. Příplatek se určí podle návaznosti a volna v týdnu.';
    return;
  }
  const parts = overtimeParts(draft, state.shifts.concat(draft), state.settings);
  $('overtimeRulePreview').textContent =
    overtimePartsText(parts, draft.overtimeRateMode === 'manual') +
    (draft.overtimeRateMode === 'manual'
      ? '. Ručně zvolený příplatek.'
      : '. Sazbu celého přesčasu určuje začátek. Volno pokračující po přesčasu se nepočítá jako jiné týdenní volno.');
}
function openOvertime(date = localIso()) {
  const f = $('overtimeForm');
  f.reset();
  setServiceTagFields(f, null);
  f.elements.date.value = date;
  f.elements.start.value = '06:30';
  const current = restIntervals(state.shifts)
    .filter((item) => item.date === f.elements.date.value)
    .at(-1);
  if (current) {
    const end = new Date(current.end);
    f.elements.date.value = localIso(end);
    f.elements.start.value = `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`;
  }
  delete f.elements.placement.dataset.afterDate;
  const afterDate = f.elements.date.value;
  f.elements.date.value = date;
  refreshOvertimeTargets();
  f.elements.date.value = afterDate;
  updateOvertimePreview();
  $('overtimeDialog').showModal();
}
$('overtimeForm').addEventListener('input', event => {
  const fields = event.currentTarget.elements;
  if (event.target.name==='date') refreshOvertimeTargets();
  if (event.target.name==='placement' && beforeShiftTarget()) {
    fields.placement.dataset.afterDate ??= fields.date.value;
  }
  updateOvertimePreview();
});
$('saveOvertime').addEventListener('click', (event) => {
  event.preventDefault();
  const f = $('overtimeForm');
  updateOvertimePreview();
  if (!f.reportValidity()) return;
  const proposed = state.shifts.map((s) => ({ ...s })),
    draft = { ...overtimeDraft(), id: id() },
    start = restIntervals([draft])[0]?.start;
  const dayInterval = restIntervals(proposed).find(
    (item) =>
      item.end === start &&
      proposed.some(
        (s) =>
          s.id === item.id &&
          ['daily', 'night'].includes(s.type) &&
          !s.standaloneOvertime &&
          !s.wholeOvertime,
      ),
  );
  const day = dayInterval ? proposed.find((s) => s.id === dayInterval.id) : null;
  if (
    !beforeShiftTarget() && day &&
    JSON.stringify(normalizeServiceTags(day)) === JSON.stringify(normalizeServiceTags(draft)) &&
    draft.breakMinutes === null &&
    !shiftPeriods(day).some((p) => state.closedMonths?.[p]) &&
    (day.overtimeBasis || 'unknown') === draft.overtimeBasis &&
    (day.overtimeRateMode ?? 'auto') === draft.overtimeRateMode &&
    (draft.overtimeRateMode !== 'manual' ||
      Number(day.overtimeManualRate) === draft.overtimeManualRate) &&
    (!Number(day.extraOvertime) || Boolean(day.extraAsLeave) === draft.overtimeAsLeave)
  ) {
    day.extraOvertime = round((Number(day.extraOvertime) || 0) + draft.length);
    day.extraOvertimeRate = 25;
    day.extraAsLeave = draft.overtimeAsLeave;
  } else proposed.push(draft);
  reviewRestChange(proposed, () => {
    state.shifts = proposed;
    selectedDay = draft.date;
    selectMonth(new Date(`${draft.date}T12:00:00`));
    $('overtimeDialog').close();
    persist();
    toast('Přesčas uložen');
  });
});

function doctorShiftsOnDay(date) {
  return shiftsOnDay(date).filter(
    (shift) => ['daily', 'night'].includes(shift.type) && !shift.standaloneOvertime && !shift.wholeOvertime,
  );
}

// Jump from a checklist line to the day it refers to.
function goToDate(date) {
  for (const dialog of document.querySelectorAll('dialog[open]')) dialog.close();
  selectMonth(new Date(`${date}T12:00:00`));
  switchView('calendar');
  render();
  selectCalendarDay(date);
  openDay(date);
}
function openDay(date) {
  selectedDay = date;
  const shifts = shiftsOnDay(date),
    d = new Date(`${date}T12:00:00`);
  $('dayTitle').textContent = d.toLocaleDateString('cs-CZ', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  $('dayHoliday').textContent = holidayName(date);
  $('dayShifts').replaceChildren(
    ...shifts.map((s) => {
      const b = document.createElement('button');
      b.className = 'day-shift';
      const a = document.createElement('span'),
        continuation = s.date !== date,
        displayHours =
          s.type === 'night' ? nightMonthHours(s, date.slice(0, 7)).hours : shiftHours(s);
      a.innerHTML = `<strong>${continuation ? 'Pokračování noční' : s.wholeOvertime || s.standaloneOvertime ? 'Přesčas' : SHIFT_TYPES[s.type]}</strong><small>${s.type === 'shiftOff' ? 'Vyrovnávací volno' : (continuation ? '00:00' : s.start || (s.type === 'night' ? '18:30' : '06:30')) + '–' + shiftEnd(s)}${s.note ? ` · ${escapeHtml(s.note)}` : ''}</small>`;
      const h = document.createElement('strong');
      h.textContent = `${number.format(displayHours)} h`;
      b.append(a, h);
      b.addEventListener('click', () => {
        $('dayDialog').close();
        navigationUI.openShiftDetail(
          state.shifts.find((item) => item.id === s.id) || s,
          calendarMode,
        );
      });
      return b;
    }),
  );
  const doctorShifts = doctorShiftsOnDay(date);
  $('dayDoctorShiftLabel').hidden = doctorShifts.length < 2;
  $('dayDoctorShift').replaceChildren(
    ...doctorShifts.map((shift, index) => new Option(
      `${SHIFT_TYPES[shift.type]} · ${shift.date} · ${shift.start || (shift.type === 'night' ? '18:30' : '06:30')}–${shiftEnd(shift)}`,
      String(index),
    )),
  );
  confirmationUI?.decorateDay(shifts);
  $('dayDialog').showModal();
}
function escapeHtml(value) {
  return String(value).replace(
    /[&<>'"]/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', "'": '&#39;', '"': '&quot;' })[c],
  );
}

$('addShift').addEventListener('click', () => openShift());
$('addOvertime').addEventListener('click', () => openOvertime());
$('closeDay').addEventListener('click', () => $('dayDialog').close());
$('addDayShift').addEventListener('click', () => {
  $('dayDialog').close();
  openShift(null, selectedDay);
});
function openDoctorHours(date, shift) {
  const source = shift && (state.shifts.find((item) => item.id === shift.id) || shift);
  openShift(source, date, calendarMode === 'plan' ? 'plan' : undefined);
  const hours = $('shiftForm').elements.doctorHours;
  if (!hours.disabled) {
    hours.focus();
    hours.select();
  }
}

$('addDayDoctor').addEventListener('click', () => {
  $('dayDialog').close();
  const shift = doctorShiftsOnDay(selectedDay)[Number($('dayDoctorShift').value)];
  openDoctorHours(selectedDay, shift);
});
for (const dialogId of ['shiftDialog', 'overtimeDialog'])
  $(dialogId)
    .querySelectorAll('button[value="cancel"]')
    .forEach((button) =>
      button.addEventListener('click', (event) => {
        event.preventDefault();
        $(dialogId).close();
      }),
    );
$('prevMonth').addEventListener('click', () => moveMonth(-1));
$('nextMonth').addEventListener('click', () => moveMonth(1));
$('todayMonth').addEventListener('click', () => {
  selectedDay = localIso();
  selectMonth(new Date());
  ensureAutomaticMonth();
  render();
});
$('overviewMonth').addEventListener('click', () => {
  selectMonth(new Date());
  switchView('calendar');
});
function moveMonth(delta) {
  selectMonth(new Date(month.getFullYear(), month.getMonth() + delta, 1));
  ensureAutomaticMonth();
  render();
}
$('calendarAddOvertime').addEventListener('click', () =>
  openOvertime(localIso().startsWith(period()) ? localIso() : period() + '-01'),
);
// Keep vertical scrolling and pinch zoom native; only deliberate horizontal drags change month.
for (const surface of [$('calendar'), $('calendarAgenda')]) {
  let gesture = null,
    blockClickUntil = 0;
  window.addEventListener(
    'pointerdown',
    (event) => {
      if (gesture && event.pointerId !== gesture.id) gesture = null;
    },
    { capture: true, passive: true },
  );
  surface.addEventListener('pointerdown', (event) => {
    if (event.pointerType !== 'touch' && event.pointerType !== 'pen') return;
    if (!event.isPrimary) {
      gesture = null;
      return;
    }
    blockClickUntil = 0;
    gesture = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      at: Date.now(),
      dragged: false,
    };
  });
  window.addEventListener('pointermove', (event) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const dx = event.clientX - gesture.x,
      dy = event.clientY - gesture.y;
    if (Math.abs(dy) > 18 && Math.abs(dy) > Math.abs(dx)) {
      gesture = null;
      return;
    }
    if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy) * 1.5) gesture.dragged = true;
  });
  window.addEventListener('pointerup', (event) => {
    if (!gesture || event.pointerId !== gesture.id) return;
    const g = gesture;
    gesture = null;
    const dx = event.clientX - g.x,
      dy = event.clientY - g.y;
    if (g.dragged) blockClickUntil = Date.now() + 500;
    if (Math.abs(dx) >= 48 && Math.abs(dx) > Math.abs(dy) * 1.5 && Date.now() - g.at <= 1200) {
      blockClickUntil = Date.now() + 500;
      moveMonth(dx < 0 ? 1 : -1);
    }
  });
  window.addEventListener('pointercancel', (event) => {
    if (gesture?.id === event.pointerId) {
      if (gesture.dragged) blockClickUntil = Date.now() + 500;
      gesture = null;
    }
  });
  surface.addEventListener(
    'click',
    (event) => {
      if (Date.now() < blockClickUntil) {
        event.preventDefault();
        event.stopImmediatePropagation();
        blockClickUntil = 0;
      }
    },
    true,
  );
}

$('leaveYear').addEventListener('change', renderLeave);
$('recoveryAnnual').oninput = e => e.target.setCustomValidity('');
$('recoveryForm').onsubmit = event => {
  event.preventDefault();
  const field = $('recoveryAnnual');
  const value = field.valueAsNumber;
  if (!Number.isSafeInteger(value) || value < 0) {
    field.setCustomValidity('Zadejte nezáporný celý počet směn.');
    field.reportValidity();
    return;
  }
  const year = $('leaveYear').value;
  recoveryDraft.delete(year);
  state.recoveryByYear = {...state.recoveryByYear, [year]:value};
  if ($('settingsRecoveryYear').value === year) {
    $('settingsRecoveryYear').disabled = false;
    showRecoveryYear();
  }
  if (persist('Roční nárok na regeneraci · '+year)) toast('Nárok na rok '+year+' uložen');
};
$('salaryYear').addEventListener('change', renderSalary);
$('currentMonthDetail').onclick = () => openSalaryDetail($('salaryYear').value+'-'+String(payIndex+1).padStart(2,'0'));
$('settingsForm').addEventListener('submit', (event) => {
  event.preventDefault();
  const f = event.currentTarget,
    fd = new FormData(f),
    effectiveFrom = $('settingsEffectiveFrom').value;
  if (setupActive) {
    try {
      const profile = setupProfileFields.read();
      state.userProfile = profile;
      if (setupWorkDefaults) Object.assign(state.settings, setupWorkDefaults);
    } catch (error) {
      toast(error.message);
      return;
    }
  }
  initializePeriods(state);
  for (const key of [
    'tariffTable',
    'grade',
    'step',
    'creditedYears',
    'practiceAnniversaryMonth',
    'tariff',
    'employment',
    'dailyHours',
    'personal',
    'risk',
    'averageHourly',
    'sicknessAverage',
    'disability',
    'restWeekStart',
  ])
    state.settings[key] = Number(fd.get(key)) || 0;
  state.settings.practiceReferencePeriod = effectiveFrom;
  state.settings.children = Math.max(0, Math.min(20, Math.floor(Number(fd.get('children')) || 0)));
  state.settings.other = 0;
  state.settings.tariffAuto = f.elements.tariffAuto.checked;
  if (
    !state.settings.tariffAuto ||
    tariffFor(
      effectiveFrom,
      state.settings.grade,
      state.settings.step,
      state.settings.tariffTable,
    ) === null
  )
    state.settings.manualTariff = state.settings.tariff;
  state.settings.allowances = [...$('allowanceRows').children]
    .map((row) => ({
      name: row.children[0].value.trim(),
      amount: Number(row.children[1].value) || 0,
      taxed: row.querySelector('[data-taxed]').checked,
    }))
    .filter((item) => item.name);
  state.settings.weekendRate = 25;
  state.settings.nightRate = 10;
  state.settings.cycleStart = fd.get('cycleStart') || '';
  state.settings.shiftPattern = fd.get('shiftPattern') || 'manual';
  if (state.userProfile)
    state.userProfile = { ...state.userProfile, cycleStart: state.settings.cycleStart };
  state.settings.taxCredit = f.elements.taxCredit.checked;
  state.vacationTotal = Math.max(0, round(Number(fd.get('vacationTotal')) || 0));
  if (recoveryDraft.size) {
    state.recoveryByYear = {...state.recoveryByYear, ...Object.fromEntries(recoveryDraft)};
  }
  saveSettingsVersion(state, effectiveFrom, state.settings);
  if (setupActive) {
    if (state.userProfile?.mpPraha && state.userProfile.role === 'shift') {
      const added = cycleMonthShifts(period(), state.settings, plannedShifts(state.shifts)).map(
        (s) => ({ ...s, id: id() }),
      );
      state.shifts = mergePlannedShifts(state.shifts, plannedShifts(state.shifts).concat(added));
    }
    state.onboardingCompleted = true;
    closeSetup();
  }
  settingsDirty = false;
  settingsLoaded = false;
  persist();
  toast('Nastavení uloženo od ' + monthLabel(effectiveFrom));
});
let excelPlan = null;
const monthLabel = (period) =>
  new Date(period + '-01T12:00:00').toLocaleDateString('cs-CZ', { month: 'long', year: 'numeric' });
function checkedMonths(container) {
  return [...container.querySelectorAll('input[type=checkbox]:checked')]
    .map((input) => input.value)
    .sort();
}
function renderMonthChoices(container, periods, onChange) {
  container.replaceChildren();
  if (!periods.length) {
    const message = document.createElement('p');
    message.textContent = 'Nejsou dostupné žádné měsíce.';
    container.append(message);
    return;
  }
  for (const period of periods) {
    const label = document.createElement('label'),
      input = document.createElement('input'),
      name = document.createElement('span');
    input.type = 'checkbox';
    input.value = period;
    input.addEventListener('change', onChange);
    name.textContent = monthLabel(period);
    label.append(input, name);
    container.append(label);
  }
}
function closeExcelImport() {
  $('excelImportDialog').close();
}
function updateExcelImportPreview() {
  const preview = $('excelImportPreview'),
    confirm = $('confirmExcelImport'),
    person = $('excelImportPersonSelect').value,
    periods = checkedMonths($('excelImportMonths'));
  if (!excelPlan || !person || !periods.length) {
    preview.hidden = true;
    confirm.disabled = true;
    return;
  }
  const selection = prepareExcelImport(plannedShifts(state.shifts), excelPlan, person, periods),
    types = new Map();
  for (const shift of selection.candidates) types.set(shift.type, (types.get(shift.type) || 0) + 1);
  const labels = {
    daily: 'denních',
    night: 'nočních',
    vacation: 'dovolených',
    sickness: 'nemocí',
    compensatory: 'náhradních volen',
    holidayPaid: 'placených svátků',
    otherLeave: 'jiných volen',
  };
  const items = [...types].map(([type, count]) => count + ' ' + (labels[type] || type)).join(' · ');
  preview.replaceChildren();
  const summary = document.createElement('strong');
  summary.textContent =
    'K importu: ' + selection.candidates.length + ' směn z ' + periods.length + ' měsíců';
  const details = document.createElement('p');
  details.textContent = items || 'Ve vybraných měsících nejsou nové směny.';
  const update = document.createElement('p');
  update.textContent =
    'Dřívější import: ' +
    selection.replaced +
    ' položek k aktualizaci. Vlastní směny: ' +
    selection.conflicts.length +
    ' dní bude přeskočeno.';
  preview.append(summary, details, update);
  const diff = selection.changes,
    changes = document.createElement('details'),
    title = document.createElement('summary');
  title.textContent = `Porovnání rozpisu: přidáno ${diff.added.length}, změněno ${diff.changed.length}, odstraněno ${diff.removed.length}, beze změny ${diff.unchanged.length}`;
  changes.append(title);
  const describe = (s) =>
    `${s.date} · ${SHIFT_TYPES[s.type]} · ${s.start || 'výchozí čas'}${s.manualEnd ? '–' + s.manualEnd : ''} · ${s.length} h${overtimeHours(s) ? ' · přesčas ' + overtimeHours(s) + ' h' : ''}${s.vacationHours ? ' · dovolená ' + s.vacationHours + ' h' : ''}${s.doctorHours ? ' · lékař ' + s.doctorHours + ' h' : ''}${s.note ? ' · ' + s.note : ''}`;
  for (const [label, rows] of [
    ['Přidané', diff.added],
    ['Změněné', diff.changed],
    ['Odstraněné', diff.removed],
  ]) {
    const heading = document.createElement('h3');
    heading.textContent = label;
    changes.append(heading);
    for (const row of rows) {
      const item = document.createElement('p');
      item.textContent = row.before
        ? 'Před: ' + describe(row.before) + ' → Po: ' + describe(row.after)
        : describe(row);
      changes.append(item);
      if (row.fields) {
        const fieldNames = {
          date: 'Datum',
          type: 'Typ',
          length: 'Délka',
          start: 'Začátek',
          manualEnd: 'Ruční konec',
          note: 'Poznámka',
          vacationHours: 'Dovolená během směny',
          doctorHours: 'Lékař během směny',
          compensatoryHours: 'Náhradní volno během směny',
          overtime: 'Přesčas',
          extraOvertime: 'Přidaný přesčas',
          wholeOvertime: 'Celá směna přesčas',
          holidayWorked: 'Práce ve svátek',
        };
        for (const field of row.fields) {
          const line = document.createElement('p');
          line.textContent = `${fieldNames[field.key] || field.key}: ${field.before === '' ? 'prázdné' : field.before} → ${field.after === '' ? 'prázdné' : field.after}`;
          changes.append(line);
        }
      }
    }
  }
  preview.append(changes);
  if (selection.conflicts.length) {
    const conflicts = document.createElement('p');
    conflicts.textContent = 'Přeskočené dny s vlastními směnami: ' + selection.conflicts.join(', ');
    preview.append(conflicts);
  }
  if (selection.joinedNights) {
    const note = document.createElement('p');
    note.textContent =
      'Noční přes hranici měsíců: ' +
      selection.joinedNights +
      ' navazujících částí spojeno bez zdvojení.';
    preview.append(note);
  }
  if (types.has('otherLeave')) {
    const note = document.createElement('p');
    note.textContent =
      'Jiné volno přebírá původní značku v poznámce; vliv na mzdu ověřte podle výplatní pásky.';
    preview.append(note);
  }
  preview.hidden = false;
  confirm.disabled = !selection.candidates.length && !selection.replaced;
  $('excelImportStatus').textContent =
    'Před importem zkontrolujte souhrn. Vlastní směny zůstanou zachovány.';
}
function renderImportMonths() {
  const person = $('excelImportPersonSelect').value;
  const periods =
    excelPlan && person
      ? excelPlan.months
          .filter((item) => item.people.some((entry) => entry.id === person))
          .map((item) => item.period)
      : [];
  renderMonthChoices($('excelImportMonths'), periods, () => {
    updateExcelImportPreview();
    updateImportMonthToggle();
  });
  $('toggleExcelMonths').hidden = !periods.length;
  updateImportMonthToggle();
  updateExcelImportPreview();
  if (periods.length)
    $('excelImportStatus').textContent = 'Vyberte jeden nebo více měsíců k importu.';
}
function updateImportMonthToggle() {
  const boxes = [...$('excelImportMonths').querySelectorAll('input[type=checkbox]')];
  $('toggleExcelMonths').textContent =
    boxes.length && boxes.every((input) => input.checked) ? 'Zrušit výběr' : 'Vybrat vše';
}
$('toggleExcelMonths').addEventListener('click', () => {
  const boxes = [...$('excelImportMonths').querySelectorAll('input[type=checkbox]')],
    check = boxes.some((input) => !input.checked);
  for (const input of boxes) input.checked = check;
  updateImportMonthToggle();
  updateExcelImportPreview();
});
$('openExcelImport').addEventListener('click', () => {
  if (!ensureImportAccess()) return;
  excelPlan = null;
  $('excelImportFile').value = '';
  $('excelImportPersonSelect').replaceChildren(new Option('Nejprve vyberte soubor', ''));
  $('excelImportPersonSelect').disabled = true;
  $('excelImportMonths').replaceChildren();
  $('toggleExcelMonths').hidden = true;
  $('excelImportPreview').hidden = true;
  $('confirmExcelImport').disabled = true;
  $('excelImportStatus').textContent = 'Vyberte sešit obsahující list OKRSKÁŘI.';
  $('excelImportDialog').showModal();
});
for (const control of ['closeExcelImport', 'cancelExcelImport'])
  $(control).addEventListener('click', closeExcelImport);
$('excelImportFile').addEventListener('change', async (event) => {
  if (!ensureImportAccess()) return;
  excelPlan = null;
  $('excelImportPreview').hidden = true;
  $('confirmExcelImport').disabled = true;
  $('excelImportPersonSelect').replaceChildren(new Option('Načítám soubor', ''));
  $('excelImportPersonSelect').disabled = true;
  $('excelImportMonths').replaceChildren();
  $('toggleExcelMonths').hidden = true;
  const file = event.target.files?.[0];
  if (!file) return;
  $('excelImportStatus').textContent = 'Načítám plán směn…';
  try {
    const plan = await readOkrskari(file);
    if (!ensureImportAccess()) return;
    excelPlan = plan;
    const people = $('excelImportPersonSelect');
    people.replaceChildren(
      new Option('Vyberte jméno', ''),
      ...plan.people.map((person) => new Option(person.name + ' (' + person.id + ')', person.id)),
    );
    people.disabled = false;
    $('excelImportStatus').textContent =
      'Načteno ' +
      plan.people.length +
      ' osob a ' +
      plan.months.length +
      ' měsíců. Vyberte jméno a měsíce.';
  } catch (error) {
    $('excelImportStatus').textContent = error.message || 'Soubor se nepodařilo načíst.';
  }
});
$('excelImportPersonSelect').addEventListener('change', renderImportMonths);
$('confirmExcelImport').addEventListener('click', () => {
  if (!ensureImportAccess()) return;
  if (!excelPlan) return;
  const person = $('excelImportPersonSelect').value,
    periods = checkedMonths($('excelImportMonths'));
  if (!person || !periods.length) return;
  const selection = prepareExcelImport(plannedShifts(state.shifts), excelPlan, person, periods);
  const nextPlans = selection.retained.concat(
    selection.candidates.map((shift) => ({
      id: selection.replacedShifts.find((s) => s.date === shift.date)?.id || id(),
      date: shift.date,
      type: shift.type,
      length: shift.length,
      start: shift.start,
      note: shift.note,
      vacationHours: shift.vacationHours || 0,
      excelSource: 'okrskari',
      excelPerson: person,
      excelMonth: shift.excelMonth,
    })),
  );
  const proposed = mergePlannedShifts(state.shifts, nextPlans);
  reviewRestChange(proposed, () => {
    if (!ensureImportAccess()) return;
    state.shifts = proposed;
    selectMonth(new Date(periods[0] + '-01T12:00:00'));
    closeExcelImport();
    persist();
    switchView('calendar');
    toast(
      'Importováno ' +
        selection.candidates.length +
        ' směn z ' +
        periods.length +
        ' měsíců' +
        (selection.conflicts.length ? ', ' + selection.conflicts.length + ' dní přeskočeno' : ''),
    );
  });
});
let pendingDelete = null;
function updateDeleteSelection() {
  const byMonth = document.querySelector('input[name=deleteMode]:checked').value === 'months';
  $('deleteMonthSection').hidden = !byMonth;
  const selected = checkedMonths($('deleteMonths'));
  $('reviewDeleteData').disabled = byMonth && !selected.length;
  $('deleteDataStatus').textContent = byMonth
    ? selected.length
      ? 'Vybráno ' + selected.length + ' měsíců.'
      : 'Vyberte alespoň jeden měsíc.'
    : 'Vymažou se směny, odměny, nastavení a zůstatky volna.';
}
$('openDeleteData').addEventListener('click', () => {
  pendingDelete = null;
  document.querySelector('input[name=deleteMode][value=all]').checked = true;
  const periods = storedPeriods(state);
  renderMonthChoices($('deleteMonths'), periods, updateDeleteSelection);
  document.querySelector('input[name=deleteMode][value=months]').disabled = !periods.length;
  updateDeleteSelection();
  $('deleteDataDialog').showModal();
});
for (const control of ['closeDeleteData', 'cancelDeleteData'])
  $(control).addEventListener('click', () => $('deleteDataDialog').close());
for (const control of document.querySelectorAll('input[name=deleteMode]'))
  control.addEventListener('change', updateDeleteSelection);
$('reviewDeleteData').addEventListener('click', () => {
  const all = document.querySelector('input[name=deleteMode]:checked').value === 'all';
  const periods = all ? [] : checkedMonths($('deleteMonths'));
  if (!all && !periods.length) return;
  const blocked = all
    ? Object.keys(state.closedMonths || {})
    : periods.filter((p) => state.closedMonths?.[p]);
  if (blocked.length) {
    showLockedMonths(blocked);
    return;
  }
  const proposed = all ? [] : prepareMonthDeletion(state, periods).remaining;
  if (!ensureShiftsOpen(proposed)) return;
  pendingDelete = { all, periods };
  if (all)
    $('confirmDeleteSummary').textContent =
      'Opravdu vymazat všechna data aplikace včetně nastavení, směn, odměn a zůstatků volna?';
  else {
    const preview = prepareMonthDeletion(state, periods);
    $('confirmDeleteSummary').textContent =
      'Opravdu vymazat ' +
      preview.removed +
      ' směn a odměny v ' +
      preview.rewards +
      ' měsících (' +
      periods.map(monthLabel).join(', ') +
      ')? Nastavení zůstane zachováno.' +
      (preview.adjacentNights
        ? ' Smazání ' + preview.adjacentNights + ' nočních směn ovlivní také sousední měsíc.'
        : '') +
      (preview.linkedActuals
        ? ' Odstraní se také ' +
          preview.linkedActuals +
          ' propojených záznamů plánu/skutečnosti zasahujících jiný měsíc.'
        : '');
  }
  $('confirmDeleteDialog').showModal();
});
$('cancelConfirmDelete').addEventListener('click', () => $('confirmDeleteDialog').close());
$('confirmDeleteData').addEventListener('click', () => {
  if (!pendingDelete) return;
  const { all, periods } = pendingDelete;
  if (all) {
    state = initializePeriods(structuredClone(DEFAULT_STATE));
    historyState = { past: [], future: [] };
    selectMonth(new Date());
  } else {
    const result = prepareMonthDeletion(state, periods);
    state.shifts = result.remaining;
    state.salaryHistory = result.salaryHistory;
  }
  pendingDelete = null;
  $('confirmDeleteDialog').close();
  $('deleteDataDialog').close();
  // Full erasure also clears the data held in undo history.
  if (persist('', !all)) {
    toast(all ? 'Všechna data vymazána' : 'Data vybraných měsíců vymazána');
  }
});
function backupContent() {
  return JSON.stringify(
    {
      ...state,
      changeHistory: historyState,
      format: 'cz.smeny.backup',
      exportedAt: new Date().toISOString(),
    },
    null,
    2,
  );
}
function saveBackupFile(content, name) {
  if (window.SmenyBackup?.exportFileBase64) {
    const bytes = new TextEncoder().encode(content);
    if (bytes.length > 10 * 1024 * 1024) {
      toast('Záloha je příliš velká pro tento způsob exportu.');
      return;
    }
    pendingExportKind = 'backup';
    window.SmenyBackup.exportFileBase64(bytesBase64(bytes), name, 'application/json');
    return;
  }
  if (window.SmenyBackup?.exportBackup) {
    pendingExportKind = 'backup';
    window.SmenyBackup.exportBackup(content, name);
    return;
  }
  downloadBlob(new Blob([content], { type: 'application/json' }), name);
  markBackupSaved();
}
$('exportBackup').addEventListener('click', () =>
  saveBackupFile(backupContent(), `smeny-zaloha-${localIso()}.json`),
);

// Encrypted export: the password never leaves this form and is not stored.
function closeEncryptDialog() {
  $('encryptBackupForm').reset();
  $('encryptBackupError').textContent = '';
  $('encryptBackupDialog').close();
}
$('exportEncryptedBackup').addEventListener('click', () => {
  if (!globalThis.crypto?.subtle) {
    toast('Toto zařízení nepodporuje šifrování.');
    return;
  }
  $('encryptBackupError').textContent = '';
  $('encryptBackupDialog').showModal();
  $('encryptBackupPassword').focus();
});
$('cancelEncryptBackup').addEventListener('click', closeEncryptDialog);
$('encryptBackupDialog').addEventListener('close', () => $('encryptBackupForm').reset());
$('encryptBackupForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  const password = $('encryptBackupPassword').value,
    error = $('encryptBackupError');
  if (password.length < MIN_PASSWORD_LENGTH) {
    error.textContent = `Heslo musí mít alespoň ${MIN_PASSWORD_LENGTH} znaků.`;
    return;
  }
  if (password !== $('encryptBackupRepeat').value) {
    error.textContent = 'Hesla se neshodují.';
    return;
  }
  const button = $('confirmEncryptBackup');
  button.disabled = true;
  error.textContent = 'Šifruji…';
  try {
    const content = await encryptBackup(backupContent(), password);
    closeEncryptDialog();
    saveBackupFile(content, `smeny-zaloha-${localIso()}.enc.json`);
  } catch (failure) {
    error.textContent = failure.message;
  } finally {
    button.disabled = false;
  }
});

let pendingBackup = null,
  pendingHistory = null;
function backupStatus(message) {
  $('backupStatus').textContent = message;
}
function reviewBackup(raw, name) {
  if (!ensureAllMonthsOpen()) return;
  pendingBackup = normalizeState(raw);
  pendingHistory = normalizeHistory(raw.changeHistory);
  if (raw.format === 'cz.smeny.backup' && Number.isFinite(Date.parse(raw.exportedAt)))
    pendingBackup.lastBackupAt = raw.exportedAt;
  $('restoreBackupSummary').textContent =
    `${name}: ${raw.shifts.length} směn. Obnoví se také nastavení, příplatky, odměny a nárok na dovolenou. Současná data budou nahrazena. Pokračovat?`;
  $('restoreBackupDialog').showModal();
  backupStatus('Záloha načtena. Potvrďte obnovení dat.');
}
// An encrypted file waits here until the right password is entered.
let pendingEncrypted = null;
function closeDecryptDialog() {
  pendingEncrypted = null;
  $('decryptBackupForm').reset();
  $('decryptBackupError').textContent = '';
  $('decryptBackupDialog').close();
}
function openBackupText(text, name) {
  if (!isEncryptedBackup(text)) {
    reviewBackup(parseBackup(text), name);
    return;
  }
  pendingEncrypted = { text, name };
  $('decryptBackupName').textContent = `${name} je chráněná heslem.`;
  $('decryptBackupError').textContent = '';
  $('decryptBackupDialog').showModal();
  $('decryptBackupPassword').focus();
  backupStatus('Záloha je šifrovaná. Zadejte heslo.');
}
$('cancelDecryptBackup').addEventListener('click', () => {
  closeDecryptDialog();
  backupStatus('Obnovení zrušeno. Data zůstala zachována.');
});
$('decryptBackupDialog').addEventListener('close', () => {
  pendingEncrypted = null;
  $('decryptBackupForm').reset();
});
$('decryptBackupForm').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!pendingEncrypted) return;
  const { text, name } = pendingEncrypted,
    error = $('decryptBackupError'),
    button = $('confirmDecryptBackup');
  button.disabled = true;
  error.textContent = 'Odemykám…';
  try {
    const plain = await decryptBackup(text, $('decryptBackupPassword').value);
    closeDecryptDialog();
    reviewBackup(parseBackup(plain), name);
  } catch (failure) {
    error.textContent = failure.message;
    if (!(failure instanceof BackupPasswordError)) backupStatus(failure.message);
  } finally {
    button.disabled = false;
  }
});
window.receiveNativeBackup = (text, error) => {
  try {
    if (error) throw Error(error);
    if (text === null) {
      pendingBackup = null;
      pendingHistory = null;
      backupStatus('Výběr zálohy zrušen. Data zůstala zachována.');
      return;
    }
    openBackupText(text, 'Vybraná záloha');
  } catch (error) {
    pendingBackup = null;
    pendingHistory = null;
    backupStatus(error.message);
    toast(error.message);
  }
};
$('importBackup').addEventListener('click', (event) => {
  if (typeof window.SmenyBackup?.importBackup !== 'function') return;
  event.preventDefault();
  pendingBackup = null;
  pendingHistory = null;
  backupStatus('Vyberte soubor zálohy…');
  try {
    window.SmenyBackup.importBackup();
  } catch {
    backupStatus('Výběr zálohy se nepodařilo otevřít. Data zůstala zachována.');
  }
});

$('importBackup').addEventListener('change', async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  backupStatus('Načítám zálohu…');
  try {
    openBackupText(await readBackupText(file), `Soubor ${file.name}`);
  } catch (error) {
    pendingBackup = null;
    pendingHistory = null;
    backupStatus(error.message);
    toast(error.message);
  } finally {
    event.target.value = '';
  }
});
$('cancelRestoreBackup').addEventListener('click', () => {
  $('restoreBackupDialog').close();
  pendingBackup = null;
  pendingHistory = null;
  backupStatus('Obnovení zrušeno. Data zůstala zachována.');
});
$('restoreBackupDialog').addEventListener('cancel', () => {
  pendingBackup = null;
  pendingHistory = null;
  backupStatus('Obnovení zrušeno. Data zůstala zachována.');
});
$('confirmRestoreBackup').addEventListener('click', () => {
  if (!pendingBackup) return;
  const restored = { ...pendingBackup, onboardingCompleted: true };
  if (setupActive) closeSetup();
  state = restored;
  historyState = pendingHistory || { past: [], future: [] };
  if (!persist('', false)) {
    $('restoreBackupDialog').close();
    pendingBackup = null;
    pendingHistory = null;
    backupStatus(
      'Obnova nebyla uložena. Původní data jsou zachována; připravená obnova čeká na opakování zápisu.',
    );
    return;
  }
  settingsDirty = false;
  settingsLoaded = false;
  pendingHistory = null;
  pendingBackup = null;
  $('restoreBackupDialog').close();
  const dates = state.shifts.map((s) => s.date).sort(),
    todayPeriod = localIso().slice(0, 7);
  if (dates.length && !dates.some((d) => d.startsWith(todayPeriod)))
    selectMonth(new Date(dates.at(-1) + 'T12:00:00'));
  render();
  backupStatus(`Záloha úspěšně obnovena: ${state.shifts.length} směn a nastavení.`);
  toast('Záloha úspěšně obnovena');
});

function activeProfile() {
  return setupActive && setupProfileFields
    ? setupProfileFields.read({ validate: false })
    : normalizeUserProfile(state.userProfile, state);
}
function refreshImportAccess() {
  const allowed = canImportPrague6({ userProfile: activeProfile() });
  for (const id of ['openExcelImport', 'calendarImport']) {
    const b = $(id);
    if (b) {
      b.hidden = !allowed;
      b.disabled = !allowed;
    }
  }
  const section = $('openExcelImport')?.closest('.backup');
  if (section && !setupActive && !allowed) section.hidden = true;
}
function ensureImportAccess() {
  if (canImportPrague6({ userProfile: activeProfile() })) return true;
  toast('Import rozpisu je dostupný pouze pro útvar OŘ MP Praha 6. Nastavte jej v profilu.');
  return false;
}
function saveUserProfile(raw) {
  if (settingsDirty) throw Error('Nejprve uložte nebo zrušte rozepsané nastavení.');
  const next = validateUserProfile(raw),
    before = normalizeUserProfile(state.userProfile, state),
    mode = (p) => JSON.stringify([p.mpPraha, p.role, p.role === 'precinct' && p.unit === 'or6']),
    changed = mode(before) !== mode(next) || !before.name,
    cycleChanged = before.cycleStart !== next.cycleStart;
  if ((changed || cycleChanged) && !ensureMonthOpen(period())) return false;
  initializePeriods(state);
  if (changed) Object.assign(state.settings, profileDefaults(next));
  else if (cycleChanged) state.settings.cycleStart = next.cycleStart;
  if (changed || cycleChanged) saveSettingsVersion(state, period(), state.settings);
  state.userProfile = next;
  if (next.mpPraha && next.role === 'shift') {
    const added = cycleMonthShifts(period(), state.settings, plannedShifts(state.shifts)).map(
      (s) => ({ ...s, id: id() }),
    );
    state.shifts = mergePlannedShifts(state.shifts, plannedShifts(state.shifts).concat(added));
  }
  return persist('Profil uživatele');
}

function openSetup() {
  if (setupActive) return;
  settingsDirty = false;
  settingsLoaded = false;
  navigationUI?.showAllSettings();
  renderSettings();
  navigationUI?.showAllSettings();
  setupActive = true;
  setupStep = 0;
  setupNodes = [...$('settingsPanel').children].filter(
    (node) => !node.querySelector('#openDeleteData') && !node.hasAttribute('data-setup-exclude'),
  );
  setupNodes.forEach((n) => $('setupContent').append(n));
  setupBasePages = [
    ...$('settingsForm').querySelectorAll(':scope > fieldset'),
    ...setupNodes.filter(
      (node) => node.classList.contains('backup') && !node.querySelector('#reopenSetup'),
    ),
  ];
  setupProfileFields.set(state.userProfile);
  setupWorkDefaults = null;
  setupBasePages.unshift($('setupPrecinct'));
  $('reopenSetup').closest('.backup').hidden = true;
  $('settingsForm').classList.add('wizard-form');
  refreshSetupPages();
  $('setupDialog').showModal();
}
function refreshSetupPages() {
  const current = setupPages[setupStep];
  setupPages = setupBasePages.filter(
    (node) =>
      !node.querySelector('#openExcelImport') || canImportPrague6({ userProfile: activeProfile() }),
  );
  setupStep =
    current && setupPages.includes(current)
      ? setupPages.indexOf(current)
      : Math.min(setupStep, setupPages.length - 1);
  showSetupStep();
}
function showSetupStep() {
  setupBasePages.forEach((page) => (page.hidden = page !== setupPages[setupStep]));
  $('setupProgress').textContent =
    `Krok ${setupStep + 1} z ${setupPages.length} · ${setupPages[setupStep].querySelector('legend,h2')?.textContent || 'Nastavení'}`;
  $('setupRestore').hidden = setupStep !== 0;
  $('setupBack').disabled = setupStep === 0;
  $('setupNext').textContent = setupStep === setupPages.length - 1 ? 'Dokončit a uložit' : 'Další';
  $('setupDialog').scrollTop = 0;
}
function closeSetup() {
  setupBasePages.forEach((page) => (page.hidden = false));
  $('reopenSetup').closest('.backup').hidden = false;
  setupNodes.forEach((node) => $('settingsPanel').append(node));
  $('settingsPanel').append($('openDeleteData').closest('.backup'));
  $('settingsForm').classList.remove('wizard-form');
  setupActive = false;
  setupPages = [];
  setupWorkDefaults = null;
  refreshImportAccess();
  $('setupDialog').close();
}
// A new phone starts empty: offer the existing backup import on the first step.
$('setupRestoreBackup').addEventListener('click', () => $('importBackup').click());
$('setupPrecinct').addEventListener('change', (event) => {
  if (setupActive && ['profileMP', 'profileUnit'].includes(event.target.name)) {
    const scroll = $('setupDialog').scrollTop;
    refreshSetupPages();
    $('setupDialog').scrollTop = scroll;
  }
});
$('setupNext').addEventListener('click', () => {
  for (const input of setupPages[setupStep].querySelectorAll('input,select,textarea'))
    if (!input.disabled && !input.reportValidity()) return;
  if (setupPages[setupStep] === $('setupPrecinct')) {
    try {
      const profile = setupProfileFields.read();
      setupWorkDefaults = profileDefaults(profile);
      for (const [key, value] of Object.entries(setupWorkDefaults)) {
        const input = $('settingsForm').elements.namedItem(key);
        if (input && 'value' in input) input.value = value;
      }
      updateWorkModeHint();
      refreshImportAccess();
    } catch (error) {
      toast(error.message);
      return;
    }
  }
  if (setupStep < setupPages.length - 1) {
    setupStep++;
    showSetupStep();
  } else $('settingsForm').requestSubmit();
});
$('setupBack').addEventListener('click', () => {
  if (setupStep > 0) {
    setupStep--;
    showSetupStep();
  }
});
$('skipSetup').addEventListener('click', () => {
  closeSetup();
  state.onboardingCompleted = true;
  persist();
});
$('setupDialog').addEventListener('cancel', (e) => {
  e.preventDefault();
  $('skipSetup').click();
});
$('setupDialog').addEventListener('close', () => {
  if (setupActive) {
    closeSetup();
    state.onboardingCompleted = true;
    persist();
  }
});
$('reopenSetup').addEventListener('click', openSetup);
$('settingsForm').elements.shiftPattern.addEventListener('change', () => {
  $('settingsForm').elements.cycleStart.required = ['2d2n4', '4d4'].includes(
    $('settingsForm').elements.shiftPattern.value,
  );
  updateWorkModeHint();
});
$('settingsForm').elements.dailyHours.addEventListener('input', updateWorkModeHint);
$('fillCycle').addEventListener('click', () => {
  const f = $('settingsForm'),
    settings = {
      ...state.settings,
      ...(setupWorkDefaults || {}),
      shiftPattern: f.elements.shiftPattern.value,
      cycleStart: f.elements.cycleStart.value,
    };
  if (!['2d2n4', '4d4'].includes(settings.shiftPattern) || !settings.cycleStart) {
    toast('Zvolte pracovní režim a začátek periody');
    return;
  }
  const added = cycleMonthShifts(period(), settings, plannedShifts(state.shifts)).map((s) => ({
      ...s,
      id: id(),
    })),
    proposed = mergePlannedShifts(state.shifts, plannedShifts(state.shifts).concat(added));
  reviewRestChange(proposed, () => {
    state.settings.shiftPattern = settings.shiftPattern;
    state.settings.cycleStart = settings.cycleStart;
    state.shifts = proposed;
    persist();
    toast(`Doplněno ${added.length} směn pro ${MONTHS[month.getMonth()]} ${month.getFullYear()}`);
  });
});

function restRange(shifts = state.shifts) {
  const dates = shifts
      .map((s) => s.date)
      .filter(Boolean)
      .sort(),
    first = dates[0] || period() + '-01',
    last = dates.at(-1) || period() + '-01',
    end = new Date(last + 'T12:00:00');
  end.setDate(end.getDate() + 1);
  return { from: first, to: localIso(end), weekStart: Number(state.settings.restWeekStart ?? 1) };
}
function monthRestCheck() {
  return derived.rest(period(), calendarMode);
}
const restDate = (value) =>
  new Date(value).toLocaleString('cs-CZ', {
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
function restIssueText(issue) {
  if (issue.type === 'overlap')
    return `${restDate(issue.start)}: započtené úseky práce nebo volna ve fondu se časově překrývají.`;
  if (issue.type === 'weekly')
    return `${new Date(issue.start).toLocaleDateString('cs-CZ')}–${new Date(issue.end - 1).toLocaleDateString('cs-CZ')}: v kontrolním týdnu je nejdelší souvislé volno ${number.format(issue.available)} h. Do základních 35 h chybí ${number.format(issue.missing)} h.`;
  return `${restDate(issue.start)} – konec započteného úseku ${restDate(issue.workEnd ?? issue.end)}.${issue.followingGap !== null && issue.followingGap !== undefined ? ` Poté je v plánu ${number.format(issue.followingGap)} h odpočinku bez práce a volna započteného do fondu.` : ''} V prvních 24 h od nástupu vychází nejdelší odpočinek ${number.format(issue.available)} h; základní minimum je 11 h.${issue.hasOvertime ? ' Při přesčasu lze za podmínek § 90 odst. 2 zkrátit na 8 h; dorovnání zde není potvrzené.' : ''}${issue.earliest ? ` Po předchozí práci vychází nejbližší začátek po 11 h volna na ${restDate(issue.earliest)}.` : ''}`;
}
function restAssumptions(container) {
  const note = document.createElement('p');
  note.className = 'rest-note';
  note.textContent =
    'Základní režim pro dospělého podle § 90 a § 92 zákoníku práce: 11 h denního a 35 h týdenního odpočinku. U evidovaného přesčasu se rozlišuje zkrácení alespoň na 8 h s dorovnáním v bezprostředně navazujícím volnu. U přesčasu lze zkrácení týdenního odpočinku na nejméně 24 h zohlednit, pokud následující vyplněný týden doloží součet nejméně 70 h. Ostatní výjimky se nevyhodnocují. Kontrola vychází jen z uložených směn; prázdný den může být nedokončený plán. Vlastní pravidlo: veškeré zadané volno započtené do měsíčního fondu se pro tuto kontrolu posuzuje jako práce, včetně částí směn. Používají se stejné začátky a konce jako v kalendáři. Neověřuje všechny podmínky zákoníku práce.';
  container.append(note);
}
function appendRestIssues(container, issues) {
  const list = document.createElement('ul');
  list.className = 'rest-issue-list';
  for (const issue of issues) {
    const item = document.createElement('li');
    item.textContent =
      restIssueText(issue) + (issue.partial ? ' Částečné volno: ověřte skutečné časy práce.' : '');
    list.append(item);
  }
  container.append(list);
}
function showRestCheck(result) {
  const content = $('restCheckContent');
  content.replaceChildren();
  $('restCheckTitle').textContent = 'Kontrola odpočinku';
  const heading = document.createElement('p');
  heading.textContent = result.issues.length
    ? `${result.issues.length} upozornění k základnímu režimu odpočinku.`
    : 'V zadaných směnách nebyl nalezen nevyřešený nedostatek odpočinku. Zkrácení při přesčasu je uvedeno samostatně. Neúplný plán nelze potvrdit jako vyhovující.';
  content.append(heading);
  appendRestIssues(content, result.issues);
  if (result.reductions?.length) {
    const title = document.createElement('h3');
    title.textContent = 'Zkrácený odpočinek při přesčasu – dorovnání v plánu';
    content.append(title);
    const list = document.createElement('ul');
    list.className = 'rest-week-list';
    for (const reduction of result.reductions) {
      const item = document.createElement('li');
      item.textContent = `${restDate(reduction.start)} – konec ${restDate(reduction.workEnd)}. V prvních 24 h odpočinek ${number.format(reduction.available)} h, následně ${number.format(reduction.followingGap)} h souvislého volna. V navazujícím období je prostor i pro dorovnání ${number.format(reduction.missing)} h (§ 90 odst. 2). Posouzení vychází z evidovaného přesčasu a uložených časů.`;
      list.append(item);
    }
    content.append(list);
  }

  if (result.weeklyReductions?.length) {
    const title = document.createElement('h3');
    title.textContent = 'Týdenní zkrácení při přesčasu s dorovnáním';
    content.append(title);
    const list = document.createElement('ul');
    list.className = 'rest-week-list';
    for (const reduction of result.weeklyReductions) {
      const item = document.createElement('li');
      item.textContent = `Od ${new Date(reduction.date + 'T12:00:00').toLocaleDateString('cs-CZ')}: zkrácený odpočinek ${number.format(reduction.boundedAvailable)} h, v následujícím týdnu ${number.format(reduction.followingAvailable)} h; součet dosahuje alespoň 70 h.`;
      list.append(item);
    }
    content.append(list);
  }

  if (result.weeks.length) {
    const title = document.createElement('h3');
    title.textContent = 'Týdenní odpočinek';
    content.append(title);
    const list = document.createElement('ul');
    list.className = 'rest-week-list';
    for (const week of result.weeks) {
      const item = document.createElement('li');
      item.textContent = `${new Date(week.date + 'T12:00:00').toLocaleDateString('cs-CZ')}–${new Date(week.until + 'T12:00:00').toLocaleDateString('cs-CZ')}: ${week.status === 'unplanned' ? 'bez práce i volna započteného do fondu – úplnost plánu neověřena' : week.status === 'boundary' ? 'volno přesahuje hranici týdne – ověřte jeho přiřazení u zaměstnavatele' : `${number.format(week.rawAvailable ?? week.available)} h nejdelšího volna uvnitř kontrolního týdne${week.rawAvailable > week.available ? ` (pro týdenní kontrolu ${number.format(week.available)} h po oddělení předchozího denního odpočinku a dorovnání)` : ''}${week.status === 'short' ? ' – pod základním limitem 35 h' : week.status === 'compensated' ? ' – zkrácení při přesčasu dorovnané následujícím týdnem' : ''}`}`;
      if (week.continuousRest) {
        const rest = week.continuousRest;
        item.textContent += ` Celý navazující blok volna: ${restDate(rest.start)}–${restDate(rest.end)}, celkem ${number.format(rest.hours)} h${rest.withinWeek < rest.hours ? ` (v tomto týdnu ${number.format(rest.withinWeek)} h)` : ''}.`;
      }
      list.append(item);
    }
    content.append(list);
  }
  restAssumptions(content);
  $('restCheckDialog').showModal();
}
function reviewRestChange(proposed, save) {
  if (!ensureShiftsOpen(proposed)) return;
  const effective = planChangeIssues(state.shifts, proposed, state.settings),
    plan = planChangeIssues(plannedShifts(state.shifts), plannedShifts(proposed), state.settings);
  const check = {
    messages: [...new Set(effective.messages.concat(plan.messages))],
    issues: [
      ...new Map(
        effective.issues
          .concat(plan.issues)
          .map((issue) => [
            JSON.stringify([issue.key, issue.start, issue.end, issue.available]),
            issue,
          ]),
      ).values(),
    ],
  };
  if (check.messages.length || check.issues.length) {
    $('planBlockedTitle').textContent = 'Směnu nelze přidat';
    const content = $('planBlockedContent');
    content.replaceChildren();
    for (const message of check.messages) {
      const p = document.createElement('p');
      p.textContent = message;
      content.append(p);
    }
    if (check.issues.length) {
      const p = document.createElement('p');
      p.textContent =
        'Směnu nelze přidat: nejsou splněné podmínky odpočinku nebo se započtené úseky překrývají.';
      content.append(p);
      appendRestIssues(content, check.issues);
    }
    $('planBlockedDialog').showModal();
    return;
  }
  save();
}

function renderDraftRest(draft) {
  const box = $('shiftRestPreview');
  box.replaceChildren();
  if (!draft.date) {
    box.hidden = true;
    return;
  }
  const proposed = state.shifts.filter((s) => s.id !== editingId).concat(draft),
    result = checkRest(proposed, restRange(proposed)),
    issues = result.issues.filter((issue) => issue.ids.includes(draft.id));
  box.hidden = !issues.length;
  if (issues.length) appendRestIssues(box, issues);
  const timing = shiftMinuteTimeline(draft);
  if (timing?.overflowMinutes > 0) {
    box.hidden = false;
    const note = document.createElement('p');
    note.textContent =
      'Započtená délka je delší než skutečný časový úsek (například při změně času). Zkontrolujte časy: fondové hodiny zůstávají zachované, prémie používají skutečný interval.';
    box.append(note);
  }
}
$('openRestCheck').addEventListener('click', () => showRestCheck(monthRestCheck()));
$('closeRestCheck').addEventListener('click', () => $('restCheckDialog').close());
$('closePlanBlocked').addEventListener('click', () => $('planBlockedDialog').close());
$('backPlanBlocked').addEventListener('click', () => $('planBlockedDialog').close());

let monthLockPeriod = null;
function showLockedMonths(periods) {
  $('planBlockedTitle').textContent = 'Měsíc je uzavřený';
  const content = $('planBlockedContent');
  content.textContent =
    'Měsíc ' +
    periods.map(monthLabel).join(', ') +
    ' je uzavřený. Před změnou jej odemkněte v kalendáři nebo v detailu výplaty.';
  $('planBlockedDialog').showModal();
}
function ensureMonthOpen(p) {
  if (!state.closedMonths?.[p]) return true;
  showLockedMonths([p]);
  return false;
}
function ensureAllMonthsOpen() {
  const closed = Object.keys(state.closedMonths || {});
  if (!closed.length) return true;
  showLockedMonths(closed);
  return false;
}
function ensureShiftsOpen(proposed) {
  if (activityUI?.sourceChangeBlocked(proposed)) return false;
  const closed = [
    ...new Set([
      ...lockedShiftChanges(state, proposed),
      ...lockedWorkflowChanges(state, { ...state, shifts: proposed }),
    ]),
  ];
  if (!closed.length) return true;
  showLockedMonths(closed);
  return false;
}
function openMonthLock(p) {
  monthLockPeriod = p;
  const closed = Boolean(state.closedMonths?.[p]),
    calc = derived.calculation(p);
  $('monthLockTitle').textContent = (closed ? 'Odemknout ' : 'Uzavřít ') + monthLabel(p);
  $('confirmMonthLock').textContent = closed ? 'Odemknout měsíc' : 'Uzavřít měsíc';
  $('monthLockSummary').textContent = closed
    ? 'Odemčení znovu povolí úpravy a přepočítá měsíc podle platného nastavení.'
    : `Uloží se výpočet: hrubá ${money.format(calc.gross)}, čistá ${money.format(calc.net)}. Směny, odměny a měsíční průměry pak půjde upravit až po odemčení.`;
  const checklist = $('monthLockChecklist');
  checklist.replaceChildren();
  if (!closed) {
    const check = monthChecklist(state, p);
    if (check.balanceNote) {
      const note = document.createElement('p');
      note.textContent = check.balanceNote;
      checklist.append(note);
    }
    for (const text of check.items) {
      const item = document.createElement('p');
      item.textContent = '⚠ ' + text;
      appendOpenLink(item, check.targets[text], goToDate);
      checklist.append(item);
    }
  }
  if (!closed) {
    for (const [text, action] of [
      ['Potvrdit směny', () => confirmationUI.openBulk()],
      ['Doplnit průměry a pásku', () => openSalaryDetail(p)],
      ['Zkontrolovat odpočinek', () => showRestCheck(derived.rest(p, calendarMode))],
    ]) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'outline';
      b.textContent = text;
      b.onclick = () => {
        $('monthLockDialog').close();
        action();
      };
      checklist.append(b);
    }
  }
  $('monthLockDialog').showModal();
}
$('monthLock').addEventListener('click', () => openMonthLock(period()));
for (const control of ['closeMonthLock', 'cancelMonthLock'])
  $(control).addEventListener('click', () => $('monthLockDialog').close());
$('confirmMonthLock').addEventListener('click', () => {
  const p = monthLockPeriod;
  if (!p) return;
  const wasClosed = Boolean(state.closedMonths?.[p]);
  if (!wasClosed && activityUI?.blocksClose(p)) return;
  if (wasClosed) unlockMonth(state, p);
  else closeMonth(state, p, periodShifts(p));
  $('monthLockDialog').close();
  persist();
  if ($('salaryDetailDialog').open) openSalaryDetail(p);
  toast(wasClosed ? 'Měsíc odemčen' : 'Měsíc uzavřen');
});

$('calendarMode').addEventListener('change', () => {
  calendarMode = $('calendarMode').value;
  render();
});
for (const [id, layout] of [
  ['calendarMonthView', 'month'],
  ['calendarListView', 'list'],
])
  $(id).onclick = () => {
    calendarLayout = layout;
    $('calendarMonthView').classList.toggle('active', layout === 'month');
    $('calendarListView').classList.toggle('active', layout === 'list');
    renderCalendar();
  };
$('shiftEvidenceMode').addEventListener('change', () => {
  const source = state.shifts.find((s) => s.id === editingId);
  if (source) openShift(source, source.date, $('shiftEvidenceMode').value);
  else
    $('shiftEvidenceHint').textContent =
      $('shiftEvidenceMode').value === 'actual'
        ? 'Záznam skutečnosti bez původního plánu.'
        : 'Nová směna v původním plánu.';
});
$('restorePlannedShift').addEventListener('click', () => {
  const source = state.shifts.find((s) => s.id === editingId);
  if (!source?.actualRecorded) return;
  const proposed = state.shifts.filter((s) => s.id !== editingId);
  if (source.planSnapshot) proposed.push(cleanShift(source.planSnapshot));
  reviewRestChange(proposed, () => {
    state.shifts = proposed;
    $('shiftDialog').close();
    persist('Návrat ke původnímu plánu');
  });
});
function appendPayslipComparison(container, p, calculation) {
  const details = document.createElement('details');
  details.className = 'payslip-comparison';
  const summary = document.createElement('summary');
  summary.textContent = 'Porovnat s výplatní páskou';
  details.append(summary);
  const note = document.createElement('p');
  note.className = 'tariff-hint';
  note.textContent =
    'Vyplňte částky z pásky. Prázdné pole znamená nezadanou hodnotu. Rozdíl = páska minus výpočet.';
  details.append(note);
  const form = document.createElement('form'),
    fields = document.createElement('div');
  fields.className = 'settings-grid';
  const stored =
    state.closedMonths?.[p]?.salaryHistory?.payslip ?? state.salaryHistory?.[p]?.payslip ?? {};
  for (const [key, label, unit='Kč'] of PAYSLIP_FIELDS) {
    if (key === 'indispositionPay' && !calculation.indispositionPay && stored[key] == null)
      continue;
    const wrapper = document.createElement('label');
    wrapper.textContent = label + ' ('+unit+')';
    const input = document.createElement('input');
    input.name = key;
    input.type = 'number';
    input.step = '.01';
    input.min = '0';
    input.value = stored[key] ?? '';
    input.disabled = Boolean(state.closedMonths?.[p]);
    wrapper.append(input);
    fields.append(wrapper);
  }
  const result = document.createElement('div');
  result.className = 'payslip-differences';
  const update = () => {
    const values = state.closedMonths?.[p] ? stored : Object.fromEntries(new FormData(form)),
      analysis = analyzePayslip(comparePayslip(calculation, values));
    result.replaceChildren();
    if (analysis.entries.length) {
      const headline = document.createElement('p');
      headline.className = 'payslip-headline';
      headline.setAttribute('role', 'status');
      headline.textContent = analysis.headline;
      result.append(headline);
    }
    for (const row of analysis.entries) {
      const line = document.createElement('p');
      line.className = ['match', 'rounding'].includes(row.status) ? 'payslip-match' : 'payslip-difference';
      const fmt = (n) => number.format(n) + ' ' + row.unit;
      const verdict =
        row.status === 'match'
          ? 'shoda'
          : row.status === 'rounding'
            ? 'shoda v rámci zaokrouhlení (' + fmt(row.difference) + ')'
            : row.status === 'consequence'
              ? 'rozdíl ' + fmt(row.difference) + ' (následek)'
              : 'rozdíl ' + fmt(row.difference);
      line.textContent =
        row.label +
        ' · páska ' +
        fmt(row.actual) +
        (row.estimate === null ? ' · bez odhadu' : ' · výpočet ' + fmt(row.estimate) + ' · ' + verdict);
      if (row.hint) {
        const hint = document.createElement('small');
        hint.className = 'payslip-hint';
        hint.textContent = row.hint;
        line.append(document.createElement('br'), hint);
      }
      result.append(line);
    }
  };
  const save = document.createElement('button');
  save.type = 'submit';
  save.className = 'primary';
  save.textContent = 'Uložit údaje z pásky';
  save.disabled = Boolean(state.closedMonths?.[p]);
  form.append(fields, save);
  const manual = document.createElement('details');
  manual.innerHTML='<summary>Ručně zadat nebo opravit hodnoty</summary>';
  manual.append(form);
  details.open=Object.keys(stored).length>0;
  const mode=document.createElement('label');
  mode.className='check';
  mode.innerHTML='<input type="checkbox"> MP Praha · noc 20 %, automatické svátky, vyplacený tarif zaokrouhlený nahoru';
  const toggle=mode.firstChild;
  toggle.checked=Boolean(state.salaryHistory?.[p]?.mpPrague);
  toggle.disabled=Boolean(state.closedMonths?.[p]);
  toggle.onchange=()=>{
    if (!ensureMonthOpen(p)) return;
    state.salaryHistory[p]={...state.salaryHistory[p],mpPrague:toggle.checked};
    if (persist('Výpočet MP Praha')) openSalaryDetail(p);
  };
  details.append(mode,result,manual);
  container.append(details);
  const photo = document.createElement('button');
  photo.type = 'button';
  photo.className = 'outline';
  photo.textContent = 'Načíst pásku z fotografie';
  photo.onclick = () => photoPayslipUI.open(p);
  photo.classList.add('import-slip');
  photo.disabled=Boolean(state.closedMonths?.[p]);
  photo.textContent='Načíst pásku · fotografie nebo text';
  details.before(photo);
  form.addEventListener('input', update);
  form.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!ensureMonthOpen(p) || !form.reportValidity()) return;
    const values = {};
    for (const [key, value] of new FormData(form)) if (value !== '') values[key] = Number(value);
    state.salaryHistory[p] = { ...state.salaryHistory[p], payslip: values };
    persist('Údaje z výplatní pásky');
    toast('Výplatní páska uložena');
  });
  update();
}
function showOvertimeExplanation(shift) {
  const explanation = explainOvertime(
      shift,
      state.shifts.filter((s) => s.id !== shift.id).concat(shift),
      state.settings,
    ),
    content = $('overtimeExplanationContent');
  content.replaceChildren();
  const reasons = {
    manual: 'Sazba je ručně zvolená a automatický přepočet ji nepřepisuje.',
    attached: 'Přesčas přímo navazuje na směnu, proto automaticky 25 %.',
    unknown: 'Předchozí směna není v evidenci; automaticky se používá 25 %.',
    after35: 'Začátek přesčasu je až po prvních 35 hodinách původního volna.',
    otherRest: 'Ve stejném pracovním týdnu je jiný oddělený odpočinek alespoň 35 hodin.',
    first35:
      'Začátek přesčasu je v prvních 35 hodinách původního volna a jiný oddělený odpočinek alespoň 35 hodin není v plánu doložen.',
    none: 'Není zadaný přesčas.',
  };
  const add = (text) => {
    const line = document.createElement('p');
    line.textContent = text;
    content.append(line);
  };
  add(`Výsledný příplatek: ${explanation.rate} %`);
  add(reasons[explanation.reason]);
  if (explanation.start) add('Začátek přesčasu: ' + restDate(explanation.start));
  if (explanation.previousEnd)
    add('Konec předchozí směny / začátek původního volna: ' + restDate(explanation.previousEnd));
  if (explanation.boundary) add('Hranice prvních 35 hodin: ' + restDate(explanation.boundary));
  if (explanation.blockEnd)
    add('Konec celého původního bloku volna: ' + restDate(explanation.blockEnd));
  if (explanation.otherRestStart && explanation.otherRestHours >= 35)
    add(
      'Jiné oddělené volno: ' +
        restDate(explanation.otherRestStart) +
        '–' +
        restDate(explanation.otherRestEnd) +
        ' (' +
        number.format(explanation.otherRestHours) +
        ' h)',
    );
  if (explanation.weekStart)
    add(
      'Kontrolovaný týden: ' +
        restDate(explanation.weekStart) +
        '–' +
        restDate(explanation.weekEnd - 1),
    );
  add(
    'Sazbu celého samostatného přesčasu určuje jeho začátek. Pokračování stejného volna po přesčasu se nepovažuje za jiné volno.',
  );
  $('overtimeExplanationDialog').showModal();
}
$('explainShiftOvertime').addEventListener('click', () => {
  if (lastShiftDraft) showOvertimeExplanation(lastShiftDraft);
});
$('explainDraftOvertime').addEventListener('click', () => showOvertimeExplanation(overtimeDraft()));
$('closeOvertimeExplanation').addEventListener('click', () =>
  $('overtimeExplanationDialog').close(),
);
function renderBackupReminder() {
  const due = backupDue(state);
  $('backupReminder').hidden = !due;
  $('backupReminderText').textContent = state.lastBackupAt
    ? 'Doporučujeme novou zálohu.'
    : 'Zatím nemáte uloženou zálohu.';
  $('backupReminder').title = state.lastBackupAt
    ? 'Poslední záloha: ' + new Date(state.lastBackupAt).toLocaleDateString('cs-CZ')
    : '';
}
function markBackupSaved() {
  state.lastBackupAt = new Date().toISOString();
  state.backupReminderSnoozedUntil = null;
  persist('', false);
  toast('Záloha úspěšně uložena');
}
$('backupNow').addEventListener('click', () => $('exportBackup').click());
$('snoozeBackup').addEventListener('click', () => {
  state.backupReminderSnoozedUntil = Date.now() + 7 * 86400000;
  persist('', false);
});
window.onNativeFileSaved = (success) => {
  const kind = pendingExportKind;
  pendingExportKind = null;
  if (success && kind === 'backup') markBackupSaved();
  else if (kind === 'backup') toast('Záloha nebyla uložena');
  else if (kind === 'attachment') {
    const output = $('attachmentStatus');
    if (output)
      output.textContent = success
        ? 'Kopie přílohy byla uložena.'
        : 'Ukládání přílohy zrušeno nebo se nezdařilo.';
  } else if (kind === 'request') {
    const output = $('pdfRequestStatus');
    if (output)
      output.textContent = success
        ? 'PDF bylo uloženo.'
        : 'Ukládání PDF zrušeno nebo se nezdařilo.';
  } else
    $('scheduleExportStatus').textContent = success
      ? 'Soubor byl uložen.'
      : 'Ukládání zrušeno nebo se nezdařilo.';
};
function renderHistory() {
  const list = $('changeHistoryList');
  list.replaceChildren();
  for (const entry of [...historyState.past].reverse()) {
    const row = document.createElement('p');
    row.textContent = new Date(entry.at).toLocaleString('cs-CZ') + ' · ' + entry.label;
    list.append(row);
  }
  if (!historyState.past.length) list.textContent = 'Zatím žádné změny k vrácení.';
  $('undoChange').disabled = !historyState.past.length;
  $('redoChange').disabled = !historyState.future.length;
}
function ensureAttachmentChanges(next) {
  const before = state.documentAttachments || [],
    after = next.documentAttachments || [];
  for (const item of before.concat(after)) {
    const a = before.find((x) => x.id === item.id),
      b = after.find((x) => x.id === item.id);
    if (JSON.stringify(a) === JSON.stringify(b)) continue;
    const problem = attachmentTargetProblem(state, item.target);
    if (
      problem &&
      !(item.target.kind === 'shift' && !state.shifts.some((s) => s.id === item.target.shiftId))
    ) {
      toast(problem);
      return false;
    }
  }
  return true;
}
function undoRedo(direction) {
  const source = direction === 'before' ? historyState.past : historyState.future,
    entry = source.at(-1);
  if (!entry) return;
  const next = applyChange(state, entry, direction);
  if (!ensureAttachmentChanges(next)) return;
  const timerLocked = timerLockedPeriods(next);
  if (timerLocked.length) {
    showLockedMonths(timerLocked);
    return;
  }
  const creditLocked = lockedWorkflowChanges(state, next);
  if (creditLocked.length) {
    showLockedMonths(creditLocked);
    return;
  }
  if (!ensureShiftsOpen(next.shifts)) return;
  const salaryPeriods = new Set([
    ...Object.keys(state.salaryHistory || {}),
    ...Object.keys(next.salaryHistory || {}),
  ]);
  const locked = [...salaryPeriods].filter(
    (p) =>
      state.closedMonths?.[p] &&
      JSON.stringify(state.salaryHistory[p]) !== JSON.stringify(next.salaryHistory[p]),
  );
  if (locked.length) {
    showLockedMonths(locked);
    return;
  }
  state = next;
  source.pop();
  (direction === 'before' ? historyState.future : historyState.past).push(entry);
  if (!persist('', false)) return;
  renderHistory();
  toast(direction === 'before' ? 'Změna vrácena' : 'Změna zopakována');
}
$('openChangeHistory').addEventListener('click', () => {
  renderHistory();
  $('changeHistoryDialog').showModal();
});
$('closeChangeHistory').addEventListener('click', () => $('changeHistoryDialog').close());
$('undoChange').addEventListener('click', () => undoRedo('before'));
$('redoChange').addEventListener('click', () => undoRedo('after'));
function downloadBlob(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function bytesBase64(bytes) {
  let result = '';
  for (let i = 0; i < bytes.length; i += 16384)
    result += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(result);
}
function exportSchedule(format) {
  try {
    const entries = calendarEntries().filter((s) => shiftPeriods(s).includes(period())),
      name = `smeny-${period()}-${calendarMode === 'plan' ? 'plan' : 'evidence'}`;
    let bytes, mime, extension;
    if (format === 'ics') {
      bytes = new TextEncoder().encode(scheduleICS(entries, calendarMode));
      mime = 'text/calendar';
      extension = 'ics';
    } else {
      const canvas = drawSchedule(entries, period(), calendarMode);
      if (format === 'pdf') {
        bytes = canvasPDF(canvas);
        mime = 'application/pdf';
        extension = 'pdf';
      } else {
        bytes = Uint8Array.from(atob(canvas.toDataURL('image/png').split(',')[1]), (c) =>
          c.charCodeAt(0),
        );
        mime = 'image/png';
        extension = 'png';
      }
    }
    if (window.SmenyBackup?.exportFileBase64) {
      pendingExportKind = 'schedule';
      window.SmenyBackup.exportFileBase64(bytesBase64(bytes), name + '.' + extension, mime);
      $('scheduleExportStatus').textContent = 'Vyberte umístění pro uložení souboru.';
    } else {
      downloadBlob(new Blob([bytes], { type: mime }), name + '.' + extension);
      $('scheduleExportStatus').textContent = 'Soubor připraven ke stažení.';
    }
  } catch (error) {
    $('scheduleExportStatus').textContent = 'Export se nepodařil: ' + error.message;
  }
}
$('openScheduleExport').addEventListener('click', () => {
  $('scheduleExportDescription').textContent =
    monthLabel(period()) +
    ' · ' +
    (calendarMode === 'plan' ? 'původní plán' : 'skutečnost, kde je zadaná, jinak plán') +
    '. PDF a obrázek jsou přehled rozpisu; ICS lze importovat do podporovaného kalendáře.';
  $('scheduleExportStatus').textContent = '';
  $('scheduleExportDialog').showModal();
});
$('closeScheduleExport').addEventListener('click', () => $('scheduleExportDialog').close());
for (const [id, format] of [
  ['exportSchedulePDF', 'pdf'],
  ['exportSchedulePNG', 'png'],
  ['exportScheduleICS', 'ics'],
])
  $(id).addEventListener('click', () => exportSchedule(format));
workflowUI = setupWorkflow({
  getState: () => state,
  persist,
  openShift,
  getPeriod: period,
  onBackupSaved: (at) => {
    if (at > Date.parse(state.lastBackupAt || '1970-01-01')) {
      state.lastBackupAt = new Date(at).toISOString();
      state.backupReminderSnoozedUntil = null;
      persist('', false);
    }
  },
  getBackup: () =>
    JSON.stringify({ ...state, changeHistory: historyState, format: 'cz.smeny.backup' }),
});
assistantUI = setupAssistant({
  getState: () => state,
  getPeriod: period,
  persist,
  openSalary: openSalaryDetail,
  openRequests: () => plannerUI.open('request'),
  openDate: goToDate,
  extraOptions: WORKFLOW_OPTIONS,
  hideExtra: () => workflowUI.stop(),
  showExtra: (section, root) => workflowUI.show(section, root),
});
confirmationUI = setupConfirmation({
  getState: () => state,
  getPeriod: period,
  persist,
  canSave: ensureShiftsOpen,
  openShift,
});
navigationUI = setupNavigation({
  getState: () => state,
  getPeriod: period,
  switchView,
  persist,
  openShift,
  assistant: assistantUI,
  confirmation: confirmationUI,
  openSalary: openSalaryDetail,
  showOvertime: showOvertimeExplanation,
  getSettingsDirty: () => settingsDirty,
  resetSettingsDraft: () => {
    settingsDirty = false;
    settingsLoaded = false;
    renderSettings();
  },
});
quickTools = setupQuickTools({
  getState: () => state,
  getEntries: (p) => (p ? periodShifts(p) : calendarEntries()),
  getDayEntries: shiftsOnDay,
  getPeriod: period,
  openShift,
  openOvertime,
  deleteShift: (id) => calendarDeleteUI.openShift(id),
  updateOvertime: updateOvertimePreview,
});
calendarDeleteUI = setupCalendarDelete({
  getState: () => state,
  getPeriod: period,
  save: (ids, p) => {
    if (p && !ensureMonthOpen(p)) return false;
    const removed = state.shifts.filter((s) => ids.includes(s.id)),
      proposed = state.shifts.filter((s) => !ids.includes(s.id));
    if (!ensureShiftsOpen(proposed)) return false;
    state.cycleExcludedDates = [
      ...new Set([
        ...(state.cycleExcludedDates || []),
        ...removed.flatMap((s) => [s.date, s.planSnapshot?.date].filter(Boolean)),
      ]),
    ];
    if (p) state.cycleExcludedMonths = [...new Set([...(state.cycleExcludedMonths || []), p])];
    state.shifts = proposed;
    return persist(p ? 'Smazání směn měsíce ' + p : 'Smazání směny');
  },
});
activityUI = setupActivity({
  getState: () => state,
  getPeriod: period,
  getCalculation: (p) => derived.calculation(p),
  persist,
  openShift,
  updateShift: updateShiftSummary,
});
balancingUI = setupBalancing({
  getState: () => state,
  getPeriod: period,
  getEntries: (mode) => derived.entries(mode),
  getMode: () => calendarMode,
  getCalculation: (p) => derived.calculation(p),
  persist,
});
profileUI = setupUserProfile({ getState: () => state, getPeriod: period, onSave: saveUserProfile });
setupProfileFields = createProfileFields(state.userProfile);
$('setupPrecinct').replaceChildren();
const profileHeading = document.createElement('h2');
profileHeading.textContent = 'Profil uživatele';
$('setupPrecinct').append(profileHeading, setupProfileFields.element);
const profileButton = document.createElement('button');
profileButton.id = 'openUserProfile';
profileButton.type = 'button';
profileButton.className = 'menu-link';
profileButton.innerHTML =
  '<span><strong>Profil uživatele</strong><small>Jméno, útvar, služba a příjemce žádostí</small></span><span>›</span>';
profileButton.onclick = () => profileUI.open();
$('menuPanel').querySelectorAll('.menu-group')[1].querySelector('h2').after(profileButton);
installServiceTagFields($('shiftForm'));
installServiceTagFields($('overtimeForm'));
const leaveRangeUI = setupLeaveRange({
  getState: () => state,
  getPeriod: period,
  saveChanges: (proposed, done) =>
    reviewRestChange(proposed, () => {
      state.shifts = proposed;
      if (persist('Volno od–do')) done();
    }),
});
const rangeButton = document.createElement('button');
rangeButton.type = 'button';
rangeButton.className = 'outline';
rangeButton.id = 'openLeaveRange';
rangeButton.textContent = 'Volno na více dnů';
rangeButton.onclick = () => {
  const date = $('shiftForm').elements.date.value;
  $('shiftDialog').close();
  leaveRangeUI.open(date);
};
$('shiftEvidenceHint').after(rangeButton);
bulkUI = setupBulkEdit({
  getState: () => state,
  getPeriod: period,
  saveChanges: (proposed, done) =>
    reviewRestChange(proposed, () => {
      state.shifts = proposed;
      if (persist('Hromadná úprava plánu')) done();
    }),
});
availabilityUI = setupAvailability({ getState: () => state, getPeriod: period, persist });
serviceTagsUI = setupServiceTags({
  getState: () => state,
  getPeriod: period,
  getEntries: calendarEntries,
  openShift,
});
incomeUI = setupIncomeGoal({ getState: () => state, getPeriod: period });
photoPayslipUI = setupPayslipPhoto({
  getState: () => state,
  getPeriod: period,
  onConfirm: (p, values, averages, mpPrague) => {
    if (!ensureMonthOpen(p)) return false;
    state.salaryHistory[p] = {
      ...state.salaryHistory[p],
      mpPrague,
      ...(averages && values.averageHourly>0 ? {averageHourly:values.averageHourly}:{}),
      ...(averages && values.sicknessAverage>0 ? {sicknessAverage:values.sicknessAverage}:{}),
      payslip: { ...state.salaryHistory[p]?.payslip, ...values },
    };
    const saved = persist('Ověřené částky z fotografie pásky');
    if (saved) {
      openSalaryDetail(p);
      requestAnimationFrame(()=>document.querySelector('.payslip-comparison[open]')?.scrollIntoView());
    }
    return saved;
  },
});
attachmentsUI = setupAttachments({
  getState: () => state,
  getPeriod: period,
  getDay: () => selectedDay,
  saveAttachments: (next, label) => {
    const normalized = normalizeAttachments(next);
    if (!ensureAttachmentChanges({ ...state, documentAttachments: normalized })) return false;
    state.documentAttachments = normalized;
    return persist(label);
  },
  exportFile: (base64, name, mime) => {
    if (window.SmenyBackup?.exportFileBase64) {
      pendingExportKind = 'attachment';
      window.SmenyBackup.exportFileBase64(base64, name, mime);
    } else {
      const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
      downloadBlob(new Blob([bytes], { type: mime }), name);
    }
  },
});
plannerUI = setupPlanner({
  openDate: goToDate,
  extraTools: [
    ['leaveRange', 'Volno od–do', () => leaveRangeUI.open()],
    ['bulk', 'Hromadná úprava dnů', () => bulkUI.open()],
    ['availability', 'Osobní dostupnost', () => availabilityUI.open()],
    ['income', 'Cílová výplata', () => incomeUI.open()],
    ['photo', 'Páska z fotografie', () => photoPayslipUI.open()],
    ['services', 'Služby a stanoviště', () => serviceTagsUI.open()],
    ['attachments', 'Přílohy a potvrzení', () => attachmentsUI.open()],
  ],
  openAttachments: (context) => attachmentsUI.open(context),
  getState: () => state,
  getPeriod: period,
  getEntries: calendarEntries,
  getDay: () => selectedDay,
  openOvertime,
  updateOvertime: updateOvertimePreview,
  saveReplacement: (proposed, done) =>
    reviewRestChange(proposed, () => {
      state.shifts = proposed;
      if (persist('Změna plánované směny')) done();
    }),
  openSalary: (p, comparison) => {
    openSalaryDetail(p);
    if (comparison) {
      const details = document.querySelector('#inlinePay .payslip-comparison, #salaryDetailDialog .payslip-comparison');
      if (details) {
        details.open = true;
        details.scrollIntoView({ block: 'start' });
      }
    }
  },
  openLock: openMonthLock,
  openConfirmation: () => confirmationUI.openBulk(),
  openRest: () => showRestCheck(monthRestCheck()),
  exportPDF: (bytes, mode) => {
    const encoded = bytesBase64(bytes);
    if (mode === 'share' && window.SmenyAssistant?.shareRequestPDF) {
      if (window.SmenyAssistant.setRequestRecipient)
        window.SmenyAssistant.setRequestRecipient(
          normalizeUserProfile(state.userProfile, state).requestEmail,
        );
      window.SmenyAssistant.shareRequestPDF(encoded);
      return;
    }
    if (mode === 'print' && window.SmenyAssistant?.printRequestPDF) {
      window.SmenyAssistant.printRequestPDF(encoded);
      return;
    }
    if (mode === 'print') {
      const frame = document.createElement('iframe'),
        url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
      frame.style.display = 'none';
      frame.src = url;
      document.body.append(frame);
      frame.onload = () => {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      };
      setTimeout(() => {
        frame.remove();
        URL.revokeObjectURL(url);
      }, 300000);
      return;
    }
    if (mode === 'share') {
      const file = new File([bytes], 'zadost-smeny.pdf', { type: 'application/pdf' });
      if (navigator.canShare?.({ files: [file] })) {
        navigator
          .share({ files: [file], title: 'Žádost – Směny' })
          .catch(() => toast('Sdílení zrušeno'));
        return;
      }
    }
    if (window.SmenyBackup?.exportFileBase64) {
      pendingExportKind = 'request';
      window.SmenyBackup.exportFileBase64(encoded, 'zadost-smeny.pdf', 'application/pdf');
    } else downloadBlob(new Blob([bytes], { type: 'application/pdf' }), 'zadost-smeny.pdf');
  },
});
$('settingsForm').addEventListener('input', (event) => {
  if (setupActive || ['settingsEffectiveFrom','settingsRecoveryYear'].includes(event.target.id)) return;
  settingsDirty = true;
  settingsPeriodExplicit = true;
  navigationUI.applySettingsCategory();
});
$('settingsForm').addEventListener('click', (event) => {
  if (setupActive) return;
  if (event.target.closest('#addAllowance,.allowance-row button')) {
    settingsDirty = true;
    settingsPeriodExplicit = true;
    navigationUI.applySettingsCategory();
  }
});
setupPlannedRequests({
  getState: () => state,
  getPeriod: period,
  openRequests: () => plannerUI.open('request'),
});
annualOvertimeUI = setupAnnualOvertime({ getState: () => state, persist });
guideUI = setupQuickGuide({ getState: () => state, persist, isSetupActive: () => setupActive });
setupCalendarMenu({
  getState: () => state,
  getPeriod: period,
  openOvertime: () => plannerUI.open('overtime'),
  openBulkEdit: () => bulkUI.open(),
});
const requestWorkflowUI = setupRequestWorkflow({
  getState: () => state,
  getPeriod: period,
  saveStatuses: (next) => {
    state.requestStatuses = next;
    return persist('Stav žádosti');
  },
  openRequest: () => plannerUI.open('request'),
  openBatch: () => $('openPlannedRequests').click(),
  openAttachments: (context) => attachmentsUI.open(context),
});
setupSimpleControls({
  getPeriod: period,
  getDay: () => selectedDay,
  openDoctor: (date) => {
    const shifts = doctorShiftsOnDay(date);
    if (shifts.length > 1) {
      openDay(date);
      $('dayDoctorShift').focus();
      return;
    }
    openDoctorHours(date, shifts[0]);
  },
  openShift,
  openOvertime,
  openLeave: (date) => leaveRangeUI.open(date),
  openRequests: () => requestWorkflowUI.open(),
});
const symbols = {"coffee":"<svg aria-hidden=\"true\" class=\"lucide lucide-coffee\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M10 2v2\" />\n  <path d=\"M14 2v2\" />\n  <path d=\"M16 8a1 1 0 0 1 1 1v8a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4V9a1 1 0 0 1 1-1h14a4 4 0 1 1 0 8h-1\" />\n  <path d=\"M6 2v2\" />\n</svg>","file-text": "<svg aria-hidden=\"true\" class=\"lucide lucide-file-text\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M6 22a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h8a2.4 2.4 0 0 1 1.704.706l3.588 3.588A2.4 2.4 0 0 1 20 8v12a2 2 0 0 1-2 2z\" />\n  <path d=\"M14 2v5a1 1 0 0 0 1 1h5\" />\n  <path d=\"M10 9H8\" />\n  <path d=\"M16 13H8\" />\n  <path d=\"M16 17H8\" />\n</svg>", "calendar-range": "<svg aria-hidden=\"true\" class=\"lucide lucide-calendar-range\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <rect x=\"3\" y=\"3\" width=\"18\" height=\"18\" rx=\"2\" />\n  <path d=\"M16 2v3\" />\n  <path d=\"M3 9h18\" />\n  <path d=\"M8 2v3\" />\n  <path d=\"M17 13h-6\" />\n  <path d=\"M13 17H7\" />\n  <path d=\"M7 13h.01\" />\n  <path d=\"M17 17h.01\" />\n</svg>", "palm-tree": "<svg aria-hidden=\"true\" class=\"lucide lucide-tree-palm\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M13 8c0-2.76-2.46-5-5.5-5S2 5.24 2 8h2l1-1 1 1h4\" />\n  <path d=\"M13 7.14A5.82 5.82 0 0 1 16.5 6c3.04 0 5.5 2.24 5.5 5h-3l-1-1-1 1h-3\" />\n  <path d=\"M5.89 9.71c-2.15 2.15-2.3 5.47-.35 7.43l4.24-4.25.7-.7.71-.71 2.12-2.12c-1.95-1.96-5.27-1.8-7.42.35\" />\n  <path d=\"M11 15.5c.5 2.5-.17 4.5-1 6.5h4c2-5.5-.5-12-1-14\" />\n</svg>", "paperclip": "<svg aria-hidden=\"true\" class=\"lucide lucide-paperclip\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551\" />\n</svg>", "database-backup": "<svg aria-hidden=\"true\" class=\"lucide lucide-database-backup\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <ellipse cx=\"12\" cy=\"5\" rx=\"9\" ry=\"3\" />\n  <path d=\"M3 12a9 3 0 0 0 5 2.69\" />\n  <path d=\"M21 9.3V5\" />\n  <path d=\"M3 5v14a9 3 0 0 0 6.47 2.88\" />\n  <path d=\"M12 12v4h4\" />\n  <path d=\"M13 20a5 5 0 0 0 9-3 4.5 4.5 0 0 0-4.5-4.5c-1.33 0-2.54.54-3.41 1.41L12 16\" />\n</svg>", "user-round": "<svg aria-hidden=\"true\" class=\"lucide lucide-user-round\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <circle cx=\"12\" cy=\"8\" r=\"5\" />\n  <path d=\"M20 21a8 8 0 0 0-16 0\" />\n</svg>", "settings": "<svg aria-hidden=\"true\" class=\"lucide lucide-settings\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915\" />\n  <circle cx=\"12\" cy=\"12\" r=\"3\" />\n</svg>", "search": "<svg aria-hidden=\"true\" class=\"lucide lucide-search\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"m21 21-4.34-4.34\" />\n  <circle cx=\"11\" cy=\"11\" r=\"8\" />\n</svg>", "chevron-down": "<svg aria-hidden=\"true\" class=\"lucide lucide-chevron-down\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"m6 9 6 6 6-6\" />\n</svg>", "sun": "<svg aria-hidden=\"true\" class=\"lucide lucide-sun\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <circle cx=\"12\" cy=\"12\" r=\"4\" />\n  <path d=\"M12 2v2\" />\n  <path d=\"M12 20v2\" />\n  <path d=\"m4.93 4.93 1.41 1.41\" />\n  <path d=\"m17.66 17.66 1.41 1.41\" />\n  <path d=\"M2 12h2\" />\n  <path d=\"M20 12h2\" />\n  <path d=\"m6.34 17.66-1.41 1.41\" />\n  <path d=\"m19.07 4.93-1.41 1.41\" />\n</svg>", "moon": "<svg aria-hidden=\"true\" class=\"lucide lucide-moon\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M20.985 12.486a9 9 0 1 1-9.473-9.472c.405-.022.617.46.402.803a6 6 0 0 0 8.268 8.268c.344-.215.825-.004.803.401\" />\n</svg>", "pencil": "<svg aria-hidden=\"true\" class=\"lucide lucide-pencil\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M21.174 6.812a1 1 0 0 0-3.986-3.987L3.842 16.174a2 2 0 0 0-.5.83l-1.321 4.352a.5.5 0 0 0 .623.622l4.353-1.32a2 2 0 0 0 .83-.497z\" />\n  <path d=\"m15 5 4 4\" />\n</svg>", "plus": "<svg aria-hidden=\"true\" class=\"lucide lucide-plus\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M5 12h14\" />\n  <path d=\"M12 5v14\" />\n</svg>", "stethoscope": "<svg aria-hidden=\"true\" class=\"lucide lucide-stethoscope\"\n  xmlns=\"http://www.w3.org/2000/svg\"\n  width=\"24\"\n  height=\"24\"\n  viewBox=\"0 0 24 24\"\n  fill=\"none\"\n  stroke=\"currentColor\"\n  stroke-width=\"2\"\n  stroke-linecap=\"round\"\n  stroke-linejoin=\"round\"\n>\n  <path d=\"M11 2v2\" />\n  <path d=\"M5 2v2\" />\n  <path d=\"M5 3H4a2 2 0 0 0-2 2v4a6 6 0 0 0 12 0V5a2 2 0 0 0-2-2h-1\" />\n  <path d=\"M8 15a6 6 0 0 0 12 0v-3\" />\n  <circle cx=\"20\" cy=\"10\" r=\"2\" />\n</svg>"};
function organizeMenu() {
  const menuInfo = [["file-text", "Dovolená, výměna směny a náhradní volno", ""], ["calendar-range", "Cyklus, přesčasy a kontrola odpočinku", "blue"], ["palm-tree", "Zůstatky volna a osobní plány", ""], ["paperclip", "Potvrzení a výplatní pásky", "amber"], ["database-backup", "Záloha, obnova a import rozpisu", "blue"], ["user-round", "Pracovní údaje, tarif a příplatky", "gray"], ["settings", "Vzhled, upozornění a zabezpečení", "gray"]];
  const panel = $('menuPanel');
  const search = document.createElement('input');
  search.type = 'search';
  search.placeholder = 'Hledat v menu';
  search.setAttribute('aria-label', search.placeholder);
  const links = [...panel.querySelectorAll('.menu-group .menu-link, .theme-choice, :scope > button')];
  const sections = [
    ['Směny a volno', ['Moje žádosti', 'Plánování směn', 'Volno a dostupnost']],
    ['Dokumenty a data', ['Dokumenty a přílohy', 'Zálohy a přenos dat']],
    ['Nastavení', ['Profil a výpočet mzdy', 'Aplikace']],
  ];
  const buckets = [];
  const original = [...panel.querySelectorAll('.menu-group')];
  const find = document.createElement('label');
  find.className = 'find';
  find.innerHTML = symbols.search;
  find.append(search);
  panel.querySelector('header').after(find);
  for (const [heading, titles] of sections) {
    const group = document.createElement('section');
    group.className = 'menu-group reorganized';
    const h = document.createElement('h2');
    h.className = 'section-kicker';
    h.textContent = heading;
    const box = document.createElement('div');
    box.className = 'group';
    group.append(h,box);
    for (const title of titles) {
      const details = document.createElement('details');
      const summary = document.createElement('summary');
      const [glyph,hint,tone] = menuInfo[buckets.length];
      summary.innerHTML = `<span class="symbol ${tone}">${symbols[glyph]}</span><span class="copy"><strong>${title}</strong><small>${hint}</small></span>${symbols['chevron-down']}`;
      details.append(summary);
      box.append(details);
      buckets.push(details);
    }
    panel.append(group);
  }
  for (const link of links) {
    if (link.tagName === 'BUTTON') link.classList.add('menu-link');
    const name = link.querySelector('strong')?.textContent || link.textContent;
    let group = 1;
    if (/žádost|výměn/i.test(name)) group = 0;
    else if (/volno|dovolená a/i.test(name)) group = 2;
    else if (/příloh|dokument|pásk/i.test(name)) group = 3;
    else if (/záloh|import|export|histor/i.test(name)) group = 4;
    else if (/plat a|profil|pracovní režim|osobní údaje/i.test(name)) group = 5;
    else if (/zámek|widget|návod|aplikaci|barevný/i.test(name)) group = 6;
    buckets[group].append(link);
  }
  const payslip = document.createElement('button');
  payslip.className = 'menu-link';
  payslip.textContent = 'Výplatní páska za aktuální měsíc';
  payslip.onclick = () => openSalaryDetail(localIso().slice(0, 7));
  buckets[3].append(payslip);
  for (const group of original) if (!group.querySelector('button, input, select, a')) group.remove();
  const normalize = (text) => text.toLocaleLowerCase('cs').normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const empty = document.createElement('p');
  empty.textContent = 'Žádná položka neodpovídá hledání.';
  panel.append(empty);
  function filter() {
    const query = normalize(search.value.trim());
    for (const bucket of buckets) {
      const match = normalize(bucket.firstElementChild.textContent).includes(query);
      for (const link of [...bucket.children].slice(1)) {
        link.hidden = !match && !normalize(link.textContent).includes(query);
      }
      bucket.hidden = !bucket.querySelector('.menu-link:not([hidden]), .theme-choice:not([hidden])');
      bucket.open = Boolean(query) && !bucket.hidden;
    }
    for (const group of panel.querySelectorAll('.reorganized')) group.hidden = !group.querySelector('details:not([hidden])');
    empty.hidden = buckets.some((bucket) => !bucket.hidden);
  }
  search.oninput = filter;
  filter();
}
organizeMenu();

const monthOptions = $('calendarActions');
monthOptions.querySelector('summary').textContent = 'Možnosti měsíce';
$('nextMonth').after(monthOptions);
monthOptions.querySelector('summary').textContent = '•••';
$('salaryYear').before($('salaryCurrentMonth'));
$('salaryCurrentMonth').textContent = 'Dnes';
$('salaryCurrentMonth').setAttribute('aria-label','Zobrazit aktuální měsíc');
for (const id of ['todayMonth','calendarRestSummary','calendarConfirm']) {
  $(id).dataset.monthMenuLeaf = '';
  $('monthMenuMain').append($(id));
}
$('monthMenuMain').append($('calendarMetrics'));
$('calendarAgenda').after($('chosen'));
const lookup = document.createElement('button');
lookup.className = 'menu-link';
lookup.textContent = 'Vyhledat v evidenci';
lookup.onclick = () => $('globalSearch').click();
$('menuPanel').querySelector('.reorganized details').append(lookup);
for (const link of document.querySelectorAll('#menuPanel .reorganized button.menu-link')) {
  if (link.childElementCount === 0) {
    const label = document.createElement('span');
    label.textContent = link.textContent;
    link.replaceChildren(label);
  }
  if (link.lastElementChild?.textContent.trim()==='›') link.lastElementChild.remove();
}
const legendKey = document.querySelector('.compact-legend');
legendKey.innerHTML = '<span>Denní</span><span>Noční</span><span>ŘD</span><span>+25 %</span><span class="rate-50">+50 %</span><span class="rate-nv">+NV</span><span class="holiday-key">Svátek</span>';
$('calendar').after(legendKey);

$('calendarQuickAdd').innerHTML = symbols.plus+'Přidat';

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
repriceOpenShifts();
derived.invalidate();
lastPersistedState = structuredClone(state);
switchView(activeView);
if (!state.onboardingCompleted) openSetup();
let serviceDay = localIso();
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') {
    servicesDirty = true;
    render();
  }
});
setInterval(() => {
  if (serviceDay !== localIso()) {
    serviceDay = localIso();
    servicesDirty = true;
    render();
  }
  if (activeView === 'overview') {
    renderToday();
    navigationUI?.renderOverview();
    activityUI?.render();
  }
}, 60000);

$('openAbout').addEventListener('click', () => $('aboutDialog').showModal());
