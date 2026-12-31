import { bodyLoadMode, effectiveLoadKg, loggingWeightLabel } from '../domain/exercise-logging.js';
import { rankModel } from '../domain/rank-models.js';
import { segTabs, resetSegTabs } from './seg-tabs.js';
import {setupText} from '../domain/set-setup.js';
import { supabase } from '../cloud/client.js';
import { exerciseDisplayName } from '../domain/exercises.js';
import { attachmentLabel, gripLabel } from '../domain/attachments.js';
// Calendar: every month from the first log to six months ahead, with streak.
import { isSecondsTarget } from '../domain/measurement.js';
import { $, html, render, on, toast } from '../core/dom.js';
import { ymd, isYmd, fmtLong, mondayIndex, MONTHS, DOW_LETTER, fmtDuration, fmtClock } from '../core/dates.js';
import { state, setBypass, deleteSession, restoreSession, currentStrengthStats } from '../state.js';
import { account } from '../cloud/sync.js';
import { sessionKey, canonicalLogDate, usesSideRows } from '../domain/logs.js';
import { activityYears, yearActivity } from '../domain/calendar.js';
import { categoryLabel } from '../domain/catalog.js';
import { displaySets, workoutBadge, workoutSummary } from '../domain/plan.js';
import { freestyleOn } from '../domain/week-plan.js';
import { plannedOn } from '../domain/workout-launch.js';
import { openSession } from './session.js';
import { openWorkoutRecap } from './workout-recap.js';
import { openCalendarRecap, calendarDayContent as dayContent } from './calendar-recap.js';
import { initRecapAlerts } from './recap-alerts.js';
import { actionSheet, openSheet, confirmDialog, promptDialog } from './sheet.js';
import { routineCover, setupArtwork } from './exercise-guide.js';
import { tr } from './preferences.js';
import { icons, navIcons } from './icons.js';
import { chooseOption } from './choice.js';
import { rankBadge } from './strength.js';
import { dayGoals, diarySummary, foodOn, foodDays, foodKcalText, foodPortion, rowKcal, mealIcons, mealName } from './diet.js';
import { rankFromScore } from '../domain/ranks.js';
import { sharedRankDays } from '../domain/shared-ranks.js';

const MONTHS_AHEAD = 6;
const dayLabel = date => fmtLong(date) + (date.slice(0,4) === ymd().slice(0,4) ? '' : ' ' + date.slice(0,4));

function recapActions(period) {
  return html`<div class="cal-recap-actions" data-period="${period}">
    <button type="button" class="btn btn-soft" data-calendar-recap aria-haspopup="dialog">${icons.sparkle} ${tr('Recap','Rückblick')}</button>
    <button type="button" class="btn btn-soft" data-share-stats aria-haspopup="dialog">${icons.share} ${tr('Share stats','Teilen')}</button>
  </div>`;
}

const chosenDay = {}; // month (YYYY-MM) -> the day last visited there
const chosenYearDay = {};
let shownYears = 10, calendarOwner, rankCache, firstMonth;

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
    const tag = logged ? '' : bypass ? tr('Bypass','Pause') : planned ? workoutBadge(planned,state.settings) : '';
    const secs = logs.reduce((n, s) => n + (s.duration || 0), 0);
    const rank = logged ? ranks.get(ds) : null, food = ate.has(ds);
    const cls = ['cal-cell', planned ? 'planned' : 'rest', logged ? 'logged' : '', rank ? 'ranked' : '', food ? 'ate' : '', bypass ? 'bypass' : '', ds === today ? 'today' : '', ds > today ? 'future' : ''].filter(Boolean).join(' ');
    const label = fmtLong(ds) + ': ' + (logged ? 'trained ' + names.join(', ') + (rank ? ', rank ' + rank.name : '') : bypass ? 'bypass day' : planned || (freestyle && ds >= today ? 'no workout scheduled' : 'rest day')) + (secs ? ', ' + fmtDuration(secs) : '') + (food ? ', food logged' : '');
    // One tab stop per month (today, else the 1st); arrow keys move between days.
    // A day the user moved to keeps the month's tab stop across re-renders.
    const month = ds.slice(0, 7);
    const stop = chosen[month] ? ds === chosen[month] : ds === today || (d === 1 && !today.startsWith(month));
    const workout = badges ? html`<span class="cal-workout-badge">${badges}</span>` : tag ? html`<span class="cal-tag">${tag}</span>` : '';
    const summary = html`${food ? html`<span class="cal-food">${workout}${navIcons.diet}</span>` : workout}
      ${logged && secs ? html`<span class="cal-time">${shortTime(secs)}</span>` : ''}`;
    cells.push(html`<button type="button" class="${cls}" data-day="${ds}" data-key="day-${ds}"${rank ? html` data-rank-color="${rank.color}" data-rank-step="${rank.division || 0}"` : ''} tabindex="${stop ? '0' : '-1'}"><span class="sr-only">${label}</span>${dayContent(d, rank, summary)}</button>`);
  }
  return html`<section class="cal-month" data-month="${y}-${m}" data-key="month-${y}-${m}">
    <header class="cal-month-head"><h2><button type="button" class="link-btn" data-pick-month="${y*12+m}" aria-haspopup="dialog"
      aria-label="${tr('Choose month','Monat wählen')}, ${MONTHS[m]} ${y}">${MONTHS[m]} ${y}${icons.down}</button></h2>
      ${count ? html`<small>${count} ${count === 1 ? 'workout' : 'workouts'}${seconds ? ' · '+fmtDuration(seconds) : ''}</small>` : ''}</header>
    <div class="cal-dow" aria-hidden="true">${DOW_LETTER.map((l) => html`<span>${l}</span>`)}</div>
    <div class="cal-grid" data-grid role="group" aria-label="${MONTHS[m]} ${y}, use the arrow keys to move between days">${cells}</div>
    ${count ? recapActions(ymd(new Date(y,m,1)).slice(0,7)) : ''}</section>`;
}

function shortTime(sec) {
  const m = Math.round(sec / 60);
  return m >= 60 ? Math.floor(m / 60) + 'h' + (m % 60 ? String(m % 60).padStart(2, '0') : '') : m + 'm';
}

const monthIndex = date => date.getFullYear()*12 + date.getMonth();

function monthlyCalendar(now, today) {
  const current = monthIndex(now), end = current + MONTHS_AHEAD;
  const months = [], ranks = dayRanks(), ate = foodDays();
  for (let month = firstMonth ?? current; month <= end; month++) {
    months.push(monthGrid(Math.floor(month / 12), month % 12, today, chosenDay, ranks, ate));
  }
  return html`${months}`;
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
    ${model.trainedDays ? recapActions(String(year)) : ''}
  </section>`;
}

export function calendarPanel() {
  const now = new Date(), today = ymd(now), compact = state.settings.calendarView === 'years';
  const owner = account.user?.id || null;
  if (calendarOwner !== owner && !(account.user && !account.ready)) {
    calendarOwner = owner; shownYears = 10; firstMonth = undefined;
    for (const key of Object.keys(chosenDay)) delete chosenDay[key];
    for (const key of Object.keys(chosenYearDay)) delete chosenYearDay[key];
  }
  const years = compact ? activityYears(state.logs, state.bypass, today) : [];
  const newYear = now.getMonth() === 0 && Object.keys(state.logs).some(date =>
    isYmd(date) && date.startsWith((now.getFullYear()-1)+'-') && state.logs[date]?.length && canonicalLogDate(date) === date);
  return html`<div data-calendar-panel>
    ${newYear ? html`<button type="button" class="btn btn-soft btn-block cal-journey" data-open-journey="${now.getFullYear()-1}" aria-haspopup="dialog">
      ${icons.sparkle} ${tr('Your New Year recap','Dein Neujahrsrückblick')} ${icons.chevron}</button>` : ''}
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
    subtitle: dayLabel(date),
    className:'schedule-choices log-workout-picker', layout:'schedule',
    options: names.map(name => ({ value:name, label:name, description:workoutSummary(state.workouts[name]),
      badge:routineCover(name,state.workouts[name][0],state.settings) })),
  });
  return name && owner === account.user?.id && state.workouts[name]?.length ? name : null;
}

function historySets(exercise, sets) {
  const timed = isSecondsTarget(exercise.target);
  const perSide = usesSideRows(exercise);
  const rows = [];
  sets.forEach((set, index) => {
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
    let result = `${set.r || '–'} ${timed ? 's' : Number(set.r) === 1 ? 'rep' : 'reps'}${weight ? ' · ' + weight : ''}${estimate}`;
    if (perSide && set.w === '' && set.r === '' && !set.done) result = 'No entry';
    const text = side + result + (set.setup ? ' · '+setupText(set.setup) : '');
    const previous = rows.at(-1);
    // Keep side labels, notes, setup changes and unfinished sets in their original positions.
    const groupable = set.done && !set.note && !perSide && !side;
    if (groupable && previous?.groupable && previous.text === text) previous.count++;
    else rows.push({text, count:1, groupable, done:set.done, note:set.note});
  });
  return html`<ol class="log-sets">${rows.map(row => html`<li>
    ${row.count > 1 ? html`<strong>${row.count} × </strong>` : ''}${row.text}${row.done ? '' : html`<em> · ${tr('Unfinished','Offen')}</em>`}
    ${row.note ? html`<small>${icons.edit}${row.note}</small>` : ''}</li>`)}</ol>`;
}

function dayExercise(e, logged) {
  const setup = [e.attachment && e.attachment !== 'none' && attachmentLabel(e), gripLabel(e)].filter(Boolean);
  const details = logged
    ? [...setup, e.bodyWeightKg != null && `Body weight ${e.bodyWeightKg} kg`]
    : [categoryLabel(e.cat), ...setup, e.unilateral && 'L/R'];
  const count = logged ? null : displaySets(e);
  return html`<div class="log-ex">
    ${setupArtwork('exercise',e.name,e.attachment,{grip:e.grip})}
    <div><b>${exerciseDisplayName(e.name)}</b>
      ${details.some(Boolean) ? html`<small>${details.filter(Boolean).join(' · ')}</small>` : ''}
      ${logged && e.warmups?.length ? html`<section class="log-warmups" aria-label="Warm-ups"><small>Warm-ups</small>${historySets(e,e.warmups)}</section>` : ''}
      ${logged && e.sets.length ? html`${e.warmups?.length ? html`<small>Working sets</small>` : ''}${historySets(e,e.sets)}` : ''}
    </div>
    ${logged ? '' : html`<span class="log-target">${e.target ? `${count} × ${e.target}` : `${count} ${count === 1 ? 'set' : 'sets'}`}</span>`}
  </div>`;
}

const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];

function daySubtitle(icon, status, food) {
  return html`<span class="day-overview">
    <span>${icon}${status}</span>
    ${food.length ? html`<span>${icons.flame}${foodKcalText(food)} kcal</span>` : ''}
  </span>`;
}

function dayTabs(date, food, workout) {
  if (!food.length) return workout;
  resetSegTabs('day');
  return segTabs('day', [{ label: 'Workout', body: workout }, { label: 'Meals', body: mealsEaten(date,food) }]);
}

function mealsEaten(date,food) {
  const {goals,dayTarget} = dayGoals(date);
  return html`<section class="day-meals">
    ${diarySummary(food,goals,true,date,dayTarget)}
    ${MEALS.map(meal=>{
      const rows = food.filter(row=>row.meal===meal);
      if (!rows.length) return '';
      return html`<section class="day-meal">
        <header class="day-meal-head"><h3>${mealIcons[meal]}${mealName(meal)}</h3><small>${foodKcalText(rows)} kcal</small></header>
        <ul>${rows.map(row=>html`<li><span>${row.name}<small>${foodPortion(row)}</small></span>
          ${rows.length > 1 ? html`<small>${rowKcal(row)} kcal</small>` : ''}</li>`)}</ul>
      </section>`;
    })}
  </section>`;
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
      title: dayLabel(ds),
      subtitle: daySubtitle(icons.check,logs.length === 1 ? '1 workout logged' : logs.length + ' workouts logged',food),
      className: 'day-sheet',
      body: dayTabs(ds,food, html`${logs.map(s => html`
        <section class="log-session">
          <header class="log-head"><div><h3>${s.day}</h3>
            <small>${s.duration ? html`<span class="day-duration">${icons.clock}${fmtClock(s.duration)}</span>` : ''}
              <span>${s.exercises.length} ${s.exercises.length===1?'exercise':'exercises'}</span></small></div>
            <button type="button" class="btn btn-soft btn-sm" data-recap="${sessionKey(ds,s)}" aria-label="Recap for ${s.day}">${icons.sparkle} Recap</button>
            <button type="button" class="more-trigger" data-log-options="${sessionKey(ds,s)}" aria-haspopup="dialog" aria-label="${tr('More options for','Mehr Optionen für')} ${s.day}">${icons.more}</button>
          </header>
          ${s.exercises.map(e => dayExercise(e,true))}
        </section>`)}${rankLine(ds)}`),
      actions: ds <= today ? [{ label: html`${icons.plus} Log another workout`, tone: 'secondary', value: { add: true } }] : [],
      onMount: (sheet, close) => {
        paintDayRank(sheet);
        sheet.querySelectorAll('[data-recap]').forEach(b => { b.onclick = () => openWorkoutRecap(ds, b.dataset.recap); });
        sheet.querySelectorAll('[data-log-options]').forEach(button => {
          button.onclick = async () => {
            const key = button.dataset.logOptions, owner = account.user?.id;
            const session = state.logs[ds]?.find(log => sessionKey(ds, log) === key);
            if (!session) return;
            const choice = await actionSheet(button,session.day,[
              {key:'edit', label:tr('Edit workout','Training bearbeiten'), icon:icons.edit},
              {key:'del', label:tr('Delete workout','Training löschen'), icon:icons.trash, danger:true},
            ],dayLabel(ds));
            if (!choice || owner !== account.user?.id || !state.logs[ds]?.some(log => sessionKey(ds,log) === key)) return;
            close({[choice]:key, name:session.day});
          };
        });
      },
    });
    if (!action) return;
    if (action.edit) openSession(action.name, ds, { key: action.edit });
    if (action.add) { const n = await pickWorkout(ds); if (n) openSession(n, ds, { fresh: true }); }
    if (action.del && await confirmDialog(`The ${action.name} workout on ${dayLabel(ds)} will be deleted${account.user ? ' from all your devices' : ''}.`, { title: 'Delete this workout?', ok: 'Delete', danger: true })) {
      const removed = deleteSession(ds, action.del);
      toast('Workout deleted.', { action: removed ? { label: 'Undo', onClick: () => restoreSession(ds, removed) } : null });
    }
    return;
  }
  if (!planned) {
    const label = freestyleOn(state.settings.weekPlan) && ds >= today ? 'No workout scheduled' : 'Rest day';
    if (ds > today) { toast(label); return; }
    if (food.length) {
      const action = await openSheet({ title: dayLabel(ds), subtitle: daySubtitle(icons.moon,label,food), className: 'day-sheet',
        body: dayTabs(ds,food, html`<p class="day-empty">${icons.dumbbell} No workout logged</p>`),
        actions: [{ label: html`${icons.plus} Log workout`, tone: 'secondary', value: 'log' }] });
      if (action !== 'log') return;
    }
    const n = await pickWorkout(ds);
    if (n) openSession(n, ds);
    return;
  }
  const list = state.workouts[planned] || [];
  const isBypass = !!state.bypass[ds];
  const action = await openSheet({
    title: dayLabel(ds),
    subtitle: daySubtitle(isBypass ? icons.shield : navIcons.calendar,isBypass ? 'Bypass day' : 'Planned workout',food),
    className: 'day-sheet',
    body: dayTabs(ds,food, html`<section class="log-plan">
      <header class="log-head"><div><h3>${planned}</h3>
        <small>${list.length ? workoutSummary(list) : 'No exercises planned'}</small></div></header>
      ${list.map(e=>dayExercise(e,false))}
    </section>`),
    actions: [
      ...(ds <= today ? [{ label: html`${icons.plus} Log workout`, tone: 'primary', value: 'start' }] : []),
      { label: isBypass ? html`${icons.undo} Undo bypass` : html`${icons.shield} Bypass day`, tone: 'secondary', value: 'bypass' },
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
  initRecapAlerts(openCalendarRecap);
  const page = $('page-stats');
  on(page,'click','[data-open-journey]',(_,button)=>openCalendarRecap(button.dataset.openJourney));
  on(page, 'click', '.cal-recap-actions button', (_,button) =>
    openCalendarRecap(button.parentElement.dataset.period, button.hasAttribute('data-share-stats')));
  on(page, 'click', '[data-calendar-panel] [data-day]', (e, b) => openDay(b.dataset.day));
  on(page, 'click', '[data-pick-month]', async (_, button) => {
    const owner = account.user?.id, current = monthIndex(new Date());
    const dates = [...Object.keys(state.logs),...Object.keys(state.bypass),...foodDays()];
    let first = current;
    for (const date of dates) {
      if (isYmd(date) && canonicalLogDate(date) === date) first = Math.min(first, Number(date.slice(0,4))*12 + Number(date.slice(5,7)) - 1);
    }
    const options = [];
    for (let month = first; month <= current + MONTHS_AHEAD; month++) {
      options.push({value:month, label:MONTHS[month%12]+' '+Math.floor(month/12),
        description:month === current ? tr('This month','Dieser Monat') : ''});
    }
    const selected = await chooseOption({trigger:button, title:tr('Choose month','Monat wählen'), selected:Number(button.dataset.pickMonth),
      className:'schedule-choices month-picker', layout:'schedule', options});
    if (selected == null || !button.isConnected || owner !== account.user?.id) return;
    firstMonth = selected === current ? undefined : selected;
    const panel = page.querySelector('[data-calendar-panel]').parentElement;
    render(panel,calendarPanel());
    paintCalendar(panel);
    window.scrollTo(0,0);
    panel.querySelector('[data-pick-month]')?.focus({preventScroll:true});
  });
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
        <div class="friend-month-nav"><h3>${navIcons.calendar}Workout calendar</h3>
          <button type="button" class="icon-btn" data-month-step="-1" aria-label="Previous month">${icons.back}</button>
          <button type="button" class="icon-btn" data-month-step="1" aria-label="Next month">${icons.chevron}</button></div>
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
