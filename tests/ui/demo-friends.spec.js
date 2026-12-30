import { expect, test } from '@playwright/test';

async function openDemoFriends(page, baseURL, width) {
  const errors = [], remote = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin === new URL(baseURL).origin) return route.continue();
    remote.push(url.pathname);
    return route.abort();
  });
  await page.routeWebSocket(/.*/, socket => { remote.push(socket.url()); return socket.close(); });
  await page.setViewportSize({width, height:760});
  await page.goto(baseURL);
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo="lab"]').click();
  await page.locator('.nav-btn[data-page=crew]').click();
  await expect(page.locator('[data-demo-friends]')).toBeVisible();
  await expect(page.locator('.leaderboard-row')).toHaveCount(4);
  return () => {
    expect(errors).toEqual([]);
    expect(remote).toEqual([]);
  };
}

test('Guest Friends keeps requests, profiles and gym dates local to the demo', async ({page, baseURL}) => {
  const expectLocal = await openDemoFriends(page, baseURL, 320);
  await page.locator('[data-leaderboard-picker]').click();
  await page.locator('[data-board="body-weight"]').click();
  await expect(page.locator('.leaderboard-row').first()).toContainText('kg');
  await page.locator('#crew-tab-friends').click();
  await page.getByRole('button',{name:'Accept request from sam'}).click();
  await expect(page.locator('.friend-profile-link')).toHaveCount(4);
  await page.getByRole('button',{name:'View mia profile'}).click();
  const profile = page.locator('.member-profile-sheet');
  await expect(profile).toContainText('Training time');
  await expect(profile.locator('[data-copy-split]')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'View sam profile'}).click();
  await expect(profile.locator('.profile-identity')).toContainText('sam');
  await expect(profile.locator('[data-strength-lift], [data-copy-split], .cal-cell.logged')).toHaveCount(0);
  await profile.getByRole('tab',{name:'Meals'}).click();
  await expect(profile.locator('.friend-meals')).toContainText('Nothing logged');
  await page.keyboard.press('Escape');
  await page.locator('#friendName').fill('chris');
  await page.locator('#addFriendForm button').click();
  await page.getByRole('button',{name:'Cancel request to chris'}).click();
  await expect(page.locator('[data-cancel-request]')).toHaveCount(0);
  await page.locator('#crew-tab-dates').click();
  await page.locator('[data-gd-reply="going"]').click();
  await page.locator('[data-gd-comment-form] input').fill('See you there');
  await page.locator('[data-gd-comment-form] button').click();
  await expect(page.locator('.gd-comment-text')).toHaveText('See you there');
  await page.locator('[data-gd-new="0"]').click();
  await page.getByRole('button',{name:/Post: I’m going now/}).click();
  await page.locator('[data-gd-checkin]').click();
  await expect(page.locator('.gd-here')).toBeVisible();
  await page.reload();
  await page.locator('.nav-btn[data-page=crew]').click();
  await page.locator('#crew-tab-dates').click();
  await expect(page.locator('[data-gd-reply="going"]')).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('.gd-here')).toBeVisible();
  await expect(page.locator('.gd-comment-text')).toHaveText('See you there');
  await page.locator('#crew-tab-friends').click();
  await expect(page.getByRole('button',{name:'View sam profile'})).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expectLocal();
});

test('Friends keeps long handles, requests and live workout details readable at 320px', async ({page,baseURL}) => {
  const expectLocal = await openDemoFriends(page, baseURL, 320);
  await page.locator('#crew-tab-friends').click();
  await expect(page.getByRole('button',{name:'View mia profile'})).toHaveAccessibleDescription(/In workout · Legs.*Platinum 3/i);
  await expect(page.getByRole('button',{name:'View jay profile'})).toHaveAccessibleDescription(/Tomorrow: Pull/i);
  const live = page.getByRole('button',{name:'Training now, 2 friends'});
  await live.click();
  await expect(page.locator('[data-training-member]')).toHaveCount(2);
  await page.keyboard.press('Escape');
  await expect(live).toBeFocused();

  const name = 'w'.repeat(20);
  const showList = async withPeople => page.evaluate(async ({name,withPeople}) => {
    const {write} = await import('/js/core/store.js');
    const {renderCrew} = await import('/js/ui/crew.js');
    const person = (id,username) => ({id,username,userId:'demo-'+id});
    write('demoFriends',{
      friends:withPeople ? [person('mia',name)] : [],
      incoming:withPeople ? [person('incoming',name.slice(1))] : [],
      outgoing:withPeople ? [person('outgoing','another_long_handle')] : [],
      dates:[],comments:[],rsvps:[],
    });
    renderCrew();
  },{name,withPeople});
  await showList(true);
  await expect(page.getByRole('button',{name:'View '+name+' profile'})).toBeVisible();
  await expect(page.locator('[data-decline]')).toHaveText('Decline');
  await expect(page.locator('.friend-card')).toHaveCount(3);
  const overflow = await page.locator('.friend-card, .request-person b, .friend-profile-link .row-main b').evaluateAll(
    nodes => nodes.filter(el=>el.scrollWidth>el.clientWidth+1 || el.scrollHeight>el.clientHeight+1).map(el=>el.className));
  expect(overflow).toEqual([]);
  await page.locator('[data-cancel-request]').click();
  await expect(page.locator('[data-cancel-request]')).toHaveCount(0);
  await showList(false);
  await expect(page.locator('.friends-empty')).toContainText('Enter a username');
  await expect(page.locator('[data-training-now], .friend-card')).toHaveCount(0);
  expectLocal();
});

test('Demo profiles show local training and meals and let you copy only a friend’s routines', async ({page,baseURL}) => {
  const expectLocal = await openDemoFriends(page, baseURL, 390);
  const profile = page.locator('.member-profile-sheet');
  const preview = page.locator('.shared-workout-preview');
  const planSize = () => page.evaluate(async () => Object.keys((await import('/js/state.js')).state.workouts).length);
  const before = await planSize();
  await page.evaluate(async () => {
    const {write} = await import('/js/core/store.js');
    write('dietDiary:guest:goals',{kcal:2345,protein:123,carbs:215,fat:62});
  });
  await page.getByRole('button',{name:/View You profile/}).click();
  await expect(profile.getByRole('tab',{name:'Stats'})).toHaveAttribute('aria-selected','true');
  await expect(profile.locator('[data-routine-preview]')).toHaveCount(before);
  await expect(profile.locator('[data-copy-split]')).toHaveCount(0);
  await profile.locator('[data-routine-preview]').first().click();
  await expect(preview.locator('.ex-card').first()).toBeVisible();
  await expect(preview.getByRole('button',{name:'Copy workout'})).toHaveCount(0);
  await page.keyboard.press('Escape');
  await profile.getByRole('tab',{name:'Meals'}).click();
  const breakfast = await page.evaluate(async () => {
    const {read} = await import('/js/core/store.js');
    const {ymd} = await import('/js/core/dates.js');
    return read('dietDiary:guest', []).find(meal=>meal.date === ymd()).name;
  });
  await expect(profile.locator('.day-meals')).toContainText(breakfast);
  await expect(profile.locator('.diary-balance')).toContainText('/ 2,345 kcal eaten');
  await expect(profile.locator('.diary-nutrients progress').first()).toHaveAttribute('max','123');
  await expect(profile.locator('.meals-summary button')).toHaveCount(0);
  await page.keyboard.press('Escape');

  const mia = page.getByRole('button',{name:/View mia profile/});
  const rank = await mia.locator('.leaderboard-strength').getAttribute('title');
  await mia.click();
  await expect(profile.locator('.profile-overall-rank')).toContainText(rank);
  await profile.locator('[data-muscle]:not(.unranked)').first().press('Enter');
  await profile.locator('[open] [data-strength-lift]').first().click();
  const calculation = page.locator('.shared-rank-calculation');
  await expect(calculation.locator('.scoring-set')).toContainText('×');
  await calculation.locator('.rank-formula summary').click();
  await expect(calculation.locator('.rank-formula p').last()).toContainText('LP');
  await page.keyboard.press('Escape');

  const month = profile.locator('[data-current-month]');
  const current = await month.getAttribute('aria-label');
  await profile.getByRole('button',{name:'Previous month'}).click();
  await expect(month).not.toHaveAttribute('aria-label',current);
  await expect(month.locator('.cal-cell.logged').first()).toBeVisible();
  await profile.getByRole('tab',{name:'Meals'}).click();
  await expect(profile.locator('.diary-balance')).toContainText('/ 1,700 kcal eaten');
  await profile.getByRole('button',{name:'Previous day'}).click();
  await expect(profile.getByRole('button',{name:'Next day'})).toBeEnabled();
  await profile.getByRole('tab',{name:'Stats'}).click();

  const routines = profile.locator('[data-routine-preview]');
  const count = await routines.count();
  await routines.first().click();
  await preview.getByRole('button',{name:'Copy workout'}).click();
  await expect.poll(planSize).toBe(before+1);
  await profile.locator('[data-copy-split]').click();
  await page.getByRole('button',{name:'Copy to Plan'}).click();
  await expect.poll(planSize).toBe(before+1+count);
  expectLocal();
});

test('Profile Meals shows read-only portions and partial totals, with a separate totals toggle', async ({page,baseURL}) => {
  const expectLocal = await openDemoFriends(page, baseURL, 320);
  await page.getByRole('button',{name:/View mia profile/}).click();
  const profile = page.locator('.member-profile-sheet');
  await profile.getByRole('tab',{name:'Meals'}).click();
  const meals = profile.locator('.friend-meals');
  await expect(meals.locator('.diary-meal')).toHaveCount(3);
  await expect(meals.locator('[data-macro] > b > .icon')).toHaveCount(3);
  await expect(meals.getByRole('progressbar',{name:/goal/})).toHaveCount(3);
  await expect(meals.locator('.meals-summary button')).toHaveCount(0);
  await expect(meals.locator('.energy-ring .icon')).toBeVisible();
  const oats = await meals.getByText('Porridge with banana').count();
  await expect(meals.locator('.energy-ring b')).toHaveText(oats ? '93%' : '91%');
  await expect(meals.locator('.energy-figure strong')).toHaveText(oats ? '115' : '158');
  await expect(meals.locator('.energy-figure span')).toHaveText('kcal left');
  await expect(meals.locator('.diary-balance')).toContainText(oats ? '1,585 / 1,700 kcal eaten' : '1,542 / 1,700 kcal eaten');
  await expect(meals.locator('.calorie-status')).toHaveText('Near calorie goal');
  await expect(meals.locator('[data-macro] > span small')).toHaveText(['/ 110 g','/ 207 g','/ 48 g']);
  expect(await meals.locator('progress').evaluateAll(bars => bars.map(b => b.max))).toEqual([110,207,48]);
  await profile.evaluate(async root => {
    const {connectFriendMeals} = await import('/js/ui/friend-meals.js');
    const {ymd, addDays} = await import('/js/core/dates.js');
    connectFriendMeals(root, date => date === ymd() ? [
      {meal:'Breakfast',name:'Oats',kcal:100,protein:4.5,portions:2,serving:'100 g',fat:0},
      {meal:'Breakfast',name:'Long'.repeat(20),kcal:60,protein:null,portions:.5,fat:0},
      {meal:'After training',name:'Milk',kcal:90,protein:7,serving:'200 ml',fat:0},
    ] : date === ymd(addDays(new Date(), -1)) ? [
      {meal:'Lunch',name:'Rice',kcal:90,protein:0,carbs:22.5,fat:0,portions:2},
      {meal:'Lunch',name:'Olive oil',kcal:45,protein:0,carbs:0,fat:5},
    ] : []);
  });
  await expect(meals.locator('.energy-figure strong')).toHaveText('320');
  await expect(meals.locator('[data-macro] > span')).toHaveText(['≥ 16 g','–','0 g']);
  await expect(meals.locator('.meal-caption small')).toHaveText(['230 kcal · ≥ 9 g protein','90 kcal']);
  await expect(meals.locator('.meal-row .row-main small')).toHaveText(['100 g · 9 g protein','0.5 servings','200 ml · 7 g protein']);
  await expect(meals.locator('.meal-row-kcal')).toHaveText(['200kcal','30kcal']);
  await expect(meals.locator('.meals-summary button, .diary-meal button, progress')).toHaveCount(0);
  expect(await meals.evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
  await meals.getByRole('button',{name:'Totals only'}).click();
  await expect(meals.locator('.meal-row')).toHaveCount(0);
  await expect(meals.locator('.meal-caption small').last()).toHaveText('90 kcal · 7 g protein');
  await meals.getByRole('button',{name:'Previous day'}).click();
  await expect(meals.locator('.energy-ring, .meals-summary button, .calorie-status')).toHaveCount(0);
  await expect(meals.getByRole('progressbar',{name:/share of calories/})).toHaveCount(3);
  await expect(meals.locator('[data-macro] > span')).toHaveText(['0 g · 0%','45 g · 80%','5 g · 20%']);
  expect(await meals.locator('progress').evaluateAll(bars => bars.map(b => b.position))).toEqual([0,.8,.2]);
  await meals.getByRole('button',{name:'Previous day'}).click();
  await expect(meals).toContainText('Nothing logged');
  await meals.getByRole('button',{name:'Next day'}).click();
  await meals.getByRole('button',{name:'Next day'}).click();
  await meals.getByRole('button',{name:'Show foods'}).click();
  await expect(meals.locator('.meal-row')).toHaveCount(3);
  expectLocal();
});

test('a failed or overlapping reply preserves the confirmed answer and invite badge', async ({page,baseURL}) => {
  const expectLocal = await openDemoFriends(page, baseURL, 320);
  await page.locator('#crew-tab-dates').click();
  const group=page.locator('.gd-card .gd-reply');
  await expect(group).toBeVisible();
  const invites=()=>page.evaluate(async()=>(await import('/js/ui/gym-dates.js')).openInvites());
  const count=await invites();
  expect(count).toBeGreaterThan(0);
  await page.evaluate(async()=>{
    const {demoDates}=await import('/js/cloud/demo-social.js');
    const reply=demoDates.reply;
    window.replyAttempts=0;
    demoDates.reply=()=>new Promise(resolve=>{
      window.replyAttempts++;
      window.rejectAnswer=()=>{ demoDates.reply=reply; resolve({error:'Test connection interrupted'}); };
    });
  });
  await group.locator('[data-gd-reply=going]').click();
  await expect(group).toHaveAttribute('aria-busy','true');
  await group.locator('[data-gd-reply=late]').dispatchEvent('click');
  expect(await page.evaluate(()=>window.replyAttempts)).toBe(1);
  expect(await invites()).toBe(count);
  await page.evaluate(()=>window.rejectAnswer());
  await expect(group).toHaveAttribute('aria-busy','false');
  await expect(group.locator('[aria-pressed=true]')).toHaveCount(0);
  expect(await invites()).toBe(count);
  await page.evaluate(async()=>{
    const {demoDates}=await import('/js/cloud/demo-social.js');
    const {refreshGymDates}=await import('/js/ui/gym-dates.js');
    const load=demoDates.loadDates, snapshot=load();
    demoDates.loadDates=()=>new Promise(resolve=>{
      window.finishRead=()=>{ demoDates.loadDates=load; resolve(snapshot); };
    });
    void refreshGymDates();
  });
  await group.locator('[data-gd-reply=going]').click();
  await page.evaluate(()=>window.finishRead());
  await expect(group.locator('[data-gd-reply=going]')).toHaveAttribute('aria-pressed','true');
  expect(await invites()).toBe(count-1);
  expectLocal();
});
