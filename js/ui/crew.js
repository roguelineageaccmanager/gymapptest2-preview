import { openTrainingRoster, trainingFriends } from './training-now.js';
import { activityFor, activityLabel, initPresence, refreshPresence } from '../cloud/activity.js';
import { streakBadge } from './streak.js';
import { rankText, rankFromScore } from '../domain/ranks.js';
import { rankBadge, paintStrength } from './strength.js';
import { nextPlannedWorkout } from '../domain/plan.js';
import { isQuiet } from '../domain/reminders.js';
import { exerciseBest } from '../domain/exercises.js';
// Friends tab: announcements, friends and the leaderboard. All server traffic runs in
// the background; results patch the page in place (render() keeps focus).
import { $, html, render, on, toast, toastLater, clearSenderToasts, busyAttr, reducedMotion } from '../core/dom.js';
import { listen, emit } from '../core/store.js';
import { ymd } from '../core/dates.js';
import { refresh, currentPage, switchSectionTab, go, pushLayer } from '../core/router.js';
import { state } from '../state.js';
import { supabase, cloudConfigured } from '../cloud/client.js';
import { account } from '../cloud/sync.js';
import { loadProfilePictures } from '../cloud/profile-pictures.js';
import { loadProfileBanners } from '../cloud/profile-banners.js';
import { memberStatus, memberHeading, paintProfileBanners, profileAvatar, presenceAvatar, senderName, senderAvatar } from './profile-banner.js';
import { openMemberProfile, openDemoProfile } from './profile.js';
import { gymDatesPanel, gymDatesTeaser, initGymDates, refreshGymDates, openInvites } from './gym-dates.js';
import { announcementsPanel, initAnnouncements, refreshAnnouncements, unreadAnnouncements } from './announcements.js';
import * as social from '../cloud/social.js';
import { demoCrew, demoSocial, demoViewer } from '../cloud/demo-social.js';
import { openSheet } from './sheet.js';
import { icons, navIcons } from './icons.js';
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

const me = () => account.user?.id || demoViewer();
const socialActions = () => demoViewer() ? demoSocial : social;
let announcementReturn = 'ranking';
let closeAnnouncementLayer = null;
const pending = new Set(); // keys of actions in flight, to block double taps

// ---------- data ----------
let loading = null;
let loadingFor = null;
let openingNotice = null;
let queued = null; // { promise, resolve } of the load that runs after the current one
let leaderboardRequest = null;
let leaderboardOwner = null;
let leaderboardReadAt = 0;
const showingScores = () => currentPage() === 'crew' && ['ranking','friends'].includes(crew.tab);
let trainingKey = '';
const friendsKey = () => (crew.friendships?.friends || []).map(x=>x.userId).sort().join('|');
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
    if (me() !== forUser || !account.ready) return; // signed out or switched account meanwhile
    crew.error = f.error && !f.missing ? f.error : '';
    const sent = new Map(crew.friendships?.outgoing.map(request => [request.id,request.userId]));
    const accepted = [];
    if (!f.error) {
      const previous = friendsKey();
      const known = new Set(crew.friendships?.incoming.map(request => request.id));
      const incoming = f.data.incoming.filter(request => !known.has(request.id) && request.id !== openingNotice?.id);
      const test = crew.friendships?.incoming.find(r => r.id === 'preview-request'); // preview test tools
      crew.friendships = f.data;
      if (previous !== friendsKey()) {
        // Remove former friends immediately, including when a previous read is slow.
        const allowed = new Set([forUser,...f.data.friends.map(x=>x.userId)]);
        if (Array.isArray(crew.leaderboard)) crew.leaderboard = crew.leaderboard.filter(x=>allowed.has(x.user_id));
        if (leaderboardOwner === forUser || leaderboardRequest) loadLeaderboard(true);
      }
      if (test && !f.data.incoming.some(r => r.id === test.id)) f.data.incoming.unshift(test);
      if (incoming.length) requestNotice(incoming);
      // Only a request we saw ourselves send can become an acceptance alert.
      // A freshly loaded friends list and our own Accept action stay silent.
      if (crew.loadedFor === forUser && sent.size && !isQuiet(state.settings)) {
        for (const friend of f.data.friends) {
          if (sent.get(friend.id) !== friend.userId || friend.userId === openingNotice?.id) continue;
          accepted.push(friend);
          friendAcceptedNotice(friend, forUser);
        }
      }
    }
    if (next) crew.nextWorkouts = next.error ? [] : next.data || [];
    const {incoming = [], friends = [], outgoing = []} = crew.friendships || {};
    loadProfilePictures([...accepted,...incoming,...friends,...outgoing].map(f=>f.userId));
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

function loadLeaderboard(invalidate = false) {
  const owner = me();
  if (!account.user || !owner || !account.ready) return;
  if (leaderboardRequest?.owner === owner) {
    if (invalidate) leaderboardRequest.stale = true;
    return leaderboardRequest.promise;
  }
  // Keep the request badge up to date everywhere, but only fetch workout
  // summaries for visible lists. Re-entering either list refreshes its data.
  if (!showingScores() || document.hidden) return;
  if (!crew.friendships) {
    if (crew.error) return;
    return (loading || refreshCrew()).then(()=>{ if (me() === owner && crew.friendships) return loadLeaderboard(); });
  }
  const request = { owner };
  leaderboardRequest = request;
  request.promise = (async () => {
    const r = await social.loadLeaderboard(crew.friendships?.friends || [])
      .catch(() => ({ error: 'Could not load the leaderboard.' }));
    if (leaderboardRequest !== request || me() !== owner || !account.ready) return;
    if (request.stale) {
      leaderboardRequest = null;
      return loadLeaderboard();
    }
    leaderboardOwner = owner;
    leaderboardReadAt = Date.now();
    crew.leaderboard = r.error ? { error: r.error } : r.data;
    if (showingScores()) renderCrew();
    if (!r.error) {
      const ids = r.data.map(row => row.user_id);
      loadProfilePictures(ids);
      loadProfileBanners(ids);
    }
  })().finally(() => {
    if (leaderboardRequest === request) leaderboardRequest = null;
  });
  return request.promise;
}

async function loadTabData(previousTab) {
  if (!account.user) return;
  // Friend cards use the board's ranks and trained-today marks. Keep their
  // normal poll and manual refresh, but reuse the board just shown to them.
  if (previousTab === 'ranking' && crew.tab === 'friends' && leaderboardOwner === me() && Array.isArray(crew.leaderboard)
      && Date.now() - leaderboardReadAt < REFRESH_MS) return;
  if (showingScores()) return loadLeaderboard();
  if (crew.tab === 'announcements') return refreshAnnouncements();
  if (crew.tab === 'dates') return refreshGymDates();
}

function clearCrew() {
  clearSenderToasts();
  openingNotice = null;
  closeCrewAnnouncements(false,true);
  leaderboardRequest = null;
  leaderboardOwner = null;
  leaderboardReadAt = 0;
  Object.assign(crew, { tab: 'ranking', friendships: null, nextWorkouts: [], leaderboard: null, shared: null, sharedThemes: null, error: '', loadedFor: null });
  if (demoViewer()) crew.friendships = demoCrew().friendships;
  updateBadge();
}

function requestNotice(requests) {
  const owner = me(), first = requests[0];
  if (!first) return;
  const name = senderName(first, 'Someone');
  const message = requests.length === 1 ? `${name} sent you a friend request` :
    `${name} and ${requests.length-1} other${requests.length===2 ? '' : 's'} sent you friend requests`;
  const isCurrent = () => owner === me() && crew.friendships?.incoming.some(r => r.id === first.id);
  toast(message, {leading:()=>senderAvatar(name, first.userId), isCurrent, background:true, action:{label:'See', shortcut:false, onClick(){
    if (!isCurrent()) return;
    void openSocialNotice('requests', first.id);
  }}});
}

function friendAcceptedNotice(friend, owner) {
  const name = senderName(friend);
  const isCurrent = () => me() === owner && account.ready &&
    crew.friendships?.friends.some(row => row.id === friend.id && row.userId === friend.userId);
  toast(name + ' accepted your friend request', {
    leading: () => senderAvatar(name, friend.userId), isCurrent, background:true,
    action: {label:'See', shortcut:false, onClick() {
      if (isCurrent()) void openSocialNotice('friends', friend.userId);
    }},
  });
}

/** Preview test tools only: shows a pretend friend request (nothing is sent). */
export function previewFriendRequest() {
  if (demoViewer()) {
    demoSocial.addTestRequest();
    Object.assign(crew, demoCrew());
    updateBadge();
    if (currentPage() === 'crew') renderCrew();
    requestNotice(crew.friendships.incoming.filter(r => r.id === 'request-alex'));
    return true;
  }
  crew.friendships ||= { incoming: [], outgoing: [], friends: [] };
  if (!crew.friendships.incoming.some(r => r.id === 'preview-request')) crew.friendships.incoming.unshift({ id: 'preview-request', username: 'alex', userId: '' });
  updateBadge();
  requestNotice(crew.friendships.incoming.filter(r => r.id === 'preview-request'));
  return !!account.user;
}

function pendingLabel(count, kind) {
  return count + ' ' + kind + (count === 1 ? '' : 's');
}

/** Preview only. The next normal refresh restores the real counts. */
export function previewFriendBadge() {
  updateBadge(1);
}

function updateBadge(news = account.user ? unreadAnnouncements() : 0) {
  const button = document.querySelector('#bottomNav [data-page="crew"]');
  const badge = button?.querySelector('.badge');
  if (!badge) return;
  const incoming = crew.friendships?.incoming.length || 0;
  const invites = openInvites();
  const pending = incoming + invites + news > 0;
  const labels = ['Friends'];
  if (incoming) labels.push(pendingLabel(incoming, 'new friend request'));
  if (invites) labels.push(pendingLabel(invites, 'gym invitation'));
  if (news) labels.push(pendingLabel(news, 'unread announcement'));
  button.setAttribute('aria-label', labels.join(', '));
  button.classList.toggle('needs-attention', pending);
  badge.classList.add('attn-pop', 'attn-pulse', 'nav-attn');
  badge.setAttribute('aria-hidden', 'true');
  badge.textContent = pending ? '!' : '';
  badge.hidden = !pending;
}

function sectionNotice(id) {
  const pending = id === 'friends' ? crew.friendships?.incoming.length : id === 'dates' ? openInvites() : 0;
  if (!pending) return '';
  const label = pendingLabel(pending, id === 'friends' ? 'new friend request' : 'gym invitation');
  return html`<i class="plan-warning" aria-hidden="true">!</i><span class="sr-only">, ${label}</span>`;
}

// ---------- rendering ----------
/** Friends ordered like the leaderboard: highest strength score first, unranked last by name. */
function byRank(friends) {
  const score = x => (Array.isArray(crew.leaderboard) && crew.leaderboard.find(row => row.user_id === x.userId))?.rank_score ?? -1;
  return [...friends].sort((a, b) => score(b) - score(a) || String(a.username).localeCompare(String(b.username)));
}
/** Small green check after the name when the person saved a workout today. */
const trainedMark = row => row?.last_workout_on === ymd() ? html`<span class="trained-today" title="Trained today"><span class="sr-only">, trained today</span></span>` : '';
const CREW_TAB_ICONS = {ranking:icons.trophy, friends:navIcons.crew, dates:navIcons.calendar};
const SECTIONS = [['ranking', 'Leaderboard'], ['friends', 'Friends'], ['dates', 'Gym dates'], ['announcements', 'Announcements']];

function crewPanel(tab) {
  const content = tab === 'dates' ? gymDatesPanel() : tab === 'announcements' ? announcementsPanel() : tab === 'friends' ? friendsPanel() : rankingPanel();
  return html`<div data-key="panel-${tab}">${content}</div>`;
}

export function renderCrew() {
  const page = $('page-crew');
  page.classList.remove('chat-view');
  const unread = account.user && unreadAnnouncements();
  // Signed in: add a friend and announcements sit in the header instead of taking a tab.
  const extra = (view) => view === 'crew' ? html`<button type="button" class="icon-btn crew-bell" id="crew-tab-announcements" data-crew-tab="announcements" aria-pressed="${crew.tab === 'announcements' ? 'true' : 'false'}" aria-label="Announcements${unread ? ', new posts' : ''}">${icons.announcement}${unread ? html`<span class="attn-pop ann-mark" aria-hidden="true">!</span>` : ''}</button>` : '';
  const title = html`<h1>${navIcons.crew}<span>Friends</span></h1>`;
  const head = (view) => html`<header class="top" data-view="${view}">
    ${view === 'demo' ? html`<div>${title}<p class="today-date" data-demo-friends>Demo · Nothing is sent</p></div>` : title}
    <div class="top-actions">${extra(view)}${streakBadge()}<button type="button" class="icon-btn" data-open-settings aria-label="Settings">${icons.settings}</button></div></header>`;
  const guest = demoViewer();
  if (guest) {
    Object.assign(crew, demoCrew());
    updateBadge();
  } else if (!cloudConfigured()) {
    render(page, html`${head('none')}<div class="card empty"><h2>Accounts are not available</h2><p>This version of the app was built without accounts.</p></div>`);
    return;
  } else if (!account.user) {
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
      <h1 class="h1-sm" tabindex="-1">${icons.announcement}<span>Announcements</span></h1>
    </header>${announcementsPanel()}`);
    paintProfileBanners(page);
    return;
  }
  if (currentPage() === 'crew' && crew.loadedFor !== me() && !loading) refreshCrew();
  trainingKey = trainingSignature();
  render(page, html`${head(guest ? 'demo' : 'crew')}
    <div class="segmented app-section-tabs" role="tablist" data-section-tabs="friends" aria-label="Friends sections">
      ${SECTIONS.filter(([id]) => id !== 'announcements').map(([id, label]) => html`<button type="button" role="tab" id="crew-tab-${id}" aria-controls="crew-panel" aria-selected="${crew.tab === id ? 'true' : 'false'}" tabindex="${crew.tab === id ? '0' : '-1'}" data-crew-tab="${id}">${CREW_TAB_ICONS[id]}<span>${label}</span>${sectionNotice(id)}</button>`)}
    </div>
    ${crew.error || retrying ? html`<div class="notice error" data-key="crew-error"><span>${crew.error || 'Loading…'}</span> <button type="button" class="link-btn inline" data-retry${busyAttr(retrying)}>${retrying ? 'Trying…' : 'Try again'}</button></div>` : ''}
    <div id="crew-panel" data-key="crew-${crew.tab}" role="tabpanel" aria-labelledby="crew-tab-${crew.tab}">
      ${crew.tab === 'ranking' ? todayStrip() : ''}
      ${crewPanel(crew.tab)}
    </div>`);
  paintProfileBanners(page);
  paintStrength(page);
}

function loadingCard(text) {
  return crew.error ? '' : html`<div class="card skeleton" aria-busy="true"><p>${text}</p></div>`;
}


function requestList(requests, incoming) {
  if (!requests.length) return '';
  const key = incoming ? 'req' : 'sent';
  return html`<h2 class="section-title" data-key="${key}-title">${incoming ? icons.userPlus : icons.envelope}${incoming ? 'Requests' : 'Sent requests'} <span class="muted">${requests.length}</span></h2>
    <div class="friend-cards" data-key="${key}-list">${requests.map(x => html`
      <div class="row row-request friend-card" data-key="${key}-${x.id}" tabindex="-1">
        <div class="request-person">${profileAvatar(senderName(x), 'md', x.userId)}<div><b>${senderName(x)}</b>
          ${x.username && senderName(x) !== x.username ? html`<small>@${x.username}</small>` : !incoming ? html`<small>Awaiting reply</small>` : ''}</div></div>
        <div class="request-actions">${incoming ? html`
          <button type="button" class="btn btn-primary btn-sm" data-accept="${x.id}"${busyAttr(pending.has(x.id))} aria-label="Accept request from ${x.username}">Accept</button>
          <button type="button" class="btn btn-ghost btn-sm" data-decline="${x.id}" data-user="${x.userId}" data-name="${x.username}"${busyAttr(pending.has(x.id))} aria-label="Decline request from ${x.username}">Decline</button>` : html`
          <button type="button" class="btn btn-ghost btn-sm" data-cancel-request="${x.id}"${busyAttr(pending.has(x.id))} aria-label="Cancel request to ${x.username}">Cancel</button>`}
        </div>
      </div>`)}</div>`;
}

function friendsPanel() {
  const f = crew.friendships;
  if (!f) return loadingCard('Loading friends…');
  const live = trainingFriends(f.friends).length;
  return html`
    <form class="input-row friend-form" id="addFriendForm" data-key="add-friend">
      <label class="sr-only" for="friendName">Add a friend by username</label>
      <input class="input" id="friendName" data-section-draft autocomplete="off" autocapitalize="none" spellcheck="false" maxlength="21" placeholder="@username" enterkeyhint="send">
      <button class="btn btn-primary" type="submit"${busyAttr(pending.has('add'))}>${icons.userPlus}Add friend</button>
    </form>
    ${requestList(f.incoming, true)}
    <div class="friends-heading" data-key="friends-title">
      <h2 class="section-title">${icons.users}Friends ${f.friends.length ? html`<span class="muted">${f.friends.length}</span>` : ''}</h2>
      ${live ? html`<button class="link-btn" type="button" data-training-now aria-haspopup="dialog" aria-label="Training now, ${live} ${live === 1 ? 'friend' : 'friends'}">${icons.dumbbell}${live} training now${icons.chevron}</button>` : ''}
    </div>
    ${f.friends.length ? html`<div class="friend-cards" data-key="friends-list">${byRank(f.friends).map((x) => {
      const next = crew.nextWorkouts.find(w => w.user_id === x.userId);
      const status = activityLabel(activityFor(x.userId));
      const score = Array.isArray(crew.leaderboard) && crew.leaderboard.find(row => row.user_id === x.userId);
      const rank = score?.rank_score != null ? rankFromScore(score.rank_score) : null;
      return html`
      <div class="row friend-row friend-card" data-key="friend-${x.id}"${rank ? html` data-rank-color="${rank.color}"` : ''}>
        <button type="button" class="friend-profile-link" data-view-profile="${x.userId}" aria-label="View ${x.username} profile" aria-describedby="member-status-${x.userId}${next ? ' member-next-' + x.userId : ''} friend-score-${x.id}">
          ${presenceAvatar(x.username, 'md', x.userId, status)}
          <span class="row-main">${memberHeading(x.userId,status,html`${x.username}${roleBadge(x.userId)}${trainedMark(score)}`)}
            <span class="friend-activity">${memberStatus(x.userId, status, next)}</span>
          </span>
          <span class="leaderboard-strength friend-strength" title="${rank ? rankText(score.rank_score) : 'Unranked'}">${rankBadge(rank)}
            <span class="leaderboard-score" id="friend-score-${x.id}">${rank ? html`<b class="rank-label">${rank.name}</b><small>${rank.lp} LP</small>` : html`<small>Unranked</small>`}</span>
          </span>
        </button>
      </div>`;
    })}</div>`
      : html`<div class="card empty-inline friends-empty" data-key="no-friends"><span class="big-icon">${icons.users}</span><p>No friends yet</p><p>${f.incoming.length ? 'Accept a request above to add a friend.' : f.outgoing.length ? 'Your friends will appear here when they accept.' : 'Enter a username above to send a request.'}</p></div>`}
    ${requestList(f.outgoing, false)}
    `;
}

function timeText(seconds) {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const hours = Math.floor(total / 3600), minutes = Math.floor((total % 3600) / 60);
  return hours ? (minutes ? `${hours} h ${minutes} min` : `${hours} h`) : `${minutes} min`;
}

function scoreFor(row, board) {
  let value;
  if (board === 'sets') value = row.sets_count;
  else if (board === 'workouts') value = row.workouts_count;
  else if (board === 'gym-time') value = row.total_seconds;
  else if (board === 'rank') value = row.rank_score;
  else if (board === 'streak') value = row.best_streak;
  else if (board === 'body-weight') value = row.weight_kg;
  else if (board.startsWith('exercise:')) value = exerciseBest(row.exercise_bests, board.slice(9)) || null;
  if (value == null || value === '' || !Number.isFinite(Number(value))) return null;
  return Math.max(0, Number(value));
}

function scoreText(value, board) {
  if (board === 'sets' || board === 'workouts') return Number(value).toLocaleString() + ' ' + (value === 1 ? board.slice(0,-1) : board);
  if (board === 'gym-time') return timeText(value);
  if (board === 'rank') return rankText(value);
  if (board === 'streak') return value + (value === 1 ? ' day' : ' days');
  return Number(value).toLocaleString() + ' kg';
}

const boardDescriptions = {
  rank:[icons.medal, 'Compare strength ranks and LP'],
  sets:[icons.list, 'Completed sets excluding warm-ups'],
  workouts:[navIcons.calendar, 'Saved training sessions'],
  'gym-time':[icons.clock, 'Time spent training'],
  streak:[icons.flame, 'Longest training streak'],
  'body-weight':[icons.scale, 'Latest weigh-in · heaviest first'],
};
function leaderboardBoards() {
  const customBoards = (Array.isArray(state.settings.leaderboardExercises) ? state.settings.leaderboardExercises : [])
    .filter((name) => typeof name === 'string' && name.trim()).slice(0, 8);
  return [['rank', 'Strength rank'], ['sets', 'Completed sets'], ['workouts', 'Workouts'], ['gym-time', 'Gym time'], ['streak', 'Best streak'], ['body-weight', 'Body weight'],
    ...customBoards.map((name) => ['exercise:' + name, name])];
}

export function leaderboardRow(r, rank, score, board, activity, next) {
  const status = activityLabel(activity);
  const strengthScore = scoreFor(r, 'rank');
  const strengthRank = strengthScore == null ? null : rankFromScore(strengthScore);
  const strengthLabel = strengthRank ? rankText(strengthScore) : 'Unranked';
  return html`
    <button type="button" class="row leaderboard-row" data-position="${rank}" data-self="${String(r.user_id === me())}" data-key="rank-${r.user_id}" data-view-profile="${r.user_id}" data-name="${r.username}" data-rank-color="${strengthRank?.color || 'var(--line)'}" aria-label="View ${r.username} profile · ${score == null ? 'Unranked' : scoreText(score, board)}" aria-describedby="member-status-${r.user_id}${next ? ' member-next-' + r.user_id : ''}">
      <span class="rank" aria-label="${rank ? 'Rank ' + rank : 'Unranked'}" title="${rank ? 'Rank ' + rank : 'Unranked'}">${rank || '–'}</span>${presenceAvatar(r.username, 'md', r.user_id, status)}
      <span class="leaderboard-identity"><span class="row-main">${memberHeading(r.user_id,status,html`${r.username}${roleBadge(r.user_id)}${trainedMark(r)}`)}
        ${memberStatus(r.user_id, status, next)}</span></span>
      <span class="leaderboard-strength" title="${strengthLabel}">${board === 'rank' ? rankBadge(strengthRank) : ''}<span class="leaderboard-score">${board === 'rank' && strengthRank ? html`<b class="rank-label">${strengthRank.name}</b><small>${strengthRank.lp} LP</small>` : html`<b>${score == null ? '—' : scoreText(score, board)}</b>`}</span></span>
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
  const visible = lb;
  const ranked = visible.map((r) => ({ row: r, score: scoreFor(r, crew.leaderboardBoard) }))
    .filter((x) => x.score != null).sort((a, b) => b.score - a.score || String(a.row.username).localeCompare(String(b.row.username)));
  const unranked = visible.filter((r) => scoreFor(r, crew.leaderboardBoard) == null);
  const row = (r, rank, score) => leaderboardRow(r, rank, score, crew.leaderboardBoard,
    activityFor(r.user_id), r.user_id === me() ? nextPlannedWorkout(state) : crew.nextWorkouts.find(w => w.user_id === r.user_id));
  let position = 0;
  ranked.forEach((entry,index) => {
    if (!index || entry.score !== ranked[index-1].score) position = index+1;
    entry.position = position;
  });
  const mine = ranked.find(x => x.row.user_id === me());
  const [boardIcon,description] = boardDescriptions[crew.leaderboardBoard] || [icons.dumbbell, 'Best weight lifted'];
  return html`
    <section class="card leaderboard-controls" data-key="leaderboard-controls">
      <h2>${mine ? html`<span class="section-symbol">${icons.trophy}Your position</span><small class="leaderboard-you">#${mine.position} of ${ranked.length}</small>` : html`<span class="section-symbol">${icons.trophy}Leaderboard</span>`}</h2>
      <button type="button" class="board-picker" data-leaderboard-picker aria-label="Choose leaderboard" aria-description="${description}" aria-haspopup="dialog">${boardIcon}<b>${boards.find(([id]) => id === crew.leaderboardBoard)[1]}</b>${icons.down}</button>

    </section>
    <div class="ranking" data-key="ranking-list">
      ${ranked.map(x => row(x.row, x.position, x.score))}
      ${unranked.map(r => row(r, 0, null))}
      ${crew.leaderboardBoard === 'sets' && unranked.length ? html`<p class="small muted board-hint">A dash means no set total has been synced yet.</p>` : ''}
      ${account.user && account.profile?.share_scores === false ? html`
        <button type="button" class="row row-btn board-privacy" data-board-privacy>
          <span class="row-main"><b>Your scores are private</b><small>Manage leaderboard sharing</small></span>
          <span class="chev">${icons.chevron}</span>
        </button>` : !visible.length ? html`<p class="muted">No shared scores yet.</p>` : ''}
    </div>`;
}

export function trainingNowCard(training) {
  if (!training.length) return '';
  const shown = training.slice(0,2);
  return html`<button type="button" class="teaser crew-live" data-training-now aria-haspopup="dialog" data-key="crew-live"
    aria-label="Training now, ${training.length} ${training.length === 1 ? 'friend' : 'friends'}">
    <span class="crew-live-avatars" aria-hidden="true">${shown.map(f=>profileAvatar(f.username,'sm',f.userId))}</span>
    <span class="teaser-copy"><b>${training.length} training now</b><small>${shown.map(f=>f.username).join(', ')}${training.length > shown.length ? ' +' + (training.length-shown.length) : ''}</small></span>
    <span class="chev">${icons.chevron}</span>
  </button>`;
}

const trainingSignature = () => JSON.stringify(trainingFriends(crew.friendships?.friends).map(x=>[x.userId,x.workout]));

// Above the leaderboard: who is training now, friend requests and the next gym date.
function todayStrip() {
  const friends = crew.friendships?.friends || [];
  const training = trainingFriends(friends);
  const incoming = crew.friendships?.incoming.length || 0;
  const first = crew.friendships?.incoming[0];
  const date = gymDatesTeaser();
  if (!training.length && !incoming && !date) return '';
  return html`<section class="crew-today" data-key="crew-today" aria-label="Today with friends">
    ${trainingNowCard(training)}
    ${incoming ? html`<button type="button" class="teaser crew-requests" data-crew-jump="friends" data-key="crew-requests">${senderAvatar(senderName(first),first.userId)}
      <span class="teaser-copy"><b>${senderName(first)}</b><small>${pendingLabel(incoming,'request')}</small></span><span class="chev">${icons.chevron}</span></button>` : ''}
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
  const ok = await act(id, () => socialActions().removeFriendship(id), kind === 'friend' ? 'Friend removed.' : 'Request declined.');
  if (ok) {
    refreshCrew();
    if (kind === 'friend' && demoViewer()) refreshGymDates();
  }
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
    if (demoViewer()) {
      openDemoProfile(userId, friend ? () => removeOrBlock(friend.id, userId, friend.username, 'friend') : null);
      return;
    }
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
  on(page, 'click', '[data-board-privacy]', () => emit('gym:open-score-sharing'));
  on(page, 'click', '[data-training-now]', () => openTrainingRoster(me,()=>crew.friendships?.friends || []));
  listen('gym:presence', () => {
    if (currentPage()==='crew' && ['ranking','friends'].includes(crew.tab) && trainingKey !== trainingSignature()) renderCrew();
  });
  on(page, 'click', '[data-gd-open]', () => emit('gym:open-dates'));
  on(page, 'click', '[data-crew-jump]', (e, b) => {
    const previous = crew.tab;
    crew.tab = b.dataset.crewJump;
    renderCrew();
    loadTabData(previous);
    $('crew-tab-' + crew.tab)?.focus({ preventScroll: true });
  });
  on(page, 'click', '[data-add-friend-open]', () => {
    const previous = crew.tab;
    if (previous !== 'friends') { crew.tab = 'friends'; renderCrew(); loadTabData(previous); }
    const input = $('friendName'); input?.scrollIntoView({ block: 'center', behavior: 'smooth' }); input?.focus({ preventScroll: true });
  });
  on(page, 'click', '[data-back-announcements]', () => closeCrewAnnouncements());
  on(page, 'click', '[data-crew-tab]', (e, b) => {
    if(!SECTIONS.some(([id])=>id===b.dataset.crewTab))return;
    if (b.dataset.crewTab === 'announcements') { showCrewAnnouncements(); return; }
    const previous = crew.tab;
    if (!switchSectionTab(b, () => { crew.tab = b.dataset.crewTab; renderCrew(); })) return;
    $('crew-tab-' + crew.tab)?.focus({ preventScroll: true });
    loadTabData(previous);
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
      body: html`<div class="board-options" role="listbox" aria-label="Leaderboard category">${boards.map(([id,label]) => {
        const [icon, description] = boardDescriptions[id] || [icons.dumbbell, 'Best weight lifted'];
        const selected = id === crew.leaderboardBoard;
        return html`<button type="button" class="board-option${selected ? ' selected' : ''}" role="option" aria-selected="${String(selected)}" data-board="${id}" tabindex="${selected ? '0' : '-1'}">
          <span class="board-symbol" aria-hidden="true">${icon}</span>
          <span class="row-main"><b>${label}</b><small>${description}</small></span>
        </button>`;
      })}</div>`,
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
      if (!uid || me() !== uid) return;
      let message = '';
      const ok = await act('add', async () => { const r = await socialActions().sendFriendRequest(name); message = r.data; return r; });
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
    const uid = me(), later = toastLater();
    addQueue = addQueue.then(() => sendRequest(name, uid, later)).catch(() => {});
  });
  // A pretend request from the preview test tools is handled here, never sent.
  on(page, 'click', '[data-accept="preview-request"], [data-decline="preview-request"]', (e, b) => {
    e.stopImmediatePropagation();
    crew.friendships.incoming = crew.friendships.incoming.filter(r => r.id !== 'preview-request');
    updateBadge(); renderCrew(); toast(b.dataset.accept ? 'You are now friends. (Test request, nothing was sent.)' : 'Request declined. (Test request.)');
  });
  on(page, 'click', '[data-accept]', async (e, b) => { if (await act(b.dataset.accept, () => socialActions().acceptRequest(b.dataset.accept), 'You are now friends.')) refreshCrew(); });
  on(page, 'click', '[data-decline]', (e, b) => removeOrBlock(b.dataset.decline, b.dataset.user, b.dataset.name, 'request'));
  on(page, 'click', '[data-cancel-request]', async (e, b) => { if (await act(b.dataset.cancelRequest, () => socialActions().removeFriendship(b.dataset.cancelRequest), 'Request cancelled.')) refreshCrew(); });
  listen('gym:scores-updated', () => {
    if (showingScores()) {
      if (demoViewer()) renderCrew();
      else loadLeaderboard(true);
    } else if (leaderboardRequest) leaderboardRequest.stale = true;
  });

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
  initPresence(showingScores);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden || !account.user) return;
    refreshCrew();
    if (showingScores()) refreshPresence();
    if (currentPage() === 'crew') loadTabData();
  });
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
  if (showingScores()) refreshPresence();
  loadTabData();
}

listen('gym:pictures', () => { if (currentPage() === 'crew') renderCrew(); });

listen('gym:banners', () => { if (currentPage() === 'crew') renderCrew(); });

listen('gym:announcements',()=>{
  updateBadge();
  if(currentPage()==='crew') renderCrew();
});
listen('gym:announcements-read', () => updateBadge());
listen('gym:roles',()=>{if(currentPage()==='crew')renderCrew();});
listen('gym:dates', () => {
  updateBadge();
  // The dates indicator and the leaderboard teaser are visible outside the dates panel.
  if (currentPage() === 'crew' && crew.tab !== 'announcements') renderCrew();
});
// Only reveal rows returned by this account's normal, authorized list reads.
// Never fetch arbitrary IDs from a link or focus an Accept / Decline button.
async function openSocialNotice(kind, id) {
  const notice = openingNotice = { id, owner: me() };
  closeCrewAnnouncements(false, true);
  const dates = kind === 'dates', friend = kind === 'friends';
  const tab = dates ? 'dates' : 'friends';
  const previous = crew.tab;
  crew.tab = tab;
  const initialLoad = loadingFor === me() && crew.loadedFor !== me() && loading;
  const ready = dates ? refreshGymDates(id) : initialLoad || refreshCrew();
  if (currentPage() === 'crew') {
    renderCrew();
    if (!dates) loadTabData(previous);
  } else go('crew');
  await ready;
  if (openingNotice !== notice) return;
  openingNotice = null;
  if (notice.owner !== me() || currentPage() !== 'crew' || crew.tab !== tab) return;
  const page = $('page-crew');
  const key = (dates ? 'gd-' : 'req-') + id;
  const row = id && (friend
    ? page.querySelector(`.friend-row .friend-profile-link[data-view-profile="${CSS.escape(id)}"]`)
    : page.querySelector(`${dates ? '.gd-card' : '.row-request'}[data-key="${CSS.escape(key)}"]`));
  if (row) {
    row.focus({ preventScroll: true });
    row.scrollIntoView({ block: 'center', behavior: 'instant' });
  } else {
    $('crew-tab-' + tab)?.focus();
    if (id && !(dates ? page.querySelector('.gd-panel .notice') : crew.error)) {
      toast(dates ? 'This gym date is no longer available.' : friend ? 'This person is no longer on your friends list.' : 'This friend request is no longer pending.');
    }
  }
}
listen('gym:open-dates', event => openSocialNotice('dates', event.detail?.dateId));
listen('gym:open-requests', event => openSocialNotice('requests', event.detail?.requestId));
listen('gym:open-friends', event => openSocialNotice('friends', event.detail?.friendId));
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
  if (!account.user) { go('crew'); return; }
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

export function onCrewHidden() { openingNotice = null; announcementMotion?.cancel(); closeCrewAnnouncements(false,true); }
listen('gym:open-announcements', showCrewAnnouncements);
