// App owner moderation: list members, ban/unban, remove accounts.
// The database decides who is an owner (private.app_owners); the app only asks.
import { supabase } from './client.js';
import { account } from './sync.js';

let checkedFor = null, owner = false;
export const isAppOwner = () => checkedFor === account.user?.id && owner;

const friendly = (error) => {
  if (['PGRST202', '42883'].includes(error?.code)) return 'Owner tools aren’t set up on the server yet.';
  if (error?.code === '42501') return error.message?.includes('Owners') ? error.message + '.' : 'Only the app owner can do this.';
  if (error?.code === 'P0002') return 'That account no longer exists.';
  return 'Could not reach the server. Try again.';
};

/** Asks the server once per account whether the signed-in user is an app owner. */
export async function loadOwnerRole() {
  const id = account.user?.id;
  if (!id) { checkedFor = null; owner = false; return false; }
  if (checkedFor === id) return owner;
  const { data, error } = await supabase.rpc('app_owner');
  if (account.user?.id !== id) return false;
  checkedFor = id; owner = !error && data === true;
  return owner;
}

export async function ownerMembers(search = '') {
  const { data, error } = await supabase.rpc('owner_members', { search: String(search).slice(0, 40) });
  if (error) throw new Error(friendly(error));
  return Array.isArray(data) ? data : [];
}

export async function ownerSetBan(target, ban) {
  const { error } = await supabase.rpc('owner_set_ban', { target, ban });
  if (error) throw new Error(friendly(error));
}

export async function ownerRemoveMember(target) {
  const { error } = await supabase.rpc('owner_remove_member', { target });
  if (error) throw new Error(friendly(error));
}
