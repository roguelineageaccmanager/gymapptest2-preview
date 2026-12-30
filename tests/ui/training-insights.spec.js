import { expect, test } from '@playwright/test';

async function open(page,baseURL,width,theme,clear,outlines) {
  const origin = new URL(baseURL).origin;
  await page.route('**/*',r=>new URL(r.request().url()).origin === origin ? r.continue() : r.abort());
  await page.routeWebSocket(/.*/,socket=>socket.close());
  await page.setViewportSize({width,height:width===320 ? 700 : 844});
  await page.emulateMedia({reducedMotion:width===320 ? 'reduce' : 'no-preference'});
  await page.clock.setFixedTime(new Date(2027,0,6,12));
  await page.goto('/');
  await page.getByRole('button',{name:theme,exact:true}).click();
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await page.locator('.nav-btn[data-page=stats]').click();
  await page.evaluate(async opts=>{
    const {state} = await import('/js/state.js');
    Object.assign(state.settings,opts);
    (await import('/js/ui/theme.js')).applyTheme();
    const lift = (name,n)=>({name,sets:Array.from({length:n},()=>({done:true,r:8,w:40})),warmups:[{done:true,r:10}]});
    const log = (...exercises)=>[{day:'Push',exercises}];
    state.logs = {
      '2026-10-28':log(lift('Plank',4)),
      '2026-12-01':log(lift('Barbell Bench Press',3),lift('Barbell Row',1)),
      '2026-12-10':log(lift('Barbell Bench Press',30)), // outside the matched 4-week cutoff
      '2026-12-14':log(lift('Barbell Bench Press',2),lift('Cable Curl',1)),
      '2026-12-31':log(lift('Incline Barbell Press',2),lift('Dumbbell Fly',1)),
      '2027-01-06':log(lift('Barbell Bench Press',2),lift('Push-Up',1),lift('Cable Curl',2),
        {...lift('A very long custom exercise name for an older entry that is no longer in Plan',1),cat:'chest'}),
    };
  },{glassSurfaces:true,clearBackgrounds:clear,keepOutlines:outlines});
  await page.locator('[data-stats-tab=analytics]').click();
  const panel = page.getByRole('region',{name:'Training insights'});
  await expect(panel).toBeVisible();
  return panel;
}

for (const [width,theme,clear,outlines] of [[320,'Purple',false,false],[390,'White',true,true],[430,'Gray',true,false]]) {
  test('weekly breakdown, contributions and keyboard navigation at '+width,async ({page,baseURL})=>{
    const panel = await open(page,baseURL,width,theme,clear,outlines);
    await expect(panel.locator('[data-insight-weeks="8"]')).toHaveAttribute('aria-pressed','true');
    await page.locator('#weightInput').fill('77.8');
    const four = panel.getByRole('button',{name:'4 weeks',exact:true});
    await four.press('Enter');
    await expect(four).toBeFocused();
    await expect(panel.locator('.insight-summary')).toContainText('14 Dec 2026 – 6 Jan');
    await expect(panel.locator('.insight-summary')).toContainText('16 Nov – 9 Dec 2026');
    const chest = panel.locator('[data-insight-muscle=chest]');
    await expect(chest).toHaveAccessibleName('Chest · 9 sets · Change +6');
    await expect(panel.locator('[data-insight-chart] li b')).toHaveText(['2','0','3','4']);
    await expect(panel.locator('[data-insight-chart] li').last()).toContainText('4 Jan – 6 Jan · 4 sets');
    const exercises = panel.locator('[data-insight-exercises]');
    await expect(exercises.locator('li:visible')).toHaveCount(3);
    await exercises.locator('summary').press('Enter');
    await expect(exercises.locator('li:visible')).toHaveCount(5);
    await expect(exercises).toContainText('no longer in Plan');
    if (width===320) expect(await panel.locator('.insight-detail').evaluate(el=>getComputedStyle(el).animationName)).toBe('none');
    const biceps = panel.locator('[data-insight-muscle=biceps]');
    await biceps.press('Space');
    await expect(biceps).toBeFocused();
    await expect(biceps).toHaveAttribute('aria-expanded','true');
    await expect(chest).toHaveAttribute('aria-expanded','false');
    await expect(exercises).toContainText('Cable Curl');
    await expect(exercises).not.toContainText('Bench Press');
    await expect(panel.locator('[data-insight-chart] li b')).toHaveText(['1','0','0','2']);
    await panel.locator('[data-insight-muscle=traps]').click();
    await expect(exercises).toContainText('Barbell Row');
    await expect(panel.locator('.insight-detail')).toContainText('Previous exercises');
    await chest.click();
    await panel.locator('[data-insight-weeks="12"]').click();
    await expect(chest).toHaveAttribute('aria-pressed','true');
    await expect(panel.locator('[data-insight-chart] li')).toHaveCount(12);
    await expect(page.locator('#weightInput')).toHaveValue('77.8');
    await expect(page.locator('[data-stats-period="90"]')).toHaveAttribute('aria-pressed','true');
    const layout = await panel.evaluate(el=>{
      const active=el.querySelector('[data-insight-muscle][aria-pressed=true]');
      const chart=el.querySelector('[data-insight-chart]').getBoundingClientRect();
      const separated=selector=>[...el.querySelectorAll(selector)].map(t=>t.getBoundingClientRect())
        .every((t,i,all)=>t.left>=chart.left-1 && t.right<=chart.right+1 && (!i || t.left>=all[i-1].right));
      return {
        fits:[el,...el.querySelectorAll('button, ol, ul li, summary')].every(n=>n.scrollWidth<=n.clientWidth+1),
        controls:[...el.querySelectorAll('button')].every(n=>n.offsetHeight>=44),
        labels:separated('.insight-tick') && separated('[data-insight-chart] b'),
        selected:getComputedStyle(active).backgroundColor!=='rgba(0, 0, 0, 0)',
      };
    });
    expect(layout).toEqual({fits:true,controls:true,labels:true,selected:true});
  });
}

test('hidden, edited and empty histories refresh in place and the existing ranges stay independent',async ({page,baseURL})=>{
  const panel=await open(page,baseURL,390,'Gray',false,false);
  await panel.locator('[data-insight-weeks="4"]').click();
  await page.locator('[data-stats-period="30"]').click();
  await expect(panel.locator('[data-insight-weeks="4"]')).toHaveAttribute('aria-pressed','true');
  await page.evaluate(async()=>{
    const {state}=await import('/js/state.js');
    state.settings.hiddenStatsExercises=['Cable Curl'];
    state.logs['2026-12-14'][0].exercises[0].sets[0].done=false;
    (await import('/js/ui/stats.js')).renderStats();
  });
  await expect(panel.locator('[data-insight-muscle=biceps]')).toHaveCount(0);
  await expect(panel.locator('[data-insight-muscle=chest]')).toHaveAccessibleName('Chest · 8 sets · Change +5');
  await page.evaluate(async()=>{
    (await import('/js/state.js')).state.logs={};
    (await import('/js/ui/stats.js')).renderStats();
  });
  await expect(panel).toContainText('No working sets logged');
  await expect(panel.locator('[data-insight-chart]')).toHaveCount(0);
  await expect(panel.locator('[data-insight-exercises]')).toHaveCount(0);
});
