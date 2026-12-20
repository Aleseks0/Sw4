// Explains the difference between a payslip and the app's calculation. It works on
// the rows produced by comparePayslip(): { key, label, unit, estimate, actual, difference }.
// Differences up to the rounding tolerance are not a finding. Deductions and net pay
// follow from gross pay, so when gross pay differs they are shown as consequences, not causes.
export const TOLERANCE = { 'Kč': 1, h: 0.05, 'Kč/h': 0.05, 'Kč/den': 1 };
const CONSEQUENCES = new Set(['net', 'social', 'health', 'tax', 'taxable']);
const MONEY = new Set(['Kč']);

const HINTS = {
  gross: 'Rozdíl v hrubé mzdě plyne z položek níže. Začněte tou s největším rozdílem.',
  overtimeWages: 'Zkontrolujte hodiny přesčasu a to, zda je přesčas označený jako proplacený, ne jako náhradní volno.',
  overtimePremium: 'Zkontrolujte sazbu přesčasu (25 % nebo 50 %) a průměrný hodinový výdělek.',
  ot25: 'Počet hodin přesčasu se sazbou 25 % se liší. Zkontrolujte sazbu u směn s přesčasem.',
  ot50: 'Počet hodin přesčasu se sazbou 50 % se liší. Zkontrolujte sazbu u směn s přesčasem.',
  weekendPremium: 'Zkontrolujte hodiny o sobotách a nedělích a zadaný průměrný hodinový výdělek.',
  nightPremium: 'Zkontrolujte noční hodiny (22:00 až 06:00) a zda je zapnutý režim MP Praha se sazbou 20 %.',
  holidayPremium: 'Zkontrolujte, zda odpracovaný svátek odpovídá kalendáři, a režim MP Praha.',
  vacationPay: 'Náhrada za dovolenou závisí na měsíčním průměru z pásky. Zadejte ho.',
  doctorPay: 'Zkontrolujte hodiny lékaře a měsíční průměr z pásky.',
  recoveryPay: 'Zkontrolujte počet dnů regenerace a měsíční průměr z pásky.',
  sicknessPay: 'Náhrada za nemoc závisí na průměru pro nemoc z pásky. Zadejte ho.',
  averageHourly: 'Průměr pro dovolenou berte vždy z pásky. Výpočet pak vychází z něj.',
  sicknessAverage: 'Průměr pro nemoc berte z pásky. Výpočet pak vychází z něj.',
  personalPay: 'Osobní příplatek se krátí podle absence a zvyšuje s přesčasem. Zkontrolujte částku v nastavení.',
  riskPay: 'Rizikový příplatek se krátí podle absence. Zkontrolujte částku v nastavení.',
  bonus: 'Odměny zadejte v detailu výpočtu.',
  tariff: 'Zkontrolujte tarifní stupeň, třídu a praxi v nastavení.',
  paidTariff: 'Zkontrolujte tarif a úvazek v nastavení.',
  regularWorked: 'Zkontrolujte, zda jsou potvrzené všechny směny a správně označený přesčas.',
  vacation: 'Zkontrolujte hodiny dovolené v kalendáři.',
};
const CONSEQUENCE_NOTE = 'Následek rozdílu v hrubé mzdě.';

export function analyzePayslip(rows) {
  const compared = rows.filter((row) => row.actual !== null);
  const tolerance = (row) => TOLERANCE[row.unit] ?? 1;
  const entries = compared.map((row) => {
    let status;
    if (row.difference === null) status = 'noEstimate';
    else if (row.difference === 0) status = 'match';
    else if (Math.abs(row.difference) <= tolerance(row)) status = 'rounding';
    else status = 'difference';
    return { ...row, status, hint: '' };
  });
  const gross = entries.find((e) => e.key === 'gross'),
    grossOff = gross?.status === 'difference';
  for (const entry of entries) {
    if (entry.status !== 'difference') continue;
    if (grossOff && CONSEQUENCES.has(entry.key)) {
      entry.status = 'consequence';
      entry.hint = CONSEQUENCE_NOTE;
    } else entry.hint = HINTS[entry.key] || '';
  }
  const order = { difference: 0, consequence: 1, rounding: 2, noEstimate: 3, match: 4 };
  entries.sort(
    (a, b) =>
      order[a.status] - order[b.status] ||
      Math.abs(b.difference ?? 0) - Math.abs(a.difference ?? 0),
  );
  const count = (status) => entries.filter((e) => e.status === status).length,
    causes = entries.filter((e) => e.status === 'difference' && MONEY.has(e.unit) && e.key !== 'gross'),
    net = entries.find((e) => e.key === 'net');
  const summary = {
    compared: entries.length,
    matching: count('match') + count('rounding'),
    different: count('difference'),
    consequences: count('consequence'),
    noEstimate: count('noEstimate'),
  };
  return { entries, summary, headline: headline(entries, summary, causes, net) };
}

const crowns = (n) => `${Math.abs(n).toLocaleString('cs-CZ', { maximumFractionDigits: 2 })} Kč`;
function headline(entries, summary, causes, net) {
  if (!entries.length) return 'Zadejte částky z pásky, aby šlo porovnat. Nejlépe hrubý a čistý plat.';
  const verdict = [];
  if (net && net.difference !== null && net.status !== 'match' && net.status !== 'rounding')
    verdict.push(
      `Čistý plat na pásce je o ${crowns(net.difference)} ${net.difference > 0 ? 'vyšší' : 'nižší'} než výpočet.`,
    );
  if (!summary.different && !summary.consequences) {
    return summary.noEstimate === summary.compared
      ? 'K zadaným položkám aplikace nemá odhad, nelze je porovnat.'
      : `Páska odpovídá výpočtu (${summary.matching} z ${summary.compared} položek, drobné zaokrouhlení se toleruje).`;
  }
  const top = causes.slice(0, 3).map((e) => `${e.label.toLowerCase()} (${e.difference > 0 ? '+' : '−'}${crowns(e.difference)})`);
  if (top.length) verdict.push(`Největší rozdíly: ${top.join(', ')}.`);
  else if (!verdict.length) verdict.push(`Našel jsem ${summary.different + summary.consequences} rozdílných položek.`);
  return verdict.join(' ');
}
