import { test, expect } from '@playwright/test';
import { build, server } from './fixture.js';

for (const [width,theme,glass] of [[320,'Midnight'],[360,'Graphite'],[375,'Ultra White',true],[390,'Graphite'],[412,'Midnight'],[430,'Ultra White',true]]) {
  test('guide navigation and positions at ' + width, async ({page}) => {
    const site = await server(build('positions'));
    const capture = async name => {
      const sheet = page.locator('.sheet:visible').last();
      await expect(sheet).toBeVisible();
      await expect.poll(() => sheet.evaluate(el => [...el.querySelectorAll('.sheet-body,.segmented,.guide-list-copy,.exercise-guide-content')].filter(x => x.scrollWidth > x.clientWidth+1).map(x => [x.className,x.scrollWidth,x.clientWidth]))).toEqual([]);
      if (process.env.GYM_GUIDE_SCREENSHOTS) await page.screenshot({path:process.env.GYM_GUIDE_SCREENSHOTS+'/'+width+'-'+name+'.png',animations:'disabled'});
    };
    try {
      await page.setViewportSize({width,height:780});
      await page.goto(site.url);
      await page.getByRole('button',{name:theme,exact:true}).click();
      await page.locator('[data-entry-glass]').setChecked(!!glass);
      await page.getByRole('button',{name:'Try a demo account'}).click();
      await page.locator('[data-create-demo="lab"]').click();
      await page.locator('#page-today [data-open-settings]').click();
      await page.locator('[data-settings-section=training]').click();
      await page.locator('[data-guide-library]').click();
      const library = page.locator('.guide-library');
      await expect(library.locator('[data-photo-ready]').first()).toBeVisible();
      await capture('equipment');
      await library.getByRole('tab',{name:'Exercises'}).click();
      await library.locator('[data-guide-search=exercises]').fill('pulldown');
      const row = library.locator('[data-guide-exercise="lat pulldown"]');
      await expect(row).toBeVisible();
      await expect(row.locator('canvas')).toHaveCount(1);
      await capture('results');
      await row.click();
      const detail = page.locator('.exercise-guide-sheet');
      const select = detail.locator('[data-guide-attachment]');
      // The setup menu excludes legacy-only hardware and single-arm handles.
      const options = ['', 'latbar', 'neutralhandle', 'ergowideover', 'mediumhandle', 'widehandle', 'vbar'];
      await expect(select.locator('option')).toHaveCount(options.length);
      expect(await select.locator('option').evaluateAll(nodes => nodes.map(node => node.value).sort()))
        .toEqual(options.sort());
      await select.selectOption('latbar');
      await expect(detail.locator('[data-guide-photo="1"] img')).toHaveAttribute('src', /held\/pulldown--latbar-2\.webp$/);
      await expect(detail.locator('[data-guide-photo="1"] img')).toHaveJSProperty('naturalWidth',360);
      await expect(detail.locator('[data-guide-photo] canvas')).toHaveCount(2);
      await capture('overview');
      await detail.locator('[data-guide-photo="1"]').click();
      await expect(page.locator('[data-guide-photo-count]')).toHaveText('2 of 2');
      await expect(page.locator('.exercise-guide-track canvas')).toHaveCount(2);
      await capture('viewer');
      await page.locator('.exercise-guide-track').press('Home');
      await expect(page.locator('[data-guide-photo-count]')).toHaveText('1 of 2');
      await page.goBack();
      await expect(select).toHaveValue('latbar');
      await detail.getByRole('tab',{name:'Variants'}).click();
      await expect(detail.locator('[data-guide-variant]').first().locator('canvas')).toHaveCount(1);
      expect(await detail.locator('[data-guide-variant]').first().evaluate(el => el.offsetHeight)).toBeLessThan(110);
      await capture('variants');
      await detail.locator('[data-guide-variant]').first().click();
      await detail.locator('[data-guide-back]').click();
      await expect(detail.locator('[data-guide-variant]').first()).toBeFocused();
    } finally { await site.close(); }
  });
}
