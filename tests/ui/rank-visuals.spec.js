import {test,expect} from '@playwright/test';

async function openDemo(page,baseURL,width,theme) {
  const local=new URL(baseURL).origin;
  await page.route('**/*',r=>new URL(r.request().url()).origin===local?r.continue():r.abort());
  await page.emulateMedia({reducedMotion:width===390?'no-preference':'reduce'});
  await page.setViewportSize({width,height:width===320?710:844});
  await page.goto('/');
  await page.getByRole('button',{name:theme,exact:true}).click();
  await page.locator('[data-entry-glass]').setChecked(width!==320);
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#bottomNav')).toBeVisible();
}

for(const [width,theme] of [[320,'Gray'],[390,'Purple'],[430,'White']]){
  test('Rank and muscle targets stay legible after refresh at '+width,async ({page,baseURL},info)=>{
    await openDemo(page,baseURL,width,theme);
    await page.locator('.nav-btn[data-page=stats]').click();
    const hero=page.locator('.rank-overview .strength-hero');
    const body=page.locator('#stats-panel .bodygraph-panel');
    const shine=()=>hero.evaluate(el=>{
      const s=getComputedStyle(el,'::before');
      return [s.animationName,s.animationPlayState];
    });
    const check = async (node,name)=>{
      expect(await node.evaluate(root=>root.scrollWidth<=root.clientWidth+1)).toBe(true);
      await page.screenshot({path:info.outputPath(name+'.png'),scale:'css'});
    };
    await expect(hero).toHaveClass(/rank-in-view/);
    await expect(hero.getByRole('progressbar')).toBeVisible();
    await expect(hero.locator('.rank-hero-lp')).toContainText('LP');
    const help=hero.getByRole('button',{name:'Rank ladder'});
    await expect(help).toHaveText('?');
    expect(await help.evaluate(el=>{
      const target=el.getBoundingClientRect();
      const mark=el.querySelector('span').getBoundingClientRect();
      const points=el.closest('.rank-hero-heading').querySelector('strong').getBoundingClientRect();
      const gap=points.left-mark.right;
      return target.width>=44 && target.height>=44 && gap>=2 && gap<=12
        && Math.abs(mark.top+mark.height/2-points.top-points.height/2)<3;
    })).toBe(true);
    await expect(hero).not.toContainText('LP to');
    expect(await hero.evaluate(el=>el.offsetHeight)).toBeLessThan(84);
    await expect(body).toHaveCSS('outline-style','none');
    await expect(body.locator('.bodygraph-legend')).toHaveCount(0);
    expect(await hero.evaluate(el=>getComputedStyle(el,'::after').backgroundImage)).toContain('radial-gradient');
    await expect(page.locator('#app')).not.toHaveClass(/sliding-panels/);
    await page.evaluate(async ()=>(await import('/js/ui/stats.js')).renderStats());
    await expect(hero).toHaveClass(/rank-in-view/);
    if(width===390) await expect.poll(shine).toEqual(['rank-gradient-flow','running']);
    else expect((await shine())[0]).toBe('none');
    await check(page.locator('#stats-panel'),'overview');
    await page.locator('[data-rank-info]').click();
    const ladder=page.locator('.rank-info-sheet');
    await expect(ladder.locator('[aria-current=true] .current-step')).toHaveCount(1);
    const crests = ladder.locator('.rank-emblem');
    await expect(crests).toHaveCount(10);
    await expect(crests.locator('.emblem-division')).toHaveCount(0);
    const marks = await crests.locator('.emblem-mark').evaluateAll(paths=>paths.map(p=>p.getAttribute('d')));
    expect(new Set(marks).size).toBe(10);
    await expect(ladder).toHaveCSS('opacity','1');
    await check(ladder.locator('.sheet-body'),'ladder');
    await ladder.locator('[data-sheet-close]').click();
    await body.locator('[data-muscle="chest"]').first().press('Enter');
    const chest=page.locator('#stats-panel [data-rank-muscle=chest]');
    await expect(chest).toHaveAttribute('open','');
    await chest.locator('[data-strength-lift="Barbell Bench Press"]').click();
    const lift=page.locator('.strength-detail');
    await expect(lift.getByRole('region',{name:'Muscles worked'}).locator('dd')).toHaveText(['Chest','Shoulders, Triceps']);
    await expect(lift).not.toContainText('LP to');
    await expect(lift.locator('.lift-goal b')).toContainText('Target ≈');
    await expect(lift.locator('.rank-workout .scoring-set')).toBeVisible();
    await expect(lift.locator('.strength-metrics')).toContainText('Working sets');
    await expect(lift.locator('.strength-metrics')).not.toContainText('1RM');
    await expect(lift.getByText('Estimated 1RM',{exact:true})).toHaveCount(0);
    const badge=lift.locator('.rank-emblem.large');
    await expect(badge).toHaveClass(/rank-in-view/);
    const glint=()=>badge.evaluate(el=>{
      const style=getComputedStyle(el,'::after');
      return [style.animationName,style.animationPlayState];
    });
    if(width===390) {
      await expect.poll(glint).toEqual(['rank-emblem-glint','running']);
      const position=()=>badge.evaluate(el=>getComputedStyle(el,'::after').backgroundPosition);
      const start=await position();
      await expect.poll(position).not.toBe(start);
    } else {
      expect((await glint())[0]).toBe('none');
      await expect(badge.locator('svg')).toHaveCSS('animation-name','none');
    }
    await expect(lift).toHaveCSS('opacity','1');
    await check(lift.locator('.sheet-body'),'lift');
    await lift.locator('[data-sheet-close]').click();
    await expect(chest.locator('[data-strength-lift="Barbell Bench Press"]')).toBeFocused();
  });
}

test('Guide filters, pagination, exercise target preview and reset',async({page,baseURL})=>{
  await openDemo(page,baseURL,320,'Lime');
  await page.evaluate(async()=>{
    const {showExerciseGuide}=await import('/js/ui/guide-library.js');
    void showExerciseGuide(document.querySelector('[data-empty]'));
  });
  const guide=page.locator('.guide-library');
  await guide.getByRole('tab',{name:'Exercises',exact:true}).click();
  const results=guide.locator('[data-exercise-results] [data-guide-exercise]');
  await expect(results).toHaveCount(24);
  await guide.locator('[data-guide-next]').click();
  await expect(results).toHaveCount(48);
  const items=await results.evaluateAll(els=>els.map(el=>el.dataset.guideExercise));
  expect(new Set(items).size).toBe(items.length);
  for(const [which,option] of [['muscle','Chest'],['equipment','Barbell']]){
    await guide.locator('[data-choice='+which+']').click();
    await page.getByRole('option',{name:option,exact:true}).click();
    await expect(guide.locator('[data-choice='+which+']')).toContainText(option);
  }
  await guide.locator('[data-guide-search=exercises]').fill('bench press');
  await expect(results.first()).toHaveAttribute('data-guide-exercise','barbell bench press');
  await expect(results.first()).toContainText('Chest · Barbell');
  await results.first().click();
  const lift=page.locator('.exercise-guide-sheet');
  await expect(lift.locator('.exercise-targets dd')).toHaveText(['Chest','Shoulders, Triceps']);
  await lift.locator('[data-sheet-close]').click();
  await guide.locator('[data-guide-reset]').click();
  await expect(results).toHaveCount(24);
  await expect(guide.locator('[data-guide-search=exercises]')).toBeFocused();
  await expect(guide.locator('[data-choice=muscle]')).toHaveText('All muscles');
  await expect(guide.locator('[data-choice=equipment]')).toHaveText('All equipment');
});
