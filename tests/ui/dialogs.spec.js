import { expect, test } from '@playwright/test';

for (const width of [320, 390, 430]) {
  test(`stacked sheets preserve the page, focus and scroll at ${width}px`, async ({page, baseURL}) => {
    await page.setViewportSize({width, height: 640});
    await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin
      ? route.continue() : route.abort());
    await page.goto('/index.html');
    const trigger = page.locator('#previewEntryDemo');
    await expect(trigger).toBeVisible();
    const gate = page.locator('#accountGate');
    for (const id of ['graphite', 'ultra-white', 'lagoon', 'ultra-white-glass']) {
      for (const clearBackgrounds of [false, true]) {
        await test.step(`${id}, clear backgrounds ${clearBackgrounds}`, async () => {
          // Use the real modal stack with an intentionally long, scrollable guide.
          const before = await trigger.evaluate(async (button, {id, clearBackgrounds}) => {
            const {THEME_SETS} = await import('/js/domain/appearance.js');
            const {applyTheme} = await import('/js/ui/theme.js');
            const {openSheet, promptDialog} = await import('/js/ui/sheet.js');
            const {html} = await import('/js/core/dom.js');
            applyTheme({...THEME_SETS.find(p => p.id === id).appearance, clearBackgrounds, starBackground: clearBackgrounds});
            button.scrollIntoView({block:'center'});
            button.focus({preventScroll:true});
            const y = scrollY;
            openSheet({
              title: 'Review', className: 'guide-sheet',
              body: html`${Array.from({length:36}, (_,i) => html`<p>Step ${i+1}</p>`)}<button type="button">Edit note</button>`,
              onMount(sheet) {
                sheet.querySelector('.sheet-body button').onclick = () => promptDialog({title:'Note', label:'Note'});
              },
            });
            return y;
          }, {id, clearBackgrounds});
          const parent = page.locator('.guide-sheet');
          await expect(gate).toBeVisible();
          await expect(gate).toHaveJSProperty('inert', true);
          await expect(parent).toBeFocused();
          await expect(parent.locator('..')).toHaveCSS('background-color', 'rgba(0, 0, 0, 0)');
          await expect(page.locator('html')).toHaveCSS('overflow-y', 'hidden');
          const edit = parent.getByRole('button', {name:'Edit note'});
          await edit.scrollIntoViewIfNeeded();
          const scroll = parent.locator('.sheet-body');
          const offset = await scroll.evaluate(el => el.scrollTop);
          expect(offset).toBeGreaterThan(0);
          await edit.focus();
          await page.keyboard.press('Enter');
          const child = page.getByRole('dialog', {name:'Note'});
          await expect(child.getByRole('textbox')).toBeFocused();
          await expect(parent).toHaveCSS('opacity','1');
          await expect(parent.locator('..')).toHaveJSProperty('inert', true);
          const dim = await parent.evaluate(el => {
            const scrim = getComputedStyle(document.getElementById('sheetRoot'), '::before');
            return {
              color: scrim.backgroundColor,
              below: +getComputedStyle(el.parentElement).zIndex < +scrim.zIndex,
              above: +getComputedStyle(document.querySelector('.sheet-backdrop:not([inert])')).zIndex > +scrim.zIndex,
            };
          });
          expect(dim).toMatchObject({below:true, above:true});
          expect(dim.color).toMatch(/^rgba\(0, 0, 0, 0\.[1-4]\d?\)$/);
          await child.locator('[data-sheet-close]').focus();
          await page.keyboard.press('Shift+Tab');
          await expect(child.getByRole('button', {name:'Cancel'})).toBeFocused();
          await page.keyboard.press('Tab');
          await expect(child.locator('[data-sheet-close]')).toBeFocused();
          await page.mouse.move(3,3);
          await page.mouse.wheel(0,400);
          await page.goBack();
          await expect(edit).toBeFocused();
          await expect(scroll).toHaveJSProperty('scrollTop', offset);
          await expect(gate).toHaveJSProperty('inert', true);
          await page.keyboard.press('Escape');
          await expect(trigger).toBeFocused();
          await expect(gate).toHaveJSProperty('inert', false);
          await expect(page.locator('#sheetRoot')).toBeEmpty();
          expect(await page.evaluate(() => scrollY)).toBe(before);
        });
      }
    }
  });
}
