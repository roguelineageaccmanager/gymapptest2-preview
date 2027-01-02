import { test, expect } from '@playwright/test';

const uid = '00000000-0000-4000-8000-000000000022';
const user = { id:uid, email:'fixture@example.invalid', user_metadata:{username:'fixture'}, app_metadata:{} };
const apk = 'https://github.com/roguelineageaccmanager/gymapptest2/releases/download/latest/rat-tracker.apk';

// Exercise the real auth UI and SDK on clean storage. No Supabase traffic.
test.beforeEach(async ({page,baseURL}) => {
  const origin = new URL(baseURL).origin;
  const sessionUser = { ...user };
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.context().route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (url.pathname === '/cloud-config.js') return route.fulfill({ contentType:'text/javascript', body:'window.GYM_CLOUD_CONFIG={url:location.origin,anonKey:"mock"};' });
    if (url.pathname.startsWith('/auth/v1/')) {
      if (url.pathname.endsWith('/signup')) sessionUser.created_at = new Date().toISOString();
      if (url.pathname.endsWith('/token')) return route.fulfill({ json:{ user:sessionUser, access_token:'synthetic',refresh_token:'synthetic', token_type:'bearer',expires_in:3600 } });
      return route.fulfill({ json:sessionUser });
    }
    if (url.pathname.startsWith('/rest/v1/')) return route.fulfill({ json:url.pathname.endsWith('/profiles') ? [{id:uid,username:'fixture',public_profile:true}] : [] });
    return route.continue();
  });
  await page.context().routeWebSocket(/.*/, socket => socket.close());
  page.on('pageerror', error => { throw error; });
});

async function gate(page) {
  await page.goto('/');
  await page.locator('#loadingScreen').waitFor({state:'detached'});
  await expect(page.locator('#app')).toBeHidden();
  await expect(page.locator('#accountGateTitle')).toHaveText('Gym Tracker');
}
async function enter(page, register = false) {
  await gate(page);
  expect(await page.evaluate(() => JSON.parse(localStorage['gymTrackerPreview:gymSyncState'] || '{}').accountId)).toBeFalsy();
  if (register) await page.locator('[data-auth-mode=signup]').click();
  const form = page.locator('#authForm');
  await form.locator('[name=email]').fill(user.email);
  const password = form.locator('[name=password]');
  await password.fill('synthetic-only');
  if (register) {
    await form.locator('[name=username]').fill('fixture');
    await form.locator('[type=submit]').click();
    await expect(form.locator('.form-error')).toContainText('14 or older');
    await form.locator('.consent').click();
    await form.locator('[type=submit]').click();
    await expect(form).toContainText('Check your email');
    await password.fill('synthetic-only');
  }
  await password.press('Enter');
  await expect(page.locator('.nav-btn[data-page=today]')).toHaveAttribute('aria-current','page');
  await expect(page.locator('#page-today')).toBeVisible();
  await expect(page.locator('#accountGate')).toBeHidden();
  if (register) {
    await page.locator('.welcome-setup [data-sheet-close]').click();
    await expect(page.locator('.welcome-setup')).toHaveCount(0);
  }
  // The preview site must not prompt demo users to install the production APK.
  await expect(page.locator('#installBanner')).toBeHidden();
}
for (const [platform,width] of [['Android',320],['desktop',375],['iPhone',360],['standalone',412],['native',375],['play',375]]) {
  test('signed out on ' + platform, async ({page}) => {
    await page.setViewportSize({width,height:520});
    await page.addInitScript(platform => {
      Object.defineProperty(navigator,'userAgent',{value:platform});
      if (platform === 'standalone') {
        const match = window.matchMedia.bind(window);
        window.matchMedia = q => q.includes('display-mode: standalone') ? {matches:true} : match(q);
      }
      if (['play','native'].includes(platform)) {
        window.Capacitor = {isNativePlatform:()=>true};
        if (platform === 'play') document.addEventListener('readystatechange',()=>{
          const meta = document.createElement('meta');
          meta.name='android-distribution'; meta.content='play'; document.head.prepend(meta);
        },{once:true});
      }
    },platform);
    await gate(page);
    const link = page.getByRole('link',{name:'Download Android APK'});
    const visible = ['Android','desktop'].includes(platform);
    await expect(link).toHaveCount(visible ? 1 : 0);
    if (visible) {
      await expect(link).toHaveAttribute('href',apk);
      await expect(link).toHaveAttribute('rel','noopener noreferrer');
      await expect(page.locator('form a')).toHaveCount(0);
      await page.locator('[name=email]').fill(user.email);
      await link.evaluate(a => a.addEventListener('click',e=>e.preventDefault(),{once:true}));
      await link.click();
      await expect(page.locator('[name=email]')).toHaveValue(user.email);
    }
    await page.locator('[data-auth-mode=signup]').click();
    await expect(page.locator('[name=consent]')).not.toBeChecked();
    await expect(link).toHaveCount(visible ? 1 : 0);
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  });
}

test('signed-in profile keeps the account viewer and the owner’s local diary', async ({page}) => {
  await enter(page);
  await page.evaluate(async id=>{
    const {write}=await import('/js/core/store.js');
    const {ymd}=await import('/js/core/dates.js');
    write('dietDiary:'+id,[{date:ymd(),name:'Account breakfast',meal:'Breakfast',kcal:340,portions:1}]);
  },uid);
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-view-my-profile]').click();
  const profile = page.getByRole('dialog',{name:'Profile',exact:true});
  await expect(profile.locator('.profile-identity')).toContainText('fixture');
  await expect(profile.locator('[data-profile-calendar]')).toBeVisible();
  await expect(profile.locator('[data-copy-split]')).toHaveCount(0);
  await profile.getByRole('tab',{name:'Meals'}).click();
  await expect(profile.locator('.day-meals')).toContainText('Account breakfast');
});

test('returning account on a fresh phone opens Today once',async ({page})=>{
  await enter(page);
  await page.locator('.nav-btn[data-page=diet]').click();
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('gym:account')));
  await expect(page.locator('#page-diet')).toBeVisible();
});
test('confirmed registration, empty start, one set and reload',async ({page})=>{
  await enter(page,true);
  await page.locator('[data-empty]').click();
  await page.locator('#quickExerciseSearch').fill('Plank');
  await page.locator('[data-quick-pick]').first().click();
  await page.getByRole('button',{name:'Confirm exercise'}).click();
  await page.locator('.work-sets .r').first().fill('30');
  await page.locator('.work-sets .d').first().check();
  await page.locator('#sessionMain').click();
  await page.getByRole('button',{name:'Save workout',exact:true}).click();
  await expect(page.locator('#session')).toBeHidden();
  await page.reload();
  await expect(page.locator('#page-today')).toContainText('1 completed set');
  await expect(page.locator('#installBanner')).toBeHidden();
  await page.locator('[data-log-any]').click();
  await page.getByRole('button',{name:/Repeat last/}).click();
  await expect(page.locator('.work-sets .r').first()).toHaveAttribute('placeholder','sec');
  await expect(page.locator('.work-sets .r').first()).toHaveValue('');
  expect(await page.evaluate(()=>Object.values(JSON.parse(localStorage['gymTrackerPreview:gymLogs']))[0][0].exercises[0].sets[0].r)).toBe('30');
  await expect(page.locator('.work-sets .d').first()).not.toBeChecked();
});

async function scheduled(page, picker = false, name = 'Flat Dumbbell Bench Press') {
  await enter(page);
  await page.evaluate(async ({name,picker})=>{
    const {state,savePlan,saveSettings}=await import('/js/state.js');
    state.workouts.Push=[{name,sets:3,target:'8–12',rest:90}];
    state.schedule[(new Date().getDay()+6)%7]='Push';
    if (picker) state.settings.loadEquipment={[state.settings.locationId || 'other']:{unit:'kg',dumbbellRack:[5,10,15],bar:20,plates:[5,10]}};
    Object.assign(state.settings,{weightPicker:picker,autoWarmup:false,clearBackgrounds:true,keepOutlines:true});
    saveSettings();savePlan();
    (await import('/js/ui/theme.js')).applyTheme();
  },{name,picker});
  await page.locator('[data-start-now=Push]').click();
  await expect(page.locator('#sessionClockLabel')).toHaveText('In gym');
  return page.locator('.work-sets tbody tr');
}

test('paired entry, correction, add set, rest adjustment and undo',async ({page})=>{
  await page.setViewportSize({width:320,height:700});
  const rows=await scheduled(page);
  const a=rows.first(), b=rows.nth(1);
  await a.locator('.w').fill('4');
  await expect(b.locator('.w')).toHaveValue('4');
  await a.locator('.w').fill('14.5');
  await b.locator('.r').fill('10');
  await expect(a.locator('.r')).toHaveValue('10');
  await expect(b.locator('.w')).toHaveValue('14.5');
  await expect(page.locator('#restBar')).toBeHidden();
  await a.locator('.d').check();
  await expect(b.locator('.d')).toBeChecked();
  await expect(page.locator('.ex-count')).toContainText('1/3');
  await expect(page.locator('#restBar')).toBeVisible();
  const deadline=()=>page.evaluate(()=>JSON.parse(localStorage['gymTrackerPreview:gymActive']).status.restUntil);
  const before=await deadline();
  await page.locator('[data-rest-delta="15"]').click();
  expect(await deadline()).toBe(before+15000);
  await page.locator('[data-rest-delta="-15"]').click();
  await page.locator('#session [data-add]').first().click();
  await expect(rows.last().locator('.w')).toHaveValue('14.5');
  await expect(rows.last().locator('.d')).not.toBeChecked();
  await a.locator('.d').uncheck();
  await expect(page.locator('#restBar')).toBeHidden();
  await expect(b.locator('.d')).not.toBeChecked();
  await a.locator('.d').check();
  await a.locator('.r').fill('');
  await expect(a.locator('.d')).not.toBeChecked();
  await a.locator('.r').fill('12');
  await expect(a.locator('.d')).toBeChecked();
  await expect(b.locator('.r')).toHaveValue('10');
  expect(await page.evaluate(()=>document.querySelector('#session').scrollWidth<=innerWidth)).toBe(true);
});

test('shared reps and weight wheel and independent edit survive resume',async ({page})=>{
  const rows=await scheduled(page,true);
  const a=rows.first(), b=rows.nth(1);
  for (const [row,value] of [[a,'10'],[b,'8']]) {
    await row.locator('[data-pick-reps]').click();
    await expect(page.getByRole('dialog',{name:'Pick reps'}).locator('.weight-steps')).toBeHidden();
    await page.getByRole('option',{name:value,exact:true}).click();
    await page.getByRole('button',{name:'Apply',exact:true}).click();
    await expect(row.locator('.r')).toHaveValue(value);
    await expect(page.locator('.weight-picker-sheet')).toHaveCount(0);
  }
  await a.locator('[data-pick-weight]').click();
  await expect(page.locator('.weight-wheel [role=option]')).toHaveText(['5','10','15']);
  await expect(page.locator('.weight-wheel [aria-selected=true]')).toHaveText('5');
  await page.locator('.weight-wheel').press('ArrowDown');
  await expect(page.locator('.weight-wheel [aria-selected=true]')).toHaveText('10');
  await page.locator('.weight-picker-sheet [data-sheet-close]').click();
  await expect(a.locator('.w')).toHaveValue('');
  await a.locator('[data-pick-weight]').click();
  await page.getByRole('dialog').locator('[data-weight-exact]').click();
  await page.getByRole('dialog').locator('[data-weight-manual] input').fill('4.5');
  await page.getByRole('button',{name:'Apply',exact:true}).click();
  await expect(b.locator('.w')).toHaveValue('4.5');
  const active=await page.evaluate(()=>JSON.parse(localStorage['gymTrackerPreview:gymActive']));
  await page.locator('#sessionBack').click();
  await page.locator('#startToday').click();
  expect(await page.evaluate(()=>JSON.parse(localStorage['gymTrackerPreview:gymActive']))).toMatchObject({key:active.key,date:active.date,startedAt:active.startedAt});
  await expect(a.locator('.r')).toHaveValue('10');
  await expect(b.locator('.r')).toHaveValue('8');
  await a.locator('.d').check();
  await expect(b.locator('.d')).not.toBeChecked();
});

test('all built-in themes pair visible foregrounds with their own backing and clear dynamic surfaces',async ({page})=>{
  test.setTimeout(80000);
  await gate(page);
  async function matrix(view) {
    const report=await page.evaluate(async view=>{
      const {THEME_SETS}=await import('/js/domain/appearance.js');
      const {applyTheme}=await import('/js/ui/theme.js');
      const errors=[];
      const sample=(selector)=>getComputedStyle(document.querySelector(selector));
      const luminance=rgb=>rgb.match(/[\d.]+/g).slice(0,3).map(n=>Number(n)/255)
        .reduce((sum,x,i)=>sum+[0.2126,0.7152,0.0722][i]*(x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4),0);
      let lowest=100,count=0;
      const surfaces=['.hero-card','.fuel-item:first-child','.fuel-item:last-child','.unknown-panel','.unknown-group','.unknown-tile'];
      if(view==='today') for(const role of ['panel','tile','group']){
        const node=document.createElement(role==='group'?'ul':'div');
        node.className='unknown-'+role;
        node.dataset.surface=role;
        node.textContent='Dynamic';
        document.querySelector('#page-today').append(node);
      }
      for(const preset of THEME_SETS) for(const clearBackgrounds of [false,true]) for(const keepOutlines of [false,true]){
        applyTheme({...preset.appearance,clearBackgrounds,keepOutlines});
        count++;
        const check=(ok,what)=>{if(!ok)errors.push([preset.id,clearBackgrounds,keepOutlines,what]);};
        const contrast=(selector,back=selector)=>{
          const el=document.querySelector(selector);
          check(el?.getBoundingClientRect().width>0,selector+' hidden');
          let bg=sample(back).backgroundColor;
          const fg=sample(selector).color;
          if (bg.startsWith('color(')) {
            const ctx=document.createElement('canvas').getContext('2d');
            ctx.fillStyle=getComputedStyle(document.body).backgroundColor;
            ctx.fillRect(0,0,1,1);
            ctx.fillStyle=bg;
            ctx.fillRect(0,0,1,1);
            bg='rgb('+ctx.getImageData(0,0,1,1).data.slice(0,3).join(',')+')';
          }
          check(/^rgb\(/.test(bg),back+' '+bg);
          const a=luminance(fg),b=luminance(bg);
          const ratio=(Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
          lowest=Math.min(lowest,ratio);
          check(ratio>=4.5,[selector,fg,bg,ratio]);
        };
        document.body.getBoundingClientRect();
        for(const animation of document.getAnimations()) if(animation instanceof CSSTransition) animation.finish();
        if(view==='gate') {
          contrast('#authForm [type=submit]');
          contrast('#authForm [aria-selected=true]');
        } else if(view==='plan') {
          contrast('#page-plan [data-new]');
          contrast('#page-plan [role=tab][aria-selected=true]');
        } else if(view==='session'){
          const signature=q=>{const c=sample(q);return [c.backgroundColor,c.backgroundImage,c.outlineWidth,c.outlineColor,c.backdropFilter,c.boxShadow].join('|');};
          for(const q of ['#sessionMain','#sessionOptions','#restBar'])check(signature(q)===signature('#sessionMain'),[q,signature(q),signature('.session-top')]);
        } else {
          if(!clearBackgrounds) contrast('#page-today .fuel-open b','#page-today .fuel-item');
          for(const q of surfaces) {
            const c=sample(q);
            const clear=c.backgroundColor==='rgba(0, 0, 0, 0)'&&c.backgroundImage==='none'&&c.boxShadow==='none'&&c.backdropFilter==='none';
            check(clear===clearBackgrounds,[q,c.backgroundColor,c.backgroundImage,c.boxShadow,c.backdropFilter]);
            check(c.outlineWidth===(keepOutlines?'1px':'0px'),[q,c.outline]);
          }
        }
      }
      applyTheme();
      return {errors:errors.slice(0,5),count,lowest};
    },view);
    expect(report.errors,view).toEqual([]);
    expect(report.count).toBe(28 * 4);
    if(view!=='session') console.log(view,report.count,'minimum contrast',report.lowest);
  }
  await matrix('gate');
  const rows=await scheduled(page,false,'Leg Press');
  await rows.first().locator('.w').fill('40');
  await rows.first().locator('.r').fill('10');
  await rows.first().locator('.d').check();
  await matrix('session');
  await page.locator('#sessionBack').click();
  await page.evaluate(async()=>{
    const {state}=await import('/js/state.js'),{ymd}=await import('/js/core/dates.js');
    state.settings.weekStyle='boxes';
    state.logs[ymd()]=[{day:'Push',exercises:[{name:'Leg Press',sets:[{w:'40',r:'10',done:true}]}]}];
    (await import('/js/core/router.js')).refresh();
  });
  await matrix('today');
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('#page-plan [data-new]').waitFor();
  await matrix('plan');
});

test('Gray round trip, Undo, independent glass and themed field',async ({page})=>{
  await enter(page);
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-settings-section=appearance]').click();
  const graphite=page.locator('[data-theme-set=graphite]');
  await page.locator('[data-glass-look]').uncheck();
  await graphite.click();
  await page.locator('[data-theme-set=ultra-dark]').click();
  await graphite.click();
  await expect(graphite).toHaveAttribute('aria-pressed','true');
  await expect(page.locator('html')).not.toHaveAttribute('data-keep-outlines','');
  await page.locator('#toast .toast-action').click();
  await expect(page.locator('[data-theme-set=ultra-dark]')).toHaveAttribute('aria-pressed','true');
  await page.locator('[data-reset-appearance]').click();
  await page.locator('[data-customize-tab=background]').click();
  await page.locator('[data-glass-surfaces][type=checkbox]').check();
  await expect(page.getByLabel('Clear interface backgrounds')).toBeChecked();
  const finish = page.getByRole('button',{name:/^Button finish:/});
  await finish.click();
  await page.getByRole('option',{name:'Outline'}).click();
  await expect(finish).toContainText('Outline');
  await expect(page.locator('select:visible')).toHaveCount(0);
});

for(const action of ['complete','skip']) test('automatic warm-up gates work until '+action+' and tapping another exercise preserves rest',async ({page})=>{
  await enter(page);
  await page.evaluate(async ()=>{
    const {state,savePlan}=await import('/js/state.js');
    state.workouts.Push=[{name:'Flat Dumbbell Bench Press',sets:3,target:'8–12',rest:90,note:'Editor only'},
      {name:'Leg Press',sets:2,target:'8–12',rest:30}];
    const {saveSettings,saveLogs}=await import('/js/state.js');
    state.settings.loadEquipment={[state.settings.locationId || 'other']:{unit:'kg',dumbbellRack:[2,4,6,8]}};
    state.logs={'2026-03-04':[{day:'Push',exercises:[{...state.workouts.Push[0],unilateral:true,sets:[
      {w:'4',r:'10',done:true},{w:'4',r:'10',done:true}
    ]}]}]};
    saveSettings();saveLogs();
    state.schedule[(new Date().getDay()+6)%7]='Push';
    savePlan();
  });
  await page.locator('[data-start-now=Push]').click();
  const first=page.locator('.ex-card').first();
  const work=first.locator('.work-sets');
  await expect(first.locator('[data-exercise-note]')).toHaveCount(0);
  await expect(work.locator('.w').first()).toBeEnabled();
  await expect(work.locator('.w').nth(1)).toBeEnabled();
  await expect(work.locator('.w').nth(2)).toBeDisabled();
  await expect(work.locator('.r').first()).toBeDisabled();
  await expect(work.locator('.d').first()).toBeDisabled();
  await expect(work.locator('.set-round-number:not([hidden])')).toHaveText(['1','2','3']);
  if(action==='skip') await first.locator('[data-skip-warmup]').click();
  else {
    const warm=first.locator('.warmup-sets tbody tr');
    for(let i=0;i<2;i++){
      await warm.nth(i).locator('.w').fill('2');
      await warm.nth(i).locator('.r').fill('5');
      await warm.nth(i).locator('.d').check();
      if(!i)await expect(work.locator('.d').first()).toBeDisabled();
    }
  }
  await expect(work.locator('.w').first()).toBeEnabled();
  await page.locator('.ex-card').nth(1).locator('.ex-count').click();
  await expect(page.locator('#restBar')).toBeHidden();
  await work.locator('.w').first().fill('4');
  await work.locator('.r').first().fill('10');
  await work.locator('.d').first().check();
  await work.locator('.d').nth(1).check();
  const deadline=()=>page.evaluate(()=>JSON.parse(localStorage['gymTrackerPreview:gymActive']).status.restUntil);
  const due=await deadline();
  expect(due).toBeGreaterThan(Date.now()+70000);
  await page.locator('.ex-card').nth(1).locator('.ex-count').click();
  expect(await deadline()).toBe(due);
  await expect(page.locator('#restEx')).toContainText('Bench');
  await expect(page.locator('#restTime')).not.toHaveText('GO');
  await page.locator('#restSkip').click();
  await page.locator('.ex-card').nth(1).locator('.ex-count').click();
  await expect(page.locator('#restBar')).toBeHidden();
});

test('a first working weight can suggest a warm-up without history and releases the gate at the lowest load',async ({page})=>{
  await enter(page);
  await page.evaluate(async ()=>{
    const {state,savePlan,saveSettings}=await import('/js/state.js');
    state.workouts.Push=[{name:'Linear Leg Press',grip:'feetStandard',sets:2,target:'8',rest:60}];
    state.schedule[(new Date().getDay()+6)%7]='Push';
    Object.assign(state.settings,{weightPicker:false,autoWarmup:true,gymPlates:[20]});
    saveSettings();savePlan();
  });
  await page.locator('[data-start-now=Push]').click();
  const warm=page.locator('.warmup-sets .w');
  const work=page.locator('.work-sets .w').first();
  const done=page.locator('.work-sets .d').first();
  await expect(warm).toHaveCount(0);
  await work.fill('160');
  await expect(warm).toHaveValue('120');
  await expect(work).toBeFocused();
  await expect(done).toBeDisabled();
  await work.fill('40');
  await work.blur();
  await expect(warm).toHaveCount(0);
  await expect(done).toBeEnabled();
  await work.fill('120');
  await expect(warm).toHaveValue('80');
  await page.locator('[data-skip-warmup]').click();
  await work.fill('160');
  await work.blur();
  await expect(warm).toHaveCount(0);
  await expect(done).toBeEnabled();
});

test('a workout finished offline uploads once on reconnect and survives a signed-in reload',async ({page})=>{
  let cloud = null;
  const uploads = [];
  await page.context().route('**/rest/v1/workout_data*',async route=>{
    const request=route.request();
    if (request.method()==='GET') return route.fulfill({json:cloud ? [cloud] : []});
    const body=request.postDataJSON();
    if (request.method()==='PATCH' && new URL(request.url()).searchParams.get('updated_at')!=='eq.'+cloud.updated_at)
      return route.fulfill({json:[]});
    cloud={...cloud,...body};
    if (Object.keys(body.logs || {}).length) uploads.push(body.logs);
    return route.fulfill({json:[{user_id:uid}]});
  });
  const rows=await scheduled(page,false,'Leg Press');
  await page.context().setOffline(true);
  const first=rows.first();
  await first.locator('.w').fill('160');
  await first.locator('.r').fill('8');
  await first.locator('.d').check();
  await page.locator('#sessionMain').click();
  await page.getByRole('button',{name:'Save workout',exact:true}).click();
  await expect(page.locator('#session')).toBeHidden();
  const status=()=>page.evaluate(async()=>{
    const {state}=await import('/js/state.js');
    const {todayWorkoutSaveStatus}=await import('/js/cloud/sync.js');
    const [day,workouts]=Object.entries(state.logs)[0];
    return [workouts.length,todayWorkoutSaveStatus(day,workouts[0])];
  });
  await page.evaluate(async()=>{ await (await import('/js/cloud/sync.js')).syncAll(); });
  expect(await status()).toEqual([1,'Waiting to sync']);
  expect(uploads).toHaveLength(0);
  await page.context().setOffline(false);
  await expect.poll(status).toEqual([1,'Synced']);
  await page.reload();
  await expect(page.locator('#page-today')).toBeVisible();
  await expect.poll(status).toEqual([1,'Synced']);
  expect(uploads).toHaveLength(1);
  expect(Object.values(cloud.logs).flat()).toMatchObject([{day:'Push',exercises:[
    {name:'Leg Press',sets:[{w:'160',r:'8',done:true}]},
  ]}]);
});

test('a plan arriving at reconnect keeps completed warm-ups, typed sets and a running hold',async ({page})=>{
  await enter(page);
  await page.evaluate(async () => {
    const {state,savePlan,saveSettings}=await import('/js/state.js');
    state.workouts.Push=[
      {name:'Leg Press',sets:2,warmupSets:1,target:'8',rest:60},
      {name:'Plank',sets:1,target:'30 s'},
      {name:'Barbell Bench Press',sets:3,target:'10'},
      {name:'Pull-Up',sets:1,target:'8'},
    ];
    state.schedule[(new Date().getDay()+6)%7]='Push';
    Object.assign(state.settings,{weightPicker:false,autoWarmup:false});
    saveSettings();savePlan();
  });
  await page.locator('[data-start-now=Push]').click();
  await page.context().setOffline(true);
  const warm=page.locator('.warmup-sets');
  await warm.locator('.w').fill('40');
  await warm.locator('.r').fill('5');
  await warm.locator('.d').check();
  const plank=page.locator('.ex-card').filter({hasText:'Plank'});
  const bench=page.locator('.ex-card').filter({hasText:'Bench Press'});
  await plank.locator('.exercise-title-link').click();
  await plank.locator('[data-clock-toggle]').click();
  await bench.locator('.exercise-title-link').click();
  await bench.locator('.work-sets .w').last().fill('67.5');
  await bench.locator('.work-sets .r').last().fill('9');
  await page.context().setOffline(false);
  await page.evaluate(async () => {
    await (await import('/js/cloud/sync.js')).syncAll();
    const {state,savePlan}=await import('/js/state.js');
    state.workouts.Push=[{name:'Barbell Bench Press',sets:1,target:'10'}];
    savePlan({silent:true});
  });
  const read = () => page.evaluate(async () => {
    const {read,KEYS}=await import('/js/core/store.js');
    const draft=Object.values(read(KEYS.drafts,{})).find(d=>d.day==='Push');
    return {
      warmup:draft.warmups['Leg Press']?.[0]?.done,
      hold:!!draft.ex.Plank?.[0]?.clock?.since,
      typed:draft.ex['Barbell Bench Press']?.[2]?.w,
      untouched:draft.ex['Pull-Up']!==undefined,
    };
  });
  const expected={warmup:true,hold:true,typed:'67.5',untouched:false};
  expect(await read()).toEqual(expected);
  await page.reload();
  await expect(page.locator('#session')).toBeVisible();
  expect(await read()).toEqual(expected);
  await expect(warm.locator('.d')).toBeChecked();
  await expect(plank.locator('[data-clock-toggle]')).toHaveText('Pause');
  await expect(bench.locator('.work-sets .r').last()).toHaveValue('9');
});

test('a plan refresh keeps deload counts and the active input',async ({page})=>{
  await enter(page);
  await page.evaluate(async () => {
    const {state,savePlan,saveSettings}=await import('/js/state.js');
    state.workouts.Push=[{name:'Plank',sets:5,target:'30 s'}];
    state.schedule[(new Date().getDay()+6)%7]='Push';
    Object.assign(state.settings,{deloadWeek:true,weightPicker:false,autoWarmup:false});
    saveSettings();savePlan();
  });
  await page.locator('[data-start-now=Push]').click();
  const reps=page.locator('.work-sets .r');
  await expect(reps).toHaveCount(3);
  await reps.first().fill('35');
  await page.evaluate(()=>window.dispatchEvent(new CustomEvent('gym:plan-updated')));
  expect(await reps.count()).toBe(3);
  await expect(reps.first()).toBeFocused();
  await expect(reps.first()).toHaveValue('35');
});

test('failed finish retains draft, timer and checked set through reload and allows one retry',async ({page})=>{
  const rows=await scheduled(page,false,'Leg Press');
  await rows.first().locator('.w').fill('40');
  await rows.first().locator('.r').fill('8');
  await rows.first().locator('.d').check();
  const prior=await page.evaluate(()=>{
    const initial=JSON.parse(localStorage['gymTrackerPreview:gymActive']);
    const set=Storage.prototype.setItem;
    Storage.prototype.setItem=function(key,value){
      if(key==='gymTrackerPreview:gymLogs')throw new DOMException('Full','QuotaExceededError');
      return set.call(this,key,value);
    };
    return initial;
  });
  const finish=async()=>{
    await page.locator('#sessionMain').click();
    await page.getByRole('button',{name:'Save workout',exact:true}).click();
  };
  await finish();
  await expect(page.locator("#toast").getByText(/storage is full, so the workout/)).toBeVisible();
  expect(await page.evaluate(()=>Object.values(JSON.parse(localStorage['gymTrackerPreview:gymLogs']||'{}')).flat())).toHaveLength(0);
  await page.reload();
  await expect(rows.first().locator('.d')).toBeChecked();
  expect(await page.evaluate(()=>JSON.parse(localStorage['gymTrackerPreview:gymActive']))).toMatchObject({key:prior.key,date:prior.date,startedAt:prior.startedAt});
  await finish();
  await expect(page.locator('#session')).toBeHidden();
  expect(await page.evaluate(()=>Object.values(JSON.parse(localStorage['gymTrackerPreview:gymLogs'])).flat())).toHaveLength(1);
});

test('settings results point to real controls without changing preferences',async ({page})=>{
  await enter(page);
  for(const [query,target] of [
    ['timer','[data-rest-timers]'],['backup','[data-backup-file]'],['picker','[data-plan-weight-picker]'],
    ['sound','#plan-pane-training [data-edit-rest-sound]'],['warm up','[data-warmup-enabled]'],
    ['weight increase','[data-increase-enabled]'],['fewer sets','[data-deload]'],
  ]){
    if(!await page.locator('#page-settings').isVisible())await page.locator('.page.active [data-open-settings]').click();
    await page.locator('[data-search-settings]').fill(query);
    await page.locator('[data-settings-jump]').first().click();
    await expect(page.locator(target)).toBeFocused();
    if(query==='timer'||query==='backup')await page.goBack();
  }
});

test('assisted exercise log uses saved body weight and dates return to the same search',async ({page})=>{
  await enter(page);
  await page.evaluate(async ()=>{
    const {state,saveLogs}=await import('/js/state.js');
    state.logs={'2025-03-01':[{day:'Pull',exercises:[
      {name:'Assisted Pull-Up',bodyWeightKg:80,sets:[20,40].map(w=>({w:String(w),r:'8',done:true}))},
      {name:'Assisted Dips',sets:[{w:'20',r:'8',done:true}]}
    ]}]};
    saveLogs();
  });
  await page.locator('.nav-btn[data-page=stats]').click();
  await page.locator('[data-stats-tab=analytics]').click();
  await page.locator('[data-find-lift]').click();
  const search=page.locator('#strengthSearch');
  await search.fill('Assisted');
  const results=page.locator('#strengthExerciseResults [data-strength-lift]');
  await results.filter({hasText:/pull/i}).first().click();
  const timeline=page.locator('[data-lift-timeline]').last();
  await expect(timeline).toContainText('Best · 60 kg effective × 8');
  await expect(timeline).toContainText('40 kg assistance');
  await timeline.locator('[data-log-day]').first().click();
  await expect(page.locator('.day-sheet')).toBeVisible();
  await page.goBack();
  await expect(search).toHaveValue('Assisted');
  await results.filter({hasText:/dip/i}).first().click();
  await expect(timeline).toContainText('20 kg assistance');
  await expect(timeline).not.toContainText('Best');
});

test('opacity, custom ink, navigation and device preferences survive rerender and reload',async ({page})=>{
  await page.emulateMedia({reducedMotion:'reduce',colorScheme:'dark'});
  await enter(page);
  await page.evaluate(async()=>{
    const {state,saveSettings}=await import('/js/state.js');
    Object.assign(state.settings,{theme:{base:'system',accent:'#ffffff'},surfaceAlpha:0,outlineAlpha:0,
      clearBackgrounds:false,keepOutlines:true,glassSurfaces:false,wallpaperGlass:true,wallpaperEnd:'#010101',
      clearBadgeBackgrounds:false,calendarOutline:0,selectedColor:'#ffffff',navColor:'#000000',navGlass:false});
    delete state.settings.navTextColor;
    delete state.settings.selectedTextColor;
    saveSettings();
    (await import('/js/ui/theme.js')).applyTheme();
  });
  const panel=page.locator('.hero-card');
  await expect(panel).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await page.reload();
  await expect(panel).toBeVisible();
  await expect(panel).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(panel).toHaveCSS('outline-width','1px');
  await expect(page.locator('html')).not.toHaveAttribute('data-clear-badges','');
  await expect(page.locator('html')).toHaveAttribute('data-full-visual-effects','');
  await expect(page.locator('html')).not.toHaveAttribute('data-force-motion','');
  await expect(page.locator('.nav-btn.active')).toHaveCSS('background-color','rgb(0, 0, 0)');
  await expect(page.locator('.nav-btn.active')).toHaveCSS('color','rgb(255, 255, 255)');
  await page.emulateMedia({colorScheme:'light',reducedMotion:'reduce'});
  await expect(page.locator('html')).toHaveAttribute('data-theme','light');
  await page.evaluate(async()=>{
    const {state}=await import('/js/state.js');
    const {applyTheme}=await import('/js/ui/theme.js');
    // A delayed system colour change also reapplies theme from live state.
    Object.assign(state.settings,{surfaceAlpha:100,keepOutlines:false});
    applyTheme();
  });
  await expect(panel).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(panel).toHaveCSS('outline-style','none');
  await page.locator('.nav-btn[data-page=plan]').click();
  const button=page.locator('#page-plan [data-new]');
  await expect(button).toHaveCSS('background-color','rgb(255, 255, 255)');
  await button.focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(button).toBeFocused();
  await expect(button).not.toHaveCSS('outline-style','none');
});

test('today water and repeat meal Undo preserve later additions and the original day',async ({page})=>{
  await enter(page);
  const keys=await page.evaluate(async()=>{
    const {account}=await import('/js/cloud/sync.js');
    const {ymd,addDays}=await import('/js/core/dates.js');
    const {write}=await import('/js/core/store.js');
    const today=ymd(),yesterday=ymd(addDays(new Date(),-1));
    const meal='dietDiary:'+account.user.id,water=meal+':water';
    write(meal,[{id:'one',name:'Apple',meal:'Breakfast',date:yesterday,kcal:80,protein:1,carbs:20,fat:0}]);
    write(water,[{id:'one',date:yesterday,ml:100}]);
    return {meal,water,today,yesterday};
  });
  const rows=key=>page.evaluate(async key=>(await import('/js/core/store.js')).read(key,[]),key);
  const later=key=>page.evaluate(async key=>{
    const {read,write}=await import('/js/core/store.js');
    const list=read(key,[]);
    write(key,[...list,{...list.at(-1),id:'later'}]);
  },key);
  await page.locator('.nav-btn[data-page=diet]').click();
  await page.locator('[data-diet-action=repeat]').first().click();
  await page.locator('[data-from]').first().click();
  await expect(page.locator('#toast .toast-action')).toBeVisible();
  expect(await rows(keys.meal)).toHaveLength(2);
  await later(keys.meal);
  await page.locator('#toast .toast-action').click();
  expect((await rows(keys.meal)).map(r=>r.id)).toEqual(['one','later']);
  await page.locator('[data-diet-action=prev]').click();
  await page.locator('.nav-btn[data-page=today]').click();
  await expect(page.locator('[data-today-water]')).toHaveCount(0);
  await page.evaluate(async ()=>(await import('/js/ui/diet.js')).addTodayWater());
  expect((await rows(keys.water)).at(-1)).toMatchObject({date:keys.today,ml:250});
  await later(keys.water);
  await page.locator('#toast .toast-action').click();
  expect((await rows(keys.water)).map(r=>r.id)).toEqual(['one','later']);
});

test('new quick exercise can skip automatic warm-up and save the two sides once',async ({page})=>{
  await enter(page);
  await page.locator('[data-empty]').click();
  await page.locator('#quickExerciseSearch').fill('Flat Dumbbell Bench Press');
  await page.locator('[data-quick-pick]').first().click();
  await page.getByRole('button',{name:/Flat Dumbbell Bench Press.*Both arms/i}).click();
  await page.getByRole('button',{name:'Confirm exercise'}).click();
  await expect(page.locator('.work-sets .r').first()).toBeEnabled();
  await expect(page.locator('.warmup-sets')).toHaveCount(0);
  const rows=page.locator('.work-sets tbody tr');
  await rows.nth(1).locator('.w').fill('4');
  await rows.nth(1).locator('.r').fill('10');
  await expect(rows.first().locator('.w')).toHaveValue('4');
  await rows.first().locator('.d').check();
  await page.locator('#sessionMain').click();
  await page.getByRole('button',{name:'Save workout',exact:true}).click();
  await expect(page.locator('#session')).toBeHidden();
  const logged=await page.evaluate(async()=>{
    const {state}=await import('/js/state.js');
    const {workoutVolume}=await import('/js/domain/logs.js');
    const session=Object.values(state.logs).flat()[0];
    return {volume:workoutVolume(session),sets:session.exercises[0].sets};
  });
  expect(logged.volume).toBe(80);
  expect(logged.sets.filter(s=>s.done)).toHaveLength(2);
  expect(logged.sets[0]).not.toHaveProperty('links');
});

test('short screen keeps set fields above the dock and reachable with a reduced viewport',async ({page})=>{
  await page.setViewportSize({width:320,height:620});
  const rows=await scheduled(page,false,'Leg Press');
  await page.evaluate(()=>{
    document.documentElement.style.fontSize='125%';
    for (const title of document.querySelectorAll('.session-heading h2,.ex-card h3'))title.style.fontSize='21px';
  });
  await rows.first().locator('.w').fill('40');
  await rows.first().locator('.r').fill('8');
  await rows.first().locator('.d').check();
  await expect(page.locator('#restBar')).toBeVisible();
  const field=rows.last().locator('.r');
  await field.focus();
  await page.setViewportSize({width:320,height:352});
  await expect(page.locator('body')).toHaveClass(/keyboard-open/);
  const fits=()=>field.evaluate(input=>{
    const box=input.getBoundingClientRect();
    const header=document.querySelector('.session-top').getBoundingClientRect();
    const dock=document.querySelector('.session-dock').getBoundingClientRect();
    return box.top>=header.bottom && box.bottom<=(dock.height?dock.top:innerHeight) && document.querySelector('#session').scrollWidth<=innerWidth;
  });
  await expect.poll(fits).toBe(true);
  await field.fill('12');
  await field.blur();
  await page.setViewportSize({width:320,height:620});
  await expect(page.locator('#sessionMain')).toBeVisible();
  await field.evaluate(input=>input.scrollIntoView({block:'nearest'}));
  await expect.poll(fits).toBe(true);
  const footer=await page.locator('#sessionMain').boundingBox();
  const menu=await page.locator('#sessionOptions').boundingBox();
  expect(footer.x+footer.width).toBeLessThanOrEqual(menu.x);
});

test('view workout leaves the clock stopped and the exercise note remains in Plan',async ({page})=>{
  await enter(page);
  await page.evaluate(async ()=>{
    const {state,savePlan}=await import('/js/state.js');
    state.workouts.Push=[{name:'Leg Press',sets:3,target:'8–12',note:'Seat four'}];
    state.schedule[(new Date().getDay()+6)%7]='Push';
    savePlan();
  });
  await page.locator('#startToday').click();
  await expect(page.locator('#sessionClockLabel')).toHaveText('Not started');
  await expect(page.locator('#session')).not.toContainText('Seat four');
  await expect(page.locator('.work-sets .d').first()).toBeDisabled();
  await page.locator('#sessionBack').click();
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-edit=Push]').click();
  await page.locator('[data-open-exercise]').first().click();
  const note=page.locator('[data-field=note]');
  await expect(note).toHaveValue('Seat four');
  await note.fill('Seat five');
  await note.blur();
  await expect.poll(()=>page.evaluate(async()=>(await import('/js/state.js')).state.workouts.Push[0].note)).toBe('Seat five');
});

test('a revealed password survives validation and is masked again for retry',async ({page})=>{
  await gate(page);
  const form=page.locator('#authForm');
  const email=form.locator('[name=email]');
  const password=form.getByLabel('Password',{exact:true});
  const reveal=form.getByRole('button',{name:'Show password'});
  await email.fill('incomplete');
  await password.fill('synthetic-only');
  await reveal.click();
  await expect(password).toHaveAttribute('type','text');
  await form.locator('[type=submit]').click();
  await expect(form.locator('.form-error')).toContainText('Enter a valid email address');
  await expect(password).toHaveValue('synthetic-only');
  await expect(password).toHaveAttribute('type','password');
  await expect(reveal).toBeVisible();
  await email.fill(user.email);
  await email.press('Enter');
  await expect(page.locator('#page-today')).toBeVisible();
});

test('failed login and recovery keep a single download and return focus',async ({page})=>{
  await page.setViewportSize({width:320,height:450});
  await page.route('**/auth/v1/token**',route=>route.fulfill({status:400,json:{error:'invalid_grant',error_description:'Invalid login credentials'}}));
  await gate(page);
  const form=page.locator('#authForm');
  await form.locator('[name=email]').fill(user.email);
  await form.locator('[name=password]').fill('invalid-synthetic');
  await form.locator('[type=submit]').click();
  await expect(form.locator('.form-error')).not.toBeEmpty();
  await expect(page.locator('#app')).toBeHidden();
  for(const name of ['forgot','resend-confirmation']){
    const trigger=page.locator('[data-'+name+']');
    await trigger.click();
    await expect(page.locator('#sheetRoot [type=email]').last()).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(trigger).toBeFocused();
    await expect(page.locator('#gateDownload a')).toHaveCount(1);
  }
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});

test('completed sets stay flat, use the earned rank color and respect reduced motion',async ({page})=>{
  await enter(page);
  const color=await page.evaluate(async()=>{
    const {state,savePlan,saveSettings,saveLogs,currentStrengthStats}=await import('/js/state.js');
    const lift={name:'Barbell Bench Press',sets:3,target:'8–12',rest:90};
    state.workouts.Push=[lift];
    state.schedule[(new Date().getDay()+6)%7]='Push';
    Object.assign(state.settings,{autoWarmup:false,clearBackgrounds:true,keepOutlines:false,weightPicker:false});
    state.logs={'2026-03-04':[{day:'Push',exercises:[{...lift,sets:[{w:'70',r:'10',done:true}]}]}]};
    saveSettings();savePlan();saveLogs();
    (await import('/js/ui/theme.js')).applyTheme();
    return currentStrengthStats().exercises[0].rank.color;
  });
  await page.locator('[data-start-now=Push]').click();
  const first=page.locator('.work-sets tbody tr').first();
  const appearance=()=>first.evaluate(tr=>{
    const css=getComputedStyle(tr.lastElementChild,'::before');
    return [css.getPropertyValue('--set-rank').trim(),css.backgroundColor,css.boxShadow,css.animationName,
      getComputedStyle(tr.querySelector('.check span')).boxShadow];
  });
  await expect(first.locator('.r')).toHaveValue('10');
  const positions=()=>first.locator('td').evaluateAll(cells=>cells.map(c=>c.getBoundingClientRect().x));
  const before=await positions();
  const active=(await appearance())[1];
  await first.locator('.d').check();
  expect(await positions()).toEqual(before);
  const [ink,fill,rowShadow,animation,glow]=await appearance();
  expect(ink).toBe(color);
  expect(fill).not.toBe(active);
  expect(rowShadow).toBe('none');
  expect(glow).toBe('none');
  expect(animation).toBe('none');
  await first.locator('.d').uncheck();
  await expect.poll(async ()=>(await appearance())[1]).toBe(active);
  await page.emulateMedia({reducedMotion:'reduce'});
  await first.locator('.d').check();
  await expect.poll(async ()=>(await appearance())[1]).toBe(fill);
  expect((await appearance())[3]).toBe('none');
});

for (const clearBackgrounds of [true,false]) test('current set follows taps, skips locked work, advances across exercises and returns on undo, clear glass ' + clearBackgrounds,async ({page})=>{
  await enter(page);
  await page.evaluate(async clearBackgrounds=>{
    const {state,savePlan,saveSettings}=await import('/js/state.js');
    state.workouts.Push=[{name:'Leg Press',sets:2,warmupSets:1,target:'8–12',rest:90},{name:'Plank',sets:2,target:'30 s'}];
    state.schedule[(new Date().getDay()+6)%7]='Push';
    Object.assign(state.settings,{autoWarmup:false,glassSurfaces:true,clearBackgrounds,keepOutlines:true,weightPicker:false});
    saveSettings();savePlan();
    (await import('/js/ui/theme.js')).applyTheme();
  },clearBackgrounds);
  await page.evaluate(()=>{
    document.addEventListener('click',function onStart(event){
      if(!event.target.closest('[data-start-now]'))return;
      document.removeEventListener('click',onStart);
      const input=document.querySelector('#session .warmup-sets .r');
      window.dispatchEvent(new CustomEvent('gym:plan-updated'));
      document.body.dataset.stableWarmup=String(!!input?.isConnected);
    });
  });
  await page.locator('[data-start-now=Push]').click();
  await expect(page.locator('body')).toHaveAttribute('data-stable-warmup','true',{timeout:500});
  const current=page.locator('#session tr[aria-current=step]');
  const card=page.locator('.ex-card').first();
  const rows=card.locator('.work-sets tbody tr');
  await expect(card.locator('.warmup-sets [aria-current=step]')).toHaveCount(1);
  await page.locator('[data-skip-warmup]').click();
  await expect(rows.first()).toHaveAttribute('aria-current','step');
  await rows.last().locator('.r').click();
  await expect(rows.last()).toHaveAttribute('aria-current','step');
  await expect(page.locator('#restBar')).toBeHidden();
  const before=await card.evaluate(c=>getComputedStyle(c).backgroundColor);
  await page.evaluate(() => {
    document.addEventListener('change', event => {
      if (!event.target.matches('#session .work-sets .d')) return;
      const current = document.querySelector('#session [aria-current=step]');
      const moving = current?.getAnimations({subtree:true}).some(animation =>
        animation.effect?.getKeyframes().some(frame => frame.transform?.includes('translateY')));
      document.body.dataset.movingWorkoutHighlight = String(!!moving);
    });
  });
  for(let i=0;i<2;i++){
    await rows.nth(i).locator('.w').fill('40');
    await rows.nth(i).locator('.r').fill('8');
    // A background sync of an unchanged plan must not replace the input being edited.
    expect(await rows.nth(i).locator('.r').evaluate(input=>{
      window.dispatchEvent(new CustomEvent('gym:plan-updated'));
      return input.isConnected && input.value==='8';
    })).toBe(true);
    await expect(current).toHaveCount(1);
    await expect(rows.nth(i)).toHaveAttribute('aria-current','step');
    await rows.nth(i).locator('.d').check();
    await expect(page.locator('body')).toHaveAttribute('data-moving-workout-highlight','false');
    if(!i)await expect(rows.last()).toHaveAttribute('aria-current','step');
  }
  await expect(card).toHaveClass(/complete/);
  await expect(card.locator('.ex-count .icon')).toBeVisible();
  await expect(card).toHaveCSS('outline-style','solid');
  expect(await card.evaluate(el=>parseFloat(getComputedStyle(el).outlineWidth))).toBeGreaterThan(0);
  await expect(card).toHaveCSS('background-image','none');
  expect(await card.evaluate(c=>getComputedStyle(c).backgroundColor)).not.toBe(before);
  if (clearBackgrounds) {
    await page.evaluate(async () => {
      const {state} = await import('./js/state.js');
      (await import('./js/ui/theme.js')).applyTheme({...state.settings,keepOutlines:false});
    });
    await expect(card).not.toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  }
  await expect(page.locator('.ex-card').last().locator('[aria-current=step]')).toHaveCount(1);
  await expect(page.locator('#restEx')).toContainText('Leg Press');
  expect(await card.evaluate(exercise => {
    const session = exercise.closest('#session');
    const width = element => element.getBoundingClientRect().width;
    return [width(session.querySelector('.session-top')),width(session.querySelector('.session-footer'))]
      .every(chrome => chrome > width(exercise));
  })).toBe(true);
  await expect(card.locator('.ex-count')).toHaveAttribute('aria-expanded','false');
  await expect(page.locator('.ex-card').last().locator('.ex-count')).toHaveAttribute('aria-expanded','true');
  await card.locator('.ex-count').click();
  await rows.last().locator('.d').uncheck();
  await expect(card).not.toHaveClass(/complete/);
  await expect(card.locator('.ex-count .icon')).toBeHidden();
  await expect(rows.last()).toHaveAttribute('aria-current','step');
  expect(await card.evaluate(c=>getComputedStyle(c).backgroundColor)).toBe(before);
});

test('main and inner tab headers use consistent icon and tab sizes at phone widths', async ({page}) => {
  await page.emulateMedia({reducedMotion:'reduce'});
  await enter(page);
  for (const width of [320,375,430]) {
    await page.setViewportSize({width,height:800});
    const dimensions = [];
    for (const tab of ['today','plan','stats','diet','crew']) {
      await page.locator(`[data-page="${tab}"].nav-btn`).click();
      const current = page.locator(`#page-${tab}`);
      await expect(current).toBeVisible();
      const header = current.locator('header.top').first();
      const sizes = await header.evaluate(el => {
        const title = el.querySelector('h1');
        const icon = title.querySelector('svg');
        return [el.offsetHeight, getComputedStyle(title).fontSize, getComputedStyle(icon).width];
      });
      dimensions.push(sizes);
      for (const button of await current.locator('.app-section-tabs > [role=tab]:visible').all()) {
        await expect(button.locator(':scope > svg')).toBeVisible();
        const box = await button.boundingBox();
        expect(box.height).toBeGreaterThanOrEqual(52);
        expect(box.x + box.width).toBeLessThanOrEqual(width);
      }
    }
    expect(dimensions).toEqual(dimensions.map(()=>dimensions[0]));
  }
});

test('equipment library and exercise menus expose the same 18 attachments and hide legacy gear', async ({page}) => {
  await enter(page);
  const expected = [
    'handle','handles','rope','bar','ezbar','vbar','cuff','ankle','latbar','neutralhandle',
    'mediumhandle','widehandle','longrope','ergowideover','softhandle','singlerope','hipbelt','headharness',
  ].sort();
  const offered = await page.evaluate(async () => {
    const { CATALOG } = await import('/js/domain/catalog.js');
    const { isSelectableGuideExercise } = await import('/js/domain/exercise-guide-data.js');
    const { setupAttachments } = await import('/js/domain/attachments.js');
    const { showExerciseGuide } = await import('/js/ui/guide-library.js');
    void showExerciseGuide(document.querySelector('[data-empty]'));
    return [...new Set(CATALOG.filter(isSelectableGuideExercise)
      .flatMap(e => setupAttachments(e.name, e.unilateral).slice(1)))].sort();
  });
  expect(offered).toEqual(expected);
  const grouped = await page.evaluate(async () => {
    const {attachmentTiles} = await import('/js/ui/exercise-picker.js');
    return ['handle','softhandle'].map(attachment => attachmentTiles(
      {name:'Single-Arm Lat Pulldown',unilateral:true,attachment},['handle','softhandle']
    ).map(({value,wide})=>({value,wide})));
  });
  expect(grouped).toEqual([[{value:'handle',wide:true}],[{value:'softhandle',wide:true}]]);
  const tiles = page.locator('[data-equipment-results] [data-guide-kind="attachment"]');
  await expect(tiles).toHaveCount(expected.length);
  expect(await tiles.evaluateAll(nodes => nodes.map(n => n.dataset.guideId).sort())).toEqual(expected);
  const search = page.locator('[data-guide-search=equipment]');
  await search.fill('ball grips');
  await expect(tiles).toHaveCount(0);
  await search.fill('D-handle');
  await expect(tiles).toHaveCount(1);
  await expect(tiles).toHaveAttribute('data-guide-id','handle');
});

test('single-arm pulldown preview follows its attachment without offering lifting straps', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await enter(page);
  await page.locator('[data-empty]').click();
  await page.locator('#quickExerciseSearch').fill('Lat Pulldown');
  await page.locator('[data-quick-pick]').first().click();

  const setup = page.locator('.exercise-setup-sheet');
  let releaseImage;
  const imageReady = new Promise(resolve => { releaseImage = resolve; });
  await page.route('**/agent3-cable/single-arm-lat-pulldown--handle-start.webp', async route => { await imageReady; await route.continue(); });
  await page.locator('[data-setup-version]').filter({hasText:'Single-Arm Lat Pulldown'}).click();
  const image = setup.locator('[data-setup-picture] img');
  const artwork = setup.locator('[data-setup-picture] canvas');
  try {
    await expect(setup.getByRole('radio',{name:'D-handle / Soft handle',exact:true})).toBeChecked();
    await expect(image).toHaveAttribute('src', /agent3-cable\/single-arm-lat-pulldown--handle-start\.webp$/);
    await expect(image).toHaveCSS('opacity','0');
    await expect(artwork).toHaveCount(0);
  } finally { releaseImage(); }
  await expect(artwork).toBeVisible();
  expect((await artwork.boundingBox()).width).toBeGreaterThan(108);
  await expect(image).toHaveCSS('opacity','0');
  await expect(setup.locator('[name=setup-grip]')).toHaveCount(0);
  await expect(setup.locator('[name=setup-attachment]')).toHaveCount(1);
  await expect(setup.locator('.setup-wide img')).toHaveCount(2);
  await expect(setup.getByLabel('Use lifting straps')).toHaveCount(0);
  await setup.getByRole('button',{name:'Back',exact:true}).click();
  await expect(setup.getByRole('heading',{name:'Choose a variant'})).toBeVisible();
  await setup.locator('[data-setup-version]').filter({hasText:'Single-Arm Lat Pulldown'}).click();
  await expect(setup.getByRole('radio',{name:'D-handle / Soft handle',exact:true})).toBeChecked();
  await expect(setup.locator('[name=setup-straps]')).toHaveCount(0);
  await setup.getByRole('button',{name:'Confirm exercise'}).click();
  const guide = page.locator('#session [data-exercise-guide]').first();
  await expect(guide.locator('img')).toHaveAttribute('src', /agent3-cable\/single-arm-lat-pulldown--handle-thumb\.webp$/);
  await expect(page.locator('#session .ex-card')).toHaveCount(1);
  const skip = page.locator('[data-skip-warmup]');
  if (await skip.isVisible()) await skip.click();
  const work = page.locator('#session .work-sets tbody tr').first();
  await work.locator('.w').fill('15');
  await work.locator('.r').fill('8');
  await work.locator('.d').check();
  await page.locator('#sessionMain').click();
  await page.getByRole('button',{name:'Save workout',exact:true}).click();
  await expect(page.locator('#session')).toBeHidden();
  const logged = await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    return Object.values(state.logs).flat().at(-1)?.exercises[0];
  });
  expect(logged).toMatchObject({name:'Single-Arm Lat Pulldown',attachment:'handle'});
  expect(logged).not.toHaveProperty('straps');
});

test('breakfast reminder appears once when no breakfast has been logged', async ({page}) => {
  await page.clock.setFixedTime(new Date(2026, 11, 13, 11, 15));
  await enter(page);
  await page.evaluate(async () => {
    Object.defineProperty(Notification,'permission',{configurable:true,value:'denied'});
    const {setMealReminders} = await import('/js/ui/diet.js');
    void setMealReminders(true);
  });
  await expect(page.getByText('What did you eat for breakfast?')).toBeVisible();
  await page.reload();
  await expect(page.locator('#page-today')).toBeVisible();
  await expect(page.getByText('What did you eat for breakfast?')).toHaveCount(0);
});

test('sign-in keeps weight sharing off until the privacy toggle is used', async ({page}) => {
  const writes = [];
  await page.context().route('**/rest/v1/profiles?*', route => {
    if (route.request().method() === 'PATCH') {
      writes.push(route.request().postDataJSON());
      return route.fulfill({json:[]});
    }
    return route.fulfill({json:[{id:uid,username:'fixture',public_profile:false,share_weight:false,share_scores:false,share_latest_weight:false}]});
  });
  await enter(page);
  await page.evaluate(async () => { await (await import('/js/cloud/sync.js')).syncAll(); });
  expect(writes).toEqual([]);
  await page.locator('#page-today [data-open-settings]').click();
  await page.getByRole('button',{name:/^Privacy & notifications/}).click();
  await expect(page.getByLabel('Public profile')).not.toBeChecked();
  await expect(page.getByLabel('Join friends leaderboard')).not.toBeChecked();
  const weight = page.getByLabel('Share latest weigh-in');
  await expect(weight).not.toBeChecked();
  await weight.check();
  await expect.poll(() => writes).toEqual([{share_latest_weight:true}]);
  await expect(weight).toBeChecked();
});

test('grip artwork recolors in place and preserves transparent pixels', async ({page}) => {
  await page.setViewportSize({width:320,height:680});
  await enter(page);
  await page.locator('[data-empty]').click();
  await page.locator('#quickExerciseSearch').fill('Plate-Loaded Pulldown');
  await page.locator('[data-quick-pick]').first().click();
  await page.getByRole('button',{name:/^Plate-Loaded Lat Pulldown.*Both arms/i}).click();
  const setup = page.locator('.exercise-setup-sheet');
  const tile = setup.locator('label').filter({has:page.locator('[name="setup-grip"][value="neutral"]')});
  await tile.getByRole('radio').check();
  await expect(tile.locator('img')).toHaveAttribute('src',/grips\/plate-loaded-pulldown--neutral-t.webp/);
  const art = tile.locator('canvas');
  await expect(art).toBeVisible();
  const before = await art.evaluate(c=>c.toDataURL());
  await page.evaluate(()=>document.documentElement.style.setProperty('--accent','#ff8040'));
  await expect.poll(()=>art.evaluate(c=>c.toDataURL())).not.toBe(before);
  expect(await art.evaluate(c=>c.getContext('2d').getImageData(0,0,1,1).data[3])).toBe(0);
  expect(await setup.evaluate(el=>el.scrollWidth <= el.clientWidth+1)).toBe(true);
});

test('two-arm pulldown keeps its selected bar and hides grip for fixed handles', async ({page}) => {
  await enter(page);
  await page.locator('[data-empty]').click();
  await page.locator('#quickExerciseSearch').fill('Lat Pulldown');
  await page.locator('[data-quick-pick]').first().click();
  await page.getByRole('button',{name:/^Lat Pulldown.*Both arms/i}).click();
  const setup = page.locator('.exercise-setup-sheet');
  const artwork = setup.locator('[data-setup-picture] canvas');
  await expect(setup.locator('[value=latbar]')).toBeChecked();
  await expect(setup.locator('[value=overhand]')).toBeChecked();
  await setup.locator('[value=underhand]').check();
  await expect(setup.locator('[value=latbar]')).toBeChecked();
  await setup.getByRole('button',{name:'More attachments'}).click();
  await expect(artwork).toBeVisible();
  await setup.getByRole('button',{name:'Show fewer attachments'}).click();
  await setup.locator('[value=neutralhandle]').check();
  await expect(setup.locator('[name=setup-grip]')).toHaveCount(0);
  await setup.locator('[value=latbar]').check();
  await expect(setup.locator('[name=setup-grip][value=default]')).toHaveCount(0);
  await expect(setup.getByRole('button',{name:'Confirm exercise'})).toBeEnabled();
  await setup.locator('[value=overhand]').check();
  await setup.getByRole('button',{name:'Confirm exercise'}).click();
  await page.locator('[data-exercise-options]').first().click();
  await page.getByRole('button',{name:'Change setup',exact:true}).click();
  const change = page.locator('.setup-sheet');
  await change.locator('[name=mode][value=single]').check();
  await expect(change.locator('[name=grip]')).toHaveCount(0);
  await expect(change.locator('[name=attachment][value=latbar]')).toHaveCount(0);
  await expect(change.getByRole('button',{name:'Apply'})).toBeEnabled();
  await expect(change.locator('[name=attachment][value=handle]')).toBeChecked();
  await change.getByRole('button',{name:'Apply'}).click();
  await expect(page.locator('#session [data-exercise-guide] img').first()).toHaveAttribute('src', /agent3-cable\/single-arm-lat-pulldown--handle-thumb\.webp$/);
});

test('row handle buttons preserve completed sets when changing width', async ({page}) => {
  await page.setViewportSize({width:360,height:780});
  await enter(page);
  await page.locator('[data-empty]').click();
  await page.locator('#quickExerciseSearch').fill('Machine Low Row');
  await page.locator('[data-quick-pick]').first().click();
  const setup = page.locator('.exercise-setup-sheet');
  await setup.locator('[data-setup-version]').filter({hasText:'Both arms'}).first().click();
  await expect(setup.locator('legend',{hasText:'Grip'})).toHaveCount(1);
  await expect(setup.locator('[name=setup-grip]:checked')).toHaveValue('close');
  await expect(setup.getByRole('button',{name:'Confirm exercise'})).toBeEnabled();
  await setup.getByRole('radio',{name:'Close',exact:true}).check();
  await expect(setup.getByRole('button',{name:'Confirm exercise'})).toBeEnabled();
  await expect(setup.locator('[name=setup-attachment]')).toHaveCount(0);
  const focus = setup.locator('.setup-focus');
  await expect(focus.locator('summary')).toHaveCount(0);
  await expect(focus.locator('.focus-map svg')).toHaveCount(2);
  await expect(focus.locator('.focus-map')).toBeVisible();
  await expect(focus.locator('span.focus-main')).toContainText('Lats');
  await page.evaluate(()=>document.documentElement.style.setProperty('--accent','#ff8040'));
  await expect(focus.locator('g.focus-main').first()).toHaveCSS('fill','rgb(255, 128, 64)');
  const gripArt = setup.locator('[name=setup-grip] ~ .setup-art img');
  await expect(gripArt).toHaveCount(2);
  await expect(gripArt.first()).toHaveAttribute('src',/machine-low-row--close-t.webp/);
  await expect(gripArt.last()).toHaveAttribute('src',/machine-low-row--wide-t.webp/);
  await expect(setup.getByRole('radio',{name:'Wide',exact:true})).toBeVisible();
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    state.logs['2024-01-03'] = [{id:'prior', day:'Pull', exercises:['close','wide'].map((grip,i) => ({
      name:'Machine Low Row', grip, unilateral:false, target:'8',
      sets:[{w:i ? '30' : '45', r:'8', done:true}],
    }))}];
  });
  await setup.getByRole('button',{name:'Confirm exercise'}).click();
  await expect(page.locator('#session .ex-card')).toHaveCount(1);
  // The saved 45 kg close-grip set now provides a warm-up on the first lift.
  await expect(page.locator('.warmup-sets')).toHaveCount(1);
  await page.getByRole('button',{name:'Skip warm-up',exact:true}).click();
  await expect(page.locator('.warmup-sets')).toHaveCount(0);
  await expect(page.locator('[data-exercise-options]').first()).toHaveAttribute('data-warmup-available','1');
  const sets = page.locator('#session .work-sets tbody tr');
  const log = async (index,kg) => {
    const row = sets.nth(index);
    await row.locator('[data-adjust-set]').click();
    const sheet=page.locator('.sheet-backdrop:not(.closing) .adjust-set-sheet');
    await sheet.locator('[data-adjust-exact]').click();
    await sheet.getByRole('textbox',{name:/Exact weight/}).fill(kg);
    await sheet.getByRole('textbox',{name:'Exact reps'}).fill('8');
    await sheet.getByRole('button',{name:'Apply'}).click();
    await row.locator('.d').check();
  };
  await expect(sets.first().locator('.w')).toHaveValue('45');
  await log(0,'50');
  await page.locator('[data-exercise-options]').first().click();
  await page.getByRole('button',{name:'Change setup',exact:true}).click();
  const change = page.locator('.setup-sheet');
  await expect(change.locator('[name=grip][value=close]')).toBeChecked();
  await change.locator('[name=grip][value=wide]').check();
  await expect(change.locator('.focus-map')).toBeVisible();
  await expect(change.locator('.setup-focus span.focus-main')).toContainText('Mid-back');
  await change.getByRole('button',{name:'Apply'}).click();
  await expect(sets.first().locator('.d')).toBeChecked();
  await expect(sets.first().locator('.w')).toHaveValue('50');
  await expect(sets.nth(1).locator('.w')).toHaveValue('30');
  await expect(sets.locator('.set-previous')).toHaveCount(0);
  await log(1,'35');
  await page.locator('#sessionMain').click();
  await page.getByRole('button',{name:'Save workout',exact:true}).click();
  await expect(page.locator('#session')).toBeHidden();
  const result = await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    const {comparableRows} = await import('/js/domain/set-setup.js');
    const lift = Object.values(state.logs).flat().at(-1).exercises[0];
    return ['close','wide'].map(grip => comparableRows(state.logs,{...lift,grip}).map(row => Number(row.w)));
  });
  expect(result).toEqual([[50],[35]]);
});

test('shoulder press preselects grip in quick add and after a machine swap',async ({page})=>{
  await page.setViewportSize({width:320,height:710});
  await enter(page);
  await page.locator('[data-empty]').click();
  await page.locator('#quickExerciseSearch').fill('Machine Shoulder Press');
  await page.locator('[data-quick-pick]').first().click();
  const setup = page.locator('.exercise-setup-sheet');
  const version = setup.locator('[data-setup-version]').filter({hasText:'Machine Shoulder Press'});
  await expect(setup).toBeVisible();
  if (await version.count()) await version.first().click();
  const confirm = setup.getByRole('button',{name:'Confirm exercise'});
  await expect(confirm).toBeEnabled();
  await expect(setup.getByRole('radio',{name:'Neutral',exact:true})).toBeChecked();
  await confirm.click();
  await page.locator('[data-exercise-options]').first().click();
  await page.getByRole('button',{name:'Change setup',exact:true}).click();
  const change = page.locator('.setup-sheet');
  await expect(change.getByRole('checkbox',{name:'Save as routine default'})).toHaveCount(0);
  await change.locator('summary').filter({hasText:'Change version'}).click();
  await change.locator('[name=version][value="Plate-Loaded Shoulder Press"]').check();
  const apply = change.getByRole('button',{name:'Apply'});
  await expect(apply).toBeEnabled();
  await expect(change.locator('[name=grip][value=neutral]')).toBeChecked();
  await change.locator('[name=grip][value=overhand]').check();
  await apply.click();
  await expect(page.locator('#session .ex-meta').first()).toContainText('Overhand');
});

test('Plan hides the old pull-up grip and adds a new assisted pull-up without one',async ({page})=>{
  await enter(page);
  await page.evaluate(async () => {
    const {state,savePlan}=await import('/js/state.js');
    state.workouts.Pull=[{name:'Assisted Pull-Ups',grip:'overhand',sets:3,target:'8',rest:60}];
    savePlan();
  });
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-edit=Pull]').click();
  const saved = page.locator('[data-ex="Assisted Pull-Ups"]');
  await expect(saved).not.toContainText('Overhand');
  await saved.locator('[data-open-exercise]').click();
  await expect(page.locator('.plan-exercise-detail')).toBeVisible();
  await expect(page.locator('[data-choice=grip]')).toHaveCount(0);
  await page.locator('[data-close-exercise]').click();
  await page.locator('#exSearch').fill('Assisted Pull-Up');
  await page.locator('[data-add="Assisted Pull-Up"]').first().click();
  const sheet = page.locator('.exercise-setup-sheet');
  await expect(sheet).toBeVisible();
  await expect(sheet.locator('[name=setup-grip]')).toHaveCount(0);
  await expect(sheet).not.toContainText('Overhand');
  await sheet.getByRole('button',{name:'Confirm exercise'}).click();
  await expect.poll(()=>page.evaluate(async()=>(await import('/js/state.js')).state.workouts.Pull.map(e=>[e.name,e.grip || ''])))
    .toEqual([['Assisted Pull-Ups','overhand'],['Assisted Pull-Up','']]);
});

test('Plan keeps a chest press out of the routine until the suggested or edited grip is confirmed',async ({page})=>{
  await enter(page);
  await page.evaluate(async () => {
    const {state,savePlan}=await import('/js/state.js');
    state.workouts.Push=[{name:'Leg Press',sets:3,target:'8–12'}];
    savePlan();
  });
  const workout = () => page.evaluate(async () => (await import('/js/state.js')).state.workouts.Push);
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-edit=Push]').click();
  await page.locator('#exSearch').fill('Chest Press Machine');
  await page.locator('[data-add="Chest Press Machine"]').first().click();
  const sheet = page.locator('.exercise-setup-sheet');
  await sheet.locator('[data-setup-version]').filter({hasText:'Both arms'}).first().click();
  const confirm = sheet.getByRole('button',{name:'Confirm exercise'});
  await expect(confirm).toBeEnabled();
  await expect(sheet.locator('[name=setup-grip]:checked')).toHaveValue('neutral');
  expect(await workout()).toHaveLength(1);
  await sheet.getByRole('radio',{name:'Overhand',exact:true}).check();
  await confirm.click();
  await expect.poll(async () => (await workout())[1]?.grip).toBe('overhand');
  await page.locator('[data-open-exercise]').last().click();
  await page.locator('[data-choice=grip]').click();
  await expect(page.getByRole('option',{name:'Default'})).toHaveCount(0);
  await page.getByRole('option',{name:'Neutral',exact:true}).click();
  await expect.poll(async () => (await workout())[1]?.grip).toBe('neutral');
});

test('starter workout waits for both machine grips and supports cancel', async ({page})=>{
  await enter(page);
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-plan-pane=schedule]').click();
  const start = async () => {
    await page.locator('[data-schedule-setup]').click();
    await page.getByRole('button',{name:'Save schedule'}).click();
    await page.getByRole('option',{name:'Overhand',exact:true}).click();
    await expect(page.getByRole('option',{name:'Close',exact:true})).toBeVisible();
  };
  const saved = () => page.evaluate(async ()=>(await import('/js/state.js')).state.workouts['Full body']);
  await start();
  await page.getByRole('dialog',{name:'Grip'}).getByRole('button',{name:'Close',exact:true}).click();
  expect(await saved()).toBeUndefined();
  await start();
  await page.getByRole('option',{name:'Close',exact:true}).click();
  await expect.poll(async ()=>(await saved())?.map(e=>e.grip || '')).toEqual(['feetStandard','overhand','close']);
  await page.reload();
  await page.locator('[data-start-now="Full body"]').first().click();
  const first = page.locator('#session .ex-card').first();
  const work = first.locator('.work-sets tbody tr').first();
  await work.locator('.w').fill('40');
  // The starter has no history. Its first working load creates the warm-up.
  await expect(first.locator('.warmup-sets .w')).toHaveValue('30');
  await expect(work.locator('.r')).toBeDisabled();
  await first.getByRole('button',{name:'Skip warm-up'}).click();
  await expect(work.locator('.r')).toBeEnabled();
  await work.locator('.r').fill('8');
  await work.locator('.d').check();
  await page.locator('#sessionMain').click();
  await page.getByRole('button',{name:'Save workout',exact:true}).click();
  await expect(page.locator('#session')).toBeHidden();
  await page.reload();
  await expect(page.locator('#page-today')).toBeVisible();
  const logged = await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    return Object.values(state.logs).flat().find(s=>s.day==='Full body').exercises[0];
  });
  expect(logged).toMatchObject({name:'Leg Press',grip:'feetStandard'});
  expect(logged.sets[0]).toMatchObject({w:'40',r:'8',setup:{grip:'feetStandard'}});

});

test('Plan changes cable hardware and grip together or cancels both',async({page})=>{
  await enter(page);
  await page.evaluate(async () => {
    const {state,savePlan}=await import('/js/state.js');
    state.workouts.Pull=[{name:'Seated Cable Row',attachment:'neutralhandle',straps:true,sets:3,target:'8-12'}];
    savePlan();
  });
  const saved=()=>page.evaluate(async()=>(await import('/js/state.js')).state.workouts.Pull[0]);
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-edit=Pull]').click();
  await page.locator('[data-open-exercise]').first().click();
  await expect(page.getByLabel('Use lifting straps')).toHaveCount(0);
  await expect(page.locator('[data-field=straps]')).toHaveCount(0);
  const selectBar=async()=>{
    await page.locator('[data-choice=attachment]').click();
    await expect(page.getByRole('option',{name:'None',exact:true})).toHaveCount(0);
    await page.getByRole('option',{name:'Straight bar',exact:true}).click();
  };
  await selectBar();
  await page.getByRole('dialog',{name:'Grip'}).getByRole('button',{name:'Close',exact:true}).click();
  expect((await saved()).attachment).toBe('neutralhandle');
  await selectBar();
  await page.getByRole('option',{name:'Underhand',exact:true}).click();
  await expect.poll(saved).toMatchObject({attachment:'bar',grip:'underhand',straps:true});
  await page.locator('[data-choice=variant]').click();
  await page.getByRole('option',{name:'One arm',exact:true}).click();
  await page.getByRole('option',{name:'D-handle / Soft handle',exact:true}).click();
  await expect.poll(saved).toMatchObject({name:'Single-Arm Seated Cable Row',unilateral:true,attachment:'handle'});
  expect((await saved()).grip).toBeUndefined();
  await expect(page.locator('[data-choice=grip]')).toHaveCount(0);
});

test('every selectable attachment survives the picker, plan and history vocabulary',async({page})=>{
  await enter(page);
  const checked=await page.evaluate(async()=>{
    const {setupAttachments,setupGrips,needsSetup,setupShortcut}=await import('/js/domain/attachments.js');
    const {defaultExerciseSetup,canAddExercise}=await import('/js/ui/exercise-picker.js');
    const {sanitizeExercise}=await import('/js/domain/plan.js');
    const {sanitizeLogs}=await import('/js/domain/logs.js');
    const {CATALOG}=await import('/js/domain/catalog.js');
    const errors=[];
    let pairs=0;
    for (const entry of CATALOG.filter(canAddExercise)){
      for (const attachment of setupAttachments(entry.name,entry.unilateral).slice(1)){
        pairs++;
        const name=setupShortcut(entry.name)?.name||entry.name;
        const grips=setupGrips(name,attachment,entry.unilateral);
        for(const grip of grips.length ? grips : [undefined]){
          const draft=defaultExerciseSetup({...entry,attachment,grip});
          const plan=sanitizeExercise(draft);
          const log=sanitizeLogs([{
            day:'Test',date:'2026-01-02',exercises:[{...plan,sets:[{w:'20',r:'10',done:true}]}],
          }])['2026-01-02'][0].exercises[0];
          for(const data of [draft,plan,log]){
            if(data.name!==name || data.attachment!==attachment || data.grip!==grip || needsSetup(data)){
              errors.push([entry.name,attachment,grip,data.name,data.attachment,data.grip]);
            }
          }
        }
      }
    }
    return {pairs,errors};
  });
  expect(checked.pairs).toBeGreaterThan(200);
  expect(checked.errors).toEqual([]);
});

test('catalog grip and foot placement check at 320px',async({page})=>{
  test.setTimeout(120000);
  await page.setViewportSize({width:320,height:680});
  await enter(page);
  const items = await page.evaluate(async () => {
    const {CATALOG}=await import('/js/domain/catalog.js');
    const {setupAttachments,setupPositions}=await import('/js/domain/attachments.js');
    const {isSelectableGuideExercise}=await import('/js/domain/exercise-guide-data.js');
    return CATALOG.filter(isSelectableGuideExercise).flatMap(e=>{
      const hardware=setupAttachments(e.name,e.unilateral).slice(1);
      return (hardware.length ? hardware : [undefined]).map(a=>[e.name,setupPositions(e.name,a,e.unilateral),a]);
    }).filter(x=>x[1].length);
  });
  expect(items.filter(([name])=>/pull-up/i.test(name))).toEqual([]);
  expect(items.length).toBeGreaterThanOrEqual(33);
  const errors=[];
  for(const [name,ids,attachment] of items){
    await page.evaluate(async name=>{
      const {exactEntry,configureLibraryExercise}=await import('/js/ui/exercise-picker.js');
      const {CATALOG}=await import('/js/domain/catalog.js');
      const entry=exactEntry(CATALOG.find(e=>e.name===name));
      window.choice=configureLibraryExercise(document.querySelector('[data-empty]'),entry);
    },name);
    const sheet=page.locator('.exercise-setup-sheet');
    await expect(sheet).toBeVisible();
    if(await sheet.locator('[data-setup-version]').count())await sheet.locator('[data-setup-version]').first().click();
    if(attachment){
      const choice=sheet.locator('[name=setup-attachment][value='+attachment+']');
      if(!await choice.count())await sheet.locator('[data-setup-more]').click();
      await choice.check();
      if(name==='Seated Cable Row'){
        await sheet.locator('[value=underhand]').check();
        await sheet.locator('[value=neutralhandle]').check();
        await expect(sheet.locator('[name=setup-grip]')).toHaveCount(0);
        await expect(sheet.locator('[data-sheet-action="1"]')).toBeEnabled();
        await choice.check();
      }
    }
    const check=await sheet.evaluate(async (el,{ids,name,attachment})=>{
      const {getGuideMedia}=await import('/js/domain/guide-media.js');
      const {exerciseId}=await import('/js/domain/exercises.js');
      const radios=[...el.querySelectorAll('[name=setup-grip]')];
      const confirm=el.querySelector('[data-sheet-action="1"]');
      const problems=[];
      if(confirm.disabled || radios.filter(r=>r.checked).length!==1)problems.push('initial selection');
      if(JSON.stringify(ids)!==JSON.stringify(radios.map(x=>x.value)))problems.push(radios.map(x=>x.value));
      const buttons=radios.map(r=>r.closest('label').getBoundingClientRect());
      if(buttons.some(b=>b.height<44 || b.left<0 || b.right>window.innerWidth))problems.push('touch target');
      if(buttons.length>=4 && buttons.slice(0,4).some(b=>b.top!==buttons[0].top))problems.push('four-column grid');
      if(ids.includes('feetStandard') && buttons.some(b=>b.top!==buttons[0].top || b.width<44))problems.push('foot grid');
      for(const r of radios) {
        r.click();
        const preview=el.querySelector('[data-setup-picture] img');
        const tile=r.closest('label').querySelector('img');
        const art=getGuideMedia('exercise',exerciseId(name),attachment,r.value);
        if(!art.closeup || tile?.src!==art.closeup || preview?.src!==art.images[0])problems.push('art '+r.value);
        if(r.value.startsWith('feet') && r.closest('fieldset').querySelector('legend').textContent!=='Foot placement')problems.push('foot label');
        if(!r.checked || confirm.disabled)problems.push('blocked '+r.value);
        if(el.scrollWidth>el.clientWidth+1)problems.push('overflow');
      }
      return problems;
    },{ids,name,attachment});
    if(check.length)errors.push([name,check]);
    await sheet.locator('[data-sheet-action="1"]').click();
    const saved=await page.evaluate(async()=>{
      const {defaultExerciseSetup}=await import('/js/ui/exercise-picker.js');
      const {sanitizeExercise}=await import('/js/domain/plan.js');
      return sanitizeExercise(defaultExerciseSetup(await window.choice));
    });
    expect(saved.grip,name).toBe(ids.at(-1));
    if(attachment)expect(saved.attachment,name).toBe(attachment);
    await expect(sheet).toHaveCount(0);
  }
  expect(errors).toEqual([]);
});

test('treadmill modes open before setup and save a timed activity at phone width', async ({page})=>{
  await page.setViewportSize({width:320,height:710});
  await enter(page);
  await page.locator('[data-empty]').click();
  await page.locator('#quickExerciseSearch').fill('treadmill');
  await page.locator('[data-quick-pick]').first().click();
  const setup=page.locator('.exercise-setup-sheet');
  await expect(setup.locator('[data-setup-version]')).toHaveCount(19);
  await expect(setup.locator('[data-sheet-action="1"]')).toBeHidden();
  await setup.locator('[data-setup-version]').filter({hasText:'Curved Treadmill Sled Push'}).click();
  await expect(setup.locator('[name=setup-grip],[name=setup-attachment]')).toHaveCount(0);
  await expect(setup.locator('[data-setup-picture] img')).toHaveAttribute('src',/curved-treadmill/);
  expect(await setup.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
  await setup.getByRole('button',{name:'Confirm exercise'}).click();
  const card=page.locator('#session .ex-card').first();
  await expect(card).toContainText('Curved Treadmill Sled Push');
  await expect(card.locator('.ex-meta')).toHaveText('0:30');
  await expect(card.locator('.hold-clock').first()).toHaveAttribute('data-goal','30');
  await expect(card.locator('input.r').first()).toHaveAttribute('placeholder','sec');
});

for (const width of [320,360,390,430]) test('plate prompt is optional and fits at '+width,async ({page},testInfo)=>{
  await page.setViewportSize({width,height:800});
  await enter(page);
  await page.evaluate(async ()=>{
    const {state,savePlan}=await import('/js/state.js');
    state.workouts.Push=[{name:'T-Bar Row',grip:'close',sets:2,target:'8–12',rest:60}];
    state.schedule[(new Date().getDay()+6)%7]='Push';
    savePlan();
  });
  await page.locator('[data-start-now=Push]').click();
  const dialog = page.getByRole('dialog',{name:'Which plates does your gym have?'});
  await expect(dialog).toBeVisible();
  await expect(dialog.getByText('Pick the sizes you can use for warm-up sets.')).toHaveCount(0);
  const diameters = await dialog.locator('.plate-disc').evaluateAll(discs=>discs.map(disc=>disc.offsetWidth));
  expect(diameters).toEqual(Array(9).fill(20));
  await dialog.getByRole('button',{name:'Select all',exact:true}).click();
  await expect(dialog.locator('[data-plate-summary]')).toHaveText('9 selected');
  await dialog.getByRole('button',{name:'Clear',exact:true}).click();
  await expect(dialog.locator('[name=plate]:checked')).toHaveCount(0);
  await expect(dialog.locator('[data-plate-summary]')).toHaveText('0 selected');
  const custom = dialog.getByRole('textbox',{name:'Other sizes in kg'});
  await custom.fill('0');
  await dialog.getByRole('button',{name:'Save plates'}).click();
  await expect(custom).toHaveAttribute('aria-invalid','true');
  await custom.fill('');
  await dialog.getByRole('checkbox',{name:'1.25 kg',exact:true}).check();
  await expect(dialog.locator('[data-plate-summary]')).toHaveText('1 selected');
  expect(await dialog.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.screenshot({path:testInfo.outputPath('plates-'+width+'.png'),scale:'css',animations:'disabled'});
  if(width===320){
    await dialog.getByRole('button',{name:'Save plates'}).click();
  } else await dialog.getByRole('button',{name:'Skip for now'}).click();
  await expect(dialog).toBeHidden();
  const saved = await page.evaluate(async()=> (await import('/js/state.js')).state.settings.gymPlates);
  expect(saved).toEqual(width===320?[1.25]:[]);
});

test('Training keeps plate inventory in its own tab and preserves saved machine loads', async ({page})=>{
  await enter(page);
  await page.evaluate(async () => {
    const {state,saveSettings} = await import('/js/state.js');
    state.settings.machineLoads={'leg press':{start:7,increment:5}};
    saveSettings();
  });
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-search-settings]').fill('picker');
  await page.locator('[data-settings-jump]').first().click();
  const panel = page.locator('#plan-pane-training');
  await expect(page.locator('.plan-section-tabs [role=tab]')).toHaveCount(3);
  await expect(panel.locator('[data-machine-load]')).toHaveCount(0);
  await expect(panel.locator('[data-gym-plates]')).toBeHidden();
  await panel.getByRole('tab',{name:/Weights/}).click();
  await panel.getByRole('checkbox',{name:'15 kg',exact:true}).check();
  await panel.getByRole('button',{name:'Save plates'}).click();
  const load = () => page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    return [state.settings.gymPlates,state.settings.machineLoads];
  });
  expect(await load()).toEqual([[15],{'leg press':{start:7,increment:5}}]);
  await panel.getByRole('tab',{name:'Defaults'}).click();
  await expect(panel.locator('[data-plan-weight-picker]')).toBeVisible();
});

test('optional next weight offers the right side, supports dismiss and protects independent edits',async ({page})=>{
  await page.setViewportSize({width:320,height:710});
  await enter(page);
  await page.evaluate(async () => {
    const {state,savePlan,saveSettings}=await import('/js/state.js');
    state.workouts.Push=[{name:'Flat Dumbbell Bench Press',sets:3,target:'10',rest:60}];
    state.schedule[(new Date().getDay()+6)%7]='Push';
    Object.assign(state.settings,{weightPicker:false,autoWarmup:false});
    saveSettings();savePlan();
  });
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('#plan-tab-training').click();
  await page.locator('[data-suggest-next-weight]').check();
  await page.locator('.nav-btn[data-page=today]').click();
  await page.locator('[data-start-now=Push]').click();
  const inputs = page.locator('#session .work-sets .w');
  const use = page.locator('[data-use-weight]');
  await inputs.first().fill('20');
  await expect(inputs.nth(1)).toHaveValue('');
  await expect(use).toContainText('20 kg for right');
  await use.click();
  await expect(inputs.nth(1)).toHaveValue('20');
  await expect(use).toContainText('20 kg for left');
  await page.locator('[data-dismiss-weight]').click();
  await expect(inputs.nth(2)).toHaveValue('');
  await inputs.nth(1).fill('18');
  await inputs.first().fill('24');
  await expect(use).toHaveCount(0);
  await expect(inputs.nth(1)).toHaveValue('18');
  await page.locator('#sessionBack').click();
  await page.locator('#startToday').click();
  await inputs.first().fill('26');
  await expect(use).toHaveCount(0);
  await expect(inputs.nth(1)).toHaveValue('18');
});

test('weight picker offers a value for the next working set without logging it',async ({page})=>{
  const rows = await scheduled(page,true,'Barbell Bench Press');
  await page.evaluate(async()=>{
    const {state,saveSettings}=await import('/js/state.js');
    state.settings.suggestNextWeight=true;
    saveSettings();
  });
  await rows.first().locator('[data-pick-weight]').click();
  await page.getByRole('option',{name:'20',exact:true}).click();
  await page.getByRole('button',{name:'Apply',exact:true}).click();
  const use = page.locator('[data-use-weight]');
  await expect(use).toContainText('20 kg for set 2');
  await use.click();
  await expect(rows.nth(1).locator('[data-pick-weight] [data-weight-value]')).toHaveText('20');
  await expect(rows.nth(1).locator('.d')).not.toBeChecked();
  await expect(rows.nth(1).locator('.r')).toHaveValue('');
});
