// A short first-run tour: four cards, swipe or tap Next, skip any time.
// It opens once for a brand-new person (no workouts, no history) and can be
// replayed from Settings.
import { html } from '../core/dom.js';
import { openSheet } from './sheet.js';
import { icons, navIcons } from './icons.js';
import { state } from '../state.js';

const SEEN_KEY = 'gym:tutorial-seen';

const STEPS = [
  { icon: navIcons.plan, title: 'Plan your week', text: 'Make workouts like Push, Pull or Legs in Plan, then pick which day each one happens.' },
  { icon: icons.dumbbell, title: 'Log every set', text: 'Today shows what’s up next. Start it, tick off sets as you go, and the rest timer runs by itself.' },
  { icon: navIcons.stats, title: 'Watch yourself grow', text: 'Stats turns your lifts into ranks from Iron to Challenger. The calendar shows your rank and meals for every day.' },
  { icon: navIcons.crew, title: 'Bring your friends', text: 'Add friends to compare ranks, see each other’s calendars and plan gym dates together. Meals tracks food and water too.' },
];

let seenMemory = false;
const seen = () => { try { return seenMemory || localStorage.getItem(SEEN_KEY) === '1'; } catch { return seenMemory; } };
const markSeen = () => { seenMemory = true; try { localStorage.setItem(SEEN_KEY, '1'); } catch { /* private mode */ } };

/** Opens the tour (from Settings, or once for a new person). */
export async function openTutorial() {
  markSeen();
  await openSheet({
    title: 'Welcome',
    className: 'tutorial-sheet',
    body: html`
      <div class="tour-track no-swipe" data-tour-track>${STEPS.map((step, i) => html`
        <section class="tour-step" data-tour-step="${i}" aria-roledescription="slide" aria-label="${i + 1} of ${STEPS.length}: ${step.title}"${i ? html` hidden` : ''}>
          <span class="tour-icon" aria-hidden="true">${step.icon}</span>
          <h3>${step.title}</h3><p>${step.text}</p>
        </section>`)}</div>
      <div class="tour-dots" aria-hidden="true">${STEPS.map((_, i) => html`<i data-tour-dot="${i}"></i>`)}</div>
      <div class="tour-actions"><button type="button" class="btn btn-ghost" data-tour-skip>Skip</button><button type="button" class="btn btn-primary" data-tour-next>Next</button></div>`,
    onMount(sheet, close) {
      let at = 0;
      const steps = [...sheet.querySelectorAll('[data-tour-step]')], dots = [...sheet.querySelectorAll('[data-tour-dot]')];
      const next = sheet.querySelector('[data-tour-next]');
      const show = (index, direction = 1) => {
        at = Math.max(0, Math.min(STEPS.length - 1, index));
        steps.forEach((step, i) => {
          step.hidden = i !== at;
          if (i === at) step.animate?.([{ opacity: 0, transform: `translateX(${direction * 24}px)` }, { opacity: 1, transform: 'none' }], { duration: 220, easing: 'ease-out' });
        });
        dots.forEach((dot, i) => dot.classList.toggle('on', i === at));
        next.textContent = at === STEPS.length - 1 ? 'Let’s go' : 'Next';
      };
      next.addEventListener('click', () => { if (at === STEPS.length - 1) close(null); else show(at + 1, 1); });
      sheet.querySelector('[data-tour-skip]').addEventListener('click', () => close(null));
      // Swipe left/right between cards.
      const track = sheet.querySelector('[data-tour-track]');
      let startX = null;
      track.addEventListener('pointerdown', (event) => { startX = event.clientX; });
      track.addEventListener('pointerup', (event) => {
        if (startX === null) return;
        const dx = event.clientX - startX; startX = null;
        if (Math.abs(dx) > 40) show(at + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
      });
      show(0);
    },
  });
}

/** Shows the tour once for someone opening the app for the first time. */
export function maybeShowTutorial() {
  // Automated browser tests start every run as a "new person"; they skip the tour.
  if (seen() || navigator.webdriver) return;
  // Anyone with workouts, history or a signed-in account already knows the app.
  let signedIn = false;
  try { signedIn = Object.keys(localStorage).some(key => key.startsWith('sb-') && key.endsWith('-auth-token')); } catch { /* private mode */ }
  if (signedIn || Object.keys(state.workouts || {}).length || Object.keys(state.logs || {}).length) { markSeen(); return; }
  setTimeout(() => { if (!seen() && !document.querySelector('#sheetRoot .sheet-backdrop')) void openTutorial(); }, 700);
}
