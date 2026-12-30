import { demoActivity } from './demo-social.js';
import { supabase } from './client.js';
import { account } from './sync.js';
import { emit, listen } from '../core/store.js';
import { getActive, activeProgress } from '../ui/session.js';

const activeWindowSeconds = 18;
let lastSeen = new Map();
let owner;
let reading;
let pendingWrite = Promise.resolve();
let shared = null;
const sessionKey = active => active && account.ready && account.user?.id
  ? JSON.stringify([account.user.id,active.date,active.key,active.startedAt]) : null;

// Consent lives only in this page, for the current user and running workout.
export function progressShared() {
  return !!shared && shared.key === sessionKey(getActive());
}

export async function setProgressSharing(enable) {
  const active = getActive(), key = sessionKey(active);
  if (!key) return 'This workout is no longer active.';
  if (enable && !activeProgress(active).length) return 'Add an exercise before sharing.';
  const request = enable ? {key} : null;
  shared = request;
  const sent = await heartbeat();
  if (!enable) return sent ? 'Stopped sharing progress.' : 'Sharing stopped here. The last update will expire shortly.';
  if (sent && request === shared && progressShared()) return 'Sharing progress with friends.';
  if (shared === request) shared = null;
  return 'Live sharing is unavailable. Try again after reconnecting or updating.';
}

function readyUser() {
  return !document.hidden && account.ready ? account.user?.id : undefined;
}

export function activityFor(id) {
  if (!account.user) return demoActivity(id);
  return owner === account.user.id ? lastSeen.get(id) : undefined;
}

export async function refreshPresence() {
  const user = readyUser();
  if (!user || reading === user) return;
  reading = user;
  try {
    const { data, error } = await supabase.rpc('friend_activity');
    if (error || user !== readyUser()) return;
    owner = user;
    lastSeen = new Map((data || []).map(row => [row.user_id, row]));
    emit('gym:presence');
  } catch {
    // Keep the most recent timestamp through a temporary network failure.
  } finally {
    if (reading === user) reading = undefined;
  }
}

// While a workout runs, leaving the app (a video, music, a message) must not
// make friends see you as gone. On the way out the app sends one last heartbeat
// with fast=false: the server (migration 20261207120000) then keeps "In workout"
// for up to three hours, or until the next heartbeat. Saving or discarding the
// workout sends a normal heartbeat without a workout, which ends that hold.
// Older servers keep it for 90 s instead of 18 s, so this is safe either way.
function heartbeat() {
  const ownerId = account.user?.id;
  // Serialize opt-in, background and stop writes. Re-read the current session
  // at send time so an old payload can never follow a stop or account change.
  pendingWrite = pendingWrite.then(async () => {
    const hidden = document.hidden, active = getActive();
    const workout = active?.day || null;
    if (!account.ready || !ownerId || ownerId !== account.user?.id) return false;
    if (shared?.key !== sessionKey(active)) shared = null;
    if (hidden && !workout && !shared) {
      // A finish event while backgrounded must still clear the last workout.
      if (!lastWorkoutSent) return false;
    }
    const args = {workout_name:workout,fast:!hidden};
    lastWorkoutSent = !!workout;
    const consent = shared;
    if (consent && active) {
      const progress = activeProgress(active);
      if (progress.length && progress.length <= 80) {
        try {
          const result = await supabase.rpc('touch_workout_progress',{...args,share_progress:true,progress});
          if (!result.error && result.data === true) return true;
          if (result.error?.code === 'PGRST202' || result.data === false) {
            if (shared === consent) shared = null;
          }
        } catch { /* Older servers keep the original presence call. */ }
      }
      if (ownerId === account.user?.id && account.ready) await supabase.rpc('touch_activity',args);
      return false;
    }
    const result = await supabase.rpc('touch_activity',args);
    return !result.error;
  }).catch(()=>false);
  return pendingWrite;
}
let lastWorkoutSent = false;

export function initPresence(showingFriendStatus) {
  listen('gym:account', () => {
    if (!progressShared()) shared = null;
    if (owner !== account.user?.id) { owner = undefined; lastSeen.clear(); }
    heartbeat();
  });
  listen('gym:active-changed', heartbeat);
  document.addEventListener('visibilitychange', heartbeat);
  window.addEventListener('pagehide', heartbeat);
  setInterval(() => { if (!document.hidden) heartbeat(); }, 8000);
  // "Active now" labels tick every second, but the server is asked only every 5 s.
  let tick = 0;
  setInterval(() => {
    if (!readyUser() || (!showingFriendStatus() && !document.querySelector('.member-profile-sheet [data-member-avatar], .training-roster-sheet'))) { tick = 0; return; }
    emit('gym:presence');
    if (tick++ % 5 === 0) refreshPresence();
  }, 1000);
}

export function activityLabel(row) {
  if (!row) return '';
  const elapsed = Date.now() - Date.parse(row.seen_at);
  if (!Number.isFinite(elapsed)) return '';
  const seconds = Math.max(0, Math.floor(elapsed / 1000));
  if (seconds < (row.heartbeat_seconds || activeWindowSeconds)) return row.workout ? 'In workout · ' + row.workout : 'Online';
  if (seconds < 60) return 'Last seen ' + seconds + 's ago';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return 'Last seen ' + minutes + 'm ago';
  if (minutes < 1440) return 'Last seen ' + Math.floor(minutes / 60) + 'h ago';
  return 'Last seen ' + Math.floor(minutes / 1440) + 'd ago';
}
