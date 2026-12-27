import { test, expect } from '@playwright/test';

for (const [width, height, theme] of [[320,568,'Midnight'],[390,844,'Volt'],[430,880,'Ultra White']]) {
  test('launcher controls and password privacy at ' + width, async ({page,baseURL},info) => {
    const origin = new URL(baseURL).origin;
    expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    await page.setViewportSize({width,height});
    await page.goto('/');
    const form = page.locator('#authForm');
    await expect(form).toBeVisible();
    const toggle = page.locator('.entry-palette');
    await expect(toggle).toHaveAttribute('aria-expanded','true');
    await expect(page.locator('[data-entry-glass]')).toBeChecked();
    await expect(page.locator('html')).toHaveAttribute('data-glass-surfaces','');
    await expect(page.locator('[data-entry-theme]')).toHaveCount(12);
    await expect(page.locator('#entrySwatches')).toHaveCSS('display','grid');
    expect(await page.locator('[data-entry-theme]').evaluateAll(tiles =>
      new Set(tiles.map(tile=>tile.offsetTop)).size)).toBe(2);
    const password = form.getByLabel('Password',{exact:true});
    await password.fill('synthetic-only');
    await form.getByRole('button',{name:'Show password'}).click();
    await expect(password).toHaveAttribute('type','text');
    await expect(password).toHaveValue('synthetic-only');
    await form.getByRole('button',{name:'Hide password'}).click();
    await expect(password).toHaveAttribute('type','password');
    await expect(password).toHaveValue('synthetic-only');
    await form.getByRole('button',{name:'Show password'}).click();
    await form.getByRole('tab',{name:'Create account'}).click();
    await expect(password).toHaveAttribute('type','password');
    await expect(password).toHaveAttribute('autocomplete','new-password');
    await expect(form.locator('[name=consent]')).not.toBeChecked();
    await expect(form.locator('.account-entry-sharing')).toContainText('Public by default');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded','true');
    const tile = page.getByRole('button',{name:theme,exact:true});
    await tile.click();
    await expect(tile).toHaveAttribute('aria-pressed','true');
    await expect(toggle).toContainText(theme);
    await page.locator('[data-entry-glass]').setChecked(width !== 320);
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded','false');
    await expect(tile).toBeInViewport({ratio:0.9});
    await form.getByRole('tab',{name:'Sign in'}).click();
    await expect(password).toHaveAttribute('autocomplete','current-password');
    await expect(form.getByRole('button',{name:'Forgot password?'})).toBeVisible();
    await expect(form.getByRole('button',{name:'Resend confirmation'})).toBeVisible();
    await expect(page.getByRole('button',{name:'Try a demo account'})).toBeVisible();
    expect(await page.evaluate(()=>document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.evaluate(()=>window.scrollTo(0,0));
    await page.screenshot({path:info.outputPath('login.png'),scale:'css',animations:'disabled'});
    await page.reload();
    await expect(toggle).toContainText(theme);
    await expect(page.locator('[data-entry-glass]')).toBeChecked({checked:width !== 320});
  });
}

test('stars drift on the launcher and in a demo and stop with reduced motion',async ({page,baseURL})=>{
  const origin=new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.route('**/*',r=>new URL(r.request().url()).origin===origin ? r.continue() : r.abort());
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.goto('/');
  await expect(page.locator('#authForm')).toBeVisible();
  await expect(page.locator('#previewEntrySky,.account-gate-intro polyline')).toHaveCount(0);
  const stars=()=>page.evaluate(()=>[
    getComputedStyle(document.body,'::before').transform,
    getComputedStyle(document.body,'::after').transform,
  ]);
  const initial=await stars();
  await expect.poll(async()=>(await stars()).every((v,i)=>v!=='none' && v!==initial[i])).toBe(true);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect.poll(stars).toEqual(['none','none']);
  await expect(page.locator('.preview-entry-mark .loading-motion')).toHaveCSS('display','none');
  await expect(page.locator('.preview-entry-mark .loading-still')).not.toHaveCSS('display','none');
  await page.emulateMedia({reducedMotion:'no-preference'});
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#page-today')).toBeVisible();
  const backdrop=()=>page.evaluate(()=>getComputedStyle(document.body,'::before').transform);
  const start=await backdrop();
  await expect.poll(backdrop).not.toEqual(start);
  await page.emulateMedia({reducedMotion:'reduce'});
  await expect.poll(backdrop).toBe('none');
});
