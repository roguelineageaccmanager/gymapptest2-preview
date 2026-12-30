import {sharedRankSnapshot} from '../domain/shared-ranks.js';
import { planLosses, hasPlanLoss, coversPlanLoss, combinePlanLoss, retainProtectedPlanItems } from '../domain/plan-safety.js';
// Account and cloud sync. This phone stays the working copy; each upload first
// reads the cloud copy and merges, so two devices can't silently wipe each other.
import { supabase, SITE_URL, errorText, isMissingSchema, requestAccountPreferences } from './client.js';
import {
  state, localPlan, applyPlan, planBase, setPlanBase, setPlanTombstones, saveLogs, saveLastUsed, saveWeights, saveSync, saveBypass, saveTombstones,
  hasLocalData, clearLocalData, defangNewRoutines, markUntrusted, trustedSnapshot,
  activateAccountSettings, deactivateAccountSettings, accountPreferences, applyAccountPreferences, streaks, saveSettings, currentStrengthStats,
  planRemovalIntent, settlePlanRemovalIntent, preservePlanCopy,
} from '../state.js';
import { cleanPreferences, mergePreferences } from '../domain/settings.js';
import { mergePlans, planHashes, stableStringify, hashOf, defang, stringsOf, defangUnknown } from '../domain/plan.js';
import { mergeLogs, mergeProgress, mergeBypass, dailySummaries, sessionKey, sanitizeLogs, leaderboardStats, bestWeight } from '../domain/logs.js';
import { isWeightDate, mergeWeights } from '../domain/weights.js';
import { emit, listen, writeText, readText, read, write, remove, KEYS, previewStorage, previewStorageEventKey } from '../core/store.js';
import { makeBackup } from '../domain/backup.js';
import { wantsGuestFoodDecision, setGuestFoodDecision, migrateGuestFood, removeFoodCopy, syncFoodDiary, markFoodBackupPending, foodBackupStatus } from './food-diary.js';
import { ymd, addDays } from '../core/dates.js';

export const account = {
  user: null,
  checked: false,
  // False until this phone's data is known to belong to the signed-in account
  // (the "someone else used this phone" question is answered). Nothing syncs before.
  ready: false,
  profile: null,
  status: '',
  statusTone: 'default',
  statusArea: null,
  lastSync: 0,
};

let syncedToday = new Map();
export function todayWorkoutSaveStatus(date, workout) {
  if (!account.user) return 'Saved on this device';
  const key = sessionKey(date, workout);
  return syncedToday.has(key) && syncedToday.get(key) === workout.time ? 'Synced' : 'Waiting to sync';
}

let accountSwitchHandler = async () => 'cancel';
/**
 * UI hook: decides what happens to this phone's data when an account signs in
 * that it did not come from. Gets { email, first } (first: the phone never had
 * an account). Returns 'replace' | 'merge' | 'cancel' ('replace' only if not first).
 */
export function onAccountSwitch(handler) { accountSwitchHandler = handler; }
let beforeSignOut;
export function onBeforeSignOut(handler) { beforeSignOut = handler; }

function setStatus(text, tone = 'default', area = null) {
  account.status = text;
  account.statusTone = tone;
  account.statusArea = area;
  emit('gym:account');
}

export function initAccount({calendarVisible = () => false} = {}) {
  if (!supabase) { account.checked = true; emit('gym:account'); return; }
  supabase.auth.onAuthStateChange((event, session) => {
    // supabase-js advises against awaiting other client calls inside this callback.
    setTimeout(() => handleAuth(event, session), 0);
  });
  // Another tab is signing out: this one stops syncing at once, so nothing it
  // has on its way writes the account's data back after it was removed. The
  // sign-out itself reaches this tab when it is finished.
  window.addEventListener('storage', (e) => {
    if (previewStorageEventKey(e.key) === KEYS.signingOut && e.newValue && account.user) { retire(); account.ready = false; setStatus(''); }
  });
  listen('gym:plan-changed', () => { planEditVersion++; queue('plan'); });
  listen('gym:logs-changed', () => {
    logEditVersion++;
    scoreDataReady = null;
    queue('data');
  });
  // Last-used values change on every keystroke during a workout: upload them calmly.
  listen('gym:progress-changed', () => queue('data', 10000));
  listen('gym:weight-changed', () => queue('weights'));
  listen('gym:food-local-change', ({ detail }) => {
    if (!account.ready || detail.key.split(':')[1] !== account.user?.id) return;
    markFoodBackupPending(account.user.id);
    queue('food');
  });
  listen('gym:settings-changed', () => queue('settings'));
  listen('gym:day-changed', () => queue('scores'));
  // A second phone can stay online throughout a remote edit. Only fetch the
  // revision while visible, then use the normal guarded merge for changes.
  setInterval(checkPlanRevision, 10000);
  window.addEventListener('online', () => {
    if (!account.user || !account.ready) return;
    if (!fullSync) { void syncAll(); return; }
    // The full sync may already have passed the failed area, or its
    // offline request may still be settling. Re-read only on failure.
    resumeFailedSync();
  });
  document.addEventListener('visibilitychange', () => {
    // One wake-up has one owner. A full sync already reads the plan and calendar.
    if (document.hidden || !navigator.onLine || !account.user || !account.ready || fullSync) return;
    if (Date.now() - lastSyncAttempt > 5 * 60 * 1000) syncAll();
    else {
      const workoutRetry = retryCounts.plan || retryCounts.data;
      resumeFailedSync();
      if (workoutRetry) return;
      if (calendarVisible()) refreshCalendarData();
      else checkPlanRevision();
    }
  });
}

// Bumped whenever the phone's data stops belonging to the signed-in account
// (sign-out, account deletion, another user). A sync started before then must
// not write what it read back onto the phone.
let generation = 0;
let fullSync = null, lastSyncAttempt = 0;
let planRevision, probingPlan = false;
async function checkPlanRevision() {
  if (document.hidden || !navigator.onLine || !account.ready || !account.user ||
      probingPlan || fullSync || running.plan || timers.plan) return;
  const uid = account.user.id, started = generation;
  probingPlan = true;
  try {
    const { data, error } = await supabase.from('workout_plans').select('updated_at').eq('user_id',uid).maybeSingle();
    if (error || started !== generation || uid !== account.user?.id || !account.ready ||
        running.plan || timers.plan || fullSync || !data || data.updated_at === planRevision) return;
    await run('settings');
    if (started === generation && uid === account.user?.id && !timers.plan) await run('plan');
  } catch { /* Retry a transient read failure on the next visible interval. */ }
  finally { probingPlan = false; }
}
function retire() {
  generation++;
  for (const area of Object.keys(retryCounts)) retryCounts[area] = 0;
  syncIssues.clear();
  planRevision = undefined;
  fullSync = null;
  lastSyncAttempt = 0;
  calendarRefresh = null;
  lastCalendarRefresh = 0;
  Object.keys(timers).forEach((k) => { clearTimeout(timers[k]?.id); timers[k] = null; });
  // A sync still on its way no longer counts as running (the next account's
  // first sync must not join it), and nothing it learned carries over.
  Object.keys(running).forEach((k) => { running[k] = null; });
  lastRemoteWorkouts = null;
  scoreDataReady = null;
  syncedPlanVersion = -1;
  syncedToday = new Map();
}

/** Stops the syncs on their way (e.g. before a restore), so none marks the new data as checked. */
export function stopSyncs() {
  retire();
}

let starting = null;
function beginSession(user) {
  retire();
  account.ready = false;
  setStatus('');
  starting = startSession(user).finally(() => {
    starting = null;
    // Another account signed in while this one was starting (e.g. during its question): start that one now.
    if (account.user && !account.ready && account.user.id !== user.id) beginSession(account.user);
  });
}

async function handleAuth(event, session) {
  account.checked = true;
  if (event === 'PASSWORD_RECOVERY') emit('gym:password-recovery');
  const user = session?.user || null;
  if (!user) {
    if (account.user) retire();
    // However the session ended (here, elsewhere, expired, even while the app
    // was closed): what is on or added to this phone from now on may be
    // someone else's.
    if ((account.user || state.sync.accountId) && !(state.sync.untrusted?.plan && state.sync.untrusted?.data)) markUntrusted({ snapshot: true });
    account.user = null;
    account.profile = null;
    account.ready = false;
    deactivateAccountSettings();
    setStatus('');
    return;
  }
  const changed = !account.user || account.user.id !== user.id;
  account.user = user;
  if (changed) {
    account.ready = false;
    if (starting) retire();
  }
  // Only a new sign-in (or app start with a saved session) triggers a full sync;
  // hourly token refreshes do not.
  if (changed && !starting) beginSession(user);
  else emit('gym:account');
}

/** Forgets bookkeeping that belonged to the previous account on this phone. */
function resetAccountBookkeeping() {
  state.deletedSessions = [];
  state.deletedDates = {};
  saveTombstones();
  remove(KEYS.legacyStats);
  setPlanBase(null);
  state.sync = { ...state.sync, syncedWeightDates: [], pendingWeightDeletes: {} };
}

// Set when the user signs in through the app's own form, which is their own
// decision to back up this phone's data in that account. Stored, so the app's
// other open tabs (which hear about the sign-in too) don't ask again.
const FORM_SIGN_IN_MS = 2 * 60 * 1000;
let signedInHere = 0; // this tab's own form sign-in
let beat = null;
// From the form sign-in until its session has started (or the question it
// asks is answered), this tab says every few seconds that it is handling the
// sign-in, so the other tabs wait for it instead of asking too.
const markFormSignIn = () => {
  signedInHere = Date.now();
  writeText(KEYS.formSignIn, String(signedInHere));
  clearInterval(beat);
  // Beats until the session has started or the sign-in failed (however long the question stays open).
  const pulse = () => writeText(KEYS.asking, String(Date.now()));
  pulse();
  beat = setInterval(pulse, ASK_BEAT_MS);
};
const stopBeat = () => { clearInterval(beat); beat = null; remove(KEYS.asking); };
const signInFailed = () => { signedInHere = 0; remove(KEYS.formSignIn); stopBeat(); };

async function startSession(user) {
  // Re-read: another tab may already have answered for this account.
  const owner = (read(KEYS.sync, {}) || {}).accountId ?? state.sync.accountId;
  const formAt = Number(readText(KEYS.formSignIn)) || 0;
  const hasGuestFood = wantsGuestFoodDecision(user.id);
  const confirmGuestProgress = !owner && hasLocalData() && Date.now() - formAt > FORM_SIGN_IN_MS;
  if (hasGuestFood || confirmGuestProgress) {
    // Tabs sharing a sign-in wait for the tab that owns its confirmation.
    if (Date.now() - formAt < FORM_SIGN_IN_MS && Date.now() - signedInHere > FORM_SIGN_IN_MS && otherTabAsking()) {
      setStatus('Finish signing in in the other window.');
      const answered = await waitForOtherTab(user);
      if (account.user?.id !== user.id) return;
      if (answered) return finishStart(user);
    }
    const choice = await accountSwitchHandler({ email: user.email || '', first: true, guestFoodOnly: !!owner, hasGuestFood });
    if (account.user?.id !== user.id) return;
    if ((!owner || owner !== user.id) && answeredElsewhere(user)) return finishStart(user);
    if (choice !== 'merge' && choice !== 'keep') { await endSession(); return; }
    if (hasGuestFood && !setGuestFoodDecision(user.id, choice === 'merge')) { await endSession(); return; }
  }
  if (!owner && hasLocalData()) {
    markUntrusted(); // data no account owned joins this one
    state.sync.joinedSessions = Object.entries(state.logs).flatMap(([d, list]) => list.map((x) => sessionKey(d, x)));
    // Deletions and edit times made before (maybe by someone else) must not act on the account's plan.
    setPlanTombstones([], []);
    write(KEYS.planTimes, {});
  } else if (owner && owner !== user.id && hasLocalData()) {
    // Another tab of the app is signing in through its form: that tab asks;
    // this one waits for its answer instead of opening the question too.
    if (Date.now() - formAt < FORM_SIGN_IN_MS && Date.now() - signedInHere > FORM_SIGN_IN_MS && otherTabAsking()) {
      setStatus('Finish signing in in the other window.');
      const answered = await waitForOtherTab(user);
      if (account.user?.id !== user.id) return;
      if (answered) return finishStart(user);
    }
    const choice = await accountSwitchHandler({ email: user.email || '', first: false, deleted: String(owner).startsWith('deleted:') });
    if (account.user?.id !== user.id) return;
    // Another tab answered the same question meanwhile: its answer stands.
    if (answeredElsewhere(user)) return finishStart(user);
    if (choice === 'cancel') { await endSession(); return; }
    if (choice === 'replace') {
      // Keep a copy in case the other person had changes that never reached their account.
      const backup = makeBackup((k) => previewStorage.getItem(k), 'switch');
      clearLocalData();
      writeText(KEYS.switchBackup, backup);
    }
    resetAccountBookkeeping();
    if (choice === 'merge') {
      // The other account's deletions and edit times must not act on this account's plan.
      setPlanTombstones([], []);
      write(KEYS.planTimes, {});
      markUntrusted(); // another account's data joins this one
      // These weigh-ins are new to this account: a weigh-in it once deleted on
      // the same day must not drop them (a weigh-in it has there still counts).
      state.sync.mergedWeightDates = state.weights.map((x) => x.date);
      state.sync.mergedSessions = Object.entries(state.logs).flatMap(([d, list]) => list.map((x) => sessionKey(d, x)));
    }
  } else if (owner && owner !== user.id) {
    resetAccountBookkeeping();
  }
  return finishStart(user);
}

// The tab showing the account question says so every few seconds, so other
// tabs wait only while it really is asking (not after it was reloaded or closed).
const ASK_BEAT_MS = 3000;
const otherTabAsking = () => Date.now() - (Number(readText(KEYS.asking)) || 0) < ASK_BEAT_MS * 3;

/** Resolves true once another tab answered for this account, false if it signed out or stopped asking. */
function waitForOtherTab(user) {
  return new Promise((resolve) => {
    const done = (v) => { window.removeEventListener('storage', check); clearInterval(timer); resolve(v); };
    const check = () => {
      if (answeredElsewhere(user)) done(true);
      else if (account.user?.id !== user.id || !otherTabAsking()) done(false);
    };
    window.addEventListener('storage', check);
    const timer = setInterval(check, ASK_BEAT_MS);
    check();
  });
}

/** True when another tab of the app already settled this phone's data for this account. */
export function answeredElsewhere(user) {
  return (read(KEYS.sync, {}) || {}).accountId === user?.id;
}

async function finishStart(user) {
  stopBeat();
  activateAccountSettings(user.id);
  state.sync.accountId = user.id;
  saveSync();
  migrateGuestFood(user.id);
  account.ready = true;
  emit('gym:account');
  await loadProfile(user);
  if (account.user?.id !== user.id) return;
  emit('gym:account');
  await syncAll();
}

async function readProfile(uid) {
  const columns = ['id,username,display_name,share_latest_weight,share_scores,public_profile,share_workout_plan', 'id,username,display_name,share_weight,share_scores,public_profile,share_workout_plan', 'id,username,display_name,share_weight,share_scores,public_profile', 'id,username,display_name,share_weight,share_scores', 'id,username,share_weight,share_scores', 'id,username'];
  for (const fields of columns) {
    const result = await supabase.from('profiles').select(fields).eq('id', uid).maybeSingle();
    if (!isMissingSchema(result.error) || fields === columns.at(-1)) return result;
  }
}

async function loadProfile(user) {
  const uid = user.id;
  const wanted = String(user.user_metadata?.username || '').toLowerCase();
  let r = await readProfile(uid);
  if (account.user?.id !== uid) return;
  if (!r.error && !r.data) {
    // Accounts created before profiles were made on sign-up may have none.
    const fallback = 'user_' + uid.replace(/-/g, '').slice(0, 8);
    const name = /^[a-z0-9_]{3,20}$/.test(wanted) ? wanted : fallback;
    const create = (username) => supabase.from('profiles').insert({ id: uid, username }).select('id,username').single();
    r = await create(name);
    if (r.error?.code === '23505' && account.user?.id === uid) {
      // Another tab may have created this account's profile while we waited.
      const existing = await readProfile(uid);
      if (account.user?.id !== uid) return;
      if (existing.data || existing.error) r = existing;
      else if (name !== fallback) r = await create(fallback);
    }
  }
  if (account.user?.id !== uid) return;
  account.profile = r.data || null;
  if (r.error) setStatus('Could not load your profile: ' + errorText(r.error), 'error');
  // The requested username was taken at sign-up, so the account got a random
  // one. Asked once, in the tab where the user just signed in, never on a
  // later start (the name can always be changed in Settings).
  const justSignedIn = Date.now() - signedInHere < FORM_SIGN_IN_MS;
  if (justSignedIn && readText(KEYS.usernameAsked) !== uid && account.profile && wanted && account.profile.username !== wanted && /^user_[0-9a-f]{8}$/.test(account.profile.username)) {
    writeText(KEYS.usernameAsked, uid);
    emit('gym:username-taken', { wanted, given: account.profile.username });
  }
}

// ---------- per-area sync with read-merge-write ----------
const running = {}, again = {}, timers = {};

// Wi-Fi can stay connected while a request times out, so the browser may
// never fire online. Use the same read/merge/write path for every attempt.
const retryCounts = {plan:0, data:0, food:0, weights:0};
const retryDelays = [5000, 15000, 45000, 120000];
function resumeFailedSync() {
  const owner = generation;
  for (const area of Object.keys(retryCounts)) {
    const resume = () => {
      if (owner === generation && retryCounts[area] && navigator.onLine !== false) queue(area, 0);
    };
    if (running[area]) void running[area].then(resume);
    else resume();
  }
}

function retryTransientSync(area, error) {
  const offline = navigator.onLine === false;
  const transient = error?.status ? [408, 429, 500, 502, 503, 504].includes(error.status) :
    /failed to fetch|fetch failed|networkerror|network request failed|load failed|offline|timed? ?out|timeouterror/i.test(error?.message);
  if (!transient) { retryCounts[area] = 0; return; }
  const delay = retryDelays[retryCounts[area]++];
  if (!offline && delay !== undefined) queue(area, delay);
}

// A successful retry must only clear its own error. In particular a diary
// retry says nothing about a workout that still needs to upload.
const syncIssues = new Map();
const areaNames = { plan:'Plan', data:'Workouts', weights:'Weigh-ins', food:'Diary', settings:'Settings', scores:'Scores' };
function showSyncIssue() {
  const entry = [...syncIssues].find(([, issue]) => issue.tone === 'error') || syncIssues.entries().next().value;
  if (!entry) return;
  const [area, {message, tone}] = entry;
  if (account.statusArea !== area || account.status !== message) setStatus(message, tone, area);
}

function settleArea(area, ok, error) {
  if (Object.hasOwn(retryCounts, area)) {
    if (ok || !error) retryCounts[area] = 0;
    else retryTransientSync(area, error);
  }
  if (ok) {
    if (!syncIssues.delete(area)) return;
    if (syncIssues.size) showSyncIssue();
    else if (!fullSync) setStatus(areaNames[area] + ' synced.', 'ok');
    return;
  }
  const diary = area === 'food' && foodBackupStatus(account.user.id);
  const pending = diary === 'pending';
  const message = pending ? 'Diary changes waiting to sync.' :
    diary === 'unavailable' ? 'Diary saved on this device. Cloud backup unavailable.' :
    area === 'food' ? 'Diary backup failed. Retry in Settings.' :
    error ? 'Saved on this phone. Cloud sync failed: ' + errorText(error) :
    areaNames[area] + ' did not finish syncing.';
  syncIssues.set(area, {message, tone:pending ? 'default' : 'error'});
  showSyncIssue();
}

function run(area) {
  if (!account.user || !account.ready) return Promise.resolve(false);
  if (running[area]) { again[area] = true; return running[area]; }
  const started = generation, uid = account.user.id;
  const stale = () => started !== generation || uid !== account.user?.id || !account.ready;
  const job = (async () => {
    let ok;
    try {
      do {
        again[area] = false;
        // This pass includes edits already queued. Edits arriving after it
        // starts still schedule their own follow-up.
        clearTimeout(timers[area]?.id);
        timers[area] = null;
        try {
          ok = await SYNC[area](stale);
        } catch (error) {
          // A newer save may have used up its debounce during this request.
          // Give a queued edit priority over any network retry.
          if (!again[area] || stale()) throw error;
          ok = false;
        }
        if (ok && !stale() && ['plan','weights'].includes(area)) queue('scores');
      } while (again[area] && account.user && account.ready && !stale());
      if (!stale()) settleArea(area, ok);
    } catch (error) {
      ok = false;
      if (!stale()) settleArea(area, false, error);
    } finally {
      if (running[area] === job) running[area] = null;
    }
    return ok;
  })();
  running[area] = job;
  return job;
}

function queue(area, delay = 800) {
  if (!account.user || !account.ready) return;
  const due = Date.now() + delay;
  // A sooner request (e.g. a saved workout) wins over a later one.
  if (timers[area] && timers[area].due <= due) return;
  clearTimeout(timers[area]?.id);
  timers[area] = { due, id: setTimeout(() => { timers[area] = null; run(area); }, delay) };
}

/**
 * Workouts and last-used values from another person's use of this phone that
 * the account does not have yet: markup in their names is defused (the
 * original app shows them unescaped). What the account already has stays.
 */
// Both areas synced after a distrusted phase: the snapshot is no longer needed.
function settleTrust() {
  if (!state.sync.untrusted?.plan && !state.sync.untrusted?.data) remove(KEYS.trustedSnapshot);
  saveSync();
}

let scoreDataReady = null;
let logEditVersion = 0;
let planEditVersion = 0;
let syncedPlanVersion = -1;
let lastRemoteWorkouts = null; // the account's routines, from the plan sync that runs first

function defangNewSessions(remote) {
  // Only workouts exactly as the account has them are trusted; a changed copy is defused.
  const theirs = new Map();
  const remoteLogs = sanitizeLogs(remote.logs || {});
  Object.entries(remoteLogs).forEach(([d, list]) => list.forEach((x) => theirs.set(sessionKey(d, x), stableStringify(x))));
  // Text the account already shows (workout and exercise names, targets,
  // weights, lifts) is the user's own and stays; ids and times are not text
  // anyone sees, and can be seeded, so they never count as known.
  const snap = trustedSnapshot();
  const known = new Set();
  // The account's routines (names, exercises) are its text too.
  stringsOf(lastRemoteWorkouts || {}, known);
  Object.values(remoteLogs).forEach((list) => list.forEach((x) => {
    known.add(x.day);
    x.exercises.forEach((e) => { known.add(e.name); known.add(e.target); e.sets.forEach((st) => { known.add(st.w); known.add(st.r); }); });
  }));
  stringsOf(remote.progress || {}, known);
  // Workouts the account deleted are left alone: the merge removes them under their own key.
  const gone = new Set(Array.isArray(remote.deleted_sessions) ? remote.deleted_sessions : []);
  const fix = (s) => (known.has(s) ? s : defang(s));
  let changed = false;
  Object.keys(state.logs).forEach((d) => {
    state.logs[d] = state.logs[d].map((x) => {
      const k = sessionKey(d, x);
      if (gone.has(k) || theirs.get(k) === stableStringify(x) || snap.sessions?.[k] === hashOf(x)) return x;
      const clean = { ...x, day: fix(x.day), exercises: x.exercises.map((e) => ({ ...e, name: fix(e.name), target: fix(e.target || ''), sets: e.sets.map((s) => ({ ...s, w: fix(s.w), r: fix(s.r), ...(s.note !== undefined ? {note:fix(s.note)} : {}) })) })) };
      if (JSON.stringify(clean) !== JSON.stringify(x)) changed = true;
      return clean;
    });
  });
  if (changed) saveLogs({ silent: true });
  const theirLifts = remote.progress || {};
  const lifts = {};
  let liftsChanged = false;
  Object.entries(state.lastUsed).forEach(([k, v]) => {
    const same = (Object.hasOwn(theirLifts, k) && stableStringify(theirLifts[k]) === stableStringify(v)) || snap.lifts?.[k] === hashOf(v);
    const key = same || Object.hasOwn(theirLifts, k) || known.has(k) ? k : defang(k);
    const value = same ? v : defangUnknown(v, known);
    if (key !== k || stableStringify(value) !== stableStringify(v)) liftsChanged = true;
    lifts[key] = value;
  });
  if (liftsChanged) { state.lastUsed = lifts; saveLastUsed({ silent: true }); }
}

// Postgres reorders JSON keys, so compare with sorted keys.
const same = (a, b) => stableStringify(a) === stableStringify(b);
const MAX_ATTEMPTS = 3;
const WEIGHT_BATCH = 200; // the server takes up to 400 weigh-ins per call
const WEIGHT_PAGE = 1000; // PostgREST's default max_rows

/**
 * Writes a row only if nobody else wrote it since we read it (compare-and-set
 * on updated_at). Returns false when another device got there first; the
 * caller then reads, merges and tries again.
 */
async function casWrite(table, uid, readUpdatedAt, row) {
  if (readUpdatedAt == null) {
    const r = await supabase.from(table).insert(row);
    if (r.error && r.error.code === '23505') return false;
    if (r.error) throw r.error;
    return true;
  }
  const r = await supabase.from(table).update(row).eq('user_id', uid).eq('updated_at', readUpdatedAt).select('user_id');
  if (r.error) throw r.error;
  return r.data.length === 1;
}

// Newest schema first; daily_summaries/deleted_dates and bypass/tombstone/legacy columns
// arrive with the 2026-10-23 workout-sync migrations.
const DATA_COLUMNS = [
  ['logs', 'progress', 'bypass_days', 'deleted_sessions', 'legacy_stats', 'stats_snapshot', 'daily_summaries', 'deleted_dates'],
  ['logs', 'progress', 'bypass_days', 'deleted_sessions', 'legacy_stats', 'stats_snapshot'],
  ['logs', 'progress'],
];

/** Element-wise maximum of stat snapshots, so published totals never shrink. */
function maxMetrics(...sources) {
  const out = {};
  sources.forEach((src) => Object.keys(src || {}).forEach((k) => { out[k] = Math.max(Number(out[k]) || 0, Number(src[k]) || 0); }));
  return out;
}

export function retryFoodBackup() { return run('food'); }

const SYNC = {
  food: stale => syncFoodDiary(account.user.id, stale),
  async settings(stale) {
    const uid = account.user.id;
    const { data, error } = await supabase.auth.getSession();
    if (stale()) return false;
    if (error) throw error;
    const session = data?.session;
    if (!session || session.user.id !== uid) return false;
    const remote = cleanPreferences(await requestAccountPreferences(session));
    if (stale()) return false;
    const merged = mergePreferences(accountPreferences(uid), remote);
    applyAccountPreferences(uid, merged);
    if (!same(remote, merged)) {
      const saved = await requestAccountPreferences(session, merged);
      if (stale()) return false;
      // Edits made while uploading retain their newer per-field timestamps.
      applyAccountPreferences(uid, saved);
    }
    queue('scores');
    return true;
  },
  async plan(stale) {
    const uid = account.user.id;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      const r = await supabase.from('workout_plans').select('plan,updated_at,approved_removals').eq('user_id', uid).maybeSingle();
      if (stale()) return false;
      if (r.error) throw r.error;
      // Routines from another person's use of this phone, new to this account: defuse markup.
      lastRemoteWorkouts = r.data?.plan?.workouts || {};
      const renames = state.sync.untrusted?.plan ? defangNewRoutines(r.data?.plan) : null;
      if (renames) { emit('gym:routines-renamed', renames); emit('gym:plan-updated'); }
      // No cloud plan (first sync, or the row was removed): there is no common base.
      // Freeze this attempt: UI edits while the request is in flight must not
      // become part of its acknowledged baseline.
      const editVersion = planEditVersion;
      const local = structuredClone(localPlan());
      let merged = mergePlans(r.data?.plan, local, r.data ? planBase() : null);
      const intent = planRemovalIntent();
      const sources = [
        ...(r.data?.plan ? [{ plan: r.data.plan, approval: intent?.loss }] : []),
        { plan: local, approval: combinePlanLoss(r.data?.approved_removals, intent?.loss) },
      ];
      const hasUnapprovedLoss = (plan) => sources.some(source =>
        !coversPlanLoss(source.approval, planLosses(source.plan, plan, { ignoreRenames: true })));
      if (hasUnapprovedLoss(merged)) {
        preservePlanCopy(local, 'Plan protected during sync');
        if (r.data?.plan) preservePlanCopy(r.data.plan, 'Account plan protected during sync');
        merged = retainProtectedPlanItems(merged, sources);
        if (hasUnapprovedLoss(merged)) {
          throw new Error('Plan protected: a saved item could not be merged. Your saved copies are kept.');
        }
      }
      const outgoingLoss = r.data?.plan ? planLosses(r.data.plan, merged) : null;
      const done = r.data && same(r.data.plan, merged);
      const upload = outgoingLoss && hasPlanLoss(outgoingLoss)
        ? { ...merged, _lossApproval: { base_updated_at: r.data.updated_at, losses: outgoingLoss } } : merged;
      const writeRevision = new Date().toISOString();
      const wrote = done || await casWrite('workout_plans', uid, r.data?.updated_at ?? null, { user_id: uid, plan: upload, updated_at: writeRevision });
      if (stale()) return false;
      if (wrote) {
        const edited = editVersion !== planEditVersion;
        if (!edited &&
            (!same(merged.workouts, local.workouts) || !same(merged.schedule, local.schedule) ||
             merged.restImage !== local.restImage ||
             !same(merged.scheduleHistory || {}, local.scheduleHistory || {}))) applyPlan(merged);
        planRevision = done ? r.data.updated_at : writeRevision;
        syncedPlanVersion = editVersion;
        // A mid-upload edit started from the frozen phone copy. Comparing it
        // to an unseen merge would treat remote changes as local reversions.
        setPlanBase(planHashes(edited ? local : merged));
        if (edited) again.plan = true;
        if (intent) settlePlanRemovalIntent(intent.id);
        if (state.sync.untrusted?.plan) { state.sync.untrusted = { ...state.sync.untrusted, plan: false }; settleTrust(); }
        return true;
      }
    }
    throw new Error('Your plan changed on another device at the same time. It will sync again shortly.');
  },

  async scores(stale, sharingRejection = null) {
    if (scoreDataReady !== account.user.id) return true;
    const uid = account.user.id;
    const profile = await supabase.from('profiles').select('share_scores').eq('id',uid).single();
    if (stale()) return false;
    if (profile.error) throw profile.error;
    account.profile = { ...account.profile, ...profile.data };
    if (typeof profile.data?.share_scores !== 'boolean') return false;
    const enabled = profile.data.share_scores;
    if (state.settings.shareScores !== enabled) { state.settings.shareScores = enabled; saveSettings(); }
    // A concurrent opt-out can reject an upload. If the setting is still
    // enabled, surface that rejection instead of re-queueing the same write.
    if (enabled && sharingRejection) throw sharingRejection;
    if (!enabled) {
      const result = await supabase.from('leaderboard_stats').delete().eq('user_id',uid);
      if (result.error) throw result.error;
    } else {
      if (scoreDataReady !== uid || syncedPlanVersion !== planEditVersion) return true;
      const {current,best} = streaks();
      const exercises = (state.settings.leaderboardExercises || []).slice(0,8);
      const strength=currentStrengthStats();
      // The deployed schema has no sets_count column. Keep this score in
      // the same opt-in snapshot as LP, including when a lift has no LP.
      const {sets_count, ...totals} = leaderboardStats(state.logs);
      const row = {user_id:uid,...totals,rank_score:strength.overall?.score ?? null,rank_details:sharedRankSnapshot(strength,sets_count),current_streak:current,best_streak:best,
        exercise_bests:Object.fromEntries(exercises.map(name=>[name,bestWeight(state.logs,name)]).filter(([,value])=>value>0)),updated_at:new Date().toISOString()};
      let result = await supabase.from('leaderboard_stats').upsert(row,{onConflict:'user_id'});
      if (stale()) return false;
      if(isMissingSchema(result.error)||result.error?.code==='PGRST204'){
        const legacy={...row};delete legacy.rank_details;
        result=await supabase.from('leaderboard_stats').upsert(legacy,{onConflict:'user_id'});
        if (stale()) return false;
      }
      if (result.error) {
        // Only a concurrent opt-out warrants checking sharing again.
        // Other constraint violations would otherwise retry forever.
        if (result.error.code === '23514' && /score sharing is disabled/i.test(result.error.message)) {
          return SYNC.scores(stale, result.error);
        }
        throw result.error;
      }
    }
    if (!stale()) emit('gym:scores-updated');
    return !stale();
  },
  async data(stale) {
    const uid = account.user.id;
    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
      // Databases that have not applied every migration lack some columns; use what exists.
      let columns = null, r = null;
      for (const set of DATA_COLUMNS) {
        r = await supabase.from('workout_data').select([...set, 'updated_at'].join(',')).eq('user_id', uid).maybeSingle();
        if (!isMissingSchema(r.error)) { columns = set; break; }
      }
      if (stale()) return false;
      if (r.error) throw r.error;
      const remote = r.data || {};
      const has = (c) => columns.includes(c);
      // Sessions brought back from a backup, or added from another account's
      // phone, must not be removed by this account's deletions: a deleted key
      // gets a new id (derived from the old one, so restoring twice gives one
      // copy), and a session on a day cleared after it (the original app's
      // delete) gets the current time, so both apps keep it.
      const restored = new Set([...(state.sync.restoredSessions || []), ...(state.sync.mergedSessions || [])]);
      // Sessions joining with data that belonged to no account: a day the
      // account cleared later must not delete what it never saw (a deleted
      // key, though, means the account saw it and deleted it).
      const joined = new Set(state.sync.joinedSessions || []);
      if (restored.size || joined.size) {
        const gone = new Set(Array.isArray(remote.deleted_sessions) ? remote.deleted_sessions : []);
        const cleared = remote.deleted_dates || {};
        let rekeyed = false;
        Object.keys(state.logs).forEach((d) => {
          state.logs[d] = state.logs[d].map((x) => {
            const k = sessionKey(d, x);
            if (!restored.has(k) && !joined.has(k)) return x;
            const clearedAt = Number(cleared[d]) || Date.parse(cleared[d]) || 0;
            const hidden = clearedAt && clearedAt >= (Date.parse(x.time) || 0);
            if (!restored.has(k) && (gone.has(k) || !hidden)) return x; // joined: only the cleared-day case
            if (!gone.has(k) && !hidden) return x;
            let id = k;
            do { id = 'r' + hashOf(id).replace(':', ''); } while (gone.has(id));
            rekeyed = true;
            return { ...x, id, ...(hidden ? { time: new Date().toISOString() } : {}) };
          });
        });
        if (rekeyed) saveLogs({ silent: true });
      }
      // After the step above (it matches sessions by their original keys).
      if (state.sync.untrusted?.data) defangNewSessions(remote);

      const deleted = [...new Set([...state.deletedSessions, ...(Array.isArray(remote.deleted_sessions) ? remote.deleted_sessions : [])])];
      // A day can only have been cleared in the past: a time in the future
      // (a bad clock or a crafted file) would delete everything logged there.
      const latest = Date.now() + 24 * 3600 * 1000;
      const when = (v) => Number(v) || Date.parse(v) || 0;
      const deletedDates = {};
      [remote.deleted_dates || {}, state.deletedDates].forEach((src) => Object.keys(src).forEach((d) => {
        const t = when(src[d]);
        if (t && t <= latest) deletedDates[d] = Math.max(deletedDates[d] || 0, t);
      }));
      const editVersion = logEditVersion;
      const logs = mergeLogs(remote.logs || {}, state.logs, { deleted, deletedDates });
      const progress = mergeProgress(remote.progress, state.lastUsed);
      const bypass = mergeBypass(remote.bypass_days, state.bypassState);
      const legacy = maxMetrics(read(KEYS.legacyStats, {}), remote.legacy_stats, remote.stats_snapshot);

      state.deletedSessions = deleted;
      state.deletedDates = deletedDates;
      saveTombstones();
      write(KEYS.legacyStats, legacy);
      if (!same(logs, state.logs)) { scoreDataReady = null; state.logs = logs; saveLogs({ silent: true }); }
      if (!same(progress, state.lastUsed)) { state.lastUsed = progress; saveLastUsed({ silent: true }); }
      if (!same(bypass, state.bypassState)) { state.bypassState = bypass; saveBypass({ silent: true }); }

      const row = { user_id: uid, logs, progress, updated_at: new Date().toISOString() };
      if (has('bypass_days')) Object.assign(row, { bypass_days: bypass, deleted_sessions: deleted, legacy_stats: legacy });
      if (has('deleted_dates')) Object.assign(row, { deleted_dates: deletedDates, daily_summaries: dailySummaries(logs) });
      const changed = !r.data || Object.keys(row).some((k) => k !== 'updated_at' && k !== 'user_id' && !same(remote[k] ?? null, row[k]));
      if (!changed || await casWrite('workout_data', uid, r.data?.updated_at ?? null, row)) {
        if (!stale()) {
          // A new local edit during the upload needs another merge before
          // its totals can be advertised as part of the synced history.
          if (editVersion !== logEditVersion) again.data = true;
          else {
            scoreDataReady = uid;
            queue('scores');
          }
          const today = ymd();
          syncedToday = new Map((logs[today] || []).map(workout => [sessionKey(today, workout), workout.time]));
          emit('gym:workouts-synced');
        }
        if ((restored.size || joined.size) && !stale()) { state.sync.restoredSessions = []; state.sync.mergedSessions = []; state.sync.joinedSessions = []; saveSync(); }
        if (state.sync.untrusted?.data && !stale()) { state.sync.untrusted = { ...state.sync.untrusted, data: false }; settleTrust(); }
        return true;
      }
    }
    throw new Error('Your workouts changed on another device at the same time. They will sync again shortly.');
  },

  async weights(stale) {
    const uid = account.user.id;
    const ownsSync = () => !stale() && account.ready && account.user?.id === uid;
    for (const date of Object.keys(state.sync.pendingWeightDeletes)) {
      if (!state.sync.pendingWeightDeletes[date]) continue; // re-entered while another deletion was pending
      const del = await supabase.from('body_weight_logs').delete().eq('user_id', uid).eq('log_date', date);
      if (!ownsSync()) return false;
      if (del.error) throw del.error;
      delete state.sync.pendingWeightDeletes[date];
      saveSync();
    }
    // A deletion on an earlier page shifts offsets. Seek by the unique date
    // instead, and read to an empty page even if the server caps rows lower.
    const history = [];
    let withStamp = true, after = '';
    for (;;) {
      const columns = withStamp ? 'log_date,weight_kg,updated_at' : 'log_date,weight_kg';
      const query = supabase.from('body_weight_logs').select(columns).eq('user_id', uid).order('log_date');
      if (after) query.gt('log_date', after);
      const { data, error } = await query.limit(WEIGHT_PAGE);
      if (!ownsSync()) return false;
      if (withStamp && isMissingSchema(error)) { withStamp = false; continue; }
      if (error) throw error;
      // Missing rows count as deletions. Never merge a partial or stalled read.
      if (!Array.isArray(data) || data.length > WEIGHT_PAGE) throw new Error('Invalid weigh-in page.');
      if (!data.length) break;
      for (const row of data) {
        const date = row?.log_date;
        const kg = typeof row?.weight_kg === 'string' ? Number(row.weight_kg) : row?.weight_kg;
        if (!isWeightDate(date) || date <= after ||
            !Number.isFinite(kg) || kg <= 0 || kg >= 1000 || (row.updated_at != null && !Number.isFinite(Date.parse(row.updated_at)))) {
          throw new Error('Invalid or out-of-order weigh-in.');
        }
        history.push(row);
        after = date;
      }
    }
    // A user can delete a date after its page was read. Keep that deletion
    // queued for upload and out of the local history in the meantime.
    const visible = history.filter((x) => !state.sync.pendingWeightDeletes[x.log_date]);
    const dirty = new Set(state.sync.dirtyWeightDates);
    const merged = mergeWeights(visible, state.weights, state.sync.syncedWeightDates, [...dirty]);
    if (!same(merged, state.weights)) { state.weights = merged; saveWeights({ silent: true }); }
    const remote = new Map(visible.map((x) => [x.log_date, Number(x.weight_kg)]));
    // Dates the server refuses (a phone clock far off) stay on the phone only.
    const latest = ymd(addDays(new Date(), 2));
    const changed = merged.filter((x) => x.date >= '1900-01-01' && x.date <= latest && (dirty.has(x.date) || remote.get(x.date) !== x.weight));
    const mergedIn = new Set(state.sync.mergedWeightDates || []);
    const fresh = (x) => dirty.has(x.date) || (mergedIn.has(x.date) && !remote.has(x.date));
    // Server stamps of what was written; entries the server refused because
    // they were deleted elsewhere go from the phone too; entries with a date
    // the server doesn't accept (phone clock off) stay here.
    const saved = new Map(), refused = new Set();
    let rpc = true;
    const uploadBatch = async (batch) => {
      if (rpc) {
        // Server time decides; only entries changed here may override a deletion made elsewhere.
        const entries = batch.map((x) => ({ log_date: x.date, weight_kg: x.weight, fresh: fresh(x), ...(x.updatedAt ? { updated_at: new Date(x.updatedAt).toISOString() } : {}) }));
        // The server refuses it if another account signed in meanwhile (e.g. in another tab).
        let up = await supabase.rpc('save_my_weights', { entries, expected_user: uid });
        if (!ownsSync()) return false;
        if (isMissingSchema(up.error)) {
          // Legacy RPCs have no expected_user argument. Recheck the session
          // before retrying in case another tab switched accounts.
          const session = await supabase.auth.getSession();
          if (!ownsSync() || session.data?.session?.user?.id !== uid) return false;
          up = await supabase.rpc('save_my_weights', { entries });
          if (!ownsSync()) return false;
        }
        if (!isMissingSchema(up.error)) {
          if (up.error) throw up.error;
          const awaiting = new Set(batch.map(x => x.date));
          for (const row of up.data || []) {
            if (!awaiting.delete(row.log_date)) throw new Error('Unexpected weigh-in result.');
            if (row.outcome === 'saved') saved.set(row.log_date, Date.parse(row.updated_at) || 0);
            else if (row.outcome === 'deleted') refused.add(row.log_date);
            else if (row.outcome !== 'date') throw new Error('Unknown weigh-in result.');
          }
          if (awaiting.size) throw new Error('Incomplete weigh-in results.');
          return true;
        }
        rpc = false; // older database: plain upsert
      }
      const rows = batch.map((x) => ({ user_id: uid, log_date: x.date, weight_kg: x.weight, ...(withStamp ? { updated_at: new Date(x.updatedAt || Date.now()).toISOString() } : {}) }));
      const up = await supabase.from('body_weight_logs').upsert(rows, { onConflict: 'user_id,log_date' });
      if (!ownsSync()) return false;
      if (up.error) throw up.error;
      batch.forEach((x) => saved.set(x.date, x.updatedAt || 0));
      return true;
    };
    // Settle all acknowledged batches together, even if a later one failed.
    // Replaying them as fresh on retry could overwrite another phone's edits.
    const settle = () => {
      const sent = new Map(changed.map((x) => [x.date, x]));
      const pending = new Set(state.sync.dirtyWeightDates);
      const weights = [], synced = [], pendingMerges = [];
      // Reconcile against current state so a later edit, deletion or undo wins.
      for (const x of state.weights) {
        const before = sent.get(x.date);
        const sameEdit = before && before.weight === x.weight && before.updatedAt === x.updatedAt
          && (dirty.has(x.date) || !pending.has(x.date));
        if (sameEdit && refused.has(x.date)) { pending.delete(x.date); continue; }
        const written = sameEdit && saved.has(x.date);
        if (written) pending.delete(x.date);
        weights.push(written && saved.get(x.date) ? { ...x, updatedAt: saved.get(x.date) } : x);
        if (!pending.has(x.date) && (written || remote.get(x.date) === x.weight)) synced.push(x.date);
        else if (mergedIn.has(x.date)) pendingMerges.push(x.date);
      }
      state.sync.dirtyWeightDates = [...pending];
      state.sync.syncedWeightDates = synced;
      state.sync.mergedWeightDates = pendingMerges;
      if (saved.size || refused.size) {
        state.weights = weights;
        saveWeights({ silent: true });
      }
      saveSync();
    };
    try {
      for (let i = 0; i < changed.length; i += WEIGHT_BATCH) {
        const batch = changed.slice(i, i + WEIGHT_BATCH).filter((x) => !state.sync.pendingWeightDeletes[x.date]);
        if (batch.length && (!await uploadBatch(batch) || !ownsSync())) return false;
      }
    } catch (error) {
      if (ownsSync() && (saved.size || refused.size)) settle();
      throw error;
    }
    settle();
    return true;
  },
};

let calendarRefresh;
let lastCalendarRefresh = 0;
let calendarRefreshGeneration = -1;

export function refreshCalendarData({ force = false } = {}) {
  if (!account.user || !account.ready) return Promise.resolve(false);
  if (!force && fullSync) return fullSync;
  if (calendarRefreshGeneration === generation) {
    if (calendarRefresh) return calendarRefresh;
    if (!force && Date.now() - lastCalendarRefresh < 5000) return Promise.resolve(true);
  }

  const started = generation;
  calendarRefreshGeneration = started;
  calendarRefresh = (async () => {
    const planSynced = await run('plan');
    if (generation !== started) return false;
    const logsSynced = await run('data');
    if (generation !== started) return false;
    if (planSynced && logsSynced) {
      lastCalendarRefresh = Date.now();
      if (account.statusArea === 'plan' || account.statusArea === 'data') setStatus('Schedule and workouts synced.', 'ok');
    }
    calendarRefresh = null;
    return planSynced && logsSynced;
  })();
  return calendarRefresh;
}

export function syncAll() {
  if (!account.user || !account.ready) return Promise.resolve(false);
  if (fullSync) return fullSync;
  const generationAtStart = generation, uid = account.user.id;
  lastSyncAttempt = Date.now();
  // Publish status only after the shared promise is available to other listeners.
  const job = Promise.resolve().then(() => finishFullSync(generationAtStart,uid)).finally(() => {
    if (fullSync === job) fullSync = null;
  });
  fullSync = job;
  return job;
}

async function finishFullSync(generationAtStart, uid) {
  const current = () => generationAtStart === generation && account.user?.id === uid && account.ready;
  if (!current()) return false;
  setStatus('Syncing…');
  const weightSync = run('weights');
  const [settingsSynced, planSynced, foodSynced] = await Promise.all([run('settings'), run('plan'), run('food')]);
  if (!current()) return false;
  const logsSynced = await run('data');
  if (!current()) return false;
  if (planSynced && logsSynced) {
    calendarRefreshGeneration = generationAtStart;
    lastCalendarRefresh = Date.now();
  }
  const results = [settingsSynced, planSynced, foodSynced, logsSynced, await weightSync];
  if (!current()) return false;
  results.push(await run('scores'));
  if (!current()) return false;
  const complete = results.every(Boolean) && !syncIssues.size;
  if (complete) {
    account.lastSync = Date.now();
    setStatus('Synced ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), 'ok');
  } else if (syncIssues.size) showSyncIssue();
  else setStatus('Sync interrupted. Check again.', 'default');
  emit('gym:synced');
  return complete;
}

// ---------- account actions (return an error message, or '' on success) ----------
async function requestSession(request) {
  try {
    await afterEnding();
    markFormSignIn();
    const result = await request();
    if (result.error || !result.data?.session) signInFailed();
    return result;
  } catch (error) {
    signInFailed();
    return { error };
  }
}

function authProblem(error) {
  const message = error?.message || '';
  if (error?.code === 'over_email_send_rate_limit' || /email rate limit exceeded/i.test(message))
    return 'Too many account emails were requested. Check your inbox for a link already sent, or try again later.';
  if (error?.code === 'email_address_not_authorized')
    return 'The email service could not send to this address. Contact Gym Tracker support.';
  if (error?.code === 'email_not_confirmed' || /^email not confirmed$/i.test(message))
    return 'Confirm your email before signing in. Check your inbox or use Resend confirmation.';
  if (Number(error?.status) === 429 || error?.code === 'over_request_rate_limit')
    return 'Too many account requests. Wait a few minutes before trying again.';
  return errorText(error);
}

export async function signIn(email, password) {
  const r = await requestSession(() => supabase.auth.signInWithPassword({ email, password }));
  if (r.error?.code === 'invalid_credentials' || r.error?.message === 'Invalid login credentials') {
    return 'Could not sign in. Use an account created for this preview, or open Test to try a demo.';
  }
  return r.error ? authProblem(r.error) : '';
}

export async function signUp(email, password, username) {
  // The age/permission confirmation is recorded with the account.
  const data = { username, age_confirmed: 'true' };
  const r = await requestSession(() => supabase.auth.signUp({ email, password, options: { data, emailRedirectTo: SITE_URL } }));
  if (['user_already_exists', 'email_exists'].includes(r.error?.code)
      || r.error?.message === 'User already registered') {
    return 'This email is already registered. Sign in or reset your password.';
  }
  if (r.error) return authProblem(r.error);
  return r.data.session ? '' : 'confirm-email';
}

export async function resetPassword(email) {
  const r = await supabase.auth.resetPasswordForEmail(email, { redirectTo: SITE_URL });
  return r.error ? authProblem(r.error) : '';
}

export async function resendConfirmation(email) {
  const { error } = await supabase.auth.resend({
    type: 'signup',
    email,
    options: { emailRedirectTo: SITE_URL },
  });
  return error ? authProblem(error) : '';
}

/** Signs in with the code from a password-reset email; PASSWORD_RECOVERY then asks for a new password. */
export async function verifyRecoveryCode(email, token) {
  const r = await requestSession(() => supabase.auth.verifyOtp({ email, token, type: 'recovery' }));
  // Success fires PASSWORD_RECOVERY through onAuthStateChange, which asks for the new password.
  return r.error ? errorText(r.error, 'That code did not work. Request a new email and try again.') : '';
}

export async function changeEmail(value, expectedUser) {
  const email=String(value||'').trim();
  if(email.length>254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))return 'Enter a valid email address.';
  if(!expectedUser || account.user?.id!==expectedUser || !account.ready)return 'The account changed. Try again.';
  const {data,error}=await supabase.auth.getSession();
  if(error || data.session?.user.id!==expectedUser || account.user?.id!==expectedUser)return 'Sign in again to change your email.';
  const result=await supabase.auth.updateUser({email},{emailRedirectTo:SITE_URL});
  if(account.user?.id!==expectedUser)return 'The account changed. Try again.';
  if(result.error)return errorText(result.error);
  if(result.data.user?.id===expectedUser)account.user=result.data.user;
  emit('gym:account');return '';
}

export async function updatePassword(password) {
  const r = await supabase.auth.updateUser({ password });
  return r.error ? errorText(r.error) : '';
}

/**
 * Signs out. With removeLocalData, the phone's data is removed only after a
 * successful final sync, unless `force` (the user accepted losing unsynced data).
 * Returns '' on success or a message explaining why nothing was removed.
 */
const SIGN_OUT_SYNC_MS = 8000;

export async function signOut({ removeLocalData = false, force = false, everywhere = false } = {}) {
  let synced = true;
  // The last sync gets a few seconds, not the full request timeouts: on a bad
  // connection the user is not held in the dialog. Unfinished counts as not synced.
  // With force the user has just been told it did not sync, so it is not tried again.
  if (account.user && account.ready && !force) synced = await Promise.race([syncAll(), new Promise((r) => { setTimeout(() => r(false), SIGN_OUT_SYNC_MS); })]);
  if (removeLocalData && !synced && !force) return 'not-synced';
  // Give this installation a chance to revoke its push token while authenticated.
  // A slow connection must never prevent local sign-out.
  if (account.user && beforeSignOut) await Promise.race([
    beforeSignOut(account.user.id).catch(() => {}),
    new Promise(resolve => setTimeout(resolve, 1500)),
  ]);
  account.ready = false;
  retire(); // a sync still in flight must not write the account's data back
  const uid = account.user?.id;
  const ended = await endSession(everywhere);
  if (everywhere && !ended) return 'everywhere-failed';
  if (removeLocalData) {
    if (uid) removeFoodCopy(uid);
    clearLocalData({ forgetPreferences: true });
  }
  else {
    // Whatever is added to this phone from now on may be someone else's:
    // at the next sign-in, what changed since now and is new to the account gets defused.
    markUntrusted({ snapshot: true });
  }
  return synced ? '' : 'unsynced'; // signed out; the latest changes stayed on this phone only
}

// A sign-out the auth client is still finishing after endSession stopped waiting
// for it. The next sign-in waits for it, so it can never end the new session.
// Tabs share one stored login, so a sign-out still finishing in another tab
// counts too: it is marked in storage while it runs.
let ending = null;
const SIGNING_OUT_MS = 60000;
/** True while a sign-out (in this or another tab) is still finishing. */
export function signOutFinishing() {
  const since = Number(previewStorage.getItem(KEYS.signingOut) || 0);
  return !!ending || (!!since && Date.now() - since < SIGNING_OUT_MS);
}
async function afterEnding() {
  if (ending) await ending;
  for (let t = Date.now(); Date.now() - t < SIGNING_OUT_MS; ) {
    const since = Number(previewStorage.getItem(KEYS.signingOut) || 0);
    if (!since || Date.now() - since > SIGNING_OUT_MS) return;
    await new Promise((r) => { setTimeout(r, 250); });
  }
}

/**
 * Signs out for sure. supabase-js keeps the stored session when the sign-out
 * fails (e.g. offline with an expired token), which would sign the account in
 * again at the next start; then the session is removed here instead.
 */
async function endSession(everywhere = false) {
  stopBeat();
  // This device only, unless the user asks to end every session (e.g. a lost phone).
  // Bounded: offline, the auth client may wait for a token refresh that keeps
  // retrying. Ending every session needs the server, so it gets longer.
  const mark = String(Date.now());
  previewStorage.setItem(KEYS.signingOut, mark);
  const out = supabase.auth.signOut({ scope: everywhere ? 'global' : 'local' }).catch((error) => ({ error }));
  const tracked = out.then(() => {
    if (ending === tracked) ending = null;
    if (previewStorage.getItem(KEYS.signingOut) === mark) previewStorage.removeItem(KEYS.signingOut);
  });
  ending = tracked;
  const r = await Promise.race([
    out,
    new Promise((res) => { setTimeout(() => res({ error: new Error('timeout') }), everywhere ? 10000 : 4000); }),
  ]);
  if (!r?.error) return true;
  const key = supabase.auth.storageKey;
  [key, key + '-code-verifier', key + '-user'].forEach((k) => localStorage.removeItem(k));
  await handleAuth('SIGNED_OUT', null);
  return false;
}

export async function changeDisplayName(name) {
  const uid=account.user?.id;
  if(!uid || !account.ready)return 'Sign in first.';
  const value=String(name||'').normalize('NFC').trim();
  if([...value].length>40 || /[\p{Cc}\u202a-\u202e\u2066-\u2069]/u.test(value))return 'Use up to 40 characters without control characters.';
  const result=await supabase.rpc('change_display_name',{name:value,expected_user:uid});
  if(account.user?.id!==uid)return 'The account changed. Try again.';
  if(result.error)return isMissingSchema(result.error)?'Display names need the latest server update.':errorText(result.error);
  account.profile={...account.profile,display_name:value||null};emit('gym:account');return '';
}

export async function changeUsername(name) {
  const username = String(name || '').trim().toLowerCase();
  if (!/^[a-z0-9_]{3,20}$/.test(username)) return 'Use 3–20 letters, numbers or _.';
  let r = await supabase.rpc('change_username', { name: username, expected_user: account.user.id });
  if (isMissingSchema(r.error)) r = await supabase.rpc('change_username', { name: username }); // database without that update
  if (isMissingSchema(r.error)) {
    // Older database: plain update.
    r = await supabase.from('profiles').update({ username }).eq('id', account.user.id).select('id').single();
    if (r.error) return r.error.code === '23505' ? 'That username is taken.' : errorText(r.error);
  } else if (r.error) return errorText(r.error);
  else if (r.data === 'taken') return 'That username is taken.';
  else if (r.data !== 'ok') return 'Use 3–20 letters, numbers or _.';
  account.profile = { ...account.profile, username };
  emit('gym:account');
  return '';
}

export async function setShareWeight(on) {
  const uid = account.user?.id;
  if (!uid) return 'Sign in first.';
  const r = await supabase.from('profiles').update({ share_latest_weight: !!on }).eq('id', uid);
  if (account.user?.id !== uid) return 'The account changed. Try again.';
  if (r.error) return isMissingSchema(r.error) ? 'This needs the latest database update.' : errorText(r.error);
  account.profile = { ...account.profile, share_latest_weight: !!on };
  emit('gym:account');
  return '';
}

/** Public profile on: everyone signed in sees your stats, workouts, calendar and shared meals. Off: friends only. */
export async function setPublicProfile(on) {
  const uid = account.user?.id;
  if (!uid) return 'Sign in first.';
  const r = await supabase.from('profiles').update({ public_profile: !!on }).eq('id', uid);
  if (account.user?.id !== uid) return 'The account changed. Try again.';
  if (r.error) return isMissingSchema(r.error) ? 'This needs the latest database update.' : errorText(r.error);
  account.profile = { ...account.profile, public_profile: !!on };
  emit('gym:account');
  return '';
}

/** Deletes the account and everything stored for it in the cloud. Data on this phone stays. */
export async function deleteAccount({ removeLocalData = false } = {}) {
  const r = await supabase.rpc('delete_my_account');
  if (r.error) return isMissingSchema(r.error) ? 'This needs the latest database update.' : errorText(r.error);
  // Whoever signs in next on this phone is asked before the remaining data joins their account.
  account.ready = false;
  retire();
  state.sync = { ...state.sync, accountId: 'deleted:' + account.user.id, syncedWeightDates: [], pendingWeightDeletes: {}, dirtyWeightDates: [] };
  saveSync();
  const uid = account.user.id;
  await endSession();
  if (removeLocalData) {
    removeFoodCopy(uid);
    clearLocalData({ forgetPreferences: true });
  }
  return '';
}

/** This profile flag survives edits made by older app versions. */
export async function setScoreSharing(enabled) {
  const uid = account.user?.id;
  if (!uid || !account.ready) return 'Sign in first.';
  const r = await supabase.from('profiles').update({share_scores:!!enabled}).eq('id',uid);
  if (r.error) return errorText(r.error);
  if (account.user?.id !== uid) return 'The account changed. Try again.';
  account.profile = {...account.profile,share_scores:!!enabled};
  state.settings.shareScores = !!enabled; saveSettings();
  await syncAll();
  emit('gym:scores-updated');
  return '';
}
export async function updateSharedScores() { return syncAll(); }
