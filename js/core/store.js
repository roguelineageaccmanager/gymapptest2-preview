// localStorage access. Key names are unchanged from earlier versions so existing
// phones keep their history after updating.

export const KEYS = Object.freeze({
  logs: 'gymLogs',
  lastUsed: 'gymLastUsed',
  weights: 'bodyWeightLogs',
  bypass: 'gymBypass',
  workouts: 'gymCustomWorkouts',
  schedule: 'gymPlanSchedule',
  scheduleHistory: 'gymPlanScheduleHistory',
  deletedWorkouts: 'gymDeletedWorkouts',
  restoredWorkouts: 'gymRestoredWorkouts',
  restImage: 'gymRestImage',
  draft: 'gymDraft',
  active: 'gymActive',
  sidesFrom: 'gymSidesFrom',
  settings: 'gymSettings',
  accountSettings: 'gymAccountPreferences',
  planUpdatedAt: 'gymPlanUpdatedAt',
  planTimes: 'gymPlanItemTimes',
  planBase: 'gymPlanBase',
  planIntents: 'gymPlanLossIntents',
  planSafety: 'gymPlanSafetyCopies',
  drafts: 'gymDrafts',
  switchBackup: 'gymBackupBeforeSwitch',
  sync: 'gymSyncState',
  formSignIn: 'gymFormSignInAt',
  usernameAsked: 'gymUsernameAsked',
  trustedSnapshot: 'gymTrustedSnapshot',
  signingOut: 'gymSigningOut', // a sign-out still finishing (any tab)
  asking: 'trackerAccountQuestionAt', // not 'gym…': other tabs must not reload on its heartbeat
  gyms: 'gymFavoriteGyms',
  // Shared with the original app's sync format:
  deletedSessions: 'gymDeletedSessions',
  deletedDates: 'gymDeletedLogDates',
  bypassState: 'gymBypassState',
  legacyStats: 'gymLegacyStats',
});

export function read(key, fallback) {
  try {
    const value = localStorage.getItem(key);
    return value == null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function write(key, value, { silent = false } = {}) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    if (!silent && /^dietDiary:[^:]+(?::(?:favorites|recipes|water|water:goal|checklist|goals|goals:history))?$/.test(key)) {
      emit('gym:food-local-change', { key });
      if (/^dietDiary:[^:]+$/.test(key)) emit('gym:diary-changed', { key });
    }
    return true;
  } catch (error) {
    console.warn('Could not save', key, error);
    emit('gym:storage-error', { key });
    return false;
  }
}

export function readText(key, fallback = null) {
  try { return localStorage.getItem(key) ?? fallback; } catch { return fallback; }
}

export function writeText(key, value) {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (error) {
    console.warn('Could not save', key, error);
    emit('gym:storage-error', { key });
    return false;
  }
}

export function remove(key) {
  try { localStorage.removeItem(key); } catch { /* ignore */ }
}

export function emit(name, detail) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export function listen(name, handler) {
  window.addEventListener(name, handler);
  return () => window.removeEventListener(name, handler);
}
