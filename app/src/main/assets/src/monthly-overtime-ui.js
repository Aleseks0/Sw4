import {
  recommendOvertimeMonth,
  overtimeRecommendationSignature,
  recheckOvertimeOffer,
} from './monthly-overtime.js?v=1.0.110';
const el = (tag, text, cls) => {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  if (cls) n.className = cls;
  return n;
};
const fmt = (n) => Number(n).toLocaleString('cs-CZ', { maximumFractionDigits: 2 });
export function mountMonthlyOvertime(root, { getState, getPeriod, onSelect }) {
  root.innerHTML =
    '<p>Najděte vhodné přesčasy v celém měsíci. Každý čas je samostatná možnost; přidáním jedné se mohou ostatní změnit. Používá se původní plán i skutečnost, odpočinek a osobní dostupnost.</p><form id="suggestOvertimeForm" class="form-grid"><label>Měsíc<input name="period" type="month" required></label><label>Započtená délka přesčasu (h)<input name="hours" type="number" min="0.25" max="12" step="0.25" value="4" required></label><button class="primary" type="submit">Najít přesčasy za celý měsíc</button><button class="outline" type="button" id="stopMonthOvertime" hidden>Zastavit hledání</button></form><p id="suggestOvertimeStatus" role="status" aria-live="polite"></p><progress id="monthOvertimeProgress" max="31" value="0" hidden style="width:100%"></progress><div id="suggestOvertimeResults"></div><p class="tariff-hint">Hledají se pouze denní od 6:30 a noční od 18:30, s nulovou přestávkou. Před uložením lze přestávku upravit; změněný průběh se znovu zkontroluje. Nevyplněný plán může výsledek změnit. Nabídka není schválením zaměstnavatele ani úplným ověřením zákonných podmínek.</p>';
  const $ = (id) => root.querySelector('#' + id),
    form = $('suggestOvertimeForm'),
    output = $('suggestOvertimeResults'),
    message = $('suggestOvertimeStatus'),
    progress = $('monthOvertimeProgress'),
    cancel = $('stopMonthOvertime'),
    submit = form.querySelector('button[type=submit]');
  form.elements.period.value = getPeriod();
  let controller = null,
    job = 0;
  function stop() {
    job++;
    controller?.abort();
    controller = null;
    submit.disabled = false;
    cancel.hidden = true;
    progress.hidden = true;
  }
  cancel.onclick = () => {
    stop();
    message.textContent = 'Vyhledávání zastaveno. Pro výběr spusťte nové hledání.';
    output.replaceChildren();
  };
  form.addEventListener('input', () => {
    stop();
    output.replaceChildren();
    message.textContent = 'Parametry se změnily. Spusťte nové hledání.';
  });
  function choose(offer, signature) {
    try {
      if (overtimeRecommendationSignature(getState()) !== signature)
        throw Error('Evidence nebo osobní dostupnost se změnila. Vyhledejte možnosti znovu.');
      const checked = recheckOvertimeOffer(getState(), offer);
      stop();
      onSelect(checked);
    } catch (error) {
      message.textContent = error.message;
      output.replaceChildren();
    }
  }
  function render(result) {
    output.replaceChildren();
    for (const day of result.days) {
      const card = el('section', '', 'planner-card'),
        heading = el(
          'strong',
          new Date(day.date + 'T12:00:00').toLocaleDateString('cs-CZ', {
            weekday: 'short',
            day: 'numeric',
            month: 'numeric',
            year: 'numeric',
          }),
        );
      card.append(heading);
      const description = el(
        'p',
        day.groups
          .map(
            (group) =>
              `${group.from}${group.to !== group.from ? '–' + group.to : ''} · ${group.rate} %`,
          )
          .join(' / '),
      );
      description.style.overflowWrap = 'anywhere';
      card.append(description);
      const details = el('details', '', 'editor-advanced'),
        summary = el('summary', 'Vybrat začátek · ' + day.offers.length + ' možností');
      details.append(summary);
      let built = false;
      details.ontoggle = () => {
        if (!details.open || built) return;
        built = true;
        const options = el('div', '', 'planner-results');
        for (const offer of day.offers) {
          const button = el(
            'button',
            `${offer.draft.type === 'night' ? 'Noční' : 'Denní'} ${offer.draft.start} · ${fmt(offer.draft.length)} h · ${offer.rate} %`,
            'outline',
          );
          button.type = 'button';
          button.onclick = () => choose(offer, result.signature);
          options.append(button);
        }
        details.append(options);
      };
      card.append(details);
      output.append(card);
    }
  }
  form.onsubmit = async (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    stop();
    const token = job;
    controller = new AbortController();
    const signal = controller.signal;
    submit.disabled = true;
    cancel.hidden = false;
    progress.hidden = false;
    progress.value = 0;
    output.replaceChildren();
    message.textContent = 'Kontroluji celý měsíc…';
    try {
      const result = await recommendOvertimeMonth(
        getState(),
        form.elements.period.value,
        Number(form.elements.hours.value),
        {
          signal,
          onProgress: ({ completed, total, availableDays }) => {
            if (token !== job) return;
            progress.max = total;
            progress.value = completed;
            message.textContent = `Zkontrolováno ${completed} z ${total} dnů · vhodné časy zatím v ${availableDays} dnech.`;
          },
        },
      );
      if (token !== job || !root.isConnected) return;
      if (result.signature !== overtimeRecommendationSignature(getState()))
        throw Error('Evidence nebo dostupnost se během hledání změnila. Spusťte je znovu.');
      render(result);
      message.textContent = result.days.length
        ? `Vhodné časy v ${result.days.length} dnech · ${result.offerCount} samostatných možností. Rozmezí uvádí možné začátky, nikoli délku směny.`
        : 'Pro zvolenou délku nebyl v měsíci nalezen vhodný čas. Zkuste kratší přesčas nebo jiný měsíc.';
    } catch (error) {
      if (token === job && error.name !== 'AbortError') message.textContent = error.message;
    } finally {
      if (token === job) {
        controller = null;
        submit.disabled = false;
        cancel.hidden = true;
        progress.hidden = true;
      }
    }
  };
  return { stop };
}
