// Preview and production share a GitHub Pages origin. Keep their saved data separate.
import { isPreviewSite } from '../version.js';

// Neither URL parameters nor an existing demo index identify a Preview build.
export const previewDemosEnabled = !!globalThis.document?.documentElement?.hasAttribute('data-preview-frame') && isPreviewSite();
const params = new URLSearchParams(location.search);
export const secondPreviewPhone = previewDemosEnabled && params.get('preview-phone') === 'b';
const phone = secondPreviewPhone ? 'B' : 'A';
const demoIndexKey = 'gymTrackerDemoIndex:' + phone;
export function previewDemoAccounts() {
  if (!previewDemosEnabled) return [];
  try {
    const accounts = JSON.parse(localStorage.getItem(demoIndexKey) || '[]');
    return Array.isArray(accounts) ? accounts.filter(row => row && /^[0-9a-f-]{36}$/.test(row.id) && typeof row.name === 'string') : [];
  } catch { return []; }
}
export function savePreviewDemoAccount(account) {
  if (!previewDemosEnabled) return;
  localStorage.setItem(demoIndexKey, JSON.stringify([...previewDemoAccounts(), account]));
}
export const previewDemoProfile = previewDemoAccounts().find(row => row.id === params.get('demo-account')) || null;
const guestPrefix = secondPreviewPhone ? 'gymTrackerPreviewB:' : 'gymTrackerPreview:';
const prefix = previewDemoProfile ? 'gymTrackerDemo' + phone + ':' + previewDemoProfile.id + ':'
  : guestPrefix;
// Motion is a device preference. Keep each simulated phone independent,
// while the launcher and its demo accounts share the same override.
export const previewEffectsKey = guestPrefix + 'gymFullVisualEffects';
export function readPreviewEffects() {
  try { return localStorage.getItem(previewEffectsKey); } catch { return null; }
}
export function writePreviewEffects(enabled) {
  try { localStorage.setItem(previewEffectsKey, JSON.stringify(enabled)); }
  catch { emit('gym:storage-error', {key:'gymFullVisualEffects'}); }
}

const entryThemeKey = guestPrefix + 'previewEntryTheme';
export function readPreviewEntryTheme() {
  try {
    const saved = JSON.parse(localStorage.getItem(entryThemeKey));
    // Earlier preview builds stored only the preset ID.
    return typeof saved === 'string' ? {id:saved, revision:saved} : saved;
  } catch { return null; }
}
export const previewSession = {
  getItem: key => sessionStorage.getItem(prefix + key),
  setItem: (key, value) => sessionStorage.setItem(prefix + key, value),
  removeItem: key => sessionStorage.removeItem(prefix + key),
};
export const previewStorage = {
  getItem: key => localStorage.getItem(prefix + key),
  setItem: (key, value) => localStorage.setItem(prefix + key, value),
  removeItem: key => localStorage.removeItem(prefix + key),
  clear() {
    for (const key of Object.keys(localStorage)) {
      if (key.startsWith(prefix)) localStorage.removeItem(key);
    }
  },
};
export const previewStorageEventKey = key => key?.startsWith(prefix) ? key.slice(prefix.length) : null;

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
    const value = previewStorage.getItem(key);
    return value == null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

export function write(key, value, { silent = false } = {}) {
  try {
    previewStorage.setItem(key, JSON.stringify(value));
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
  try { return previewStorage.getItem(key) ?? fallback; } catch { return fallback; }
}

export function writeText(key, value) {
  try {
    previewStorage.setItem(key, value);
    return true;
  } catch (error) {
    console.warn('Could not save', key, error);
    emit('gym:storage-error', { key });
    return false;
  }
}

export function remove(key) {
  try { previewStorage.removeItem(key); } catch { /* ignore */ }
}

export function emit(name, detail) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export function listen(name, handler) {
  window.addEventListener(name, handler);
  return () => window.removeEventListener(name, handler);
}
