import { streakBadge } from './streak.js';
import { progressPanel, initProgress, loadProgress } from './progress.js';
import { account, refreshCalendarData } from '../cloud/sync.js';
import { listen } from '../core/store.js';
import { currentPage, go, switchSectionTab } from '../core/router.js';
// Stats: totals, body weight and per-exercise progress.
import { $, html, render, on, toast } from '../core/dom.js';
import { ymd, historyDate } from '../core/dates.js';
import { tr } from './preferences.js';
import { state, setWeight, deleteWeight, streaks, currentStrengthStats as statsData } from '../state.js';
import { totals } from '../domain/logs.js';
import { rankSetupKey } from '../domain/ranks.js';
import { paintStrength, yourRankPanel, openRankCalculator, exerciseRankingList, openStrengthLift, showRankInfo, showHiddenStatsExercises, revealMuscleCard } from './strength.js';
import { weightTrend } from '../domain/weights.js';
import { lineChart } from './graph.js';
import { icons, navIcons } from './icons.js';
import { calendarPanel, paintCalendar, openDay } from './calendar.js';

const MIN_KG = 20, MAX_KG = 350;
let statsTab = 'rank', statsOwner;
let showEntries = false;
let liftQuery = '';
let findingLift = false;
let showAllRankUps = false;
let searchTimer;

function tiles() {
  const t = totals(state.logs, ymd().slice(0, 7));
  const { current: st, best } = streaks();
  const tile = (value, label, icon) => html`<div class="tile">${icon}<b>${value}</b><span>${label}</span></div>`;
  return html`<div class="tiles">${tile(t.workouts, 'Workouts', icons.dumbbell)}${tile(t.month, 'This month', navIcons.calendar)}${tile(t.seconds ? (t.seconds >= 3600 ? Math.round(t.seconds / 3600) + 'h' : Math.max(1, Math.round(t.seconds / 60)) + 'm') : '–', 'Total time', icons.clock)}${tile(st + (best > st ? ' / ' + best : ''), best > st ? 'Streak / best' : 'Streak', icons.flame)}</div>`;
}

function weightChange({ latest, change, since }) {
  if (since === latest.date) return '';
  return `${change > 0 ? '+' : ''}${change.toLocaleString()} kg ${tr('since','seit')} ${historyDate(since)}`;
}

function weightCard() {
  const list = state.weights;
  const trend = weightTrend(list);
  const points = list.slice(-60).map((x) => ({ date: x.date, w: x.weight }));
  return html`<section class="card" id="weightCard">
    <header class="card-head"><h2>${icons.scale}Body weight</h2>
      ${trend ? html`<div class="big-num"><span data-chart-value>${trend.latest.weight.toLocaleString()}</span><small> kg</small></div>
        <span class="delta" data-weight-change>${weightChange(trend)}</span>
        <span class="chart-current-date" data-chart-date>${historyDate(trend.latest.date)}</span>` : ''}</header>
    ${points.length > 1 ? lineChart(points, { label: 'Body weight over time', summaryInHeader: true }) : ''}
    <form class="input-row" id="weightForm">
      <label class="sr-only" for="weightInput">Body weight in kg</label>
      <input class="input" id="weightInput" data-section-draft type="number" inputmode="decimal" step="0.1" min="${MIN_KG}" max="${MAX_KG}" placeholder="Today’s weight in kg">
      <button class="btn btn-primary" type="submit">Log</button>
    </form>
    ${list.length ? html`
      <button type="button" class="link-btn" data-toggle-entries aria-expanded="${String(showEntries)}">${icons.list}${showEntries ? 'Hide entries' : list.length === 1 ? 'Show entry' : 'Show all ' + list.length + ' entries'}${showEntries ? icons.up : icons.down}</button>
      ${showEntries ? html`<ol class="entries">${[...list].reverse().map((x) => html`<li data-key="w-${x.date}"><span>${historyDate(x.date)}</span><b>${x.weight.toLocaleString()} kg</b><button type="button" class="icon-btn" data-del-weight="${x.date}" aria-label="Delete weigh-in from ${historyDate(x.date)}">${icons.trash}</button></li>`)}</ol>` : ''}`
      : html`<p class="muted small">Log your weight now and then to see the trend.</p>`}
  </section>`;
}

function liftResults() {
  const stats = statsData();
  if (liftQuery.trim()) return exerciseRankingList(stats,liftQuery);
  // Use the visible history only, including timed exercises and older setups.
  const recent = stats.exercises.map(lift => ({
    lift, date:[lift.lastTrainingDay, lift.points.at(-1)?.date, lift.timedPoints.at(-1)?.date].filter(Boolean).sort().at(-1),
  })).filter(item => item.date).sort((a,b) => b.date.localeCompare(a.date)).slice(0,5);
  if (!recent.length) return html`<p class="empty-inline">${tr('Log a set to see your exercise history here.','Protokolliere einen Satz, um deinen Verlauf zu sehen.')}</p>`;
  return html`<header class="strength-section-head"><h2>${tr('Recent exercises','Letzte Übungen')}</h2></header>
    ${exerciseRankingList({exercises:recent.map(item => item.lift)})}`;
}

function analyticsPanel() {
  if (!findingLift) return html`${tiles()}${weightCard()}`;
  const count = state.settings.hiddenStatsExercises?.length;
  return html`<section class="strength-exercises">
    <label class="sr-only" for="strengthSearch">Search your exercises</label>
    <input class="input" id="strengthSearch" type="search" placeholder="Find a logged exercise" value="${liftQuery}" autocomplete="off">
    ${count ? html`<button type="button" class="link-btn" data-hidden-stats>Hidden exercises (${count})</button>` : ''}
    <div id="strengthExerciseResults">${liftResults()}</div>
  </section>`;
}


function statsPanel(tab, expandedRanks) {
  if (tab === 'progress') return progressPanel();
  if (tab === 'calendar') return calendarPanel();
  if (tab === 'analytics') return analyticsPanel();
  const stats = statsData();
  return yourRankPanel(stats, { workouts: totals(state.logs, '').workouts, allRankUps: showAllRankUps, expandedRanks });
}

export function renderStats() {
  clearTimeout(searchTimer);
  // Match open cards by identity before patching. Restoring them afterwards
  // would briefly hide the focused lift on every background sync.
  const expandedRanks = statsTab === 'rank' && statsOwner === account.user?.id
    ? new Set([...$('page-stats').querySelectorAll('.muscle-rankings details[open]')].map(card => card.dataset.key))
    : undefined;
  // An ownership question in another window must not remove a focused field.
  // Reset account-specific views only once that sign-in is confirmed (or on logout).
  if (statsOwner !== account.user?.id && !(account.user && !account.ready)) { statsOwner = account.user?.id; statsTab = 'rank'; liftQuery = ''; findingLift = false; showAllRankUps = false; showEntries = false; }
  const tabIcons = {rank:icons.star, calendar:navIcons.calendar, analytics:navIcons.stats, progress:icons.camera};
  const tabs = [['rank', 'Your rank'], ['calendar', 'Calendar'], ['analytics', 'Analytics'], ['progress', 'Progress']];
  render($('page-stats'), html`<header class="top"><h1>${navIcons.stats}<span>Stats</span></h1><div class="top-actions">${statsTab === 'analytics' ? html`<button type="button" class="icon-btn" data-find-lift aria-label="${findingLift ? 'Close search' : 'Search logged exercises'}" aria-expanded="${String(findingLift)}">${findingLift ? icons.x : icons.search}</button>` : ''}${streakBadge()}<button type="button" class="icon-btn" data-open-settings aria-label="Settings">${icons.settings}</button></div></header>
    <div class="section-tabs app-section-tabs stats-tabs" role="tablist" data-section-tabs="stats" aria-label="Stats sections">${tabs.map(([id, label]) => html`<button type="button" role="tab" data-stats-tab="${id}" id="stats-tab-${id}" aria-controls="stats-panel" aria-selected="${statsTab === id ? 'true' : 'false'}" tabindex="${statsTab === id ? '0' : '-1'}">${tabIcons[id]}<span>${label}</span></button>`)}</div>
    <div id="stats-panel" data-key="stats-${statsTab}" data-stats-panel="${statsTab}" role="tabpanel" aria-labelledby="stats-tab-${statsTab}">${statsPanel(statsTab, expandedRanks)}</div>`);
  if (statsTab === 'calendar') paintCalendar($('page-stats'));
  else if (statsTab === 'rank' || statsTab === 'analytics') paintStrength($('stats-panel'));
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
  // Safari doesn't focus tapped buttons. Give the sheet the right Back target.
  on(page, 'click', '[data-rank-info]', (event, button) => {
    button.focus({preventScroll:true});
    showRankInfo(statsData().overall);
  });
  on(page, 'click', '[data-muscle]', (event, button) => revealMuscleCard(page, button.dataset.muscle));
  on(page, 'keydown', '[data-muscle]', (event, button) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); button.dispatchEvent(new MouseEvent('click', { bubbles: true })); } });
  on(page,'click','[data-hidden-stats]',showHiddenStatsExercises);
  on(page, 'click', '[data-rank-ups-all]', () => { showAllRankUps = !showAllRankUps; renderStats(); });
  on(page, 'click', '[data-strength-lift]', async (event, button) => {
    const lift = statsData().exercises.find(entry => rankSetupKey(entry) === button.dataset.strengthKey);
    if (!lift) return;
    const owner=account.user?.id, top=window.scrollY;
    button.focus({preventScroll:true});
    const date=await openStrengthLift(lift);
    if (!date || owner!==account.user?.id || currentPage()!=='stats') return;
    await openDay(date);
    if (owner===account.user?.id && currentPage()==='stats' && button.isConnected) {
      window.scrollTo(0,top);
      button.focus({preventScroll:true});
    }
  });
  on(page,'click','[data-find-lift]',()=>{
    findingLift = !findingLift;
    liftQuery = '';
    renderStats();
    if (findingLift) $('strengthSearch')?.focus();
    else page.querySelector('[data-find-lift]')?.focus();
  });
  on(page, 'input', '#strengthSearch', (event, input) => {
    liftQuery = input.value;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if (currentPage() !== 'stats' || !input.isConnected) return;
      const results = $('strengthExerciseResults');
      render(results, liftResults());
      paintStrength(results);
    }, 100);
  });
  on(page, 'click', '[data-stats-tab]', (event, button) => {
    if (switchSectionTab(button, () => { statsTab = button.dataset.statsTab; findingLift = false; liftQuery = ''; renderStats(); })) onStatsShown();
  });
  listen('gym:account', () => { if (currentPage() === 'stats') renderStats(); });
  const selectPoint = (point) => {
    const svg = point.closest('svg');
    const selection = svg?.querySelector('[data-chart-selection]');
    const circle = selection?.querySelector('.g-selected');
    if (!svg || !circle || point.getAttribute('aria-pressed') === 'true') return;
    const cx = Number(point.getAttribute('cx')), cy = Number(point.getAttribute('cy'));
    circle.setAttribute('cx', String(cx)); circle.setAttribute('cy', String(cy));
    svg.querySelector('[data-chart-point][aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
    point.setAttribute('aria-pressed', 'true');
    const card = svg.closest('.card');
    const value = card?.querySelector('[data-chart-value]');
    const date = card?.querySelector('[data-chart-date]');
    if (value) value.textContent = Number(point.dataset.value).toLocaleString();
    if (date) date.textContent = historyDate(point.dataset.date);
    const change = card?.querySelector('[data-weight-change]');
    if (change) {
      const end = state.weights.findIndex(entry => entry.date === point.dataset.date);
      change.textContent = end < 0 ? '' : weightChange(weightTrend(state.weights.slice(0,end + 1)));
    }
    const output = svg.closest('.chart-wrap')?.querySelector('[data-chart-selection-output]');
    if (output) output.textContent = `${historyDate(point.dataset.date)} · ${Number(point.dataset.value).toLocaleString()} ${point.dataset.unit}`;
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
