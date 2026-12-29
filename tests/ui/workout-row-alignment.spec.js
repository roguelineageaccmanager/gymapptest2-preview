import { test, expect } from '@playwright/test';

// The underlined title was specific to a hover-capable pointer in the phone preview.
test.use({ hasTouch:false, isMobile:false, reducedMotion:'reduce' });

for (const [width,theme] of [[320,'Gray'],[390,'White'],[430,'Purple']]) {
  test('folded workout rows stay centered and keep keyboard focus at '+width+'px', async ({page,baseURL}) => {
    const origin = new URL(baseURL).origin;
    expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:/);
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.setViewportSize({width,height:844});
    await page.goto('/index.html');
    await page.getByRole('button',{name:theme,exact:true}).click();
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo="lab"]').click();
    if (width === 390) {
      await page.locator('#startToday').click();
      await expect(page.locator('#sessionClockLabel')).toHaveText('Not started');
    } else {
      await page.locator('.nav-btn[data-page=plan]').click();
      await page.locator('[data-routine-options="Logging sampler"]').click();
      await page.locator('[data-option=start]').click();
    }

    const rows = page.locator('#session .ex-card.folded');
    const pull = rows.filter({has:page.locator('.exercise-title-link',{hasText:/^Pull-up$/})});
    const title = pull.locator('.exercise-title-link');
    await title.hover();
    expect(await title.evaluate(el => matchMedia('(hover:hover)').matches && el.matches(':hover'))).toBe(true);
    await expect(title).toHaveCSS('text-decoration-line','none');
    await page.evaluate(() => document.fonts.ready);

    const metrics = await rows.evaluateAll(cards => cards.map(card => {
      const center = el => {
        const rect = el.getBoundingClientRect();
        return rect.top + rect.height / 2;
      };
      const label = card.querySelector('.exercise-title-link');
      const lines = Math.round(label.offsetHeight / parseFloat(getComputedStyle(label).lineHeight));
      const head = card.querySelector('.ex-head');
      const box = el => el.getBoundingClientRect();
      // The setup shortcut occupies its own row below the title and controls.
      const setup = head.querySelector('[data-session-setup]');
      const extra = setup ? box(setup).height + parseFloat(getComputedStyle(head).rowGap) : 0;
      const rowCenter = center(card) - extra / 2;
      const parts = ['.exercise-guide-thumb','.ex-title','.ex-count','.more-trigger'];
      const offsets = parts.map(selector => [selector, Math.abs(center(card.querySelector(selector)) - rowCenter)]);
      offsets.push(['.ex-head',Math.abs(center(head)-center(card))]);
      if (setup) {
        offsets.push(['setup left',Math.abs(box(setup).left-box(head.querySelector('[data-exercise-guide]')).left)],
          ['setup right',Math.abs(box(setup).right-box(head.querySelector('.more-trigger')).right)]);
      }
      const left = box(card.querySelector('[data-exercise-guide]')).left - box(head).left;
      const right = box(head).right - box(card.querySelector('.more-trigger')).right;
      offsets.push(['side insets',Math.abs(left-right)], ['header width',Math.abs(box(head).width-card.clientWidth)]);
      return {name:label.textContent,lines,offsets};
    }));
    if (width === 390) expect(metrics.some(row => row.lines === 2)).toBe(true);
    for (const {name,offsets} of metrics) {
      for (const [part,offset] of offsets) expect(offset,name+' '+part).toBeLessThanOrEqual(1);
    }

    const header = pull.locator('.ex-head');
    const before = await header.boundingBox();
    await title.click();
    const open = page.locator('#session .ex-card:not(.folded)').filter({hasText:'Pull-up'}).first();
    await expect(open.locator('.exercise-title-link')).toHaveCSS('text-decoration-line','none');
    const after = await open.locator('.ex-head').boundingBox();
    expect(after.width).toBe(before.width);
    expect(after.height).toBe(before.height);
    await open.locator('.exercise-title-link').click();

    await pull.locator('[data-exercise-guide]').focus();
    await page.keyboard.press('Tab');
    await expect(title).toBeFocused();
    await expect(title).toHaveCSS('outline-style','solid');
    expect(await title.evaluate(el => parseFloat(getComputedStyle(el).outlineWidth))).toBeGreaterThan(0);
  });
}
