import { streakBadge } from './streak.js';
import { progressPanel, initProgress, loadProgress } from './progress.js';
import { account, refreshCalendarData } from '../cloud/sync.js';
import { listen } from '../core/store.js';
import { currentPage, go, switchSectionTab } from '../core/router.js';
// Stats: totals, body weight and per-exercise progress.
import { $, html, render, on, toast } from '../core/dom.js';
import { ymd, fmtShort, fmtDuration, MONTHS_SHORT } from '../core/dates.js';
import { state, setWeight, deleteWeight, streaks } from '../state.js';
import { totals } from '../domain/logs.js';
import { strengthStats, rankSetupKey } from '../domain/ranks.js';
import { paintStrength, yourRankPanel, openRankCalculator, exerciseRankingList, openStrengthLift, showRankInfo, showHiddenStatsExercises, revealMuscleCard } from './strength.js';
import { weightTrend } from '../domain/weights.js';
import { weeklyVolume, monthComparison, personalRecords, e1rmHistory, weightAverage } from '../domain/stats-insights.js';
import { exerciseDisplayName } from '../domain/exercises.js';
import { lineChart } from './graph.js';
import { icons } from './icons.js';
import { calendarPanel, paintCalendar } from './calendar.js';

const MIN_KG = 20, MAX_KG = 350;
let statsTab = 'rank', statsOwner;
let showEntries = false;
let liftQuery = '';
let volumeMode = 'sets', e1rmLift = '', showAllPrs = false, showAllRankUps = false;
let rankCache;
for (const event of ['gym:logs-updated','gym:plan-updated','gym:account']) listen(event,()=>{rankCache=null;});
const statsData = () => {
  const key=[state.logs,state.workouts,state.schedule,ymd(),account.user?.id,state.settings.hiddenStatsExercises];
  if (!rankCache || !key.every((value,i)=>value===rankCache.key[i])) rankCache={key,value:strengthStats(state.logs,[],state.workouts,key[3],state.schedule,state.settings.hiddenStatsExercises||[])};
  return rankCache.value;
};

function tiles() {
  const t = totals(state.logs, ymd().slice(0, 7));
  const { current: st, best } = streaks();
  const tile = (value, label) => html`<div class="tile"><b>${value}</b><span>${label}</span></div>`;
  return html`<div class="tiles">${tile(t.workouts, 'Workouts')}${tile(t.month, 'This month')}${tile(t.seconds ? fmtDuration(t.seconds) : '–', 'Total time')}${tile(st + (best > st ? ' / ' + best : ''), best > st ? 'Streak / best' : 'Streak')}</div>`;
}

function weightCard() {
  const list = state.weights;
  const trend = weightTrend(list);
  const points = list.slice(-60).map((x) => ({ date: x.date, w: x.weight }));
  return html`<section class="card" id="weightCard">
    <header class="card-head"><h2>Body weight</h2>
      ${trend ? html`<div class="big-num"><span data-chart-value>${trend.latest.weight}</span><small> kg</small><span class="chart-current-date" data-chart-date>${fmtShort(trend.latest.date)}</span>${trend.change ? html`<span class="delta">${trend.change > 0 ? '+' : ''}${trend.change} kg / 30 d</span>` : ''}</div>` : ''}</header>
    ${points.length > 1 ? weightChart(list, points) : ''}
    <form class="input-row" id="weightForm">
      <label class="sr-only" for="weightInput">Body weight in kg</label>
      <input class="input" id="weightInput" type="number" inputmode="decimal" step="0.1" min="${MIN_KG}" max="${MAX_KG}" placeholder="Today’s weight in kg">
      <button class="btn btn-primary" type="submit">Log</button>
    </form>
    ${list.length ? html`
      <button type="button" class="link-btn" data-toggle-entries aria-expanded="${showEntries ? 'true' : 'false'}">${showEntries ? 'Hide entries' : 'Show all ' + list.length + ' entries'}</button>
      ${showEntries ? html`<ol class="entries">${[...list].reverse().map((x) => html`<li data-key="w-${x.date}"><span>${fmtShort(x.date)}</span><b>${x.weight} kg</b><button type="button" class="icon-btn sm" data-del-weight="${x.date}" aria-label="Delete weigh-in from ${fmtShort(x.date)}">${icons.x}</button></li>`)}</ol>` : ''}`
      : html`<p class="muted small">Log your weight now and then to see the trend.</p>`}
  </section>`;
}

// Daily entries plus a trailing 7-day average once there are enough points to smooth.
function weightChart(list, points) {
  const average = list.length >= 3 ? weightAverage(list).slice(-points.length) : null;
  return html`${lineChart(points, { label: 'Body weight over time', summaryInHeader: true, trend: average })}
    ${average ? html`<p class="chart-legend" data-weight-average><span class="legend-key legend-daily" aria-hidden="true"></span>Entries<span class="legend-key legend-trend" aria-hidden="true"></span>7-day average <b>${average.at(-1).w} kg</b></p>` : ''}`;
}

const fmtVolume = kg => kg >= 10000 ? (Math.round(kg / 100) / 10).toLocaleString() + ' t' : Math.round(kg).toLocaleString() + ' kg';
const signed = (diff, format) => (diff > 0 ? '+' : diff < 0 ? '−' : '±') + format(Math.abs(diff));

function monthCard() {
  const { current, previous } = monthComparison(state.logs, ymd());
  const month = key => MONTHS_SHORT[Number(key.slice(5, 7)) - 1];
  const row = (label, field, format) => {
    const diff = current[field] - previous[field];
    return html`<div class="month-compare-row" data-month-metric="${field}"><span>${label}</span><b>${format(current[field])}</b><b>${format(previous[field])}</b><small class="${diff > 0 ? 'month-up' : diff < 0 ? 'month-down' : ''}">${signed(diff, format)}</small></div>`;
  };
  const count = value => String(value);
  return html`<section class="card month-compare" id="monthCard"><header class="strength-section-head"><h2>This month vs last month</h2></header>
    <div class="month-compare-grid">
      <div class="month-compare-row month-compare-head"><span></span><span>${month(current.month)}<small> so far</small></span><span>${month(previous.month)}</span><span>Change</span></div>
      ${row('Workouts', 'workouts', count)}${row('Working sets', 'sets', count)}${row('Volume', 'volume', fmtVolume)}
    </div></section>`;
}

function volumeBars(weeks, field) {
  const W = 320, H = 140, L = 36, R = 6, T = 12, B = 22, slot = (W - L - R) / weeks.length, barW = slot * 0.62;
  const values = weeks.map(week => week[field]);
  const top = Math.max(...values, field === 'sets' ? 4 : 1000);
  const step = 10 ** Math.floor(Math.log10(top / 2)), max = Math.ceil(top / 2 / step) * step * 2;
  const Y = value => T + (1 - value / max) * (H - T - B);
  const tick = value => field === 'sets' ? String(value) : value >= 1000 ? (value / 1000).toLocaleString() + 't' : String(value);
  const unit = field === 'sets' ? 'working sets' : 'kg volume';
  const grid = [0, max / 2, max].map(value => html`<line class="g-grid" x1="${L}" x2="${W - R}" y1="${Y(value).toFixed(1)}" y2="${Y(value).toFixed(1)}"/><text class="g-tick" x="${L - 6}" y="${(Y(value) + 3).toFixed(1)}" text-anchor="end">${tick(value)}</text>`);
  const last = weeks.length - 1;
  const bars = weeks.map((week, i) => {
    const x = L + slot * i + (slot - barW) / 2, y = Y(week[field]), label = (i === last ? 'This week' : 'Week of ' + fmtShort(week.start)) + ': ' + week[field].toLocaleString() + ' ' + unit;
    return week[field] ? html`<rect class="g-bar ${i === last ? 'current' : ''}" x="${x.toFixed(1)}" y="${y.toFixed(1)}" width="${barW.toFixed(1)}" height="${(H - B - y).toFixed(1)}" rx="3"><title>${label}</title></rect>` : '';
  });
  const labels = weeks.map((week, i) => i === last ? html`<text class="g-tick" x="${W - R}" y="${H - 6}" text-anchor="end">Now</text>` : i % 4 === 0 ? html`<text class="g-tick" x="${(L + slot * i + slot / 2).toFixed(1)}" y="${H - 6}" text-anchor="middle">${fmtShort(week.start)}</text>` : '');
  return html`<svg class="chart volume-chart" viewBox="0 0 ${W} ${H}" role="img" aria-label="${field === 'sets' ? 'Working sets' : 'Volume'} per week for the last ${weeks.length} weeks">${grid}${bars}${labels}</svg>`;
}

function volumeCard() {
  const weeks = weeklyVolume(state.logs, ymd(), 12), field = volumeMode === 'volume' ? 'volume' : 'sets';
  const format = field === 'sets' ? value => value.toLocaleString() + ' sets' : fmtVolume;
  const past = weeks.slice(0, -1), average = past.reduce((sum, week) => sum + week[field], 0) / past.length;
  const modes = [['sets', 'Sets'], ['volume', 'Tonnage']];
  return html`<section class="card volume-card" id="volumeCard"><header class="strength-section-head"><h2>Weekly volume</h2><div class="segmented small volume-mode" role="tablist" aria-label="Volume measure">${modes.map(([id, label]) => html`<button type="button" role="tab" data-volume-mode="${id}" aria-selected="${field === id ? 'true' : 'false'}" aria-controls="volumeCard">${label}</button>`)}</div></header>
    ${weeks.some(week => week.workouts) ? html`<div class="volume-summary"><div><b data-volume-this-week>${format(weeks.at(-1)[field])}</b><span>This week</span></div><div><b>${format(Math.round(average))}</b><span>Average of the 11 weeks before</span></div></div>${volumeBars(weeks, field)}<p class="muted small">${field === 'sets' ? 'Completed working sets, Monday to Sunday.' : 'Weight × reps of completed working sets, Monday to Sunday.'} Warm-ups and timed sets are left out.</p>`
      : html`<p class="muted small">Log workouts to see your sets and tonnage per week.</p>`}
  </section>`;
}

const recordLoad = record => record.w + (record.perSide ? ' kg/side' : ' kg') + ' × ' + record.r;
const PRS_SHOWN = 8;

function e1rmCard(records) {
  const choices = [...records].sort((a, b) => b.sets - a.sets || a.name.localeCompare(b.name));
  if (!choices.length) return html`<section class="card" id="e1rmCard"><header class="strength-section-head"><h2>Estimated 1RM</h2></header><p class="muted small">Log a completed set with weight and reps to chart your estimated one-rep max.</p></section>`;
  const chosen = choices.find(record => record.name === e1rmLift) || choices[0];
  const points = e1rmHistory(state.logs, chosen.name).slice(-60), latest = points.at(-1);
  return html`<section class="card" id="e1rmCard"><header class="card-head"><h2>Estimated 1RM</h2>
      <div class="big-num"><span data-chart-value>${latest.w}</span><small> kg</small><span class="chart-current-date" data-chart-date>${fmtShort(latest.date)}</span><span class="delta">Best ${chosen.e1rm} kg</span></div></header>
    <label class="field e1rm-pick"><span class="sr-only">Exercise</span><select class="input" id="e1rmPick" data-e1rm-pick>${choices.map(record => html`<option value="${record.name}" ${record === chosen ? 'selected' : ''}>${exerciseDisplayName(record.name)}</option>`)}</select></label>
    ${points.length > 1 ? lineChart(points, { label: exerciseDisplayName(chosen.name) + ' estimated 1RM', summaryInHeader: true }) : html`<p class="muted small">Log this exercise on another day to see a trend.</p>`}
    <p class="muted small">Epley estimate from your best completed set each day: weight × (1 + reps ÷ 30).</p>
  </section>`;
}

function recordsCard(records) {
  const shown = showAllPrs ? records : records.slice(0, PRS_SHOWN);
  return html`<section class="card records-card" id="recordsCard"><header class="strength-section-head"><h2>Personal records</h2><small>${records.length}</small></header>
    ${records.length ? html`<ol class="record-list">${shown.map(record => html`<li><button type="button" data-e1rm-show="${record.name}" aria-label="${exerciseDisplayName(record.name)}: ${recordLoad(record)} on ${fmtShort(record.date)}. Show estimated 1RM chart"><span><b>${exerciseDisplayName(record.name)}</b><small>${recordLoad(record)} · <time datetime="${record.date}">${fmtShort(record.date)}${record.date.slice(0, 4) === ymd().slice(0, 4) ? '' : ' ' + record.date.slice(0, 4)}</time></small></span><span class="record-e1rm"><b>${record.e1rm}</b><small>kg e1RM</small></span></button></li>`)}</ol>
      ${records.length > PRS_SHOWN ? html`<button type="button" class="link-btn" data-prs-all aria-expanded="${showAllPrs ? 'true' : 'false'}">${showAllPrs ? 'Show fewer' : 'Show all ' + records.length}</button>` : ''}`
      : html`<p class="muted small">Your best set for each exercise appears here.</p>`}
  </section>`;
}

function analyticsPanel(stats) {
  const records = personalRecords(state.logs, state.settings.hiddenStatsExercises || []);
  return html`${tiles()}${monthCard()}${volumeCard()}${weightCard()}${e1rmCard(records)}${recordsCard(records)}
    <section class="strength-exercises"><header class="strength-section-head"><h2>Your exercises</h2><div class="stats-exercise-tools">${state.settings.hiddenStatsExercises?.length?html`<button type="button" class="btn btn-soft stats-hidden-button" data-hidden-stats aria-label="Hidden exercises (${state.settings.hiddenStatsExercises.length})"><span>Hidden</span><span class="stats-hidden-count">${state.settings.hiddenStatsExercises.length}</span></button>`:''}<small>${stats.exercises.length}</small></div></header><label class="sr-only" for="strengthSearch">Search your exercises</label><input class="input" id="strengthSearch" type="search" placeholder="Search exercises" value="${liftQuery}" autocomplete="off"><div id="strengthExerciseResults">${exerciseRankingList(stats, liftQuery)}</div></section>`;
}

function statsPanel(tab) {
  if (tab === 'progress') return progressPanel();
  if (tab === 'calendar') return calendarPanel();
  const stats = statsData();
  if (tab === 'analytics') return analyticsPanel(stats);
  return yourRankPanel(stats, { workouts: totals(state.logs, '').workouts, allRankUps: showAllRankUps });
}

function renderIntermediateStats(button) {
  const panel = document.createElement('div');
  panel.dataset.statsPanel = button.dataset.statsTab;
  render(panel, statsPanel(panel.dataset.statsPanel));
  if (panel.dataset.statsPanel === 'calendar') paintCalendar(panel);
  else paintStrength(panel, { animate: false });
  return panel;
}

export function renderStats() {
  // An ownership question in another window must not remove a focused field.
  // Reset account-specific views only once that sign-in is confirmed (or on logout).
  if (statsOwner !== account.user?.id && !(account.user && !account.ready)) { statsOwner = account.user?.id; statsTab = 'rank'; liftQuery = ''; e1rmLift = ''; showAllPrs = false; showAllRankUps = false; }
  const tabs = [['rank', 'Your rank'], ['calendar', 'Calendar'], ['analytics', 'Analytics'], ['progress', 'Progress']];
  render($('page-stats'), html`<header class="top"><h1>Stats</h1><div class="top-actions">${streakBadge()}<button type="button" class="icon-btn" data-open-settings aria-label="Settings">${icons.settings}</button></div></header>
    <div class="section-tabs app-section-tabs stats-tabs" role="tablist" aria-label="Stats sections">${tabs.map(([id, label]) => html`<button type="button" role="tab" data-stats-tab="${id}" id="stats-tab-${id}" aria-controls="stats-panel" aria-selected="${statsTab === id ? 'true' : 'false'}" tabindex="${statsTab === id ? '0' : '-1'}">${label}</button>`)}</div>
    <div id="stats-panel" data-key="stats-${statsTab}" data-stats-panel="${statsTab}" role="tabpanel" aria-labelledby="stats-tab-${statsTab}">${statsPanel(statsTab)}</div>`);
  if (statsTab === 'calendar') paintCalendar($('page-stats'));
  else paintStrength($('page-stats'));
}

export function openStatsCalendar() {
  if (currentPage() !== 'stats') go('stats');
  statsTab = 'calendar';
  renderStats();
  refreshCalendarData();
  window.scrollTo(0, 0);
}

export function isStatsCalendar() {
  return currentPage() === 'stats' && statsTab === 'calendar';
}

export function initStats() {
  const page = $('page-stats');
  let scrollIdle;
  window.addEventListener('scroll', () => {
    if (currentPage() !== 'stats') return;
    if (!scrollIdle) page.classList.add('stats-scrolling');
    clearTimeout(scrollIdle);
    scrollIdle = setTimeout(() => {
      scrollIdle = undefined;
      page.classList.remove('stats-scrolling');
    }, 150);
  }, { passive: true });
  initProgress(page);
  on(page, 'click', '[data-open-calculator]', openRankCalculator);
  on(page, 'click', '[data-rank-info]', () => showRankInfo(statsData().overall));
  on(page, 'click', '[data-muscle]', (event, button) => revealMuscleCard(page, button.dataset.muscle));
  on(page, 'keydown', '[data-muscle]', (event, button) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); button.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
  on(page,'click','[data-hidden-stats]',showHiddenStatsExercises);
  on(page, 'click', '[data-volume-mode]', (event, button) => { volumeMode = button.dataset.volumeMode; renderStats(); });
  on(page, 'change', '[data-e1rm-pick]', (event, select) => { e1rmLift = select.value; renderStats(); });
  on(page, 'click', '[data-e1rm-show]', (event, button) => {
    e1rmLift = button.dataset.e1rmShow; renderStats();
    $('e1rmCard')?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
  });
  on(page, 'click', '[data-prs-all]', () => { showAllPrs = !showAllPrs; renderStats(); });
  on(page, 'click', '[data-rank-ups-all]', () => { showAllRankUps = !showAllRankUps; renderStats(); });
  on(page, 'click', '[data-strength-lift]', (event, button) => {
    const lift = statsData().exercises.find(entry => rankSetupKey(entry) === button.dataset.strengthKey);
    if (lift) openStrengthLift(lift);
  });
  on(page, 'input', '#strengthSearch', (event, input) => { liftQuery = input.value; render($('strengthExerciseResults'), exerciseRankingList(statsData(), liftQuery)); paintStrength($('strengthExerciseResults')); });
  on(page, 'click', '[data-stats-tab]', (event, button) => {
    if (button.dataset.statsTab === 'calendar') window.scrollTo(0, 0);
    switchSectionTab(button, () => { statsTab = button.dataset.statsTab; renderStats(); }, 'stats-panel', renderIntermediateStats);
    onStatsShown();
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && isStatsCalendar()) refreshCalendarData();
  });
  listen('gym:account', () => { if (currentPage() === 'stats') renderStats(); });
  const selectPoint = (point) => {
    const svg = point.closest('svg');
    const selection = svg?.querySelector('[data-chart-selection]');
    const circle = selection?.querySelector('.g-selected');
    if (!svg || !circle) return;
    const cx = Number(point.getAttribute('cx')), cy = Number(point.getAttribute('cy'));
    circle.setAttribute('cx', String(cx)); circle.setAttribute('cy', String(cy));
    svg.querySelectorAll('[data-chart-point]').forEach((p) => p.setAttribute('aria-pressed', p === point ? 'true' : 'false'));
    const card = svg.closest('.card');
    const value = card?.querySelector('[data-chart-value]');
    const date = card?.querySelector('[data-chart-date]');
    if (value) value.textContent = Number(point.dataset.value).toLocaleString();
    if (date) date.textContent = fmtShort(point.dataset.date);
    const output = svg.closest('.chart-wrap')?.querySelector('[data-chart-selection-output]');
    if (output) output.textContent = `${fmtShort(point.dataset.date)} · ${Number(point.dataset.value).toLocaleString()} ${point.dataset.unit}`;
  };
  on(document, 'click', '[data-chart-point]', (e, point) => selectPoint(point));
  on(document, 'focusin', '[data-chart-point]', (e, point) => selectPoint(point));
  on(document, 'keydown', '[data-chart-point]', (e, point) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    selectPoint(point);
  });
  on(page, 'submit', '#weightForm', (e) => {
    e.preventDefault();
    const v = parseFloat($('weightInput').value);
    if (!(v >= MIN_KG && v <= MAX_KG)) { toast(`Enter a weight between ${MIN_KG} and ${MAX_KG} kg.`, { tone: 'error' }); return; }
    setWeight(ymd(), Math.round(v * 10) / 10);
    $('weightInput').value = '';
    toast('Weight logged.');
  });
  on(page, 'click', '[data-toggle-entries]', () => { showEntries = !showEntries; renderStats(); });
  on(page, 'click', '[data-del-weight]', (e, b) => {
    const date = b.dataset.delWeight, entry = state.weights.find((x) => x.date === date);
    deleteWeight(date);
    toast('Weigh-in deleted.', { action: entry ? { label: 'Undo', onClick: () => setWeight(date, entry.weight) } : null });
  });
}

export function onStatsShown() {
  if (statsTab === 'progress') loadProgress({ cached: true });
  if (statsTab === 'calendar') refreshCalendarData();
}
