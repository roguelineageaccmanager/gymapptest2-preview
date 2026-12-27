import { friendMealsMarkup, connectFriendMeals } from './friend-meals.js';
import { inviteToGymDate } from './gym-dates.js';
import { segTabs } from './seg-tabs.js';
import { capitalizedWorkoutName, copyName, deepPlain, displaySets, emptySchedule, sanitizeWorkout, sanitizeWorkoutName, workoutBadge } from '../domain/plan.js';
import { CATALOG, categoryLabel } from '../domain/catalog.js';
import { icons } from './icons.js';
import { roleBadge } from '../cloud/roles.js';
import { supabase } from '../cloud/client.js';
import { activityFor, activityLabel, refreshPresence } from '../cloud/activity.js';
import {attachmentLabel, gripLabel} from '../domain/attachments.js';
import {exerciseDisplayName, workoutExerciseTitle} from '../domain/exercises.js';
import {rankSetupKey} from '../domain/ranks.js';
import {announcementAdmin,loadAnnouncementRole} from '../cloud/announcements.js';
import {sharedRankSnapshot,sharedRankStats} from '../domain/shared-ranks.js';
import {bodygraphPanel,openStrengthLift,liftRankHeading,rankBadge,paintStrength,revealMuscleCard} from './strength.js';
import { rankText } from '../domain/ranks.js';
import { toast, html, render } from '../core/dom.js';
import { listen } from '../core/store.js';
import { fmtClock, fmtShort } from '../core/dates.js';
import { account } from '../cloud/sync.js';
import { demoViewer, demoCrew, demoProfileData } from '../cloud/demo-social.js';
import { loadMemberProfile, loadProfileBanners } from '../cloud/profile-banners.js';
import { loadProfilePictures } from '../cloud/profile-pictures.js';
import { addPlanRoutines, state, streaks, currentStrengthStats } from '../state.js';
import { leaderboardStats } from '../domain/logs.js';
import { openSheet } from './sheet.js';
import { friendCalendar } from './calendar.js';
import { bannerMarkup, paintProfileBanners, presenceAvatar } from './profile-banner.js';

const number = (value, unit = '') => value == null || !Number.isFinite(Number(value)) ? '—' : Number(value).toLocaleString() + unit;
function duration(value) {
  if (value == null || !Number.isFinite(Number(value))) return '—';
  const minutes = Math.floor(Number(value) / 60), hours = Math.floor(minutes / 60);
  return hours ? hours + ' h ' + minutes % 60 + ' min' : minutes + ' min';
}
function ownSummary(id) {
  const st = streaks(), weight = state.weights.at(-1);
  const strength=currentStrengthStats();
  return { user_id: id, username: account.profile?.username || 'you', ...leaderboardStats(state.logs),rank_score:strength.overall?.score??null,rank_details:sharedRankSnapshot(strength),
    current_streak: st.current, best_streak: st.best, weight_kg: weight?.weight, weight_date: weight?.date,
    admin:announcementAdmin(),routines: Object.keys(state.workouts).length, exercises: Object.values(state.workouts).reduce((n, list) => n + list.length, 0) };
}
function profileIdentity(row) {
  const status = activityLabel(activityFor(row.user_id));
  return html`${bannerMarkup(row.user_id, 'profile-hero-banner')}
    <div class="profile-identity">${presenceAvatar(row.username, 'lg', row.user_id, status)}<h3>${row.username}${roleBadge(row.user_id)||(row.admin?html`<span class="role-badge is-admin">Admin</span>`:'')}</h3></div>`;
}

function profileStats(row, strengthScore) {
  const completed = row.sets_count ?? row.rank_details?.sets_count;
  const cells = [
    ['Workouts', number(row.workouts_count)], ['Completed sets', Number.isSafeInteger(completed) && completed >= 0 ? number(completed) : '—'],
    ['Training time', duration(row.total_seconds)],
    ['Strength rank', strengthScore == null ? 'Unranked' : html`<span class="rank-label">${rankText(strengthScore)}</span>`], ['Current streak', number(row.current_streak, ' days')],
    ['Best streak', number(row.best_streak, ' days')], ['Latest weight', number(row.weight_kg, ' kg')],
    ['Exercises', number(row.exercises)], ['Routines', number(row.routines)],
  ];
  return html`<dl class="profile-stats">${cells.map(([label, value]) => html`<div><dt>${label}</dt><dd>${value}</dd>${label === 'Latest weight' && /^\d{4}-\d{2}-\d{2}$/.test(row.weight_date || '') ? html`<small class="muted">${fmtShort(row.weight_date)}</small>` : ''}</div>`)}</dl>`;
}

const currentViewer = () => account.user?.id || demoViewer();

export async function openDemoProfile(userId, removeFriend) {
  const viewer = demoViewer();
  if (!viewer) return;
  const member = demoCrew().leaderboard.find(item => item.user_id === userId);
  const data = member && demoProfileData(member);
  if (!data) { toast('This profile is no longer available.'); return; }
  const { row, split, readMonth, readMeals } = data;
  const own = userId === viewer;
  const ranks = sharedRankStats(row.rank_details);
  const isCurrent = () => viewer === demoViewer();
  const calendar = friendCalendar(userId, viewer, { isCurrent, readMonth: own ? undefined : readMonth || (() => ({})) });
  calendar.ranks(row.rank_details);
  let stop;
  const action = await openSheet({
    title: own ? 'Your demo profile' : 'Demo profile', className: 'member-profile-sheet',
    body: profileBody(row, ranks, split, calendar.markup(split)),
    actions: removeFriend ? [
      { label: 'Remove friend', tone: 'ghost', value: 'remove' },
      { label: 'Invite to gym date', tone: 'primary', value: 'invite' },
    ] : [],
    onMount(sheet, close) {
      const body = sheet.querySelector('.sheet-body');
      stop = listen('gym:account', () => { if (!isCurrent()) close(); });
      calendar.connect(body.querySelector('[data-profile-calendar]'));
      connectFriendMeals(body, readMeals || (() => []));
      connectSplit(body, () => split, viewer, !own, sheet);
      connectProfileRanks(body, viewer, () => ranks);
      paintProfileBanners(body);
      paintStrength(body, {animate:false});
    },
  }).finally(() => { calendar.close(); stop?.(); });
  if (!isCurrent()) return;
  if (action === 'remove') removeFriend();
  if (action === 'invite') inviteToGymDate(userId);
}

function connectProfileRanks(body, viewer, getRanks, onOpen) {
  body.addEventListener('click', event => {
    if (currentViewer() !== viewer) return;
    const muscle = event.target.closest('[data-muscle]');
    if (muscle) revealMuscleCard(body, muscle.dataset.muscle, 'nearest');
    const button = event.target.closest('[data-strength-lift]');
    if (!button) return;
    const lift = getRanks()?.exercises.find(e => rankSetupKey(e) === button.dataset.strengthKey);
    if (lift) openSharedCalculation(lift, viewer, close => onOpen?.(close, rankSetupKey(lift)));
  });
  body.addEventListener('keydown', event => {
    const muscle = event.target.closest('[data-muscle]');
    if (muscle && ['Enter',' '].includes(event.key)) {
      event.preventDefault();
      muscle.dispatchEvent(new MouseEvent('click', { bubbles:true }));
    }
  });
}

function profileBody(row, ranks, split, calendar) {
  const strengthScore = ranks ? ranks.overall?.score : row.rank_score;
  return html`<div class="member-profile">
    <div data-profile-identity>${profileIdentity(row)}</div>
    ${row.workouts_count == null && !ranks && !row.rank_details_failed ? html`<p class="muted small profile-sharing-note">Scores not shared.</p>` : ''}
    ${profileTabs(row.user_id, html`${ranks ? html`<section class="profile-shared-ranks" aria-label="Shared strength ranks">
      ${ranks.overall ? html`<div class="profile-overall-rank" data-rank-color="${ranks.overall.color}">${rankBadge(ranks.overall)}<b>${rankText(ranks.overall.score)}</b></div>` : html`<p class="muted small">No qualifying ranked sets yet.</p>`}
      <div class="profile-rank-graph">${bodygraphPanel(ranks,{groupSetups:false})}</div>
    </section>` : row.rank_details_failed ? html`<p class="muted small">Could not load the body graph. <button type="button" class="link-btn inline" data-retry-profile>Try again</button></p>`
      : row.workouts_count != null ? html`<p class="muted small">No shared body graph yet. It appears after your friend syncs from an updated app.</p>` : ''}
    ${calendar}
    ${profileStats(row, strengthScore)}
    ${split?.length ? splitPanel(split, row.user_id !== currentViewer()) : ''}`)}
  </div>`;
}

function profileTabs(userId, stats) {
  const tabs = [{ label: 'Stats', body: stats }];
  // Everyone's meals show on their profile, your own included (owner's request, 7 Dec 2026).
  tabs.push({ label: 'Meals', body: friendMealsMarkup(userId) });
  return tabs.length > 1 ? segTabs('profile:' + userId, tabs) : stats;
}

const weekdays = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function sharedRoutines(rows) {
  return (Array.isArray(rows) ? deepPlain(rows) : []).map(row => ({
    name: sanitizeWorkoutName(row.workout_name),
    days: (row.weekdays || []).filter(i => Number.isInteger(i) && i >= 0 && i < 7),
    exercises: sanitizeWorkout((row.exercises || []).map(e => ({
      ...e, cat: e.cat || CATALOG.find(entry => entry.name === e.name)?.cat
    })))
  })).filter(r => r.name);
}

function splitPanel(split, canCopy) {
  return html`<section class="profile-workouts"><div class="shared-routines-heading"><h3>Workout split</h3>
    ${canCopy ? html`<button type="button" class="btn btn-soft btn-sm" data-copy-split>${icons.copy} Copy split</button>` : ''}</div>
    <div class="routine-list">${split.map((r, index) => html`<button type="button" class="routine" data-routine-preview="${index}" aria-haspopup="dialog">
      <span class="routine-mark" aria-hidden="true">${workoutBadge(r.name)}</span>
      <span class="row-main"><b>${r.name}</b><small>${r.days.map(i => weekdays[i]).join(', ') || 'Unscheduled'} · ${r.exercises.length} ${r.exercises.length === 1 ? 'exercise' : 'exercises'}</small></span>
      <span class="chev">${icons.chevron}</span></button>`)}</div></section>`;
}

async function openRoutinePreview(routine, viewer, canCopy) {
  let stop;
  const copy = await openSheet({
    title: routine.name,
    subtitle: 'Workout preview',
    className: 'shared-workout-preview',
    body: routine.exercises.length ? html`${routine.exercises.map(e => {
      const count = displaySets(e);
      const attachment = e.attachment && e.attachment !== 'none' ? attachmentLabel(e) : '';
      return html`<article class="ex-card">
        <div class="ex-title"><p class="ex-cat">${categoryLabel(e.cat)}${e.rest ? ' · ' + fmtClock(e.rest) + ' rest' : ''}</p>
        <h3>${workoutExerciseTitle(e.name, e.unilateral)}</h3>
        <p class="ex-meta">${[count + (count === 1 ? ' set' : ' sets') + (e.unilateral ? ' per side' : ''), e.target, attachment, gripLabel(e)].filter(Boolean).join(' · ')}</p></div>
        ${e.note ? html`<p class="ex-note">${e.note}</p>` : ''}
      </article>`;
    })}` : html`<p class="muted">No exercises yet.</p>`,
    actions: canCopy ? [{label:'Copy workout', tone:'primary', value:true}] : [],
    onMount(sheet, close) { stop = listen('gym:account', () => { if (currentViewer() !== viewer) close(); }); },
  }).finally(() => stop?.());
  if (!copy || currentViewer() !== viewer) return;
  const label = capitalizedWorkoutName(routine.name);
  const name = Object.hasOwn(state.workouts,label) ? copyName(label,state.workouts) : label;
  addPlanRoutines([{name, exercises:structuredClone(routine.exercises)}]);
  toast(name + ' copied to My workouts.');
}

function connectSplit(root, getSplit, viewer, canCopy, sheet) {
  root.addEventListener('click', event => {
    if (currentViewer() !== viewer) return;
    const split = getSplit();
    const button = event.target.closest('[data-routine-preview]');
    const routine = button && split[Number(button.dataset.routinePreview)];
    if (routine) void openRoutinePreview(routine, viewer, canCopy);
    if (canCopy && split.length && event.target.closest('[data-copy-split]')) void copySplit(split, viewer, sheet);
  });
}

export async function openSharedWorkoutPlan(member, label) {
  const viewer = account.user?.id;
  if (!viewer || !account.ready) return;
  let stop;
  await openSheet({ title:label, subtitle:'Shared workouts', className:'shared-profile-sheet',
    body:html`<p class="muted" role="status">Loading workouts…</p>`,
    onMount(sheet, close) {
      const body = sheet.querySelector('.sheet-body');
      let split = [];
      stop = listen('gym:account', () => { if (account.user?.id !== viewer) close(); });
      connectSplit(body, () => split, viewer, true, sheet);
      void (async () => {
        try {
          const result = await supabase.rpc('shared_workout_plan', {member});
          if (!sheet.isConnected || account.user?.id !== viewer) return;
          if (result.error) throw result.error;
          split = sharedRoutines(result.data);
          render(body, split.length ? splitPanel(split, true) : html`<p class="muted">This plan is no longer shared.</p>`);
        } catch {
          if (sheet.isConnected && account.user?.id === viewer) render(body, html`<p class="notice error">Could not load this plan. Reopen it to try again.</p>`);
        }
      })();
    },
  }).finally(() => stop?.());
}

async function copySplit(split, viewer, profile) {
  const choice = await openSheet({
    title: 'Copy split to Plan',
    body: html`<p>Your existing routines stay in Plan. Copies with the same name get a number.</p>
      <label class="check-row"><span class="check"><input type="checkbox" data-copy-schedule><span aria-hidden="true">${icons.check}</span></span>Replace my weekly schedule with this split</label>`,
    actions: [{label: 'Copy to Plan', tone: 'primary', onClick: (finish, sheet) => finish({schedule: sheet.querySelector('[data-copy-schedule]').checked})},
      {label: 'Cancel', tone: 'ghost'}]
  });
  if (!choice || viewer !== currentViewer() || !profile.isConnected) return;
  const names = new Set(Object.keys(state.workouts));
  const schedule = choice.schedule ? emptySchedule() : null;
  const routines = split.map(r => {
    const baseName = capitalizedWorkoutName(r.name);
    let name = baseName;
    for (let n = 2; names.has(name); n++) {
      const suffix = ' (' + n + ')';
      name = Array.from(baseName).slice(0, 200 - suffix.length).join('') + suffix;
    }
    names.add(name);
    if (schedule) for (const day of r.days) schedule[day] = name;
    return {name, exercises: structuredClone(r.exercises)};
  });
  addPlanRoutines(routines, schedule);
  toast('Split copied to Plan.');
}

// friendAction: for someone who isn't a friend, { label, run } (Add friend / Accept request / Request sent).
export async function openMemberProfile(userId, { removeFriend, friendAction } = {}) {
  const viewer = account.user?.id;
  if (!viewer || !account.ready || !/^[0-9a-f-]{36}$/i.test(userId)) return;
  const removers = [];
  const calendar = friendCalendar(userId, viewer);
  let splitToCopy = [];
  let loading = false;
  let dismissed = false;
  let queued = false;
  let displayedRanks=null,closeCalculation=null,openLiftName=null;
  try {
    await openSheet({ title: 'Profile', className: 'member-profile-sheet', body: html`<p class="muted">Loading profile…</p>`,
      actions: removeFriend ? [{ label: 'Remove friend', tone: 'ghost', onClick: close => {
        if (account.user?.id !== viewer) { close(); return; }
        close(); removeFriend();
      } }, { label: 'Invite to gym date', tone: 'primary', onClick: close => {
        close(); if (account.user?.id === viewer) setTimeout(() => inviteToGymDate(userId), 250);
      } }] : friendAction ? [{ label: friendAction.label, tone: friendAction.tone || 'primary', onClick: async (close, sheet, button) => {
        if (account.user?.id !== viewer || !friendAction.run) { close(); return; }
        button.disabled = true;
        const ok = await friendAction.run();
        if (!sheet.isConnected) return;
        if (ok && friendAction.done) { button.textContent = friendAction.done; } else button.disabled = false;
      } }] : [],
      onMount: (sheet, close) => {
        const body = sheet.querySelector('.sheet-body');
        let currentRow = null, lastContent = '';
        const active = () => !dismissed && sheet.isConnected && account.user?.id === viewer;
        const refreshIdentity = () => {
          if (!active() || !currentRow) return;
          const identity = body.querySelector('[data-profile-identity]');
          render(identity, profileIdentity(currentRow));
          if (identity) paintProfileBanners(identity);
        };
        async function refresh() {
          if (dismissed || !sheet.isConnected) return;
          if (loading) { queued = true; return; }
          if (account.user?.id !== viewer) { close(); return; }
          loading = true;
          try {
            const summary = userId === viewer
              ? loadAnnouncementRole().catch(()=>false).then(() => active() ? ownSummary(viewer) : null)
              : loadMemberProfile(userId);
            const [row, split] = await Promise.all([
              summary,
              Promise.resolve(supabase.rpc('member_workout_split', {member:userId})).catch(() => ({})),
            ]);
            if (!active()) return;
            splitToCopy = row ? sharedRoutines(split.data) : [];
            currentRow = row;
            const content = JSON.stringify([row, splitToCopy]);
            if (content === lastContent) return;
            lastContent = content;
            displayedRanks = sharedRankStats(row?.rank_details);
            calendar?.ranks(row?.rank_details);
            render(body, row ? profileBody(row, displayedRanks, splitToCopy, calendar?.markup(splitToCopy) || '') : html`<p class="muted">This profile is no longer available.</p>`);
            if(!displayedRanks?.exercises.some(e=>rankSetupKey(e)===openLiftName))closeCalculation?.();
            calendar?.connect(body.querySelector('[data-profile-calendar]'));
            connectFriendMeals(body);
            paintProfileBanners(body);paintStrength(body, {animate:false});
          } catch (error) {
            if (active()) {
              currentRow = null;
              lastContent = '';
              closeCalculation?.();
              render(body, html`<p class="notice error">${error.message}</p><button type="button" class="btn btn-soft" data-retry-profile>Try again</button>`);
            }
          } finally {
            loading = false;
            if (queued && !dismissed) { queued = false; refresh(); }
          }
        }
        connectSplit(body, () => splitToCopy, viewer, userId !== viewer, sheet);
        connectProfileRanks(body, viewer, () => displayedRanks, (close, key) => {
          closeCalculation = close;
          openLiftName = key;
        });
        body.addEventListener('click', event => {
          if (event.target.closest('[data-retry-profile]')) refresh();
        });
        removers.push(listen('gym:account', () => { if (account.user?.id !== viewer) close(); }));
        removers.push(listen('gym:crew-updated', refresh));
        refresh();
        void loadProfilePictures([userId]).then(refreshIdentity);
        void loadProfileBanners([userId]).then(refreshIdentity);
        refreshPresence();
      },
    });
  } finally { dismissed = true; calendar?.close(); removers.forEach(remove => remove()); }
}

function openSharedCalculation(lift,viewer,onOpen){
 if (lift.rankSession?.length) return openStrengthLift(lift,{shared:true,onOpen});
 const {rank,bestSet:s}=lift;

 let off;
 return openSheet({title:exerciseDisplayName(lift.name)+(lift.attachment?' · '+attachmentLabel(lift):''),className:'strength-detail shared-rank-calculation',body:html`
  ${liftRankHeading(lift)}
  <p class="rank-next">${rank.next ? rank.lpToNext + ' LP to ' + rank.next.name : 'Highest tier reached'}</p>
  <h3 class="section-title">Workout used for rank · ${fmtShort(s.date)}</h3>
  <ol class="strength-history"><li><span>${s.paired ? 'Both sides' : 'Scoring set'}</span><b>${s.w} ${rank.unit} × ${s.r}</b></li></ol>
`,actions:[{label:'Done',value:true}],onMount:(sheet,close)=>{onOpen?.(close);paintStrength(sheet);off=listen('gym:account',()=>{if(currentViewer()!==viewer)close();});}}).finally(()=>off?.());
}
