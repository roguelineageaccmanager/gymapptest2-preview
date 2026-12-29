import { bodyLoadMode, effectiveLoadKg, loggingWeightLabel } from '../domain/exercise-logging.js';
import { rankModel } from '../domain/rank-models.js';
import { macroLine } from './friend-meals.js';
import { segTabs, resetSegTabs } from './seg-tabs.js';
import {setupText} from '../domain/set-setup.js';
import { supabase } from '../cloud/client.js';
import { exerciseDisplayName } from '../domain/exercises.js';
import { attachmentLabel, gripLabel } from '../domain/attachments.js';
// Calendar: every month from the first log to six months ahead, with streak.
import { isSecondsTarget } from '../domain/measurement.js';
import { $, html, render, on, toast } from '../core/dom.js';
import { ymd, fmtLong, mondayIndex, MONTHS, DOW_LETTER, fmtDuration, fmtClock } from '../core/dates.js';
import { state, setBypass, deleteSession, restoreSession, currentStrengthStats } from '../state.js';
import { account } from '../cloud/sync.js';
import { sessionKey, canonicalLogDate, usesSideRows } from '../domain/logs.js';
import { activityYears, yearActivity } from '../domain/calendar.js';
import { categoryLabel } from '../domain/catalog.js';
import { displaySets, workoutBadge } from '../domain/plan.js';
import { freestyleOn } from '../domain/week-plan.js';
import { plannedOn } from '../domain/workout-launch.js';
import { openSession } from './session.js';
import { openWorkoutRecap } from './workout-recap.js';
import { openSheet, confirmDialog, promptDialog } from './sheet.js';
import { icons } from './icons.js';
import { chooseOption } from './choice.js';
import { rankBadge } from './strength.js';
import { foodOn, foodDays, foodKcalText, rowKcal } from './diet.js';
import { rankFromScore } from '../domain/ranks.js';
import { sharedRankDays } from '../domain/shared-ranks.js';

const MONTHS_AHEAD = 6;

const chosenDay = {}; // month (YYYY-MM) -> the day last visited there
const chosenYearDay = {};
let shownYears = 10, calendarOwner, rankCache;

/** Overall rank on each day that was trained: the strength rank as it stood after that day. */
function dayRanks() {
  try {
    const {history} = currentStrengthStats();
    if (rankCache?.history !== history) {
      rankCache = {history,ranks:new Map(history.map(point=>[point.date,rankFromScore(point.w)]))};
    }
    return rankCache.ranks;
  } catch { return new Map(); }
}

const SHORT_RANKS = { platinum: 'Plat', emerald: 'Emrld', diamond: 'Dia', grandmaster: 'GM', challenger: 'Chall' };
function dayContent(day, rank, summary) {
  const tier = rank && (SHORT_RANKS[rank.id] || rank.tierName);
  return html`<span class="cal-day-content" aria-hidden="true">
    ${rank ? html`<span class="cal-day-rank">${rankBadge(rank, 'cal')}<span class="cal-rank">${tier}${rank.division ? ' ' + rank.division : ''}</span></span>` : ''}
    <span class="cal-num">${day}</span>${summary}
  </span>`;
}

function monthGrid(y, m, today, chosen, ranks = new Map(), ate = new Set()) {
  const days = new Date(y, m + 1, 0).getDate(), first = mondayIndex(new Date(y, m, 1).getDay());
  let count = 0, seconds = 0;
  const cells = [];
  const freestyle = freestyleOn(state.settings.weekPlan);
  for (let i = 0; i < first; i++) cells.push(html`<span class="cal-cell empty" aria-hidden="true"></span>`);
  for (let d = 1; d <= days; d++) {
    const day = new Date(y, m, d), ds = ymd(day);
    const planned = plannedOn(state, ds);
    const logs = state.logs[ds] || [];
    logs.forEach((s) => { count++; seconds += s.duration || 0; });
    const logged = logs.length > 0, bypass = !logged && !!state.bypass[ds];
    const names = [...new Set(logs.map(session => session.day))];
    const marks = [...new Set(names.map(name => workoutBadge(name,state.settings)))];
    const badges = marks.length > 1 ? marks[0] + '+' + (marks.length - 1) : marks[0] || '';
    // Keep the day number readable. Details remain available by opening the date.
    const tag = logged ? (badges ? '' : short(logs[0].day)) : bypass ? 'Bypass' : planned ? short(planned) : '';
    const secs = logs.reduce((n, s) => n + (s.duration || 0), 0);
    const rank = logged ? ranks.get(ds) : null, food = ate.has(ds);
    const cls = ['cal-cell', planned ? 'planned' : 'rest', logged ? 'logged' : '', rank ? 'ranked' : '', food ? 'ate' : '', bypass ? 'bypass' : '', ds === today ? 'today' : '', ds > today ? 'future' : ''].filter(Boolean).join(' ');
    const label = fmtLong(ds) + ': ' + (logged ? 'trained ' + names.join(', ') + (rank ? ', rank ' + rank.name : '') : bypass ? 'bypass day' : planned || (freestyle && ds >= today ? 'no workout scheduled' : 'rest day')) + (secs ? ', ' + fmtDuration(secs) : '') + (food ? ', food logged' : '');
    // One tab stop per month (today, else the 1st); arrow keys move between days.
    // A day the user moved to keeps the month's tab stop across re-renders.
    const month = ds.slice(0, 7);
    const stop = chosen[month] ? ds === chosen[month] : ds === today || (d === 1 && !today.startsWith(month));
    const summary = html`${badges ? html`<span class="cal-workout-badge">${badges}</span>` : tag ? html`<span class="cal-tag">${tag}</span>` : ''}
      ${logged && secs ? html`<span class="cal-time">${shortTime(secs)}</span>` : ''}`;
    cells.push(html`<button type="button" class="${cls}" data-day="${ds}" data-key="day-${ds}"${rank ? html` data-rank-color="${rank.color}" data-rank-step="${rank.division || 0}"` : ''} tabindex="${stop ? '0' : '-1'}"><span class="sr-only">${label}</span>${dayContent(d, rank, summary)}${food ? html`<span class="cal-food" aria-hidden="true"></span>` : ''}</button>`);
  }
  return html`<section class="cal-month" data-month="${y}-${m}" data-key="month-${y}-${m}">
    <header class="cal-month-head"><h2>${MONTHS[m]} ${y}</h2><small>${count ? count + (count === 1 ? ' workout · ' : ' workouts · ') + fmtDuration(seconds) : ''}</small></header>
    <div class="cal-dow" aria-hidden="true">${DOW_LETTER.map((l) => html`<span>${l}</span>`)}</div>
    <div class="cal-grid" data-grid role="group" aria-label="${MONTHS[m]} ${y}, use the arrow keys to move between days">${cells}</div></section>`;
}

function shortTime(sec) {
  const m = Math.round(sec / 60);
  return m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '') : m + 'm';
}

function short(name) {
  return name === 'Full Body' ? 'Full' : String(name).slice(0, 6);
}

function monthlyCalendar(now, today) {
  const chosen = chosenDay;
  const firstLog = Object.keys(state.logs).sort()[0];
  let y = firstLog ? +firstLog.slice(0, 4) : now.getFullYear();
  let m = firstLog ? +firstLog.slice(5, 7) - 1 : now.getMonth();
  if (y * 12 + m > now.getFullYear() * 12 + now.getMonth()) { y = now.getFullYear(); m = now.getMonth(); }
  const end = now.getFullYear() * 12 + now.getMonth() + MONTHS_AHEAD;
  const months = [], ranks = dayRanks(), ate = foodDays();
  while (y * 12 + m <= end) { months.push(monthGrid(y, m, today, chosen, ranks, ate)); m++; if (m > 11) { m = 0; y++; } }
  return html`<div class="legend" aria-hidden="true"><span class="lg logged"></span>Trained <span class="lg planned"></span>Planned <span class="lg bypass"></span>Bypass</div>${months}`;
}

function compactYear(year, today) {
  const model = yearActivity(year, state.logs, state.bypass, today);
  const available = model.cells.filter(cell => cell && !cell.future);
  const chosen = available.find(cell => cell.date === chosenYearDay[year]) || available.find(cell => cell.date === today) || available.filter(cell => cell.trained).at(-1) || available[0];
  return html`<section class="card activity-year" data-key="activity-${year}" data-year-weeks="${model.columns}">
    <header class="activity-head"><div><h2>${year}</h2><span>${model.trainedDays} gym ${model.trainedDays === 1 ? 'day' : 'days'}</span></div><button type="button" class="link-btn" data-calendar-date="${year}" aria-label="Choose a date in ${year}">Choose date</button></header>
    <div class="activity-grid" data-grid="year" role="group" aria-label="${year} gym activity. Up and down move by day; left and right move by week.">
      ${model.cells.map(cell => cell ? html`<button type="button" class="activity-day${cell.trained ? ' trained' : ''}${cell.bypass ? ' bypass' : ''}${cell.date === today ? ' today' : ''}${cell.future ? ' future' : ''}" data-day="${cell.date}" data-key="day-${cell.date}" aria-label="${fmtLong(cell.date)}, ${year}: ${cell.future ? 'future day' : cell.trained ? 'trained' : cell.bypass ? 'bypass day' : 'no workout'}" title="${cell.date}${cell.trained ? ' · trained' : ''}" tabindex="${chosen?.date === cell.date ? '0' : '-1'}"${cell.future ? html` disabled` : ''}></button>` : html`<span class="activity-empty" aria-hidden="true"></span>`)}
    </div>
    <div class="activity-months" aria-hidden="true">${model.months.map(month => html`<span data-month-column="${month.column}">${MONTHS[month.month].slice(0, 3)}</span>`)}</div>
  </section>`;
}

export function calendarPanel() {
  const now = new Date(), today = ymd(now), compact = state.settings.calendarView === 'years';
  const owner = account.user?.id || null;
  if (calendarOwner !== owner && !(account.user && !account.ready)) {
    calendarOwner = owner; shownYears = 10;
    for (const key of Object.keys(chosenDay)) delete chosenDay[key];
    for (const key of Object.keys(chosenYearDay)) delete chosenYearDay[key];
  }
  const years = compact ? activityYears(state.logs, state.bypass, today) : [];
  return html`<div data-calendar-panel>
    ${compact ? html`<p class="activity-intro">Gym activity</p><div class="activity-legend"><span><i class="activity-key trained" aria-hidden="true"></i> Gym day</span><span><i class="activity-key" aria-hidden="true"></i> No workout</span></div>${years.slice(0, shownYears).map(year => compactYear(year, today))}${years.length > shownYears ? html`<button type="button" class="btn btn-soft btn-block" data-older-years data-key="older-years">Show older years</button>` : ''}` : monthlyCalendar(now, today)}</div>`;
}

export function paintCalendar(root) {
  root.querySelectorAll('[data-calendar-panel] [data-rank-color]').forEach(cell => cell.style.setProperty('--rank-color', cell.dataset.rankColor));
  root.querySelectorAll('[data-year-weeks]').forEach(row => {
    const columns = Number(row.dataset.yearWeeks);
    row.style.setProperty('--year-weeks', columns);
    row.querySelectorAll('[data-month-column]').forEach(label => {
      const col = Number(label.dataset.monthColumn);
      label.style.gridColumn = `${col} / span ${Math.min(4, columns - col + 1)}`;
    });
  });
}

/** Lets the user choose any routine to log on a date. Resolves with its name or null. */
export async function pickWorkout(date, trigger = document.activeElement) {
  const names = Object.keys(state.workouts).filter(name => state.workouts[name].length);
  if (!names.length) { toast('Add an exercise to a workout in Plan first.'); return null; }
  const owner = account.user?.id;
  const name = await chooseOption({
    trigger,
    title: 'Which workout?',
    subtitle: fmtLong(date),
    options: names.map(name => ({ value: name, label: name, badge: workoutBadge(name, state.settings) })),
  });
  return name && owner === account.user?.id && state.workouts[name]?.length ? name : null;
}

function historySets(exercise, sets) {
  const timed = isSecondsTarget(exercise.target);
  const perSide = usesSideRows(exercise);
  return html`<ol class="log-sets">${sets.map((set, index) => {
    const side = set.setup ? (set.setup.side ? set.setup.side+' · ' : '') : perSide ? (index % 2 ? 'R' : 'L') + (Math.floor(index / 2) + 1) + ' · ' : '';
    const mode = bodyLoadMode(exercise.name);
    const unit = loggingWeightLabel({...exercise,unilateral:set.setup?.unilateral ?? perSide}, rankModel(exercise.name).unit).replaceAll(' / ', '/');
    const load = effectiveLoadKg(exercise, set.w);
    const added = set.w === '' ? '' : `${set.w} ${unit}`;
    const weight = mode === 'assisted' ? (set.w === '' ? '' : `${set.w} kg assistance`)
      : mode === 'full' || mode === 'context' ? (Number(set.w) > 0 ? `${set.w} kg added` : '')
      : mode === 'band' ? '' : added;
    const estimate = !timed && set.done && exercise.bodyWeightKg != null && load > 0 &&
      (mode === 'assisted' || mode === 'full') ? ` · ${+load.toFixed(2)} kg effective load` : '';
    let result = `${set.r || '–'} ${timed ? 's' : 'reps'}${weight ? ' · ' + weight : ''}${estimate}`;
    if (perSide && set.w === '' && set.r === '' && !set.done) result = 'No entry';
    return html`<li><span>${side}${result}${set.setup ? ' · '+setupText(set.setup) : ''}${set.note ? html`<small>${set.note}</small>` : ''}</span>${set.done ? html`<i aria-label="done">${icons.check}</i>` : ''}</li>`;
  })}</ol>`;
}

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
const portionText = row => row.gramsPerServing ? Math.round(row.portions * row.gramsPerServing) + ' g' : row.mlPerServing ? Math.round(row.portions * row.mlPerServing) + ' ml' : row.portions + (row.portions === 1 ? ' serving' : ' servings');

/** "Meals eaten" for a day: each meal with its foods and calories. */
// A day with food shows two buttons: the workout (done or planned) and the meals.
function dayTabs(food, workout) {
  if (!food.length) return workout;
  resetSegTabs('day');
  return segTabs('day', [{ label: 'Workout', body: workout }, { label: 'Meals', body: mealsEaten(food) }]);
}

function mealsEaten(food) {
  if (!food.length) return '';
  return html`<section class="day-section day-meals"><header class="day-section-head"><h3>Meals eaten</h3><small>${foodKcalText(food)} kcal</small></header>${macroLine(food)}
    ${MEALS.filter(meal => food.some(row => row.meal === meal)).map(meal => { const rows = food.filter(row => row.meal === meal); return html`<div class="day-meal"><div class="day-meal-head"><b>${meal}</b><small>${foodKcalText(rows)} kcal</small></div>
      <ul>${rows.map(row => html`<li><span>${row.name}</span><small>${portionText(row)} · ${rowKcal(row)} kcal</small></li>`)}</ul></div>`; })}</section>`;
}

/** Overall rank after a trained day, or null. */
export const rankOn = ds => dayRanks().get(ds) || null;

function rankLine(ds) {
  const rank = dayRanks().get(ds);
  return rank ? html`<p class="day-rank" data-rank-color="${rank.color}">${rankBadge(rank, 'mini')}<span>Rank after this day<b>${rank.name}</b></span></p>` : '';
}
const paintDayRank = sheet => sheet.querySelectorAll('[data-rank-color]').forEach(node => node.style.setProperty('--rank-color', node.dataset.rankColor));

export async function openDay(ds) {
  const planned = plannedOn(state, ds);
  const logs = state.logs[ds] || [];
  const today = ymd();
  const food = foodOn(ds);
  if (logs.length) {
    const action = await openSheet({
      title: fmtLong(ds),
      subtitle: (logs.length === 1 ? '1 workout logged' : logs.length + ' workouts logged') + (food.length ? ' · ' + foodKcalText(food) + ' kcal eaten' : ''),
      className: 'day-sheet',
      body: dayTabs(food, html`${rankLine(ds)}<h3 class="day-section-title">Exercises done</h3>${logs.map((s) => html`
        <section class="log-session">
          <header class="log-head"><div><h3>${s.day}</h3>${s.duration ? html`<small>${fmtClock(s.duration)}</small>` : ''}</div>
            <button type="button" class="btn btn-soft btn-sm" data-recap="${sessionKey(ds,s)}" aria-label="Recap for ${s.day}">${icons.sparkle} Recap</button></header>

          ${s.exercises.map((e) => html`<div class="log-ex"><b>${exerciseDisplayName(e.name)}${e.attachment && e.attachment!=='none' ? ' · '+attachmentLabel(e) : ''}${gripLabel(e) ? ' · '+gripLabel(e) : ''}</b>
            ${e.bodyWeightKg != null ? html`<p class="muted small">Body weight ${e.bodyWeightKg} kg</p>` : ''}
            ${e.warmups?.length ? html`<section class="log-warmups" aria-label="Warm-ups"><small class="muted">Warm-ups</small>${historySets(e, e.warmups)}</section>` : ''}
            ${e.sets.length ? html`${e.warmups?.length ? html`<small class="muted">Working sets</small>` : ''}${historySets(e, e.sets)}` : ''}</div>`)}
          <div class="btn-row">
            <button type="button" class="btn btn-soft btn-sm" data-edit="${sessionKey(ds, s)}" data-name="${s.day}">${icons.edit} Edit</button>
            <button type="button" class="btn btn-ghost btn-sm danger" data-del="${sessionKey(ds, s)}" data-name="${s.day}">${icons.trash} Delete</button>
          </div>
        </section>`)}`),
      actions: ds <= today ? [{ label: 'Log another workout', tone: 'secondary', value: { add: true } }] : [],
      onMount: (sheet, close) => {
        paintDayRank(sheet);
        sheet.querySelectorAll('[data-recap]').forEach(b => { b.onclick = () => openWorkoutRecap(ds, b.dataset.recap); });
        sheet.querySelectorAll('[data-edit]').forEach((b) => { b.onclick = () => close({ edit: b.dataset.edit, name: b.dataset.name }); });
        sheet.querySelectorAll('[data-del]').forEach((b) => { b.onclick = () => close({ del: b.dataset.del, name: b.dataset.name }); });

      },
    });
    if (!action) return;
    if (action.edit) openSession(action.name, ds, { key: action.edit });
    if (action.add) { const n = await pickWorkout(ds); if (n) openSession(n, ds, { fresh: true }); }
    if (action.del && await confirmDialog(`The ${action.name} workout on ${fmtLong(ds)} will be deleted${account.user ? ' from all your devices' : ''}.`, { title: 'Delete this workout?', ok: 'Delete', danger: true })) {
      const removed = deleteSession(ds, action.del);
      toast('Workout deleted.', { action: removed ? { label: 'Undo', onClick: () => restoreSession(ds, removed) } : null });
    }
    return;
  }
  if (!planned) {
    const label = freestyleOn(state.settings.weekPlan) && ds >= today ? 'No workout scheduled' : 'Rest day';
    if (ds > today) { toast(label); return; }
    if (food.length) {
      const action = await openSheet({ title: fmtLong(ds), subtitle: label + ' · ' + foodKcalText(food) + ' kcal eaten', className: 'day-sheet',
        body: dayTabs(food, html`<p class="muted small">No exercises done.</p>`),
        actions: [{ label: 'Log workout', tone: 'secondary', value: 'log' }] });
      if (action !== 'log') return;
    }
    const n = await pickWorkout(ds);
    if (n) openSession(n, ds);
    return;
  }
  const list = state.workouts[planned] || [];
  const isBypass = !!state.bypass[ds];
  const action = await openSheet({
    title: fmtLong(ds),
    subtitle: planned + (isBypass ? ' · bypass day' : '') + (food.length ? ' · ' + foodKcalText(food) + ' kcal eaten' : ''),
    className: 'day-sheet',
    body: dayTabs(food, html`${food.length ? html`<h3 class="day-section-title">Planned exercises</h3>` : ''}<div class="list">${list.map((e) => html`<div class="row"><div class="row-main"><b>${exerciseDisplayName(e.name)}${e.attachment && e.attachment!=='none' ? ' · '+attachmentLabel(e) : ''}${gripLabel(e) ? ' · '+gripLabel(e) : ''}</b><small>${categoryLabel(e.cat)}</small></div><span class="row-end muted">${displaySets(e)} sets${e.unilateral ? ' · L/R' : ''}</span></div>`)}</div>`),
    actions: [
      ...(ds <= today ? [{ label: list.length ? 'Log ' + planned : 'Log workout', tone: 'primary', value: 'start' }] : []),
      { label: isBypass ? 'Remove bypass' : 'Mark as bypass day', tone: 'ghost', value: 'bypass' },
    ],
  });
  if (action === 'start') {
    const routine = list.length ? planned : await pickWorkout(ds);
    if (routine) openSession(routine, ds);
  }
  if (action === 'bypass') {
    setBypass(ds, !isBypass);
    toast(isBypass ? 'Bypass removed.' : 'Marked as bypass day.');
  }
}

export function initCalendar() {
  const page = $('page-stats');
  on(page, 'click', '[data-calendar-panel] [data-day]', (e, b) => openDay(b.dataset.day));
  on(page, 'click', '[data-older-years]', () => {
    const first = activityYears(state.logs, state.bypass)[shownYears];
    shownYears += 10;
    const calendar = page.querySelector('[data-calendar-panel]');
    if (!calendar) return;
    render(calendar.parentElement, calendarPanel());
    paintCalendar(calendar.parentElement);
    const next = page.querySelector(`[data-calendar-date="${first}"]`);
    next?.focus({ preventScroll: true }); next?.scrollIntoView({ block: 'center' });
  });
  // The last day the user was on keeps its month's tab stop, also while a
  // sheet is open or focus is elsewhere when a refresh lands.
  page.addEventListener('focusin', (e) => { const d = e.target.closest?.('[data-calendar-panel] [data-day]'); if (d) { chosenDay[d.dataset.day.slice(0, 7)] = d.dataset.day; chosenYearDay[d.dataset.day.slice(0, 4)] = d.dataset.day; } });
  on(page, 'click', '[data-calendar-date]', async (event, button) => {
    const year = button.dataset.calendarDate, min = year + '-01-01', max = year === ymd().slice(0, 4) ? ymd() : year + '-12-31';
    const owner = account.user?.id || null;
    const previous = chosenYearDay[year];
    const date = await promptDialog({ title: 'Choose a date', label: 'Date', type: 'date', value: previous >= min && previous <= max ? previous : max, input: { min, max }, ok: 'Open day',
      hint: 'Open a day to view or log a workout.', validate: value => canonicalLogDate(value) === value && value >= min && value <= max ? '' : 'Choose a valid date in ' + year + ' up to today.' });
    if (date && (account.user?.id || null) === owner) { chosenYearDay[year] = date; openDay(date); }
  });
}

export function friendCalendar(member, viewer, { readMonth, isCurrent = () => account.user?.id === viewer } = {}) {
  const now = new Date();
  let month = new Date(now.getFullYear(), now.getMonth(), 1);
  let schedule = new Map(), days = new Map();
  let panel, rail, idle, railResize, railWidth = 0;
  const paint = () => rail?.querySelectorAll('[data-rank-color]').forEach(cell => cell.style.setProperty('--rank-color', cell.dataset.rankColor));
  const loaded = new Map();
  const shift = offset => new Date(month.getFullYear(), month.getMonth() + offset, 1);

  function monthMarkup(date) {
    const year = date.getFullYear(), m = date.getMonth();
    const key = ymd(date), title = MONTHS[m] + ' ' + year;
    const result = loaded.get(key);
    const offset = mondayIndex(date.getDay());
    const length = new Date(year, m + 1, 0).getDate();
    const today = ymd();
    const cells = Array.from({length: offset + length}, (_, index) => {
      if (index < offset) return html`<span class="cal-cell empty" aria-hidden="true"></span>`;
      const day = index - offset + 1;
      const date = new Date(year, m, day), key = ymd(date);
      const count = Number(result?.counts?.get(key)) || 0;
      const planned = schedule.get(mondayIndex(date.getDay()));
      const names = [...new Set(result?.names?.get(key) || [])];
      const tag = count ? (names.length ? names.join(' + ') : count === 1 ? 'Trained' : count + ' workouts') : planned || '';
      const visibleTag = names.length > 1 ? workoutBadge(names[0], state.settings) + '+' + (names.length - 1) : tag;
      const rank = count && days.has(key) ? rankFromScore(days.get(key)) : null;
      const description = fmtLong(key) + (tag ? ' · ' + tag : '') + (rank ? ' · ' + rank.name : '');
      return html`<span class="cal-cell ${count ? 'logged' : planned ? 'planned' : 'rest'}${rank ? ' ranked' : ''}${key === today ? ' today' : ''}"${rank ? html` data-rank-color="${rank.color}" data-rank-step="${rank.division || 0}"` : ''} title="${description}"><span class="sr-only">${description}</span>${dayContent(day, rank, visibleTag ? html`<span class="cal-tag">${visibleTag}</span>` : '')}</span>`;
    });
    return html`<section class="friend-month" data-key="friend-month-${key}"${key === ymd(month) ? html` data-current-month` : ''} aria-label="${title}">
      <h4>${title}</h4>
      <div class="cal-dow" aria-hidden="true">${DOW_LETTER.map(d => html`<span>${d}</span>`)}</div>
      <div class="cal-grid friend-month-grid">${cells}</div>
      ${result?.error ? html`<button type="button" class="link-btn" data-retry-month="${key}">Could not load workouts. Try again</button>` : ''}
    </section>`;
  }

  const months = () => [-1, 0, 1].map(offset => monthMarkup(shift(offset)));
  const centerMonth = () => {
    if (rail?.clientWidth) rail.scrollLeft = rail.clientWidth;
  };

  async function load() {
    const key = ymd(month);
    if (loaded.has(key)) return;
    loaded.set(key, {});
    try {
      if (readMonth) {
        loaded.set(key,await readMonth(key));
      } else if (member === viewer) {
        // Your own profile reads this phone's workouts, so unsynced ones show too.
        const days = Object.entries(state.logs).filter(([date, list]) => date.startsWith(key.slice(0, 7)) && list?.length);
        loaded.set(key, { counts: new Map(days.map(([date, list]) => [date, list.length])), names: new Map(days.map(([date, list]) => [date, list.map(session => String(session.day || '').slice(0, 40)).filter(Boolean)])) });
        if (rail?.isConnected && isCurrent()) { render(rail, html`${months()}`); paint(); }
        return;
      } else {
        // Newer database: workout names per day; older one: counts only.
        let {data, error} = await supabase.rpc('member_calendar_days', {member, month_start: key});
        if (error) ({data, error} = await supabase.rpc('member_calendar', {member, month_start: key}));
        if (error) throw error;
        loaded.set(key, {
          counts: new Map((data || []).map(row => [row.workout_date, row.workouts])),
          names: new Map((data || []).map(row => [row.workout_date, (Array.isArray(row.names) ? row.names : []).filter(Boolean)])),
        });
      }
    } catch {
      loaded.set(key, {error: true});
    }
    if (loaded.size > 12) loaded.delete(loaded.keys().next().value);
    if (rail?.isConnected && isCurrent()) { render(rail, html`${months()}`); paint(); }
  }

  function move(offset) {
    if (!rail?.clientWidth) return;
    month = shift(offset);
    render(rail, html`${months()}`); paint();
    centerMonth();
    load();
  }

  return {
    /** The friend's shared rank snapshot: its days show the rank they had then. */
    ranks(details) {
      days = sharedRankDays(details);
      if (rail?.isConnected) { render(rail, html`${months()}`); paint(); }
    },
    markup(split) {
      schedule = new Map(split.flatMap(routine => routine.days.map(day => [day, routine.name])));
      return html`<section class="profile-calendar" data-profile-calendar data-key="profile-calendar">
        <div class="friend-month-nav"><h3>Workout calendar</h3>
          <button type="button" class="icon-btn" data-month-step="-1" aria-label="Previous month">‹</button>
          <button type="button" class="icon-btn" data-month-step="1" aria-label="Next month">›</button></div>
        <div class="friend-month-rail" tabindex="0" aria-label="Swipe or use arrow keys to change months">${months()}</div>
      </section>`;
    },
    connect(root) {
      if (!root || root === panel) return;
      panel = root;
      clearTimeout(idle);
      railResize?.disconnect();
      rail = root.querySelector('.friend-month-rail');
      paint();
      railWidth = rail.clientWidth;
      centerMonth();
      railResize = new ResizeObserver(() => {
        const width = rail?.clientWidth;
        if (width === railWidth) return;
        railWidth = width;
        centerMonth();
      });
      railResize.observe(rail);
      load();
      rail.addEventListener('scroll', () => {
        clearTimeout(idle);
        idle = setTimeout(() => {
          if (!rail?.isConnected || !rail.clientWidth) return;
          const offset = Math.round(rail.scrollLeft / rail.clientWidth) - 1;
          if (offset) move(offset);
        }, 120);
      }, {passive:true});
      rail.addEventListener('keydown', event => {
        if (event.target !== rail || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault();
        event.stopPropagation();
        move(event.key === 'ArrowLeft' ? -1 : 1);
      });
      on(root, 'click', '[data-month-step]', (event, button) => move(Number(button.dataset.monthStep)));
      on(root, 'click', '[data-retry-month]', (event, button) => {
        if (button.dataset.retryMonth !== ymd(month)) return;
        loaded.delete(ymd(month));
        load();
      });
    },
    close() { clearTimeout(idle); railResize?.disconnect(); panel = rail = null; },
  };
}
