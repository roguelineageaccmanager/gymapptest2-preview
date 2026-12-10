// Preview-only test tools. Copied into the phone preview site when it is
// published; never part of the app or the APK. Everything here works on local
// (signed-out) data only, so a real account is never touched.
import { state, savePlan, saveLogs, saveBypass, setWeight } from './js/state.js';
import { html, toast } from './js/core/dom.js';
import { read, write, emit } from './js/core/store.js';
import { ymd, addDays, mondayIndex } from './js/core/dates.js';
import { openSheet, confirmDialog } from './js/ui/sheet.js';
import { openSession, openExerciseTest } from './js/ui/session.js';
import { openTutorial } from './js/ui/tutorial.js';
import { setEveningReminder } from './js/ui/diet.js';
import { go } from './js/core/router.js';
import { openAnnouncements } from './js/ui/announcements.js';
import { previewFriendRequest } from './js/ui/crew.js';
import { supabase } from './js/cloud/client.js';

const signedIn = () => { try { return Object.keys(localStorage).some(k => k.startsWith('sb-') && k.endsWith('-auth-token')); } catch { return false; } };
// Buttons that write workouts, plans or weights. They only run signed out:
// signed in, they would change the real account (this happened on 6 Dec).
const WRITES = new Set(['workout', 'warmups', 'savedToday', 'planNone']);
const DEMO_KEY = 'previewDemoData';
// Demo data on a guest phone would join the account at sign-in, so signing in
// is refused until the phone is cleared.
if (supabase?.auth) {
  for (const name of ['signInWithPassword', 'signInWithOtp', 'signInWithOAuth', 'signInWithIdToken', 'signUp', 'verifyOtp']) {
    const real = supabase.auth[name]?.bind(supabase.auth);
    if (!real) continue;
    supabase.auth[name] = (...args) => read(DEMO_KEY, false)
      ? Promise.resolve({ data: { user: null, session: null }, error: { message: 'This phone has demo data. Open Test → Clear this phone before signing in.' } })
      : real(...args);
  }
}
const id = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);
const pick = list => list[Math.floor(Math.random() * list.length)];
const between = (lo, hi) => lo + Math.random() * (hi - lo);
const round = (value, step = 2.5) => Math.round(value / step) * step;

const ROUTINES = {
  Push: [['Barbell Bench Press', 60, 3, '8'], ['Incline Dumbbell Press', 22, 3, '10'], ['Triceps Pushdown', 25, 3, '12']],
  Pull: [['Barbell Row', 55, 3, '8'], ['Pull-up', 0, 3, '8'], ['Cable Curl', 20, 3, '12']],
  Legs: [['Barbell Back Squat', 80, 3, '6'], ['Romanian Deadlift', 70, 3, '8'], ['Leg Press', 140, 3, '10']],
};
const FOODS = {
  Breakfast: [['Oats with milk', 380, 16, 58, 9, 250], ['Greek yogurt + berries', 220, 20, 24, 4, 200], ['Eggs on toast', 410, 24, 30, 20, null]],
  Lunch: [['Chicken rice bowl', 640, 48, 72, 14, 400], ['Tuna wrap', 520, 36, 48, 18, null], ['Beef pasta', 710, 42, 85, 20, 380]],
  Dinner: [['Salmon, potatoes, greens', 680, 44, 52, 28, 450], ['Turkey chili', 590, 46, 50, 18, 400], ['Steak and rice', 760, 52, 70, 26, 420]],
  Snacks: [['Protein shake', 160, 30, 4, 2, null], ['Banana', 105, 1, 27, 0, 120], ['Peanut butter toast', 290, 11, 28, 16, null]],
};

function seedDemo() {
  const today = new Date();
  // Plan: Push/Pull/Legs twice, Saturday left as "None" so the Plan reminder shows, Sunday Rest.
  state.workouts = Object.fromEntries(Object.entries(ROUTINES).map(([name, items]) => [name, items.map(([ex, , sets, reps]) => ({ name: ex, sets, reps }))]));
  state.schedule = { 0: 'Push', 1: 'Pull', 2: 'Legs', 3: 'Push', 4: 'Pull', 5: null, 6: null };
  write('restDays:guest', [6]);
  // ~10 weeks of history with slow progress, a few missed days and two bypass days.
  const logs = {}, bypass = {};
  for (let back = 70; back >= 1; back--) {
    const day = addDays(today, -back), ds = ymd(day), routine = state.schedule[mondayIndex(day.getDay())];
    if (!routine) continue;
    if (Math.random() < .12) { if (Math.random() < .3) bypass[ds] = true; continue; }
    const progress = (70 - back) / 70;
    logs[ds] = [{ id: id(), day: routine, time: ds + 'T' + pick(['07', '12', '18']) + ':30:00.000Z', duration: Math.round(between(45, 80)) * 60,
      exercises: ROUTINES[routine].map(([name, start, sets, reps]) => ({ name, target: reps,
        sets: Array.from({ length: sets }, () => ({ w: start ? String(round(start * (1 + .25 * progress) + between(-2, 2))) : '', r: String(Math.max(4, +reps + Math.round(between(-2, 1)))), done: true })) })) }];
  }
  state.logs = logs;
  state.bypass = bypass;
  state.scheduleHistory = {}; // the demo plan applies to all past days too
  savePlan({ silent: true }); saveLogs({ silent: true }); saveBypass({ silent: true });
  for (let back = 60; back >= 0; back -= 3) setWeight(ymd(addDays(today, -back)), Math.round((83 - (60 - back) * .05 + between(-.4, .4)) * 10) / 10);
  // Meals: 30 days with macros (today only breakfast), water, goals and a checklist.
  const diary = [], water = [];
  for (let back = 30; back >= 0; back--) {
    const ds = ymd(addDays(today, -back));
    for (const meal of back ? ['Breakfast', 'Lunch', 'Dinner', ...(Math.random() < .6 ? ['Snacks'] : [])] : ['Breakfast']) {
      const [name, kcal, protein, carbs, fat, grams] = pick(FOODS[meal]);
      diary.push({ id: id(), date: ds, meal, name, kcal, protein, carbs, fat, portions: pick([1, 1, 1, 1.5]), ...(grams ? { gramsPerServing: grams } : {}), schemaVersion: 2 });
    }
    for (let i = 0; i < (back ? Math.round(between(4, 9)) : 2); i++) water.push({ id: id(), date: ds, ml: pick([250, 330, 500]) });
  }
  write('dietDiary:guest', diary); write('dietDiary:guest:schema', 2);
  write('dietDiary:guest:goals', { kcal: 2600, protein: 180, carbs: 280, fat: 80 });
  write('dietDiary:guest:water', water); write('dietDiary:guest:water:goal', 3000);
  write('dietDiary:guest:checklist', [{ id: id(), label: 'Creatine', days: [ymd(addDays(today, -1))] }, { id: id(), label: 'Vitamin D', days: [] }, { id: id(), label: 'Stretch 10 min', days: [] }]);
  write('dietDiary:guest:favorites', [{ name: 'Protein shake', kcal: 160, protein: 30, carbs: 4, fat: 2 }]);
}

function showUpdate() {
  // Pretend the server has a newer version for the next check.
  const real = window.fetch;
  window.fetch = (input, init) => String(input).includes('Version')
    ? (window.fetch = real, Promise.resolve(new Response(JSON.stringify({ version: '99.0.0' }), { headers: { 'Content-Type': 'application/json' } })))
    : real(input, init);
  window.dispatchEvent(new CustomEvent('gym:check-update', { detail: { manual: false } }));
}

const ACTIONS = {
  exerciseTest() {
    openExerciseTest([
      {name:'Incline Dumbbell Curl',cat:'biceps',sets:2,warmupSets:1,target:'8–12 reps'},
      {name:'Dumbbell Pullover',cat:'lats',sets:2,target:'8–12 reps'},
      {name:'Single-Arm Cable Row',cat:'back',unilateral:true,sets:4,warmupSets:2,target:'8–12 reps',attachment:'handle'},
      {name:'Single-Leg Leg Press',cat:'quads',unilateral:true,sets:4,target:'8–12 reps'},
      {name:'Plank',cat:'abs',sets:2,target:'30 s'},
      {name:'Side Plank',cat:'abs',sets:2,target:'30 s'},
      {name:'Pull-Up',cat:'lats',sets:2,target:'8–12 reps'},
      {name:'Assisted Pull-Up',cat:'lats',sets:2,target:'8–12 reps'},
      {name:'Weighted Dip',cat:'triceps',sets:2,target:'8–12 reps'},
      {name:'Plate-Loaded Leg Press',cat:'quads',sets:2,target:'8–12 reps'},
      {name:'Smith Machine Squat',cat:'quads',sets:2,target:'8–12 reps'},
      {name:'Treadmill Run',cat:'conditioning',sets:2,target:'60 s'},
    ]);
  },
  async demo() {
    if (signedIn()) { toast('Sign out first: demo data only goes on a signed-out (guest) phone.', { tone: 'error' }); return; }
    if (!await confirmDialog('This replaces the guest workouts, history, meals, water and weights on this phone with random test data.', { title: 'Load demo account?', ok: 'Load demo' })) return;
    write(DEMO_KEY, true); seedDemo(); location.reload();
  },
  workout() {
    const routine = state.schedule[mondayIndex(new Date().getDay())] || Object.keys(state.workouts)[0];
    if (!routine) { toast('Load the demo account or make a workout first.'); return; }
    openSession(routine, ymd(), { fresh: true });
  },
  update: showUpdate,
  tour: () => openTutorial(),
  evening() { setEveningReminder('00:00'); go('today'); toast('Evening check-in is on the Today screen now.'); },
  planNone() {
    for (let i = 0; i < 7; i++) state.schedule[i] = null;
    write('restDays:' + 'guest', []); savePlan(); go('plan');
  },
  toast: () => toast('New PR · Bench press · 82.5 kg', { tone: 'accent' }),
  // A pretend request from @alex: badge on Friends, the toast, and (signed in) the
  // request card with Accept / Decline in Friends → Friends. Nothing is sent.
  friendRequest() {
    if (!previewFriendRequest()) setTimeout(() => toast('Sign in to see the request card in Friends; the badge and toast work signed out too.'), 2500);
  },
  friendDot() { document.querySelector('.nav-btn[data-page="crew"]')?.classList.add('has-news'); toast('The Friends button now shows an unread dot.'); },
  gymDate: () => toast('@alex is going to the gym tomorrow at 18:00', { tone: 'accent', action: { label: 'See', onClick: () => emit('gym:open-dates') } }),
  updatePost: () => toast('Gym Tracker 5.1.0 is out.', { tone: 'accent', ms: 8000, action: { label: 'What’s new', onClick: () => openAnnouncements('update') } }),
  rankUp: () => toast('Rank up · Barbell Bench Press is now Gold 2', { tone: 'accent' }),
  restOver() { navigator.vibrate?.([200, 100, 200]); toast('Rest over for Barbell Bench Press'); },
  longToast: () => toast('This is a long message to check how toasts wrap on a small phone screen without covering the buttons underneath.'),
  burst() {
    toast('Set logged.');
    setTimeout(() => toast('New PR · Squat · 120 kg', { tone: 'accent', background: true }), 300);
    setTimeout(() => toast('Friend request from @sam', { background: true }), 600);
  },
  savedToday() {
    const routine = state.schedule[mondayIndex(new Date().getDay())] || Object.keys(state.workouts)[0];
    if (!routine) { toast('Load the demo account first.'); return; }
    const ds = ymd();
    state.logs[ds] = [{ id: id(), day: routine, time: new Date().toISOString(), duration: 3720,
      exercises: (state.workouts[routine] || []).map(e => ({ name: e.name, target: e.reps || '8', sets: Array.from({ length: e.sets || 3 }, () => ({ w: '60', r: '8', done: true })) })) }];
    saveLogs(); go('today'); toast('Today now has a saved workout.');
  },
  warmups() {
    const ex = [['Single-Arm Plate-Loaded Pulldown', '50', true], ['Plate-Loaded Leg Press', '140'], ['Smith Machine Shoulder Press', '50'], ['Single-Arm Cable Lateral Raises', '7.5', true], ['Barbell Bench Press', '72.5']];
    state.workouts['Warm-up test'] = ex.map(([name, , unilateral]) => ({ name, sets: 2, reps: '8–12', ...(unilateral ? { unilateral: true } : {}) }));
    const ds = ymd(addDays(new Date(), -2));
    state.logs[ds] = [...(state.logs[ds] || []), { id: id(), day: 'Warm-up test', time: ds + 'T12:00:00.000Z', duration: 2400,
      exercises: ex.map(([name, w, unilateral]) => ({ name, target: '8', ...(unilateral ? { unilateral: true } : {}), sets: (unilateral ? [w, w] : [w]).map(x => ({ w: x, r: '8', done: true })) })) }];
    savePlan({ silent: true }); saveLogs({ silent: true });
    openSession('Warm-up test', ymd(), { fresh: true });
  },
  undo: () => toast('Workout deleted.', { action: { label: 'Undo', onClick: () => toast('Undo pressed.') } }),
  error: () => toast('Could not reach the server. Try again.', { tone: 'error' }),
  effects() {
    const on = read('gymFullVisualEffects', true) !== false;
    write('gymFullVisualEffects', !on); location.reload();
  },
  async clear() {
    if (!await confirmDialog('Removes everything this preview saved on this phone (guest data, settings, appearance). Your real account in the cloud is not touched.', { title: 'Clear this phone?', ok: 'Clear', danger: true })) return;
    localStorage.clear(); sessionStorage.clear(); location.reload();
  },
};

const BUTTONS = [
  ['Data', [['demo', 'Load demo account'], ['clear', 'Clear this phone']]],
  ['Workout', [['exerciseTest', 'Exercise test'],['workout', 'Start today’s workout'], ['warmups', 'Warm-up test workout'], ['savedToday', 'Finish today’s workout'], ['planNone', 'Plan: all days “None”']]],
  ['Friends', [['friendRequest', 'Friend request'], ['friendDot', 'Unread dot on Friends'], ['gymDate', 'Gym date invite']]],
  ['Screens', [['update', 'Show update pill'], ['tour', 'Show app tour'], ['evening', 'Evening check-in now']]],
  ['Messages', [['toast', 'New PR'], ['rankUp', 'Rank up'], ['restOver', 'Rest over'], ['updatePost', 'New update posted'], ['undo', 'Toast with Undo'], ['error', 'Error toast'], ['longToast', 'Long toast'], ['burst', 'Three at once']]],
];

function openPanel() {
  if (document.documentElement.hasAttribute('data-account-required')) {
    void openSheet({ title:'Preview tools',
      actions:[{label:'Exercise test',tone:'primary',value:true},{label:'Close'}],
    }).then(start=>{ if (start) ACTIONS.exerciseTest(); });
    return;
  }
  const effects = read('gymFullVisualEffects', true) !== false;
  openSheet({
    title: 'Preview tools',
    subtitle: 'Unreleased preview · only on this test site',
    className: 'dev-panel-sheet',
    body: html`${BUTTONS.map(([group, items]) => html`<section class="dev-group"><h3>${group}</h3><div class="dev-buttons">${items.map(([action, label]) => html`<button type="button" class="btn btn-soft btn-sm" data-dev="${action}">${label}</button>`)}</div></section>`)}
      <section class="dev-group"><h3>Display</h3><div class="dev-buttons"><button type="button" class="btn btn-soft btn-sm" data-dev="effects">Full effects: ${effects ? 'on' : 'off'}</button></div></section>
      <p class="muted small">${signedIn() ? 'You are signed in: demo data and the workout test buttons are off so your account is never changed. Friends, chat and meal sharing use your real account.' : 'Guest mode: demo data stays on this phone. Sign in from Settings to test friends, chat and meal sharing.'}</p>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', event => {
        const button = event.target.closest('[data-dev]');
        if (!button) return;
        close(null);
        const action = button.dataset.dev;
        if (WRITES.has(action) && signedIn()) { setTimeout(() => toast('Signed in: workout test buttons are off so your account isn’t changed. Sign out to use them.', { tone: 'error' }), 250); return; }
        setTimeout(() => ACTIONS[action]?.(), 250);
      });
    },
  });
}

const fab = document.createElement('button');
fab.type = 'button'; fab.className = 'dev-fab'; fab.textContent = 'Test';
fab.setAttribute('aria-label', 'Preview tools');
fab.addEventListener('click', openPanel);
document.body.append(fab);

// The preview keeps the same app version between publishes, so the app's own
// update pill doesn't cover preview builds. A downloaded preview build is
// switched to quietly while the app is in the background (no extra message).
(async () => {
  const reg = await navigator.serviceWorker?.getRegistration().catch(() => null);
  if (!reg) return;
  let waiting = null;
  const apply = () => {
    if (!waiting || !document.hidden || !navigator.serviceWorker.controller) return;
    const sw = waiting; waiting = null;
    navigator.serviceWorker.addEventListener('controllerchange', () => location.reload(), { once: true });
    sw.postMessage('skip-waiting');
  };
  const offer = (sw) => { if (sw) { waiting = sw; apply(); } };
  const watch = (sw) => sw?.addEventListener('statechange', () => { if (sw.state === 'installed') offer(sw); });
  if (reg.waiting) offer(reg.waiting);
  watch(reg.installing);
  reg.addEventListener('updatefound', () => watch(reg.installing));
  const check = () => reg.update().catch(() => {});
  check();
  setInterval(check, 60000);
  document.addEventListener('visibilitychange', () => { if (document.hidden) apply(); else check(); });
})();
