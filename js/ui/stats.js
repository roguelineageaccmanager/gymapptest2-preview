import { streakBadge, streakFlame } from './streak.js';
import { progressPanel, initProgress, loadProgress } from './progress.js';
import { account, refreshCalendarData } from '../cloud/sync.js';
import { listen } from '../core/store.js';
import { currentPage, go, switchSectionTab } from '../core/router.js';
// Stats: totals, body weight and per-exercise progress.
import { $, html, render, on, toast } from '../core/dom.js';
import { ymd, historyDate, fmtShort } from '../core/dates.js';
import { exerciseSeries, inPeriod, chartSample, trainingInsights } from '../domain/stats-insights.js';
import { fromKg, toKg } from '../domain/load-values.js';
import { recordLoadLabel } from '../domain/workout-recap.js';
import { exerciseDisplayName } from '../domain/exercises.js';
import { attachmentLabel, gripLabel } from '../domain/attachments.js';
import { exerciseIcon } from './exercise-guide.js';
import { chooseOption } from './choice.js';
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
  return html`<div class="tiles">${tile(t.workouts, 'Workouts', icons.dumbbell)}${tile(t.month, 'This month', navIcons.calendar)}${tile(t.seconds ? (t.seconds >= 3600 ? Math.round(t.seconds / 3600) + 'h' : Math.max(1, Math.round(t.seconds / 60)) + 'm') : '–', 'Total time', icons.clock)}${tile(st + (best > st ? ' / ' + best : ''), best > st ? 'Streak / best' : 'Streak', streakFlame(st))}</div>`;
}

const periods = [30, 90, 0];
let period = 90, progressKey;
let insightWeeks = 8, insightMuscle;
const seriesByStats = new WeakMap();
const weightUnit = () => state.settings.weightUnit === 'lb' ? 'lb' : 'kg';
const displayWeight = kg => +fromKg(kg, weightUnit()).toFixed(2);
const signed = value => (value > 0 ? '+' : '') + value.toLocaleString();

function chartRanges() {
  return html`<div class="stats-ranges segmented" role="group" aria-label="Chart range">
    ${periods.map(days => html`<button type="button" data-stats-period="${days}" class="${days === period ? 'on' : ''}"
      aria-pressed="${String(days === period)}">${days ? days + ' days' : 'All time'}</button>`)}
  </div>`;
}

function progressSeries() {
  const stats = statsData();
  if (!seriesByStats.has(stats)) seriesByStats.set(stats,exerciseSeries(state.logs,stats.exercises));
  return seriesByStats.get(stats);
}

function selectedSeries(series) {
  // Keep the choice stable when the range changes, even for an empty period.
  return series.find(group => group.key === progressKey) || series.find(group => group.points.length > 1) || series[0];
}

function seriesLabel({ rule, straps, metric, atKg }) {
  const load = recordLoadLabel(rule);
  return [rule.attachment && attachmentLabel(rule), gripLabel(rule), straps && 'Lifting straps',
    rule.unilateral && 'L/R',
    metric === 'seconds' ? (atKg ? `Time at ${displayWeight(atKg)} ${weightUnit()}` : 'Duration')
      : metric === 'reps' ? 'Bodyweight reps' : metric === 'effective' ? 'Effective load'
        : load ? 'Top set · ' + load : 'Top working set'].filter(Boolean).join(' · ');
}

function seriesUnit(metric) {
  return metric === 'seconds' ? 's' : metric === 'reps' ? 'reps' : weightUnit();
}

function exerciseChange(current, first, unit) {
  if (current.date === first.date) return 'First in range';
  const date = historyDate(first.date);
  if (current.w === first.w) {
    const reps = current.reps - first.reps;
    return reps ? `${signed(reps)} ${Math.abs(reps) === 1 ? 'rep' : 'reps'} vs ${date}` : `Same as ${date}`;
  }
  return `${signed(+(current.w - first.w).toFixed(2))} ${unit} vs ${date}`;
}

function chartBody(points, unit, label, empty) {
  if (!points.length) return html`<p class="muted small stats-hint">${empty}</p>`;
  if (points.length === 1) return html`<p class="muted small stats-hint">One entry in this range. A second date adds a trend.</p>`;
  return lineChart(chartSample(points), { unit, label, summaryInHeader:true, analytics:true });
}

function exerciseProgress() {
  const active = selectedSeries(progressSeries());
  if (!active) return html`<section class="card" data-exercise-trend>
    <h2>${icons.trend}Exercise progress</h2>
    <p class="muted small">Complete a working set with a recorded setup to start a trend.</p>
  </section>`;
  const { rule, metric } = active, unit = seriesUnit(metric);
  const title = exerciseDisplayName(rule.name);
  const points = inPeriod(active.points,period).map(point => ({
    ...point, w:metric === 'weight' || metric === 'effective' ? displayWeight(point.w) : point.w,
  }));
  const last = points.at(-1);
  return html`<section class="card" data-exercise-trend aria-label="Exercise progress">
    <header class="analytics-head">
      <button type="button" data-choose-series aria-haspopup="dialog" aria-expanded="false" class="link-btn">
        <span class="exercise-guide-button" aria-hidden="true">${exerciseIcon(rule)}</span><span>${title}</span>${icons.down}
      </button>
      <button type="button" class="icon-btn" data-strength-lift="${rule.name}" data-strength-key="${active.liftKey}"
        aria-label="View exercise log for ${title}" aria-haspopup="dialog">${icons.list}</button>
    </header>
    <div class="series-summary">
      <span class="series-metric">${seriesLabel(active)}</span>
      ${last ? html`<span class="big-num"><span data-chart-value>${last.w.toLocaleString()}</span><small> ${unit}<span data-chart-reps>${last.reps ? ' × ' + last.reps : ''}</span></small></span>
        <span class="delta" data-exercise-change>${points.length > 1 ? exerciseChange(last,points[0],unit) : ''}</span>
        <span class="chart-current-date" data-chart-date>${historyDate(last.date)}</span>` : ''}
    </div>
    ${chartBody(points,unit,title + ' · ' + seriesLabel(active),'No sets in this range. Choose All time to see earlier sets.')}
  </section>`;
}

function weightChange({ latest, change, since }) {
  if (since === latest.date) return '';
  const shown = +fromKg(change,weightUnit()).toFixed(1);
  return `${signed(shown)} ${weightUnit()} ${tr('since','seit')} ${historyDate(since)}`;
}

function weightCard() {
  const list = state.weights, unit = weightUnit();
  const trend = weightTrend(inPeriod(list,0));
  const points = inPeriod(list,period).map(x => ({ date:x.date, w:displayWeight(x.weight) }));
  return html`<section class="card" id="weightCard">
    <header class="card-head"><h2>${icons.scale}Body weight</h2>
      ${trend && points.length ? html`<div class="big-num"><span data-chart-value>${displayWeight(trend.latest.weight).toLocaleString()}</span><small> ${unit}</small></div>
        <span class="delta" data-weight-change>${weightChange(trend)}</span>
        <span class="chart-current-date" data-chart-date>${historyDate(trend.latest.date)}</span>` : ''}</header>
    ${chartBody(points,unit,'Body weight over time',list.length ? 'No weigh-ins in this range. Choose All time to see earlier entries.' : 'Log a weigh-in to start tracking your body weight.')}
    <form class="input-row" id="weightForm">
      <label class="sr-only" for="weightInput">Body weight in ${unit}</label>
      <input class="input" id="weightInput" data-section-draft type="number" inputmode="decimal" step="0.1" min="${fromKg(MIN_KG,unit).toFixed(1)}" max="${fromKg(MAX_KG,unit).toFixed(1)}" placeholder="Today’s weight in ${unit}">
      <button class="btn btn-primary" type="submit">Log</button>
    </form>
    ${list.length ? html`
      <button type="button" class="link-btn" data-toggle-entries aria-expanded="${String(showEntries)}">${icons.list}${showEntries ? 'Hide entries' : list.length === 1 ? 'Show entry' : 'Show all ' + list.length + ' entries'}${showEntries ? icons.up : icons.down}</button>
      ${showEntries ? html`<ol class="entries">${[...list].reverse().map((x) => html`<li data-key="w-${x.date}"><span>${historyDate(x.date)}</span><b>${displayWeight(x.weight).toLocaleString()} ${unit}</b><button type="button" class="icon-btn" data-del-weight="${x.date}" aria-label="Delete weigh-in from ${historyDate(x.date)}">${icons.trash}</button></li>`)} </ol>` : ''}` : ''}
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

function insightDates(start, end) {
  if (start === end) return historyDate(end);
  return (start.slice(0,4) === end.slice(0,4) ? fmtShort(start) : historyDate(start)) + ' – ' + historyDate(end);
}

function setCount(n) {
  return n.toLocaleString() + (Math.abs(n) === 1 ? tr(' set',' Satz') : tr(' sets',' Sätze'));
}

// Each miniature uses the same scale so rows can be compared vertically.
function weeklyBars(weekly, peak) {
  return html`<svg class="insight-spark" viewBox="0 0 ${weekly.length * 10} 30" preserveAspectRatio="none" aria-hidden="true">
    ${weekly.map((n,i) => {
      const height = n ? Math.max(2, n / peak * 30) : 1;
      return html`<rect x="${i*10+1}" y="${30-height}" width="8" height="${height}" rx="1.5" opacity="${n ? 1 : .35}"/>`;
    })}
  </svg>`;
}

function muscleDetail(group, report) {
  const {buckets} = report;
  const peak = Math.max(1,...group.weekly);
  const current = group.exercises.filter(e=>e.sets);
  const contributors = current.length ? current : group.exercises;
  const rows = exercises => html`<ul>${exercises.map(e => html`<li>
    <span class="exercise-guide-button" aria-hidden="true">${exerciseIcon(e.name)}</span>
    <span>${exerciseDisplayName(e.name)}</span><b>${(e.sets || e.previous).toLocaleString()}</b>
  </li>`)}</ul>`;
  const dense = String(peak).length * buckets.length > 32;
  return html`<div class="insight-detail" id="insight-${group.id}" data-key="detail-${group.id}">
    <div class="insight-subhead">
      <strong>${tr('Sets by week','Sätze pro Woche')}</strong>
      ${report.previous ? html`<span>${tr('Previous','Zuvor')} · ${setCount(group.previous)}</span>` : ''}
    </div>
    <ol data-insight-chart class="${dense ? 'dense' : ''}" aria-label="${group.name} · ${tr('Weekly working sets','Arbeitssätze pro Woche')}">
      ${buckets.map(({start,end},i) => {
        const n = group.weekly[i], h = n ? Math.max(2, 100*n/peak) : 0;
        const date = insightDates(start,end);
        const tick = i === buckets.length-1 ? tr('This week','Diese Woche')
          : buckets.length === 4 || i === 0 || i === buckets.length/2 ? fmtShort(start) : '';
        return html`<li title="${date} · ${setCount(n)}">
          <span class="sr-only">${date} · ${setCount(n)}</span>
          <b aria-hidden="true">${n}</b>
          <svg width="100%" height="58" aria-hidden="true">
            <rect width="100%" y="${100-h}%" height="${h}%" rx="3"/>
          </svg>
          ${tick ? html`<span class="insight-tick" aria-hidden="true">${tick}</span>` : ''}
        </li>`;
      })}
    </ol>
    <div class="insight-subhead">
      <strong>${current.length ? tr('Exercises','Übungen') : tr('Previous exercises','Frühere Übungen')}</strong>
      <span>${setCount(current.length ? group.sets : group.previous)}</span>
    </div>
    <div data-insight-exercises>
      ${rows(contributors.slice(0,3))}
      ${contributors.length > 3 ? html`<details data-key="more-${group.id}-${buckets.length}">
        <summary class="link-btn"><span>${tr('Show '+(contributors.length-3)+' more','Weitere '+(contributors.length-3)+' anzeigen')}</span>
          <span>${tr('Show less','Weniger anzeigen')}</span>${icons.down}</summary>
        ${rows(contributors.slice(3))}
      </details>` : ''}
    </div>
  </div>`;
}

function insightContent() {
  const report = trainingInsights(state,insightWeeks);
  const {buckets,muscles,sets,previous} = report;
  const active = insightMuscle === null ? null : muscles.find(m=>m.id===insightMuscle) || muscles[0];
  const peak = Math.max(1,...muscles.flatMap(m=>m.weekly));
  const range = insightDates(buckets[0].start,buckets.at(-1).end);
  const prior = insightDates(report.previousStart,report.previousEnd);
  return html`<h2 id="insight-title" class="section-symbol">${icons.layers}${tr('Training insights','Trainingsanalyse')}</h2>
    <div class="stats-ranges segmented" role="group" aria-label="${tr('Training weeks','Trainingswochen')}">
      ${[4,8,12].map(n=>html`<button type="button" data-insight-weeks="${n}" class="${n===insightWeeks ? 'on' : ''}"
        aria-pressed="${String(n===insightWeeks)}">${n} ${tr('weeks','Wochen')}</button>`)}
    </div>
    <div class="insight-summary" role="status">
      <strong><b>${sets.toLocaleString()}</b> ${tr(sets===1 ? 'working set' : 'working sets',sets===1 ? 'Arbeitssatz' : 'Arbeitssätze')}</strong>
      <div>${previous ? html`<span class="sr-only">${tr('Change','Änderung')} </span>${sets>previous ? '+' : ''}${setCount(sets-previous)}` : ''}</div>
      <span>${range}</span><span>${previous ? tr('vs ','ggü. ') + prior : tr('No prior sets','Keine früheren Sätze')}</span>
    </div>
    ${muscles.length ? html`<div class="insight-columns" aria-hidden="true">
      <span>${tr('Muscle','Muskel')}</span><span>${tr('Weekly','Woche')}</span>
      <span>${tr('Sets','Sätze')}</span><span>${tr('Change','+/−')}</span>
    </div>
    ${muscles.map(group => {
      const selected = group === active;
      const delta = previous ? signed(group.sets-group.previous) : '—';
      const name = group.id==='other' ? tr('Other','Sonstige') : group.name;
      return html`<div data-key="muscle-${group.id}">
        <button type="button" class="insight-row" data-insight-muscle="${group.id}" aria-pressed="${String(selected)}"
          aria-expanded="${String(selected)}" ${selected ? html`aria-controls="insight-${group.id}"` : ''}
          aria-label="${name} · ${setCount(group.sets)}${previous ? ' · ' + tr('Change ','Änderung ') + delta : ''}">
          <b>${name}</b>${weeklyBars(group.weekly,peak)}
          <strong>${group.sets.toLocaleString()}</strong><span>${delta}</span>${selected ? icons.up : icons.down}
        </button>
        ${selected ? muscleDetail(group,report) : ''}
      </div>`;
    })}
    ${muscles.reduce((sum,m)=>sum+m.sets,0)>sets ? html`<p class="muted small stats-hint">${tr('Some sets train more than one muscle. The total counts each set once.','Ein Satz kann mehrere Muskeln trainieren. Die Summe zählt ihn nur einmal.')}</p>` : ''}`
      : html`<p class="muted small stats-hint">${tr('No working sets logged in this range.','Keine Arbeitssätze in diesem Zeitraum.')}</p>`}`;
}

function analyticsPanel() {
  if (!findingLift) return html`${tiles()}${chartRanges()}${exerciseProgress()}${weightCard()}
    <section class="card" data-training-insights aria-labelledby="insight-title">${insightContent()}</section>`;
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
  if (statsOwner !== account.user?.id && !(account.user && !account.ready)) {
    statsOwner = account.user?.id; statsTab = 'rank'; liftQuery = ''; findingLift = false;
    showAllRankUps = false; showEntries = false; period = 90; progressKey = undefined;
    insightWeeks = 8; insightMuscle = undefined;
  }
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
  on(page,'click','[data-insight-weeks],[data-insight-muscle]',(_,button)=>{
    const panel = button.closest('[data-training-insights]');
    const {insightWeeks:weeks,insightMuscle:muscle} = button.dataset;
    if (weeks) insightWeeks = Number(weeks);
    else insightMuscle = button.getAttribute('aria-expanded') === 'true' ? null : muscle;
    // Patch just this panel so chart cursors and a draft weigh-in stay intact.
    render(panel,insightContent());
    const trigger = panel.querySelector(weeks ? '[data-insight-weeks][aria-pressed=true]' : `[data-insight-muscle="${muscle}"]`);
    trigger.focus({preventScroll:true});
    if (muscle) trigger.parentElement.scrollIntoView({block:'nearest'});
  });
  on(page,'click','[data-stats-period]',(_, button) => {
    period = Number(button.dataset.statsPeriod);
    renderStats();
    page.querySelector('[data-stats-period][aria-pressed=true]')?.focus({preventScroll:true});
  });
  on(page,'click','[data-choose-series]',async (_, button) => {
    const owner = account.user?.id, series = progressSeries();
    const selected = selectedSeries(series);
    if (!selected) return;
    const choice = await chooseOption({trigger:button, title:'Exercise progress', layout:'schedule',
      selected:selected.key, options:series.map(group => ({
        value:group.key, label:exerciseDisplayName(group.rule.name), badge:html`<span class="exercise-guide-button">${exerciseIcon(group.rule)}</span>`,
        description:seriesLabel(group) + ' · ' + historyDate(group.points.at(-1).date),
      }))});
    if (!choice || owner !== account.user?.id || !button.isConnected || statsTab !== 'analytics') return;
    progressKey = choice;
    renderStats();
    page.querySelector('[data-choose-series]')?.focus({preventScroll:true});
  });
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
    selection.querySelector('.g-guide')?.setAttribute('transform', `translate(${cx} 0)`);
    const previous = svg.querySelector('[data-chart-point][aria-pressed=true]');
    previous?.setAttribute('aria-pressed', 'false');
    if (svg.closest('[data-stats-panel=analytics]')) {
      previous?.setAttribute('tabindex','-1');
      point.setAttribute('tabindex','0');
    }
    point.setAttribute('aria-pressed', 'true');
    const card = svg.closest('.card');
    const value = card?.querySelector('[data-chart-value]');
    const date = card?.querySelector('[data-chart-date]');
    if (value) value.textContent = Number(point.dataset.value).toLocaleString();
    if (date) date.textContent = historyDate(point.dataset.date);
    const exerciseDelta = card?.querySelector('[data-exercise-change]');
    if (exerciseDelta) {
      const first = svg.querySelector('[data-chart-point]').dataset;
      const {date, value, unit, reps} = point.dataset;
      card.querySelector('[data-chart-reps]').textContent = reps ? ' × ' + reps : '';
      exerciseDelta.textContent = exerciseChange({date,w:Number(value),reps:Number(reps)},
        {date:first.date,w:Number(first.value),reps:Number(first.reps)}, unit);
    }
    const change = card?.querySelector('[data-weight-change]');
    if (change) {
      const end = state.weights.findIndex(entry => entry.date === point.dataset.date);
      change.textContent = end < 0 ? '' : weightChange(weightTrend(state.weights.slice(0,end + 1)));
    }
    const output = svg.closest('.chart-wrap')?.querySelector('[data-chart-selection-output]');
    if (output) output.textContent = point.closest('[data-stats-panel=analytics]') ? point.getAttribute('aria-label')
      : `${historyDate(point.dataset.date)} · ${Number(point.dataset.value).toLocaleString()} ${point.dataset.unit}`;
  };
  // Sampled dates can be unevenly spaced. Snap to a plotted date, never an interpolated value.
  on(page, 'pointerdown', '[data-stats-panel=analytics] svg.chart', (start, svg) => {
    if (!start.isPrimary || start.button !== 0) return;
    const matrix = svg.getScreenCTM();
    const points = [...svg.querySelectorAll('[data-chart-point]')];
    if (!matrix?.a || !points.length) return;
    start.preventDefault();
    svg.setPointerCapture(start.pointerId);
    let dragging = false;
    const track = event => {
      if (event.pointerId !== start.pointerId) return;
      const dx = Math.abs(event.clientX - start.clientX), dy = Math.abs(event.clientY - start.clientY);
      if (!dragging && dy > 6 && dy > dx) return;
      if (event.type === 'pointermove' && !dragging && dx < 6) return;
      dragging = true;
      const x = (event.clientX - matrix.e) / matrix.a;
      const distance = point => Math.abs(point.cx.baseVal.value - x);
      const nearest = points.reduce((a,b) => distance(a) <= distance(b) ? a : b);
      selectPoint(nearest);
      if (event.type === 'pointerup') nearest.focus({preventScroll:true});
    };
    svg.addEventListener('pointermove', track);
    svg.addEventListener('pointerup', track);
    svg.addEventListener('lostpointercapture', () => {
      svg.removeEventListener('pointermove', track);
      svg.removeEventListener('pointerup', track);
    }, {once:true});
  });
  on(document, 'click', '[data-chart-point]', (e, point) => selectPoint(point));
  on(document, 'focusin', '[data-chart-point]', (e, point) => selectPoint(point));
  on(document, 'keydown', '[data-chart-point]', (e, point) => {
    if (point.closest('[data-stats-panel=analytics]') && ['ArrowRight','ArrowLeft','Home','End'].includes(e.key)) {
      const points = [...point.closest('svg').querySelectorAll('[data-chart-point]')];
      const next = e.key === 'Home' ? 0 : e.key === 'End' ? points.length - 1
        : points.indexOf(point) + (e.key === 'ArrowLeft' ? -1 : 1);
      e.preventDefault();
      points[next]?.focus({preventScroll:true});
      return;
    }
    if (e.key !== 'Enter' && e.key !== ' ') return;
    e.preventDefault();
    selectPoint(point);
  });
  on(page, 'submit', '#weightForm', (e) => {
    e.preventDefault();
    const input = $('weightInput'), unit = weightUnit();
    const kg = Math.round(toKg(input.valueAsNumber, unit) * 10) / 10;
    if (!(kg >= MIN_KG && kg <= MAX_KG)) { toast(`Enter a weight between ${input.min} and ${input.max} ${unit}.`, { tone: 'error' }); return; }
    setWeight(ymd(), kg);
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
