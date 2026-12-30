import { activityFor, activityLabel } from '../cloud/activity.js';
import { isYmd, parseYmd, relativeDay, ymd } from '../core/dates.js';
import { listen } from '../core/store.js';
import { html, avatar, render } from '../core/dom.js';
import { profileBanner } from '../cloud/profile-banners.js';
import { profilePicture } from '../cloud/profile-pictures.js';
import { readableOn } from '../domain/theme.js';
import { icons, navIcons } from './icons.js';

export function profileAvatar(name, size, id) {
  return html`<span class="profile-avatar" data-profile-avatar="${id}">${avatar(name, size, profilePicture(id))}</span>`;
}

export function senderName(profile, fallback = 'A friend') {
  const plain = name => String(name || '').trim().replace(/^@+\s*/, '');
  return plain(profile?.display_name) || plain(profile?.username) || fallback;
}

// A cached photo is available immediately. Refresh the same avatar if the
// privacy-checked profile request finishes after the notification appears.
export function senderAvatar(name, id) {
  return html`<span class="sender-avatar" data-sender-name="${name}">${profileAvatar(name, 'sm', id)}</span>`;
}
listen('gym:pictures', () => {
  document.querySelectorAll('.sender-avatar').forEach(el => {
    const id = el.querySelector('[data-profile-avatar]')?.dataset.profileAvatar;
    if (id) render(el,profileAvatar(el.dataset.senderName, 'sm', id));
  });
});

function presenceKind(status) {
  if (status === 'Online') return 'online';
  if (status.startsWith('In workout')) return 'training';
  return 'offline';
}

export function presenceAvatar(name, size, id, status) {
  const presence = presenceKind(status);
  const label = status || 'Offline';
  return html`<span class="presence-avatar" data-member-avatar="${id}" data-status="${presence}">${profileAvatar(name, size, id)}<span class="presence-dot" data-presence="${presence}" role="img" title="${label}" aria-label="${label}"></span></span>`;
}

// The full status remains on the avatar and in profile details. Use the same
// presence clock for the compact timestamp, including after a workout ends.
function seenAge(status) {
  return /^Last seen (\d+[smhd]) ago$/.exec(status)?.[1] || '';
}

export function memberHeading(id, status, name) {
  const age = seenAge(status);
  return html`<span class="member-heading"><b>${name}</b>
    <span class="member-seen" data-seen-for="${id}" title="${age ? status : ''}" aria-hidden="true">${age}</span>
  </span>`;
}

export function memberStatus(id, status, next) {
  const date = next?.workout_date;
  const days = isYmd(date) ? Math.round((Date.parse(date) - Date.parse(ymd())) / 86400000) : null;
  const when = days === null ? '' : days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : days > 1 ? 'In ' + days + ' days' : relativeDay(parseYmd(date));
  return html`<small class="member-presence" id="member-status-${id}">${icons.dumbbell}<span data-member-status="${id}">${status || 'Offline'}</span></small>
    ${next && when ? html`<small class="member-next-workout" id="member-next-${id}">${navIcons.calendar}<time datetime="${date}">${when}</time>: ${next.workout_name}</small>` : ''}`;
}

listen('gym:presence', () => {
  const selector = '#page-crew.active, .member-profile-sheet';
  for (const root of document.querySelectorAll(selector)) {
    for (const seen of root.querySelectorAll('[data-seen-for]')) {
      const status = activityLabel(activityFor(seen.dataset.seenFor));
      const age = seenAge(status);
      if (seen.textContent !== age) {
        seen.textContent = age;
        seen.title = age ? status : '';
      }
    }
    for (const label of root.querySelectorAll('[data-member-status]')) {
      const status = activityLabel(activityFor(label.dataset.memberStatus)) || 'Offline';
      if (label.textContent !== status) label.textContent = status;
    }
    for (const avatar of root.querySelectorAll('[data-member-avatar]')) {
      const status = activityLabel(activityFor(avatar.dataset.memberAvatar));
      const dot = avatar.querySelector('.presence-dot');
      const label = status || 'Offline';
      if (dot.title === label) continue;
      avatar.dataset.status = dot.dataset.presence = presenceKind(status);
      dot.title = label;
      dot.setAttribute('aria-label', label);
    }
  }
});

export function bannerMarkup(id, className = '') {
  const banner = profileBanner(id);
  return html`<span class="profile-banner ${className}" data-profile-banner="${id}" aria-hidden="true">${banner?.image_data ? html`<img src="${banner.image_data}" alt="">` : ''}</span>`;
}
export function paintProfileBanners(root) {
  root.querySelectorAll('[data-profile-banner]').forEach(el => {
    const banner = profileBanner(el.dataset.profileBanner);
    el.style.backgroundColor = banner?.color || '';
  });
  let surfaces;
  root.querySelectorAll('[data-profile-avatar]').forEach(el => {
    const initial = el.querySelector('.avatar-initial');
    if (!initial) return;
    const color = profileBanner(el.dataset.profileAvatar)?.avatar_color;
    if (color && !surfaces) {
      const css = getComputedStyle(document.documentElement);
      const token = key => css.getPropertyValue('--' + key).trim();
      surfaces = [token('surface'), token('page-bg') || token('bg')];
    }
    initial.style.setProperty('--initial-ink', color ? readableOn(color, surfaces) : '');
  });
}
