import {test, expect} from '@playwright/test';

const uid = '00000000-0000-4000-8000-000000000022';
const robin = '00000000-0000-4000-8000-000000000023';
const sam = '00000000-0000-4000-8000-000000000024';
const stranger = '00000000-0000-4000-8000-000000000025';
const user = {id:uid,email:'fixture@example.invalid',user_metadata:{username:'fixture'},app_metadata:{}};
const friend = (id, username) => ({
  id:'request-'+username,requester_id:uid,target_id:id,status:'accepted',target:{username},
});
const summary = (user_id,username,workouts_count) => ({user_id,username,workouts_count,rank_score:320});
const scoresUpdated = page => page.evaluate(() => window.dispatchEvent(new CustomEvent('gym:scores-updated')));

// Hold a real SDK request until the test has performed the racing action.
function gate() {
  const {promise,resolve} = Promise.withResolvers();
  return {promise,release:resolve};
}

async function signIn({page, baseURL}, overrides = {}, start = '/') {
  const origin = new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  const cloud = {
    friends:[friend(robin,'robin'),friend(sam,'sam')],
    summaries:[summary(uid,'fixture',3),summary(robin,'robin',6),summary(sam,'sam',null),summary(stranger,'stranger',8)],
    activity:[], sets:17, projections:[], friendReads:0, progressReads:[], progress:[], split:[],
    presenceWrites:[],presenceReads:0,shared:[],summaryRequests:[],
    ...overrides,
  };
  await page.context().routeWebSocket(/.*/,socket=>socket.close());
  await page.context().route('**/*',async route=>{
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== origin) return route.abort();
    const path = url.pathname;
    if (path === '/cloud-config.js') return route.fulfill({contentType:'text/javascript',
      body:'window.GYM_CLOUD_CONFIG={url:location.origin,anonKey:"mock"};'});
    if (path.startsWith('/auth/')) return route.fulfill({json:path.endsWith('/token') ?
      {user,access_token:'synthetic',refresh_token:'synthetic',token_type:'bearer',expires_in:3600} : user});
    if (!path.startsWith('/rest/')) return route.continue();
    const send = json => route.fulfill({json});
    if (path.endsWith('/profiles')) {
      const profile = {id:uid,username:'fixture',public_profile:true,share_scores:cloud.sharing ?? true};
      return send(request.headers().accept?.includes('object+json') ? profile : [profile]);
    }
    if (path.endsWith('/friend_requests')) {
      cloud.friendReads++;
      if (cloud.delayFriends) await cloud.delayFriends.promise;
      return send(cloud.friends);
    }
    if (path.endsWith('/rpc/friend_summaries')) {
      const ids = request.postDataJSON()?.member_ids;
      const filter = url.searchParams.get('user_id');
      cloud.summaryRequests.push({ids,filter});
      if (cloud.legacy && ids) return route.fulfill({status:404,json:{code:'PGRST202',message:'Missing overload'}});
      const requested = ids || filter?.replace(/^(in\.\(|eq\.)|\)$/g,'').split(',');
      return send(cloud.summaries.filter(row=>!requested || requested.includes(row.user_id)).slice(0,1000));
    }
    if (path.endsWith('/gym_dates')) return send(cloud.dates || []);
    if (path.endsWith('/gym_date_invites')) return send(cloud.invites || []);
    if (path.endsWith('/gym_date_rsvps')) return send(url.searchParams.has('user_id') ? [] : cloud.rsvps || []);
    if (path.endsWith('/profile_pictures')) {
      const requested = url.searchParams.get('user_id') || '';
      return send((cloud.pictures || []).filter(p=>requested.includes(p.user_id)));
    }
    if (path.endsWith('/rpc/touch_workout_progress')) { cloud.shared.push(request.postDataJSON()); return send(true); }
    if (path.endsWith('/rpc/touch_activity')) { cloud.presenceWrites.push(request.postDataJSON()); return send(null); }
    if (path.endsWith('/rpc/friend_activity')) { cloud.presenceReads++; return send(cloud.activity); }
    if (path.endsWith('/announcements')) return send(cloud.announcements || []);
    if (path.endsWith('/rpc/friend_workout_progress')) {
      cloud.progressReads.push(request.postDataJSON());
      return send(cloud.progress);
    }
    if (path.endsWith('/rpc/member_workout_split')) return send(cloud.split);
    if (path.endsWith('/leaderboard_stats') && request.method()==='GET' &&
        url.searchParams.get('select')==='user_id,sets_count:rank_details->sets_count') {
      cloud.projections.push(url.searchParams.get('user_id'));
      const rows = [{user_id:uid,sets_count:0},{user_id:robin,sets_count:cloud.sets}];
      if (cloud.delaySets) await cloud.delaySets.promise;
      return send(rows);
    }
    return send([]);
  });
  page.on('pageerror',error=>{throw error;});
  await page.goto(start);
  const form = page.locator('#authForm');
  await form.locator('[name=email]').fill(user.email);
  await form.locator('[name=password]').fill('synthetic-only');
  await form.locator('[name=password]').press('Enter');
  await expect(page.locator('html')).not.toHaveAttribute('data-account-required');
  if (start === '/') await expect(page.locator('#page-today')).toBeVisible();
  return cloud;
}

const openCrew = page => page.locator('.nav-btn[data-page=crew]').click();
const friendRow = page => page.locator('.leaderboard-row[data-view-profile="'+robin+'"]');

const requestId = '00000000-0000-4000-8000-000000000033';
const dateId = '00000000-0000-4000-8000-000000000034';
const pendingRequest = {id:requestId,requester_id:sam,target_id:uid,status:'pending',requester:{username:'sam'}};
const gymInvitation = () => ({id:dateId,host_id:robin,host:{username:'robin'},invite_only:true,
  starts_at:new Date(Date.now()+3600000).toISOString(),duration_min:60});
const tap = (page,data) => page.evaluate(payload => {
  navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:payload}));
},data);
const refreshSocial = page => page.evaluate(() => new Promise(resolve => {
  window.addEventListener('gym:crew-updated', () => resolve(), {once:true});
  document.dispatchEvent(new Event('visibilitychange'));
}));
const refreshDates = page => page.evaluate(async () => (await import('/js/ui/gym-dates.js')).refreshGymDates());

test('a friend acceptance shows the new friend’s photo once and opens their own row', async ({page,baseURL}) => {
  await page.setViewportSize({width:320,height:740});
  const picture = await page.evaluate(()=>document.createElement('canvas').toDataURL('image/jpeg'));
  const sent = {...friend(robin,'robin'),id:requestId,status:'pending',target:{username:'robin',display_name:'@Robin Lee'}};
  const cloud = await signIn({page,baseURL},{friends:[sent,friend(sam,'sam')]});
  await openCrew(page);
  await page.locator('#crew-tab-friends').click();
  await expect(page.locator(`[data-cancel-request="${requestId}"]`)).toBeVisible();
  await expect(page.locator('#toast.show')).toHaveCount(0);
  cloud.pictures = [{user_id:robin,image_data:picture,updated_at:'2026-01-03'}];
  sent.status = 'accepted';
  await refreshSocial(page);
  const toast = page.locator('#toast.show');
  await expect(toast).toContainText('Robin Lee accepted your friend request');
  await expect(toast).not.toContainText('@');
  await expect(toast.locator('.toast-person img')).toHaveAttribute('src',picture);
  await toast.getByRole('button',{name:'See'}).click();
  await expect(page.locator(`.friend-row [data-view-profile="${robin}"]`)).toBeFocused();
  await refreshSocial(page);
  await expect(toast).toHaveCount(0);
});

test('friend acceptance taps only reveal the matching account’s current friend', async ({page,baseURL}) => {
  const sent = {...friend(sam,'sam'),status:'pending'};
  await signIn({page,baseURL},{friends:[friend(robin,'robin'),sent]},
    `/?open=friends&friendId=${robin}&recipientId=${uid}`);
  const row = page.locator(`.friend-row [data-view-profile="${robin}"]`);
  await expect(row).toBeFocused();
  await expect(page).toHaveURL(baseURL + '/');
  await expect(page.locator('#toast.show')).toHaveCount(0);
  await tap(page,{type:'gym:open-friends',friendId:sam,recipientId:stranger});
  await tap(page,{type:'gym:open-friends',friendId:'invalid',recipientId:uid});
  await expect(row).toBeFocused();
  await tap(page,{type:'gym:open-friends',friendId:sam,recipientId:uid});
  await expect(page.locator('#crew-tab-friends')).toBeFocused();
  await expect(page.locator('#toast')).toContainText('no longer on your friends list');
  await expect(page.locator('[data-cancel-request]')).not.toBeFocused();
});

test('an invitee’s first positive reply shows their picture, while public joins and later changes stay quiet', async ({page,baseURL}) => {
  await page.setViewportSize({width:430,height:860});
  const picture = await page.evaluate(()=>document.createElement('canvas').toDataURL('image/jpeg'));
  const own = {...gymInvitation(),host_id:uid,host:{username:'fixture'}};
  const other = {...own,id:'public',invite_only:false};
  const reply = {date_id:dateId,user_id:robin,status:'maybe',user:{username:'robin'}};
  const cloud = await signIn({page,baseURL},{
    dates:[own,other],invites:[{date_id:dateId,user_id:robin},{date_id:dateId,user_id:sam}],
    rsvps:[reply,{date_id:dateId,user_id:sam,status:'going'}],
    friends:[{...friend(robin,'robin'),target:{username:'robin',display_name:'@Robin Lee'}},friend(sam,'sam')],
    pictures:[{user_id:robin,image_data:picture,updated_at:'2026-01-03'}],
  });
  const toast = page.locator('#toast.show');
  await refreshDates(page);
  await refreshSocial(page);
  await expect(toast).toHaveCount(0);
  cloud.rsvps.push({date_id:other.id,user_id:robin,status:'going'}, {date_id:dateId,user_id:stranger,status:'going'});
  reply.status='no';
  await refreshDates(page);
  await expect(toast).toHaveCount(0);
  reply.status='late';
  await refreshDates(page);
  await expect(toast).toContainText('Robin Lee accepted your gym invite');
  await expect(toast).not.toContainText('@');
  await expect(toast.locator('.toast-person img')).toHaveAttribute('src',picture);
  await toast.getByRole('button',{name:'See'}).click();
  await expect(page.locator(`[data-key="gd-${dateId}"]`)).toBeFocused();
  for (const status of ['going','maybe','late']) {
    reply.status=status;
    await refreshDates(page);
    await expect(toast).toHaveCount(0);
  }
  reply.checked_in_at=new Date().toISOString();
  await refreshDates(page);
  await expect(toast).toHaveCount(0);
});

test('notification taps survive sign-in, focus the matching rows and ignore stale or wrong-account targets', async ({page,baseURL}) => {
  const delayFriends = gate();
  const cloud = await signIn({page,baseURL},{
    delayFriends, friends:[friend(robin,'robin'),pendingRequest],
  }, `/?preview-build=demo&open=requests&requestId=${requestId}&recipientId=${uid}`);
  try {
    await expect(page).toHaveURL(/\/\?preview-build=demo$/);
    await expect(page.locator('#page-crew')).toBeVisible();
  } finally { delayFriends.release(); }
  const request = page.locator(`[data-key="req-${requestId}"]`);
  await expect(request).toBeFocused();
  await expect(request.getByRole('button',{name:'Accept request from sam'})).toBeEnabled();
  await tap(page,{type:'gym:open-dates',dateId,recipientId:stranger});
  await tap(page,{type:'gym:open-dates',dateId:'../wrong-id'});
  await expect(request).toBeFocused();
  cloud.dates = [gymInvitation()];
  await tap(page,{type:'gym:open-dates',dateId});
  await expect(page.locator(`[data-key="gd-${dateId}"]`)).toBeFocused();
  await tap(page,{type:'gym:open-updates'});
  await expect(page.locator('#ann-tab-update')).toHaveAttribute('aria-selected','true');
  cloud.friends = [friend(robin,'robin')];
  await tap(page,{type:'gym:open-requests',requestId,recipientId:uid});
  await expect(page.locator('#toast')).toContainText('no longer pending');
  await expect(request).toHaveCount(0);
});

test('a notification tap waits for the workout menu and keeps the unfinished set and invitation intact', async ({page,baseURL}) => {
  const writes = [];
  page.on('request', request => {
    if (/\/(gym_date_rsvps|friend_requests)\?/.test(request.url()) && request.method() !== 'GET') writes.push(request.method());
  });
  await signIn({page,baseURL},{dates:[gymInvitation()]}, `/?open=requests&requestId=${requestId}&recipientId=${stranger}`);
  await expect(page.locator('#page-today')).toBeVisible();
  await startBenchSession(page);
  const work = page.locator('.work-sets tbody tr').first();
  await work.locator('.w').fill('40');
  await work.locator('.r').fill('7');
  await page.locator('#sessionOptions').click();
  await tap(page,{type:'gym:open-dates',dateId});
  const sheet = page.getByRole('dialog',{name:'Push'}).and(page.locator('.workout-options'));
  await expect(sheet).toBeVisible();
  await expect(page.locator('#page-crew')).toBeHidden();
  await sheet.getByRole('button',{name:'Close'}).click();
  await expect(page.locator(`[data-key="gd-${dateId}"]`)).toBeFocused();
  await page.goBack();
  await expect(page.locator('#page-today')).toBeVisible();
  await page.locator('#activeBar button').click();
  await expect(work.locator('.w')).toHaveValue('40');
  await expect(work.locator('.r')).toHaveValue('7');
  await expect(work.locator('.d')).not.toBeChecked();
  expect(writes).toEqual([]);
});

test('notification taps open only the primary Preview phone and clear one-shot URLs', async ({page,baseURL}) => {
  await signIn({page,baseURL},{friends:[friend(robin,'robin'),pendingRequest],dates:[gymInvitation()]});
  await page.goto(`/index.html?open=dates&dateId=${dateId}`);
  await expect(page.locator(`[data-key="gd-${dateId}"]`)).toBeFocused();
  await expect(page).toHaveURL(/\/index\.html$/);
  await page.goto(`/phone.html?phones=2&open=requests&requestId=${requestId}&recipientId=${uid}`);
  const first = page.frameLocator('iframe').first(), second = page.frameLocator('iframe').last();
  await expect(first.locator(`[data-key="req-${requestId}"]`)).toBeFocused();
  await expect(page).toHaveURL(/\/phone\.html\?phones=2$/);
  for (const frame of page.frames()) expect(frame.url()).not.toMatch(/(open|requestId|recipientId)=/);
  await tap(page,{type:'gym:open-dates',dateId});
  await expect(first.locator(`[data-key="gd-${dateId}"]`)).toBeFocused();
  await expect(second.locator('#authForm')).toBeVisible();
});

test('social alerts show permitted sender pictures and names without handles', async ({page,baseURL}) => {
  await page.setViewportSize({width:320,height:760});
  const picture = await page.evaluate(()=>document.createElement('canvas').toDataURL('image/jpeg'));
  const cloud = await signIn({page,baseURL},{
    friends:[
      {...friend(robin,'robin'),target:{username:'robin',display_name:'Robin Lee'}},
      {id:'request-sam',requester_id:sam,target_id:uid,status:'pending',requester:{username:'sam',display_name:'Sam Li'}},
    ],
    pictures:[robin,sam].map(user_id=>({user_id,image_data:picture,updated_at:'2026-01-02'})),
  });
  const toast = page.locator('#toast');
  await expect(toast).toContainText('Sam Li sent you a friend request');
  await expect(toast.locator('.toast-person img')).toHaveAttribute('src',picture);
  await toast.getByRole('button',{name:'See'}).click();
  await expect(page.locator('.request-person b')).toHaveText('Sam Li');
  cloud.dates = [{id:'date-1',host_id:robin,host:{username:'robin'},invite_only:true,
    starts_at:new Date(Date.now()+3600000).toISOString(),duration_min:60}];
  await page.evaluate(async ()=>(await import('/js/ui/gym-dates.js')).refreshGymDates());
  await expect(toast).toContainText('Robin Lee invited you to the gym');
  await expect(toast.locator('.toast-person img')).toHaveAttribute('src',picture);
  await page.locator('#crew-tab-ranking').click();
  const date = page.locator('#page-crew .gd-teaser');
  await expect(date).toContainText('Robin Lee invited you');
  await expect(date.locator('img')).toHaveAttribute('src',picture);
  await date.click();
  await expect(page.locator('.gd-host')).toContainText('Robin Lee invited you');
  await expect(page.locator('.gd-host img')).toHaveAttribute('src',picture);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
});

for (const legacy of [false,true]) test('summary reads select only requested members before the row cap, legacy=' + legacy, async ({page,baseURL}) => {
  // Signing in publishes scores and may refresh an open board. Finish that
  // separate action before measuring the requests caused by opening a profile.
  await page.addInitScript(() => {
    window.firstSync = new Promise(resolve => window.addEventListener('gym:synced', () => resolve(true), {once:true}));
  });
  const unrelated = Array.from({length:1001},(_,i)=>summary('other-'+i,'other',5));
  const cloud = await signIn({page,baseURL},{legacy,summaries:[...unrelated,summary(robin,'robin',6),summary(uid,'fixture',3)]});
  await page.evaluate(() => window.firstSync);
  await openCrew(page);
  await expect(friendRow(page)).toBeVisible();
  expect(cloud.summaryRequests[0].ids.sort()).toEqual([uid,robin,sam].sort());
  if (legacy) expect(cloud.summaryRequests[1].filter).toContain(robin);
  cloud.summaryRequests.length = 0;
  const name = await page.evaluate(async id=>{
    const {loadMemberProfile} = await import('/js/cloud/profile-banners.js');
    return (await loadMemberProfile(id))?.username;
  },robin);
  expect(name).toBe('robin');
  expect(cloud.summaryRequests).toEqual([legacy ? {filter:'eq.'+robin} : {ids:[robin],filter:null}]);
});

test('only visible Friends lists request presence and a fresh board is reused', async ({page,baseURL}) => {
  await page.clock.install();
  await page.addInitScript(() => {
    window.firstSync = new Promise(resolve => window.addEventListener('gym:synced', () => resolve(true), {once:true}));
  });
  const cloud = await signIn({page,baseURL});
  await page.evaluate(() => window.firstSync);
  // Keep the 30-second periodic refresh outside the tab-change measurement,
  // including when a slow WebKit login has already consumed most of that time.
  await page.clock.pauseAt(new Date(Date.now()+2000));
  await page.clock.fastForward(31000);
  expect(cloud.summaryRequests).toHaveLength(0);
  await openCrew(page);
  await expect(friendRow(page)).toBeVisible();
  const initial = cloud.summaryRequests.length;
  expect(initial).toBeGreaterThan(0);
  await page.locator('#crew-tab-friends').click();
  await expect(page.locator('.friend-row').first()).toBeVisible();
  await page.locator('#crew-tab-dates').click();
  await expect(page.locator('#crew-tab-dates')).toHaveAttribute('aria-selected','true');
  const reads = cloud.presenceReads, writes = cloud.presenceWrites.length;
  await page.clock.fastForward(12000);
  await expect.poll(() => cloud.presenceWrites.length).toBeGreaterThan(writes);
  expect(cloud.presenceReads).toBe(reads);
  expect(cloud.summaryRequests).toHaveLength(initial);
  await page.locator('#crew-tab-ranking').click();
  await page.clock.fastForward(1200);
  await expect.poll(() => cloud.presenceReads).toBeGreaterThan(reads);
  await expect.poll(() => cloud.summaryRequests.length).toBeGreaterThan(initial);
});

test('last seen updates next to the handle and clears for online or missing activity', async ({page,baseURL}) => {
  const cloud = await signIn({page,baseURL},{activity:[{user_id:robin,seen_at:new Date(Date.now()-3*3600000).toISOString()}]});
  await openCrew(page);
  const row = friendRow(page);
  const stamp = row.locator('.member-heading .member-seen');
  await expect(stamp).toHaveText('3h');
  await expect(row).toHaveAccessibleDescription('Last seen 3h ago');
  const refresh = () => page.evaluate(async ()=>(await import('/js/cloud/activity.js')).refreshPresence());
  cloud.activity = [{user_id:robin,seen_at:new Date().toISOString(),heartbeat_seconds:60}];
  await refresh();
  await expect(stamp).toBeHidden();
  await expect(row.locator('.member-presence')).toHaveText('Online');
  cloud.activity = [];
  await refresh();
  await expect(stamp).toBeHidden();
  await expect(row.locator('.member-presence')).toHaveText('Offline');
});

test('unread announcements share the Friends mark until the last unread tab is opened',async ({page,baseURL})=>{
  const post = {author_id:sam,title:'Latest',body:'Preview',created_at:new Date().toISOString()};
  await signIn({page,baseURL},{announcements:[{...post,id:'1',kind:'update'}]});
  const nav = page.locator('#bottomNav [data-page=crew]');
  await expect(nav).toHaveAccessibleName('Friends, 1 unread announcement');
  await expect(nav.locator('.badge')).toHaveText('!');
  await openCrew(page);
  await expect(page.locator('#crew-tab-announcements .ann-mark')).toHaveText('!');
  await page.locator('#crew-tab-announcements').click();
  await expect(page.locator('#ann-tab-update .ann-mark')).toHaveText('!');
  await expect(nav.locator('.badge')).toBeVisible();
  await page.locator('#ann-tab-update').click();
  await expect(nav.locator('.badge')).toBeHidden();
  await expect(nav).toHaveAccessibleName('Friends');
});

test('slow friend discovery on first open only ranks accepted members sharing scores', async ({page,baseURL})=>{
  const delayFriends = gate();
  const cloud = await signIn({page,baseURL},{delayFriends});
  try {
    await expect.poll(()=>cloud.friendReads).toBeGreaterThan(0);
    await openCrew(page);
  } finally { delayFriends.release(); }
  await expect(friendRow(page)).toBeVisible();
  await expect(page.locator('.leaderboard-row')).toHaveCount(2);
  await page.locator('[data-leaderboard-picker]').click();
  await page.locator('[data-board=sets]').click();
  await expect(page.locator('.leaderboard-row').first()).toContainText('robin');
  await expect(friendRow(page)).toContainText('17 sets');
  await expect(page.locator('.leaderboard-row').last()).toContainText('0 sets');
  expect(cloud.projections.some(filter=>filter.includes(robin))).toBe(true);
  expect(cloud.projections.every(filter=>!filter.includes(sam) && !filter.includes(stranger))).toBe(true);
});

test('a score change during a delayed read refreshes the selected board without leaving Friends',async ({page,baseURL})=>{
  const cloud = await signIn({page,baseURL});
  await openCrew(page);
  await expect(friendRow(page)).toBeVisible();
  await page.locator('[data-leaderboard-picker]').click();
  await page.locator('[data-board=sets]').click();
  await expect(friendRow(page)).toContainText('17 sets');
  const prior = cloud.projections.length;
  const delaySets = cloud.delaySets = gate();
  try {
    cloud.sets = 21;
    await scoresUpdated(page);
    await expect.poll(()=>cloud.projections.length).toBeGreaterThan(prior);
    cloud.sets = 14; // A corrected log can reduce a score.
    await scoresUpdated(page);
  } finally { delaySets.release(); }
  await expect(friendRow(page)).toContainText('14 sets');
});

test('removed friends disappear even when the summary RPC still lists their profile',async ({page,baseURL})=>{
  const cloud = await signIn({page,baseURL});
  await openCrew(page);
  await expect(friendRow(page)).toBeVisible();
  const prior = cloud.friendReads;
  cloud.friends = [friend(sam,'sam')];
  await page.locator('.nav-btn[data-page=today]').click();
  await openCrew(page);
  await expect.poll(()=>cloud.friendReads).toBeGreaterThan(prior);
  await expect(friendRow(page)).toHaveCount(0);
  await expect(page.locator('.leaderboard-row')).toHaveCount(1);
});

test('active workouts appear and clear even when no one shares leaderboard scores',async ({page,baseURL})=>{
  const cloud = await signIn({page,baseURL},{summaries:[]});
  await openCrew(page);
  await expect(page.locator('#crew-panel')).toBeVisible();
  await expect(page.locator('.leaderboard-row')).toHaveCount(0);
  cloud.activity = [robin,stranger].map(user_id=>({
    user_id,workout:'Push',seen_at:new Date().toISOString(),heartbeat_seconds:60,
  }));
  const training = page.locator('[data-training-now]');
  await expect(training).toHaveAccessibleName('Training now, 1 friend');
  await training.click();
  const people = page.locator('[data-training-member]');
  await expect(people).toHaveCount(1);
  await expect(people.first()).toContainText('robin');
  cloud.progress = [{progress:[{name:'Bench Press',done:3,total:3},{name:'Push-Up',done:1,total:2}]}];
  await people.first().click();
  const detail = page.locator('[data-training-detail]');
  await expect(detail).toContainText('4 / 5 sets');
  await expect(detail).toContainText('Bench Press');
  expect(cloud.progressReads[0]).toEqual({member:robin,workout_name:'Push'});
  cloud.activity = [];
  await expect(detail).toContainText('no longer available');
  await expect(detail).not.toContainText('Bench Press');
  await expect(people).toHaveCount(0);
  await expect(training).toBeHidden();
});

test('a saved split without live progress only shows the matching planned workout',async ({page,baseURL})=>{
  const cloud = await signIn({page,baseURL});
  cloud.activity = [{user_id:robin,workout:'Push',seen_at:new Date().toISOString(),heartbeat_seconds:60}];
  cloud.split = [
    {workout_name:'Legs',exercises:[{name:'Leg Press',sets:4,target:'8'}]},
    {workout_name:'Push',exercises:[{name:'Barbell Bench Press',sets:3,target:'10'}]},
  ];
  await openCrew(page);
  await page.locator('[data-training-now]').click();
  await page.locator('[data-training-member]').click();
  const detail = page.locator('[data-training-detail]');
  await expect(detail).toContainText('Planned routine');
  await expect(detail).toContainText('Bench Press');
  await expect(detail).not.toContainText('Leg Press');
  await expect(detail.locator('progress')).toHaveCount(0);
});

async function startBenchSession(page) {
  await page.evaluate(async () => {
    const {state,savePlan,saveSettings} = await import('/js/state.js');
    state.settings.autoWarmup=false;
    state.settings.weightPicker=false;
    state.workouts.Push=[{name:'Barbell Bench Press',sets:2,rest:0,note:'keep this private',target:'8'}];
    state.schedule[(new Date().getDay()+6)%7]='Push';
    saveSettings(); savePlan();
  });
  await page.locator('[data-start-now=Push]').click();
}

test('progress opt-in only shares the current exercise names and working rounds', async ({page,baseURL})=>{
  const cloud = await signIn({page,baseURL});
  await startBenchSession(page);
  const work = page.locator('.work-sets tbody tr').first();
  await work.locator('.w').fill('40');
  await work.locator('.r').fill('8');
  await work.locator('.d').check();
  await expect.poll(()=>cloud.presenceWrites.some(item=>item.workout_name==='Push')).toBe(true);
  expect(cloud.shared).toEqual([]);
  const menu = page.locator('#sessionOptions');
  await menu.click();
  const share = page.locator('[data-option=share]');
  await share.click();
  await page.getByRole('button',{name:'Cancel',exact:true}).click();
  expect(cloud.shared).toEqual([]);
  await menu.click();
  await share.click();
  await page.getByRole('button',{name:'Share this workout',exact:true}).click();
  await expect.poll(()=>cloud.shared.length).toBeGreaterThan(0);
  expect(cloud.shared.at(-1)).toEqual({workout_name:'Push',fast:true,share_progress:true,
    progress:[{name:'Bench Press',done:1,total:2}]});
  await expect(page.locator('#sessionDate')).toContainText('Sharing');
  await work.locator('.d').uncheck();
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('gym:active-changed')));
  await expect.poll(()=>cloud.shared.at(-1)?.progress[0].done).toBe(0);
  await menu.click();
  await expect(share).toHaveText('Stop sharing progress');
  const before = cloud.presenceWrites.length;
  await share.click();
  await expect.poll(()=>cloud.presenceWrites.length).toBeGreaterThan(before);
  await expect(page.locator('#sessionDate')).not.toContainText('Sharing');
  const count = cloud.shared.length;
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('gym:active-changed')));
  await expect.poll(()=>cloud.presenceWrites.length).toBeGreaterThan(before+1);
  expect(cloud.shared).toHaveLength(count);
  expect(cloud.presenceWrites.at(-1)).toEqual({workout_name:'Push',fast:true});
});

test('private scores link opens the sharing control without changing consent', async ({page,baseURL})=>{
  await signIn({page,baseURL},{sharing:false,summaries:[summary(robin,'robin',6)]});
  await openCrew(page);
  await page.locator('[data-board-privacy]').click();
  const toggle = page.locator('[data-score-sharing]');
  await expect(toggle).toBeVisible();
  await expect(toggle).not.toBeChecked();
  await expect(toggle).toBeFocused();
});

test('Settings clears a failed diary status after retrying the signed-in backup', async ({page,baseURL}) => {
  await page.setViewportSize({width:320,height:720});
  await page.addInitScript(() => {
    window.firstSync = new Promise(resolve => window.addEventListener('gym:synced', () => resolve(true), {once:true}));
  });
  await signIn({page,baseURL},{sharing:false});
  await page.evaluate(() => window.firstSync);
  const uploaded = [];
  let blocked = true;
  const origin = new URL(baseURL).origin;
  await page.route(origin+'/rest/v1/private_food_diaries**',route => blocked
    ? route.fulfill({status:403,json:{message:'Synthetic rejection'}})
    : route.fulfill({json:[]}));
  await page.route(origin+'/rest/v1/rpc/save_private_food_diary', route => {
    uploaded.push(route.request().postDataJSON());
    return route.fulfill({json:1});
  });
  const result = await page.evaluate(async () => {
    const {write}=await import('/js/core/store.js');
    const {account,retryFoodBackup}=await import('/js/cloud/sync.js');
    write('dietDiary:'+account.user.id,[{id:'one-meal',name:'Porridge',portions:1}],{silent:true});
    return retryFoodBackup();
  });
  expect(result).toBe(false);
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-settings-section=backup]').click();
  const overall=page.locator('[data-account-sync]');
  await expect(overall).toContainText('Diary backup failed');
  await page.locator('[data-key=food-backup] summary').click();
  blocked=false;
  await page.locator('[data-retry-diary]').click();
  await expect(page.locator('[data-diary-backup]')).toHaveText('Diary synced');
  await expect(overall).toHaveText('Diary synced.');
  expect(uploaded).toHaveLength(1);
  expect(uploaded[0].expected_user).toBe(uid);
  expect(uploaded[0].next_diary[''][0].id).toBe('one-meal');
});
