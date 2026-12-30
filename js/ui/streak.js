import { html, on, render } from '../core/dom.js';
import { listen } from '../core/store.js';
import { addDays, DOW, fmtLong, fmtShort, mondayIndex, ymd } from '../core/dates.js';
import { scheduleOn } from '../domain/plan.js';
import { activePalette } from '../domain/appearance.js';
import { isStatsCalendar, openStatsCalendar } from './stats.js';
import { state, streaks } from '../state.js';
import { account } from '../cloud/sync.js';
import { openSheet } from './sheet.js';
import { icons } from './icons.js';

const flameGoals = [1, 3, 7, 14, 30, 60, 90, 180, 365];

// Three layers keep each silhouette readable in both the header and the sheet.
const flames = {
  // Glacial facets, dark eclipse and a steel shell around a hot core.
  'ultra-white': {
    edge:'M14 1 21 12 25 8 24 20 14 27 4 20 3 8 8 12Z',
    body:'M14 5 19 15 23 12 20 20 14 26 8 20 5 12 10 15Z',
    core:'M14 9 18 18 14 24 10 18ZM14 17 7 15 14 21 21 15Z',
  },
  'ultra-dark': {
    edge:'M17 1C14 9 27 10 24 20 20 31 1 27 4 14 5 9 11 4 17 1Z',
    body:'M15 5C14 11 19 13 22 17 18 13 10 15 9 23 2 17 9 9 15 5Z',
    core:'M17 12A6.5 6.5 0 1 0 22 21 6.8 6.8 0 0 1 17 12Z',
  },
  graphite: {
    edge:'M14 27 5 22 2 11 8 15 7 8 14 1 21 8 20 15 26 11 23 22Z',
    body:'M14 3 19 9 17 18 23 15 20 22 14 26 8 22 5 15 11 18 9 9Z',
    core:'M14 8 19 20 14 25 9 20Z',
  },
  // Phoenix, dragon and solar flare.
  espresso: {
    edge:'M14 27C8 23 4 23 2 15L7 18Q2 12 3 6L10 13Q10 7 14 1 18 7 18 13L25 6Q26 12 21 18L26 15C24 23 20 23 14 27Z',
    body:'M14 25 5 15 11 18 14 6 17 18 23 15Z',
    core:'M14 23 10 15 14 17 18 15Z',
  },
  crimson: {
    edge:'M14 27 5 22 2 8 9 13 13 1Q18 6 17 13L26 6 23 21Z',
    body:'M14 25 8 21 6 14 11 17 14 8 16 17 23 12 20 21Z',
    core:'M6 15 13 18 12 21 8 19ZM22 15 15 18 16 21 20 19Z',
  },
  ember: {
    edge:'M14 26C6 26 1 19 5 11c0 2 1 4 3 5-2-7 6-9 5-15 4 2 7 6 5 12 2-1 3-3 3-6 7 8 3 19-7 19Z',
    body:'M14 26c-6 0-9-5-7-10 1 2 2 3 3 3-1-5 5-7 5-12 3 4 0 7 3 9 1-1 2-2 2-4 4 7 0 14-6 14Z',
    core:'M14 25c-5.5 0-6-5.5-2-9 .1 1.7 1 2.5 1 2.5 0-3.5 2.5-4.5 2.5-6.5 4 5.5 5 13-1.5 13Z',
  },
  // Lightning, leaf and tidal curl.
  volt: {
    edge:'M18 1 17 11 25 7 21 17 25 17 11 27 5 22 7 17 2 18 10 6 11 10Z',
    body:'M17 5 13 14 21 11 11 26 11 18 6 19Z',
    core:'M17 5 14 14 19 13 10 25 13 17 8 18Z',
  },
  forest: {
    edge:'M14 27Q2 26 2 11L9 15Q6 8 14 1 21 7 19 15L26 9Q26 26 14 27Z',
    body:'M14 26Q3 23 5 15 12 17 14 26ZM15 25Q15 17 24 13 23 21 15 25ZM14 5Q21 14 14 19 7 14 14 5Z',
    core:'M14 25 7 17 13 21 14 10 15 20 22 16Z',
  },
  lagoon: {
    edge:'M14 1C13 7 3 10 3 17 3 29 24 30 25 16L21 19C24 10 15 9 14 1Z',
    body:'M6 17Q7 12 14 7L20 14C14 11 11 13 10 17 9 22 18 25 23 19 18 30 3 25 6 17Z',
    core:'M6 19C6 10 20 9 20 17 20 22 13 22 13 18 17 20 18 14 13 15Q9 15 10 22Z',
  },
  // Winged blue flame, midnight star and orchid.
  skyline: {
    edge:'M14 27C6 25 1 17 2 7L9 13 14 1 19 13 26 7Q26 22 14 27Z',
    body:'M14 25 4 11 11 16 14 6 17 16 24 11Z',
    core:'M14 23 5 14 12 18 14 12 16 18 23 14Z',
  },
  midnight: {
    edge:'M14 26C4 26 1 17 6 11L8 16Q8 10 16 1C14 8 21 8 20 14L24 10Q28 25 14 26Z',
    body:'M14 26Q5 23 9 15L11 19Q11 12 16 8C16 14 23 14 20 21Q19 25 14 26Z',
    core:'M14 9Q15 16 22 17 15 18 14 25 13 18 6 17 13 16 14 9Z',
  },
  orchid: {
    edge:'M14 26Q2 26 2 14L7 16Q4 12 6 6L11 11Q10 5 14 1 18 5 17 11L22 6Q24 12 21 16L26 14Q26 26 14 26Z',
    body:'M14 25 5 13 11 16 14 6 17 16 23 13Z',
    core:'M14 23C12 21 7 18 9 15Q11 12 14 16 17 12 19 15C21 18 16 21 14 23Z',
  },
};

function streakArt() {
  const palette = activePalette(state.settings)?.id;
  return Object.hasOwn(flames, palette) ? palette : 'custom';
}

// Each later milestone frames the same theme symbol. Draw one wing and mirror it.
function streakWings(art) {
  const swept = ['espresso','forest','lagoon','orchid'].includes(art);
  const sharp = ['graphite','crimson','volt','ultra-white'].includes(art);
  const wing = swept
    ? html`<path d="M14 34C8 34 4 31 3 26l4 1C2 24 0 18 1 11c3 5 9 5 13 10Z"/>
        <path class="plume-light" d="M1 11c3 5 9 5 13 10v6C9 19 3 21 1 11ZM3 26q6 4 11 3v3Q5 32 3 26Z"/>`
    : sharp
      ? html`<path d="M15 34 5 30 3 25 8 27 2 21 0 10 14 20Z"/>
          <path class="plume-light" d="M0 10 14 20 14 26 4 19ZM3 25 14 29 14 32Z"/>`
      : html`<path d="M14 34Q7 33 4 27l5 1Q3 25 2 20l5 2Q1 18 0 10l14 9Z"/>
          <path class="plume-light" d="M0 10 14 19 14 24 3 17ZM2 20 14 25 14 28ZM4 27 14 30 14 32Z"/>`;
  return html`<g class="streak-wings"><g class="streak-wing">${wing}</g><g transform="translate(40 0) scale(-1 1)"><g class="streak-wing">${wing}</g></g></g>`;
}

function streakCrown() {
  return html`<g class="streak-crown">
    <path d="M9 3 16 6 20 0 24 6 31 3 27 13 20 10 13 13Z"/>
    <path class="plume-light" d="M9 3 16 6 20 0 24 6 31 3 26 10 20 7 14 10Z"/>
    <path class="crown-glint" d="M20 0 23 6 20 7 17 6Z"/>
  </g>`;
}

export function streakFlame(days, art = streakArt()) {
  const {edge, body, core} = flames[art] || flames.ember;
  const stage = flameGoals.filter(goal => days >= goal).at(-1);
  if (!stage) return html`<svg class="icon streak-outline" data-streak-art="${art}" viewBox="0 0 28 28" aria-hidden="true"><path d="${edge}"/></svg>`;
  const emblem = html`<path class="flame-edge" d="${edge}"/>
    ${stage >= 3 ? html`<path class="flame-body" d="${body}"/>` : ''}
    <path class="flame-core" d="${core}"/>`;
  if (stage >= 90) {
    const crown = stage === 365;
    return html`<svg class="icon streak-flame streak-elite" data-streak-art="${art}" data-flame="${stage}" viewBox="0 0 40 40" aria-hidden="true">
      ${stage === 90 ? html`<g class="streak-orbit">
        <path d="M4 13Q3 28 18 36C5 35 0 24 4 13ZM36 13Q37 28 22 36C35 35 40 24 36 13Z"/>
        <path class="flame-spark" d="M8 3Q9 9 14 9 9 10 8 15 7 10 2 9 7 9 8 3ZM32 3Q33 9 38 9 33 10 32 15 31 10 26 9 31 9 32 3Z"/>
      </g>` : streakWings(art)}
      <g transform="${crown ? 'translate(6 10)' : 'translate(4 4) scale(1.14)'}">${emblem}</g>
      ${crown ? streakCrown() : ''}
      ${stage >= 180 ? html`<path class="flame-spark" d="M5 0Q6 5 10 5 6 6 5 10 4 6 0 5 4 5 5 0Z"/>
        <path class="flame-spark" d="M35 0Q36 5 40 5 36 6 35 10 34 6 30 5 34 5 35 0Z"/>` : ''}
    </svg>`;
  }
  return html`<svg class="icon streak-flame" data-streak-art="${art}" data-flame="${stage}" viewBox="0 0 28 28" aria-hidden="true">
    ${emblem}
    ${stage >= 14 ? html`<path class="flame-spark" d="M5 8Q2 6 5 1Q8 5 5 8Z"/>` : ''}
    ${stage >= 30 ? html`<path class="flame-spark" d="M23 0Q24 3 27 4 24 5 23 8 22 5 19 4 22 3 23 0Z"/>` : ''}
    ${stage >= 60 ? html`<path class="flame-star" d="M4 13Q5 16 8 17 5 18 4 21 3 18 0 17 3 16 4 13Z"/>` : ''}
  </svg>`;
}

export function streakBadge() {
  const { current } = streaks();
  return html`<button type="button" class="streak" data-open-streak aria-haspopup="dialog" aria-label="Training streak: ${current} ${current === 1 ? 'day' : 'days'}. View streak details">${streakFlame(current)} ${current}</button>`;
}

const dayUnit = n => n === 1 ? 'day' : 'days';

function recentDays(s, today) {
  const first = addDays(today, -6);
  return html`<section class="streak-history">
    <h3>Last 7 days <small>${fmtShort(ymd(first))} – ${fmtShort(ymd(today))}</small></h3>
    <ol role="list">${Array.from({ length: 7 }, (_, i) => {
      const day = addDays(first, i), key = ymd(day), weekday = mondayIndex(day.getDay());
      const plan = scheduleOn(state.schedule, state.scheduleHistory, key);
      const rest = Object.values(plan).some(Boolean) && !plan[weekday];
      const pending = i === 6 && s.pendingToday;
      // Only the actual current run gets a filled date. Earlier logs and
      // planned rest remain visible without granting any new streak credit.
      const counted = s.start && key >= s.start && !pending;
      let label = 'No workout', icon = '–';
      if (state.logs[key]?.length) { label = 'Gym day'; icon = icons.dumbbell; }
      else if (state.bypass[key]) { label = 'Bypass'; icon = icons.proceed; }
      else if (pending) { label = 'Pending'; icon = icons.clock; }
      else if (rest) { label = 'Planned rest'; icon = icons.coffee; }
      const description = fmtLong(key) + ' ' + day.getFullYear() + ', ' + label + (counted ? ', in your current streak' : '');
      return html`<li data-key="${key}" title="${description}"${i === 6 ? html` aria-current="date"` : ''}>
        <span class="sr-only">${description}</span>
        <time datetime="${key}" aria-hidden="true" class="${counted ? 'counted' : pending ? 'pending' : ''}">
          ${DOW[weekday].slice(0, 3)}<b>${day.getDate()}</b>${icon}
        </time>
      </li>`;
    })}</ol>
  </section>`;
}

function milestones(current) {
  const art = streakArt();
  const count = flameGoals.filter(goal => goal <= current).length;
  const active = flameGoals[count - 1], next = flameGoals[count];
  // Annual goals continue after the final icon, without promising another design.
  const annual = (Math.floor(current / 365) + 1) * 365;
  return html`<section class="streak-milestones">
    <h3>Streak icons <small>${next ? count + ' of ' + flameGoals.length + ' unlocked' : 'All icons unlocked'}</small></h3>
    <ol role="list">${flameGoals.map(goal => {
      const remaining = goal - current;
      const status = remaining <= 0 ? 'Reached' : goal === next ? 'Next' : 'Upcoming';
      return html`<li data-milestone="${status}"${goal === active ? html` aria-current="step"` : ''}>
        ${streakFlame(goal, art)}
        <span><b>${goal} ${dayUnit(goal)}</b>
          ${remaining > 0 ? html`<small>${remaining}<span class="sr-only"> ${dayUnit(remaining)}</span> left</small>`
            : goal === active ? html`<small>Current</small>` : html`<span class="sr-only">Unlocked</span>`}
        </span>
      </li>`;
    })}</ol>
    ${next ? '' : html`<p>Next milestone at ${annual} days · ${annual - current} ${dayUnit(annual - current)} left</p>`}
  </section>`;
}

function detail() {
  const s = streaks();
  return html`<div class="streak-summary">
      <div><span class="streak-total">${streakFlame(s.current)}<strong${s.current >= 1000 ? html` class="long-streak"` : ''}>${s.current}</strong> ${dayUnit(s.current)}</span>
        <span>${s.start ? 'Since ' + fmtShort(s.start) + ' ' + s.start.slice(0, 4) : 'Current streak'}</span></div>
      <div><span class="streak-total">${icons.trophy}<b${s.best >= 1000 ? html` class="long-streak"` : ''}>${s.best}</b> ${dayUnit(s.best)}</span><span>Best streak</span></div>
    </div>
    ${s.current ? html`<div class="streak-breakdown" role="group" aria-label="Current streak breakdown">
      <span>${icons.dumbbell}<b>${s.trained}</b> gym<span class="sr-only"> ${dayUnit(s.trained)}</span></span>
      <span>${icons.coffee}<b>${s.rested}</b> rest<span class="sr-only"> ${dayUnit(s.rested)}</span></span>
      <span>${icons.proceed}<b>${s.bypassed}</b> bypass<span class="sr-only"> ${dayUnit(s.bypassed)}</span></span>
    </div>` : html`<p class="streak-pending">Log a workout to start a new streak.</p>`}
    ${recentDays(s, new Date())}
    ${s.current && s.pendingToday ? html`<p class="streak-pending">Today's workout is pending. Your streak is safe until midnight.</p>` : ''}
    ${milestones(s.current)}`;
}

export function initStreak() {
  on(document.body, 'click', '[data-open-streak]', async (_, trigger) => {
    trigger.focus({ preventScroll: true });
    const owner = account.user?.id || null;
    const stops = [];
    const action = await openSheet({ title: 'Your streak', className: 'streak-sheet', settleHistory: true,
      body: html`<div data-streak-detail>${detail()}</div>`,
      actions: [...(!isStatsCalendar() ? [{ label: 'View calendar', value: 'calendar', tone: 'primary' }] : []), { label: 'Done', value: null, tone: 'ghost' }],
      onMount(sheet, close) {
        for (const event of ['gym:day-changed', 'gym:logs-updated', 'gym:plan-updated']) stops.push(listen(event, () => render(sheet.querySelector('[data-streak-detail]'), detail())));
        stops.push(listen('gym:account', () => { if ((account.user?.id || null) !== owner) close(null); }));
      },
    });
    stops.forEach(stop => stop());
    if (action === 'calendar' && (account.user?.id || null) === owner) openStatsCalendar();
  });
}
