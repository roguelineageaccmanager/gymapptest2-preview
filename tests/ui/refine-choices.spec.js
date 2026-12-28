import { expect, test } from '@playwright/test';

async function openDemo(page, baseURL, width) {
  await page.setViewportSize({width, height:640});
  await page.route('**/*', route => new URL(route.request().url()).origin === new URL(baseURL).origin
    ? route.continue() : route.abort());
  await page.goto('/index.html');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo="lab"]').click();
  await expect(page.locator('#bottomNav')).toBeVisible();
}

async function expectReadableSelection(dialog) {
  const selected = dialog.getByRole('option', {selected:true});
  await expect(selected).toBeFocused();
  await expect(dialog.locator('.choice-check')).toHaveCount(0);
  expect(await dialog.locator('.sheet-head h2').evaluate(title=>parseFloat(getComputedStyle(title).fontSize))).toBeGreaterThanOrEqual(20);
  const contrastRatio = await selected.evaluate(async item => {
    const {contrast} = await import('/js/domain/theme.js');
    const {color, backgroundColor} = getComputedStyle(item);
    // Measure rendered colors, including the badge and secondary text. A stale
    // 23% tint used to put dark lettering on an olive background in Lime.
    const hex = rgb => '#' + rgb.match(/\d+/g).map(v => Number(v).toString(16).padStart(2,'0')).join('');
    if (!backgroundColor.startsWith('rgb(') || !color.startsWith('rgb(')) return 0;
    const details = item.querySelectorAll('.choice-badge, b, small');
    if ([...details].some(node => getComputedStyle(node).color !== color)) return 0;
    return contrast(hex(backgroundColor), hex(color));
  });
  expect(contrastRatio).toBeGreaterThanOrEqual(4.5);
  expect(await dialog.evaluate(el => [el, ...el.querySelectorAll('.sheet-body, .choice-option, .choice-badge')]
    .every(node => node.scrollWidth <= node.clientWidth + 1))).toBe(true);
}

for (const [width, id] of [[320,'volt'], [390,'ultra-white-glass'], [430,'lagoon']]) {
  test(`Schedule choices keep contrast and restore focus at ${width}px`, async ({page, baseURL}) => {
    if (width===320) await page.emulateMedia({reducedMotion:'reduce'});
    await openDemo(page, baseURL, width);
    await page.evaluate(async ({width, id}) => {
      const {THEME_SETS, withGlass} = await import('/js/domain/appearance.js');
      const {applyTheme} = await import('/js/ui/theme.js');
      const {state} = await import('/js/state.js');
      state.settings.workoutBadges = {[state.schedule[0]]:'WWW'};
      applyTheme({
        ...withGlass(THEME_SETS.find(p => p.id === id).appearance, true),
        clearBackgrounds:width === 320, clearBadgeBackgrounds:width === 320,
        ...(width === 430 ? {selectedColor:'#23102f', selectedTextColor:'#271434'} : {}),
      });
    }, {width, id});
    await page.locator('#bottomNav [data-page=plan]').click();
    await page.locator('#plan-tab-schedule').click();
    const type = page.locator('[data-schedule-type]');
    await type.press('Enter');
    const modes = page.getByRole('dialog', {name:'Schedule type'});
    await expect(modes.locator('.choice-badge svg')).toHaveCount(4);
    const stars = await modes.evaluate(el=>{
      const style=getComputedStyle(el,'::before');
      return {image:style.backgroundImage,animation:style.animationName,pointer:style.pointerEvents};
    });
    expect(stars.image).toContain('radial-gradient');
    expect(stars.pointer).toBe('none');
    if (width===320) {
      expect(stars.animation).toBe('none');
      await expect(modes).toHaveCSS('background-image','none');
      await expect(modes.locator('[aria-selected=false]').first()).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
    } else {
      expect(stars.animation).toContain('star-fall-a');
    }
    await expect(modes).toHaveCSS('backdrop-filter','none');
    await expectReadableSelection(modes);
    await page.keyboard.press('Escape');
    await expect(type).toBeFocused();
    const day = page.locator('[data-day="0"]');
    await day.click();
    const workout = page.locator('[data-schedule-pick]');
    await workout.click();
    const picker = page.getByRole('dialog', {name:'Choose workout'});
    await expectReadableSelection(picker);
    await expect(picker.getByRole('option', {selected:true}).locator('.choice-badge')).toHaveText('WWW');
    await expect(page.locator('.schedule-day-sheet').locator('..')).toHaveJSProperty('inert',true);
    await page.keyboard.press('End');
    await expect(picker.getByRole('option',{name:/^Rest day/})).toBeFocused();
    await page.goBack();
    await expect(workout).toBeFocused();
    await expect(workout.locator('.choice-badge')).toHaveText('WWW');
    await page.keyboard.press('Escape');
    await expect(day).toBeFocused();
  });
}

test('Friends displays Plan’s mark and counts requests separately from invitations', async ({page, baseURL}) => {
  await openDemo(page, baseURL, 320);
  const nav = page.locator('#bottomNav [data-page=crew]');
  const badge = nav.locator('.badge');
  await expect(nav).toHaveAccessibleName(/1 new friend request/);
  await expect(badge).toHaveText('!');
  await expect(badge).toHaveAttribute('aria-hidden','true');
  const style = el => {
    const s = getComputedStyle(el);
    return [s.width, s.height, s.fontSize, s.color, s.backgroundColor];
  };
  await expect(badge.evaluate(style)).resolves.toEqual(await page.locator('#bottomNav [data-page=plan] .nav-attn').evaluate(style));
  await nav.click();
  const friends = page.locator('#crew-tab-friends');
  await friends.click();
  await expect(friends.locator('.plan-warning')).toHaveText('!');
  await page.evaluate(async () => {
    (await import('/js/ui/crew.js')).previewFriendRequest();
    await (await import('/js/ui/gym-dates.js')).refreshGymDates();
  });
  await expect(nav).toHaveAccessibleName('Friends, 2 new friend requests, 1 gym invitation');
  await expect(friends).toHaveAccessibleName(/2 new friend requests/);
  await expect(page.locator('[data-key=req-title]')).toHaveText('Requests 2');
  const dates = page.locator('#crew-tab-dates');
  await expect(dates).toHaveAccessibleName(/1 gym invitation/);
  await page.getByRole('button',{name:'Decline request from alex'}).click();
  await page.getByRole('dialog').getByRole('button',{name:'Decline'}).click();
  await expect(friends).toHaveAccessibleName(/1 new friend request$/);
  await page.getByRole('button',{name:'Accept request from sam'}).click();
  await expect(friends.locator('.plan-warning')).toHaveCount(0);
  await expect(nav).toHaveAccessibleName('Friends, 1 gym invitation');
  await expect(badge).toBeVisible();
  await expect(badge).toHaveText('!');
  await expect(badge).toHaveClass(/nav-attn/);
  await dates.click();
  await page.locator('[data-gd-reply="going"]').click();
  await expect(badge).toBeHidden();
  await expect(nav).toHaveAccessibleName('Friends');
});
