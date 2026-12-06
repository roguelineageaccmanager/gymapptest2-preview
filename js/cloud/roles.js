// Who runs the app (owner, admins), so everyone sees it next to their name.
import { supabase } from './client.js';
import { account } from './sync.js';
import { html } from '../core/dom.js';
import { emit } from '../core/store.js';

let roles = new Map(), loadedFor = null, pending = null;
export const roleOf = id => roles.get(id)?.role || '';
export const roleName = id => roles.get(id)?.username || '';
export function loadRoles() {
  const owner = account.user?.id;
  if (!owner) return Promise.resolve(roles);
  if (loadedFor === owner) return Promise.resolve(roles);
  return pending ||= supabase.rpc('app_roles').then(({ data, error }) => {
    if (error || !Array.isArray(data) || account.user?.id !== owner) return roles;
    roles = new Map(data.map(r => [r.user_id, r])); loadedFor = owner;
    emit('gym:roles');
    return roles;
  }).finally(() => { pending = null; });
}
/** "Owner" / "Admin" badge for a user, or ''. Loads the list the first time. */
export function roleBadge(id) {
  if (loadedFor !== account.user?.id) queueMicrotask(loadRoles);
  const role = roleOf(id);
  return role ? html`<span class="role-badge is-${role}">${role === 'owner' ? 'Owner' : 'Admin'}</span>` : '';
}
