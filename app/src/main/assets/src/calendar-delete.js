import { prepareMonthDeletion } from './data-actions.js?v=1.0.110';
export function setupCalendarDelete({ getState, getPeriod, save }) {
  const d = document.createElement('dialog');
  d.id = 'calendarDeleteDialog';
  d.innerHTML =
    '<div class="dialog-body"><header><h2>Smazat směny?</h2><button type="button" class="close">×</button></header><p id="calendarDeleteDescription"></p><p id="calendarDeleteStatus" role="status"></p><footer><button type="button" class="outline" id="cancelCalendarDelete">Ponechat</button><button type="button" class="danger" id="confirmCalendarDelete">Smazat</button></footer></div>';
  document.body.append(d);
  d.querySelector('.close').onclick = () => d.close();
  document.getElementById('cancelCalendarDelete').onclick = () => d.close();
  let pending;
  function open(ids, month) {
    const s = getState(),
      result = month ? prepareMonthDeletion(s, [month]) : null;
    const selected = result
      ? s.shifts.filter((x) => !result.remaining.includes(x)).map((x) => x.id)
      : ids;
    pending = { ids: selected, month, signature: JSON.stringify(s.shifts) };
    document.getElementById('calendarDeleteDescription').textContent = month
      ? `Smazat všechny směny měsíce ${month}? Počet záznamů: ${selected.length}.${result.adjacentNights ? ' Noční směny zasahují také do sousedního měsíce.' : ''} Automatické doplnění tohoto měsíce bude vypnuté.`
      : `Smazat vybranou směnu? Automatické doplnění ji neobnoví.`;
    document.getElementById('calendarDeleteStatus').textContent = '';
    d.showModal();
  }
  document.getElementById('confirmCalendarDelete').onclick = () => {
    try {
      if (JSON.stringify(getState().shifts) !== pending.signature)
        throw Error('Evidence se změnila. Otevřete potvrzení znovu.');
      if (save(pending.ids, pending.month) !== false) d.close();
    } catch (e) {
      document.getElementById('calendarDeleteStatus').textContent = e.message;
    }
  };
  const b = document.createElement('button');
  b.type = 'button';
  b.className = 'danger';
  b.id = 'deleteCalendarMonth';
  b.textContent = 'Smazat směny celého měsíce';
  b.onclick = () => open([], getPeriod());
  document.getElementById('calendarActionItems').append(b);
  return { openShift: (id) => open([id]) };
}
