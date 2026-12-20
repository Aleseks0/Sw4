// Charts for the statistics view. Plain SVG built with the DOM API (no innerHTML),
// one measure per chart, one hue per chart, a table view for every figure.
const NS = 'http://www.w3.org/2000/svg';
const svg = (name, attributes = {}, text) => {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
  if (text !== undefined) node.textContent = text;
  return node;
};
const html = (tag, text, className) => {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  if (className) node.className = className;
  return node;
};
const cs = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 1 });

// Rounded top corners only: bars sit on the baseline.
function barPath(x, y, width, height, radius) {
  const r = Math.min(radius, width / 2, height);
  return `M${x} ${y + height}V${y + r}Q${x} ${y} ${x + r} ${y}H${x + width - r}Q${x + width} ${y} ${x + width} ${y + r}V${y + height}Z`;
}

export function columnChart({ title, caption, months, value, label, tooltip, series, unit }) {
  const width = 360,
    height = 190,
    left = 4,
    right = 4,
    top = 18,
    bottom = 22,
    plotHeight = height - top - bottom,
    band = (width - left - right) / months.length,
    barWidth = Math.min(18, band - 6);
  const values = months.map((m) => (m.hasData ? Number(value(m)) || 0 : null)),
    present = values.filter((v) => v !== null),
    max = Math.max(1, ...present),
    average = present.length ? present.reduce((a, b) => a + b, 0) / present.length : null;
  const figure = html('figure', undefined, 'stats-chart'),
    chart = svg('svg', {
      viewBox: `0 0 ${width} ${height}`,
      class: `stats-svg ${series}`,
      role: 'img',
      'aria-label': `${title}. ${caption}`,
    });
  const baseline = top + plotHeight;
  chart.append(svg('line', { x1: left, x2: width - right, y1: baseline, y2: baseline, class: 'stats-axis' }));
  months.forEach((month, index) => {
    const x = left + index * band + (band - barWidth) / 2,
      centre = left + index * band + band / 2;
    chart.append(svg('text', { x: centre, y: height - 6, class: 'stats-tick', 'text-anchor': 'middle' }, month.short));
    const v = values[index];
    if (v === null) return;
    const h = Math.max(v > 0 ? 2 : 0, (v / max) * plotHeight),
      group = svg('g', { class: 'stats-bar', tabindex: 0, role: 'img', 'aria-label': tooltip(month) });
    group.append(svg('title', {}, tooltip(month)));
    // A wider invisible target keeps thin bars easy to hit.
    group.append(svg('rect', { x: centre - band / 2, y: top, width: band, height: plotHeight, class: 'stats-hit' }));
    if (h > 0) group.append(svg('path', { d: barPath(x, baseline - h, barWidth, h, 4), class: 'stats-mark' }));
    group.append(svg('text', { x: centre, y: baseline - h - 4, class: 'stats-value', 'text-anchor': 'middle' }, label(v)));
    chart.append(group);
  });
  if (average !== null && present.length > 1) {
    const y = baseline - (average / max) * plotHeight;
    chart.append(svg('line', { x1: left, x2: width - right, y1: y, y2: y, class: 'stats-reference' }));
  }
  const caption_ = html('figcaption', `${title} (${unit})`, 'stats-title');
  if (average !== null && present.length > 1)
    caption_.append(html('small', `čárkovaně: průměr ${label(average)}`, 'stats-reference-note'));
  figure.append(caption_, chart);
  if (!present.length) figure.append(html('p', 'Pro tento rok zatím nejsou žádné záznamy.', 'tariff-hint'));
  return figure;
}

export function shareBars(items) {
  const wrap = html('div', undefined, 'stats-shares');
  for (const item of items) {
    const row = html('div', undefined, 'stats-share'),
      track = html('div', undefined, 'stats-track'),
      fill = html('div', undefined, 'stats-fill');
    fill.style.width = `${Math.min(100, item.percent)}%`;
    track.append(fill);
    track.setAttribute('role', 'img');
    track.setAttribute('aria-label', `${item.name}: ${cs.format(item.percent)} %`);
    row.append(html('span', item.name, 'stats-share-name'), track, html('strong', `${cs.format(item.percent)} %`), html('small', item.detail));
    wrap.append(row);
  }
  return wrap;
}

export function statsTable(stats, money) {
  const details = html('details', undefined, 'stats-table'),
    table = html('table'),
    head = html('tr');
  details.append(html('summary', 'Zobrazit hodnoty v tabulce'));
  for (const name of ['Měsíc', 'Hodiny', 'Odpracováno', 'Přesčas', 'Noc', 'Víkend', 'Hrubá', 'Čistá'])
    head.append(html('th', name));
  table.append(head);
  for (const m of stats.months) {
    const row = html('tr');
    row.append(html('th', m.label));
    if (!m.hasData) {
      const cell = html('td', 'bez evidence');
      cell.colSpan = 7;
      row.append(cell);
    } else
      for (const text of [
        cs.format(m.hours),
        cs.format(m.worked),
        cs.format(m.overtime),
        cs.format(m.night),
        cs.format(m.weekend),
        money.format(m.gross),
        money.format(m.net),
      ])
        row.append(html('td', text));
    table.append(row);
  }
  details.append(html('div', undefined, 'stats-table-scroll'));
  details.lastChild.append(table);
  return details;
}

export function renderStatistics(root, stats, money) {
  const thousands = (n) => cs.format(Math.round(n / 100) / 10);
  root.replaceChildren();
  const summary = html('p', undefined, 'stats-summary');
  summary.textContent = stats.monthsWithData
    ? `Rok ${stats.year}: ${stats.monthsWithData} měsíců s evidencí, odhad čistého ${money.format(stats.totals.net)}, v průměru ${money.format(stats.averageNet)} měsíčně.`
    : `Rok ${stats.year}: zatím bez evidence.`;
  root.append(summary);
  if (stats.highest && stats.lowest && stats.highest.net !== stats.lowest.net)
    root.append(
      html(
        'p',
        `Nejvyšší čistý příjem: ${stats.highest.label.toLowerCase()} (${money.format(stats.highest.net)}), nejnižší: ${stats.lowest.label.toLowerCase()} (${money.format(stats.lowest.net)}).`,
        'tariff-hint',
      ),
    );
  root.append(
    columnChart({
      title: 'Odhad čistého příjmu',
      unit: 'tis. Kč',
      caption: `Po měsících roku ${stats.year}, průměr ${money.format(stats.averageNet)}.`,
      months: stats.months,
      value: (m) => m.net,
      label: thousands,
      tooltip: (m) => `${m.label}: čistý příjem ${money.format(m.net)}, hrubý ${money.format(m.gross)}`,
      series: 'series-1',
    }),
    columnChart({
      title: 'Přesčasy',
      unit: 'h',
      caption: `Hodiny přesčasu po měsících roku ${stats.year}.`,
      months: stats.months,
      value: (m) => m.overtime,
      label: (v) => cs.format(v),
      tooltip: (m) => `${m.label}: přesčas ${cs.format(m.overtime)} h z ${cs.format(m.hours)} h`,
      series: 'series-2',
    }),
  );
  root.append(html('h3', 'Příplatkové hodiny'));
  root.append(
    shareBars([
      { name: 'Noc', percent: stats.shares.night, detail: `${cs.format(stats.totals.night)} h z ${cs.format(stats.totals.worked)} odpracovaných` },
      { name: 'Víkend', percent: stats.shares.weekend, detail: `${cs.format(stats.totals.weekend)} h z ${cs.format(stats.totals.worked)} odpracovaných` },
      { name: 'Přesčas', percent: stats.shares.overtime, detail: `${cs.format(stats.totals.overtime)} h z ${cs.format(stats.totals.hours)} h celkem` },
    ]),
    html('p', 'Noc a víkend se mohou překrývat, proto se podíly nesčítají.', 'tariff-hint'),
    statsTable(stats, money),
  );
}
