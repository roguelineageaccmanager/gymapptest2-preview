import { describe, it, expect, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { friendPhotoGrant, readFriendPhoto } from '../../supabase/functions/preview-push/friend-photo.mjs';
import { avatarIdentity, avatarLink } from '../../supabase/functions/chat-push/avatar.mjs';
import { deliver, payloadFor, subscriptionFor } from '../../supabase/functions/preview-push/delivery.mjs';

const id = 'a30161cf-2302-409f-958c-4a1ac22d8017';
const owner = 'b30161cf-2302-409f-958c-4a1ac22d8017';
const token = (endpoint, auth = 'A'.repeat(22)) => 'wp1_' + Buffer.from(JSON.stringify({
  endpoint, keys: { auth, p256dh: 'B'.repeat(87) },
})).toString('base64url');
const endpoint = 'https://fcm.googleapis.com/fcm/send/browser';
const device = { recipient_id: owner, token: token(endpoint), preview: true };
const request = { request_id: id, username: '@robin', display_name: '@Robin Lee' };

describe('Preview web push sender', () => {
  it('distinguishes acceptances from incoming requests and routes them to the new friend or date', () => {
    const acceptance = crypto.randomUUID(), sender = crypto.randomUUID();
    const common = { acceptance_id:acceptance, sender_id:sender, username:'@alex', display_name:'@Alex Lee' };
    expect(payloadFor({ ...common, request_id:id },owner,'photo')).toEqual({
      target:'friends', friendId:sender, recipientId:owner, acceptanceId:acceptance, icon:'photo',
      title:'Alex Lee', body:'Accepted your friend request',
    });
    expect(payloadFor({ ...common, date_id:id, display_name:'' },owner)).toEqual({
      target:'dates', dateId:id, recipientId:owner, acceptanceId:acceptance, icon:'',
      title:'alex', body:'Accepted your gym invite',
    });
  });
  it('sends distinct push topics for two people accepting the same invitation', async () => {
    const topics = [];
    for (const acceptance_id of [crypto.randomUUID(),crypto.randomUUID()]) {
      await deliver(device, { date_id:id, acceptance_id, sender_id:crypto.randomUUID() }, '', async message => {
        topics.push(message.options.topic);
        return {method:'POST'};
      }, async () => new Response(null,{status:201}));
    }
    expect(new Set(topics).size).toBe(2);
  });
  it('only lets the receiving phone resolve its signed private gym photo and rechecks access', async () => {
    const secret = 'fixture'.repeat(8), now = Date.now();
    const sender = crypto.randomUUID(), installation = crypto.randomUUID();
    const job = { date_id: id, sender_id: sender, public_profile: false };
    const phone = Buffer.from(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(endpoint))).toString('base64');
    const grant = await friendPhotoGrant(job, { ...device, id: installation }, endpoint, secret, now);
    const image = 'data:image/jpeg;base64,/9j/2Q==';
    const db = vi.fn().mockResolvedValueOnce(image).mockResolvedValue(null);
    const input = { ...grant, recipient: owner, date: id, phone };
    expect(await readFriendPhoto(input, secret, db, now)).toBe(image);
    expect(db).toHaveBeenCalledWith('rpc/preview_friend_push_photo','POST',{ sender, recipient: owner, gym_date: id, installation });
    expect(await readFriendPhoto(input, secret, db, now)).toBeNull();
    for (const change of [{recipient:id}, {date:owner}, {installation:owner}, {phone:'a'.repeat(43)+'='}, {signature:null}]) {
      expect(await readFriendPhoto({ ...input, ...change }, secret, db, now)).toBeNull();
    }
    expect(await readFriendPhoto(input, secret, db, now + 901000)).toBeNull();
    expect(db).toHaveBeenCalledTimes(2);
    expect(await friendPhotoGrant({ ...request, sender_id:sender, public_profile:false },device,endpoint,secret)).toBeNull();
    const url = new URL(await avatarLink('https://example.org/',sender,secret,now));
    expect(await avatarIdentity(url,secret,now)).toBe(sender);
    url.search = new URLSearchParams(grant);
    expect(await avatarIdentity(url,secret,now)).toBeNull();
  });
  it('only accepts browser push service endpoints and well-formed credentials', () => {
    for (const host of ['https://web.push.apple.com/x', 'https://updates.push.services.mozilla.com/wpush/v2/x',
      'https://wns2-bl2p.notify.windows.com/w/?token=standard', endpoint]) {
      expect(subscriptionFor(token(host)).endpoint).toBe(host);
    }
    for (const bad of ['http://fcm.googleapis.com/fcm/send/a', 'https://fakepush.apple.com/x',
      'https://web.push.apple.com.evil.example/a', 'https://user@web.push.apple.com/a',
      'https://web.push.apple.com:444/a', 'https://127.0.0.1/x', 'https://fcm.googleapis.com/other']) {
      expect(subscriptionFor(token(bad))).toBeNull();
    }
    for (const bad of [token(endpoint, 'short'), 'wp1_oops', 'unrelated', null]) expect(subscriptionFor(bad)).toBeNull();
  });
  it('addresses the recipient by ID, shows the sender without @, and preserves the exact invitation', () => {
    expect(payloadFor(request, owner, 'photo')).toEqual({ title: 'Robin Lee', body: 'Sent you a friend request',
      requestId: id, target: 'requests', recipientId: owner, icon: 'photo' });
    expect(payloadFor({ ...request, display_name: '' }, owner).title).toBe('robin');
    expect(payloadFor({ date_id: id, host_username: '@sam', starts_at: '2026-01-01T10:30Z', invite_only: true },
      owner, 'avatar', Date.parse('2026-01-01T10:00Z'))).toMatchObject({
      target: 'dates', dateId: id, title: 'sam', recipientId: owner, icon: 'avatar', body: 'Invited you to the gym in 30 min · Tap to join',
    });
    expect(payloadFor({ announcement_id: id, title: 'Notes' }, owner)).toMatchObject({ target: 'updates', announcementId: id });
  });
  it('distinguishes expiry from retries, refuses redirects and skips legacy registrations', async () => {
    const build = vi.fn(async () => ({ method: 'POST' }));
    const send = vi.fn();
    expect(await deliver({ ...device, preview: false }, request, '', build, send)).toBe('skip');
    expect(build).not.toHaveBeenCalled();
    for (const [status, result] of [[201, 'sent'], [410, 'expired'], [404, 'expired'], [429, 'retry'], [503, 'retry']]) {
      send.mockResolvedValueOnce(new Response(null, { status }));
      expect(await deliver(device, request, '', build, send)).toBe(result);
    }
    expect(send).toHaveBeenCalledWith(endpoint, expect.objectContaining({ redirect: 'error' }));
    expect(build.mock.calls[0][0].options.topic).toBe(id.replaceAll('-', ''));
  });
});

describe('Preview service worker tap routing', () => {
  const scope = 'https://example.org/gymapptest2-preview/';
  it.each(['invitation','accepted friend','accepted invite'])('resolves a private %s photo without storing the grant and falls back when access ends', async kind => {
    const secret = 'fixture'.repeat(8), sender = crypto.randomUUID();
    const installation = crypto.randomUUID(), acceptance = kind === 'invitation' ? null : crypto.randomUUID();
    const friend = kind === 'accepted friend';
    const job = { sender_id:sender, acceptance_id:acceptance, ...(friend ? {request_id:id} : {date_id:id}), public_profile:false };
    const grant = await friendPhotoGrant(job,{ ...device, id:installation },endpoint,secret);
    const route = friend ? {target:'friends', friendId:sender} : {target:'dates',dateId:id};
    const push = { ...route, acceptanceId:acceptance, recipientId:owner, title:'Robin', friendPhoto:grant };
    const image = 'data:image/jpeg;base64,/9j/2Q==';
    const db = vi.fn().mockResolvedValueOnce(image).mockResolvedValue(null);
    const fetch = vi.fn(async (_url, init) => {
      const photo = await readFriendPhoto(JSON.parse(init.body), secret, db);
      return new Response(photo, {status:photo ? 200 : 404});
    });
    const events = {}, showNotification = vi.fn();
    const self = { registration:{scope, showNotification, pushManager:{getSubscription:async()=>({endpoint})}},
      addEventListener(type, cb) { events[type] = cb; } };
    runInNewContext(readFileSync('firebase-messaging-sw.js','utf8'), {self, URL, crypto, btoa, TextEncoder, AbortSignal, fetch});
    for (const icon of [image, scope + 'icon-192.png']) {
      let work;
      events.push({ data:{json:()=>push}, waitUntil(p) { work=p; } });
      await work;
      const [title, options] = showNotification.mock.lastCall;
      expect(title).toBe('Robin');
      expect(options.icon).toBe(icon);
      expect(options.data).toEqual({...route, recipientId:owner});
      if (acceptance) {
        expect(options.tag).toBe('gym-preview-accepted-'+acceptance);
        expect(db).toHaveBeenCalledWith('rpc/preview_acceptance_push_photo', 'POST', { sender, recipient:owner, installation, acceptance });
      }
    }
    expect(fetch).toHaveBeenCalledWith(expect.stringMatching(/preview-push\?friend-photo=1$/),
      expect.objectContaining({method:'POST', cache:'no-store', redirect:'error'}));
  });
  const click = async (windows, target = {target:'requests', requestId:id}, tag = 'gym-preview-requests-' + id) => {
    const clients = { matchAll: async () => windows, openWindow: vi.fn() };
    const events = {};
    const self = { registration: { scope: scope + 'phone' }, clients, addEventListener(type, cb) { events[type] = cb; } };
    runInNewContext(readFileSync('firebase-messaging-sw.js', 'utf8'), { self, URL });
    const data = { ...target, recipientId: owner, url: 'https://example.net' };
    let work;
    events.notificationclick({ notification: { tag, data, close() {} }, waitUntil(p) { work = p; } });
    await work;
    return clients.openWindow;
  };
  it('routes a local recap to the intended account and rejects mismatched or invalid months',async()=>{
    const target={target:'recap',period:'2026-12'};
    const open=await click([],target,'gym-preview-recap-2026-12');
    expect(open).toHaveBeenCalledWith(scope+'phone.html?open=recap&recipientId='+owner+'&period=2026-12');
    expect(await click([],target,'gym-preview-recap-2026-11')).not.toHaveBeenCalled();
    expect(await click([],{...target,period:'2026-13'},'gym-preview-recap-2026-13')).not.toHaveBeenCalled();
  });
  it('opens the new friend rather than the pending requests after an acceptance', async () => {
    const open = await click([], {target:'friends', friendId:id});
    expect(open).toHaveBeenCalledWith(scope+'phone.html?open=friends&recipientId='+owner+'&friendId='+id);
  });
  it('opens a clean primary phone when only demos, phone B or other projects are running', async () => {
    const postMessage = vi.fn();
    const open = await click(['index.html?demo-account=x', 'index.html?preview-phone=b', '../gymapptest2/index.html'].map(path =>
      ({ url: new URL(path, scope).href, postMessage })));
    expect(postMessage).not.toHaveBeenCalled();
    expect(open).toHaveBeenCalledWith(scope + 'phone.html?open=requests&recipientId=' + owner + '&requestId=' + id);
  });
  it('routes once to the open primary app frame rather than the wrapper', async () => {
    const postMessage = vi.fn(), focus = vi.fn(async () => {});
    const open = await click([{ url: scope + 'phone.html' }, { url: scope + 'phone-app.html', postMessage, focus }]);
    expect(open).not.toHaveBeenCalled();
    expect(focus).toHaveBeenCalledOnce();
    expect(postMessage).toHaveBeenCalledWith({ type: 'gym:open-requests', requestId: id, recipientId: owner });
  });
});
