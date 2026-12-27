// First-run guided tour: the screen dims, the real button being explained is
// spotlighted, and a small card says what it does and what to tap next. It moves
// between tabs by itself. Skip any time; replay it from Settings.
// The same spotlight tour shows "What's new" once to people who update.
import { previewStorage, readText, writeText } from '../core/store.js';
import { supabase } from '../cloud/client.js';
import { account } from '../cloud/sync.js';
import { html } from '../core/dom.js';
import { state } from '../state.js';
import { APP_VERSION, isBundledVersion, isPreviewSite } from '../version.js';
import { go } from '../core/router.js';
import { openSheet } from './sheet.js';

const SEEN_KEY = 'gym:tutorial-seen';
export const PLAN_UPDATE_VERSION = '5.6.0';
export const hasPlanUpdateTour = () => isPreviewSite() || APP_VERSION === PLAN_UPDATE_VERSION;
// One key per update tour, stored on this device.
const WHATS_NEW_KEY = () => 'whatsNew:' + (hasPlanUpdateTour() ? PLAN_UPDATE_VERSION : APP_VERSION);

// Some steps open a sub-tab first (Stats → Calendar, Meals → Checklist, Friends → Gym dates…).
const clickTab = (selector) => () => document.querySelector(selector)?.click();
const dietTab = (name) => () => [...document.querySelectorAll('#page-diet .section-tabs button')].find(b => b.textContent.trim() === name)?.click();
const showOverview = dietTab('Overview');

const pairedDemo = {
  page: 'today', target: null, demo: true, title: 'Finish a paired set',
  text: 'We switched the sample curl to Recline Curl. L1 and R1 are both part of Set 1. The left arm did 10 reps with a 12 kg dumbbell. Tap Match to log the same work for the right arm. In a real workout, enter each side separately if they differ.',
};

const ALL_STEPS = [
  { page: 'today', target: null, title: 'Welcome to Gym Tracker!', text: 'Plan your training, log every set, get ranked from Iron to Challenger, track your food and train with friends. Let’s set you up and walk through the app. Skip any time.' },
  // Today
  { page: 'today', target: '#page-today .week', title: 'Today · your week', text: 'A tick for every day you trained, the letter of the workout planned for each day. Tap a day to look at it.' },
  { page: 'today', target: '#page-today [data-key="hero"]', title: 'Today · your workout', text: 'Your workout for today. Tap Start: type weight and reps, tick the circle when a set is done and the rest timer starts by itself. Use Change setup to switch machine, attachment or grip, and Skip warm-up if you’re already warm.' },
  pairedDemo,
  { page: 'today', target: '#page-today [data-key="fuel"]', title: 'Today · food and water', text: 'Calories eaten and water drunk today against your goals. Tap either one to open Meals.' },
  { page: 'today', target: '#page-today .top-actions .streak', title: 'Your streak', text: 'Days in a row you followed your plan. Planned rest days count too.' },
  // Plan
  { page: 'plan', target: '.nav-btn[data-page="plan"]', title: 'Plan', text: 'Where you build your training. Everything here shows up on Today.' },
  { page: 'plan', target: '#page-plan [data-new]', title: 'Plan · make a workout', text: 'Tap New workout, name it (Push, Pull, Legs…) and add exercises from the library. For each one pick the machine, attachment, grip, sets, reps and rest. A pulsing ! means something still needs picking.' },
  { page: 'plan', target: '#page-plan .plan-week', title: 'Plan · your week', text: 'Pick a workout or Rest for every day of the week.' },
  { page: 'plan', target: '#page-plan [data-key="rest-controls"]', title: 'Plan · rest day and alert', text: 'Pick a picture for rest days and the sound that tells you your rest is over.' },
  // Stats
  { page: 'stats', before: clickTab('#page-stats [data-stats-tab="rank"]'), target: '#page-stats [data-stats-tab="rank"]', title: 'Stats · your rank', text: 'Every lift earns a rank from Iron to Challenger as you get stronger, per muscle and overall.' },
  { page: 'stats', before: clickTab('#page-stats [data-stats-tab="calendar"]'), target: '#page-stats [data-stats-tab="calendar"]', title: 'Stats · calendar', text: 'Every day with its rank, time in the gym and meals. Tap a day to see the workout and what you ate.' },
  { page: 'stats', before: clickTab('#page-stats [data-stats-tab="analytics"]'), target: '#page-stats [data-stats-tab="analytics"]', title: 'Stats · analytics', text: 'Charts of your volume and strength over time, per exercise and muscle.' },
  { page: 'stats', before: clickTab('#page-stats [data-stats-tab="progress"]'), target: '#page-stats [data-stats-tab="progress"]', title: 'Stats · progress', text: 'Your body weight and progress pictures, private unless you share them with friends.' },
  // Meals
  { page: 'diet', before: showOverview, target: '#page-diet .diet-energy', title: 'Meals · calories', text: 'Calories left for the day, with protein, carbs and fat. Set your goals with Set goal or Edit goal.' },
  { page: 'diet', before: showOverview, target: '#page-diet [data-meal="Breakfast"] .meal-add', title: 'Meals · add food', text: 'Tap + on a meal. Talk with Gemini by typing, attaching a photo, or sending both. You can also scan a barcode or nutrition label. Foods you had before come back with one tap.' },
  { page: 'diet', before: showOverview, target: '#page-diet .meals-water', title: 'Meals · water', text: 'Tap +250, +500 or +750 ml as you drink, or enter any amount.' },
  { page: 'diet', before: dietTab('Checklist'), target: '#page-diet .section-tabs', title: 'Meals · checklist', text: 'Daily things like creatine or vitamins. Tick them off, they reset every day.' },
  // Friends
  { page: 'crew', before: clickTab('#crew-tab-ranking'), target: '#crew-tab-ranking, #page-crew .crew-intro', title: 'Friends · leaderboard', text: 'Compare ranks with your friends and everyone in the app.' },
  { page: 'crew', before: clickTab('#crew-tab-friends'), target: '#crew-tab-friends, #page-crew .crew-intro', title: 'Friends · friends', text: 'Add friends by username, accept requests and open their profiles to see their plan, calendar and meals.' },
  { page: 'crew', before: clickTab('#crew-tab-dates'), target: '#crew-tab-dates, #page-crew .crew-intro', title: 'Friends · gym dates', text: 'Tell friends when you’re going to the gym. They answer Going, Maybe or Can’t, and you check in when you’re there.' },
  { page: 'crew', before: clickTab('#crew-tab-announcements'), target: '#crew-tab-announcements, #page-crew .crew-intro', title: 'Friends · announcements', text: 'News from the app and every update with what’s new. A dot shows when there’s something unread.' },
  // Settings
  { page: 'today', target: '#page-today [data-open-settings]', title: 'Make it yours', text: 'Settings → Customize changes the whole look: themes, wallpapers, colors, glass, and animated stars on the Background tab. You’ll also find your account, notifications and this tour again.' },
  { page: 'today', target: null, title: 'You’re ready', text: 'Start by making your first workout in Plan. Have a great session!' },
];
let STEPS = ALL_STEPS;

const WHATS_NEW = [
  { page: 'diet', before: showOverview, target: '#page-diet .diet-energy', title: 'What’s new in ' + APP_VERSION, text: 'Sign in to track meals and workouts. Log weigh-ins under Stats → Analytics.' },
  { page: 'diet', before: showOverview, target: '#page-diet [data-meal="Breakfast"] .meal-add',
    title: 'Talk with Gemini', text: 'Talk with Gemini is the first action in Add food. Send a message, a photo, or both. Review the portions before you log the meal.' },
  { page: 'diet', before: showOverview, target: '#page-diet [data-meal="Breakfast"] .meal-add',
    title: 'Find favorite foods', text: 'Tick Save as favorite when you log a food. Open Favorite foods in Add food to use it again, adjust its portion, or remove it from favorites.' },
];

const PLAN_UPDATE = [
  { page: 'plan', before: clickTab('#plan-tab-workouts'), target: '.plan-section-tabs',
    title: 'What’s new in 5.6', text: 'Plan now has three tabs. Build workouts in My workouts, decide when to train in Schedule, and set your logging defaults in Training.' },
  { page: 'plan', before: clickTab('#plan-tab-workouts'), target: '#page-plan [data-new]',
    title: 'Build your workouts', text: 'Tap New workout to make a routine. Tap a saved workout to edit its exercises, sets and rest times. You can use the same workout on several days.' },
  { page: 'plan', before: clickTab('#plan-tab-schedule'), target: '#page-plan [data-schedule-type]',
    title: 'Choose your schedule', text: 'Repeat weekly keeps the same weekdays. Plan by week lets you set each week separately. Rotation follows your workout order and advances when you log a session.' },
  { page: 'plan', before: clickTab('#plan-tab-schedule'), target: ['#plan-pane-schedule [data-day]', '#plan-pane-schedule [data-edit-rotation]'],
    title: 'Change a day', text: 'In a weekly schedule, tap a date to change or swap its workout. Turn on Repeat weekly to change that weekday going forward. In Rotation, use Edit order.' },
  { page: 'plan', before: clickTab('#plan-tab-training'), target: '#plan-tab-training',
    title: 'Set your training defaults', text: 'Training is where you adjust automatic warm-ups, weight increase suggestions, weight and rep entry, and Deload week. Open Weights to set up plates, dumbbells and machine stacks for this gym.' },
];

const flag = (key, memory) => ({
  memory,
  get() { try { return this.memory || previewStorage.getItem(key) === '1'; } catch { return this.memory; } },
  set() { this.memory = true; try { previewStorage.setItem(key, '1'); } catch { /* private mode */ } },
});
const tourSeen = flag(SEEN_KEY, false);
const whatsNewSeen = flag(WHATS_NEW_KEY(), false);
const markSeen = () => tourSeen.set();
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const el = (tag, className, text) => { const node = document.createElement(tag); node.className = className; if (text != null) node.textContent = text; return node; };

let running = null;

// A step's target can list fallbacks: the first one shown on screen is used.
const findTarget = (selector) => (Array.isArray(selector) ? selector : [selector])
  .map(s => s && document.querySelector(s)).find(node => node && node.getClientRects().length) || null;

/** Opens the guided tour on request, for example from Settings. Pass a tour
 *  ({ steps, onClose }) to show other steps in the same spotlight style. */
export async function openTutorial(tour = null) {
  if (running || document.documentElement.hasAttribute('data-account-required')) return;
  if (!tour) markSeen();
  STEPS = tour ? tour.steps : ALL_STEPS;
  const root = el('div', 'coach'), hole = el('div', 'coach-hole'), card = el('section', 'coach-card');
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'coachTitle');
  const count = el('small', 'coach-count'), title = el('h3', 'coach-title'), text = el('p', 'coach-text');
  title.id = 'coachTitle';
  const actions = el('div', 'coach-actions'), skip = el('button', 'btn btn-ghost btn-sm', 'Skip tour'), back = el('button', 'btn btn-soft btn-sm', 'Back'), next = el('button', 'btn btn-primary btn-sm', 'Next');
  // The practice set uses the same primary action slot as the update tour.
  const tryIt = el('button', 'btn btn-secondary btn-block coach-try');
  [skip, back, next, tryIt].forEach(button => { button.type = 'button'; });
  tryIt.hidden = true;
  const example = el('div', 'coach-example');
  const exampleName = el('b', '', 'Recline Curl');
  const exampleSet = el('div', 'coach-example-set');
  const rightSide = el('span', '', 'R1 · Ready');
  const exampleStatus = el('small', 'muted', '0 of 1 sets complete');
  exampleStatus.setAttribute('role', 'status');
  exampleSet.append(el('span', 'coach-example-number', '1'), el('span', '', 'L1 · 12 kg × 10 ✓'), rightSide);
  example.append(exampleName, exampleSet, exampleStatus);
  const dots = el('div', 'coach-dots');
  STEPS.forEach(() => dots.append(el('i', '')));
  actions.append(skip, back, next);
  card.append(count, title, text, example, tryIt, dots, actions);
  root.append(hole, card);
  document.body.append(root);
  const returnFocus = document.activeElement;
  let at = 0, target = null, demoComplete = false;

  const place = () => {
    const box = target?.getBoundingClientRect();
    const view = { w: window.innerWidth, h: window.visualViewport?.height || window.innerHeight };
    root.classList.toggle('no-target', !box);
    if (box) {
      const pad = 6;
      hole.style.setProperty('--x', box.left - pad + 'px'); hole.style.setProperty('--y', box.top - pad + 'px');
      hole.style.setProperty('--w', box.width + pad * 2 + 'px'); hole.style.setProperty('--h', box.height + pad * 2 + 'px');
      // The spotlight takes the shape of what it shows (pill, card, round button).
      hole.style.setProperty('--r', Math.min(999, (parseFloat(getComputedStyle(target).borderTopLeftRadius) || 12) + pad) + 'px');
    }
    const cardBox = card.getBoundingClientRect(), gap = 14, margin = 12;
    let top = view.h / 2 - cardBox.height / 2;
    if (box) top = box.bottom + gap + cardBox.height < view.h - margin ? box.bottom + gap : Math.max(margin, box.top - gap - cardBox.height);
    card.style.setProperty('--top', Math.round(top) + 'px');
    card.style.setProperty('--arrow', box ? Math.round(Math.min(Math.max(box.left + box.width / 2, 40), view.w - 40)) + 'px' : '50%');
    card.dataset.side = box ? (top > box.top ? 'below' : 'above') : 'center';
  };

  // Waits until the spotlighted element stops moving (page slide, smooth scroll).
  const settle = async (el) => {
    let last = '', still = 0;
    const end = performance.now() + 500;
    while (el && performance.now() < end) {
      await new Promise(resolve => { requestAnimationFrame(resolve); setTimeout(resolve, 50); }); // rAF pauses in a hidden tab
      const r = el.getBoundingClientRect(), key = [Math.round(r.top), Math.round(r.left), Math.round(r.width), Math.round(r.height)].join();
      still = key === last ? still + 1 : 0; last = key;
      if (still >= 2) break;
    }
  };
  let showing = 0;
  const show = async (index) => {
    const ticket = ++showing;
    at = Math.max(0, Math.min(STEPS.length - 1, index));
    const step = STEPS[at];
    // 1. The card fades and sinks a little while the app moves underneath.
    const first = !root.classList.contains('ready');
    root.classList.add('moving');
    if (!first) await wait(90);
    if (ticket !== showing) return;
    // Changing tab: a soft dark blur covers the screen so the page slide underneath isn't seen.
    const switching = document.querySelector('.page.active')?.id !== 'page-' + step.page;
    if (switching) { root.classList.add('switching'); await wait(120); if (ticket !== showing) return; go(step.page); await wait(160); }
    if (step.before) { step.before(); await wait(80); }
    if (ticket !== showing) return;
    target = step.target ? findTarget(step.target) : null;
    const box = target?.getBoundingClientRect();
    if (box && (box.top < 70 || box.bottom > (window.visualViewport?.height || innerHeight) - 90)) target.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    await settle(target);
    if (ticket !== showing) return;
    // 2. The spotlight glides to the new spot, then the card comes back with the new text.
    count.textContent = `${at + 1} of ${STEPS.length}`;
    title.textContent = step.title; text.textContent = step.text;
    back.hidden = at === 0;
    next.textContent = at === STEPS.length - 1 ? (tour ? 'Done' : 'Let’s go') : at === 0 ? 'Show me' : 'Next';
    example.hidden = !step.demo;
    tryIt.hidden = !step.demo;
    tryIt.textContent = demoComplete ? 'Set complete' : 'Match R1 to L1';
    tryIt.disabled = demoComplete;
    next.disabled = !!step.demo && !demoComplete;
    root.classList.toggle('coach-light', !!step.light);
    [...dots.children].forEach((dot, i) => dot.classList.toggle('on', i === at));
    place();
    root.classList.add('ready');
    requestAnimationFrame(() => { if (ticket === showing) root.classList.remove('moving', 'switching'); });
    (next.disabled ? tryIt : next).focus({ preventScroll: true });
  };

  const close = () => {
    showing++;
    window.removeEventListener('resize', place); window.visualViewport?.removeEventListener('resize', place);
    document.removeEventListener('keydown', keys, true);
    root.classList.add('closing');
    setTimeout(() => root.remove(), 200);
    running = null;
    tour?.onClose?.();
    go('today');
    returnFocus?.focus?.({ preventScroll: true });
  };
  const keys = (event) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); if (!next.disabled && at < STEPS.length - 1) show(at + 1); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); if (at > 0) show(at - 1); }
    else if (event.key === 'Tab') { // keep focus inside the tour card
      const items = [tryIt, skip, back, next].filter(button => !button.hidden && !button.disabled);
      const i = items.indexOf(document.activeElement);
      event.preventDefault();
      items[(i + (event.shiftKey ? -1 : 1) + items.length) % items.length].focus();
    }
  };
  next.addEventListener('click', () => { if (at === STEPS.length - 1) close(); else show(at + 1); });
  back.addEventListener('click', () => show(at - 1));
  skip.addEventListener('click', close);
  tryIt.addEventListener('click', () => {
    if (!STEPS[at].demo || demoComplete) return;
    demoComplete = true;
    rightSide.textContent = 'R1 · 12 kg × 10 ✓';
    exampleStatus.textContent = '1 of 1 sets complete';
    tryIt.textContent = 'Set complete';
    tryIt.disabled = true;
    next.disabled = false;
    next.focus({ preventScroll: true });
    place();
  });
  // Tapping the spotlighted spot or the dim area moves on, like a coach would.
  root.addEventListener('click', (event) => { if (event.target === root || event.target === hole) next.click(); });
  window.addEventListener('resize', place); window.visualViewport?.addEventListener('resize', place);
  document.addEventListener('keydown', keys, true);
  running = { close };
  requestAnimationFrame(() => root.classList.add('open'));
  await show(0);
}

export function dismissTutorial() { running?.close(); }

export async function welcomeNewAccount(id) {
  const key = 'welcome:' + id;
  if (readText(key) || account.user?.id !== id) return;
  writeText(key, '1');
  markSeen();
  const choice = await openSheet({
    title: 'Welcome to Gym Tracker',
    body: html`<p>Build a workout, then log your sets as you train. You can set your schedule whenever you’re ready.</p>`,
    actions: [
      {label:'Create my first workout', value:'plan', tone:'primary'},
      {label:'Personal setup', value:'setup', tone:'secondary'},
      {label:'Look around', value:'browse', tone:'secondary'},
    ],
  });
  if (choice === 'setup' && account.user?.id === id) {
    const { editPreferences } = await import('./preferences.js');
    if (account.user?.id === id) await editPreferences();
  }
  if (choice === 'plan' && account.user?.id === id) {
    go('plan');
    document.querySelector('#page-plan [data-new]')?.click();
  }
}

/** Shown once per device; replay with Settings → Patch notes. */
export function openWhatsNew() {
  whatsNewSeen.set();
  return openTutorial({ steps: hasPlanUpdateTour() ? PLAN_UPDATE : WHATS_NEW });
}

/** Shows What's New once for people who already know the app. */
export function maybeShowTutorial() {
  // Automation can exercise this path by exposing a non-automated navigator.
  if (navigator.webdriver) return;
  const quiet = () => !document.documentElement.hasAttribute('data-account-required') && document.body.dataset.page !== 'settings' && !running && !document.querySelector('#sheetRoot .sheet-backdrop, #session:not([hidden])');
  if (!tourSeen.get()) {
    let signedIn = false;
    try { signedIn = !!(supabase && localStorage.getItem(supabase.auth.storageKey)); } catch { /* private mode */ }
    if (!signedIn && !Object.keys(state.workouts || {}).length && !Object.keys(state.logs || {}).length) {
      // The current release is the starting point for a new device.
      whatsNewSeen.set();
      return;
    }
  }
  if (!isPreviewSite() && isBundledVersion(APP_VERSION) && !whatsNewSeen.get()) {
    setTimeout(() => { if (!whatsNewSeen.get() && quiet()) void openWhatsNew(); }, 700);
  }
}
