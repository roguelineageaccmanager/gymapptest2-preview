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
