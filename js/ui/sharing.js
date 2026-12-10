import { html, raw, on, toast, busyAttr } from '../core/dom.js';
import { listen } from '../core/store.js';
import { cut } from '../core/text.js';
import { refresh, currentPage } from '../core/router.js';
import { account } from '../cloud/sync.js';
import * as social from '../cloud/social.js';
import { sharedThemes, removeSharedTheme } from '../cloud/themes.js';
import { state, createWorkout, saveSettings } from '../state.js';
import { capitalizedWorkoutName, workoutSummary, deepPlain, copyName } from '../domain/plan.js';
import { applyAppearance, cleanThemePresets } from '../domain/appearance.js';
import { applyTheme } from './theme.js';
import { icons } from './icons.js';
import { openSheet, confirmDialog } from './sheet.js';

const sharing = { shared: null, sharedThemes: null };
const pending = new Set();
const me = () => account.user?.id;

let owner = null, generation = 0, readyFor = null;
const loads = {};
function refreshView() { refresh('plan'); refresh('settings'); }
function reset() {
  if (owner === me()) return;
  owner = me(); generation++;
  sharing.shared = null; sharing.sharedThemes = null; sharingView = 'friends';
}
export function loadSharing(kind = 'themes') {
  reset();
  if (!me() || !account.ready) return Promise.resolve();
  const id = me(), revision = generation;
  if (loads[kind]?.revision === revision) return loads[kind].job;
  const job = (async () => {
    try {
      if (kind === 'workouts') {
        const r = await social.loadSharedWorkouts();
        if (me() === id && revision === generation) sharing.shared = r.error ? {error:r.error} : r.data;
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

let sharingView = 'friends';
function shareRows(items, mine) {
  return items.map(x => html`<div class="row" data-key="shared-${x.id}">
    <div class="row-main"><b>${x.title}</b><small>${workoutSummary(x.workout)}</small></div>
    ${mine ? html`<button type="button" class="btn btn-ghost btn-sm" data-unshare="${x.id}" aria-label="Stop sharing ${x.title}">Remove</button>`
      : html`<button type="button" class="btn btn-soft btn-sm" data-copy-profile-workout="${x.id}" aria-label="Copy ${x.title}">Copy</button>`}
  </div>`);
}
function sharedOwnerName(item) {
  return item.owner?.username || 'Friend';
}
export function sharedRoutinesPanel() {
  reset();
  if (!me()) return html`<p class="muted small">Sign in to see shared workouts.</p>`;
  const shared = sharing.shared;
  const people = new Map();
  if (Array.isArray(shared)) for (const item of shared) {
    if (item.mine) continue;
    const person = people.get(item.owner_id) || {name:sharedOwnerName(item),count:0};
    person.count++;
    people.set(item.owner_id,person);
  }
  return html`
    <div class="section-tabs app-section-tabs shared-workout-tabs" role="group" aria-label="Shared workout view">
      ${[['friends','Friends'],['mine','Mine']].map(([value,label])=>html`<button type="button" data-shared-view="${value}" data-key="shared-view-${value}" aria-pressed="${sharingView===value?'true':'false'}">${label}</button>`)}
    </div>
    ${sharingView === 'mine' ? html`<button type="button" class="btn btn-primary btn-block" data-manage-routine-sharing${busyAttr(pending.has('share-routines'))}>Share workouts</button>` : ''}
    ${!shared ? html`<p class="muted" role="status">Loading shared workouts…</p>`
      : shared.error ? html`<p class="notice error">${shared.error} <button type="button" class="link-btn inline" data-retry-sharing>Try again</button></p>`
      : sharingView === 'mine'
        ? shared.some(item=>item.mine) ? html`<div class="card list" data-key="shared-mine">${shareRows(shared.filter(item=>item.mine),true)}</div>`
          : html`<p class="muted small">You have no shared workouts.</p>`
        : people.size ? html`<div class="card list" data-key="shared-profiles">
            ${[...people.entries()].map(([id,person])=>html`<button type="button" class="row row-btn shared-profile-row" data-shared-profile="${id}" data-key="shared-person-${id}" aria-haspopup="dialog"${busyAttr(pending.has('profile:'+id))}>
              <span class="shared-profile-avatar" aria-hidden="true">${person.name.slice(0,2).toUpperCase()}</span>
              <span class="row-main"><b>${person.name}</b></span>${icons.chevron}</button>`)}
          </div>`
          : html`<p class="muted small">No workouts shared by friends yet.</p>`}
  `;
}

async function openSharedProfile(userId) {
  const accountId = me(), key = 'profile:'+userId;
  if (!accountId || !account.ready || pending.has(key) || !Array.isArray(sharing.shared)) return;
  const seed = sharing.shared.find(item=>item.owner_id===userId && !item.mine);
  if (!seed) return;
  pending.add(key); refreshView();
  try {
    const result = await social.loadSharedWorkouts(userId);
    if (me() !== accountId || !account.ready) return;
    if (result.error) { toast(result.error,{tone:'error'}); return; }
    const items = result.data.filter(item=>item.owner_id===userId && !item.mine);
    const chosen = await openSheet({
      title:sharedOwnerName(items[0] || seed), subtitle:'Shared workouts', className:'shared-profile-sheet',
      body:items.length ? html`<div class="card list">${shareRows(items,false)}</div>` : html`<p class="muted">No workouts shared right now.</p>`,
      onMount(sheet, close) {
        on(sheet,'click','[data-copy-profile-workout]',(_,button)=>close(button.dataset.copyProfileWorkout));
      },
    });
    const item = items.find(row=>row.id === chosen);
    if (!item || me() !== accountId || !account.ready) return;
    const label = capitalizedWorkoutName(cut(item.title,40)) || 'Workout';
    const name = Object.hasOwn(state.workouts,label) ? copyName(label,state.workouts) : label;
    createWorkout(name,deepPlain(item.workout));
    toast(name+' copied to My workouts.');
  } catch (error) {
    if (me() === accountId) toast(error.message,{tone:'error'});
  } finally { pending.delete(key); refreshView(); }
}

export function sharedThemesPanel() { reset(); if (!me()) return ''; return html`    <h2 class="section-title">Shared themes</h2>
    ${sharing.sharedThemes?.length ? html`<div class="card list">${sharing.sharedThemes.map(t => html`<div class="row"><div class="row-main"><b>${t.name}</b><small>${'@' + (t.username || t.owner?.username || 'friend') + (t.recipient_id == null ? ' · Everyone' : ' · Private')}</small></div>${html`<button type="button" class="btn btn-soft btn-sm" data-use-shared-theme="${t.id}">Use theme</button>`}${t.owner_id === me() || t.recipient_id === me() ? html`<button type="button" class="icon-btn" data-remove-shared-theme="${t.id}" aria-label="Remove shared theme ${t.name}">${icons.x}</button>` : ''}</div>`)}</div>` : html`<p class="muted small">${sharing.sharedThemes === null ? 'No shared themes available.' : 'No shared themes.'}</p>`}`; }
export function initSharing() {
  on(document, 'click', '[data-manage-routine-sharing]', async () => {
    if (pending.has('share-routines')) return;
    const uid = me(), workouts = structuredClone(state.workouts), names = Object.keys(workouts);
    if (!names.length) { toast('Create a routine first.'); return; }
    pending.add('share-routines'); refreshView();
    try {
      const result = await social.loadSharedWorkouts(uid);
      if (me() !== uid) return;
      if (result.error) throw new Error(result.error);
      const mine = result.data.filter(item => item.mine);
      const selected = await openSheet({ title: 'Share routines with friends',
        body: html`<label class="routine-share-option"><input type="checkbox" data-share-all><b>All routines</b></label><div class="list">${names.map(name => html`<label class="routine-share-option"><input type="checkbox" data-share-routine="${name}"${mine.some(item => item.title === name) ? raw(' checked') : ''}><span><b>${name}</b><small>${workoutSummary(workouts[name])}</small></span></label>`)}</div>`,
        actions: [{ label: 'Save sharing', tone: 'primary', onClick: (finish, sheet) => finish([...sheet.querySelectorAll('[data-share-routine]:checked')].map(input => input.dataset.shareRoutine)) }, { label: 'Cancel', value: null, tone: 'ghost' }],
        onMount: sheet => {
          const all = sheet.querySelector('[data-share-all]'), inputs = [...sheet.querySelectorAll('[data-share-routine]')];
          const update = () => { all.checked = inputs.every(input => input.checked); all.indeterminate = !all.checked && inputs.some(input => input.checked); };
          all.onchange = () => { inputs.forEach(input => { input.checked = all.checked; }); update(); };
          inputs.forEach(input => { input.onchange = update; }); update();
        },
      });
      if (selected === null || me() !== uid) return;
      await social.setRoutineSharing(selected, workouts, uid);
      if (me() === uid) { await loadSharing('workouts'); toast('Sharing updated.'); }
    } catch (error) { if (me() === uid) { toast(error.message, { tone: 'error' }); loadSharing('workouts'); } }
    finally { pending.delete('share-routines'); refreshView(); }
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
  on(document,'click','[data-shared-view]',(_,button)=>{
    sharingView = button.dataset.sharedView;
    refreshView();
  });
  on(document,'click','[data-shared-profile]',(_,button)=>openSharedProfile(button.dataset.sharedProfile));
  on(document, 'click', '[data-unshare]', async (e, b) => {
    if (!(await confirmDialog('Friends can no longer copy it. Copies they already made stay with them.', { title: 'Stop sharing this routine?', ok: 'Stop sharing', danger: true }))) return;
    if (await act(b.dataset.unshare, () => social.deleteSharedWorkout(b.dataset.unshare), 'No longer shared.')) loadSharing('workouts');
  });

  on(document, 'click', '[data-retry-sharing]', () => loadSharing('workouts'));
  listen('gym:account', () => {
    reset();
    const next = account.ready ? me() : null;
    if (next && readyFor !== next) {
      if (currentPage() === 'settings') loadSharing('themes');
      else if (currentPage() === 'plan' && document.querySelector('#plan-pane-shared:not([hidden])')) loadSharing('workouts');
    }
    readyFor = next;
  });
}
