// First-run guided tour: the screen dims, the real button being explained is
// spotlighted, and a small card says what it does and what to tap next. It moves
// between tabs by itself. Skip any time; replay it from Settings.
import { state } from '../state.js';
import { go } from '../core/router.js';

const SEEN_KEY = 'gym:tutorial-seen';

// Some steps open a sub-tab first (Stats → Calendar, Meals → Water, Friends → Gym dates…).
const clickTab = (selector) => () => document.querySelector(selector)?.click();
const dietTab = (name) => () => [...document.querySelectorAll('#page-diet .section-tabs button')].find(b => b.textContent.trim() === name)?.click();
const showOverview = dietTab('Overview');

const STEPS = [
  { page: 'today', target: null, title: 'Welcome!', text: 'Let’s walk through the whole app together, tab by tab. It takes about two minutes, and you can skip any time.' },
  // Today
  { page: 'today', target: '#page-today .week', title: 'Today · your week', text: 'A tick for every day you trained, the letter of the workout planned for each day. Tap a day to look at it.' },
  { page: 'today', target: '#page-today [data-key="hero"]', title: 'Today · your workout', text: 'Tap View workout, then Start. Type weight and reps, tap the circle when a set is done, and the rest timer starts by itself. A warm-up you can actually load is suggested for the first lift.' },
  { page: 'today', target: '#page-today [data-key="fuel"]', title: 'Today · food and water', text: 'What you’ve eaten and drunk today against your goals. Tap either one to log more.' },
  { page: 'today', target: '#page-today [data-key="up-weeks"]', title: 'Today · coming up', text: 'The next two weeks of your plan. Tap a day to preview its workout.' },
  { page: 'today', target: '#page-today .top-actions .streak', title: 'Your streak', text: 'Days in a row you followed your plan. Planned rest days count too.' },
  // Plan
  { page: 'plan', target: '.nav-btn[data-page="plan"]', title: 'Plan', text: 'Where you build your training. Everything here shows up on Today.' },
  { page: 'plan', target: '#page-plan [data-new]', title: 'Plan · make a workout', text: 'Tap New workout, name it (Push, Pull, Legs…) and add exercises from the library. For each one pick equipment, attachment, sets, reps and rest.' },
  { page: 'plan', target: '#page-plan .plan-week', title: 'Plan · your week', text: 'Pick a workout or Rest for every day. Days say “None” with a small ! until you choose.' },
  { page: 'plan', target: '#page-plan [data-key="rest-controls"]', title: 'Plan · rest day and alert', text: 'Pick a picture for rest days and the sound that tells you your rest is over.' },
  // Stats
  { page: 'stats', before: clickTab('#page-stats [data-stats-tab="rank"]'), target: '#page-stats [data-stats-tab="rank"]', title: 'Stats · your rank', text: 'Every lift earns a rank from Iron to Challenger as you get stronger, per muscle and overall.' },
  { page: 'stats', before: clickTab('#page-stats [data-stats-tab="calendar"]'), target: '#page-stats [data-stats-tab="calendar"]', title: 'Stats · calendar', text: 'Every day with its rank, time in the gym and meals. Tap a day to see the workout and what you ate.' },
  { page: 'stats', before: clickTab('#page-stats [data-stats-tab="analytics"]'), target: '#page-stats [data-stats-tab="analytics"]', title: 'Stats · analytics', text: 'Charts of your volume and strength over time, per exercise and muscle.' },
  { page: 'stats', before: clickTab('#page-stats [data-stats-tab="progress"]'), target: '#page-stats [data-stats-tab="progress"]', title: 'Stats · progress', text: 'Your body weight and progress pictures, private unless you share them with friends.' },
  // Meals
  { page: 'diet', before: showOverview, target: '#page-diet .section-tabs', title: 'Meals · overview', text: 'Add food to breakfast, lunch, dinner or snacks by search, favorites or scanning a package. Calories and macros fill up as you go.' },
  { page: 'diet', before: showOverview, target: '#page-diet [data-diet-goals]', title: 'Meals · goals', text: 'Set your calorie and macro goals here. Today shows what’s left for the day.' },
  { page: 'diet', before: dietTab('Water'), target: '#page-diet .section-tabs', title: 'Meals · water', text: 'Tap to add a glass or bottle, and set your daily water goal.' },
  { page: 'diet', before: dietTab('Checklist'), target: '#page-diet .section-tabs', title: 'Meals · checklist', text: 'Daily things like creatine or vitamins. Tick them off, they reset every day.' },
  // Friends
  { page: 'crew', before: clickTab('#crew-tab-ranking'), target: '#crew-tab-ranking, #page-crew .crew-intro', title: 'Friends · leaderboard', text: 'Compare ranks with your friends. Sign in from Settings to use everything in Friends.' },
  { page: 'crew', before: clickTab('#crew-tab-friends'), target: '#crew-tab-friends, #page-crew .crew-intro', title: 'Friends · friends', text: 'Add friends by username, accept requests and open their profiles to see their plan, calendar and meals.' },
  { page: 'crew', before: clickTab('#crew-tab-dates'), target: '#crew-tab-dates, #page-crew .crew-intro', title: 'Friends · gym dates', text: 'Tell friends when you’re going to the gym. They answer Going, Maybe or Can’t, and you check in when you’re there.' },
  { page: 'crew', before: clickTab('#crew-tab-announcements'), target: '#crew-tab-announcements, #page-crew .crew-intro', title: 'Friends · announcements', text: 'News from the app and every update with what’s new. A dot shows when there’s something unread.' },
  // Settings
  { page: 'today', target: '#page-today [data-open-settings]', title: 'Make it yours', text: 'Settings → Appearance changes the whole look: themes, colors, wallpapers, glass or clear backgrounds. You’ll also find your account, notifications and this tour again.' },
  { page: 'today', target: null, title: 'You’re ready', text: 'Start by making your first workout in Plan. Have a great session!' },
];

let seenMemory = false;
const seen = () => { try { return seenMemory || localStorage.getItem(SEEN_KEY) === '1'; } catch { return seenMemory; } };
const markSeen = () => { seenMemory = true; try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* private mode */ } };
const wait = ms => new Promise(resolve => setTimeout(resolve, ms));
const el = (tag, className, text) => { const node = document.createElement(tag); node.className = className; if (text != null) node.textContent = text; return node; };

let running = null;

/** Opens the guided tour (from Settings, or once for a new person). */
export async function openTutorial() {
  if (running) return;
  markSeen();
  const root = el('div', 'coach'), hole = el('div', 'coach-hole'), card = el('section', 'coach-card');
  card.setAttribute('role', 'dialog'); card.setAttribute('aria-modal', 'true'); card.setAttribute('aria-labelledby', 'coachTitle');
  const count = el('small', 'coach-count'), title = el('h3', 'coach-title'), text = el('p', 'coach-text');
  title.id = 'coachTitle';
  const actions = el('div', 'coach-actions'), skip = el('button', 'btn btn-ghost btn-sm', 'Skip tour'), back = el('button', 'btn btn-soft btn-sm', 'Back'), next = el('button', 'btn btn-primary btn-sm', 'Next');
  [skip, back, next].forEach(button => { button.type = 'button'; });
  const dots = el('div', 'coach-dots');
  STEPS.forEach(() => dots.append(el('i', '')));
  actions.append(skip, back, next);
  card.append(count, title, text, dots, actions);
  root.append(hole, card);
  document.body.append(root);
  const returnFocus = document.activeElement;
  let at = 0, target = null;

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
    const end = performance.now() + 900;
    while (el && performance.now() < end) {
      await new Promise(resolve => { requestAnimationFrame(resolve); setTimeout(resolve, 50); }); // rAF pauses in a hidden tab
      const r = el.getBoundingClientRect(), key = [Math.round(r.top), Math.round(r.left), Math.round(r.width), Math.round(r.height)].join();
      still = key === last ? still + 1 : 0; last = key;
      if (still >= 5) break;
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
    if (!first) await wait(200);
    if (ticket !== showing) return;
    // Changing tab: a soft dark blur covers the screen so the page slide underneath isn't seen.
    const switching = document.querySelector('.page.active')?.id !== 'page-' + step.page;
    if (switching) { root.classList.add('switching'); await wait(220); if (ticket !== showing) return; go(step.page); await wait(400); }
    if (step.before) { step.before(); await wait(200); }
    if (ticket !== showing) return;
    target = step.target ? document.querySelector(step.target) : null;
    const box = target?.getBoundingClientRect();
    if (box && (box.top < 70 || box.bottom > (window.visualViewport?.height || innerHeight) - 90)) target.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth' });
    await settle(target);
    if (ticket !== showing) return;
    // 2. The spotlight glides to the new spot, then the card comes back with the new text.
    count.textContent = `${at + 1} of ${STEPS.length}`;
    title.textContent = step.title; text.textContent = step.text;
    back.hidden = at === 0;
    next.textContent = at === STEPS.length - 1 ? 'Let’s go' : at === 0 ? 'Show me' : 'Next';
    [...dots.children].forEach((dot, i) => dot.classList.toggle('on', i === at));
    place();
    root.classList.add('ready');
    requestAnimationFrame(() => { if (ticket === showing) root.classList.remove('moving', 'switching'); });
    next.focus({ preventScroll: true });
  };

  const close = () => {
    window.removeEventListener('resize', place); window.visualViewport?.removeEventListener('resize', place);
    document.removeEventListener('keydown', keys, true);
    root.classList.add('closing');
    setTimeout(() => root.remove(), 200);
    running = null;
    go('today');
    returnFocus?.focus?.({ preventScroll: true });
  };
  const keys = (event) => {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); close(); }
    else if (event.key === 'ArrowRight') { event.preventDefault(); if (at < STEPS.length - 1) show(at + 1); }
    else if (event.key === 'ArrowLeft') { event.preventDefault(); if (at > 0) show(at - 1); }
    else if (event.key === 'Tab') { // keep focus inside the tour card
      const items = [skip, back, next].filter(button => !button.hidden);
      const i = items.indexOf(document.activeElement);
      event.preventDefault();
      items[(i + (event.shiftKey ? -1 : 1) + items.length) % items.length].focus();
    }
  };
  next.addEventListener('click', () => { if (at === STEPS.length - 1) close(); else show(at + 1); });
  back.addEventListener('click', () => show(at - 1));
  skip.addEventListener('click', close);
  // Tapping the spotlighted spot or the dim area moves on, like a coach would.
  root.addEventListener('click', (event) => { if (event.target === root || event.target === hole) next.click(); });
  window.addEventListener('resize', place); window.visualViewport?.addEventListener('resize', place);
  document.addEventListener('keydown', keys, true);
  running = { close };
  requestAnimationFrame(() => root.classList.add('open'));
  await show(0);
}

/** Shows the tour once for someone opening the app for the first time. */
export function maybeShowTutorial() {
  // Automated browser tests start every run as a "new person"; they skip the tour.
  if (seen() || navigator.webdriver) return;
  // Anyone with workouts, history or a signed-in account already knows the app.
  let signedIn = false;
  try { signedIn = Object.keys(localStorage).some(key => key.startsWith('sb-') && key.endsWith('-auth-token')); } catch { /* private mode */ }
  if (signedIn || Object.keys(state.workouts || {}).length || Object.keys(state.logs || {}).length) { markSeen(); return; }
  setTimeout(() => { if (!seen() && !document.querySelector('#sheetRoot .sheet-backdrop')) void openTutorial(); }, 900);
}
