// First-run guided tour: the screen dims, the real button being explained is
// spotlighted, and a small card says what it does and what to tap next. It moves
// between tabs by itself. Skip any time; replay it from Settings.
// The same spotlight tour shows "What's new" once to people who update.
import { state } from '../state.js';
import { APP_VERSION } from '../version.js';
import { go } from '../core/router.js';
import { emit } from '../core/store.js';
import { applyTheme } from './theme.js';
import { applyAppearance, THEME_SETS } from '../domain/appearance.js';

const SEEN_KEY = 'gym:tutorial-seen';
// One key per update tour, stored on this device.
const WHATS_NEW_KEY = 'whatsNew:' + APP_VERSION;

// Some steps open a sub-tab first (Stats → Calendar, Meals → Checklist, Friends → Gym dates…).
const clickTab = (selector) => () => document.querySelector(selector)?.click();
const dietTab = (name) => () => [...document.querySelectorAll('#page-diet .section-tabs button')].find(b => b.textContent.trim() === name)?.click();
const showOverview = dietTab('Overview');

// Signed out: the first steps show how to make an account (it backs everything up and unlocks Friends).
const signedOut = () => { try { return !Object.keys(localStorage).some(key => key.startsWith('sb-') && key.endsWith('-auth-token')); } catch { return true; } };
const showSignup = () => document.querySelector('#page-settings [data-auth-mode="signup"]')?.click();

const pairedDemo = {
  page: 'today', target: null, demo: true, title: 'Finish a paired set',
  text: 'We switched the sample curl to Recline Curl. L1 and R1 are both part of Set 1. The left arm did 10 reps with a 12 kg dumbbell. Tap Match to log the same work for the right arm. In a real workout, enter each side separately if they differ.',
};

const ALL_STEPS = [
  { page: 'today', target: null, title: 'Welcome to Gym Tracker!', text: 'Plan your training, log every set, get ranked from Iron to Challenger, track your food and train with friends. Let’s set you up and walk through the app. Skip any time.' },
  // Account (only when signed out)
  { account: true, page: 'today', target: '#page-today [data-open-settings]', title: 'First: your account', text: 'Your account backs up your workouts, meals and ranks, and lets you add friends. It’s free. You make it in Settings, behind this gear.' },
  { account: true, page: 'settings', before: showSignup, target: '#page-settings #authForm', title: 'Create your account', text: 'Fill in your email, a password of at least 8 characters and a username (that’s how friends find you). Tick the age box and tap Create account. Then open the email we send and tap the link to confirm.' },
  { account: true, page: 'settings', before: () => document.querySelector('#page-settings [data-auth-mode="signin"]')?.click(), target: '#page-settings #authForm', title: 'Already have one?', text: 'Tap Sign in instead. Everything you did on this phone before signing in is kept and moves into your account.' },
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
  { page: 'diet', before: showOverview, target: '#page-diet [data-meal="Breakfast"] .meal-add', title: 'Meals · add food', text: 'Tap + on a meal. Type what you ate (“2 eggs and toast”) and the AI works out each food, or take a photo of your plate, scan a barcode or nutrition label, or search. Foods you had before come back with one tap.' },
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

const showCustomize = (tab) => () => emit('gym:show-customize', tab);

const WHATS_NEW = [
  { page: 'today', target: null, title: 'What’s new in ' + APP_VERSION, text: 'New machine exercises, tighter calendars and a loading screen that follows your theme.' },
  { page: 'stats', before: clickTab('#page-stats [data-stats-tab="calendar"]'), target: ['#page-stats .cal-grid','#page-stats [data-stats-tab="calendar"]'],
    title: 'Calendar at a glance', text: 'Rank badges and names sit above each ranked date, with the workout underneath. Tap a date for the full workout details.' },
  { page: 'plan', target: '#page-plan [data-new]',
    title: 'Find the machine you use', text: 'Edit a workout and search for Low Row, Vertical Traction or Multi Hip. For plate-loaded exercises, enter the plates you added. For weight stacks, enter the displayed load.' },
  { page: 'settings', before: showCustomize('background'), target: null, stars: true,
    title: 'Stars on pure black', text: 'In Customize → Background, turn on Clear interface backgrounds and Animated stars. Turn off Gradient wallpaper for solid black. The loading screen and dialogs follow your saved color.' },
  { page: 'today', target: '#page-today [data-key="hero"]',
    title: 'Stars keep moving in workouts', text: 'The workout now uses one moving star layer. For pull-ups, enter only added weight. The Rank calculator shows strength for 1–12 reps and endurance for longer sets.' },
];

const flag = (key, memory) => ({
  memory,
  get() { try { return this.memory || localStorage.getItem(key) === '1'; } catch { return this.memory; } },
  set() { this.memory = true; try { localStorage.setItem(key, '1'); } catch { /* private mode */ } },
});
const tourSeen = flag(SEEN_KEY, false), whatsNewSeen = flag(WHATS_NEW_KEY, false);
const seen = () => tourSeen.get();
const markSeen = () => tourSeen.set();
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const el = (tag, className, text) => { const node = document.createElement(tag); node.className = className; if (text != null) node.textContent = text; return node; };

let running = null;

// A step's target can list fallbacks: the first one shown on screen is used.
const findTarget = (selector) => (Array.isArray(selector) ? selector : [selector])
  .map(s => s && document.querySelector(s)).find(node => node && node.getClientRects().length) || null;

/** Opens the guided tour (from Settings, or once for a new person). Pass a tour
 *  ({ steps, onClose }) to show other steps in the same spotlight style. */
export async function openTutorial(tour = null) {
  if (running) return;
  if (!tour) markSeen();
  STEPS = tour ? tour.steps : ALL_STEPS.filter(step => !step.account || signedOut());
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
  let at = 0, target = null, demoComplete = false, previewingStars = false;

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
    if (step.stars) {
      const settings = { ...state.settings };
      applyAppearance(settings, THEME_SETS.find(preset => preset.id === 'ultra-dark').appearance);
      applyTheme({...settings,clearBackgrounds:true,starBackground:true});
      previewingStars = true;
    } else if (previewingStars) {
      applyTheme();
      previewingStars = false;
    }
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
    if (previewingStars) applyTheme();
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

/** The guided exercise update tour. Shown once per device; replay with Settings → Patch notes. */
export function openWhatsNew() {
  whatsNewSeen.set();
  return openTutorial({ steps: WHATS_NEW, onClose: showCustomize(null) });
}

/** Shows the tour once for someone opening the app for the first time, or
 *  What's new once for someone who already knows the app. */
export function maybeShowTutorial() {
  // Automated browser tests start every run as a "new person"; they skip the tour.
  if (navigator.webdriver) return;
  const quiet = () => !running && !document.querySelector('#sheetRoot .sheet-backdrop, #session:not([hidden])');
  if (!seen()) {
    // Anyone with workouts, history or a signed-in account already knows the app.
    let signedIn = false;
    try { signedIn = Object.keys(localStorage).some(key => key.startsWith('sb-') && key.endsWith('-auth-token')); } catch { /* private mode */ }
    if (signedIn || Object.keys(state.workouts || {}).length || Object.keys(state.logs || {}).length) markSeen();
    else {
      // New here: the intro tour already covers what's new.
      whatsNewSeen.set();
      setTimeout(() => { if (!seen() && quiet()) void openTutorial(); }, 900);
      return;
    }
  }
  if (!whatsNewSeen.get()) setTimeout(() => { if (!whatsNewSeen.get() && quiet()) void openWhatsNew(); }, 700);
}
