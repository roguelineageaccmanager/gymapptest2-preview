import { html, on, render } from '../core/dom.js';
import { listen } from '../core/store.js';
import { addDays, DOW, fmtLong, fmtShort, mondayIndex, ymd } from '../core/dates.js';
import { scheduleOn } from '../domain/plan.js';
import { isStatsCalendar, openStatsCalendar } from './stats.js';
import { state, streaks } from '../state.js';
import { account } from '../cloud/sync.js';
import { openSheet } from './sheet.js';
import { icons } from './icons.js';

export function streakBadge() {
  const { current } = streaks();
  return html`<button type="button" class="streak" data-open-streak aria-haspopup="dialog" aria-label="Training streak: ${current} ${current === 1 ? 'day' : 'days'}. View streak details">${icons.flame} ${current}</button>`;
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
  // Show five goals around the current run. Long streaks keep advancing in
  // 365-day steps. A saved lifetime best never fills the current markers.
  const first = Math.max(1, Math.floor(current / 365) - 2);
  const goals = [1, 3, 7, 14, 30, 60, 90, 180, ...Array.from({ length: 6 }, (_, i) => (first + i) * 365)];
  const next = goals.findIndex(n => n > current), start = Math.max(0, next - 3);
  return html`<section class="streak-milestones">
    <h3>Milestones <small>Next at ${goals[next]} ${dayUnit(goals[next])}</small></h3>
    <ol role="list">${goals.slice(start, start + 5).map(goal => {
      const status = goal <= current ? 'Reached' : goal === goals[next] ? 'Next' : 'Upcoming';
      return html`<li data-milestone="${status}">${goal}<span class="sr-only"> ${dayUnit(goal)}, ${status}</span></li>`;
    })}</ol>
  </section>`;
}

function detail() {
  const s = streaks();
  return html`<div class="streak-summary">
      <div><span class="streak-total">${icons.flame}<strong>${s.current}</strong> ${dayUnit(s.current)}</span>
        <span>${s.start ? 'Since ' + fmtShort(s.start) + ' ' + s.start.slice(0, 4) : 'Current streak'}</span></div>
      <div><span class="streak-total">${icons.trophy}<b>${s.best}</b> ${dayUnit(s.best)}</span><span>Best streak</span></div>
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
