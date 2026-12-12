import { html, on, toast, busyAttr } from '../core/dom.js';
import { emit, listen } from '../core/store.js';
import { refresh, currentPage } from '../core/router.js';
import { account } from '../cloud/sync.js';
import { supabase, isMissingSchema } from '../cloud/client.js';
import { sharedThemes, removeSharedTheme } from '../cloud/themes.js';
import { state, saveSettings } from '../state.js';
import { applyAppearance, cleanThemePresets } from '../domain/appearance.js';
import { applyTheme } from './theme.js';
import { icons } from './icons.js';
import { openSharedWorkoutPlan } from './profile.js';

const sharing = { shared: null, sharedThemes: null };
const pending = new Set();
const me = () => account.user?.id;

let owner = null, generation = 0, readyFor = null;
const loads = {};
function refreshView() { refresh('plan'); refresh('settings'); }
function reset() {
  if (owner === me()) return;
  owner = me(); generation++;
  sharing.shared = null; sharing.sharedThemes = null;
}
export function loadSharing(kind = 'themes') {
  reset();
  if (!me() || !account.ready) return Promise.resolve();
  const id = me(), revision = generation;
  if (loads[kind]?.revision === revision) return loads[kind].job;
  const job = (async () => {
    try {
      if (kind === 'workouts') {
        const r = await supabase.rpc('shared_workout_profiles');
        if (me() === id && revision === generation) sharing.shared = r.error
          ? {error:isMissingSchema(r.error) ? 'Live sharing is unavailable on this server.' : 'Could not load shared workouts.'}
          : r.data || [];
      } else {
        const themes = await sharedThemes();
        if (me() === id && revision === generation) sharing.sharedThemes = themes;
      }
    } catch (error) {
      if (me() === id && revision === generation && kind === 'workouts') sharing.shared = {error:error.message};
    } finally {
      if (loads[kind]?.job === job) delete loads[kind];
      if (me() === id && revision === generation) refreshView();
    }
  })();
  loads[kind] = {revision,job};
  return job;
}
async function act(key, run, success) {
  if (pending.has(key)) return false;
  const id = me(); pending.add(key); refreshView();
  try {
    const result = await run();
    if (me() !== id) return false;
    if (result?.error) { toast(result.error, { tone: 'error' }); return false; }
    if (success) toast(success); return true;
  } catch (error) { if (me() === id) toast(error.message, { tone: 'error' }); return false; }
  finally { pending.delete(key); refreshView(); }
}

export function sharedRoutinesPanel() {
  reset();
  if (!me()) return html`<p class="muted small">Sign in to see shared workouts.</p>`;
  const shared = sharing.shared;
  const enabled = account.profile?.share_workout_plan === true;
  return html`
    <div class="shared-plan-heading">
      <button type="button" class="btn ${enabled ? 'btn-soft' : 'btn-primary'} btn-block" data-live-workout-sharing
        aria-pressed="${enabled}"${busyAttr(pending.has('live-workouts'))}>${enabled ? 'Stop sharing my plan' : 'Share my workout plan'}</button>
      ${enabled ? html`<p class="muted small" role="status">Your synced workouts appear here automatically.</p>` : ''}
    </div>
    ${!shared ? html`<p class="muted" role="status">Loading shared workouts…</p>`
      : shared.error ? html`<p class="notice error">${shared.error} <button type="button" class="link-btn inline" data-retry-sharing>Try again</button></p>`
      : shared.length ? html`<div class="list shared-plan-list">${shared.map(person => {
          const label = person.display_name || person.username;
          return html`<button type="button" class="row row-btn shared-profile-row" data-shared-profile="${person.user_id}" data-key="shared-person-${person.user_id}" aria-haspopup="dialog">
            <span class="shared-profile-avatar" aria-hidden="true">${label.slice(0,2).toUpperCase()}</span>
            <span class="row-main"><b>${label}</b>${label !== person.username ? html`<small>@${person.username}</small>` : ''}</span>${icons.chevron}</button>`;
        })}</div>`
      : html`<p class="muted small">No shared plans yet.</p>`}`;
}

export function sharedThemesPanel() { reset(); if (!me()) return ''; return html`    <h2 class="section-title">Shared themes</h2>
    ${sharing.sharedThemes?.length ? html`<div class="card list">${sharing.sharedThemes.map(t => html`<div class="row"><div class="row-main"><b>${t.name}</b><small>${'@' + (t.username || t.owner?.username || 'friend') + (t.recipient_id == null ? ' · Everyone' : ' · Private')}</small></div>${html`<button type="button" class="btn btn-soft btn-sm" data-use-shared-theme="${t.id}">Use theme</button>`}${t.owner_id === me() || t.recipient_id === me() ? html`<button type="button" class="icon-btn" data-remove-shared-theme="${t.id}" aria-label="Remove shared theme ${t.name}">${icons.x}</button>` : ''}</div>`)}</div>` : html`<p class="muted small">${sharing.sharedThemes === null ? 'No shared themes available.' : 'No shared themes.'}</p>`}`; }
export function initSharing() {
  on(document, 'click', '[data-live-workout-sharing]', async () => {
    const uid = me();
    if (!uid || !account.ready) return;
    const enabled = account.profile?.share_workout_plan !== true;
    await act('live-workouts', async () => {
      const result = await supabase.from('profiles').update({share_workout_plan:enabled}).eq('id',uid).select('share_workout_plan').single();
      if (result.error) return {error:isMissingSchema(result.error) ? 'Live sharing is unavailable on this server.' : 'Could not update your workout sharing.'};
      if (me() !== uid) return;
      account.profile = {...account.profile, share_workout_plan:result.data.share_workout_plan};
      emit('gym:account');
    }, enabled ? 'Your workout plan is shared.' : 'Your plan was removed from Shared workouts.');
  });
  on(document, 'click', '[data-use-shared-theme]', (e, button) => {
    const item = sharing.sharedThemes?.find(t => t.id === button.dataset.useSharedTheme);
    if (!item || !applyAppearance(state.settings, item.appearance)) return;
    const presets = cleanThemePresets(state.settings.themePresets), id = 'shared-' + item.id;
    if (presets.some(p => p.id === id) || presets.length < 20) state.settings.themePresets = [...presets.filter(p => p.id !== id), { id, name: item.name, appearance: item.appearance }];
    saveSettings(); applyTheme(); refreshView(); toast('Theme applied and saved.');
  });
  on(document, 'click', '[data-remove-shared-theme]', async (e, button) => {
    try { await removeSharedTheme(button.dataset.removeSharedTheme); await loadSharing(); }
    catch (error) { toast(error.message, { tone: 'error' }); }
  });
  on(document, 'click', '[data-shared-profile]', (_, button) => {
    const person = Array.isArray(sharing.shared) && sharing.shared.find(row => row.user_id === button.dataset.sharedProfile);
    if (person) void openSharedWorkoutPlan(person.user_id, person.display_name || person.username);
  });
  on(document, 'click', '[data-retry-sharing]', () => loadSharing('workouts'));
  listen('gym:account', () => {
    reset();
    const next = account.ready ? me() : null;
    if (next && readyFor !== next) {
      if (currentPage() === 'settings' && document.querySelector('#page-settings [data-key="appearance"]')) loadSharing('themes');
      else if (currentPage() === 'plan' && document.querySelector('#plan-pane-workouts:not([hidden])')) loadSharing('workouts');
    }
    readyFor = next;
  });
}
