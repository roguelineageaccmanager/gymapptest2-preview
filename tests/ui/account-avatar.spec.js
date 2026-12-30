import {test, expect} from '@playwright/test';

test('default jerseys follow profile initials and saved colors while uploaded photos stay intact', async ({page,baseURL}) => {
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
  await expect(mia.locator('.avatar-jersey text')).toHaveText('M');
  await mia.click();
  const profile = page.locator('.member-profile-sheet .profile-identity .avatar');
  await expect(profile.locator('.avatar-jersey text')).toHaveText('M');
  await expect(profile).toHaveAttribute('aria-hidden','true');
  await profile.evaluate(el=>{
    el.style.backgroundColor = '#1f2568';
    el.style.color = '#ffffff';
  });
  await expect(profile).toHaveCSS('background-image','none');
  await expect(profile.locator('.avatar-jersey')).toHaveCSS('background-image','none');
  await expect(profile.locator('.avatar-jersey text')).toHaveCSS('fill','rgb(255, 255, 255)');

  const image = await page.evaluate(async () => {
    const {avatar,fragment} = await import('/js/core/dom.js');
    const picture = document.createElement('canvas').toDataURL('image/jpeg');
    const uploaded = fragment(avatar('Mia','lg',picture));
    const rejected = fragment(avatar('Mia','lg','https://invalid.example/photo.jpg'));
    return [uploaded.querySelector('img')?.src === picture, !!uploaded.querySelector('svg'),
      !!rejected.querySelector('img'),rejected.querySelector('.avatar-jersey text')?.textContent];
  });
  expect(image).toEqual([true,false,false,'M']);
});
