import { streakBadge } from './streak.js';
// Today: this week, today's workout and what is coming up.
import { $, html, render, on, busyAttr } from '../core/dom.js';
import { ymd, fmtLong, fmtShort, mondayIndex, addDays, startOfWeek, DOW, MONTHS, fmtClock, relativeDay } from '../core/dates.js';
import { go, refresh } from '../core/router.js';
import { state, restImage } from '../state.js';
import { workoutSummary, workoutBadge, scheduleOn, displaySets, estimateMinutes, deloadWorkout } from '../domain/plan.js';
import { exerciseDisplayName, sameExercise } from '../domain/exercises.js';
import { isSecondsTarget, measurement } from '../domain/measurement.js';
import { openSession, getActive } from './session.js';
import { pickWorkout, openDay, rankOn } from './calendar.js';
import { rankBadge } from './strength.js';
import { icons } from './icons.js';
import { gymDatesTeaser } from './gym-dates.js';
import { sessionKey, workingSetProgress, bestCompletedWeight } from '../domain/logs.js';
import { refreshCalendarData } from '../cloud/sync.js';
import { listen, emit, read, KEYS } from '../core/store.js';
import { todayFuel, showDietSection, eveningReminder, setEveningReminder } from './diet.js';
import { openSheet } from './sheet.js';

// Coming up starts with one week; each "Show more days" doubles it (7 → 14 → 28 → 56).
const UPCOMING_START = 7, UPCOMING_MAX = 56;
let upcomingDays = UPCOMING_START;
const DAY_MS = 86400000;
const plural = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);

function loggedOn(date, day) {
  return (state.logs[date] || []).some((s) => !day || s.day === day);
}

/** Done, planned, missed (a planned day that passed without a log or bypass) or rest. */
function dayStatus(date, planned, today) {
  const done = loggedOn(date), bypass = !!state.bypass[date];
  const missed = !!planned && !done && !bypass && date < today;
  const label = done ? 'completed' : missed ? 'missed ' + planned : planned || 'rest day';
  const cls = ['week-day', planned ? 'planned' : 'rest', done ? 'done' : '', missed ? 'missed' : '', bypass ? 'bypass' : '', date === today ? 'today' : ''].filter(Boolean).join(' ');
  return { done, cls, label };
}

// Restored from the pre-module weekStripHTML design (e863676).
function weekStrip() {
  const start = startOfWeek(), today = ymd();
  if (state.settings.weekStyle === 'boxes') return boxWeek(start, today);
  return html`<ol class="week" aria-label="This week" data-key="week">${DOW.map((day, i) => {
    const date = ymd(addDays(start, i)), planned = scheduleOn(state.schedule, state.scheduleHistory, date)[i];
    const { done, cls, label } = dayStatus(date, planned, today);
    const name = (state.logs[date] || []).at(-1)?.day || planned;
    return html`<li><button type="button" class="${cls}" data-week-day="${date}" aria-label="${day + ': ' + label}"${date === today ? html` aria-current="date"` : ''}><span class="wd-letter" aria-hidden="true">${day.slice(0, 1)}</span><span class="wd-dot" aria-hidden="true">${done ? icons.check : planned ? '' : icons.minus}</span><span class="wd-initial" aria-hidden="true">${name ? workoutBadge(name, state.settings) : ''}</span></button></li>`;
  })}</ol>`;
}

function boxWeek(start, today) {
  const end = addDays(start, 6);
  const range = start.getMonth() === end.getMonth() ? `${start.getDate()}–${end.getDate()} ${MONTHS[end.getMonth()].slice(0, 3)}` : `${start.getDate()} ${MONTHS[start.getMonth()].slice(0, 3)} – ${end.getDate()} ${MONTHS[end.getMonth()].slice(0, 3)}`;
  return html`<section class="week-box-card" data-key="week"><div class="week-box-heading"><h2>This week</h2><span>${range}</span></div><ol class="week week-boxes" aria-label="This week">${DOW.map((day, i) => {
    const d = addDays(start, i), date = ymd(d), planned = scheduleOn(state.schedule, state.scheduleHistory, date)[i];
    const { cls, label } = dayStatus(date, planned, today);
    const name = (state.logs[date] || []).at(-1)?.day || planned;
    return html`<li><button type="button" class="${cls}" data-week-day="${date}" aria-label="${day + ': ' + label}"${date === today ? html` aria-current="date"` : ''}><span class="wd-letter" aria-hidden="true">${day.slice(0, 3)}</span><span class="wd-num" aria-hidden="true">${d.getDate()}</span><span class="wd-workout${name ? '' : ' wd-rest'}" aria-hidden="true">${name ? workoutBadge(name, state.settings) : '–'}</span></button></li>`;
  })}</ol></section>`;
}

/** "Trained X of Y planned days this week" as a small ring, with a key for the week strip. */
function weekGoal() {
  const start = startOfWeek(), today = ymd();
  let planned = 0, trained = 0, left = 0;
  for (let i = 0; i < 7; i++) {
    const date = ymd(addDays(start, i)), p = scheduleOn(state.schedule, state.scheduleHistory, date)[i], done = loggedOn(date);
    if (p) planned++;
    if (done) trained++;
    if (p && !done && !state.bypass[date] && date >= today) left++;
  }
  if (!planned && !trained) return '';
  const pct = planned ? Math.min(100, Math.round(trained / planned * 100)) : 100;
  const reached = planned && trained >= planned;
  const title = planned ? `Trained ${trained} of ${plural(planned, 'planned day')}` : `Trained ${plural(trained, 'day')}`;
  const note = reached ? 'Week goal reached' : planned ? (left ? plural(left, 'planned day') + ' left this week' : 'This week') : 'Nothing planned this week';
  return html`<section class="week-goal${reached ? ' reached' : ''}" data-key="week-goal" aria-label="Weekly goal">
    <span class="wg-ring" aria-hidden="true"><svg viewBox="0 0 36 36"><circle class="wg-track" cx="18" cy="18" r="15" pathLength="100"></circle><circle class="wg-fill" cx="18" cy="18" r="15" pathLength="100" stroke-dasharray="${pct} 100" transform="rotate(-90 18 18)"></circle></svg><b>${trained}/${planned || trained}</b></span>
    <span class="wg-text"><b>${title}</b><small>${note}</small></span>
    <span class="wg-key" aria-hidden="true"><i class="wg-done"></i>Done<i class="wg-planned"></i>Planned<i class="wg-missed"></i>Missed</span></section>`;
}

/** The best completed set of an exercise in the latest workout that logged it, as text. */
function lastTopSet(name) {
  const dates = Object.keys(state.logs).filter(date => date <= ymd()).sort().reverse();
  for (const date of dates) {
    for (const session of [...(state.logs[date] || [])].reverse()) {
      for (const entry of session.exercises || []) {
        if (!sameExercise(entry.name, name)) continue;
        const sets = (entry.sets || []).filter(set => set?.done && parseFloat(set.r) > 0);
        if (!sets.length) continue;
        if (isSecondsTarget(entry.target)) return Math.max(...sets.map(set => parseFloat(set.r))) + ' s';
        const top = sets.reduce((best, set) => {
          const w = parseFloat(set.w) || 0, r = parseFloat(set.r);
          return w > best.w || (w === best.w && r > best.r) ? { w, r } : best;
        }, { w: -1, r: 0 });
        return top.w > 0 ? `${top.w} kg × ${top.r}` : plural(top.r, 'rep');
      }
    }
  }
  return '';
}

/** Exercises whose heaviest completed weight today beats every earlier workout. */
function personalBests(today, sessions) {
  const before = Object.fromEntries(Object.entries(state.logs).filter(([date]) => date < today));
  const found = new Map();
  for (const session of sessions) {
    for (const entry of session.exercises || []) {
      if (isSecondsTarget(entry.target)) continue;
      const now = bestCompletedWeight({ [today]: [session] }, entry), was = bestCompletedWeight(before, entry);
      const name = exerciseDisplayName(entry.name);
      if (was > 0 && now > was && now > (found.get(name) || 0)) found.set(name, now);
    }
  }
  return [...found];
}

/** Rank movement from the last trained day before today, or null. */
function rankChange(today) {
  const now = rankOn(today);
  if (!now) return null;
  const earlier = Object.keys(state.logs).filter(date => date < today).sort().reverse();
  for (const date of earlier) {
    const was = rankOn(date);
    if (!was) continue;
    if (was.score === now.score) return null;
    const totalLP = score => Math.min(700, score) * 4 + Math.max(0, score - 700);
    const lp = totalLP(now.score) - totalLP(was.score);
    return { now, was, lp, moved: was.name !== now.name };
  }
  return null;
}

/** Saved today: time in the gym, sets, new bests and rank movement. */
function doneHero(today, logs, session, name) {
  const progress = logs.flatMap(workout => workout.exercises.map(workingSetProgress));
  const sets = progress.reduce((n, e) => n + e.done, 0);
  const partial = progress.reduce((n, e) => n + e.partial, 0);
  const seconds = logs.reduce((n, workout) => n + (workout.duration || 0), 0);
  const bests = personalBests(today, logs);
  const rank = rankOn(today), change = rankChange(today);
  const changeText = change && (change.moved ? 'from ' + change.was.name : 'rank points');
  return html`<section class="card hero-card done" data-key="hero">
    <p class="eyebrow">${icons.check} ${logs.length > 1 ? logs.length + ' workouts saved' : 'Workout saved'}</p>
    <h2 class="hero-title">${session.day}</h2>
    ${rank ? html`<p class="hero-rank" data-rank-color="${rank.color}">${rankBadge(rank, 'cal')}<span>${rank.name}</span></p>` : ''}
    <ul class="post-stats" aria-label="Workout summary">
      ${seconds ? html`<li><b>${fmtClock(seconds)}</b> <small>in the gym</small></li>` : ''}
      <li><b>${sets}</b> <small>${sets === 1 ? 'completed set' : 'completed sets'}${partial ? ' · ' + partial + ' one-sided' : ''}</small></li>
      <li class="${bests.length ? 'post-pr' : ''}"><b>${bests.length}</b> <small>${bests.length === 1 ? 'new best' : 'new bests'}</small></li>
      ${change ? html`<li class="${change.lp > 0 ? 'post-up' : ''}"><b>${change.moved ? (change.lp > 0 ? 'Rank up' : 'Rank down') : (change.lp > 0 ? '+' : '') + change.lp + ' LP'}</b> <small>${changeText}</small></li>` : ''}
    </ul>
    ${bests.length ? html`<p class="post-bests">${bests.map(([lift, kg]) => lift + ' ' + kg + ' kg').join(' · ')}</p>` : ''}
    <div class="btn-row"><button type="button" class="btn btn-soft" data-start="${session.day}" data-session-key="${sessionKey(today, session)}" data-key="hero-action">View or edit</button>
      ${name && name !== session.day && state.workouts[name]?.length ? html`<button type="button" class="btn btn-primary" id="startToday" data-start="${name}">View ${name}</button>` : ''}</div></section>`;
}

const REST_TIPS = [
  'Aim for 7 to 9 hours of sleep tonight. Muscles rebuild while you rest.',
  'A 20 to 30 minute easy walk keeps blood moving to tired muscles.',
  'Spread protein over your meals today to help recovery.',
  'Drink water steadily through the day, not all at once.',
  'Ten minutes of light stretching or mobility work loosens stiff joints.',
  'Easy movement beats sitting still. Keep it light and enjoyable.',
  'Sore today? That is normal. Gentle movement helps more than total rest.',
];

/** The next planned workout after today, within a week: { date, name } or null. */
function nextWorkout() {
  for (let i = 1; i <= 7; i++) {
    const d = addDays(new Date(), i), name = state.schedule[mondayIndex(d.getDay())];
    if (name) return { date: ymd(d), d, name };
  }
  return null;
}

function restHero() {
  const today = ymd();
  const dayOfYear = Math.floor((new Date(today + 'T12:00:00') - new Date(today.slice(0, 4) + '-01-01T12:00:00')) / DAY_MS);
  const tip = REST_TIPS[dayOfYear % REST_TIPS.length];
  const next = nextWorkout();
  const list = next ? state.workouts[next.name] || [] : [];
  return html`<section class="card hero-card rest" data-key="hero">
    <img class="rest-img" src="${restImage()}" alt="Rest day">
    <div class="rest-footer"><h2>Rest day</h2>
    <div class="btn-row"><button type="button" class="btn train-anyway" aria-haspopup="dialog" data-log-any>Train anyway</button></div></div>
    <div class="rest-extra"><p class="rest-tip"><b>Recovery tip</b>${tip}</p>
      <p class="rest-next">${next ? html`<b>${relativeDay(next.d) === 'Tomorrow' ? 'Tomorrow' : 'Next · ' + relativeDay(next.d)}</b><span>${next.name}${list.length ? ' · ' + workoutSummary(list) : ''}</span>` : html`<b>Next</b><span>Nothing planned this week</span>`}</p></div></section>`;
}

function hero() {
  const today = ymd(), name = state.schedule[mondayIndex(new Date().getDay())];
  const logs = state.logs[today] || [];
  const active = getActive();
  const running = active?.date === today;
  if (running) {
    return html`<section class="card hero-card" data-key="hero">
      <p class="eyebrow">Workout running</p><h2 class="hero-title">${active.day}</h2>
      <button type="button" class="btn btn-primary" id="startToday" data-start="${active.day}" data-session-key="${active.key || ''}" data-key="hero-action">Resume workout</button></section>`;
  }
  const session = logs.filter(workout => workout.day === name).at(-1) || logs.at(-1);
  if (session) return doneHero(today, logs, session, name);
  if (!Object.keys(state.workouts).length) {
    return html`<section class="card hero-card onboarding" data-key="hero">
      <span class="setup-symbol" aria-hidden="true">${icons.dumbbell}</span>
      <h2>Ready to train?</h2><p>Set up a routine for your week.</p>
      <button type="button" class="btn btn-primary btn-block" data-go="plan">Set up my plan ${icons.chevron}</button></section>`;
  }
  if (!name) return restHero();
  const deload = !!state.settings.deloadWeek;
  const list = deload ? deloadWorkout(state.workouts[name]) : state.workouts[name] || [];
  const sets = list.reduce((n, e) => n + displaySets(e), 0), minutes = estimateMinutes(list);
  const last = lastDone(name, today);
  const facts = [plural(list.length, 'exercise'), plural(sets, 'set'), Number.isFinite(minutes) ? '≈ ' + minutes + ' min' : '', last ? 'last ' + fmtShort(last) : 'first time'].filter(Boolean);
  const shown = list; // three rows show; the rest scroll inside the list
  return html`<section class="card hero-card workout-ready" data-key="hero">
    <div class="ready-head"><p class="eyebrow">${deload ? 'Today’s workout · Deload week' : 'Today’s workout'}</p><h2 class="hero-title">${name}</h2>
      <p class="ready-facts">${facts.join(' · ')}</p></div>
    ${shown.length ? html`<ol class="ready-list${shown.length > 3 ? ' scrolls' : ''}"${shown.length > 3 ? html` tabindex="0" aria-label="${shown.length} exercises, scroll for more"` : ''}>${shown.map(e => {
      const top = lastTopSet(e.name);
      return html`<li><span class="ready-name"><span>${exerciseDisplayName(e.name)}</span><em class="ready-top">${top ? 'Last best ' + top : measurement(e) === 'seconds' ? 'Timed' : 'No sets yet'}</em></span><small>${displaySets(e)} × ${e.target || '—'}</small></li>`;
    })}</ol>` : ''}
    <div class="btn-row ready-actions"><button type="button" class="btn btn-primary ready-start" data-start-now="${name}" data-key="hero-start"${busyAttr(!list.length)}>${icons.play} Start workout</button>
      <button type="button" class="btn btn-soft" data-start="${name}" data-key="hero-action" id="startToday"${busyAttr(!list.length)}>View workout</button></div></section>`;
}

/** Unsaved sets from a workout left open (not the running one): offer to pick it up again. */
function resumeDrafts() {
  const drafts = read(KEYS.drafts, {}) || {}, active = getActive(), today = ymd();
  return Object.entries(drafts).map(([id, draft]) => ({ id, draft })).filter(({ draft }) => {
    if (!draft || typeof draft !== 'object' || !draft.ex || !draft.day || !draft.date || draft.date > today) return false;
    if (!String(draft.key || '').startsWith('new:') || Date.now() - (draft.active || 0) > DAY_MS) return false;
    if (active && active.key === draft.key && active.date === draft.date) return false;
    if (!draft.quick && !state.workouts[draft.day]) return false;
    return Object.values(draft.ex).flat().some(row => row && (row.done || String(row.w ?? '') !== '' || String(row.r ?? '') !== ''));
  }).sort((a, b) => (b.draft.active || 0) - (a.draft.active || 0));
}

function resumeBanner() {
  const [first] = resumeDrafts();
  if (!first) return '';
  const { id, draft } = first;
  const done = Object.values(draft.ex).flat().filter(row => row?.done).length;
  const today = ymd(), yesterday = ymd(addDays(new Date(), -1));
  const when = draft.date === today ? 'today' : draft.date === yesterday ? 'yesterday' : 'for ' + fmtShort(draft.date);
  return html`<section class="resume-banner" data-key="resume" aria-label="Unfinished workout">
    <span class="resume-text"><b>Unfinished: ${draft.day}</b><small>${done ? plural(done, 'set') + ' logged' : 'Sets entered'} ${when} · not saved</small></span>
    <button type="button" class="btn btn-primary" data-resume-draft="${id}">Resume</button></section>`;
}

/** After the reminder time (8 PM by default), a nudge for water and checklist items still open today. */
function eveningCheck() {
  const time = eveningReminder();
  if (!time) return '';
  const now = new Date(), [h, m] = time.split(':').map(Number);
  if (now.getHours() * 60 + now.getMinutes() < h * 60 + m) return '';
  const f = todayFuel(), waterLeft = f.tracksWater ? Math.max(0, f.waterGoal - f.water) : 0, open = f.checklistOpen;
  if (!waterLeft && !open.length) return '';
  return html`<section class="evening-card" data-key="evening" aria-label="Evening check-in">
    <div class="evening-head"><b>Evening check-in</b><button type="button" class="link-btn" data-evening-time>${time}</button></div>
    <ul>${waterLeft ? html`<li><button type="button" data-fuel="Water"><span>${waterLeft.toLocaleString()} ml water left</span>${icons.chevron}</button></li>` : ''}
      ${open.length ? html`<li><button type="button" data-fuel="Checklist"><span>${open.length === 1 ? open[0] : open.length + ' checklist items open'}</span>${icons.chevron}</button></li>` : ''}</ul></section>`;
}

/** Calories and water so far today; each opens its Meals section. */
function fuel() {
  const f = todayFuel();
  const meter = (section, label, value, goal, unit) => {
    const pct = goal ? Math.min(100, Math.round(value / goal * 100)) : 0;
    return html`<button type="button" class="fuel-item" data-fuel="${section}" aria-label="${label}: ${value.toLocaleString()} ${goal ? 'of ' + goal.toLocaleString() + ' ' : ''}${unit}. Open ${section}">
      <span class="fuel-label">${label}</span><span class="fuel-value"><b>${value.toLocaleString()}</b>${goal ? html`<small> / ${goal.toLocaleString()} ${unit}</small>` : html`<small> ${unit}</small>`}</span>
      <progress max="100" value="${pct}" aria-hidden="true"></progress></button>`;
  };
  return html`<section class="fuel-card" data-key="fuel" aria-label="Food and water today">
    ${meter('Overview', 'Eaten', f.kcal, f.kcalGoal, 'kcal')}${meter('Water', 'Water', f.water, f.waterGoal, 'ml')}</section>`;
}

/** The most recent day before `today` on which this workout was logged. */
function lastDone(name, today) {
  return Object.keys(state.logs).filter(date => date < today && (state.logs[date] || []).some(s => s.day === name)).sort().at(-1) || null;
}

/** One row per planned day; consecutive rest days in a week share one row. */
function upcoming() {
  const weeks = new Map(), now = new Date();
  for (let i = 1; i <= upcomingDays; i++) {
    const d = addDays(now, i), ds = ymd(d), idx = mondayIndex(d.getDay()), w = state.schedule[idx];
    const monday = ymd(startOfWeek(d));
    if (!weeks.has(monday)) weeks.set(monday, []);
    const items = weeks.get(monday), previous = items.at(-1);
    if (!w && previous?.rest) previous.days.push({ d, ds, idx });
    else items.push(w ? { w, d, ds, idx } : { rest: true, days: [{ d, ds, idx }] });
  }
  const row = (item) => {
    if (item.rest) {
      const first = item.days[0], last = item.days.at(-1), many = item.days.length > 1;
      const day = DOW[first.idx].slice(0, 3) + (many ? '–' + DOW[last.idx].slice(0, 3) : '');
      const dates = !many ? fmtShort(first.ds) : first.d.getMonth() === last.d.getMonth() ? first.d.getDate() + '–' + fmtShort(last.ds) : fmtShort(first.ds) + '–' + fmtShort(last.ds);
      return html`<li data-key="up-${first.ds}"><div class="up-row rest${many ? ' up-rest-group' : ''}"><span class="up-day"><b>${day}</b><small>${dates}</small></span>
        <span class="up-name">Rest<small>${many ? item.days.length + ' days' : ''}</small></span></div></li>`;
    }
    const { w, ds, idx } = item, done = loggedOn(ds, w);
    return html`<li data-key="up-${ds}"><button type="button" class="up-row${done ? ' done' : ''}" data-preview="${ds}"><span class="up-day"><b>${DOW[idx].slice(0, 3)}</b><small>${fmtShort(ds)}</small></span>
      <span class="up-name">${w}<small>${done ? 'Logged' : state.bypass[ds] ? 'Bypass day' : workoutSummary(state.workouts[w])}</small></span><span class="chev">${icons.chevron}</span></button></li>`;
  };
  return html`<div class="up-weeks" data-key="up-weeks">${[...weeks].map(([monday, items]) => {
      const sunday = ymd(addDays(new Date(monday + 'T12:00:00'), 6));
      return html`<section data-key="week-${monday}" aria-labelledby="up-week-${monday}">
        <h3 class="up-week-title sr-only" id="up-week-${monday}">${fmtShort(monday)} – ${fmtShort(sunday)}</h3>
        <ol class="up-list">${items.map(row)}</ol>
      </section>`;
    })}</div>
    ${upcomingDays < UPCOMING_MAX ? html`<button type="button" class="btn btn-ghost btn-block" data-more data-key="more">Show more days</button>` : ''}`;
}

export function renderToday() {
  const today = ymd();
  render($('page-today'), html`
    <header class="top" data-key="top"><div><h1>Today</h1><p class="today-date">${fmtLong(today)}</p></div>
      <div class="top-actions">${streakBadge()}
      <button type="button" class="icon-btn" data-open-settings aria-label="Settings">${icons.settings}</button></div></header>
    ${weekStrip()}
    ${weekGoal()}
    ${resumeBanner()}
    ${hero()}
    ${gymDatesTeaser()}
    ${eveningCheck()}
    ${fuel()}
    ${Object.keys(state.workouts).length ? html`<h2 class="sr-only" data-key="up-title">Coming up</h2>${upcoming()}` : ''}`);
  $('page-today').querySelectorAll('.hero-rank [data-rank-color], .hero-rank[data-rank-color]').forEach(node => node.style.setProperty('--rank-color', node.dataset.rankColor));
}

export function initToday() {
  const page = $('page-today');
  // The date is read when tapped, so a page left open overnight logs to the right day.
  on(page, 'click', '[data-start]', (e, b) => openSession(b.dataset.start, ymd(), { key: b.dataset.sessionKey || null }));
  // One tap: open today's workout and start its timer (it continues an unsaved draft of it).
  on(page, 'click', '[data-start-now]', (e, b) => {
    if (b.getAttribute('aria-disabled') === 'true') return;
    openSession(b.dataset.startNow, ymd(), { autoStart: true });
  });
  on(page, 'click', '[data-resume-draft]', (e, b) => {
    const draft = (read(KEYS.drafts, {}) || {})[b.dataset.resumeDraft];
    if (draft?.day && draft.date) openSession(draft.day, draft.date, { key: draft.key });
    else renderToday();
  });
  listen('gym:workouts-synced', () => { if (page.classList.contains('active')) renderToday(); });
  listen('gym:account', () => { if (page.classList.contains('active')) renderToday(); });
  // Upcoming days can be previewed (and marked as bypass) but not logged in advance.
  on(page, 'click', '[data-preview]', (e, b) => {
    const date = b.dataset.preview;
    const name = state.schedule[mondayIndex(new Date(date + 'T12:00:00').getDay())];
    if (name) openSession(name, date);
  });
  on(page, 'click', '[data-week-day]', (e, b) => {
    const date = b.dataset.weekDay;
    const name = state.schedule[mondayIndex(new Date(date + 'T12:00:00').getDay())];
    if (date >= ymd() && name) openSession(name, date);
    else openDay(date);
  });
  on(page, 'click', '[data-go]', (e, b) => go(b.dataset.go));
  on(page, 'click', '[data-gd-open]', () => emit('gym:open-dates'));
  listen('gym:dates', () => { if (page.classList.contains('active')) renderToday(); });
  on(page, 'click', '[data-fuel]', (e, b) => { showDietSection(b.dataset.fuel); go('diet'); });
  on(page, 'click', '[data-evening-time]', async () => {
    let time = eveningReminder() || '20:00';
    const choice = await openSheet({
      title: 'Evening check-in',
      subtitle: 'After this time Today reminds you about water and checklist items left for the day.',
      body: html`<label class="field"><span>Show it from</span><input class="input" type="time" data-evening-input value="${time}" required></label>`,
      actions: [{ label: 'Save', tone: 'primary', value: 'save' }, { label: 'Turn off', tone: 'ghost', value: 'off' }],
      onMount(sheet) { sheet.querySelector('[data-evening-input]').addEventListener('input', (event) => { time = event.target.value; }); },
    });
    if (choice === 'off') setEveningReminder('');
    else if (choice === 'save' && /^([01]\d|2[0-3]):[0-5]\d$/.test(time)) setEveningReminder(time);
    else return;
    renderToday();
  });
  on(page, 'click', '[data-go-crew]', () => go('crew'));
  on(page, 'click', '[data-more]', () => {
    const first = ymd(addDays(new Date(), upcomingDays + 1));
    upcomingDays = Math.min(UPCOMING_MAX, upcomingDays * 2);
    renderToday();
    // The last press removes the button: continue at the first day it added.
    if (page.querySelector('[data-more]')) return;
    const next = [...page.querySelectorAll('.up-weeks [data-preview]')].find(button => button.dataset.preview >= first);
    next?.focus({ preventScroll: true });
  });
  on(page, 'click', '[data-log-any]', async (event, button) => {
    const date = ymd();
    const name = await pickWorkout(date, button);
    if (name) openSession(name, date, { fresh: true });
  });
  // Redraw when the app comes back and at midnight, so "today" is never stale.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) return;
    refreshToday();
    if (page.classList.contains('active')) refreshCalendarData();
  });
  scheduleMidnight();
}

let shownDay = ymd();
function refreshToday() {
  if (ymd() !== shownDay) { shownDay = ymd(); renderToday(); refresh(); }
}

function scheduleMidnight() {
  const now = new Date();
  const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 5);
  setTimeout(() => { refreshToday(); scheduleMidnight(); }, next - now);
}
