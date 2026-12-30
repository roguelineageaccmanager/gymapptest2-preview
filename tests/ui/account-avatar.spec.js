import {test, expect} from '@playwright/test';

test('default initials stay transparent despite legacy colors while uploaded photos are preserved', async ({page,baseURL}) => {
  const local = new URL(baseURL).origin;
  expect(local).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.route('**/*',route => new URL(route.request().url()).origin === local ? route.continue() : route.abort());
  await page.setViewportSize({width:320,height:710});
  await page.goto('/');
  await page.getByRole('button',{name:'White',exact:true}).click();
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await page.locator('.nav-btn[data-page=crew]').click();
  const mia = page.locator('.leaderboard-row[data-view-profile="demo-mia"]');
  const letter = mia.locator('.avatar-initial');
  await expect(letter).toHaveText('M');
  await expect(letter).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(letter).toHaveCSS('background-image','none');
  await expect(letter).toHaveCSS('box-shadow','none');
  await expect(mia.locator('.profile-avatar')).toHaveCSS('box-shadow','none');
  await expect(mia.locator('.presence-dot')).toBeVisible();
  await expect(page.locator('.leaderboard-row[data-self=true] .avatar-initial')).toHaveCSS('outline-style','none');
  await mia.click();
  const profile = page.locator('.member-profile-sheet .profile-identity .avatar');
  await expect(profile).toHaveText('M');
  await expect(profile.locator('svg,img')).toHaveCount(0);
  await expect(profile).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(profile).toHaveAttribute('aria-hidden','true');
  const ink = await profile.evaluate(el=>getComputedStyle(el).color);
  await profile.evaluate(el=>{
    el.style.backgroundColor = '#1f2568';
    el.style.color = '#ffffff';
  });
  await expect(profile).toHaveCSS('background-image','none');
  await expect(profile).toHaveCSS('background-color','rgba(0, 0, 0, 0)');
  await expect(profile).toHaveCSS('color',ink);

  const image = await page.evaluate(async () => {
    const {avatar,fragment} = await import('/js/core/dom.js');
    const picture = document.createElement('canvas').toDataURL('image/jpeg');
    const uploaded = fragment(avatar('Mia','lg',picture));
    const rejected = fragment(avatar(' @mia','lg','https://invalid.example/photo.jpg'));
    return [uploaded.querySelector('img')?.src === picture, !!uploaded.querySelector('.avatar-initial'),
      !!rejected.querySelector('img'),rejected.querySelector('.avatar-initial')?.textContent];
  });
  expect(image).toEqual([true,false,false,'M']);
});
