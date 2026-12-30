import { html, on, toast, busyAttr } from '../core/dom.js';
import { emit, listen, previewDemoProfile, read, write } from '../core/store.js';
import { refresh, currentPage } from '../core/router.js';
import { account } from '../cloud/sync.js';
import { supabase, isMissingSchema } from '../cloud/client.js';
import { sharedThemes, removeSharedTheme } from '../cloud/themes.js';
import { state } from '../state.js';
import { cleanAppearance, cleanThemePresets } from '../domain/appearance.js';
import { changeAppearance } from './theme.js';
import { icons } from './icons.js';
import { openSharedWorkoutPlan, openDemoSharedPlan } from './profile.js';
import { demoSharedProfiles, demoViewer } from '../cloud/demo-social.js';
import { workoutSummary } from '../domain/plan.js';
import { routineCover } from './exercise-guide.js';
import { profileAvatar } from './profile-banner.js';
import { openSheet } from './sheet.js';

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

const selectionKey = 'demoSharedWorkouts';
export const demoSharingEnabled = () => !!previewDemoProfile && demoViewer() === previewDemoProfile.id;
const available = () => Object.keys(state.workouts).filter(name => state.workouts[name].length);
function demoSelection() {
  const saved = read(selectionKey, []);
  return Array.isArray(saved) ? available().filter(name => saved.includes(name)) : [];
}

// Plan uses names as keys. Keep selections in sync before the plan update repaints.
export function updateDemoSelection(from, to) {
  if (!demoSharingEnabled()) return;
  const saved = read(selectionKey, []);
  if (Array.isArray(saved) && saved.includes(from)) {
    write(selectionKey, saved.map(name => name === from ? to : name).filter(Boolean));
  }
}

function demoPlans() {
  const names = demoSelection();
  return html`<div class="demo-share-heading">
    <span class="muted small">Demo only</span>
    ${available().length ? html`<button type="button" class="btn btn-primary btn-sm" data-demo-share aria-haspopup="dialog">
      ${icons.share}${names.length ? 'Manage' : 'Share'}</button>` : ''}
    </div>
    <div class="card list shared-plan-list">
      ${!available().length ? html`<p class="muted small">Add exercises to share a workout.</p>` : ''}
      ${names.length ? html`<button type="button" class="row row-btn shared-profile-row" data-demo-plan="${demoViewer()}" aria-haspopup="dialog">
        ${profileAvatar('You', 'md', demoViewer())}
        <span class="row-main"><b>Your selection</b><small>${names.length} ${names.length === 1 ? 'workout' : 'workouts'} · Preview or send</small></span>${icons.chevron}</button>` : ''}
      ${demoSharedProfiles().map(person => html`<button type="button" class="row row-btn shared-profile-row" data-demo-plan="${person.id}" aria-haspopup="dialog">
        ${profileAvatar(person.name, 'md', person.id)}
        <span class="row-main"><b>${person.name}</b><small>${person.workouts.join(' · ')}</small></span>${icons.chevron}</button>`)}
    </div>`;
}

export async function openDemoWorkoutSharing(preselect) {
  if (!demoSharingEnabled()) return;
  const viewer = demoViewer(), saved = demoSelection(), choices = available();
  if (!choices.length) return;
  function save(names, finish, sheet) {
    if (demoViewer() !== viewer) return finish();
    if (!write(selectionKey, names)) {
      sheet.querySelector('.form-status').textContent = 'Could not save your selection. Try again.';
      return;
    }
    finish(names);
  }
  let stop;
  const selected = await openSheet({
    title:'Share workouts', subtitle:'Choose what to include. Preview before sending.',
    className:'demo-share-picker', settleHistory:true,
    body:html`<div class="list">${choices.map(name => html`<label class="row">
      ${routineCover(name,state.workouts[name][0],state.settings)}
      <span class="row-main"><b>${name}</b><small>${workoutSummary(state.workouts[name])}</small></span>
      <span class="check"><input type="checkbox" name="workout" value="${name}"
        ${saved.includes(name) || preselect === name ? html`checked` : ''}><span aria-hidden="true">${icons.check}</span></span>
    </label>`)}</div>`,
    actions:[
      ...(saved.length ? [{label:'Clear selection', tone:'ghost', onClick:(finish,sheet) => save([],finish,sheet)}] : []),
      {label:'Preview', tone:'primary', onClick(finish,sheet) {
        const valid = new Set(available());
        const names = new FormData(sheet).getAll('workout').filter(name => valid.has(name));
        if (names.length) save(names,finish,sheet);
      }},
    ],
    onMount(sheet, close) {
      stop = listen('gym:account', () => { if (demoViewer() !== viewer) close(); });
      const next = sheet.querySelector('.sheet-actions .btn-primary');
      const sync = () => {
        const count = sheet.querySelectorAll('input:checked').length;
        next.disabled = !count;
        next.textContent = count ? `Preview (${count})` : 'Preview';
      };
      sheet.addEventListener('change', sync);
      sync();
    },
  }).finally(() => stop?.());
  if (!selected || viewer !== demoViewer()) return;
  refresh('plan');
  if (selected.length) await openDemoSharedPlan(viewer,'Workout preview',selected);
  else toast('Selection cleared.');
}

export function sharedRoutinesPanel() {
  reset();
  if (demoSharingEnabled()) return demoPlans();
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
            ${profileAvatar(label,'sm',person.user_id)}
            <span class="row-main"><b>${label}</b>${label !== person.username ? html`<small>@${person.username}</small>` : ''}</span>${icons.chevron}</button>`;
        })}</div>`
      : html`<p class="muted small">No shared plans yet.</p>`}`;
}

export function sharedThemesPanel() { reset(); if (!me()) return ''; return html`    <h2 class="section-title">Shared themes</h2>
    ${sharing.sharedThemes?.length ? html`<div class="card list">${sharing.sharedThemes.map(t => html`<div class="row"><div class="row-main"><b>${t.name}</b><small>${'@' + (t.username || t.owner?.username || 'friend') + (t.recipient_id == null ? ' · Everyone' : ' · Private')}</small></div>${html`<button type="button" class="btn btn-soft btn-sm" data-use-shared-theme="${t.id}">Use theme</button>`}${t.owner_id === me() || t.recipient_id === me() ? html`<button type="button" class="icon-btn" data-remove-shared-theme="${t.id}" aria-label="Remove shared theme ${t.name}">${icons.x}</button>` : ''}</div>`)}</div>` : html`<p class="muted small">${sharing.sharedThemes === null ? 'No shared themes available.' : 'No shared themes.'}</p>`}`; }
export function initSharing() {
  on(document, 'click', '[data-demo-share]', () => openDemoWorkoutSharing());
  on(document, 'click', '[data-demo-plan]', (_, button) => {
    if (!demoSharingEnabled()) return;
    const id = button.dataset.demoPlan;
    if (id === demoViewer()) return openDemoSharedPlan(id, 'Workout preview', demoSelection());
    const friend = demoSharedProfiles().find(person => person.id === id);
    if (friend) void openDemoSharedPlan(id, friend.name);
  });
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
    if (!item || !cleanAppearance(item.appearance)) return;
    const presets = cleanThemePresets(state.settings.themePresets), id = 'shared-' + item.id;
    if (presets.some(p => p.id === id) || presets.length < 20) state.settings.themePresets = [...presets.filter(p => p.id !== id), { id, name: item.name, appearance: item.appearance }];
    changeAppearance(item.appearance, refreshView);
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
