// Friends, shared routines and the leaderboard. Functions return { data, error }
// where error is a readable message.
import { supabase, errorText, isMissingSchema, requestRoutineSharing, requestProfileSummary } from './client.js';
import { account } from './sync.js';
import { sanitizeWorkout, plain, deepPlain } from '../domain/plan.js';
import { cut } from '../core/text.js';

const ok = (data) => ({ data, error: '' });
const fail = (error, fallback) => ({ data: null, error: errorText(error, fallback), missing: isMissingSchema(error) });

/**
 * Friendships of the signed-in user, split into friends, incoming and outgoing
 * requests. Each entry: { id (request id), userId, username, since }.
 */
export async function loadFriendships() {
  const me = account.user.id;
  const query = fields => supabase.from('friend_requests')
    .select(`id,requester_id,target_id,status,created_at,requester:profiles!friend_requests_requester_id_fkey(${fields}),target:profiles!friend_requests_target_id_fkey(${fields})`)
    .or(`requester_id.eq.${me},target_id.eq.${me}`)
    .order('created_at', { ascending: false });
  let r = await query('username,display_name');
  if (r.error?.code === '42703') r = await query('username');
  if (r.error) return fail(r.error);
  const out = { friends: [], incoming: [], outgoing: [] };
  (r.data || []).forEach((x) => {
    const mine = x.requester_id === me;
    const profile = mine ? x.target : x.requester;
    const entry = { id: x.id, userId: mine ? x.target_id : x.requester_id, username: profile?.username || 'unknown', display_name: profile?.display_name, since: x.created_at };
    if (x.status === 'accepted') out.friends.push(entry);
    else (mine ? out.outgoing : out.incoming).push(entry);
  });
  out.friends.sort((a, b) => a.username.localeCompare(b.username));
  return ok(out);
}

async function findProfile(name) {
  const r = await supabase.rpc('find_profile', { name });
  if (!isMissingSchema(r.error)) return r;
  // Database without the privacy update: fall back to the old open lookup.
  return supabase.from('profiles').select('id,username').eq('username', name);
}

export async function sendFriendRequest(rawName) {
  const name = String(rawName || '').trim().toLowerCase().replace(/^@/, '');
  if (!/^[a-z0-9_]{3,20}$/.test(name)) return { error: 'Usernames have 3–20 letters, numbers or _.' };
  // Sent by the account that asked, never by one that signed in meanwhile.
  const me = account.user?.id;
  if (!me) return { error: 'Sign in first.' };
  const found = await findProfile(name);
  if (account.user?.id !== me) return { error: 'You signed out, so the friend request was not sent.' };
  if (found.error) return fail(found.error);
  const target = (found.data || [])[0];
  if (!target) return { error: `No one is called @${name}. Check the spelling.` };
  if (target.id === me) return { error: 'That is you.' };
  const r = await supabase.from('friend_requests').insert({ requester_id: me, target_id: target.id, status: 'pending' });
  if (!r.error) return ok(`Request sent to @${name}.`);
  if (r.error.code === '23505') {
    // They already asked us (or we asked them): accept theirs if it is pending,
    // only for the account that asked and only if it is still signed in.
    if (account.user?.id !== me) return { error: 'You signed out, so the friend request was not sent.' };
    const theirs = await supabase.from('friend_requests').update({ status: 'accepted' })
      .eq('requester_id', target.id).eq('target_id', me).eq('status', 'pending').select('id');
    if (!theirs.error && theirs.data && theirs.data.length) return ok(`You and @${name} are now friends.`);
    return { error: `You already have a request or friendship with @${name}.` };
  }
  return fail(r.error);
}

export async function acceptRequest(id) {
  const r = await supabase.from('friend_requests').update({ status: 'accepted' }).eq('id', id);
  return r.error ? fail(r.error) : ok(true);
}

/** Declines, cancels or unfriends. */
export async function removeFriendship(id) {
  const r = await supabase.from('friend_requests').delete().eq('id', id).select('id');
  if (r.error) return fail(r.error);
  if (!r.data || !r.data.length) return { error: 'This needs the latest database update before you can remove friends.' };
  return ok(true);
}

// Bound the length of PostgREST's user_id=in.(...) query for large friend lists.
const memberBatch = 40;
const accountChanged = () => fail(new Error('The account changed.'));

// An older server may only support the no-argument RPC. Filter its response
// before PostgREST applies the row limit. Probe for the overload once per launch.
let legacySummaries = false;
export async function memberSummaries(ids, session = null) {
  const owner = account.user?.id;
  if (!legacySummaries) {
    const result = session ? await requestProfileSummary(session,ids[0],true)
      : await supabase.rpc('friend_summaries', {member_ids:ids});
    if (result.error?.code !== 'PGRST202' || account.user?.id !== owner) return result;
    legacySummaries = true;
  }
  return session ? requestProfileSummary(session,ids[0],false)
    : supabase.rpc('friend_summaries').in('user_id',ids);
}

/** Friends' published summaries plus your own row, for the leaderboard. */
export async function loadLeaderboard(friends) {
  const owner = account.user?.id;
  if (!owner) return fail(new Error('Sign in to see the leaderboard.'));
  const members = new Set([owner, ...friends.map(friend => friend.userId)]);
  const requested = [...members], summaries = new Map();
  let names;
  for (let i = 0; i < requested.length; i += memberBatch) {
    const batch = requested.slice(i, i + memberBatch);
    let response = await memberSummaries(batch);
    if (account.user?.id !== owner) return accountChanged();
    const fallback = !!response.error;
    if (fallback) {
      if (!isMissingSchema(response.error)) return fail(response.error);
      names ??= new Map([[owner, account.profile?.username || 'you'], ...friends.map(friend => [friend.userId, friend.username])]);
      response = await supabase.from('leaderboard_stats').select('user_id,workouts_count,volume_kg_reps').in('user_id',batch);
      if (account.user?.id !== owner) return accountChanged();
      if (response.error) return fail(response.error);
    }
    for (const row of response.data || []) {
      if (batch.includes(row.user_id) && row.workouts_count != null) {
        summaries.set(row.user_id, fallback ? {...row,username:names.get(row.user_id)} : row);
      }
    }
  }
  const rows = [...summaries.values()], ids = [...summaries.keys()];
  const counts = new Map();
  // Only request the aggregate for people already on this board. Table RLS
  // checks sharing again. Old snapshots and unavailable counts stay unranked.
  for (let i = 0; i < ids.length; i += memberBatch) {
    const batch = ids.slice(i, i + memberBatch);
    let result;
    try {
      result = await supabase.from('leaderboard_stats').select('user_id,sets_count:rank_details->sets_count')
        .in('user_id', batch);
    } catch { /* Optional data. Keep the other leaderboard categories available. */ }
    if (account.user?.id !== owner) return accountChanged();
    if (!result || isMissingSchema(result.error) || result.error?.code === 'PGRST204') break;
    if (result.error || !Array.isArray(result.data)) continue;
    for (const {user_id, sets_count} of result.data) {
      if (batch.includes(user_id) && Number.isSafeInteger(sets_count) && sets_count >= 0) counts.set(user_id, sets_count);
    }
  }
  return ok(rows.map(row => ({...row, sets_count:counts.get(row.user_id) ?? null})));
}

export async function publishStats(stats) {
  const {sets_count,...totals} = stats;
  const row = { ...totals, user_id: account.user.id, updated_at: new Date().toISOString() };
  if (row.rank_details && Number.isSafeInteger(sets_count) && sets_count >= 0)
    row.rank_details = {...row.rank_details,sets_count};
  let r = await supabase.from('leaderboard_stats').upsert(row, { onConflict: 'user_id' });
  if (isMissingSchema(r.error)) {
    // Database without the streak/time columns.
    r = await supabase.from('leaderboard_stats').upsert({ user_id: row.user_id, workouts_count: row.workouts_count, volume_kg_reps: row.volume_kg_reps, updated_at: row.updated_at }, { onConflict: 'user_id' });
  }
  return r.error ? fail(r.error) : ok(true);
}

export async function unpublishStats() {
  const r = await supabase.from('leaderboard_stats').delete().eq('user_id', account.user.id);
  return r.error ? fail(r.error) : ok(true);
}

export async function loadSharedWorkouts(ownerId = null) {
  const user = account.user?.id;
  if (!user || !account.ready) return fail(new Error('Sign in to see shared workouts.'));
  // The newest shares, plus all of the user's own (so they can always be removed).
  const query = () => supabase.from('shared_workouts')
    .select('id,owner_id,title,workout,created_at,owner:profiles!shared_workouts_owner_id_fkey(username)')
    .order('created_at', { ascending: false });
  const [r, own] = ownerId ? [await query().eq('owner_id',ownerId).limit(50),{}]
    : await Promise.all([query().neq('owner_id',user).limit(50),query().eq('owner_id',user).limit(50)]);
  if (account.user?.id !== user || !account.ready) return fail(new Error('The account changed. Try again.'));
  if (r.error) return fail(r.error);
  if (own.error) return fail(own.error);
  const byId = new Map([...(r.data || []), ...(own.data || [])].map((x) => [x.id, x]));
  const list = [...byId.values()].sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return ok(list.map((x) => ({ ...x, workout: sanitizeWorkout(x.workout), mine: x.owner_id === user })));
}

export async function shareWorkout(title, workout) {
  const r = await supabase.from('shared_workouts').insert({ owner_id: account.user.id, title: cut(plain(String(title)).trim(), 80) || 'Routine', workout: deepPlain(sanitizeWorkout(workout)) });
  return r.error ? fail(r.error) : ok(true);
}

export async function setRoutineSharing(selected, workouts, expectedUser) {
  const { data, error } = await supabase.auth.getSession();
  if (error || !account.ready || data.session?.user.id !== expectedUser || account.user?.id !== expectedUser) throw new Error('The account changed. Try again.');
  const session = data.session, own = await requestRoutineSharing(session, 'GET');
  const title = name => cut(plain(String(name)).trim(), 80) || 'Routine';
  const chosen = new Set(selected.map(title)), known = new Set(Object.keys(workouts).map(title));
  for (const item of own) {
    if (account.user?.id !== expectedUser) throw new Error('The account changed.');
    if (known.has(item.title) && !chosen.has(item.title)) await requestRoutineSharing(session, 'DELETE', null, item.id);
  }
  for (const name of selected) {
    if (account.user?.id !== expectedUser) throw new Error('The account changed.');
    if (!Object.hasOwn(workouts, name) || own.some(item => item.title === title(name))) continue;
    await requestRoutineSharing(session, 'POST', { owner_id: expectedUser, title: title(name), workout: deepPlain(sanitizeWorkout(workouts[name])) });
  }
}

export async function deleteSharedWorkout(id) {
  const r = await supabase.from('shared_workouts').delete().eq('id', id).eq('owner_id', account.user.id);
  return r.error ? fail(r.error) : ok(true);
}

/** Blocks someone: ends any friendship or request and stops new ones. */
export async function block(userId) {
  const r = await supabase.from('friend_blocks').insert({ blocker_id: account.user.id, blocked_id: userId });
  if (r.error && r.error.code === '23505') return ok(true);
  return r.error ? fail(r.error) : ok(true);
}

export async function unblock(userId) {
  const r = await supabase.from('friend_blocks').delete().eq('blocker_id', account.user.id).eq('blocked_id', userId);
  return r.error ? fail(r.error) : ok(true);
}

export async function loadBlocks() {
  const r = await supabase.rpc('my_blocks');
  if (isMissingSchema(r.error)) return ok([]);
  return r.error ? fail(r.error) : ok(r.data || []);
}
