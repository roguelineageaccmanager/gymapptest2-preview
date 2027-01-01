import { isNativeApp } from '../native.js';
import { streakBadge } from './streak.js';
import { bodyLoadMode } from '../domain/exercise-logging.js';
// Today: this week, today's workout and what is coming up.
import { $, html, render, on } from '../core/dom.js';
import { ymd, fmtLong, fmtShort, mondayIndex, addDays, startOfWeek, DOW, MONTHS, fmtClock } from '../core/dates.js';
import { animateAddedRows, go } from '../core/router.js';
import { state, restImage } from '../state.js';
import { workoutSummary, workoutBadge, displaySets, estimateMinutes, deloadWorkout } from '../domain/plan.js';
import { exerciseDisplayName, sameExercise } from '../domain/exercises.js';
import { isSecondsTarget, measurement } from '../domain/measurement.js';
import { openSession, getActive, isOpen } from './session.js';
import { openDay, rankOn } from './calendar.js';
import { rankBadge } from './strength.js';
import { icons, navIcons } from './icons.js';
import { gymDatesTeaser } from './gym-dates.js';
import { sessionKey, workingSetProgress } from '../domain/logs.js';
import { rankDelta, recordCount } from '../domain/workout-recap.js';
import { openWorkoutRecap } from './workout-recap.js';
import { account } from '../cloud/sync.js';
import { listen, emit, read, write, previewDemoProfile } from '../core/store.js';
import { isPreviewSite } from '../version.js';
import { tr } from './preferences.js';
import { todayFuel, showDietSection, eveningReminder, setEveningReminder, syncEveningReminder } from './diet.js';
import { rotationOn } from './rotation.js';
import { dayUnset, missingAttachments } from './plan-attention.js';
import { calorieStatus, CALORIE_STATUS_TEXT } from '../domain/food-diary.js';
import { freestyleOn } from '../domain/week-plan.js';
import { lastPerformance, missingPick, plannedOn, yesterdayChoice } from '../domain/workout-launch.js';
import { actionSheet, openSheet } from './sheet.js';
import { exerciseIcon, openExerciseGuide, routineCover } from './exercise-guide.js';

// Coming up starts with one week; each "Show more days" doubles it (7 → 14 → 28 → 56).
const UPCOMING_START = 7, UPCOMING_MAX = 56;
let upcomingDays = UPCOMING_START;
const plural = (n, one, many = one + 's') => n + ' ' + (n === 1 ? one : many);

function loggedOn(date, day) {
  return (state.logs[date] || []).some((s) => !day || s.day === day);
}

/** Done, planned, missed (a planned day that passed without a log or bypass) or rest. */
function dayStatus(date, planned, today) {
  const done = loggedOn(date), bypass = !!state.bypass[date];
  const missed = !!planned && Object.keys(state.scheduleHistory || {}).some(start => start !== '0000-00-00' && start <= date) && !done && !bypass && date < today;
  const label = done ? 'completed' : missed ? 'missed ' + planned : planned || (freestyleOn(state.settings.weekPlan) ? 'no workout scheduled' : 'rest day');
  const cls = ['week-day', planned ? 'planned' : 'rest', done ? 'done' : '', missed ? 'missed' : '', bypass ? 'bypass' : '', date === today ? 'today' : ''].filter(Boolean).join(' ');
  return { done, cls, label };
}

function weekMarker(name, done) {
  if (done) return icons.check;
  if (!name) return '';
  if (state.settings.workoutBadges?.[name]) return workoutBadge(name, state.settings);
  return html`<span class="wd-scheduled"></span>`;
}

function weekStrip() {
  const start = startOfWeek(), today = ymd();
  if (state.settings.weekStyle === 'boxes') return boxWeek(start, today);
  return html`<ol class="week" data-surface="group" aria-label="This week" data-key="week">${DOW.map((day, i) => {
    const d = addDays(start, i), date = ymd(d), planned = plannedOn(state, date);
    const { done, cls, label } = dayStatus(date, planned, today);
    const name = (state.logs[date] || []).at(-1)?.day || planned;
    return html`<li><button type="button" class="${cls}" data-week-day="${date}" title="${label}" aria-label="${fmtLong(date) + ': ' + label}"${date === today ? html` aria-current="date"` : ''}>
      <span class="wd-letter" aria-hidden="true">${day.slice(0, 3)}</span>
      <span class="wd-dot" aria-hidden="true">${d.getDate()}</span>
      <span class="wd-initial" aria-hidden="true">${weekMarker(name, done)}</span>
    </button></li>`;
  })}</ol>`;
}

function boxWeek(start, today) {
  const end = addDays(start, 6);
  const range = start.getMonth() === end.getMonth() ? `${start.getDate()}–${end.getDate()} ${MONTHS[end.getMonth()].slice(0, 3)}` : `${start.getDate()} ${MONTHS[start.getMonth()].slice(0, 3)} – ${end.getDate()} ${MONTHS[end.getMonth()].slice(0, 3)}`;
  return html`<section class="week-box-card" data-surface="panel" data-key="week"><div class="week-box-heading"><h2>This week</h2><span>${range}</span></div><ol class="week week-boxes" aria-label="This week">${DOW.map((day, i) => {
    const d = addDays(start, i), date = ymd(d), planned = plannedOn(state, date);
    const { cls, label, done } = dayStatus(date, planned, today);
    const name = (state.logs[date] || []).at(-1)?.day || planned;
    return html`<li><button type="button" class="${cls}" data-week-day="${date}" aria-label="${day + ': ' + label}"${date === today ? html` aria-current="date"` : ''}><span class="wd-letter" aria-hidden="true">${day.slice(0, 3)}</span><span class="wd-num" aria-hidden="true">${d.getDate()}</span><span class="wd-workout${name ? '' : ' wd-rest'}" aria-hidden="true">${done ? icons.check : ''}${name ? workoutBadge(name, state.settings) : done ? '' : '–'}</span></button></li>`;
  })}</ol></section>`;
}

/** The best completed set of an exercise in the latest workout that logged it, as text. */
function lastTopSet(name) {
  const dates = Object.keys(state.logs).filter(date => date <= ymd()).sort().reverse();
  for (const date of dates) {
    const at = session => Date.parse(session.performedAt) || Date.parse(session.time) || 0;
    for (const session of [...(state.logs[date] || [])].reverse().sort((a,b)=>at(b)-at(a))) {
      for (const entry of session.exercises || []) {
        if (!sameExercise(entry.name, name)) continue;
        const sets = (entry.sets || []).filter(set => set?.done && parseFloat(set.r) > 0);
        if (!sets.length) continue;
        if (isSecondsTarget(entry.target)) return Math.max(...sets.map(set => parseFloat(set.r))) + ' s';
        const body = bodyLoadMode(entry.name);
        if (body === 'band') return plural(Math.max(...sets.map(set => Number(set.r))), 'rep');
        if (body === 'assisted') {
          const tracked = sets.filter(set => set.w !== '' && Number.isFinite(Number(set.w)) && Number(set.w) >= 0);
          if (!tracked.length) return plural(Math.max(...sets.map(set => Number(set.r))), 'rep');
          const assist = Math.min(...tracked.map(set => Number(set.w)));
          const reps = Math.max(...tracked.filter(set => Number(set.w) === assist).map(set => Number(set.r)));
          return `${assist} kg assistance × ${reps}`;
        }
        const top = sets.reduce((best, set) => {
          const w = parseFloat(set.w) || 0, r = parseFloat(set.r);
          return w > best.w || (w === best.w && r > best.r) ? { w, r } : best;
        }, { w: -1, r: 0 });
        return top.w > 0 ? `${top.w} kg${body ? ' added' : ''} × ${top.r}` : plural(top.r, 'rep');
      }
    }
  }
  return '';
}

/** Rank movement from the last trained day before today, or null. */
function rankChange(today, now) {
  if (!now) return null;
  const earlier = Object.keys(state.logs).filter(date => date < today).sort().reverse();
  for (const date of earlier) {
    const was = rankOn(date);
    if (!was) continue;
    return rankDelta(was, now);
  }
  return null;
}

/** Saved today: time in the gym, sets, new bests and rank movement. */
function doneHero(today, logs, session, name) {
  const progress = logs.flatMap(workout => workout.exercises.map(workingSetProgress));
  const sets = progress.reduce((n, e) => n + e.done, 0);
  const partial = progress.reduce((n, e) => n + e.partial, 0);
  const seconds = logs.reduce((n, workout) => n + (workout.duration || 0), 0);
  const records = recordCount(state, today, logs);
  const rank = rankOn(today), change = rankChange(today, rank);
  const more = logs.length > 1;
  return html`<section class="card hero-card done" data-key="hero">
    <p class="eyebrow">${icons.check} ${more ? logs.length + ' workouts saved' : 'Workout saved'}</p>
    <h2 class="hero-title">${more ? fmtLong(today) : session.day}</h2>
    ${rank ? html`<p class="hero-rank" data-rank-color="${rank.color}">${rankBadge(rank, 'cal')}<span>${rank.name}${change ? ' · ' + (change > 0 ? '+' : '') + change + ' LP' : ''}</span></p>` : ''}
    <button type="button" class="more-trigger" data-saved-options="${today}" data-key="hero-action"
      aria-label="${tr('More workout options','Weitere Trainingsoptionen')}" aria-haspopup="dialog">${icons.more}</button>
    <ul class="post-stats" aria-label="Workout summary">
      ${seconds ? html`<li><b>${fmtClock(seconds)}</b> <small>in the gym</small></li>` : ''}
      <li><b>${sets}</b> <small>${sets === 1 ? 'completed set' : 'completed sets'}${partial ? ' · ' + partial + ' one-sided' : ''}</small></li>
      ${records ? html`<li><b>${records}</b> <small>${records === 1 ? 'new record' : 'new records'}</small></li>` : ''}
    </ul>
    ${more ? html`<div class="recap-sessions">${logs.map(log => html`
      <button type="button" data-recap="${sessionKey(today, log)}" aria-label="Recap for ${log.day}">
        ${routineCover(log.day, log.exercises[0], state.settings)} <b>${log.day}</b><span>Recap ${icons.chevron}</span>
      </button>`)}</div>` : ''}
    <div class="launch-actions">
      ${more ? '' : html`<button type="button" class="btn btn-primary" data-recap="${sessionKey(today,session)}">${icons.sparkle} Recap</button>`}
      <button type="button" class="btn ${more ? 'btn-primary' : 'btn-soft'}" data-log-any>${icons.swap} Start another</button>
      ${name && !loggedOn(today,name) && usable(name) ? html`<button type="button" class="btn btn-soft" data-start-now="${name}">${icons.play} Start ${name}</button>` : ''}
    </div></section>`;
}

const usable = name => !!state.workouts[name]?.length && !missingAttachments(name).length;
const savedNames = () => Object.keys(state.workouts).filter(usable);

function alternatives(repair = '', { freestyle = false } = {}) {
  const saved = savedNames().length, repeat = !saved && lastPerformance(state);
  return html`<div class="launch-actions">
    ${saved ? html`<button type="button" class="btn btn-primary" data-log-any aria-haspopup="dialog">${icons.swap} Choose workout</button>` :
      repeat ? html`<button type="button" class="btn btn-primary" data-repeat>${icons.rotate} Repeat last · ${repeat.name}</button>` : ''}
    <button type="button" class="btn ${saved || repeat ? 'btn-soft' : 'btn-primary'}" data-empty>${icons.plus} Start empty workout</button>
    ${repair || (!freestyle && !saved && !repeat) ? html`<button type="button" class="btn btn-soft" data-repair="${repair}">${repair ? icons.edit : navIcons.plan} ${repair ? 'Fix ' + repair + ' in Plan' : 'Set up my plan'}</button>` : ''}
  </div>`;
}

function temporaryName(name) {
  // Rotation is derived from the visible logged name on every client.
  const cycle = rotationOn() ? state.settings.rotation.cycle : [];
  if (!cycle.includes(name)) return name;
  let title = 'Repeat · ' + name.slice(0, 180);
  for (let i = 2; cycle.includes(title); i++) title = 'Repeat ' + i + ' · ' + name.slice(0, 180);
  return title;
}

function launch(choice) {
  const date = ymd();
  if (getActive() || isOpen()) return;
  if (choice === 'empty') {
    const name = rotationOn() && state.settings.rotation.cycle.includes('Empty workout') ? 'Quick workout' : 'Empty workout';
    openSession(temporaryName(name), date, { autoStart:true, snapshot:{ exercises:[], independent:true } });
  } else if (choice === 'repeat') {
    const repeat = lastPerformance(state);
    if (repeat) openSession(temporaryName(repeat.name), date, { autoStart:true, snapshot:{ ...repeat, independent:true } });
  } else if (usable(choice.name)) {
    const scheduled = plannedOn(state, date) === choice.name;
    const exercises = state.workouts[choice.name];
    openSession(choice.name, date, { autoStart:true, snapshot:scheduled ? null :
      { exercises:state.settings.deloadWeek ? deloadWorkout(exercises) : exercises } });
  }
}

let choosing = false;
async function chooseWorkout(trigger) {
  if (choosing || getActive() || isOpen()) return;
  const owner = account.user?.id, date = ymd(), yesterday = yesterdayChoice(state);
  const repeat = lastPerformance(state), names = savedNames();
  const options = [];
  if (yesterday) options.push({name:yesterday, title:'Start ' + yesterday + ' today', detail:'Planned yesterday'});
  if (repeat) options.push({repeat:true, title:'Repeat last', detail:repeat.name});
  for (const name of names) {
    if (name === yesterday) continue;
    const cycle = rotationOn() && state.settings.rotation.cycle.includes(name);
    options.push({name, title:name, detail:cycle ? (plannedOn(state,date) === name ? 'Next in rotation' : 'Moves rotation forward') : workoutSummary(state.workouts[name])});
  }
  for (const name of Object.keys(state.workouts)) {
    const missing = missingAttachments(name);
    if (missing.length) options.push({repair:true, name, title:name, detail:'Choose attachment in Plan · ' + exerciseDisplayName(missing[0].name)});
  }
  if (!options.length) return launch('empty');
  const fingerprint = performance => JSON.stringify([state.workouts, state.settings.rotation,
    state.settings.weekPlan, plannedOn(state,date), yesterdayChoice(state,date), performance]);
  const before = fingerprint(repeat);
  choosing = true;
  trigger.focus({preventScroll:true});
  try {
    const choice = await openSheet({
      title:trigger.hasAttribute('data-today-options') ? 'Choose workout' : trigger.textContent.trim(), className:'workout-launch', settleHistory:true,
      body:html`${options.map((item,i) => html`<button type="button" class="row row-btn" data-launch="${i}"${i ? '' : html` autofocus`}>
        ${item.repeat || item.repair ? html`<span class="routine-cover" aria-hidden="true">${item.repeat ? icons.rotate : icons.edit}</span>`
          : routineCover(item.name,state.workouts[item.name]?.[0],state.settings)}
        <span class="row-main"><b>${item.title}</b><small>${item.detail}</small></span>${icons.chevron}</button>`)}`,
      onMount(sheet,close) { on(sheet,'click','[data-launch]',(_,b) => close(options[+b.dataset.launch])); },
      actions:[{label:'Cancel'}, {label:html`${icons.plus} Start empty workout`,tone:'primary',value:'empty'}],
    });
    if (!choice || date !== ymd() || owner !== account.user?.id || getActive() || isOpen() ||
        before !== fingerprint(lastPerformance(state))) return;
    if (choice.repair) emit('gym:edit-running-plan',choice.name);
    else launch(choice.repeat ? 'repeat' : choice);
  } finally { choosing = false; }
}

function restHero() {
  return html`<section class="card hero-card rest" data-key="hero">
    <img class="rest-img" src="${restImage()}" alt="Rest day">
    <div class="rest-footer"><h2>Rest day</h2>
    ${alternatives()}</div></section>`;
}

function hero() {
  const today = ymd(), name = plannedOn(state, today);
  const logs = state.logs[today] || [];
  const active = getActive();
  const running = active && active.date <= today;
  if (running) {
    return html`<section class="card hero-card" data-key="hero">
      <p class="eyebrow">Workout running · <span id="activeMinutes">${Math.floor((Date.now() - active.startedAt) / 60000)}</span> min</p><h2 class="hero-title">${active.day}</h2>
      <button type="button" class="btn btn-primary" id="startToday" data-resume data-start="${active.day}" data-session-key="${active.key || ''}" data-key="hero-action">${icons.play} Resume workout</button></section>`;
  }
  const session = logs.filter(workout => workout.day === name).at(-1) || logs.at(-1);
  if (session) return doneHero(today, logs, session, name);
  if (freestyleOn(state.settings.weekPlan)) return html`<section class="card hero-card onboarding" data-key="hero">
    <p class="eyebrow">Freestyle</p><h2>Ready to train?</h2>
    ${alternatives('', {freestyle:true})}</section>`;
  if (!name && !dayUnset(mondayIndex(new Date().getDay()))) return restHero();
  if (!name || !usable(name)) {
    const missing = name ? missingAttachments(name) : [];
    return html`<section class="card hero-card onboarding" data-key="hero">
      <h2>Ready to train?</h2>
      ${missing.length ? html`<p>Choose attachment · ${missing.map(e => exerciseDisplayName(e.name)).join(', ')}</p>` : ''}
      ${alternatives(name || missingPick(state))}</section>`;
  }
  const deload = !!state.settings.deloadWeek;
  const list = deload ? deloadWorkout(state.workouts[name]) : state.workouts[name] || [];
  const sets = list.reduce((n, e) => n + displaySets(e), 0), minutes = estimateMinutes(list);
  const last = lastDone(name, today);
  return html`<section class="card hero-card workout-ready" data-key="hero">
    <div class="ready-head">
      <div>
        <p class="eyebrow">${deload ? 'Deload week' : 'Today’s workout'}</p>
        <h2 class="hero-title"><button type="button" class="ready-view" data-start="${name}" data-key="hero-action" id="startToday" aria-label="View workout">${name}${icons.chevron}</button></h2>
      </div>
      <button type="button" class="more-trigger" data-today-options="${name}" aria-label="More workout options" aria-haspopup="dialog">${icons.more}</button>
    </div>
    <p class="ready-facts">
      <span>${icons.dumbbell}${plural(list.length, 'exercise')}</span>
      <span>${icons.layers}${plural(sets, 'set')}</span>
      ${Number.isFinite(minutes) ? html`<span>${icons.clock}≈ ${minutes} min</span>` : ''}
      ${last ? html`<span class="ready-last">${navIcons.calendar}<span class="sr-only">Last </span>${fmtShort(last)}</span>` : ''}
    </p>
    <ol class="ready-list${list.length > 4 ? ' scrolls' : ''}" aria-label="Planned exercises">${list.map((e, i) => {
      const top = lastTopSet(e.name);
      return html`<li><button type="button" class="ready-exercise" data-today-exercise="${i}" aria-haspopup="dialog">
        <span class="exercise-guide-button">${exerciseIcon(e)}</span>
        <span class="ready-name"><span>${exerciseDisplayName(e.name)}</span><em class="ready-top">${top ? 'Last best ' + top : measurement(e) === 'seconds' ? 'Timed' : 'No sets yet'}</em></span>
        <small>${displaySets(e)} × ${e.target || '—'}</small>
      </button></li>`;
    })}</ol>
    <div class="ready-actions"><button type="button" class="btn btn-primary btn-block ready-start" data-start-now="${name}" data-key="hero-start">${icons.play} Start workout</button></div></section>`;
}

/** After the reminder time (8 PM by default), a nudge for water and checklist items still open today. */
function eveningCheck() {
  const time = eveningReminder();
  if (!time) return '';
  const now = new Date(), [h, m] = time.split(':').map(Number);
  if (now.getHours() * 60 + now.getMinutes() < h * 60 + m) return '';
  const f = todayFuel(), waterLeft = f.tracksWater ? Math.max(0, f.waterGoal - f.water) : 0, open = f.checklistOpen;
  if (!waterLeft && !open.length) return '';
  return html`<section class="card evening-card" data-key="evening" aria-label="Evening check-in">
    <div class="evening-head">${icons.clock}<b>Evening check-in</b><button type="button" class="link-btn" data-evening-time>${time}</button></div>
    <ul>${waterLeft ? html`<li><button type="button" data-fuel="Water"><span>${waterLeft.toLocaleString()} ml water left</span>${icons.chevron}</button></li>` : ''}
      ${open.length ? html`<li><button type="button" data-fuel="Checklist"><span>${open.length === 1 ? open[0] : open.length + ' daily goals open'}</span>${icons.chevron}</button></li>` : ''}</ul></section>`;
}

/** Calories and water so far today; each opens its Meals section. */
function fuel() {
  const f = todayFuel();
  const number = value => value.toLocaleString(tr('en-GB','de-AT'));
  const meter = (section, label, value, goal, unit, icon) => {
    const food = section === 'Overview';
    const estimate = food && f.kcalEstimate;
    const display = estimate || number(value);
    const status = food && !estimate ? calorieStatus(value, goal, ymd()) : '';
    const percent = goal > 0 ? Math.min(100, value / goal * 100) : 0;
    const goalText = goal > 0 ? tr('Goal ','Ziel ') + number(goal) : tr('No goal','Kein Ziel');
    const description = [label, display + ' ' + unit, goalText, CALORIE_STATUS_TEXT[status]].filter(Boolean).join(', ');
    return html`<div class="fuel-item" data-calorie-status="${status}">
      <button type="button" class="fuel-open" id="todayFuel${section}" data-fuel="${section}" aria-label="${description}">
        <span class="fuel-ring" aria-hidden="true">
          ${goal > 0 ? html`<svg viewBox="0 0 44 44" class="fuel-dial">
            <circle class="fuel-track" cx="22" cy="22" r="19"/>
            ${percent > 0 ? html`<circle class="fuel-arc" cx="22" cy="22" r="19" pathLength="100"
              stroke-dasharray="${percent} 101" transform="rotate(-90 22 22)"/>` : ''}
          </svg>` : ''}
          ${icon}
        </span>
        <span class="fuel-value"><span><b>${display}</b> ${unit}</span><small>${goalText}</small></span>
      </button>
    </div>`;
  };
  return html`<section class="fuel-card" data-key="fuel" aria-label="${tr('Food and water today','Essen und Wasser heute')}">
    ${meter('Overview',tr('Calories eaten','Kalorien gegessen'),f.kcal,f.kcalGoal,'kcal',icons.flame)}
    ${meter('Water',tr('Water','Wasser'),f.water,f.waterGoal,'ml',icons.water)}
  </section>`;
}

/** The most recent day before `today` on which this workout was logged. */
function lastDone(name, today) {
  return Object.keys(state.logs).filter(date => date < today && (state.logs[date] || []).some(s => s.day === name)).sort().at(-1) || null;
}

/** One row per planned day; consecutive rest days in a week share one row. */
function upcoming() {
  const weeks = new Map(), now = new Date();
  for (let i = 1; i <= (rotationOn() ? 6 : upcomingDays); i++) {
    const d = addDays(now, i), ds = ymd(d), idx = mondayIndex(d.getDay()), w = plannedOn(state, ds);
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
      const dates = !many ? fmtShort(first.ds) : first.d.getMonth() === last.d.getMonth()
        ? first.d.getDate() + '–' + fmtShort(last.ds)
        : html`${fmtShort(first.ds)}–<wbr>${fmtShort(last.ds)}`;
      return html`<li data-key="up-${first.ds}"><div class="up-row rest${many ? ' up-rest-group' : ''}"><span class="up-day"><b>${day}</b><small>${dates}</small></span>
        <span class="routine-cover" aria-hidden="true">${icons.moon}</span>
        <span class="up-name">Rest<small>${many ? item.days.length + ' days' : ''}</small></span></div></li>`;
    }
    const { w, ds, idx } = item, done = loggedOn(ds, w);
    return html`<li data-key="up-${ds}"><button type="button" class="up-row${done ? ' done' : ''}" data-preview="${ds}"><span class="up-day"><b>${DOW[idx].slice(0, 3)}</b><small>${fmtShort(ds)}</small></span>
      ${routineCover(w,state.workouts[w]?.[0],state.settings)}
      <span class="up-name">${w}<small>${done ? 'Logged' : state.bypass[ds] ? 'Bypass day' : workoutSummary(state.workouts[w])}</small></span></button></li>`;
  };
  return html`<div class="up-weeks" data-surface="group" data-key="up-weeks" role="group" aria-label="Upcoming days">${[...weeks].map(([monday, items]) => {
      const sunday = ymd(addDays(new Date(monday + 'T12:00:00'), 6));
      return html`<section data-key="week-${monday}" aria-labelledby="up-week-${monday}">
        <h3 class="up-week-title sr-only" id="up-week-${monday}">${fmtShort(monday)} – ${fmtShort(sunday)}</h3>
        <ol class="up-list">${items.map(row)}</ol>
      </section>`;
    })}</div>
    ${!rotationOn() && upcomingDays < UPCOMING_MAX ? html`<button type="button" class="btn btn-soft btn-block" data-more data-key="more">Show more days ${icons.down}</button>` : ''}`;
}

// Keep the opt-out across Preview and APK updates. Closing with × lasts until the next launch.
const betaNoticeKey = 'betaNoticeHidden';
let betaClosed = false;
let betaExpanded;
function betaNotice() {
  if (betaClosed || (!isPreviewSite() && !isNativeApp()) || read(betaNoticeKey, false)) return '';
  if (betaExpanded === undefined && (previewDemoProfile || !document.documentElement.hasAttribute('data-account-required'))) {
    betaExpanded = !read('betaNoticeSeen', false);
    if (betaExpanded) write('betaNoticeSeen', true, { silent:true });
  }
  return html`<aside class="card beta-notice" data-key="beta-notice" aria-labelledby="beta-title">
    <div class="beta-heading">
      <h2 id="beta-title"><button type="button" data-beta-toggle aria-expanded="${String(!!betaExpanded)}" aria-controls="beta-detail">
        ${icons.announcement}${tr('Beta update','Beta-Info')}${icons.down}
      </button></h2>
      <button type="button" class="link-btn" data-beta-dismiss="always"${betaExpanded ? '' : ' hidden'}>${tr('Don’t show again','Nicht mehr zeigen')}</button>
      <button type="button" class="icon-btn" data-beta-dismiss="once" aria-label="${tr('Dismiss beta update for now','Beta-Hinweis vorerst schließen')}">${icons.x}</button>
    </div>
    <p id="beta-detail"${betaExpanded ? '' : ' hidden'}>${tr('If you find a bug, please DM me.', 'Fehler entdeckt? Schreib mir bitte eine DM.')}</p>
  </aside>`;
}

export function renderToday() {
  const today = ymd();
  render($('page-today'), html`
    <header class="top" data-key="top"><div><h1>${navIcons.today}<span>Today</span></h1><p class="today-date">${fmtLong(today)}</p></div>
      <div class="top-actions">${streakBadge()}
      <button type="button" class="icon-btn" data-open-settings aria-label="Settings">${icons.settings}</button></div></header>
    ${betaNotice()}
    ${weekStrip()}
    ${hero()}
    ${gymDatesTeaser()}
    ${eveningCheck()}
    ${fuel()}
    ${!freestyleOn(state.settings.weekPlan) && Object.keys(state.workouts).length ? html`${upcoming()}` : ''}`);
  syncEveningReminder();
  $('page-today').querySelectorAll('.hero-rank [data-rank-color], .hero-rank[data-rank-color]').forEach(node => node.style.setProperty('--rank-color', node.dataset.rankColor));
}

export function initToday() {
  const page = $('page-today');
  on(page, 'click', '[data-beta-toggle]', (_, button) => {
    betaExpanded = !betaExpanded;
    button.setAttribute('aria-expanded', String(betaExpanded));
    page.querySelector('#beta-detail').hidden = !betaExpanded;
    page.querySelector('[data-beta-dismiss="always"]').hidden = !betaExpanded;
  });
  on(page, 'click', '[data-beta-dismiss]', (event, button) => {
    betaClosed = true;
    if (button.dataset.betaDismiss === 'always') write(betaNoticeKey, true);
    button.closest('.beta-notice').remove();
    if (event.detail === 0) page.querySelector('[data-week-day][aria-current="date"]')?.focus({preventScroll:true});
  });
  // The date is read when tapped, so a page left open overnight logs to the right day.
  on(page, 'click', '[data-start]', (_, b) => {
    if (isOpen()) return;
    if (b.hasAttribute('data-resume')) {
      const active = getActive();
      if (active) openSession(active.day, active.date, { key:active.key || null });
    } else openSession(b.dataset.start, ymd(), { key:b.dataset.sessionKey || null });
  });
  on(page, 'click', '[data-start-now]', (_, b) => {
    if (plannedOn(state,ymd()) === b.dataset.startNow) launch({name:b.dataset.startNow});
  });
  on(page, 'click', '[data-today-exercise]', (_, button) => {
    const name = plannedOn(state, ymd());
    const setup = state.workouts[name]?.[+button.dataset.todayExercise];
    if (setup) void openExerciseGuide({ exerciseId: setup.name, setup, trigger: button });
  });
  on(page, 'click', '[data-today-options]', async (_, button) => {
    const name = button.dataset.todayOptions;
    const owner = account.user?.id;
    const action = await actionSheet(button, name, [
      { key: 'preview', label: 'View workout', icon: icons.list },
      { key: 'edit', label: 'Edit in Plan', icon: icons.edit },
      { key: 'choose', label: 'Choose workout', icon: icons.swap },
      { key: 'empty', label: 'Start empty workout', icon: icons.plus },
    ], workoutSummary(state.workouts[name]));
    if (owner !== account.user?.id || isOpen() || getActive() || name !== plannedOn(state, ymd()) || !usable(name)) return;
    if (action === 'preview') openSession(name, ymd());
    if (action === 'choose') void chooseWorkout(button);
    if (action === 'empty') launch('empty');
    if (action === 'edit') emit('gym:edit-running-plan', name);
  });
  on(page, 'click', '[data-saved-options]', async (_, button) => {
    const date = button.dataset.savedOptions, owner = account.user?.id;
    const logs = state.logs[date];
    if (!logs?.length || isOpen()) return;
    // The day sheet already gives each session its own edit and recap actions.
    if (logs.length > 1) return openDay(date);
    const log = logs[0], key = sessionKey(date,log);
    const action = await actionSheet(button,log.day,[
      { key:'view', label:tr('View workout','Training ansehen'), icon:icons.list },
      { key:'edit', label:tr('Edit workout','Training bearbeiten'), icon:icons.edit },
    ]);
    if (!action || owner !== account.user?.id || isOpen() || getActive()) return;
    const saved = state.logs[date]?.find(item => sessionKey(date,item) === key);
    if (!saved) return;
    if (action === 'view') openDay(date);
    if (action === 'edit') openSession(saved.day,date,{key});
  });
  on(page, 'click', '[data-recap]', (_, b) => openWorkoutRecap(ymd(), b.dataset.recap));
  on(page, 'click', '[data-empty]', () => launch('empty'));
  on(page, 'click', '[data-repeat]', () => launch('repeat'));
  on(page, 'click', '[data-log-any]', (_, b) => chooseWorkout(b));
  listen('gym:start-routine', ({ detail: name }) => { if (usable(name)) launch({ name }); });
  listen('gym:workouts-synced', () => { if (page.classList.contains('active')) renderToday(); });
  listen('gym:account', () => { if (page.classList.contains('active')) renderToday(); });
  // Upcoming days can be previewed (and marked as bypass) but not logged in advance.
  on(page, 'click', '[data-preview]', (e, b) => {
    const date = b.dataset.preview;
    const name = plannedOn(state, date);
    if (name) openSession(name, date);
  });

  on(page, 'click', '[data-week-day]', (e, b) => {
    const date = b.dataset.weekDay;
    const name = plannedOn(state, date);
    if (date >= ymd() && name) openSession(name, date);
    else openDay(date);
  });
  on(page, 'click', '[data-repair]', (_, b) => {
    const name = b.dataset.repair;
    if (name && Object.hasOwn(state.workouts,name)) emit('gym:edit-running-plan',name);
    else go('plan');
  });
  on(page, 'click', '[data-gd-open]', () => emit('gym:open-dates'));
  listen('gym:dates', () => { if (page.classList.contains('active')) renderToday(); });
  on(page, 'click', '[data-fuel]', (e, b) => {
    showDietSection(b.dataset.fuel);
    go('diet');
    if (b.dataset.fuel === 'Water') {
      $('water-title')?.focus({preventScroll:true});
      $('water-title')?.closest('.meals-water')?.scrollIntoView({block:'center',behavior:'instant'});
    }
  });
  on(page, 'click', '[data-evening-time]', async () => {
    let time = eveningReminder() || '20:00';
    const choice = await openSheet({
      title: 'Evening check-in',
      subtitle: 'After this time Today reminds you about water and daily goals left for the day.',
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
    const newRows = [...page.querySelectorAll('.up-list > li')].filter(row => row.dataset.key >= 'up-' + first);
    animateAddedRows(newRows);
    // The last press removes the button: continue at the first day it added.
    if (page.querySelector('[data-more]')) return;
    const next = [...page.querySelectorAll('.up-weeks [data-preview]')].find(button => button.dataset.preview >= first);
    next?.focus({ preventScroll: true });
  });
  // main.js owns the day change and refreshes the visible page once.
}
