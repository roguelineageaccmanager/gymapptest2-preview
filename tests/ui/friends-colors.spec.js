import {test, expect} from '@playwright/test';

for (const [width, palette] of [[320,'Gray'], [390,'Red'], [430,'White']]) {
  test('Friends uses a single palette across ranks and profiles at ' + width, async ({page, baseURL}, info) => {
    const origin = new URL(baseURL).origin;
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.setViewportSize({width,height:width === 320 ? 700 : 844});
    await page.emulateMedia({reducedMotion:'no-preference'});
    await page.goto('/');
    await page.getByRole('button',{name:palette,exact:true}).click();
    await page.locator('[data-entry-glass]').setChecked(width !== 320);
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo="lab"]').click();
    await page.locator('.nav-btn[data-page=crew]').click();
    const rows = page.locator('.leaderboard-row');
    await expect(rows).toHaveCount(4);
    const capture = async name => {
      await page.evaluate(()=>document.fonts.ready);
      expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
      await page.screenshot({path:info.outputPath(name+'.png'),scale:'css',animations:'disabled'});
    };
    const checkPanels = async selector => {
      const results = await page.evaluate(async selector => {
        const {applyTheme} = await import('/js/ui/theme.js');
        const {state} = await import('/js/state.js');
        const nodes = [...document.querySelectorAll(selector)];
        const failures = [];
        const custom = {surfaceColor:'#243746',backgroundColor:'#091622',textColor:'#f6f7fc',selectedColor:'#b9ebbf'};
        for (const clearBackgrounds of [false,true]) for (const keepOutlines of [true,false]) for (const colors of [{},custom]) {
          applyTheme({...state.settings,...colors,clearBackgrounds,keepOutlines,starBackground:keepOutlines});
          const styles = nodes.map(node => {
            const c = getComputedStyle(node);
            return [c.backgroundColor,c.backgroundImage,c.outlineWidth,c.outlineColor,c.color,
              getComputedStyle(node,'::before').backgroundImage];
          });
          const ranked = nodes.filter(node=>node.querySelector('.rank-label'));
          const fades = ranked.map(node=>getComputedStyle(node,'::after'));
          for (const row of ranked) {
            const score = row.querySelector('.leaderboard-score');
            if (getComputedStyle(score.querySelector('small')).color !== getComputedStyle(row).color) {
              failures.push({clearBackgrounds,keepOutlines,score:score.textContent});
            }
          }
          if (new Set(fades.map(c=>c.backgroundImage)).size < 2 ||
              fades.some((c,i)=>!c.backgroundImage.includes('linear-gradient') || c.pointerEvents !== 'none'
                || c.getPropertyValue('--rank-color').trim() !== ranked[i].dataset.rankColor)) {
            failures.push({clearBackgrounds,keepOutlines,rankFades:fades.map(c=>c.backgroundImage)});
          }
          const [fill, image, outline] = styles[0];
          if (new Set(styles.map(row=>JSON.stringify(row))).size !== 1 || image !== 'none'
            || styles.some(row=>row[5] !== 'none') || outline !== (keepOutlines?'1px':'0px')
            || (fill==='rgba(0, 0, 0, 0)')!==clearBackgrounds) failures.push({clearBackgrounds,keepOutlines,styles});
        }
        applyTheme();
        return failures.slice(0,1);
      },selector);
      expect(results).toEqual([]);
    };
    const checkRankAndActivity = async () => {
      const jay = page.locator('#crew-panel [data-view-profile="demo-jay"]');
      await expect(jay.locator('.member-seen')).toBeVisible();
      await expect(jay.locator('.member-seen')).toHaveAttribute('title',/^Last seen \d+m ago$/);
      await expect(jay).toHaveAccessibleDescription(/Last seen \d+m ago.*Tomorrow: Pull/i);
      await expect(jay.locator('.member-next-workout')).toBeVisible();
      await expect(page.locator('#crew-panel [data-seen-for="demo-mia"]')).toBeHidden();
      const fade = await jay.evaluate(el => {
        const styles = getComputedStyle(el.closest('.leaderboard-row,.friend-row'),'::after');
        return [styles.backgroundImage,styles.pointerEvents];
      });
      expect(fade).toEqual([expect.stringContaining('linear-gradient'),'none']);
    };
    await checkPanels('#page-crew :is(.app-section-tabs,.leaderboard-row,.crew-requests,.board-picker)');
    await checkRankAndActivity();
    if (width === 320) {
      await page.emulateMedia({reducedMotion:'reduce'});
      const staticFade = await rows.first().evaluate(row=>{
        const c = getComputedStyle(row,'::after');
        return [c.backgroundImage.includes('linear-gradient'),c.animationName];
      });
      expect(staticFade).toEqual([true,'none']);
      await page.emulateMedia({reducedMotion:'no-preference'});
    }
    await capture('Leaderboard');
    if (width === 390) {
      await page.locator('[data-leaderboard-picker]').click();
      await page.locator('[data-board="body-weight"]').click();
      await expect(rows.first()).toContainText('kg');
      expect(await rows.evaluateAll(nodes=>nodes.every(row=>getComputedStyle(row,'::after').backgroundImage==='none'))).toBe(true);
    }
    await page.locator('#crew-tab-friends').click();
    await expect(page.locator('.friend-card').first()).toBeVisible();
    await checkPanels('#page-crew :is(.app-section-tabs,.friend-card)');
    await checkRankAndActivity();
    await capture('Friends');
    if (width === 390) {
      await page.getByRole('button',{name:'Accept request from sam'}).click();
      const unranked = page.locator('.friend-row:has([data-rank-mark="unranked"])');
      await expect(unranked).toContainText('sam');
      expect(await unranked.evaluate(row=>getComputedStyle(row,'::after').backgroundImage)).toBe('none');
    }
    await page.getByRole('button',{name:'View mia profile'}).click();
    const dialog = page.locator('.member-profile-sheet');
    await expect(dialog.locator('.profile-rank-graph')).toBeVisible();
    await expect(dialog.locator('.bodygraph-legend')).toHaveCount(0);
    expect(await dialog.evaluate(el => [el,el.querySelector('.sheet-body'),el.querySelector('.sheet-actions')]
      .every(node=>node.scrollWidth<=node.clientWidth+1))).toBe(true);
    await capture('Profile');
    await dialog.locator('[data-sheet-close]').click();
    await page.locator('.nav-btn[data-page=today]').click();
    await page.locator('#page-today [data-open-settings]').click();
    await page.locator('[data-view-my-profile]').click();
    await expect(dialog.locator('.profile-identity')).toContainText('You');
    await expect(dialog.locator('[data-copy-split]')).toHaveCount(0);
  });
}
