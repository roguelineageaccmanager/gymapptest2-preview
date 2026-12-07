// Gym dates: tell your friends when you're going to the gym so they can join.
// Friends → Gym dates lists live, today, tomorrow and later dates; each one can
// be answered (Going / Later / Maybe / Can't), checked into once you're there, and the
// host can cancel it. A card on Today shows your next date or open invites.
import { html, on, toast, toastLater, haptic } from '../core/dom.js';
import { emit, listen } from '../core/store.js';
import { fmtTime, relativeDay } from '../core/dates.js';
import { state } from '../state.js';
import { account } from '../cloud/sync.js';
import * as api from '../cloud/gym-dates.js';
import { DURATIONS, phase, canCheckIn, startOf, endOf, quickStartTime, validateDraft, groupDates, unanswered } from '../domain/gym-dates.js';
import { openSheet, confirmDialog } from './sheet.js';
import { profileAvatar } from './profile-banner.js';
import { icons } from './icons.js';

let data = null, error = '', loading = false, owner = null, friendsOf = () => [], missing = false;
const me = () => account.user?.id;
const changed = () => emit('gym:dates');

export async function refreshGymDates() {
  const user = me();
  if (!user || !account.ready || loading) return;
  if (owner !== user) { owner = user; data = null; error = ''; }
  loading = true;
  try {
    const r = await api.loadDates();
    if (me() !== user) return;
    missing = !!r.missing;
    if (r.error && !r.missing) error = r.error; else { error = ''; data = r.data || { dates: [], rsvps: [], counts: {}, invites: [] }; }
  } catch { if (me() === user) error = 'Could not load gym dates. Check your connection.'; }
  finally { loading = false; changed(); }
}

const myReply = d => data?.rsvps.find(r => r.date_id === d.id && r.user_id === me());
const nameOf = id => id === me() ? 'You' : '@' + (friendsOf().find(f => f.userId === id)?.username || data?.rsvps.find(r => r.user_id === id)?.user?.username || 'friend');
const hostName = d => d.host_id === me() ? 'You' : '@' + (d.host?.username || nameOf(d.host_id).slice(1));
const whenText = d => `${relativeDay(startOf(d))} · ${fmtTime(startOf(d))}–${fmtTime(endOf(d))}`;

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
  if (!groups.length) return html`<small class="muted">Nobody has answered yet.</small>`;
  return groups.map(g => html`<div class="gd-answer" data-status="${g.status}"><small class="gd-answer-label">${g.label} · ${g.people.length + g.others}</small>
    <div class="gd-names">${g.people.map(r => html`<span class="gd-name">${profileAvatar(r.user?.username || '?', 'xs', r.user_id)}<span>${nameOf(r.user_id)}</span>${r.checked_in_at ? html`<span class="gd-there" title="At the gym now">${icons.check}</span>` : ''}</span>`)}${g.others ? html`<span class="gd-name muted">+${g.others} more</span>` : ''}</div></div>`);
}

// Value, button text, spoken label. "Later": going, but arriving after the others.
const REPLIES = [['going', 'Going', 'Going'], ['late', 'Later', 'Coming later'], ['maybe', 'Maybe', 'Maybe'], ['no', 'Can’t', 'Can’t go']];

function dateCard(d) {
  const p = phase(d), mine = d.host_id === me(), reply = myReply(d), c = data.counts[d.id] || {};
  const checkIn = canCheckIn(d) && (mine || ['going', 'late'].includes(reply?.status)) && !reply?.checked_in_at;
  return html`<article class="card gd-card${p === 'live' ? ' is-live' : ''}" data-key="gd-${d.id}">
    <header class="gd-head">
      <div class="gd-when"><b>${whenText(d)}</b>${p === 'live' ? html`<span class="gd-live">Live now</span>` : ''}</div>
      ${mine ? html`<button type="button" class="icon-btn sm" data-gd-cancel="${d.id}" aria-label="Cancel this gym date">${icons.x}</button>` : ''}
    </header>
    <div class="gd-host">${profileAvatar(hostName(d).replace(/^@/, ''), 'sm', d.host_id)}<span>${mine ? 'You’re hosting' : hostName(d) + ' is going'}${d.workout ? html` · <b>${d.workout}</b>` : ''}</span></div>
    ${d.note ? html`<p class="gd-note">${d.note}</p>` : ''}
    <div class="gd-answers">${answers(d, c)}${d.invite_only ? html`<small class="muted">Invite only</small>` : ''}</div>
    ${checkIn ? html`<button type="button" class="btn btn-primary btn-block gd-checkin" data-gd-checkin="${d.id}">${icons.check} I’m at the gym</button>` : ''}
    ${reply?.checked_in_at ? html`<p class="gd-here">${icons.check} You checked in at ${fmtTime(new Date(reply.checked_in_at))}</p>` : ''}
    ${mine ? '' : html`<div class="gd-reply" role="group" aria-label="Your answer">${REPLIES.map(([v, l, full]) => html`<button type="button" data-gd-reply="${v}" data-gd-id="${d.id}" aria-label="${full}" aria-pressed="${reply?.status === v ? 'true' : 'false'}">${l}</button>`)}</div>`}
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
    ${sections.map(([k, label]) => html`<h2 class="section-title" data-key="gd-t-${k}">${label}</h2>${groups[k].map(dateCard)}`)}
  </section>`;
}

/** Card on Today: your next gym date, or friends' dates waiting for your answer. */
export function gymDatesTeaser() {
  if (!me() || !data) return '';
  const next = myNext(), open = openInvites();
  if (!next && !open) return '';
  if (next) return html`<button type="button" class="teaser gd-teaser" data-gd-open data-key="gd-teaser">
    <span class="teaser-icon">${icons.users}</span>
    <span class="teaser-copy"><small>${phase(next) === 'live' ? 'Gym date · live now' : 'Next gym date'}</small><b>${relativeDay(startOf(next))} ${fmtTime(startOf(next))}${next.workout ? ' · ' + next.workout : ''}</b>
      <small>${hostName(next)}${(data.counts[next.id]?.going) ? ' · ' + data.counts[next.id].going + ' going' : ''}</small></span><span class="chev">${icons.chevron}</span></button>`;
  return html`<button type="button" class="teaser gd-teaser" data-gd-open data-key="gd-teaser"><span class="teaser-icon">${icons.users}</span>
    <span class="teaser-copy"><small>Gym dates</small><b>${open} invite${open === 1 ? '' : 's'} from friends</b><small>Tap to answer</small></span><span class="chev">${icons.chevron}</span></button>`;
}

async function openDateSheet(quick) {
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
    subtitle: 'Only your friends can see it.',
    className: 'date-sheet',
    body: html`
      ${quick === 0 ? '' : html`<div class="field gd-picker"><span>Day</span>
        <div class="gd-days" role="group" aria-label="Day">${days.map((d, i) => html`<button type="button" class="gd-day${i === day ? ' on' : ''}" data-gd-day="${i}" aria-pressed="${i === day ? 'true' : 'false'}"><small>${dayLabel(d, i)}</small><b>${d.getDate()}</b><small>${d.toLocaleDateString(undefined, { month: 'short' })}</small></button>`)}</div></div>
      <div class="field gd-picker"><span>Time</span>
        <div class="gd-time"><button type="button" class="icon-btn" data-gd-step="-15" aria-label="15 minutes earlier">${icons.minus}</button><output class="gd-time-value" aria-live="polite">${fmtTime(startAt())}</output><button type="button" class="icon-btn" data-gd-step="15" aria-label="15 minutes later">${icons.plus}</button></div>
        <div class="gd-times">${TIMES.map(([m, label]) => html`<button type="button" class="gd-tchip${m === minutes ? ' on' : ''}" data-gd-time="${m}"${tooEarly(day, m) ? html` disabled` : ''}><small>${label}</small><b>${fmtTime(new Date(2000, 0, 1, 0, m))}</b></button>`)}</div></div>`}
      <div class="field"><span>How long</span><div class="chips wrap">${DURATIONS.map(m => chip('data-gd-duration', m, m < 60 ? m + ' min' : m / 60 + ' h', m === duration))}</div></div>
      <label class="field"><span>Workout</span><select class="input" name="workout"><option value="">Just training</option>${Object.keys(state.workouts).map(w => html`<option value="${w}"${w === today ? html` selected` : ''}>${w}</option>`)}</select></label>
      <label class="field"><span>Note</span><input class="input" name="note" maxlength="200" placeholder="Meet at the entrance…" autocomplete="off"></label>
      ${friends.length ? html`<fieldset class="field gd-who"><legend>Who can see it</legend>
        <div class="chips wrap">${chip('data-gd-who', 'all', 'All friends', true)}${chip('data-gd-who', 'some', 'Pick friends', false)}</div>
        <div class="gd-picks" hidden>${friends.map(f => html`<label class="gd-pick"><input type="checkbox" name="invite" value="${f.userId}">${profileAvatar(f.username, 'xs', f.userId)}<span>@${f.username}</span></label>`)}</div></fieldset>`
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
      paint();
    },
  });
  async function submit(finish, sheet, button) {
    const field = n => sheet.querySelector(`[name=${n}]`), err = sheet.querySelector('.form-error');
    const startsAt = quick === 0 ? new Date() : startAt();
    const draft = { startsAt, duration, note: field('note').value };
    const some = sheet.querySelector('[data-gd-who="some"]')?.getAttribute('aria-pressed') === 'true';
    const inviteIds = some ? [...sheet.querySelectorAll('[name=invite]:checked')].map(x => x.value) : [];
    const problem = validateDraft(draft) || (some && !inviteIds.length ? 'Pick at least one friend.' : '');
    if (problem) { err.textContent = problem; return; }
    if (button.getAttribute('aria-disabled') === 'true') return;
    const label = button.textContent; button.setAttribute('aria-disabled', 'true'); button.textContent = 'Posting…';
    const later = toastLater();
    const r = await api.createDate({ ...draft, workout: field('workout').value, inviteIds });
    button.removeAttribute('aria-disabled'); button.textContent = label;
    if (!sheet.isConnected) { if (!r.error) later('Gym date posted.'); refreshGymDates(); return; }
    if (r.error) { err.textContent = r.error; return; }
    finish(true);
  }
  if (result) { haptic(20); toast(quick === 0 ? 'Posted. Friends can see you’re at the gym.' : 'Gym date posted. Friends can join now.', { tone: 'accent' }); refreshGymDates(); }
}

let realtimeFor = null;
function ensureRealtime() {
  if (!account.user || !account.ready || missing) { if (realtimeFor) { api.unsubscribe(); realtimeFor = null; } return; }
  if (realtimeFor === me()) return;
  realtimeFor = me();
  let timer = null;
  api.subscribe(payload => {
    if (payload.eventType === 'INSERT' && payload.new.host_id !== me()) {
      const when = new Date(payload.new.starts_at), day = relativeDay(when), who = nameOf(payload.new.host_id);
      toast(`${who === '@friend' ? 'A friend' : who} is going to the gym ${/^(Today|Tomorrow)$/.test(day) ? day.toLowerCase() : 'on ' + day} at ${fmtTime(when)}`,
        { tone: 'accent', ms: 4500, background: true, action: { label: 'See', shortcut: false, onClick: () => emit('gym:open-dates') } });
    }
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
  on(root, 'click', '[data-gd-reply]', (e, b) => {
    const status = b.dataset.gdReply;
    if (data) { const r = myReply({ id: b.dataset.gdId }); if (r) r.status = status; else data.rsvps.push({ date_id: b.dataset.gdId, user_id: me(), status, user: { username: account.profile?.username } }); changed(); }
    run(b, async () => {
      const r = await api.reply(b.dataset.gdId, status);
      // A server without the "late" answer stores Going instead (see cloud/gym-dates.js).
      if (r.fallback) { const mine = myReply({ id: b.dataset.gdId }); if (mine) mine.status = r.fallback; changed(); toast('Saved as Going. Later isn’t available on the server yet.'); }
      else if (!r.error && status === 'late') toast('Friends will know you’re coming later.');
      return r;
    }, status === 'going' ? 'See you there.' : '');
  });
  on(root, 'click', '[data-gd-checkin]', (e, b) => { haptic(20); run(b, () => api.checkIn(b.dataset.gdCheckin), 'Checked in. Friends can see you’re there.'); });
  on(root, 'click', '[data-gd-cancel]', async (e, b) => {
    if (!await confirmDialog('Friends who said they’re going will see it’s off.', { title: 'Cancel this gym date?', ok: 'Cancel date', danger: true })) return;
    run(b, () => api.cancelDate(b.dataset.gdCancel), 'Gym date cancelled.');
  });
  listen('gym:account', () => { if (owner !== me()) { owner = me(); data = null; error = ''; } ensureRealtime(); if (me() && account.ready) refreshGymDates(); });
  window.addEventListener('online', () => { if (me()) refreshGymDates(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && me() && account.ready) refreshGymDates(); });
  ensureRealtime();
}
