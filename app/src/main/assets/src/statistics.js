import { annualSummary } from './insights.js?v=1.0.110';
import { MONTHS } from './data.js?v=1.0.110';

export const SHORT_MONTHS = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
const round = (n) => Math.round((Number(n) || 0) * 100) / 100;
const percent = (part, whole) => (whole > 0 ? Math.round((part / whole) * 1000) / 10 : 0);

// Figures for one year. Only months with entries take part in totals, shares and
// the average: a month without data is not a month with zero pay.
export function yearStatistics(state, year) {
  const months = annualSummary(state, year).map((row, index) => ({
    period: row.period,
    label: MONTHS[index][0].toUpperCase() + MONTHS[index].slice(1),
    short: SHORT_MONTHS[index],
    hasData: row.hasData,
    gross: row.gross,
    net: row.net,
    hours: row.hours,
    worked: row.worked,
    overtime: row.overtime,
    night: row.nightHours,
    weekend: row.weekendHours,
  }));
  const data = months.filter((m) => m.hasData),
    sum = (key) => round(data.reduce((n, m) => n + (Number(m[key]) || 0), 0)),
    totals = {
      gross: sum('gross'),
      net: sum('net'),
      hours: sum('hours'),
      worked: sum('worked'),
      overtime: sum('overtime'),
      night: sum('night'),
      weekend: sum('weekend'),
    };
  const byNet = [...data].sort((a, b) => a.net - b.net);
  return {
    year,
    months,
    monthsWithData: data.length,
    totals,
    averageNet: data.length ? Math.round(totals.net / data.length) : 0,
    shares: {
      night: percent(totals.night, totals.worked),
      weekend: percent(totals.weekend, totals.worked),
      overtime: percent(totals.overtime, totals.hours),
    },
    lowest: data.length > 1 ? byNet[0] : null,
    highest: data.length > 1 ? byNet.at(-1) : null,
  };
}
