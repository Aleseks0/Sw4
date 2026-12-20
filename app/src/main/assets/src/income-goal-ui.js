import { incomeGoal } from './income-goal.js?v=1.0.110';
import { calculatePeriod, shiftPeriods } from './periods.js?v=1.0.110';
const $ = (id) => document.getElementById(id);
const money = (value) =>
  Number(value).toLocaleString('cs-CZ', {
    style: 'currency',
    currency: 'CZK',
    maximumFractionDigits: 0,
  });
const hours = (value) => Number(value).toLocaleString('cs-CZ', { maximumFractionDigits: 1 });
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
export function setupIncomeGoal({ getState, getPeriod }) {
  const dialog = el('dialog');
  dialog.id = 'incomeGoalDialog';
  dialog.innerHTML =
    '<div class="dialog-body"><header><h2>Cílová čistá výplata</h2><button type="button" class="close" aria-label="Zavřít">×</button></header><p id="incomeGoalBaseline"></p><form id="incomeGoalForm" class="form-grid"><label>Měsíc<input type="month" name="period" required></label><label>Cílová čistá výplata (Kč)<input type="number" name="target" min="0" max="10000000" step="1" required></label><label>Příplatek za přesčas<select name="rate"><option value="both">Porovnat 25 a 50 %</option value="25">25 %</option><option value="50">50 %</option></select></label><label>Nejvýše simulovat (h)<input type="number" name="maxHours" min="0" max="64" step="0.5" value="32" required></label><button class="primary" type="submit">Spočítat potřebné hodiny</button></form><p id="incomeGoalStatus" role="status"></p><div id="incomeGoalResults"></div><p class="tariff-hint">Finanční simulace dalších proplacených přesčasů v běžný pracovní den, bez nočních, víkendových a svátečních příplatků. Používá nastavení, měsíční průměr a odměnu zvoleného měsíce. Výsledek je po půlhodinách a používá orientační výpočet daně a pojistného v aplikaci. Skutečná výplata se může lišit.</p><p class="tariff-hint">Výsledek nevytváří směny ani nepotvrzuje dostupnost nebo zákonný rozsah přesčasů. Skutečné termíny ověřte v nabídce Vhodný přesčas; limity a odpočinek se posuzují samostatně.</p></div>';
  document.body.append(dialog);
  dialog.querySelector('.close').onclick = () => dialog.close();
  const form = $('incomeGoalForm');
  function baseline() {
    const period = form.elements.period.value;
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(period)) return null;
    const state = getState(),
      entries = (state.shifts || []).filter((s) => shiftPeriods(s).includes(period));
    return calculatePeriod(state, period, entries);
  }
  function showBaseline() {
    const calculation = baseline();
    $('incomeGoalResults').replaceChildren();
    $('incomeGoalStatus').textContent = '';
    if (!calculation) {
      $('incomeGoalBaseline').textContent = 'Vyberte platný měsíc.';
      return;
    }
    const closed = Boolean(getState().closedMonths?.[form.elements.period.value]);
    $('incomeGoalBaseline').textContent =
      `${form.elements.period.value}: ${closed ? 'uzavřený výpočet' : 'aktuální odhad'} čisté výplaty ${money(calculation.net)}.`;
    form.querySelector('button[type=submit]').disabled = closed;
    if (closed)
      $('incomeGoalStatus').textContent = 'Měsíc je uzavřený. Pro simulaci vyberte otevřený měsíc.';
  }
  form.elements.period.onchange = showBaseline;
  form.addEventListener('input', (event) => {
    if (event.target === form.elements.period) return;
    $('incomeGoalResults').replaceChildren();
    $('incomeGoalStatus').textContent = '';
  });
  form.onsubmit = (event) => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    const output = $('incomeGoalResults');
    output.replaceChildren();
    try {
      const selected = form.elements.rate.value,
        result = incomeGoal(getState(), form.elements.period.value, {
          target: Number(form.elements.target.value),
          maxHours: Number(form.elements.maxHours.value),
          rates: selected === 'both' ? [25, 50] : [Number(selected)],
        });
      if (result.closed) {
        $('incomeGoalStatus').textContent =
          'Měsíc je uzavřený. Pro simulaci vyberte otevřený měsíc.';
        return;
      }
      for (const scenario of result.scenarios) {
        const card = el('section', '', 'planner-card');
        card.append(
          el('h3', `Příplatek ${scenario.rate} %`),
          el(
            'strong',
            scenario.reached
              ? scenario.hours === 0
                ? 'Cíl již dosahuje aktuální výpočet.'
                : `Přibližně ${hours(scenario.hours)} h dalších přesčasů`
              : `Cíl není dosažen ani při ${hours(scenario.hours)} h`,
          ),
          el(
            'p',
            `Odhad čisté výplaty: ${money(scenario.calculation.net)}. Nárůst proti současnému výpočtu: ${money(scenario.netDifference)}.`,
          ),
          el(
            'p',
            `Hrubá výplata: ${money(scenario.calculation.gross)}. Sazba ${scenario.rate} % je zvolená pro celý finanční scénář; skutečnou sazbu určí konkrétní plán.`,
            'tariff-hint',
          ),
        );
        output.append(card);
      }
      $('incomeGoalStatus').textContent = result.scenarios.every((s) => s.hours === 0)
        ? 'K dosažení cíle nejsou podle uloženého výpočtu potřeba další přesčasy.'
        : 'Evidence směn zůstala beze změny.';
    } catch (error) {
      $('incomeGoalStatus').textContent = error.message;
    }
  };
  return {
    open(period = getPeriod()) {
      form.elements.period.value = period;
      const calculation = baseline();
      form.elements.target.value = Math.max(0, Math.ceil((calculation?.net || 0) + 3000));
      showBaseline();
      dialog.showModal();
    },
  };
}
