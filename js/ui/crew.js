import { activityFor, activityLabel, initPresence, refreshPresence } from '../cloud/activity.js';
import { streakBadge } from './streak.js';
import { rankText, rankFromScore } from '../domain/ranks.js';
import { rankBadge, paintStrength } from './strength.js';
import { nextPlannedWorkout } from '../domain/plan.js';
import { exerciseBest } from '../domain/exercises.js';
// Friends tab: announcements, friends and the leaderboard. All server traffic runs in
// the background; results patch the page in place (render() keeps focus).
import { $, html, render, on, toast, toastLater, busyAttr, reducedMotion } from '../core/dom.js';
import { listen, emit, previewDemoProfile } from '../core/store.js';
import { ymd } from '../core/dates.js';
import { refresh, currentPage, switchSectionTab, go, pushLayer } from '../core/router.js';
import { state } from '../state.js';
import { supabase, cloudConfigured } from '../cloud/client.js';
import { account } from '../cloud/sync.js';
import { loadProfilePictures } from '../cloud/profile-pictures.js';
import { loadProfileBanners } from '../cloud/profile-banners.js';
import { memberStatus, paintProfileBanners, profileAvatar, presenceAvatar } from './profile-banner.js';
import { openMemberProfile } from './profile.js';
import { gymDatesPanel, gymDatesTeaser, initGymDates, refreshGymDates, openInvites } from './gym-dates.js';
import { announcementsPanel, initAnnouncements, refreshAnnouncements, paintAnnouncementDots, unreadAnnouncements } from './announcements.js';
import * as social from '../cloud/social.js';
import { openSheet } from './sheet.js';
import { icons } from './icons.js';
import { roleBadge } from '../cloud/roles.js';

const REFRESH_MS = 30000;

const crew = {
  tab: 'ranking',
  leaderboardBoard: 'rank',
  friendships: null,
  nextWorkouts: [],
  leaderboard: null,
  shared: null,
  sharedThemes: null,
  error: '',
  loadedFor: null,
};

const me = () => account.user && account.user.id;
let announcementReturn = 'ranking';
let closeAnnouncementLayer = null;
const pending = new Set(); // keys of actions in flight, to block double taps

// ---------- data ----------
let loading = null;
let loadingFor = null;
let queued = null; // { promise, resolve } of the load that runs after the current one
let leaderboardRequest = null;
let leaderboardOwner = null;
let retrying = false; // a "Try again" the user pressed is running
/**
 * Reloads friends and next-workout summaries. A call while a load runs queues one more, so
 * writes are never shown stale; it resolves when that newer load is done.
 */
function refreshCrew() {
  if (!account.user || !account.ready) return Promise.resolve();
  if (loading) {
    if (!queued) { let resolve; const promise = new Promise((r) => { resolve = r; }); queued = { promise, resolve }; }
    return queued.promise;
  }
  const forUser = me();
  loadingFor = forUser;
  loading = (async () => {
    const includeNextWorkouts = currentPage() === 'crew' || crew.loadedFor !== forUser;
    const [f, next] = await Promise.all([
      social.loadFriendships(),

      includeNextWorkouts ? Promise.resolve(supabase.rpc('friend_next_workouts', { from_day: ymd() })).catch(() => ({ data: [] })) : null,
    ]);
    if (me() !== forUser) return; // signed out or switched account meanwhile
    crew.error = f.error && !f.missing ? f.error : '';
    if (!f.error) {
      const known = new Set(crew.friendships?.incoming.map(request => request.id));
      const incoming = f.data.incoming.filter(request => !known.has(request.id));
      const test = crew.friendships?.incoming.find(r => r.id === 'preview-request'); // preview test tools
      crew.friendships = f.data;
      if (test && !f.data.incoming.some(r => r.id === test.id)) f.data.incoming.unshift(test);
      if (incoming.length) requestNotice(incoming.length === 1 ? 'Friend request from @' + incoming[0].username
        : incoming.length + ' new friend requests', incoming);
    }
    if (next) crew.nextWorkouts = next.error ? [] : next.data || [];
    loadProfilePictures((crew.friendships?.friends || []).map(f=>f.userId));
    loadProfileBanners((crew.friendships?.friends || []).map(f => f.userId));
    crew.loadedFor = forUser;
    updateBadge();
    emit('gym:crew-updated');
    if (currentPage() === 'crew') renderCrew();
  })().finally(() => {
    loading = loadingFor = null;
    if (queued) { const q = queued; queued = null; refreshCrew().then(q.resolve, q.resolve); }
  });
  return loading;
}

function loadLeaderboard() {
  const owner = me();
  if (!owner || !account.ready) return;
  if (leaderboardRequest?.owner === owner) return leaderboardRequest.promise;
  const request = { owner };
  leaderboardRequest = request;
  request.promise = (async () => {
    const r = await social.loadLeaderboard(crew.friendships?.friends || [])
      .catch(() => ({ error: 'Could not load the leaderboard.' }));
    if (leaderboardRequest !== request || me() !== owner) return;
    leaderboardOwner = owner;
    crew.leaderboard = r.error ? { error: r.error } : r.data;
    if (currentPage() === 'crew' && crew.tab === 'ranking') renderCrew();
    if (!r.error) {
      const ids = r.data.filter(row=>!row.globalOnly).map(row => row.user_id);
      loadProfilePictures(ids);
      loadProfileBanners(ids);
    }
  })().finally(() => {
    if (leaderboardRequest === request) leaderboardRequest = null;
  });
  return request.promise;
}

async function loadTabData() {
  if (!me()) return;
  if (crew.tab === 'ranking') await loadLeaderboard();
  if (crew.tab === 'announcements') await refreshAnnouncements();
  if (crew.tab === 'dates') await refreshGymDates();
}

function clearCrew() {
  closeCrewAnnouncements(false,true);
  leaderboardRequest = null;
  leaderboardOwner = null;
  Object.assign(crew, { tab: 'ranking', friendships: null, nextWorkouts: [], leaderboard: null, shared: null, sharedThemes: null, error: '', loadedFor: null });
  updateBadge();
}

function requestNotice(message, requests) {
  const owner = me();
  toast(message, {action:{label:'See', shortcut:false, onClick(){
    if (owner !== me() || !crew.friendships?.incoming.some(r => requests.some(item => item.id === r.id))) return;
    closeCrewAnnouncements(false,true);
    crew.tab = 'friends';
    if (currentPage() === 'crew') renderCrew(); else go('crew');
    const heading = document.querySelector('#page-crew [data-key=req-title]');
    if (heading) { heading.tabIndex = -1; heading.focus(); heading.scrollIntoView({block:'center'}); }
  }}});
}

/** Preview test tools only: shows a pretend friend request (nothing is sent). */
export function previewFriendRequest() {
  crew.friendships ||= { incoming: [], outgoing: [], friends: [] };
  if (!crew.friendships.incoming.some(r => r.id === 'preview-request')) crew.friendships.incoming.unshift({ id: 'preview-request', username: 'alex', userId: '' });
  updateBadge();
  requestNotice('Friend request from @alex', [{id:'preview-request'}]);
  return !!account.user;
}

function updateBadge() {
  const n=(crew.friendships?.incoming.length||0)+openInvites(),badge=document.querySelector('.nav-btn[data-page="crew"] .badge');
  // A dot like Plan's; the count is in the button's label for screen readers.
  if(badge){badge.textContent='';badge.hidden=!n;}
  document.querySelector('.nav-btn[data-page="crew"]')?.setAttribute('aria-label',n?`Friends, ${n} new friend request${n===1?'':'s'}`:'Friends');
}

// ---------- rendering ----------
/** Friends ordered like the leaderboard: highest strength score first, unranked last by name. */
function byRank(friends) {
  const score = x => (Array.isArray(crew.leaderboard) && crew.leaderboard.find(row => row.user_id === x.userId))?.rank_score ?? -1;
  return [...friends].sort((a, b) => score(b) - score(a) || String(a.username).localeCompare(String(b.username)));
}
/** Small green check after the name when the person saved a workout today. */
const trainedMark = row => row?.last_workout_on === ymd() ? html`<span class="trained-today" title="Trained today"><span class="sr-only">, trained today</span></span>` : '';
const SECTIONS = [['ranking', 'Leaderboard'], ['friends', 'Friends'], ['dates', 'Gym dates'], ['announcements', 'Announcements']];

function crewPanel(tab) {
  const content = tab === 'dates' ? gymDatesPanel() : tab === 'announcements' ? announcementsPanel() : tab === 'friends' ? friendsPanel() : rankingPanel();
  return html`<div data-key="panel-${tab}">${content}</div>`;
}

function renderIntermediateCrew(button) {
  const panel = document.createElement('div');
  render(panel, crewPanel(button.dataset.crewTab));
  paintProfileBanners(panel);
  paintStrength(panel, {animate:false});
  return panel;
}

export function renderCrew() {
  const page = $('page-crew');
  page.classList.remove('chat-view');
  const unread = account.user && unreadAnnouncements();
  // Signed in: add a friend and announcements sit in the header instead of taking a tab.
  const extra = (view) => view === 'crew' ? html`<button type="button" class="icon-btn crew-bell" id="crew-tab-announcements" data-crew-tab="announcements" aria-pressed="${crew.tab === 'announcements' ? 'true' : 'false'}" aria-label="Announcements${unread ? ', new posts' : ''}">${icons.announcement}${unread ? html`<span class="ann-dot" aria-hidden="true"></span>` : ''}</button>` : '';
  const head = (view) => html`<header class="top" data-view="${view}"><h1>Friends</h1>
    <div class="top-actions">${extra(view)}${streakBadge()}<button type="button" class="icon-btn" data-open-settings aria-label="Settings">${icons.settings}</button></div></header>`;
  if (!cloudConfigured()) {
    render(page, html`${head('none')}${previewDemoProfile
      ? html`<div class="card empty"><h2>Try Friends with two preview accounts</h2><p>Sign in with a different preview account on each phone to test requests, profiles and Gym dates.</p>
        <a class="btn btn-primary" href="phone.html?phones=2" target="_blank" rel="noopener">Open two phones</a></div>`
      : html`<div class="card empty"><h2>Accounts are not available</h2><p>This version of the app was built without accounts, so sign in to use Friends.</p></div>`}`);
    return;
  }
  if (!account.user) {
    render(page, html`${head('signed-out')}
      <div class="card hero-card crew-intro">
        <span class="big-icon">${icons.users}</span>
        <h2>Better with friends</h2>
        <p>Compare lifts and share your progress.</p>
        <button type="button" class="btn btn-primary" data-open-settings>Get started</button>
      </div>`);
    return;
  }
  if (crew.tab === 'announcements') {
    render(page, html`<header class="top editor-top" data-view="announcements">
      <button type="button" class="icon-btn" data-back-announcements aria-label="Back to Friends">${icons.back}</button>
      <h1 class="h1-sm" tabindex="-1">Announcements</h1>
    </header>${announcementsPanel()}`);
    paintProfileBanners(page);
    return;
  }
  if (crew.loadedFor !== me() && !loading) refreshCrew();
  const incoming = crew.friendships?.incoming.length || 0;
  render(page, html`${head('crew')}
    <div class="segmented app-section-tabs" role="tablist" aria-label="Friends sections">
      ${SECTIONS.filter(([id]) => id !== 'announcements').map(([id, label]) => html`<button type="button" role="tab" id="crew-tab-${id}" aria-controls="crew-panel" aria-selected="${crew.tab === id ? 'true' : 'false'}" tabindex="${crew.tab === id ? '0' : '-1'}" data-crew-tab="${id}">${label}${id === 'friends' && incoming ? html`<span class="dot-badge" aria-hidden="true">${incoming}</span><span class="sr-only">, ${incoming} new</span>` : ''}${id === 'dates' && openInvites() ? html`<span class="dot-badge" aria-hidden="true">${openInvites()}</span><span class="sr-only">, ${openInvites()} new</span>` : ''}</button>`)}
    </div>
    ${crew.error || retrying ? html`<div class="notice error" data-key="crew-error"><span>${crew.error || 'Loading…'}</span> <button type="button" class="link-btn inline" data-retry${busyAttr(retrying)}>${retrying ? 'Trying…' : 'Try again'}</button></div>` : ''}
    <div id="crew-panel" data-key="crew-${crew.tab}" role="tabpanel" aria-labelledby="crew-tab-${crew.tab}">
      ${crewPanel(crew.tab)}
    </div>`);
  paintProfileBanners(page);
  paintStrength(page);
}

function loadingCard(text) {
  return crew.error ? '' : html`<div class="card skeleton" aria-busy="true"><p>${text}</p></div>`;
}


function friendsPanel() {
  const f = crew.friendships;
  if (!f) return loadingCard('Loading friends…');
  return html`
    <form class="card add-friend" id="addFriendForm" data-key="add-friend">
      <label class="add-friend-label" for="friendName"><span class="add-friend-icon" aria-hidden="true">${icons.plus}</span>Add a friend by username</label>
      <div class="input-row"><span class="input-prefix" aria-hidden="true">@</span><input class="input" id="friendName" autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="21" placeholder="username" enterkeyhint="send"><button class="btn btn-primary" type="submit"${busyAttr(pending.has('add'))}>Add</button></div>
    </form>
    ${f.incoming.length ? html`<h2 class="section-title" data-key="req-title">Requests</h2><div class="list friend-cards" data-key="req-list">${f.incoming.map((x) => html`
      <div class="row row-request friend-card" data-key="req-${x.id}">${profileAvatar(x.username, 'md', x.userId)}<div class="row-main"><b>@${x.username}</b><small>wants to be friends</small></div>
        <button type="button" class="btn btn-primary btn-sm" data-accept="${x.id}"${busyAttr(pending.has(x.id))} aria-label="Accept request from ${x.username}">Accept</button>
        <button type="button" class="btn btn-ghost btn-sm" data-decline="${x.id}" data-user="${x.userId}" data-name="${x.username}"${busyAttr(pending.has(x.id))} aria-label="Decline request from ${x.username}">Decline</button></div>`)}</div>` : ''}
    <h2 class="section-title" data-key="friends-title">Friends ${f.friends.length ? html`<span class="muted">${f.friends.length}</span>` : ''}</h2>
    ${f.friends.length ? html`<div class="list friend-cards" data-key="friends-list">${byRank(f.friends).map((x) => {
      const next = crew.nextWorkouts.find(w => w.user_id === x.userId);
      const status = activityLabel(activityFor(x.userId));
      const score = Array.isArray(crew.leaderboard) && crew.leaderboard.find(row => row.user_id === x.userId);
      const rank = score?.rank_score != null ? rankFromScore(score.rank_score) : null;
      return html`
      <div class="row friend-row friend-card${rank ? ' has-strength-rank' : ''}" data-key="friend-${x.id}"${rank ? html` data-rank-color="${rank.color}"` : ''}><button type="button" class="friend-profile-link" data-view-profile="${x.userId}" aria-label="View ${x.username} profile">${presenceAvatar(x.username, 'md', x.userId, status)}<span class="row-main"><b>${x.username}${roleBadge(x.userId)}${trainedMark(score)}</b>
        ${memberStatus(x.userId, status, next)}
        </span>
        <span class="leaderboard-strength friend-strength" title="${rank ? rankText(score.rank_score) : 'Unranked'}">${rankBadge(rank)}<span class="leaderboard-score">${rank ? html`<b class="rank-label">${rank.name}</b><small>${rank.lp} LP</small>` : html`<b>—</b>`}</span></span></button></div>`;
    })}</div>`
      : html`<div class="card empty-inline friends-empty" data-key="no-friends"><span class="big-icon">${icons.users}</span><p>No friends yet.</p><p>Add someone by their username above. They see your request under Friends.</p></div>`}
    ${f.outgoing.length ? html`<h2 class="section-title" data-key="sent-title">Sent</h2><div class="list friend-cards" data-key="sent-list">${f.outgoing.map((x) => html`
      <div class="row friend-card" data-key="out-${x.id}">${profileAvatar(x.username, 'md', x.userId)}<div class="row-main"><b>@${x.username}</b><small>waiting for an answer</small></div>
        <button type="button" class="btn btn-ghost btn-sm" data-cancel-request="${x.id}"${busyAttr(pending.has(x.id))} aria-label="Cancel request to ${x.username}">Cancel</button></div>`)}</div>` : ''}
    `;
}

function timeText(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600), minutes = Math.floor((total % 3600) / 60);
  return hours ? (minutes ? `${hours} h ${minutes} min` : `${hours} h`) : `${minutes} min`;
}

function scoreFor(row, board) {
  let value;
  if (board === 'gym-time') value = row.total_seconds;
  else if (board === 'rank') value = row.rank_score;
  else if (board === 'streak') value = row.best_streak;
  else if (board === 'body-weight') value = row.weight_kg;
  else if (board.startsWith('exercise:')) value = exerciseBest(row.exercise_bests, board.slice(9)) || null;
  if (value == null || value === '' || !Number.isFinite(Number(value))) return null;
  return Math.max(0, Number(value));
}

function scoreText(value, board) {
  if (board === 'gym-time') return timeText(value);
  if (board === 'rank') return rankText(value);
  if (board === 'streak') return value + (value === 1 ? ' day' : ' days');
  return Number(value).toLocaleString() + ' kg';
}

function leaderboardBoards() {
  const customBoards = (Array.isArray(state.settings.leaderboardExercises) ? state.settings.leaderboardExercises : [])
    .filter((name) => typeof name === 'string' && name.trim()).slice(0, 8);
  return [['rank', 'Strength rank'], ['gym-time', 'Gym time'], ['streak', 'Best streak'], ['body-weight', 'Body weight'],
    ...customBoards.map((name) => ['exercise:' + name, name])];
}

export function leaderboardRow(r, rank, score, board, activity, next) {
  const status = activityLabel(activity);
  const strengthScore = scoreFor(r, 'rank');
  const strengthRank = strengthScore == null ? null : rankFromScore(strengthScore);
  const strengthLabel = strengthRank ? rankText(strengthScore) : 'Unranked';
  // A private profile of someone who isn't a friend: a tap offers a friend request instead.
  if(r.globalOnly)return html`<button type="button" class="row leaderboard-row global-rank-row" data-key="rank-${r.user_id}" data-stranger="${r.user_id}" data-name="${r.username}" aria-label="${r.username}: add friend"><span class="rank">${rank||'–'}</span><b>${r.username}${roleBadge(r.user_id)}</b><span class="leaderboard-strength">${rankBadge(strengthRank)}<span class="leaderboard-score">${strengthRank?strengthRank.name:'Unranked'}${strengthRank?html`<small>${strengthRank.lp} LP</small>`:''}</span></span></button>`;
  return html`
    <button type="button" class="row leaderboard-row${strengthRank ? ' has-strength-rank' : ''}" data-position="${rank}" data-key="rank-${r.user_id}" data-view-profile="${r.user_id}" data-name="${r.username}" data-rank-color="${strengthRank?.color || 'var(--line)'}" aria-label="View ${r.username} profile · ${score == null ? 'Unranked' : scoreText(score, board)}">
      <span class="rank" aria-label="${rank ? 'Rank ' + rank : 'Unranked'}" title="${rank ? 'Rank ' + rank : 'Unranked'}">${rank || '–'}</span>${presenceAvatar(r.username, 'md', r.user_id, status)}
      <span class="leaderboard-identity"><span class="row-main"><b>${r.username}${roleBadge(r.user_id)}${trainedMark(r)}</b>
        ${memberStatus(r.user_id, status, next)}</span></span>
      <span class="leaderboard-strength" title="${strengthLabel}">${rankBadge(strengthRank)}<span class="leaderboard-score">${board === 'rank' && strengthRank ? html`<b class="rank-label">${strengthRank.name}</b><small>${strengthRank.lp} LP</small>` : html`<b>${score == null ? '—' : scoreText(score, board)}</b>`}</span></span>
    </button>`;
}

function rankingPanel() {
  const lb = crew.leaderboard;
  if (!lb) return crew.error ? '' : html`<div class="leaderboard-loading" role="status">
    <h2>Leaderboard</h2><span class="sr-only">Loading leaderboard</span>
    <span aria-hidden="true"></span><span aria-hidden="true"></span><span aria-hidden="true"></span>
  </div>`;
  if (lb.error) return html`<p class="notice error">${lb.error} <button type="button" class="link-btn inline" data-retry${busyAttr(retrying)}>${retrying ? 'Trying…' : 'Try again'}</button></p>`;
  const boards = leaderboardBoards();
  if (!boards.some(([id]) => id === crew.leaderboardBoard)) crew.leaderboardBoard = 'rank';
  const visible = lb.filter(row=>!row.globalOnly || crew.leaderboardBoard==='rank');
  const ranked = visible.map((r) => ({ row: r, score: scoreFor(r, crew.leaderboardBoard) }))
    .filter((x) => x.score != null).sort((a, b) => b.score - a.score || String(a.row.username).localeCompare(String(b.row.username)));
  const unranked = visible.filter((r) => scoreFor(r, crew.leaderboardBoard) == null);
  const row = (r, rank, score) => leaderboardRow(r, rank, score, crew.leaderboardBoard,
    activityFor(r.user_id), r.user_id === me() ? nextPlannedWorkout(state) : crew.nextWorkouts.find(w => w.user_id === r.user_id));
  const mine = ranked.findIndex(x => x.row.user_id === me());
  return html`
    ${todayStrip()}
    <section class="card leaderboard-controls" data-key="leaderboard-controls">
      <h2>Leaderboard${mine >= 0 ? html`<small class="leaderboard-you">You're #${mine + 1} of ${ranked.length}</small>` : ''}</h2>
      <button type="button" class="board-picker" data-leaderboard-picker aria-label="Choose leaderboard" aria-haspopup="dialog"><span><b>${boards.find(([id]) => id === crew.leaderboardBoard)[1]}</b></span>${icons.chevron}</button>

    </section>
    <div class="ranking" data-key="ranking-list">
      ${ranked.map((x, i) => row(x.row, i + 1, x.score))}
      ${unranked.map(r => row(r, 0, null))}
    </div>`;
}

export function trainingNowCard(training) {
  if (!training.length) return '';
  const shown = training.slice(0,2);
  return html`<button type="button" class="teaser crew-live" data-crew-jump="friends" data-key="crew-live"
    aria-label="Training now, ${training.length} ${training.length === 1 ? 'friend' : 'friends'}">
    <span class="crew-live-avatars" aria-hidden="true">${shown.map(f=>profileAvatar(f.username,'sm',f.userId))}</span>
    <span class="teaser-copy"><small>Training now</small><span class="crew-live-summary"><b>${shown.map(f=>f.username).join(', ')}</b>
      ${training.length > shown.length ? html`<span class="crew-live-more" aria-hidden="true">+${training.length-shown.length}</span>` : ''}</span></span>
    <span class="chev">${icons.chevron}</span>
  </button>`;
}

// Above the leaderboard: who is training now, friend requests and the next gym date.
function todayStrip() {
  const friends = crew.friendships?.friends || [];
  const training = friends.filter(f => activityLabel(activityFor(f.userId)).startsWith('In workout'));
  const incoming = crew.friendships?.incoming.length || 0;
  const date = gymDatesTeaser();
  if (!training.length && !incoming && !date) return '';
  return html`<section class="crew-today" data-key="crew-today" aria-label="Today with friends">
    ${trainingNowCard(training)}
    ${incoming ? html`<button type="button" class="teaser crew-requests" data-crew-jump="friends" data-key="crew-requests"><span class="teaser-icon">${icons.users}</span>
      <span class="teaser-copy"><small>Friend requests</small><b>${incoming} waiting for you</b></span><span class="chev">${icons.chevron}</span></button>` : ''}
    ${date}
  </section>`;
}

// ---------- events ----------
/** Runs a server action with its buttons disabled, then shows the result. */
async function act(key, run, success) {
  if (pending.has(key)) return false;
  pending.add(key);
  if (currentPage() === 'crew') renderCrew();
  // A step that throws (e.g. no connection) must not leave its buttons busy for good.
  const r = await Promise.resolve().then(run).catch((e) => ({ error: (e && e.message) || 'Something went wrong. Try again.' }));
  pending.delete(key);
  // The answer comes later: it waits behind an Undo the user may have made meanwhile.
  if (r.error) toast(r.error, { tone: 'error', background: true });
  else if (success) toast(success, { background: true });
  if (currentPage() === 'crew') renderCrew();
  return !r.error;
}

async function removeOrBlock(id, _userId, name, kind) {
  const choice = await openSheet({
    title: kind === 'friend' ? `Remove @${name}?` : `Decline @${name}?`,
    body: html`<p class="sheet-text">${kind === 'friend' ? `@${name} will no longer see your shared progress, stats or routines.` : 'They are not told.'}</p>`,
    actions: [
      { label: kind === 'friend' ? 'Remove friend' : 'Decline', value: 'remove', tone: 'secondary' },
      { label: 'Cancel', value: null, tone: 'ghost' },
    ],
  });
  if (!choice) return;
  const ok = await act(id, () => social.removeFriendship(id), kind === 'friend' ? 'Friend removed.' : 'Request declined.');
  if (ok) refreshCrew();
}

export function initCrew() {
  const page = $('page-crew');
  // Pull down at the top of Friends to reload friends, the leaderboard and gym dates.
  let pullStart = null, pulled = 0, pull = null;
  const atTop = () => (document.scrollingElement?.scrollTop || 0) <= 0 && page.scrollTop <= 0;
  page.addEventListener('touchstart', e => { pullStart = account.user && atTop() && !document.querySelector('#sheetRoot .sheet-backdrop') ? e.touches[0].clientY : null; pulled = 0; }, { passive: true });
  page.addEventListener('touchmove', e => {
    if (pullStart == null) return;
    pulled = Math.max(0, Math.min(110, e.touches[0].clientY - pullStart));
    if (!pull && pulled > 12) { pull = document.createElement('div'); pull.className = 'crew-pull'; pull.setAttribute('aria-hidden', 'true'); page.prepend(pull); }
    if (pull) { pull.style.setProperty('--pull', pulled + 'px'); pull.classList.toggle('ready', pulled >= 80); }
  }, { passive: true });
  page.addEventListener('touchend', async () => {
    const go = pulled >= 80 && pull; pullStart = null; pulled = 0;
    if (!pull) return;
    const el = pull; pull = null;
    if (!go) { el.remove(); return; }
    el.classList.add('loading');
    try { await Promise.all([refreshCrew(), loadTabData()]); } finally { el.remove(); }
  });
  initAnnouncements(page);
  initGymDates(page, { friends: () => crew.friendships?.friends || [] });
  on(page, 'click', '[data-view-profile]', (e, button) => {
    const userId = button.dataset.viewProfile;
    const f = crew.friendships || { friends: [], incoming: [], outgoing: [] };
    const friend = f.friends.find(x => x.userId === userId);
    const name = button.dataset.name || button.querySelector('b')?.firstChild?.textContent?.trim() || '';
    // Not a friend yet (public profile): offer the request from the profile itself.
    const incoming = f.incoming.find(x => x.userId === userId), outgoing = f.outgoing.find(x => x.userId === userId);
    const friendAction = friend || userId === account.user?.id ? null
      : incoming ? { label: 'Accept friend request', done: 'Friends', run: async () => { const ok = await act(incoming.id, () => social.acceptRequest(incoming.id), 'You are now friends.'); if (ok) refreshCrew(); return ok; } }
      : outgoing ? { label: 'Friend request sent', tone: 'ghost' }
      : name ? { label: 'Add friend', done: 'Request sent', run: async () => { const ok = await act('add', () => social.sendFriendRequest(name), 'Friend request sent to @' + name + '.'); if (ok) refreshCrew(); return ok; } } : null;
    openMemberProfile(userId, { friendAction, removeFriend: friend ? () => {
      const current = crew.friendships?.friends.find(x => x.userId === userId);
      if (current) return removeOrBlock(current.id, current.userId, current.username, 'friend');
    } : null });
  });
  // Someone on the leaderboard who isn't a friend yet: show who it is and offer a request.
  on(page, 'click', '[data-stranger]', async (e, button) => {
    const userId = button.dataset.stranger, name = button.dataset.name, uid = account.user?.id;
    if (!uid) return;
    const f = crew.friendships || { friends: [], incoming: [], outgoing: [] };
    if (f.friends.some(x => x.userId === userId)) { openMemberProfile(userId); return; }
    const incoming = f.incoming.find(x => x.userId === userId), outgoing = f.outgoing.find(x => x.userId === userId);
    const text = incoming ? '@' + name + ' sent you a friend request. Accept it to see each other’s profiles, workouts and gym dates.'
      : outgoing ? 'Your friend request to @' + name + ' is waiting for an answer.'
      : '@' + name + ' keeps their profile private. Send a friend request to see each other’s profiles, workouts and gym dates.';
    const action = incoming ? { label: 'Accept request', run: () => act(incoming.id, () => social.acceptRequest(incoming.id), 'You are now friends with @' + name + '.') }
      : outgoing ? { label: 'Cancel request', tone: 'ghost', run: () => act(outgoing.id, () => social.removeFriendship(outgoing.id), 'Request cancelled.') }
      : { label: 'Add friend', run: () => act('add', () => social.sendFriendRequest(name), 'Friend request sent to @' + name + '.') };
    await openSheet({ title: '@' + name, className: 'stranger-sheet', body: html`<p class="muted">${text}</p>`,
      actions: [{ label: action.label, tone: action.tone || 'primary', onClick: async close => {
        close();
        if (account.user?.id !== uid) return;
        if (await action.run()) refreshCrew();
      } }] });
  });
  on(page, 'click', '[data-gd-open]', () => emit('gym:open-dates'));
  on(page, 'click', '[data-crew-jump]', (e, b) => { crew.tab = b.dataset.crewJump; renderCrew(); loadTabData(); $('crew-tab-' + crew.tab)?.focus({ preventScroll: true }); });
  on(page, 'click', '[data-add-friend-open]', () => {
    if (crew.tab !== 'friends') { crew.tab = 'friends'; renderCrew(); loadTabData(); }
    const input = $('friendName'); input?.scrollIntoView({ block: 'center', behavior: 'smooth' }); input?.focus({ preventScroll: true });
  });
  on(page, 'click', '[data-back-announcements]', () => closeCrewAnnouncements());
  on(page, 'click', '[data-crew-tab]', (e, b) => {
    if(!SECTIONS.some(([id])=>id===b.dataset.crewTab))return;
    if (b.dataset.crewTab === 'announcements') { showCrewAnnouncements(); return; }
    switchSectionTab(b, () => { crew.tab = b.dataset.crewTab; renderCrew(); }, 'crew-panel', renderIntermediateCrew);
    $('crew-tab-' + crew.tab)?.focus({ preventScroll: true });
    loadTabData();
    if (crew.tab !== 'ranking') refreshCrew(); // pick up friend requests sent since the last poll
  });
  // A retry the user asked for keeps its button (busy) and says how it went.
  on(page, 'click', '[data-retry]', async () => {
    const toast = toastLater();
    retrying = true;
    renderCrew();
    await refreshCrew();
    await loadTabData();
    // The notice stayed while retrying; move focus only if the user is still on it.
    const stayed = !!document.activeElement?.closest?.('[data-key="crew-error"]');
    retrying = false;
    renderCrew();
    // Only what this retry loaded counts (other tabs keep their own state).
    const err = crew.error || (crew.tab === 'ranking' && crew.leaderboard?.error);
    toast(err || 'Loaded.', { tone: err ? 'error' : 'default' });
    if (!err && stayed) $('crew-tab-' + crew.tab)?.focus({ preventScroll: true }); // the notice is gone: back to the section
  });
  on(page, 'click', '[data-leaderboard-picker]', async () => {
    const boards = leaderboardBoards();
    const picked = await openSheet({
      title: 'Leaderboard category', className: 'board-sheet',
      body: html`<div class="board-options" role="listbox" aria-label="Leaderboard category">${boards.map(([id, label]) => html`<button type="button" class="board-option${id === crew.leaderboardBoard ? ' selected' : ''}" role="option" aria-selected="${id === crew.leaderboardBoard ? 'true' : 'false'}" data-board="${id}"><span class="board-symbol" aria-hidden="true">${id === 'gym-time' ? icons.clock : id === 'streak' ? icons.flame : icons.dumbbell}</span><span class="row-main"><b>${label}</b><small>${id === 'rank' ? 'Highest strength rank first' : id === 'gym-time' ? 'Time spent training' : id === 'streak' ? 'Longest training streak' : id === 'body-weight' ? 'Latest weigh-in · heaviest first' : 'Best weight lifted'}</small></span>${id === crew.leaderboardBoard ? html`<span class="tick">${icons.check}</span>` : ''}</button>`)}</div>`,
      onMount: (sheet, close) => sheet.querySelectorAll('[data-board]').forEach((button) => { button.onclick = () => close(button.dataset.board); }),
    });
    if (!picked || !boards.some(([id]) => id === picked)) return;
    crew.leaderboardBoard = picked;
    renderCrew();
    page.querySelector('[data-leaderboard-picker]')?.focus({ preventScroll: true });
  });
  // Queue requests so a slow send cannot discard the next name being typed.
  let addQueue = Promise.resolve();
  const asked = new Set();
  const sendRequest = async (name, uid, show) => {
    try {
      if (account.user?.id !== uid) return;
      let message = '';
      const ok = await act('add', async () => { const r = await social.sendFriendRequest(name); message = r.data; return r; });
      if (!ok) return;
      show(message);
      const input = $('friendName');
      if (input && input.value === name) input.value = '';
      refreshCrew();
    } finally { asked.delete(name.trim().toLowerCase().replace(/^@/, '')); }
  };
  on(page, 'submit', '#addFriendForm', (e) => {
    e.preventDefault();
    const input = $('friendName');
    const name = input?.value || '';
    if (!name.trim()) { input?.focus(); return; }
    const key = name.trim().toLowerCase().replace(/^@/, '');
    if (asked.has(key)) { toast('The request to @' + key + ' is already on its way.'); return; }
    asked.add(key);
    if (pending.has('add')) toast('@' + key + ' is sent next, after the request on its way.');
    const uid = account.user?.id, later = toastLater();
    addQueue = addQueue.then(() => sendRequest(name, uid, later)).catch(() => {});
  });
  // A pretend request from the preview test tools is handled here, never sent.
  on(page, 'click', '[data-accept="preview-request"], [data-decline="preview-request"]', (e, b) => {
    e.stopImmediatePropagation();
    crew.friendships.incoming = crew.friendships.incoming.filter(r => r.id !== 'preview-request');
    updateBadge(); renderCrew(); toast(b.dataset.accept ? 'You are now friends. (Test request, nothing was sent.)' : 'Request declined. (Test request.)');
  });
  on(page, 'click', '[data-accept]', async (e, b) => { if (await act(b.dataset.accept, () => social.acceptRequest(b.dataset.accept), 'You are now friends.')) refreshCrew(); });
  on(page, 'click', '[data-decline]', (e, b) => removeOrBlock(b.dataset.decline, b.dataset.user, b.dataset.name, 'request'));
  on(page, 'click', '[data-cancel-request]', async (e, b) => { if (await act(b.dataset.cancelRequest, () => social.removeFriendship(b.dataset.cancelRequest), 'Request cancelled.')) refreshCrew(); });
  listen('gym:scores-updated', () => { if (crew.tab === 'ranking' && currentPage() === 'crew') loadTabData(); });

  listen('gym:account', () => {
    if (!account.user || (crew.loadedFor && crew.loadedFor !== me()) ||
        (leaderboardOwner && leaderboardOwner !== me()) ||
        (leaderboardRequest && leaderboardRequest.owner !== me())) clearCrew();
    if (account.ready && account.user) {
      if (crew.loadedFor !== me() && loadingFor !== me()) {
        const owner = me();
        refreshCrew().then(() => { if (me() === owner && !crew.leaderboard) loadLeaderboard(); });
        refreshAnnouncements();
      } else if (crew.loadedFor === me() && !crew.leaderboard) loadLeaderboard();
    }
    refresh('crew');
  });
  initPresence();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && account.user) refreshCrew(); });
  // Keep friend requests current across visible app pages.
  setInterval(() => {
    if (document.hidden || !account.user || loading) return;
    refreshCrew();
    if (currentPage() === 'crew') loadTabData();
  }, REFRESH_MS);
}

export function onCrewShown() {
  if (!account.user) return;
  if (!loading) refreshCrew();
  refreshPresence();
  loadTabData();
}

listen('gym:pictures', () => { if (currentPage() === 'crew') renderCrew(); });

listen('gym:banners', () => { if (currentPage() === 'crew') renderCrew(); });

listen('gym:announcements',()=>{if(currentPage()==='crew'&&crew.tab==='announcements')renderCrew();paintAnnouncementDots();});
listen('gym:roles',()=>{if(currentPage()==='crew')renderCrew();});
listen('gym:dates',()=>{updateBadge();if(currentPage()==='crew'&&crew.tab==='dates')renderCrew();});
listen('gym:open-dates',()=>{closeCrewAnnouncements(false,true);crew.tab='dates';if(currentPage()==='crew')renderCrew();else go('crew');});
let announcementScroll = 0, announcementMotion;
function renderAnnouncementNavigation(scroll, direction) {
  announcementMotion?.cancel();
  renderCrew();
  window.scrollTo({top:scroll,behavior:'instant'});
  const page = $('page-crew');
  if (!reducedMotion()) announcementMotion = page.animate?.([
    {opacity:.72, transform:`translateX(${direction * 8}px)`},
    {opacity:1, transform:'translateX(0)'},
  ],{duration:155,easing:'ease-out'});
}
function showCrewAnnouncements() {
  if (!me()) { go('crew'); return; }
  if (crew.tab !== 'announcements') {
    announcementScroll = currentPage() === 'crew' ? window.scrollY : 0;
    announcementReturn = crew.tab;
    crew.tab = 'announcements';
    if (currentPage() === 'crew') renderAnnouncementNavigation(0,1); else go('crew');
    closeAnnouncementLayer = pushLayer(() => closeCrewAnnouncements(true));
    document.querySelector('#page-crew [data-view="announcements"] h1')?.focus({preventScroll:true});
  }
  void refreshAnnouncements();
}

function closeCrewAnnouncements(fromBack = false, leaving = false) {
  if (crew.tab !== 'announcements') return;
  crew.tab = announcementReturn;
  const close = closeAnnouncementLayer;
  closeAnnouncementLayer = null;
  if (!fromBack) close?.();
  if (!leaving && currentPage() === 'crew') {
    renderAnnouncementNavigation(announcementScroll,-1);
    void loadTabData();
    $('crew-tab-announcements')?.focus({preventScroll:true});
  }
}

export function onCrewHidden() { announcementMotion?.cancel(); closeCrewAnnouncements(false,true); }
listen('gym:open-announcements', showCrewAnnouncements);
