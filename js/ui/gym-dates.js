import { formChoice } from './choice.js';
// Gym dates: tell your friends when you're going to the gym so they can join.
// Friends → Gym dates lists live, today, tomorrow and later dates; each one can
// be answered (Going / Later / Maybe / Can't), checked into once you're there, and the
// host can cancel it. Under each date a short comment thread lets people clarify
// things ("I'll come 30 min later"). A card on Today shows your next date or open invites.
import { html, on, toast, toastLater, haptic, busyAttr } from '../core/dom.js';
import { emit, listen } from '../core/store.js';
import { fmtTime, relativeDay, relativeFromNow } from '../core/dates.js';
import { state } from '../state.js';
import { account } from '../cloud/sync.js';
import { locationField } from './preferences.js';
import { locationById } from '../domain/locations.js';
import { isQuiet } from '../domain/reminders.js';
import * as api from '../cloud/gym-dates.js';
import { demoDates, demoViewer } from '../cloud/demo-social.js';
import { DURATIONS, phase, canCheckIn, startOf, endOf, quickStartTime, validateDraft, groupDates, unanswered } from '../domain/gym-dates.js';
import { openSheet, confirmDialog } from './sheet.js';
import { profileAvatar, senderName, senderAvatar } from './profile-banner.js';
import { loadProfilePictures } from '../cloud/profile-pictures.js';
import { icons } from './icons.js';

let data = null, error = '', loading = null, owner = null, friendsOf = () => [], missing = false;
let openingDate = null;
// Keep the first positive reply per hosted invitation, including after a
// change of mind. Only active invitations from the current account survive.
let acceptedInvites = new Set();
let lastDateLoad = 0;
const expanded = new Set(), sending = new Set(); // date ids: all comments shown / a comment on its way
const replying = new Map(); // date id → current request, scoped to the viewer
const me = () => account.user?.id || demoViewer();
const datesApi = () => demoViewer() ? demoDates : api;
const changed = () => emit('gym:dates');

export function refreshGymDates(dateId) {
  const user = me();
  if (!user || (!account.ready && !demoViewer())) return Promise.resolve();
  if (typeof dateId === 'string') openingDate = dateId;
  if (loading?.user === user) return loading.promise;
  if (owner !== user) { owner = user; data = null; error = ''; }
  lastDateLoad = Date.now();
  // An alert can arrive during the initial account read. Wait for that same
  // list so a still-loading invitation isn't mistaken for a deleted one.
  const promise = loadGymDates(user).finally(() => {
    if (loading?.promise !== promise) return;
    loading = null;
    openingDate = null;
    changed();
  });
  loading = { user, promise };
  return promise;
}

async function loadGymDates(user) {
  try {
    const r = await datesApi().loadDates();
    if (me() !== user || (!account.ready && !demoViewer())) return;
    missing = !!r.missing;
    if (r.error && !r.missing) error = r.error;
    else {
      const before = data?.comments;
      const known = data && new Set(data.dates.map(date=>date.id));
      error = ''; data = r.data || { dates: [], rsvps: [], counts: {}, invites: [], comments: null };
      if (!demoViewer()) checkGuestReplies(user,known);
      // Private invitations become visible on an UPDATE after the date was
      // created. Compare authorized results instead of relying on INSERT.
      if (known && !demoViewer() && state.settings.dateAlerts !== false) {
        for (const date of unanswered(data.dates,data.rsvps,user)) {
          if (!known.has(date.id) && date.id !== openingDate) notifyDate(date,user);
        }
      }
      // A failed comment load keeps what was shown; a missing table (no migration yet) hides them.
      if (data.commentState === 'error') data.comments = before || null;
    }
  } catch { if (me() === user) error = 'Could not load gym dates. Check your connection.'; }
}

const myReply = d => data?.rsvps.find(r => r.date_id === d.id && r.user_id === me());
const nameOf = id => id === me() ? 'You' : '@' + (friendsOf().find(f => f.userId === id)?.username || data?.rsvps.find(r => r.user_id === id)?.user?.username || 'friend');
const hostName = d => d.host_id === me() ? 'You' : senderName(friendsOf().find(f=>f.userId===d.host_id) || d.host);

/** Friend dates that still need my answer (for the Friends badge and tab dot). */
export function openInvites() { return data && me() ? unanswered(data.dates, data.rsvps, me()).length : 0; }
function myNext() {
  if (!data || !me()) return null;
  return data.dates.find(d => ['live', 'upcoming'].includes(phase(d)) && (d.host_id === me() || ['going', 'late', 'maybe'].includes(myReply(d)?.status))) || null;
}

// Who answered what, by name. The host sees every answer; others see their friends' answers
// and a count for the rest (from gym_date_counts; "late" is counted only by servers that know it).
function answers(d, c) {
  const groups = [['going', 'Going'], ['late', 'Coming later'], ['maybe', 'Maybe'], ['no', 'Can’t go']].map(([status, label]) => {
    const people = data.rsvps.filter(r => r.date_id === d.id && r.status === status);
    const total = Math.max(people.length, status === 'no' ? 0 : (c[status] || 0));
    return { status, label, people, others: total - people.length };
  }).filter(g => g.people.length || g.others);
  if (!groups.length) return html`<small class="muted">${icons.users}No replies yet</small>`;
  return groups.map(g => html`<div class="gd-answer" data-status="${g.status}"><small class="gd-answer-label">${g.label} · ${g.people.length + g.others}</small>
    <div class="gd-names">${g.people.map(r => html`<span class="gd-name">${profileAvatar(r.user?.username || '?', 'xs', r.user_id)}<span>${nameOf(r.user_id)}</span>${r.checked_in_at ? html`<span class="gd-there" title="At the gym now">${icons.check}</span>` : ''}</span>`)}${g.others ? html`<span class="gd-name muted">+${g.others} more</span>` : ''}</div></div>`);
}

// Value, button text, spoken label. "Later": going, but arriving after the others.
const REPLIES = [['going', 'Going', 'Going'], ['late', 'Later', 'Coming later'], ['maybe', 'Maybe', 'Maybe'], ['no', 'Can’t', 'Can’t go']];

// Comments: the latest few, oldest first, then one line to write. Hidden while
// the server has no comments table (data.comments is null).
const LATEST = 5;
const ago = iso => { const t = relativeFromNow(new Date(iso)); return t === 'now' || t.startsWith('in ') ? 'just now' : t; };
function commentRow(c) {
  const mine = c.user_id === me(), name = c.user?.username || nameOf(c.user_id).replace(/^@/, '');
  return html`<li class="gd-comment" data-key="gdc-${c.id}">${profileAvatar(mine ? account.profile?.username || name : name, 'xs', c.user_id)}
    <div class="gd-comment-main"><p class="gd-comment-meta"><b>${mine ? 'You' : '@' + name}</b><time datetime="${c.created_at}">${ago(c.created_at)}</time></p><p class="gd-comment-text">${c.body}</p></div>
    ${mine ? html`<button type="button" class="icon-btn sm gd-comment-delete" data-gd-comment-delete="${c.id}" aria-label="Delete your comment">${icons.x}</button>` : ''}</li>`;
}
function comments(d) {
  if (!Array.isArray(data.comments)) return '';
  const all = data.comments.filter(c => c.date_id === d.id), open = expanded.has(d.id);
  const shown = open ? all : all.slice(-LATEST);
  return html`<section class="gd-chat" aria-label="Comments">
    ${all.length > LATEST ? html`<button type="button" class="link-btn gd-chat-more" data-gd-comments-all="${d.id}" aria-expanded="${open ? 'true' : 'false'}">${open ? 'Show latest only' : `Show all ${all.length} comments`}</button>` : ''}
    ${shown.length ? html`<ul class="gd-comments">${shown.map(commentRow)}</ul>` : ''}
    <form class="gd-chat-form input-row" data-gd-comment-form="${d.id}"><input class="input" name="comment" maxlength="${api.COMMENT_MAX}" placeholder="Write a comment…" autocomplete="off" enterkeyhint="send" aria-label="Comment on this gym date"><button type="submit" class="btn btn-primary btn-sm"${busyAttr(sending.has(d.id))}>Send</button></form>
  </section>`;
}

function dateCard(d, group) {
  const p = phase(d), mine = d.host_id === me(), reply = myReply(d), c = data.counts[d.id] || {};
  const checkIn = canCheckIn(d) && (mine || ['going', 'late'].includes(reply?.status)) && !reply?.checked_in_at;
  const start = startOf(d), day = relativeDay(start), hours = fmtTime(start) + '–' + fmtTime(endOf(d));
  const groupedByDay = group === 'today' || group === 'tomorrow';
  return html`<article class="card gd-card${p === 'live' ? ' is-live' : ''}" data-key="gd-${d.id}" aria-label="${day} · ${hours}" tabindex="-1">
    <header class="gd-head">
      <div class="gd-when"><b>${icons.clock}${groupedByDay ? hours : day + ' · ' + hours}</b>${p === 'live' ? html`<span class="gd-live">Live now</span>` : ''}</div>
      ${mine ? html`<button type="button" class="icon-btn sm" data-gd-cancel="${d.id}" aria-label="Cancel this gym date">${icons.x}</button>` : ''}
    </header>
    <div class="gd-host">${senderAvatar(hostName(d),d.host_id)}<span>${mine ? 'You’re hosting' : hostName(d) + (d.invite_only ? ' invited you' : ' is going')}${d.workout ? html` · <b>${d.workout}</b>` : ''}</span></div>
    ${d.gym ? html`<p class="gd-note">${icons.pin}<span>${d.gym}</span></p>` : ''}
    ${d.note ? html`<p class="gd-note">${icons.note}<span>${d.note}</span></p>` : ''}
    <div class="gd-answers">${answers(d, c)}${d.invite_only ? html`<small class="muted">${icons.padlock}Invite only</small>` : ''}</div>
    ${checkIn ? html`<button type="button" class="btn btn-primary btn-block gd-checkin" data-gd-checkin="${d.id}">${icons.check} I’m at the gym</button>` : ''}
    ${reply?.checked_in_at ? html`<p class="gd-here">${icons.check} You checked in at ${fmtTime(new Date(reply.checked_in_at))}</p>` : ''}
    ${mine ? '' : html`<div class="gd-reply" role="group" aria-label="Your answer" aria-busy="${replying.has(d.id) ? 'true' : 'false'}">${REPLIES.map(([v, l, full]) => html`<button type="button" data-gd-reply="${v}" data-gd-id="${d.id}" aria-label="${full}" aria-pressed="${reply?.status === v ? 'true' : 'false'}"${busyAttr(replying.has(d.id))}>${l}</button>`)}</div>`}
    ${comments(d)}
  </article>`;
}

export function gymDatesPanel() {
  if (owner !== me()) { owner = me(); data = null; error = ''; }
  if (!data && !error && !loading) queueMicrotask(refreshGymDates);
  const groups = data ? groupDates(data.dates) : null;
  const sections = groups ? [['live', 'Happening now'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['later', 'Coming up']].filter(([k]) => groups[k].length) : [];
  return html`<section class="gd-panel" aria-label="Gym dates">
    <div class="gd-actions"><button type="button" class="btn btn-soft" data-gd-new="0">${icons.clock} Going now</button><button type="button" class="btn btn-primary" data-gd-new="plan">${icons.plus} Plan a gym date</button></div>
    ${missing ? html`<div class="notice">Gym dates aren’t available on this server yet.</div>` : ''}
    ${error ? html`<div class="notice error" role="status">${error} <button type="button" class="link-btn inline" data-gd-refresh>Try again</button></div>` : ''}
    ${!data && !error ? html`<div class="card skeleton" aria-busy="true"><p>Loading gym dates…</p></div>` : ''}
    ${data && !sections.length ? html`<div class="card gd-empty"><span class="big-icon">${icons.users}</span><h2>Train together</h2>
      <ol class="gd-steps"><li><b>Post when you’re going</b> – tap Going now, or plan a time and workout.</li><li><b>Friends answer</b> – Going, Later, Maybe or Can’t. You see who’s coming and who’s coming later.</li><li><b>Check in at the gym</b> – everyone sees who’s there now.</li></ol></div>` : ''}
    ${sections.map(([k, label]) => html`<h2 class="section-title" data-key="gd-t-${k}">${label}</h2>${groups[k].map(d => dateCard(d, k))}`)}
  </section>`;
}

/** Card on Today: your next gym date, or friends' dates waiting for your answer. */
export function gymDatesTeaser() {
  if (!me() || !data) return '';
  const next = myNext(), pending = unanswered(data.dates,data.rsvps,me()), open = pending.length;
  if (!next && !open) return '';
  if (next) return html`<button type="button" class="teaser gd-teaser" data-gd-open data-key="gd-teaser">
    ${next.host_id === me() ? html`<span class="teaser-icon">${icons.users}</span>` : senderAvatar(hostName(next),next.host_id)}
    <span class="teaser-copy"><small>${phase(next) === 'live' ? 'Gym date · live now' : 'Next gym date'}</small><b>${relativeDay(startOf(next))} ${fmtTime(startOf(next))}${next.workout ? ' · ' + next.workout : ''}</b>
      <small>${hostName(next)}${(data.counts[next.id]?.going) ? ' · ' + data.counts[next.id].going + ' going' : ''}</small></span><span class="chev">${icons.chevron}</span></button>`;
  const first = pending[0], host = hostName(first);
  return html`<button type="button" class="teaser gd-teaser" data-gd-open data-key="gd-teaser">${senderAvatar(host,first.host_id)}
    <span class="teaser-copy"><small>Gym dates</small><b>${host}${first.invite_only ? ' invited you' : ' is going to the gym'}</b><small>${relativeDay(startOf(first))} · ${fmtTime(startOf(first))}${open > 1 ? ` · +${open - 1} more` : ''}</small></span><span class="chev">${icons.chevron}</span></button>`;
}

/** Plan a gym date with one friend already picked (from their profile). */
export function inviteToGymDate(userId) { return openDateSheet('plan', userId); }

async function openDateSheet(quick, inviteId = '') {
  const now = new Date(), friends = friendsOf();
  const today = state.schedule[(now.getDay() + 6) % 7];
  // Picker state: a day from the strip and a time of day in minutes (15-minute steps).
  const days = Array.from({ length: 14 }, (_, i) => { const d = new Date(now); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return d; });
  const earliest = () => { const t = quickStartTime(15, new Date()); t.setMinutes(Math.ceil(t.getMinutes() / 15) * 15); return t; };
  const nowMin = now.getHours() * 60 + now.getMinutes();
  let day = nowMin < 21 * 60 ? 0 : 1, minutes = day ? 18 * 60 : Math.max(18 * 60, Math.ceil((nowMin + 30) / 15) * 15), duration = 90;
  const TIMES = [[7 * 60, 'Morning'], [12 * 60, 'Noon'], [17 * 60, 'After work'], [19 * 60, 'Evening']];
  const startAt = () => { const t = new Date(days[day]); t.setMinutes(minutes); return t; };
  const tooEarly = (d, m) => { if (d) return false; const t = new Date(days[0]); t.setMinutes(m); return t < earliest(); };
  const dayLabel = (d, i) => i === 0 ? 'Today' : i === 1 ? 'Tmrw' : d.toLocaleDateString(undefined, { weekday: 'short' });
  const chip = (attr, value, label, on) => html`<button type="button" class="chip${on ? ' on' : ''}" ${attr}="${value}" aria-pressed="${on ? 'true' : 'false'}">${label}</button>`;
  const summary = () => { const s = startAt(), e = new Date(s.getTime() + duration * 60000); return relativeDay(s) + ' · ' + fmtTime(s) + '–' + fmtTime(e); };
  const result = await openSheet({
    title: quick === 0 ? 'Going to the gym now' : 'Plan a gym date',
    subtitle: demoViewer() ? 'Local demo only. No invitations will be sent.' : 'Only your friends can see it.',
    className: 'date-sheet',
    body: html`
      ${quick === 0 ? '' : html`<div class="field gd-picker"><span>Day</span>
        <div class="gd-days" role="group" aria-label="Day">${days.map((d, i) => html`<button type="button" class="gd-day${i === day ? ' on' : ''}" data-gd-day="${i}" aria-pressed="${i === day ? 'true' : 'false'}"><small>${dayLabel(d, i)}</small><b>${d.getDate()}</b><small>${d.toLocaleDateString(undefined, { month: 'short' })}</small></button>`)}</div></div>
      <div class="field gd-picker"><span>Time</span>
        <div class="gd-time"><button type="button" class="icon-btn" data-gd-step="-15" aria-label="15 minutes earlier">${icons.minus}</button><output class="gd-time-value" aria-live="polite">${fmtTime(startAt())}</output><button type="button" class="icon-btn" data-gd-step="15" aria-label="15 minutes later">${icons.plus}</button></div>
        <div class="gd-times">${TIMES.map(([m, label]) => html`<button type="button" class="gd-tchip${m === minutes ? ' on' : ''}" data-gd-time="${m}"${tooEarly(day, m) ? html` disabled` : ''}><small>${label}</small><b>${fmtTime(new Date(2000, 0, 1, 0, m))}</b></button>`)}</div></div>`}
      <div class="field"><span>How long</span><div class="chips wrap">${DURATIONS.map(m => chip('data-gd-duration', m, m < 60 ? m + ' min' : m / 60 + ' h', m === duration))}</div></div>
      ${formChoice('Workout','workout',[['','Just training'],...Object.keys(state.workouts).map(w=>[w,w])],today || '')}
      ${locationField(true)}
      <label class="field"><span>Note</span><input class="input" name="note" maxlength="200" placeholder="Meet at the entrance…" autocomplete="off"></label>
      ${friends.length ? html`<fieldset class="field gd-who"><legend>Who can see it</legend>
        <div class="chips wrap">${chip('data-gd-who', 'all', 'All friends', true)}${chip('data-gd-who', 'some', 'Pick friends', false)}</div>
        <div class="gd-picks" hidden>${friends.map(f => html`<label class="gd-pick"><span class="check"><input type="checkbox" name="invite" value="${f.userId}"><span aria-hidden="true">${icons.check}</span></span>${profileAvatar(f.username, 'xs', f.userId)}<span>@${f.username}</span></label>`)}</div></fieldset>`
        : html`<p class="muted small">Add friends first: nobody sees a gym date until you have friends.</p>`}
      ${quick === 0 ? '' : html`<p class="gd-summary">${icons.clock}<span>${summary()}</span></p>`}
      <p class="form-error" aria-live="polite"></p>`,
    actions: [{ label: 'Cancel', tone: 'ghost', value: null }, { label: quick === 0 ? 'Post: I’m going now' : 'Post gym date', tone: 'primary', onClick: (finish, sheet, button) => submit(finish, sheet, button) }],
    onMount(sheet) {
      const select = (attr, el) => sheet.querySelectorAll(`[${attr}]`).forEach(x => { x.classList.toggle('on', x === el); x.setAttribute('aria-pressed', String(x === el)); });
      // Repaints the picker after any change; a time already gone today moves to the earliest free slot.
      const paint = () => {
        if (quick === 0) return;
        if (tooEarly(day, minutes)) { const t = earliest(); if (t.getDate() !== days[0].getDate()) { day = 1; } else minutes = t.getHours() * 60 + t.getMinutes(); }
        sheet.querySelectorAll('[data-gd-day]').forEach(b => { const on = +b.dataset.gdDay === day; b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); });
        sheet.querySelectorAll('[data-gd-time]').forEach(b => { b.classList.toggle('on', +b.dataset.gdTime === minutes); b.disabled = tooEarly(day, +b.dataset.gdTime); });
        sheet.querySelector('.gd-time-value').textContent = fmtTime(startAt());
        sheet.querySelector('[data-gd-step="-15"]').disabled = tooEarly(day, minutes - 15) || minutes < 15;
        sheet.querySelector('[data-gd-step="15"]').disabled = minutes >= 23 * 60 + 45;
        sheet.querySelector('.gd-summary span').textContent = summary();
      };
      sheet.addEventListener('click', e => {
        const dd = e.target.closest('[data-gd-day]'), t = e.target.closest('[data-gd-time]'), st = e.target.closest('[data-gd-step]');
        const d = e.target.closest('[data-gd-duration]'), w = e.target.closest('[data-gd-who]');
        if (dd) { day = +dd.dataset.gdDay; dd.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'smooth' }); haptic(8); }
        if (t && !t.disabled) { minutes = +t.dataset.gdTime; haptic(8); }
        if (st && !st.disabled) { minutes = Math.min(23 * 60 + 45, Math.max(0, minutes + +st.dataset.gdStep)); haptic(6); }
        if (d) { duration = +d.dataset.gdDuration; select('data-gd-duration', d); }
        if (w) { select('data-gd-who', w); sheet.querySelector('.gd-picks').hidden = w.dataset.gdWho !== 'some'; }
        if (dd || t || st || d) paint();
      });
      const invite = inviteId && sheet.querySelector(`[name=invite][value="${CSS.escape(inviteId)}"]`);
      if (invite) { invite.checked = true; const some = sheet.querySelector('[data-gd-who="some"]'); if (some) { select('data-gd-who', some); sheet.querySelector('.gd-picks').hidden = false; } }
      paint();
    },
  });
  async function submit(finish, sheet, button) {
    const field = n => sheet.querySelector(`[name=${n}]`), err = sheet.querySelector('.form-error');
    const startsAt = quick === 0 ? new Date() : startAt();
    const draft = { startsAt, duration, gym: locationById(field('locationId').value)?.name, note: field('note').value };
    const some = sheet.querySelector('[data-gd-who="some"]')?.getAttribute('aria-pressed') === 'true';
    const inviteIds = some ? [...sheet.querySelectorAll('[name=invite]:checked')].map(x => x.value) : [];
    const problem = validateDraft(draft) || (some && !inviteIds.length ? 'Pick at least one friend.' : '');
    if (problem) { err.textContent = problem; return; }
    if (button.getAttribute('aria-disabled') === 'true') return;
    const label = button.textContent; button.setAttribute('aria-disabled', 'true'); button.textContent = 'Posting…';
    const later = toastLater();
    const r = await datesApi().createDate({ ...draft, workout: field('workout').value, inviteIds });
    button.removeAttribute('aria-disabled'); button.textContent = label;
    if (!sheet.isConnected) { if (!r.error) later('Gym date posted.'); refreshGymDates(); return; }
    if (r.error) { err.textContent = r.error; return; }
    finish(true);
  }
  if (result) { haptic(20); toast(demoViewer() ? 'Gym date saved to this preview.' : quick === 0 ? 'Posted. Friends can see you’re at the gym.' : 'Gym date posted. Friends can join now.', { tone: 'accent' }); refreshGymDates(); }
}

const invitationKey = row => row.date_id + ':' + row.user_id;
const attending = reply => reply.status === 'going' || reply.status === 'late';

function checkGuestReplies(user, known) {
  const hosted = new Map(data.dates.filter(date => date.host_id === user && date.invite_only &&
    ['live', 'upcoming'].includes(phase(date))).map(date => [date.id, date]));
  const invited = new Set(data.invites.filter(row => hosted.has(row.date_id)).map(invitationKey));
  acceptedInvites = new Set(known ? [...acceptedInvites].filter(key => invited.has(key)) : []);
  const canAlert = known && state.settings.dateAlerts !== false && !isQuiet(state.settings);
  for (const reply of data.rsvps) {
    const key = invitationKey(reply);
    if (reply.user_id === user || !attending(reply) || !invited.has(key) || acceptedInvites.has(key)) continue;
    acceptedInvites.add(key);
    // Seed existing acceptances silently, including an already-opened push.
    if (!canAlert || !known.has(reply.date_id) || reply.checked_in_at || reply.date_id === openingDate) continue;
    const date = hosted.get(reply.date_id), guest = reply.user_id;
    const name = senderName(friendsOf().find(f => f.userId === guest) || reply.user);
    void loadProfilePictures([guest]);
    const isCurrent = () => user === me() && account.ready && acceptedInvites.has(key) &&
      ['live', 'upcoming'].includes(phase(date)) && data?.rsvps.some(row => invitationKey(row) === key && attending(row));
    toast(`${name} accepted your gym invite · ${relativeDay(startOf(date))} at ${fmtTime(startOf(date))}`, {
      leading: () => senderAvatar(name, guest), isCurrent, tone: 'accent', background: true,
      action: {label:'See', shortcut:false, onClick() {
        if (isCurrent()) emit('gym:open-dates', {dateId: date.id});
      }},
    });
  }
}

function notifyDate(date,user) {
  void loadProfilePictures([date.host_id]);
  const host = hostName(date), when = startOf(date), day = relativeDay(when);
  const isCurrent = () => user === me() && account.ready && data &&
    unanswered(data.dates,data.rsvps,user).some(other=>other.id===date.id);
  toast(`${host} ${date.invite_only ? 'invited you to the gym' : 'is going to the gym'} ${/^(Today|Tomorrow)$/.test(day) ? day.toLowerCase() : 'on ' + day} at ${fmtTime(when)}`,
    { leading:()=>senderAvatar(host,date.host_id), isCurrent, tone: 'accent', ms: 4500, background: true,
      action: { label: 'See', shortcut: false, onClick: () => { if (isCurrent()) emit('gym:open-dates', {dateId: date.id}); } } });
}

let realtimeFor = null;
function ensureRealtime() {
  if (!account.user || !account.ready || missing) { if (realtimeFor) { api.unsubscribe(); realtimeFor = null; } return; }
  if (realtimeFor === me()) return;
  realtimeFor = me();
  let timer = null;
  api.subscribe(() => {
    clearTimeout(timer); timer = setTimeout(refreshGymDates, 400);
  }, () => refreshGymDates());
}

async function run(button, work, done) {
  if (button.getAttribute('aria-disabled') === 'true') return;
  button.setAttribute('aria-disabled', 'true');
  const r = await work();
  button.removeAttribute('aria-disabled');
  if (r.error) { toast(r.error, { tone: 'error' }); return; }
  if (done) toast(done);
  refreshGymDates();
}

export function initGymDates(root, { friends }) {
  friendsOf = friends;
  on(root, 'click', '[data-gd-new]', (e, b) => openDateSheet(b.dataset.gdNew === '0' ? 0 : 'plan'));
  on(root, 'click', '[data-gd-refresh]', refreshGymDates);
  on(root, 'click', '[data-gd-reply]', async (e, b) => {
    const {gdId:id,gdReply:status} = b.dataset, user = me();
    if (!user || owner !== user || replying.has(id)) return;
    // Keep both the selected answer and the invitation count at their confirmed values.
    const request = {user};
    replying.set(id, request);
    const current = () => me() === user && replying.get(id) === request;
    changed();
    try {
      const r = await datesApi().reply(id, status);
      if (!current()) return;
      if (r.error) { toast(r.error, {tone:'error'}); return; }
      if (r.fallback) toast('Saved as Going. Later isn’t available on the server yet.');
      else if (status === 'late' && !demoViewer()) toast('Friends will know you’re coming later.');
      else if (status === 'going') toast('See you there.');
      // A list read started before the write can still contain the old answer.
      if (loading?.user === user) await loading.promise;
      if (current()) await refreshGymDates();
    } catch {
      if (current()) toast('Could not confirm your answer. Refresh and try again.', {tone:'error'});
    } finally {
      if (replying.get(id) === request) {
        replying.delete(id);
        if (me() === user) changed();
      }
    }
  });
  on(root, 'click', '[data-gd-comments-all]', (e, b) => {
    const id = b.dataset.gdCommentsAll;
    if (expanded.has(id)) expanded.delete(id); else expanded.add(id);
    changed();
  });
  on(root, 'submit', '[data-gd-comment-form]', async (e, form) => {
    e.preventDefault();
    const id = form.dataset.gdCommentForm, input = form.querySelector('input'), text = input.value.trim();
    if (!text) { input.focus(); return; }
    if (sending.has(id)) return;
    sending.add(id); changed();
    const r = await datesApi().postComment(id, text);
    sending.delete(id);
    if (r.missing && data) data.comments = null; // the server lost the table: hide quietly
    else if (r.error) toast(r.error, { tone: 'error' });
    else {
      if (Array.isArray(data?.comments) && !data.comments.some(c => c.id === r.data.id)) data.comments.push(r.data);
      // The form may have been re-rendered meanwhile: clear the live field, unless it holds new text.
      const field = root.querySelector(`[data-gd-comment-form="${CSS.escape(id)}"] input`);
      if (field && field.value.trim() === text) field.value = '';
    }
    changed();
  });
  on(root, 'click', '[data-gd-comment-delete]', async (e, b) => {
    if (b.getAttribute('aria-disabled') === 'true') return;
    const id = b.dataset.gdCommentDelete;
    b.setAttribute('aria-disabled', 'true');
    const r = await datesApi().deleteComment(id);
    b.removeAttribute('aria-disabled');
    if (r.error) { toast(r.error, { tone: 'error' }); return; }
    if (Array.isArray(data?.comments)) data.comments = data.comments.filter(c => c.id !== id);
    changed();
    toast('Comment deleted.');
  });
  on(root, 'click', '[data-gd-checkin]', (e, b) => { haptic(20); run(b, () => datesApi().checkIn(b.dataset.gdCheckin), demoViewer() ? 'Checked in on this device.' : 'Checked in. Friends can see you’re there.'); });
  on(root, 'click', '[data-gd-cancel]', async (e, b) => {
    if (!await confirmDialog(demoViewer() ? 'Remove this date from the preview.' : 'Friends who said they’re going will see it’s off.', { title: 'Cancel this gym date?', ok: 'Cancel date', danger: true })) return;
    run(b, () => datesApi().cancelDate(b.dataset.gdCancel), 'Gym date cancelled.');
  });
  let readyFor = null;
  listen('gym:account', () => {
    if (owner !== me()) { owner = me(); data = null; error = ''; replying.clear(); }
    ensureRealtime();
    const next = account.ready ? me() : null;
    if (next && readyFor !== next) refreshGymDates();
    readyFor = next;
  });
  window.addEventListener('online', () => { if (me()) refreshGymDates(); });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden && me() && account.ready && Date.now() - lastDateLoad > 30000) refreshGymDates();
  });
  ensureRealtime();
}
