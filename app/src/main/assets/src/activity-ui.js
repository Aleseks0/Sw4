import {
  actualTimerDraft,
  startShiftTimer,
  minuteStamp,
  goalStatus,
} from './activity.js?v=1.0.110';
import { localIso } from './data.js?v=1.0.110';
import { shiftBounds } from './model.js?v=1.0.110';
import { customBreak, clockAfter } from './shift-time.js?v=1.0.110';
import { shiftPeriods } from './periods.js?v=1.0.110';
const $ = (id) => document.getElementById(id);
export function timeAnchors(form) {
  return $('shiftEvidenceMode').value === 'actual'
    ? {
        actualStartAt: form.dataset.actualStartAt || undefined,
        actualEndAt: form.dataset.actualEndAt || undefined,
      }
    : {};
}
export function breakValues(form) {
  return (!form.elements.type || ['daily', 'night'].includes(form.elements.type.value)) &&
    form.elements.breakMode.value === 'custom'
    ? {
        breakMinutes: Number(form.elements.breakMinutes.value),
        breakPaid: form.elements.breakPaid.checked,
        breakStart: form.elements.breakStart.value,
      }
    : { breakMinutes: null, breakPaid: false, breakStart: '' };
}
export function setupActivity({
  getState,
  getPeriod,
  getCalculation,
  persist,
  openShift,
  updateShift,
}) {
  const form = $('shiftForm'),
    details = document.createElement('details');
  const breakBox = details;
  details.className = 'editor-advanced wide';
  details.innerHTML =
    '<summary>Přestávka ve směně</summary><div class="form-grid"><label>Způsob výpočtu<select name="breakMode"><option value="auto">Původní automatická přestávka</option><option value="custom">Vlastní přestávka</option></select></label><label>Délka přestávky (min)<input name="breakMinutes" type="number" min="0" max="1440" step="1" value="30" required></label><label class="check"><input name="breakPaid" type="checkbox"> Započítat přestávku do pracovní doby</label><label>Začátek přestávky (nepovinné)<input name="breakStart" type="time"></label></div><p class="tariff-hint">Bez započítání se přestávka odečte z času směny. Se započítáním se hodiny neodečítají. Je-li uveden ruční konec, hodiny se dopočítají z tohoto intervalu. Jinak se nezapočítaná přestávka přidá k zadané délce. Pro přesné rozdělení nočních a víkendových příplatků zadejte i začátek přestávky; bez něj se použije střed směny.</p>';
  form.querySelector('.form-grid').append(details);
  const overtimeBreak = details.cloneNode(true);
  $('overtimeForm').querySelector('footer').before(overtimeBreak);
  function error(message) {
    $('cancelTimerConfirm').hidden = true;
    $('cancelShiftTimer').hidden = !getState().activeShiftTimer;
    const n = $('activityStatus');
    n.textContent = message;
    if (!$('activityDialog').open) $('activityDialog').showModal();
  }
  const status = document.createElement('dialog');
  status.id = 'activityDialog';
  status.innerHTML =
    '<div class="dialog-body"><header><h2>Měření směny</h2><button class="close" type="button" aria-label="Zavřít">×</button></header><p id="activityStatus" role="status"></p><button type="button" class="danger" id="cancelShiftTimer">Zrušit měření…</button><div id="cancelTimerConfirm" hidden><p>Naměřené časy budou zrušené. Plán a evidence směn se nezmění.</p><button type="button" class="danger" id="confirmCancelTimer">Zrušit naměřené časy</button></div></div>';
  document.body.append(status);
  status.querySelector('.close').onclick = () => status.close();
  $('cancelShiftTimer').onclick = () => {
    $('cancelTimerConfirm').hidden = false;
  };
  $('confirmCancelTimer').onclick = () => {
    getState().activeShiftTimer = null;
    if (persist('Zrušení měření')) status.close();
  };
  const timerRow = document.createElement('div');
  timerRow.className = 'clock-tools';
  timerRow.innerHTML =
    '<p id="clockSummary"></p><button class="outline" type="button" id="clockManage">Měření směny</button><button class="primary" type="button" id="clockReview">Ukončit směnu</button>';
  $('overviewExtras').prepend(timerRow);
  $('clockManage').onclick = () => {
    const t = getState().activeShiftTimer;
    $('cancelTimerConfirm').hidden = true;
    error(
      t
        ? `Začátek: ${new Date(t.startedAt).toLocaleString('cs-CZ')}${t.stoppedAt ? ' · konec: ' + new Date(t.stoppedAt).toLocaleString('cs-CZ') : '. Měření pokračuje i po zavření aplikace.'}`
        : 'Nejprve otevřete dnešní plánovanou směnu a použijte Zahájit směnu.',
    );
    $('cancelShiftTimer').hidden = !t;
  };
  function reviewMatches() {
    const t = getState().activeShiftTimer;
    return Boolean(
      t &&
        $('shiftDialog').open &&
        form.dataset.timerId === t.shiftId &&
        form.dataset.timerStartedAt === t.startedAt &&
        form.dataset.timerStoppedAt === t.stoppedAt &&
        $('shiftEvidenceMode').value === 'actual',
    );
  }
  function end() {
    try {
      let t = getState().activeShiftTimer;
      if (!t) return;
      if (!t.stoppedAt) {
        const stoppedAt = minuteStamp(new Date());
        if (Date.parse(stoppedAt) <= Date.parse(t.startedAt))
          throw Error('Uplynula méně než minuta. Ukončení zkuste později.');
        getState().activeShiftTimer = { ...t, stoppedAt };
        if (!persist('Ukončení měření')) return;
        t = getState().activeShiftTimer;
      }
      const draft = actualTimerDraft(getState());
      openShift(draft, draft.date, 'actual');
      form.dataset.timerId = t.shiftId;
      form.dataset.timerStartedAt = t.startedAt;
      form.dataset.timerStoppedAt = t.stoppedAt;
      form.dataset.manualSettingsTouched = 'true';
      form.elements.overtimeAsLeave.checked = Boolean(
        draft.manualOvertimeAsLeave || draft.overtimeAsLeave,
      );
      $('shiftEvidenceMode').disabled = true;
      $('clockDraftHint').hidden = false;
      updateShift();
    } catch (e) {
      error(e.message);
    }
  }
  function begin(id) {
    try {
      getState().activeShiftTimer = startShiftTimer(getState(), id);
      persist('Zahájení měření');
    } catch (e) {
      error(e.message);
    }
  }
  const hint = document.createElement('p');
  hint.id = 'clockDraftHint';
  hint.className = 'rest-preview';
  hint.hidden = true;
  hint.textContent =
    'Naměřené časy jsou připravené ke kontrole. Zkontrolujte přestávku, rozdělení přesčasu, příplatky a části volna. Původní plán zůstane zachovaný. Uložením se měření dokončí; zrušením formuláře se naměřené časy neztratí.';
  $('shiftEvidenceHint').after(hint);
  const detailButton = document.createElement('button');
  detailButton.type = 'button';
  detailButton.id = 'detailClock';
  detailButton.className = 'outline';
  $('shiftSummaryDialog').querySelector('footer').before(detailButton);
  const detailClockSummary = document.createElement('p');
  detailClockSummary.className = 'tariff-hint';
  detailButton.before(detailClockSummary);
  detailButton.onclick = () => {
    const id = $('shiftSummaryDialog').dataset.shiftId;
    $('shiftSummaryDialog').close();
    getState().activeShiftTimer?.shiftId === id ? end() : begin(id);
  };
  const heroButton = document.createElement('button');
  heroButton.type = 'button';
  heroButton.id = 'heroClock';
  heroButton.hidden = true;
  $('overviewShiftDetail').before(heroButton);
  heroButton.onclick = () =>
    getState().activeShiftTimer ? end() : begin(heroButton.dataset.shiftId);
  $('clockReview').onclick = end;
  function canBegin(s) {
    try {
      startShiftTimer(getState(), s.id);
      return true;
    } catch {
      return false;
    }
  }
  function renderClock() {
    const state = getState(),
      t = state.activeShiftTimer,
      summary = $('shiftSummaryDialog'),
      source = state.shifts.find((s) => s.id === summary.dataset.shiftId);
    detailButton.hidden =
      Boolean(summary.dataset.mode === 'plan') ||
      !source ||
      !(t?.shiftId === source.id || canBegin(source));
    detailButton.textContent =
      t?.shiftId === source?.id
        ? t?.stoppedAt
          ? 'Zkontrolovat naměřené časy'
          : 'Ukončit směnu'
        : 'Zahájit směnu';
    detailClockSummary.hidden = t?.shiftId !== source?.id || !t;
    detailClockSummary.textContent = t
      ? `Měření od ${new Date(t.startedAt).toLocaleString('cs-CZ')}${t.stoppedAt ? ' do ' + new Date(t.stoppedAt).toLocaleString('cs-CZ') : ''}`
      : '';
    if (t) {
      $('overviewGreeting').textContent = t.stoppedAt
        ? 'Časy čekají na kontrolu.'
        : 'Právě měříte směnu.';
      $('overviewTodayStatus').textContent = t.stoppedAt ? 'Ke kontrole' : 'Měření';
      $('todayCountdown').textContent = t.stoppedAt
        ? 'Měření ukončeno · čeká na kontrolu'
        : 'Měření probíhá';
    }
    const candidate = state.shifts.find((s) => s.id === $('overviewShiftDetail').dataset.shiftId),
      today = candidate && canBegin(candidate) ? candidate : null;
    heroButton.hidden = !t && !today;
    heroButton.dataset.shiftId = t?.shiftId || today?.id || '';
    heroButton.textContent = t ? (t.stoppedAt ? 'Zkontrolovat' : 'Ukončit') : 'Zahájit';
    $('clockReview').hidden = !t;
    $('clockReview').textContent = t?.stoppedAt ? 'Zkontrolovat naměřené časy' : 'Ukončit směnu';
    detailButton.hidden = true;
    heroButton.hidden = true;
    $('clockReview').hidden = true;
    timerRow.hidden = !t;
    $('clockSummary').textContent = t
      ? `Měření: ${Math.max(0, Math.floor(((t.stoppedAt ? Date.parse(t.stoppedAt) : Date.now()) - Date.parse(t.startedAt)) / 60000))} min${t.stoppedAt ? ' · čeká na kontrolu' : ''}`
      : 'Měření směny není spuštěné.';
  }
  new MutationObserver(renderClock).observe($('shiftSummaryDialog'), {
    attributes: true,
    attributeFilter: ['open'],
  });
  const goal = document.createElement('dialog');
  goal.id = 'overtimeGoalDialog';
  goal.innerHTML =
    '<form id="overtimeGoalForm"><header><h2>Osobní limit přesčasů</h2><button class="close" type="button" aria-label="Zavřít">×</button></header><label>Měsíc<input id="goalPeriod" type="month" required></label><label>Vlastní limit (h)<input id="goalHours" type="number" min="0" max="744" step="0.25" placeholder="Bez osobního limitu"></label><p id="goalProgress" role="status"></p><p class="tariff-hint">Počítají se zapsané i naplánované přesčasy. Jde o váš cíl, nikoli zákonný limit. Překročení upozorní, ale samo neblokuje směnu. Prázdná hodnota limit zruší.</p><button class="primary" type="submit">Uložit limit</button></form>';
  document.body.append(goal);
  goal.querySelector('.close').onclick = () => goal.close();
  function statusText(p, preview) {
    const hours = getCalculation(p).overtime,
      g = goalStatus(
        preview === undefined ? getState() : { overtimeGoals: { [p]: { hours: preview } } },
        p,
        hours,
      );
    return g
      ? `${hours} / ${g.target} h · ${g.excess ? 'překročeno o ' + g.excess : 'zbývá ' + g.remaining} h`
      : `${hours} h přesčasů · osobní limit není nastavený`;
  }
  function openGoal(p) {
    $('goalPeriod').value = p;
    loadGoal();
    goal.showModal();
  }
  function loadGoal() {
    $('goalHours').value = getState().overtimeGoals?.[$('goalPeriod').value]?.hours ?? '';
    $('goalProgress').textContent = statusText($('goalPeriod').value);
  }
  $('goalHours').oninput = () => {
    $('goalProgress').textContent = $('goalHours').validity.valid
      ? statusText(
          $('goalPeriod').value,
          $('goalHours').value === '' ? null : Number($('goalHours').value),
        )
      : 'Zadejte nezáporný limit v hodinách.';
  };
  $('goalPeriod').onchange = () => {
    if ($('goalPeriod').validity.valid && $('goalPeriod').value) loadGoal();
  };
  $('overtimeGoalForm').onsubmit = (e) => {
    e.preventDefault();
    if (!e.target.reportValidity()) return;
    const state = getState();
    state.overtimeGoals ??= {};
    const p = $('goalPeriod').value;
    if ($('goalHours').value === '') delete state.overtimeGoals[p];
    else state.overtimeGoals[p] = { hours: Number($('goalHours').value) };
    if (persist('Osobní limit přesčasů')) goal.close();
  };
  for (const [root, id, p] of [
    [$('calendarActionItems'), 'openOvertimeGoal', getPeriod],
    [$('overviewExtras'), 'overviewOvertimeGoal', () => localIso().slice(0, 7)],
  ]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.className = 'outline';
    b.textContent = 'Osobní limit přesčasů';
    b.onclick = () => openGoal(p());
    root.append(b);
  }
  const metric = $('calOvertime').parentElement;
  metric.tabIndex = 0;
  metric.setAttribute('role', 'button');
  metric.onclick = () => openGoal(getPeriod());
  metric.onkeydown = (e) => {
    if (['Enter', ' '].includes(e.key)) {
      e.preventDefault();
      openGoal(getPeriod());
    }
  };
  function render() {
    renderClock();
    const p = getPeriod(),
      g = goalStatus(getState(), p, getCalculation(p).overtime);
    metric.title = statusText(p);
    metric.setAttribute('aria-label', 'Osobní limit přesčasů: ' + statusText(p));
    metric.classList.toggle('personal-limit-exceeded', Boolean(g?.excess));
    if (g) $('calOvertime').textContent = `${g.hours} / ${g.target} h`;
  }
  function editorOpened(s) {
    for (const key of ['timerId', 'timerStartedAt', 'timerStoppedAt']) delete form.dataset[key];
    $('shiftEvidenceMode').disabled = false;
    form.dataset.actualStartAt = s?.actualStartAt || '';
    form.dataset.actualEndAt = s?.actualEndAt || '';
    hint.hidden = true;
    const b = s && customBreak(s);
    form.elements.breakMode.value = b ? 'custom' : 'auto';
    form.elements.breakMinutes.value = b?.minutes ?? 30;
    form.elements.breakPaid.checked = b?.paid || false;
    form.elements.breakStart.value = s?.breakStart || '';
    details.open = Boolean(b);
  }
  function validateBreak(draft, formOverride, detailsOverride) {
    const form = formOverride || $('shiftForm'),
      box = detailsOverride || breakBox;
    const work = ['daily', 'night'].includes(draft.type),
      custom = work && form.elements.breakMode.value === 'custom';
    box.hidden = !work;
    for (const key of ['breakMinutes', 'breakPaid', 'breakStart'])
      form.elements[key].disabled = !custom;
    form.elements.breakMode.disabled = !work;
    form.elements.breakMinutes.setCustomValidity('');
    form.elements.breakStart.setCustomValidity('');
    const b = customBreak(draft),
      bounds = shiftBounds(draft);
    if (!custom || !b || !bounds) return;
    const span = (bounds.end - bounds.start) / 60000;
    if (b.minutes > span || (!b.paid && b.minutes >= span))
      form.elements.breakMinutes.setCustomValidity(
        'Přestávka musí být kratší než celá pracovní směna.',
      );
    if (draft.breakStart && b.minutes) {
      const at = clockAfter(bounds.start, draft.breakStart, true);
      if (at < bounds.start || +at + b.minutes * 60000 > +bounds.end)
        form.elements.breakStart.setCustomValidity(
          'Přestávka musí být uvnitř časového intervalu směny.',
        );
    }
  }
  function sourceChangeBlocked(proposed) {
    const t = getState().activeShiftTimer;
    if (!t) return false;
    const old = getState().shifts.find((s) => s.id === t.shiftId),
      next = proposed.find((s) => s.id === t.shiftId);
    if (JSON.stringify(old) === JSON.stringify(next)) return false;
    if (reviewMatches() && next?.actualRecorded) return false;
    error('Tato směna má rozběhnuté nebo nedokončené měření. Nejprve jej dokončete nebo zrušte.');
    return true;
  }
  return {
    render,
    editorOpened,
    validateBreak,
    validateOvertimeBreak(draft) {
      validateBreak(draft, $('overtimeForm'), overtimeBreak);
    },
    reviewMatches,
    sourceChangeBlocked,
    blocksClose(p) {
      const t = getState().activeShiftTimer,
        s = getState().shifts.find((s) => s.id === t?.shiftId);
      if (
        t &&
        s &&
        [
          ...shiftPeriods(s),
          localIso(new Date(t.startedAt)).slice(0, 7),
          ...(t.stoppedAt ? [localIso(new Date(t.stoppedAt)).slice(0, 7)] : []),
        ].includes(p)
      ) {
        error('Před uzavřením měsíce dokončete nebo zrušte měření směny.');
        return true;
      }
      return false;
    },
    goalWarning(p) {
      const g = goalStatus(getState(), p, getCalculation(p).overtime);
      return g?.excess ? `Osobní limit přesčasů překročen o ${g.excess} h.` : '';
    },
  };
}
