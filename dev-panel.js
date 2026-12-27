// Preview-only test tools. Copied into the phone preview site when it is
// published; never part of the app or the APK. Everything here works on local
// (signed-out) data only, so a real account is never touched.
import { state, savePlan, saveLogs, saveBypass, saveSettings, setWeight } from './js/state.js';
import { $, html, render, toast } from './js/core/dom.js';
import { read, write, emit, previewStorage, previewSession, previewDemoAccounts, previewDemoProfile, savePreviewDemoAccount } from './js/core/store.js';
import { ymd, addDays, mondayIndex } from './js/core/dates.js';
import { openSheet, confirmDialog } from './js/ui/sheet.js';
import { openSession, openExerciseTest } from './js/ui/session.js';
import { openTutorial, openWhatsNew, PLAN_UPDATE_VERSION } from './js/ui/tutorial.js';
import { chooseFoodMethod, editFood, setEveningReminder } from './js/ui/diet.js';
import { go } from './js/core/router.js';
import { previewFriendRequest, trainingNowCard } from './js/ui/crew.js';
import { supabase } from './js/cloud/client.js';
import { account } from './js/cloud/sync.js';
import { friendCalendar } from './js/ui/calendar.js';
import { openStatsCalendar } from './js/ui/stats.js';
import { openRankCalculator } from './js/ui/strength.js';
import { pickWorkoutExercise } from './js/ui/exercise-picker.js';
import { exerciseDisplayName, exerciseId } from './js/domain/exercises.js';
import { CATALOG } from './js/domain/catalog.js';
import { sanitizeExercise } from './js/domain/plan.js';
import { PALETTES } from './js/domain/appearance.js';
import { targetValue } from './js/domain/measurement.js';
import { bodyLoadMode, bodyWeightOn, withLoggingSides } from './js/domain/exercise-logging.js';
import { segTabs } from './js/ui/seg-tabs.js';
import { installLatestUpdate } from './js/native.js';
import { PLAN_UPDATE_NOTES } from './js/ui/patch-notes.js';
import { applyTheme, fullVisualEffects, previewEntryPalette, setVisualEffects } from './js/ui/theme.js';
import { icons } from './js/ui/icons.js';

const signedIn = () => { if (account.user) return true; try { return !!(supabase && localStorage.getItem(supabase.auth.storageKey)); } catch { return false; } };
// Buttons that write workouts, plans or weights. They only run signed out:
// signed in, they would change the real account (this happened on 6 Dec).
const WRITES = new Set(['workout','warmups','savedToday','planNone','layoutWorkout','evening']);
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

// The first day is a quick pass through the main logging modes. The other
// workouts let you compare related loads, side rows, attachments and timers.
const bench = ['Barbell Bench Press', 60, 3, '8–12 reps', {warmupSets:2, progressKg:2.5}];
const PRACTICE_WORKOUTS = {
  'Logging sampler': [
    bench,
    ['Pull-up', 0, 1, '6 reps'],
    ['Plank', 0, 1, '30 s', {rest:30}],
    ['Incline Dumbbell Press', 22, 1, '8 reps'],
    ['Assisted Pull-Up', 20, 1, '8 reps', {grip:'overhand'}],
    ['Weighted Pull-Up', 10, 1, '4 reps'],
    ['Barbell Row', 50, 1, '8 reps'],
  ],
  Bodyweight: [
    ['Pull-up', 0, 2, '6 reps'],
    ['Assisted Pull-Up', 20, 2, '8 reps', {grip:'overhand'}],
    ['Weighted Pull-Up', 10, 2, '4 reps'],
    ['Band Assisted Pull-Up', 0, 2, '8 reps'],
    ['Push-up', 0, 2, '10 reps'],
    ['Weighted Dip', 10, 2, '6 reps'],
  ],
  'Holds and cardio': [
    ['Plank', 0, 2, '30 s', {rest:30}],
    ['Side Plank', 0, 4, '25 s', {unilateral:true, rest:25}],
    ['Weighted Plank', 5, 2, '20 s', {rest:30}],
    ['Dead Hang', 0, 2, '20 s'],
    ['Incline Treadmill Walk', 0, 1, '120 s'],
    ['Stair Climber', 0, 1, '90 s'],
  ],
  Dumbbells: [
    ['Incline Dumbbell Press', 22, 2, '8–12 reps', {warmupSets:1}],
    ['Incline Dumbbell Curl', 12, 2, '8–12 reps', {supersetNext:true}],
    ['Dumbbell Lateral Raise', 6, 2, '12–15 reps'],
    ['Dumbbell Pullover', 20, 2, '10–12 reps'],
    ['Dumbbell Squat', 16, 2, '8 reps'],
    ['Dumbbell Lunges', 10, 2, '8 reps'],
  ],
  'Cables and sides': [
    ['Lat Pulldown', 40, 2, '8–12 reps', {attachment:'latbar', grip:'wide'}],
    ['Single-Arm Cable Row', 25, 4, '8–12 reps', {unilateral:true, attachment:'handle', warmupSets:2}],
    ['Single-Arm Plate-Loaded Pulldown', 30, 4, '8–12 reps', {unilateral:true}],
    ['Single-Leg Plate-Loaded Leg Press', 45, 4, '8–12 reps', {unilateral:true}],
    ['Cable Curl', 20, 2, '8–12 reps'], // Leave one attachment open for the Plan reminder.
  ],
  'Legs and machines': [
    ['Plate-Loaded Leg Press', 140, 3, '8–12 reps', {warmupSets:2, progressKg:5}],
    ['Leg Press', 80, 2, '8 reps'],
    ['Smith Machine Squat', 50, 2, '8 reps'],
    ['Leg Extension', 37.5, 3, '10–12 reps'],
    ['Seated Band Hamstring Curl', 0, 2, '12–15 reps'],
  ],
  'Free weights': [
    bench,
    ['Barbell Back Squat', 85, 3, '6–8 reps', {warmupSets:2}],
    ['EZ-Bar Curl', 20, 2, '10 reps'],
    ['Goblet Squat', 16, 2, '8 reps'],
    ['Double Kettlebell Push Press', 12, 2, '8 reps'],
    ['Plate Pinch', 5, 2, '20 s'],
  ],
};

const SEEDED_DEMO = 'previewAccountSeeded';
const CATEGORIES = new Map(CATALOG.map(entry => [exerciseId(entry.name), entry.cat]));

function practiceExercise([name, plannedWeight, sets, target, setup]) {
  return sanitizeExercise({name, cat:CATEGORIES.get(exerciseId(name)), plannedWeight, sets, target, ...setup});
}

// Use the same side expansion and dated bodyweight snapshots as a real log.
function practiceLog(routine, date) {
  const bodyWeightKg = bodyWeightOn(state.weights, date);
  return routine.map(withLoggingSides).map(exercise => {
    const {name, target, unilateral, attachment, grip, plannedWeight, sets} = exercise;
    const body = bodyLoadMode(name);
    const count = parseInt(targetValue(exercise), 10) || 8;
    return {
      name, target, unilateral, attachment, grip,
      ...(body && bodyWeightKg != null ? {bodyWeightKg} : {}),
      sets: Array.from({length:sets}, () => ({
        w: plannedWeight ? String(plannedWeight) : '',
        r: String(count),
        ...(body === 'band' ? {note:'Light band'} : {}),
        done: true,
      })),
    };
  });
}

function seedDemoAccount() {
  if (read(SEEDED_DEMO, false)) return;
  const now = new Date();
  seedMealsAndWeights(now);
  const names = Object.keys(PRACTICE_WORKOUTS);
  state.workouts = Object.fromEntries(names.map(name => [name, PRACTICE_WORKOUTS[name].map(practiceExercise)]));
  // Start with the sampler regardless of weekday without losing a workout.
  const today = mondayIndex(now.getDay());
  state.schedule = Object.fromEntries(names.map((name, offset) => [(today + offset) % 7, name]));
  write('restDays:guest', []);
  state.logs = {};
  state.bypass = {};
  for (let ago = names.length * 2; ago >= 1; ago--) {
    const past = addDays(now, -ago), date = ymd(past);
    const day = state.schedule[mondayIndex(past.getDay())];
    const exercises = practiceLog(state.workouts[day], date);
    state.logs[date] = [{id:id(), day, time:date + 'T12:00:00.000Z', duration:1800, exercises}];
  }
  Object.assign(state.settings, {autoWarmup:true, restTimers:true, weightPicker:true, suggestNextWeight:true, progressSuggestions:true,
    rotation:{on:false,cycle:names.flatMap(name => [name, null])}});
  saveSettings();
  savePlan({silent:true});
  saveLogs({silent:true});
  saveBypass({silent:true});
  write(SEEDED_DEMO, true);
}

function openDemoAccount(id) {
  const url = new URL(location.href);
  if (id) url.searchParams.set('demo-account', id);
  else url.searchParams.delete('demo-account');
  location.assign(url);
}

function demoAccounts() {
  const accounts = previewDemoAccounts();
  const combined = accounts.find(profile => profile.combined);
  const earlier = accounts.filter(profile => profile.id !== combined?.id);
  return openSheet({
    title:'Demo account',
    body:html`<p>Try pull-ups, timed planks, dumbbells and machines across seven workouts.${combined ? '' : ' Start with an 80 kg sample weigh-in.'}</p>
      <p class="muted small">Your demo history stays on this device.</p>
      ${previewDemoProfile ? html`<p>Using <b>${previewDemoProfile.name}</b></p>` : ''}
      ${!combined || combined.id !== previewDemoProfile?.id ? html`<div class="demo-profile-list">
        <button type="button" class="btn btn-primary" data-create-demo="lab">${combined ? 'Resume demo' : 'Start demo'}</button>
      </div>` : ''}
      ${earlier.length ? html`<details><summary>Earlier demos</summary><div class="demo-profile-list">${earlier.map(profile => html`
        <button type="button" class="btn btn-soft" data-open-demo="${profile.id}"${profile.id === previewDemoProfile?.id ? ' disabled' : ''}>${profile.name}</button>
      `)}</div></details>` : ''}`,
    actions: previewDemoProfile ? [{label:'Exit demo',value:'exit',tone:'secondary'}] : [],
    onMount(sheet, close) {
      sheet.addEventListener('click', event => {
        const existing = event.target.closest('[data-open-demo]')?.dataset.openDemo;
        if (existing && earlier.some(profile => profile.id === existing)) return close(existing);
        if (!event.target.closest('[data-create-demo]')) return;
        try {
          // Recheck the index on tap in case another preview tab started it.
          const current = previewDemoAccounts().find(profile => profile.combined);
          if (current) return close(current.id);
          const profile = {id:crypto.randomUUID(), name:'Exercise lab', template:'lab', combined:true};
          savePreviewDemoAccount(profile);
          close(profile.id);
        } catch { toast('Could not save this demo in the browser.', {tone:'error'}); }
      });
    },
  }).then(choice => {
    if (choice) openDemoAccount(choice === 'exit' ? null : choice);
  });
}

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
  seedMealsAndWeights(today);
}

function seedMealsAndWeights(today) {
  for (let back = 60; back > 0; back -= 3) setWeight(ymd(addDays(today, -back)), Math.round((83 - (60 - back) * .05 + between(-.4, .4)) * 10) / 10);
  setWeight(ymd(today), 80); // Predictable pull-up examples: 80 kg, 60 kg assisted, 90 kg weighted.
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

function crowdedFriends() {
  const people = ['WeekendWarriorWithALongName','TheEarlyMorningLifter',
    ...Array.from({length:10},(_,i)=>'Teammate '+(i+1))].map(username=>({username}));
  return openSheet({
    title:'Training now',
    className:'dev-crowd-sheet',
    body:html`<section class="crew-today">${trainingNowCard(people)}</section>`,
    onMount(sheet,close) { sheet.querySelector('.crew-live').onclick = () => close(true); },
  }).then(opened=>{if(opened)go('crew');});
}

function profileCalendarSample() {
  const viewer = account.user?.id, prefix = ymd().slice(0,7);
  const calendar = friendCalendar(viewer,viewer,{readMonth(date) {
    const key = date.slice(0,7), days = ['01','03','05','08','12','16','20','23','26'];
    return {counts:new Map(days.map(day=>[key+'-'+day,day==='08'?2:1])),
      names:new Map(days.map(day=>[key+'-'+day,day==='08'?['Push','Long workout name']:['Legs']]))};
  }});
  calendar.ranks({version:1,days:{[prefix+'-05']:310,[prefix+'-08']:245,[prefix+'-12']:270}});
  return openSheet({title:'Profile calendar',className:'member-profile-sheet',
    body:html`<div class="member-profile">${calendar.markup([{name:'Push',days:[0,3]},{name:'Pull',days:[1,4]},{name:'Legs',days:[2,5]}])}</div>`,
    onMount(sheet) { calendar.connect(sheet.querySelector('[data-profile-calendar]')); },
  }).finally(()=>calendar.close());
}

const ACTIONS = {
  demoAccounts,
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
  tour: () => openTutorial(),
  updateTour: () => openWhatsNew(),
  progress() {
    if (!previewDemoProfile && !signedIn()) return demoAccounts();
    go('stats');
    document.getElementById('stats-tab-progress')?.click();
  },
  calendar: () => openStatsCalendar(),
  profileCalendar: profileCalendarSample,
  crowd: crowdedFriends,
  reload: installLatestUpdate,
  meal() { go('diet'); void chooseFoodMethod('Breakfast'); },
  barcodeScan() { go('diet'); void editFood('Breakfast', null, 'barcode'); },
  nutritionScan() { go('diet'); void editFood('Breakfast', null, 'label'); },
  training() { go('plan'); document.querySelector('#plan-tab-training')?.click(); },
  twoPhones() { window.open(new URL('phone.html?phones=2', location.href), '_blank', 'noopener'); },
  socialTesting() {
    if (previewDemoProfile || !signedIn() && !document.documentElement.hasAttribute('data-account-required')) return go('crew');
    if (!signedIn()) return demoAccounts();
    const url = new URL('phone.html?phones=2', location.href);
    return openSheet({
      title:'Test Friends and Socials',
      body:html`<p>Sign in with a separate preview account on each phone. In Friends, add the other account by its @username to try requests, profiles and Gym dates.</p>
        <p>Use Create account on either phone if you need a preview account.</p>
        <a class="btn btn-primary btn-block" href="${url.href}" target="_blank" rel="noopener">Open two phones</a>`,
    });
  },
  friendAccepted: () => toast('Friend request accepted.', {action:{label:'Friends',onClick:()=>go('crew')}}),
  gymReminder: () => toast('Gym date starts in 30 minutes.', {action:{label:'Gym dates',onClick:()=>emit('gym:open-dates')}}),
  rankCalculator: () => openRankCalculator(),
  async exerciseLibrary() {
    const entry = await pickWorkoutExercise([], state.lastUsed);
    if (entry) toast(exerciseDisplayName(entry.name));
  },
  blackStars() {
    applyTheme({...state.settings,theme:{base:'dark',preset:'custom',color:'#d6e1eb'},backgroundColor:'#000000',
      surfaceColor:'#111111',textColor:'#f0f3f7',glassSurfaces:false,wallpaperGlass:false,
      clearBackgrounds:true,starBackground:true});
    return openSheet({title:'Stars on pure black',body:html`<p>Preview of clear backgrounds with Glass off.</p>`})
      .finally(()=>applyTheme());
  },
  layoutWorkout() {
    const name = 'Preview workout';
    write(DEMO_KEY,true);
    state.workouts[name]=[
      {name:'Incline Dumbbell Curl',cat:'biceps',target:'8–12 reps',sets:3,rest:45},
      {name:'Lat Pulldown',cat:'back',target:'8–12 reps',sets:3,rest:45,attachment:'latbar',grip:'wide'},
      {name:'Side Plank',cat:'abs',target:'30 s',sets:2,rest:20},
    ];
    savePlan({silent:true});
    openSession(name,ymd(),{fresh:true});
  },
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
  updatePost: () => openSheet({title:'Gym Tracker v'+PLAN_UPDATE_VERSION,subtitle:'Announcement preview',settleHistory:true,
    body:html`<ul class="dev-release-notes">${PLAN_UPDATE_NOTES.map(note=>html`<li>${note}</li>`)}</ul>`,
    actions:[{label:'Update tour',value:'tour',tone:'primary'},{label:'Done'}],
  }).then(action=>{if(action==='tour')void openWhatsNew();}),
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
      exercises: practiceLog(state.workouts[routine] || [], ds) }];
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
  effects() { setVisualEffects(!fullVisualEffects()); },
  async clear() {
    if (!await confirmDialog('Removes everything this preview saved on this phone (guest data, settings, appearance). Your real account in the cloud is not touched.', { title: 'Clear this phone?', ok: 'Clear', danger: true })) return;
    previewStorage.clear();
    const authKey = supabase?.auth?.storageKey;
    if (authKey) [authKey, authKey + '-code-verifier', authKey + '-user'].forEach(key => localStorage.removeItem(key));
    previewSession.removeItem('gymOpenSession');
    previewSession.removeItem('hideInstall');
    location.reload();
  },
};

const BUTTONS = [
  ['Playground', [['demoAccounts','Demo account'],['socialTesting','Friends and Socials'],['twoPhones','Two phones'],['training','Training settings'],['barcodeScan','Product-code scanner'],['nutritionScan','Nutrition-label scanner']]],
  ['Screens', [['updateTour','Update tour'],['updatePost','Update announcement'],['progress','Progress pictures'],['calendar','My calendar'],['profileCalendar','Profile calendar sample'],['exerciseLibrary','Exercise library'],['meal','Add meal'],['rankCalculator','Rank calculator'],['blackStars','Pure black stars'],['reload','Check preview update']]],
  ['Scenarios', [['exerciseTest','Exercise test'],['layoutWorkout','Workout layout'],['workout','Today’s workout'],['warmups','Warm-up test'],['savedToday','Finish workout'],['crowd','12 friends training'],['evening','Evening check-in'],['planNone','Empty week']]],
  ['Alerts', [['toast','New PR'],['rankUp','Rank up'],['restOver','Rest over'],['friendRequest','Friend request'],['friendAccepted','Friend accepted'],['friendDot','Unread friends dot'],['gymDate','Gym date invite'],['gymReminder','Gym date reminder'],['undo','Toast with Undo'],['error','Error toast'],['longToast','Long toast'],['burst','Toast burst']]],
  ['Setup', [['effects','Full effects'],['tour','App tour'],['demo','Load guest sample data'],['clear','Clear this phone']]],
];

function openPanel() {
  if (document.documentElement.hasAttribute('data-account-required')) {
    void openSheet({ title:'Preview tools',
      actions:[{label:'Demo account',tone:'primary',value:'demoAccounts'},{label:'Friends and Socials',tone:'secondary',value:'socialTesting'},{label:'Exercise test',tone:'secondary',value:'exerciseTest'},{label:'Close'}],
    }).then(action=>{ if (action) ACTIONS[action]?.(); });
    return;
  }
  const member = signedIn();
  openSheet({
    title: 'Preview tools',
    className: 'dev-panel-sheet',
    body: html`${segTabs('preview-tools',BUTTONS.map(([label, items])=>({label,
      body:html`<div class="dev-buttons">${items.filter(([action]) => action !== 'demo' || !previewDemoProfile).map(([action, name])=>html`
        <button type="button" class="btn btn-soft btn-sm" data-dev="${action}"${member && (WRITES.has(action)||action==='demo') ? ' disabled' : ''}>
          ${action==='effects' ? name+' · '+(fullVisualEffects()?'On':'Off') : name}
        </button>`)}</div>` })))}
      <p class="muted small dev-status">${previewDemoProfile ? 'Demo account · ' + previewDemoProfile.name : member ? 'Signed in · guest workout and data scenarios are off.' : 'Guest mode · demo data stays on this device.'}</p>`,
    onMount(sheet, close) {
      sheet.addEventListener('click', event => {
        const button = event.target.closest('[data-dev]');
        if (!button) return;
        close(null);
        const action = button.dataset.dev;
        setTimeout(() => {
          if (WRITES.has(action) && signedIn()) { toast('Sign out to run this guest scenario.', {tone:'error'}); return; }
          if (['warmups','savedToday','planNone'].includes(action)) write(DEMO_KEY,true);
          ACTIONS[action]?.();
        }, 200);
      });
    },
  });
}

// A fixed mesh follows the palette. Build once, with no animation loop.
function entryLandscape() {
  const ridges = Array.from({length:22}, (_,i) => {
    const points = [];
    for (let x=0; x<=480; x+=4) {
      const t = i/21;
      const wave = 9*Math.sin(x/36+t*4) + 4*Math.sin(x/18+t*2);
      const rise = 55*Math.exp(-(((x-53-48*t)/75)**2)) + 70*Math.exp(-(((x-408+36*t)/85)**2));
      points.push(x+','+Math.round(136+57*t+wave-rise*(1-.38*t)));
    }
    return html`<polyline points="${points.join(' ')}" opacity="${.56-i*.02}"/>`;
  });
  return html`<svg viewBox="0 0 480 190" preserveAspectRatio="none" focusable="false">
    <g fill="none" stroke="currentColor" stroke-width=".8">${ridges}</g>
    <g fill="currentColor" class="entry-stars">${Array.from({length:66},(_,i)=>
      html`<circle cx="${(i*137)%479}" cy="${(i*i*31+29*i+7)%129}" r="${i%7===0?1.2:.68}" opacity="${.22+(i%6)/10}"/>`)}</g>
  </svg>`;
}

function mountPreviewEntry() {
  const themeList = $('previewEntryThemeList');
  render($('previewEntrySky'), entryLandscape());
  render($('previewEntryTest'), icons.sliders);
  render($('gateDownloadIcon'), icons.download);
  render($('previewEntryDemoArrow'), icons.play);
  $('previewEntryTest').addEventListener('click', openPanel);
  $('previewEntryDemo').addEventListener('click', demoAccounts);

  render(themeList, html`<div class="entry-appearance">
      <button type="button" class="entry-palette" aria-expanded="false" aria-controls="entrySwatches">Theme <b id="entryThemeName"></b>${icons.down}</button>
      <label class="toggle"><input type="checkbox" data-entry-glass><span>Glass</span></label></div>
      <div id="entrySwatches" class="preview-theme-grid" role="group" aria-label="Theme colors">
        ${PALETTES.map(({id, name}) => html`
          <button type="button" class="preview-theme-tile" title="${name}" data-entry-theme="${id}" aria-pressed="false">
            <span class="preview-theme-swatch" aria-hidden="true">${icons.check}</span><span class="sr-only">${name}</span>
          </button>`)}
      </div>`);
  const glass = themeList.querySelector('[data-entry-glass]');

  const tiles = [...themeList.querySelectorAll('[data-entry-theme]')];
  for (const tile of tiles) {
    const {appearance} = PALETTES.find(({id}) => id === tile.dataset.entryTheme);
    const swatch = tile.firstElementChild;
    swatch.style.setProperty('--swatch-start', appearance.backgroundColor);
    swatch.style.setProperty('--swatch-middle', appearance.wallpaperMiddle || appearance.surfaceColor);
    swatch.style.setProperty('--swatch-end', appearance.wallpaperEnd || appearance.buttonColor);
    swatch.style.setProperty('--swatch-accent', appearance.selectedColor);
  }
  function markTheme({id, appearance}) {
    id = id.replace(/-glass$/, '');
    glass.checked = !!appearance.glassSurfaces;
    $('entryThemeName').textContent = PALETTES.find(p=>p.id === id)?.name || 'Custom';
    for (const tile of tiles) tile.setAttribute('aria-pressed', String(tile.dataset.entryTheme === id));
  }
  const list = $('entrySwatches');
  const expand = themeList.querySelector('.entry-palette');
  function showSelectedTile() {
    const tile = list.querySelector('[aria-pressed=true]');
    if (!tile || !list.clientWidth || list.classList.contains('expanded')) return;
    const left = tile.getBoundingClientRect().left - list.getBoundingClientRect().left;
    if (left < 0 || left + tile.offsetWidth > list.clientWidth) list.scrollLeft += left - (list.clientWidth-tile.offsetWidth)/2;
  }
  expand.addEventListener('click', () => {
    expand.setAttribute('aria-expanded', String(list.classList.toggle('expanded')));
    showSelectedTile();
  });
  new ResizeObserver(showSelectedTile).observe(list);
  markTheme(previewEntryPalette());
  window.addEventListener('gym:account', () => markTheme(previewEntryPalette()));
  themeList.addEventListener('click', event => {
    const tile = event.target.closest('[data-entry-theme]');
    if (!tile) return;
    choose(tile.dataset.entryTheme);
    showSelectedTile();
  });
  glass.addEventListener('change', () => choose(previewEntryPalette().id.replace(/-glass$/, '')));
  function choose(id) {
    write('previewEntryTheme', {id, glass:glass.checked, revision:crypto.randomUUID()});
    markTheme(previewEntryPalette());
    applyTheme();
  }
  $('previewEntryThemes').hidden = false;
}

document.addEventListener('click', event => {
  if (event.target.closest('.dev-fab')) openPanel();
});
mountPreviewEntry();
// Earlier profiles retain their original plans even if they predate the seed flag.
if (previewDemoProfile?.combined) seedDemoAccount();
