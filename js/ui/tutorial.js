// First-run guided tour: the screen dims, the real button being explained is
// spotlighted, and a small card says what it does and what to tap next. It moves
// between tabs by itself. Skip any time; replay it from Settings.
import { state } from '../state.js';
import { go } from '../core/router.js';

const SEEN_KEY = 'gym:tutorial-seen';

const STEPS = [
  { page: 'today', target: null, title: 'Welcome! 👋', text: 'This quick tour shows you around. It takes under a minute, and you can skip it any time.' },
  { page: 'today', target: '.nav-btn[data-page="plan"]', title: 'Start in Plan', text: 'Your workouts live here. Let’s have a look.' },
  { page: 'plan', target: '#page-plan [data-new]', title: 'Make a workout', text: 'Tap New workout, give it a name like Push, Pull or Legs, then add exercises from the library.' },
  { page: 'plan', target: '#page-plan .plan-week', title: 'Plan your week', text: 'Pick a workout or Rest for each day. Days say “None” with a small ! until you choose.' },
  { page: 'today', target: '.nav-btn[data-page="today"]', title: 'Today', text: 'Shows the workout that’s up next. Start it, tick off sets, and the rest timer runs by itself.' },
  { page: 'stats', target: '.nav-btn[data-page="stats"]', title: 'Stats and ranks', text: 'Your lifts become ranks from Iron to Challenger. The Calendar tab shows every day with its rank and meals.' },
  { page: 'diet', target: '.nav-btn[data-page="diet"]', title: 'Meals', text: 'Log food, water and macros. Your day’s calories show up on Today too.' },
  { page: 'crew', target: '.nav-btn[data-page="crew"]', title: 'Friends', text: 'Add friends to compare ranks, see each other’s plans and calendars, and share meals if you want.' },
  { page: 'today', target: '.page.active [data-open-settings]', title: 'Make it yours', text: 'Settings has colors, backgrounds, glass effects, the rest alert and this tour again. Have a good workout!' },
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
    }
    const cardBox = card.getBoundingClientRect(), gap = 14, margin = 12;
    let top = view.h / 2 - cardBox.height / 2;
    if (box) top = box.bottom + gap + cardBox.height < view.h - margin ? box.bottom + gap : Math.max(margin, box.top - gap - cardBox.height);
    card.style.setProperty('--top', Math.round(top) + 'px');
    card.style.setProperty('--arrow', box ? Math.round(Math.min(Math.max(box.left + box.width / 2, 40), view.w - 40)) + 'px' : '50%');
    card.dataset.side = box ? (top > box.top ? 'below' : 'above') : 'center';
  };

  const show = async (index) => {
    at = Math.max(0, Math.min(STEPS.length - 1, index));
    const step = STEPS[at];
    root.classList.add('moving');
    if (document.querySelector('.page.active')?.id !== 'page-' + step.page) { go(step.page); await wait(420); }
    target = step.target ? document.querySelector(step.target) : null;
    target?.scrollIntoView?.({ block: 'center', behavior: 'instant' });
    count.textContent = `${at + 1} of ${STEPS.length}`;
    title.textContent = step.title; text.textContent = step.text;
    back.hidden = at === 0;
    next.textContent = at === STEPS.length - 1 ? 'Let’s go' : at === 0 ? 'Show me' : 'Next';
    [...dots.children].forEach((dot, i) => dot.classList.toggle('on', i === at));
    place();
    root.classList.remove('moving');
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
