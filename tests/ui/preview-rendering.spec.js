import { test, expect } from '@playwright/test';

test.beforeEach(async ({page,baseURL}) => {
  const local = new URL(baseURL).origin;
  expect(local).toMatch(/^http:\/\/127\.0\.0\.1:/);
  await page.route('**/*', route => new URL(route.request().url()).origin === local ? route.continue() : route.abort());
});

async function demo(page) {
  await page.goto('/index.html');
  await page.getByRole('button',{name:'Try a demo account'}).click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#page-today')).toBeVisible();
}

test('returning to Today reuses the loaded routine art but a new palette repaints it',async ({page})=>{
  await demo(page);
  const cover = page.locator('#page-today .routine-cover [data-setup-art][data-guide-source]').first();
  // The cutout canvas takes the place of the hidden source image.
  await cover.locator('..').scrollIntoViewIfNeeded();
  await expect(cover).toHaveAttribute('data-cutout','ready');
  await expect(cover.locator('..').locator('canvas.guide-cutout')).toBeVisible();
  const original = await cover.evaluateHandle(img => ({img,canvas:img.nextElementSibling}));
  await page.locator('#bottomNav [data-page=plan]').click();
  await expect(page.locator('#page-plan')).toBeVisible();
  await page.locator('#bottomNav [data-page=today]').click();
  await expect(page.locator('#page-today')).toBeVisible();
  await expect(page.locator('.swipe-preview')).toHaveCount(0);
  // Checking identity catches canvas readbacks without a machine-specific time limit.
  expect(await cover.evaluate((img,old)=>img === old.img && img.nextElementSibling === old.canvas,original)).toBe(true);
  await page.evaluate(async () => {
    const {applyTheme} = await import('/js/ui/theme.js');
    const {THEME_SETS} = await import('/js/domain/appearance.js');
    applyTheme(THEME_SETS.find(p=>p.id === 'volt').appearance);
  });
  await expect.poll(()=>cover.evaluate((img,old)=>img === old.img &&
    img.nextElementSibling?.matches('canvas.guide-cutout') && img.nextElementSibling !== old.canvas,original)).toBe(true);
  await original.dispose();
});

test('a closing tour cannot restart wallpaper motion under the next tour',async ({page})=>{
  await demo(page);
  await page.evaluate(async ()=>{
    const {openWhatsNew,dismissTutorial} = await import('/js/ui/tutorial.js');
    await openWhatsNew();
    dismissTutorial();
    await openWhatsNew();
  });
  await expect(page.locator('.coach.closing')).toHaveCount(0);
  await expect(page.locator('.coach')).toHaveCount(1);
  const motion=()=>page.evaluate(()=>getComputedStyle(document.body,'::before').animationPlayState.split(',').map(state=>state.trim()));
  expect((await motion()).every(state=>state==='paused')).toBe(true);
  await page.getByRole('button',{name:'Skip tour'}).click();
  await expect(page.locator('.coach')).toHaveCount(0);
  await expect.poll(async ()=>(await motion()).every(state=>state==='running')).toBe(true);
});

test.describe('startup fallback',()=>{
  test.use({javaScriptEnabled:false});
  test('the loading screen leaves the JavaScript notice visible',async ({page})=>{
    await page.goto('/index.html');
    await expect(page.locator('#loadingScreen')).toBeHidden();
    await expect(page.locator('noscript .noscript')).toBeVisible();
  });
});

test('a vertical swipe at the end of the Today workout list moves the page', async ({page})=>{
  await page.setViewportSize({width:320,height:690});
  await demo(page);
  const list=page.locator('#page-today .ready-list.scrolls');
  await expect(list).toBeVisible();
  await page.evaluate(()=>document.fonts.ready);
  const {x,y}=await list.evaluate(el=>{
    el.scrollTop=el.scrollHeight;
    const rect=el.getBoundingClientRect();
    return {x:Math.round(rect.left+rect.width/2),y:Math.round(rect.top+rect.height*.75)};
  });
  const session=await page.context().newCDPSession(page);
  const touch=(type,delta)=>session.send('Input.dispatchTouchEvent',{type,
    touchPoints:type==='touchEnd' ? [] : [{x,y:y-delta}],
  });
  await touch('touchStart',0);
  for (let n=1;n<=10;n++) await touch('touchMove',20*n);
  await touch('touchEnd',200);
  await expect.poll(()=>page.evaluate(()=>scrollY)).toBeGreaterThan(30);
  await expect(page.locator('#page-today')).toBeVisible();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('the beta notice also reaches a native shell without enabling it on ordinary web',async ({page})=>{
  await demo(page);
  const notice=page.locator('.beta-notice');
  await expect(notice).toBeVisible();
  // Only the renderer is under test. Change the platform signal after demo startup.
  const renderAs = native => page.evaluate(async native=>{
    const {renderToday}=await import('/js/ui/today.js');
    document.querySelector('script[src*="dev-panel.js"]')?.remove();
    window.Capacitor={isNativePlatform:()=>native};
    renderToday();
  },native);
  await renderAs(false);
  await expect(notice).toHaveCount(0);
  await renderAs(true);
  await expect(notice).toBeVisible();
  await notice.locator('[data-beta-dismiss=always]').click();
  await page.reload();
  await expect(page.locator('#page-today [data-key=week]')).toBeVisible();
  await renderAs(true);
  await expect(notice).toHaveCount(0);
});
