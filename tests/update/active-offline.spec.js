import {test, expect} from '@playwright/test';
import {build,server,workerReady} from './fixture.js';

test('a workout survives an offline restart, a mid-session plan edit and a second offline reload after saving',async({page,context})=>{
  const site = await server(build('A'));
  try {
    await page.goto(site.url);
    await workerReady(page);
    await page.getByRole('button',{name:'Try a demo account'}).click();
    await page.locator('[data-create-demo=lab]').click();
    await expect(page.locator('#bottomNav')).toBeVisible();
    await page.evaluate(async()=>{
      const {state,savePlan,saveSettings}=await import('./js/state.js');
      Object.assign(state.settings,{weightPicker:false,autoWarmup:false,restTimers:false});
      state.workouts['Offline test']=[{name:'Leg Press',sets:3,target:'8',warmupSets:1}];
      saveSettings();savePlan();
      (await import('./js/ui/session.js')).openSession('Offline test',undefined,{autoStart:true});
    });
    await expect(page.locator('#sessionClockLabel')).toHaveText('In gym');
    await page.locator('[data-skip-warmup]').click();
    const rows=page.locator('.work-sets tbody tr');
    await rows.first().locator('.w').fill('120');
    await rows.first().locator('.r').fill('8');
    await rows.first().locator('.d').check();
    const active=()=>page.evaluate(async()=>(await import('./js/ui/session.js')).getActive());
    const {key,startedAt}=await active();
    await context.setOffline(true);
    await rows.nth(1).locator('.w').fill('140');
    await rows.nth(1).locator('.r').fill('6');
    await rows.nth(1).locator('.d').check();
    await page.locator('#sessionBack').click();
    await page.evaluate(async()=>{
      const {state,savePlan}=await import('./js/state.js');
      Object.assign(state.workouts['Offline test'][0],{sets:1,warmupSets:2});
      savePlan();
    });
    await page.locator('#activeBar button').click();
    await expect(rows).toHaveCount(2);
    await expect(page.locator('.warmup-sets')).toHaveCount(0);
    await page.reload();
    await expect(page.locator('#sessionClockLabel')).toBeVisible();
    expect(await active()).toMatchObject({key,startedAt});
    await expect(rows).toHaveCount(2);
    await expect(rows.locator('.d:checked')).toHaveCount(2);
    await expect(rows.nth(1).locator('.w')).toHaveValue('140');
    await expect(page.locator('.warmup-sets')).toHaveCount(0);
    await page.locator('#sessionMain').click();
    await page.getByRole('button',{name:'Save workout',exact:true}).click();
    await expect(page.locator('#session')).toBeHidden();
    await page.reload();
    await expect(page.locator('#bottomNav')).toBeVisible();
    expect(await active()).toBeNull();
    const saved=()=>page.evaluate(async()=>{
      const {state}=await import('./js/state.js');
      return Object.values(state.logs).flat().filter(s=>s.day==='Offline test');
    });
    const logs=await saved();
    expect(logs).toMatchObject([{performedAt:new Date(startedAt).toISOString(),exercises:[{
      name:'Leg Press',sets:[{w:'120',r:'8',done:true},{w:'140',r:'6',done:true}],
    }]}]);
    await context.setOffline(false);
    await page.reload();
    await expect(page.locator('#bottomNav')).toBeVisible();
    expect(await saved()).toEqual(logs);
  } finally { await site.close(); }
});
