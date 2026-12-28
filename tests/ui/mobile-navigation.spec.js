import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page, baseURL }) => {
  const local = new URL(baseURL).origin;
  await page.route('**/*', route =>
    new URL(route.request().url()).origin === local ? route.continue() : route.abort());
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/index.html');
  await page.getByRole('button', { name: 'Try a demo account' }).click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#page-today')).toBeVisible();
});

test('both pages travel together through a visible midpoint in each direction', async ({ page }) => {
  for (const [tab,direction] of [['stats',1],['today',-1]]) {
    const motion = await page.evaluate(({tab,direction}) => {
      const rail = document.getElementById('bottomNav');
      const outgoing = document.querySelector('.page.active');
      const start = outgoing.getBoundingClientRect().left;
      const width = document.getElementById('app').getBoundingClientRect().width;
      const dock = rail.getBoundingClientRect().left;
      rail.querySelector('[data-page="'+tab+'"]').click();
      const incoming = document.querySelector('.page.active');
      const animations = [outgoing, incoming].map(panel => panel.getAnimations()
        .find(animation => animation.effect.getKeyframes().some(frame => 'transform' in frame)));
      // Seek the real page transforms. At 30 Hz a slide that is almost done by
      // the second frame looks instantaneous, even though animations exist.
      const samples = [0, 65, 100, 200].map(ms => {
        for (const animation of animations) {
          animation.pause();
          animation.currentTime = ms;
        }
        const from = (start - outgoing.getBoundingClientRect().left) * direction / width;
        const to = (incoming.getBoundingClientRect().left - start) * direction / width;
        return { from, to, dockShift:rail.getBoundingClientRect().left - dock };
      });
      animations.forEach(animation => animation.finish());
      return samples;
    }, {tab,direction});
    for (const frame of motion) {
      expect(frame.from + frame.to).toBeCloseTo(1,2);
      expect(frame.dockShift).toBe(0);
    }
    expect(motion[0].from).toBeCloseTo(0);
    expect(motion[1].from).toBeGreaterThan(.1);
    expect(motion[1].from).toBeLessThan(.55);
    expect(motion[2].from).toBeGreaterThan(.35);
    expect(motion[2].from).toBeLessThan(.75);
    expect(motion[3].from).toBeGreaterThan(.85);
    await expect(page.locator('#app')).not.toHaveClass(/sliding-panels/);
  }
});

test('a changing browser toolbar keeps the slide while rotation settles it', async ({page}) => {
  const size = page.viewportSize();
  await page.evaluate(() => {
    document.querySelector('.nav-btn[data-page=plan]').click();
    for (const panel of document.querySelectorAll('.page')) {
      for (const animation of panel.getAnimations()) {
        animation.pause();
        animation.currentTime = 90;
      }
    }
  });
  const pinned = page.locator('#page-today.swipe-preview');
  await page.setViewportSize({width:size.width,height:size.height-60});
  await expect.poll(() => pinned.evaluateAll(nodes => {
    const rect = nodes[0]?.getBoundingClientRect();
    return rect && Math.round(rect.bottom);
  })).toBe(size.height-60);
  await expect(page.locator('#app')).toHaveClass(/sliding-panels/);
  await page.setViewportSize({width:size.height,height:size.width});
  await expect(page.locator('#app')).not.toHaveClass(/sliding-panels/);
  await expect(pinned).toHaveCount(0);
  await expect(page.locator('#page-plan')).toHaveClass(/active/);
});

test('scrolled and interrupted tab slides keep pages mounted and release focus', async ({ page }) => {
  await page.locator('.nav-btn[data-page=stats]').click();
  await expect(page.locator('#app')).not.toHaveClass(/sliding-panels/);
  const slide = await page.evaluate(() => {
    const stats = document.querySelector('#page-stats');
    const app = stats.parentNode;
    const mutations = new MutationObserver(() => {});
    mutations.observe(app, { childList: true });
    const go = name => document.querySelector(`.nav-btn[data-page="${name}"]`).click();
    stats.querySelector('button').focus({ preventScroll: true });
    scrollTo(0, 170);
    const y = scrollY;
    const top = stats.getBoundingClientRect().top;
    go('plan');
    const position = stats.getBoundingClientRect().top;
    const result = {
      scrolled: y > 0, stationary: Math.abs(top - position) < 1, locked: stats.inert,
      reset: scrollY === 0, focus: document.activeElement.matches('#page-plan h1'),
    };
    go('diet');
    go('stats');
    result.remounted = mutations.takeRecords().some(record =>
      [...record.removedNodes].some(node => node.classList?.contains('page')));
    mutations.disconnect();
    return result;
  });
  expect(slide).toEqual({ scrolled:true, stationary:true, locked:true, reset:true, focus:true, remounted:false });
  await expect(page.locator('#page-stats')).toHaveClass(/active/);
  await expect(page.locator('#app')).not.toHaveClass(/sliding-panels/);
  await expect(page.locator('.page[inert], .page[aria-hidden], .page.swipe-preview')).toHaveCount(0);
});

test('a swipe can take over mid-slide and release the preview on completion', async ({ page }) => {
  const preview = await page.evaluate(() => {
    document.querySelector('.nav-btn[data-page=plan]').click();
    const target = document.querySelector('#page-plan');
    function touch(type, clientX) {
      const point = new Touch({ identifier:1, target, clientX, clientY:240 });
      target.dispatchEvent(new TouchEvent(type, {
        bubbles:true, cancelable:true, touches:type === 'touchend' ? [] : [point], changedTouches:[point],
      }));
    }
    touch('touchstart', 290);
    touch('touchmove', 60);
    const visible = [...document.querySelectorAll('.page.swipe-preview[inert]')].map(node => node.id);
    touch('touchend', 60);
    return visible;
  });
  expect(preview).toEqual(['page-stats']);
  await expect(page.locator('#page-stats')).toHaveClass(/active/);
  await expect(page.locator('.page[inert], .page[aria-hidden], .page.swipe-preview')).toHaveCount(0);
});

test('unchanged form rows preserve live drafts and sync declared selections', async ({ page }) => {
  const result = await page.evaluate(async () => {
    const { html, render } = await import('/js/core/dom.js');
    const host = document.createElement('div');
    document.body.append(host);
    const form = label => html`<h2>${label}</h2><section>
      <input value="initial"><input type="checkbox">
      <select><option selected>kg</option><option>lb</option></select>
    </section>`;
    render(host, form('Before'));
    const [input, checkbox, select] = host.querySelectorAll('input, select');
    input.value = 'draft';
    input.focus({ preventScroll: true });
    input.setSelectionRange(1, 3);
    checkbox.checked = true;
    select.selectedIndex = 1;
    render(host, form('After'));
    return {
      heading: host.querySelector('h2').textContent, focused: document.activeElement === input,
      value: input.value, caret: [input.selectionStart, input.selectionEnd],
      checked: host.querySelector('input[type=checkbox]').checked, unit: host.querySelector('select').value,
    };
  });
  expect(result).toEqual({ heading:'After', focused:true, value:'draft', caret:[1, 3], checked:true, unit:'kg' });
});
