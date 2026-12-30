// Supabase client. cloud-config.js holds the project URL and the browser-safe
// publishable key; supabase-js is vendored (vendor/supabase.js), never loaded from a CDN.

import { previewDemoProfile, secondPreviewPhone } from '../core/store.js';

const cfg = window.GYM_CLOUD_CONFIG || {};

export async function requestProgressCollaborators(session, method, filter, body) {
  const query = new URLSearchParams(filter);
  if (method === 'GET') query.set('select', 'photo_id,owner_id,invited_id,accepted,collaborator:profiles!progress_collaborators_invited_id_fkey(username)');
  const response = await boundedFetch(cfg.url.replace(/\/$/, '') + '/rest/v1/progress_collaborators?' + query, {
    method,
    headers: {apikey: cfg.anonKey, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', Prefer: 'return=representation'},
    ...(body ? {body: JSON.stringify(body)} : {}),
  });
  if (response.status === 409) throw new Error('This picture already has a collaborator or an invitation.');
  if (!response.ok) throw new Error('Could not update collaborators. Try again.');
  return response.json();
}

export async function requestChatPush(session, action, body) {
  const route = action === 'preview' ? 'rpc/register_preview_push' : action === 'register' ? 'rpc/register_chat_push' : action === 'settings' ? 'chat_push_settings?on_conflict=user_id' : 'chat_push_devices?id=eq.' + body.device_id + '&user_id=eq.' + session.user.id;
  const response = await boundedFetch(cfg.url.replace(/\/$/, '') + '/rest/v1/' + route, {
    method: action === 'remove' ? 'DELETE' : 'POST', headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    ...(action === 'remove' ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) {
    if (action === 'preview' && response.status === 404 && (await response.json().catch(() => null))?.code === 'PGRST202') return false;
    throw new Error('Could not save notification settings. Try again.');
  }
  return true;
}

export async function requestProgressPhotos(session, method, body, cursor) {
  let query = method === 'GET' ? '?select=id,user_id,image_data,photo_date,caption,created_at,owner:profiles!progress_photos_user_id_fkey(username)&order=created_at.desc,id.desc&limit=30' : method === 'POST' ? '?on_conflict=id' : '?id=eq.' + cursor + '&user_id=eq.' + session.user.id;
  if (method === 'GET' && cursor && /^[0-9a-f-]{36}$/i.test(cursor.id) && /^\d{4}-\d{2}-\d{2}T[0-9:.+Z-]+$/.test(cursor.created_at)) {
    query += '&or=' + encodeURIComponent('(created_at.lt.' + cursor.created_at + ',and(created_at.eq.' + cursor.created_at + ',id.lt.' + cursor.id + '))');
  }
  const response = await boundedFetch(cfg.url.replace(/\/$/, '') + '/rest/v1/progress_photos' + query, {
    method, headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', Prefer: 'resolution=ignore-duplicates,return=minimal' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    if (error.message === 'You can keep up to 200 progress pictures. Remove an older picture first.') throw new Error(error.message);
    throw new Error('Could not load or save pictures. Try again.');
  }
  return method === 'GET' ? response.json() : null;
}

export async function requestProfileBanners(session, ids, banner, columns = 'user_id,color,image_data,avatar_color,updated_at') {
  // Same batching as pictures: a long id list would make the URL too long.
  if (ids && ids.length > 40) {
    const rows = [];
    for (let i = 0; i < ids.length; i += 40) rows.push(...await requestProfileBanners(session, ids.slice(i, i + 40), banner, columns));
    return rows;
  }
  const query = ids ? '?select=' + columns + '&user_id=in.(' + ids.join(',') + ')' : '?user_id=eq.' + session.user.id;
  const response = await boundedFetch(cfg.url.replace(/\/$/, '') + '/rest/v1/profile_banners' + query, {
    method: ids ? 'GET' : banner === null ? 'DELETE' : 'POST',
    headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    ...(!ids && banner !== null ? { body: JSON.stringify({ user_id: session.user.id, ...banner, updated_at: new Date().toISOString() }) } : {}),
  });
  if (!response.ok) throw new Error('Could not save or load the banner. Try again.');
  return ids ? response.json() : null;
}

// Profile requests stay bound to the session captured when the sheet opened.
export async function requestProfileSummary(session, userId, scoped) {
  const filter = scoped ? '' : '?user_id=eq.' + encodeURIComponent(userId);
  const response = await boundedFetch(cfg.url.replace(/\/$/, '') + '/rest/v1/rpc/friend_summaries' + filter, {
    method: 'POST', headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    body: JSON.stringify(scoped ? {member_ids:[userId]} : {}),
  });
  if (!response.ok) {
    const {code} = await response.json().catch(() => ({}));
    return { error:{code, message:'Could not load this profile. Try again.'} };
  }
  return { data:await response.json() };
}

// Every community request uses the account token captured when the action began.
export async function requestCommunity(session, action, body, id) {
  const routes = {
    themes: ['POST', 'rpc/community_themes'],
    messages: ['POST', 'rpc/community_chat_v4'],
    members: ['POST', 'rpc/community_members'],
    reactions: ['POST', 'rpc/community_reactions_for'],
    react: ['POST', 'rpc/set_community_reaction'],
    edit: ['POST', 'rpc/edit_community_message'],
    send: ['POST', 'rpc/send_chat_reply'],
    remove: ['DELETE', 'community_messages?id=eq.' + id + '&user_id=eq.' + session.user.id],
  };
  const [method, route] = routes[action];
  const response = await boundedFetch(cfg.url.replace(/\/$/, '') + '/rest/v1/' + route, {
    method, headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    ...(method === 'POST' ? { body: JSON.stringify(body || {}) } : {}),
  });
  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    if (['Wait a moment before sending more messages.', 'This message is no longer available.'].includes(error.message)) throw new Error(error.message);
    throw new Error('Could not connect. Try again.');
  }
  return method === 'POST' ? response.json() : null;
}

// Where password-reset emails send people. Inside the Android app the page
// origin is https://localhost, so fall back to the deployed web app.
export const SITE_URL = cfg.siteUrl || 'https://roguelineageaccmanager.github.io/gymapptest2/';
export async function requestRoutineSharing(session, method, body, id) {
  const filter = '?owner_id=eq.' + session.user.id + (method === 'GET' ? '&select=id,title' : id ? '&id=eq.' + id : '');
  const response = await boundedFetch(cfg.url.replace(/\/$/, '') + '/rest/v1/shared_workouts' + (method === 'POST' ? '' : filter), {
    method, headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!response.ok) throw new Error('Could not update routine sharing. Check your connection and try again.');
  return method === 'GET' ? response.json() : null;
}
export async function requestSharedThemes(session, method, body, id) {
  const query = method === 'GET' ? '?select=id,owner_id,recipient_id,name,appearance,owner:profiles!shared_themes_owner_id_fkey(username),recipient:profiles!shared_themes_recipient_id_fkey(username)&order=created_at.desc&limit=100' : id ? '?id=eq.' + id : '';
  const r = await boundedFetch(cfg.url.replace(/\/$/, '') + '/rest/v1/shared_themes' + query, {
    method, headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', Prefer: 'return=minimal' },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
  if (!r.ok) throw new Error('Could not load or share themes. Check your connection and try again.');
  return method === 'GET' ? r.json() : null;
}

export async function requestProfilePictures(session, ids, image, columns = 'user_id,image_data,updated_at') {
  // Public profiles can put everyone on one list; long id lists go in batches so the URL stays short.
  if (ids && ids.length > 40) {
    const rows = [];
    for (let i = 0; i < ids.length; i += 40) rows.push(...await requestProfilePictures(session, ids.slice(i, i + 40), image, columns));
    return rows;
  }
  const query = ids ? '?select=' + columns + '&user_id=in.(' + ids.join(',') + ')' : '?user_id=eq.' + session.user.id;
  const response = await boundedFetch(cfg.url.replace(/\/$/, '') + '/rest/v1/profile_pictures' + query, {
    method: ids ? 'GET' : image === null ? 'DELETE' : 'POST',
    headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json', Prefer: 'resolution=merge-duplicates,return=minimal' },
    ...(!ids && image !== null ? { body: JSON.stringify({ user_id: session.user.id, image_data: image, updated_at: new Date().toISOString() }) } : {}),
  });
  if (!response.ok) throw new Error('Could not save the profile picture. Check your connection and try again.');
  return ids ? response.json() : null;
}

export function cloudConfigured() {
  return !previewDemoProfile && !!(window.supabase && cfg.url && cfg.anonKey && !/YOUR_|PASTE_/i.test(cfg.url + cfg.anonKey));
}

// The same deadline covers the headers and body. Older WebViews don't have
// AbortSignal.timeout/any, and can discard the reason passed to abort().
export async function boundedFetch(input, init = {}) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new TypeError('Failed to fetch (offline)');
  const caller = init.signal === undefined ? input?.signal : init.signal;
  const controller = new AbortController();
  let aborted, stopReading;
  const cleanup = () => {
    clearTimeout(timer);
    caller?.removeEventListener('abort', forwardAbort);
  };
  const abort = reason => {
    aborted = reason;
    cleanup();
    controller.abort(reason);
    stopReading?.(reason);
  };
  const forwardAbort = () => abort(caller.reason ?? new DOMException('The request was aborted', 'AbortError'));
  const timer = setTimeout(() => abort(new DOMException('The request timed out', 'TimeoutError')), 15000);

  try {
    if (caller?.aborted) { forwardAbort(); throw aborted; }
    caller?.addEventListener('abort', forwardAbort, { once: true });
    const response = await fetch(input, { ...init, signal: controller.signal });
    if (controller.signal.aborted) throw aborted;
    // Chrome can expose an empty stream for a 204. Reconstructing that
    // response with a stream would turn a successful write into an error.
    const method = init.method ?? input?.method;
    if (!response.body || [204, 205, 304].includes(response.status) || method?.toUpperCase() === 'HEAD') {
      cleanup();
      return response;
    }

    // Relay only what the consumer pulls. Cloning and draining a second
    // branch would buffer entire progress-photo downloads on the phone.
    const reader = response.body.getReader();
    reader.closed.then(cleanup, cleanup);
    const body = new ReadableStream({
      start(output) {
        stopReading = reason => {
          output.error(reason);
          reader.cancel(reason).catch(() => {}); // Fetch may already have errored.
        };
      },
      async pull(output) {
        const { done, value } = await reader.read();
        if (controller.signal.aborted) return;
        if (done) output.close();
        else output.enqueue(value);
      },
      cancel(reason) {
        cleanup();
        return reader.cancel(reason);
      },
    });
    const result = new Response(body, response);
    // ResponseInit carries status, statusText and headers but omits these.
    for (const key of ['url', 'redirected', 'type']) Object.defineProperty(result, key, { value: response[key] });
    return result;
  } catch (error) {
    cleanup();
    throw controller.signal.aborted ? aborted : error;
  }
}

export const supabase = cloudConfigured()
  ? window.supabase.createClient(cfg.url, cfg.anonKey, {
    // PKCE: a sign-in link is accepted only by the browser that asked for it,
    // so nobody can sign this app into their account by sending a link.
    auth: {
      persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce',
      ...(secondPreviewPhone ? { storageKey: `sb-${new URL(cfg.url).hostname.split('.')[0]}-preview-b-auth-token` } : {}),
    },
    global: { fetch: boundedFetch },
    // Sync retries on its own schedule; built-in backoff (1+2+4 s per request) only delays errors.
    db: { retry: false },
  })
  : null;

// A captured token binds the request to its original account even if another
// tab switches accounts while the request is waiting. Never use preferences
// as authorization data; they are the user's editable appearance choices.
export async function requestAccountPreferences(session, preferences) {
  const response = await boundedFetch(cfg.url.replace(/\/$/, '') + '/auth/v1/user', {
    method: preferences === undefined ? 'GET' : 'PUT',
    headers: { apikey: cfg.anonKey, Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' },
    ...(preferences === undefined ? {} : { body: JSON.stringify({ data: { tracker_preferences: preferences } }) }),
  });
  const user = await response.json();
  if (!response.ok) throw new Error(user.msg || user.message || 'Could not save account settings.');
  if (user.id !== session.user.id) throw new Error('The account changed. Settings will sync again.');
  return user.user_metadata?.tracker_preferences;
}

/** True when an error means a table or function from a newer migration is missing. */
export function isMissingSchema(error) {
  return !!error && ['PGRST202', 'PGRST205', '42P01', '42883', '42703'].includes(error.code);
}

/** Short, friendly text for an error from Supabase or the network. */
export function errorText(error, fallback = 'Something went wrong. Try again.') {
  if (!error) return fallback;
  if (error.message && /Failed to fetch|NetworkError|Load failed|aborted|timed? ?out/i.test(error.message)) return 'No connection. Try again when you are online.';
  if (error.code === 'user_banned' || /user is banned/i.test(error.message || '')) return 'This account has been suspended by the app owner.';
  if (error.code === '23505') return 'That already exists.';
  if (error.code === '54000') return error.message;
  if (error.code === '22023') return error.message;
  return error.message || fallback;
}

export async function requestProgressReactions(session, { ids, photoId, emoji, remove = false }) {
  const query = ids ? '/rpc/progress_photo_reactions_for' : '/progress_photo_reactions' + (remove ? '?photo_id=eq.'+photoId+'&user_id=eq.'+session.user.id+'&emoji=eq.'+encodeURIComponent(emoji) : '');
  const response = await boundedFetch(cfg.url.replace(/\/$/, '') + '/rest/v1' + query, {
    method: remove ? 'DELETE' : 'POST',
    headers: {apikey:cfg.anonKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json',Prefer:ids ? 'return=representation' : 'resolution=ignore-duplicates,return=minimal'},
    ...(remove ? {} : {body:JSON.stringify(ids ? {photo_ids:ids} : {photo_id:photoId,user_id:session.user.id,emoji})}),
  });
  if (!response.ok) throw new Error('Could not update reactions. Try again.');
  return ids ? response.json() : null;
}

export async function requestProgressComments(session,method,{photoId,id,body,before}) {
 const query=method==='GET'?'rpc/progress_photo_comments':method==='DELETE'?'progress_comments?id=eq.'+id+'&user_id=eq.'+session.user.id:'progress_comments';
 const result=await boundedFetch(cfg.url.replace(/\/$/,'')+'/rest/v1/'+query,{
 method:method==='GET'?'POST':method,headers:{apikey:cfg.anonKey,Authorization:'Bearer '+session.access_token,'Content-Type':'application/json',Prefer:method==='GET'?'return=representation':'resolution=ignore-duplicates,return=minimal'},
 ...(method==='DELETE'?{}:{body:JSON.stringify(method==='GET'?{target_photo:photoId,before_at:before?.created_at||null,before_id:before?.id||null}:{id,photo_id:photoId,user_id:session.user.id,body})})});
 if(!result.ok){const error=await result.json().catch(()=>({}));throw new Error(error.code==='54000'?'Wait a moment before posting more comments.':'Could not load or save comments. Try again.');}
 return method==='GET'?result.json():null;
}

// Same token snapshot and friend/block RLS as published scores. No private logs.
export async function requestRankDetails(session,userId){
 const response=await boundedFetch(cfg.url.replace(/\/$/,'')+'/rest/v1/leaderboard_stats?select=rank_details,updated_at&user_id=eq.'+encodeURIComponent(userId),{
  headers:{apikey:cfg.anonKey,Authorization:'Bearer '+session.access_token},
 });
 if(!response.ok){
  const error=await response.json().catch(()=>({}));
  if(['42703','PGRST204','PGRST205'].includes(error.code))return {rank_schema_missing:true};
  throw new Error('Could not load shared ranks. Try again.');
 }
 return (await response.json())[0]||null;
}
