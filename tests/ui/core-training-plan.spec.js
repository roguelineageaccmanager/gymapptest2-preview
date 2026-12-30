import {test, expect} from '@playwright/test';

test.beforeEach(async ({page,baseURL}) => {
  const local = new URL(baseURL).origin;
  expect(local).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.route('**/*',route => new URL(route.request().url()).origin === local ? route.continue() : route.abort());
  await page.setViewportSize({width:320,height:710});
  await page.goto('/');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await page.locator('#page-today').waitFor();
  await page.locator('.nav-btn[data-page=plan]').click();
  await page.locator('[data-plan-pane=workouts]').click();
});

test('weekly rows align logged rounds with this week’s plan and keep unplanned work visible',async ({page})=>{
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    const {ymd,addDays,startOfWeek} = await import('/js/core/dates.js');
    const {renderPlan} = await import('/js/ui/plan.js');
    const chest = {name:'Barbell Bench Press',sets:2,target:'8',warmupSets:2};
    const back = {name:'Single-Arm Lat Pulldown',sets:6,unilateral:true,target:'8'};
    const row = {name:'Barbell Row',sets:2,target:'8'};
    const curl = {name:'Dumbbell Curl',sets:1,target:'8'};
    const done = {done:true,r:'8',w:'25'}, empty = {...done,done:false};
    state.workouts = {Push:[chest,back,row,{name:'Leg Curl',sets:3,target:'10',cat:'hamstrings'}]};
    state.schedule = {0:'Push',1:'Push'};
    state.settings.weekPlan = {on:true,weeks:{[ymd(startOfWeek())]:{0:'Push'}}};
    state.settings.deloadWeek = false;
    state.logs = {
      [ymd(addDays(startOfWeek(),-1))]:[{day:'Push',exercises:[{...chest,sets:[done]}]}],
      [ymd(addDays(new Date(),1))]:[{day:'Push',exercises:[{...chest,sets:[done]}]}],
      [ymd()]:[
        {day:'Push',exercises:[
          {...chest,sets:[done,done,empty,{...done,r:''}],warmups:[done,done]},
          {...back,sets:[done,done,done,empty]},
          {...row,sets:[done]},
        ]},
        {day:'Extra',exercises:[{...chest,sets:[done]},{...curl,unilateral:false,sets:[done]}]},
      ],
    };
    renderPlan();
  });
  const panel = page.locator('.plan-muscles');
  const row = name => panel.locator('[data-key="'+name+'"]');
  const count = name => row(name).locator('.week-set-value');
  await expect(count('Chest')).toHaveText('3 / 2');
  await expect(row('Chest').getByRole('progressbar')).toHaveAttribute('aria-valuenow','2');
  await expect(row('Chest').getByRole('progressbar')).toHaveAttribute('aria-valuetext','3 logged, 2 planned');
  await expect(count('Lats')).toHaveText('1 / 3');
  await expect(count('Mid-back')).toHaveText('1 / 2');
  await expect(count('Traps')).toHaveText('1 / 2');
  await expect(count('Hamstrings')).toHaveText('0 / 3');
  const fill = name => row(name).locator('.week-set-track').evaluate(track =>
    track.querySelector('rect').getBoundingClientRect().width / track.getBoundingClientRect().width);
  expect(await fill('Hamstrings')).toBe(0);
  expect(await fill('Lats')).toBeCloseTo(1/3);
  expect(await fill('Chest')).toBeCloseTo(1);
  await expect(count('Biceps')).toHaveText('1 / —');
  await expect(row('Biceps').getByRole('progressbar')).toHaveCount(0);
  expect(await panel.evaluate(el=>{
    const bars = Array.from(el.querySelectorAll('.week-set-track'),t=>t.getBoundingClientRect());
    return el.scrollWidth<=el.clientWidth && bars.every(b=>b.x===bars[0].x && b.width===bars[0].width && b.width>40);
  })).toBe(true);
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    state.settings.deloadWeek = true;
    (await import('/js/ui/plan.js')).renderPlan();
  });
  await expect(count('Lats')).toHaveText('1 / 2');
  await page.evaluate(async () => {
    const {state} = await import('/js/state.js');
    state.settings.weekPlan = {on:true,freestyle:true};
    (await import('/js/ui/plan.js')).renderPlan();
  });
  await expect(count('Chest')).toHaveText('3');
  await expect(panel.getByRole('progressbar')).toHaveCount(0);
});

test('Training keeps picker and partner choices separate and links to this gym’s inventory',async ({page})=>{
  await page.locator('#plan-tab-training').click();
  const panel = page.locator('#plan-pane-training');
  const picker = panel.locator('[data-plan-weight-picker]');
  const partner = panel.locator('[data-suggest-next-weight]');
  await expect(panel.getByRole('switch')).toHaveCount(6);
  await expect(picker).toBeInViewport({ratio:1});
  await expect(partner).toBeInViewport({ratio:1});
  await picker.uncheck();
  await partner.check();
  await panel.locator('[data-warmup-enabled]').uncheck();
  await expect(panel.locator('[data-plan-warmup]')).toHaveCount(0);
  await panel.locator('[data-warmup-enabled]').check();
  await panel.locator('[data-key=warmups] .choice-trigger').click();
  await page.getByRole('option',{name:'Every lift'}).click();
  await panel.getByRole('tab',{name:/Weights/}).click();
  await expect(panel.locator('[data-workout-unit=kg]')).toHaveAttribute('aria-pressed','true');
  await panel.getByRole('button',{name:/Gym equipment/}).click();
  const settings = page.locator('#page-settings');
  await expect(settings.locator('[data-load-equipment] [name=plates]')).toBeFocused();
  await expect(settings.locator('[data-key=dumbbells] summary')).toBeVisible();
  await expect(settings.locator('[data-open-machine-load]')).toBeVisible();
  await settings.locator('[data-settings-back]').click();
  await panel.getByRole('tab',{name:'Defaults'}).click();
  await expect(picker).not.toBeChecked();
  await expect(partner).toBeChecked();
  await expect(panel.locator('[data-plan-warmup]')).toHaveValue('all');
  await expect(panel.locator('[data-key=warmups] .choice-trigger')).toContainText('Every lift');
});
