// Small SVG line chart for lift and body-weight history.
import { html, raw } from '../core/dom.js';
import { parseYmd, historyDate } from '../core/dates.js';

/** points: [{ date: 'YYYY-MM-DD', w: number }], oldest first. */
export function lineChart(points, { unit = 'kg', label = 'History', summaryInHeader = false, trend = null, analytics = false } = {}) {
  if (!points.length) return '';
  const W = 320, H = 132, R = 14, T = 16, B = 24;
  const ws = points.map((p) => p.w);
  // An optional trend line ([{ date, w }], same dates span) shares the axis.
  const scale = trend?.length ? [...ws, ...trend.map((p) => p.w)] : ws;
  let min = Math.min(...scale), max = Math.max(...scale);
  const flat = min === max;
  if (flat) { min -= 2; max += 2; }
  const pad = analytics && flat ? 0 : (max - min) * 0.2;
  min = Math.max(0, min - pad); max += pad;
  if (analytics) {
    const step = unit === 'reps' || unit === 's' || max - min >= 10 ? 1 : max - min < 1 ? .01 : .1;
    min = Math.floor(min / step) * step;
    max = min + Math.ceil((max - min) / (2 * step)) * 2 * step;
  }
  const labelWidth = Math.max(...[min, (min + max) / 2, max].map(v => String(+v.toFixed(2)).length));
  const L = analytics ? Math.max(38, labelWidth * 9 + 6) : 40;
  const ts = points.map((p) => parseYmd(p.date).getTime());
  const t0 = ts[0], span = (ts[ts.length - 1] - t0) || 1;
  const X = (t) => (points.length === 1 ? L + (W - L - R) / 2 : L + ((t - t0) / span) * (W - L - R));
  const Y = (w) => T + (1 - (w - min) / (max - min)) * (H - T - B);
  const f = (n) => n.toFixed(1);
  let grid = '';
  for (let i = 0; i < 3; i++) {
    const v = min + ((max - min) * i) / 2, y = Y(v);
    const tick = analytics ? +v.toFixed(2) : unit === 'score' ? Math.round(v) : Math.round(v * 10) / 10;
    grid += `<line class="g-grid" x1="${L}" x2="${W - R}" y1="${f(y)}" y2="${f(y)}"/><text class="g-tick" x="${L - 6}" y="${f(y + 3)}" text-anchor="end">${tick}</text>`;
  }
  const line = points.map((p, i) => f(X(ts[i])) + ',' + f(Y(p.w))).join(' ');
  const area = `${f(X(ts[0]))},${H - B} ${line} ${f(X(ts[ts.length - 1]))},${H - B}`;
  const trendLine = trend?.length > 1 ? `<polyline class="g-trend" points="${trend.map((p) => f(X(parseYmd(p.date).getTime())) + ',' + f(Y(p.w))).join(' ')}"/>` : '';
  const dots = points.map((p, i) => {
    const x = f(X(ts[i])), y = f(Y(p.w));
    const reps = analytics && Number.isSafeInteger(p.reps) ? p.reps : '';
    const tab = !analytics || i === points.length - 1 ? 0 : -1;
    return `<circle class="g-hit" cx="${x}" cy="${y}" r="12" data-chart-point data-date="${p.date}" data-value="${p.w}" data-unit="${unit}" data-reps="${reps}" tabindex="${tab}" role="button" aria-pressed="${i === points.length - 1}" aria-label="${historyDate(p.date)}: ${p.w} ${unit}${reps ? ' × ' + reps : ''}"/><circle class="g-dot" cx="${x}" cy="${y}" r="2.6"/>`;
  }).join('');
  const last = points.length - 1, sx = X(ts[last]), sy = Y(ws[last]);
  const guide = analytics ? `<path class="g-guide" d="M0 ${T}V${H - B}" transform="translate(${f(sx)} 0)"/>` : '';
  const selection = `<g data-chart-selection aria-hidden="true">${guide}<circle class="g-selected" cx="${f(sx)}" cy="${f(sy)}" r="4"/></g>`;
  const labels = `<text class="g-tick" x="${L}" y="${H - 6}">${historyDate(points[0].date)}</text>` +
    (points.length > 1 ? `<text class="g-tick" x="${W - R}" y="${H - 6}" text-anchor="end">${historyDate(points[last].date)}</text>` : '');
  return html`<div class="chart-wrap"><output class="${summaryInHeader ? 'sr-only' : 'chart-selection'}" data-chart-selection-output aria-live="polite">${historyDate(points[last].date)} · ${ws[last]} ${unit}</output><svg class="chart" viewBox="0 0 ${W} ${H}" role="group" aria-label="${label}">${raw(grid)}<polygon class="g-area" points="${area}"/><polyline class="g-line" points="${line}"/>${raw(trendLine + dots + selection + labels)}</svg></div>`;
}
