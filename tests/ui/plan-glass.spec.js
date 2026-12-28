import { expect, test } from '@playwright/test';

async function demo(page, baseURL, width) {
  await page.setViewportSize({width,height:700});
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin
    ? route.continue() : route.abort());
  await page.goto('/index.html');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#page-today')).toBeVisible();
}

const nav = (page,id) => page.locator('#bottomNav [data-page="'+id+'"]');
const pane = (page,id) => page.locator('[data-plan-pane="'+id+'"]');

for (const [width,preset,clear] of [[320,'volt',true],[390,'lagoon',false],[430,'ultra-white',false]]) {
  test('navigation and running workout share the same backdrop on five pages at '+width,async ({page,baseURL})=>{
    if (width===320) await page.emulateMedia({reducedMotion:'reduce'});
    await demo(page,baseURL,width);
    await page.evaluate(async ({preset,clear})=>{
      const {state} = await import('/js/state.js');
      const {PALETTES,withGlass} = await import('/js/domain/appearance.js');
      Object.assign(state.settings,withGlass(PALETTES.find(p=>p.id===preset).appearance,true),{
        clearBackgrounds:clear,starBackground:true,keepOutlines:!clear,navGlass:true,
      });
      (await import('/js/ui/theme.js')).applyTheme();
    },{preset,clear});
    const timer=page.locator('#activeBar .active-btn');
    const dock=page.locator('#bottomNav');
    await expect(timer).toBeHidden();
    await dock.evaluate(el=>Promise.all(el.getAnimations().filter(a=>a instanceof CSSTransition).map(a=>a.finished)));
    const paint=el=>{
      const s=getComputedStyle(el);
      return [s.backgroundColor,s.backgroundImage,s.backdropFilter,s.outline];
    };
    const original=await dock.evaluate(paint);
    expect(original[2]).toContain('blur');
    await nav(page,'plan').click();
    await pane(page,'workouts').click();
    await page.locator('[data-routine-options="Logging sampler"]').click();
    await page.locator('[data-option=start]').click();
    await page.locator('#sessionBack').click();
    await expect(timer).toBeVisible();
    for(const id of ['today','stats','diet','crew','plan']) {
      await nav(page,id).click();
      await expect(nav(page,id)).toHaveAttribute('aria-current','page');
      if(id==='plan') {
        await pane(page,'workouts').click();
        await page.locator('[data-edit="Logging sampler"]').click();
        await expect(page.locator('.plan-routine-top')).toBeVisible();
      }
      await page.evaluate(()=>window.scrollTo(0,120));
      expect(await dock.evaluate(paint),id).toEqual(original);
      expect(await timer.evaluate(paint),id).toEqual(original);
      await expect(page.locator('#app')).toHaveCSS('clip-path','none');
      await expect(page.locator('#app')).toHaveCSS('mask-image','none');
      await page.evaluate(()=>window.scrollTo(0,document.documentElement.scrollHeight));
      await expect.poll(()=>page.evaluate(()=>{
        const app=document.getElementById('app');
        const end=app.getBoundingClientRect().bottom-parseFloat(getComputedStyle(app).paddingBottom);
        const bar=document.getElementById('activeBar').getBoundingClientRect();
        const tabs=document.getElementById('bottomNav').getBoundingClientRect();
        return end<=bar.top && bar.bottom<=tabs.top && tabs.bottom<=innerHeight &&
          document.documentElement.scrollWidth<=innerWidth;
      }),{message:id}).toBe(true);
    }
    await page.evaluate(async ()=>{
      const {state}=await import('/js/state.js');
      (await import('/js/ui/theme.js')).applyTheme({...state.settings,navGlass:false});
    });
    for(const el of [timer,dock]) await expect(el).toHaveCSS('backdrop-filter','none');
    await timer.click();
    await expect(page.locator('#session')).toBeVisible();
  });
}

test('Glass is independent of clear panels, outlines, stars and custom selection ink',async ({page,baseURL})=>{
  await demo(page,baseURL,390);
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-settings-section=appearance]').click();
  const root=page.locator('html');
  const glass=page.locator('[data-glass-look]');
  const toggle=key=>page.locator('[data-wallpaper-toggle="'+key+'"]');
  await page.locator('[data-customize-tab=background]').click();
  await toggle('clearBackgrounds').uncheck();
  await page.locator('[data-customize-tab=theme]').click();
  await glass.uncheck();
  await glass.check();
  await expect(root).not.toHaveAttribute('data-no-backgrounds','');
  await expect(page.locator('.customize-tabs')).toHaveCSS('background-image',/linear-gradient/);
  await page.locator('[data-customize-tab=background]').click();
  await toggle('starBackground').uncheck();
  await toggle('keepOutlines').uncheck();
  await toggle('clearBackgrounds').check();
  await expect(page.locator('.customize-tabs')).toHaveCSS('background-image','none');
  await page.locator('[data-customize-tab=theme]').click();
  await glass.uncheck();
  await page.locator('[data-theme-set=volt]').click();
  await glass.check();
  await page.reload();
  await expect(page.locator('#page-today')).toBeVisible();
  await expect(root).toHaveAttribute('data-glass-surfaces','');
  await expect(root).toHaveAttribute('data-no-backgrounds','');
  await expect(root).not.toHaveAttribute('data-star-background','');
  await expect(root).not.toHaveAttribute('data-keep-outlines','');
  await page.evaluate(async ()=>{
    const {state}=await import('/js/state.js');
    Object.assign(state.settings,{selectedColor:'#161616',selectedTextColor:'#181818',navColor:'#fafafa',navTextColor:'#eeeeee'});
    (await import('/js/ui/theme.js')).applyTheme();
  });
  await nav(page,'plan').click();
  await expect(nav(page,'plan')).toHaveCSS('color','rgb(0, 0, 0)');
  await expect(page.locator('[data-plan-pane][aria-selected=true]')).toHaveCSS('color','rgb(255, 255, 255)');
  await pane(page,'schedule').click();
  await page.locator('[data-schedule-type]').click();
  await expect(page.locator('.sheet [role=option][aria-selected=true]')).toHaveCSS('color','rgb(255, 255, 255)');
  await expect(page.locator('.sheet')).toHaveCSS('backdrop-filter','none');
  await expect(page.locator('.sheet')).toHaveCSS('background-image','none');
  expect(await page.locator('.sheet').evaluate(el=>getComputedStyle(el,'::before').content)).toBe('none');
  await expect(page.locator('.sheet [role=option][aria-selected=false]').first()).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-schedule-type]')).toBeFocused();
});

for (const defaults of [true,false]) test('Weights reminder clears only on a valid save with '+(defaults?'exact entry':'an inventory'),async ({page,baseURL})=>{
  await page.emulateMedia({reducedMotion:defaults?'reduce':'no-preference'});
  await demo(page,baseURL,defaults?320:430);
  const tab=pane(page,'training');
  const reminder=tab.locator('.plan-warning');
  const training=async()=>{
    await nav(page,'plan').click();
    await tab.click();
    await expect(page.locator('[data-plan-pane]')).toHaveCount(3);
  };
  await training();
  const plates=page.locator('[data-seg=training] [data-seg-tab="1"]');
  const hint=plates.locator('.seg-hint');
  const workouts=pane(page,'workouts');
  const incomplete=workouts.locator('.plan-warning');
  await expect(tab).toHaveAccessibleName(/Training.*Set up plates/);
  await expect(tab.locator('svg')).toHaveCount(1);
  await expect(reminder).toBeVisible();
  await expect(reminder).toHaveCSS('pointer-events','none');
  expect(await reminder.evaluate(el=>el.offsetTop)).toBe(await incomplete.evaluate(el=>el.offsetTop));
  await expect(workouts).toHaveAccessibleName(/My workouts.*\d+ incomplete setup/);
  for(const badge of [incomplete,reminder,hint]){
    await expect(badge).toHaveText('!');
    await expect(badge).toHaveAttribute('aria-hidden','true');
    await expect(badge).toHaveCSS('animation-name',defaults?'none':/attn-pulse/);
  }
  await expect(hint.locator('svg')).toHaveCount(0);
  await expect(hint).toBeVisible();
  await expect(plates).toHaveAccessibleName(/Weights.*Set up plates/);
  await expect(plates).toBeInViewport({ratio:1});
  await page.locator('[data-seg=training] [data-seg-tab="0"]').press('ArrowRight');
  await expect(plates).toBeFocused();
  await expect(plates).toHaveAttribute('aria-selected','true');
  await expect(hint).toBeVisible();
  const form=page.locator('[data-gym-plates]');
  const custom=form.locator('[name=custom]');
  const save=form.getByRole('button',{name:'Save plates'});
  const summary=form.locator('[data-plate-summary]');
  await expect(summary).toHaveText('Choose your sizes');
  const sizes=await form.locator('.plate-option').evaluateAll(tiles=>tiles.map(tile=>{
    const disc=tile.querySelector('.plate-disc');
    return [tile.offsetWidth,tile.offsetHeight,disc.offsetWidth,disc.offsetHeight];
  }));
  expect(sizes).toHaveLength(9);
  for(const [w,h,dw,dh] of sizes){
    expect(Math.abs(w-sizes[0][0])).toBeLessThanOrEqual(1);
    expect(h).toBe(sizes[0][1]);
    expect(h).toBeGreaterThanOrEqual(44);
    expect([dw,dh]).toEqual([sizes[0][2],sizes[0][2]]);
    expect(dw).toBeLessThanOrEqual(20);
  }
  const plate=form.getByRole('checkbox',{name:'1.25 kg',exact:true});
  const tile=plate.locator('..');
  const fill=el=>getComputedStyle(el).backgroundColor;
  const idle=await tile.evaluate(fill);
  await plate.press('Space');
  await expect(plate).toBeChecked();
  await expect(summary).toHaveText('1 selected');
  await expect(tile).not.toHaveCSS('background-color',idle);
  expect(await tile.evaluate(el=>getComputedStyle(el,'::after').content)).toBe('none');
  await plate.press('Space');
  await expect(summary).toHaveText('Exact entry');
  await custom.fill('400');
  await expect(summary).toHaveText('Check sizes');
  await save.click();
  await expect(hint).toBeVisible();
  await expect(reminder).toBeVisible();
  await custom.fill(defaults?'':'3.75');
  if(!defaults) await form.locator('[name=plate][value="10"]').check();
  await save.click();
  await expect(hint).toHaveCount(0);
  await expect(reminder).toHaveCount(0);
  await expect(tab).toHaveAccessibleName('Training');
  await expect(incomplete).toBeVisible();
  await expect(plates).toHaveAccessibleName('Weights');
  await page.reload();
  await training();
  await expect(plates).toHaveAccessibleName('Weights');
  await expect(reminder).toHaveCount(0);
  await expect(tab).toHaveAccessibleName('Training');
  await expect(hint).toHaveCount(0);
  await plates.click();
  await expect(custom).toHaveValue(defaults?'':'3.75');
  await expect(form.locator('[name=plate]:checked')).toHaveCount(defaults?0:1);
  await expect(summary).toHaveText(defaults?'Exact entry':'2 selected');
  const saved=await page.evaluate(async ()=>(await import('/js/state.js')).state.settings.gymPlates);
  expect(saved.slice().sort((a,b)=>a-b)).toEqual(defaults?[]:[3.75,10]);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);
});
