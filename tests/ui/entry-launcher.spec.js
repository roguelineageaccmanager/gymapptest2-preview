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
    const toggle = page.locator('.entry-palette');
    await toggle.click();
    await expect(toggle).toHaveAttribute('aria-expanded','true');
    const tile = page.getByRole('button',{name:theme,exact:true});
    await tile.click();
    await expect(tile).toHaveAttribute('aria-pressed','true');
    await expect(toggle).toContainText(theme);
    if (width !== 320) await page.locator('[data-entry-glass]').check();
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
  });
}
