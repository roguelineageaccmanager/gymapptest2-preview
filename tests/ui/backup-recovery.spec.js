import {test, expect} from '@playwright/test';
import {readFile} from 'node:fs/promises';
import {makeBackup, readWorkoutBackup} from '../../js/domain/backup.js';

const day = '2026-03-19';
const sample = {
  gymLogs:{[day]:[{id:'test-session',day:'Upper',exercises:[]}]},
  gymCustomWorkouts:{Upper:[{name:'Bench Press',sets:3}]},gymPlanSchedule:{0:'Upper',4:'Upper'},
  bodyWeightLogs:[{date:day,weight:73}],gymSettings:{restTimers:false,weightUnit:'kg'},
};
const current = (values = sample) => makeBackup(key => key in values ? JSON.stringify(values[key]) : null, '5.5.2');
const legacy = JSON.stringify({gymLogs:sample.gymLogs,bodyWeightLogs:sample.bodyWeightLogs});
const restore = page => page.locator('#page-settings [data-restore]');
const review = page => page.locator('[data-backup-review]');
const next = page => page.locator('[data-backup-continue]');
const confirm = page => page.locator('.confirmation-sheet [data-sheet-action="1"]');
const cancel = page => page.locator('[data-backup-cancel]');
const records = page => page.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('gymTrackerDemo'))));

async function open({page,baseURL}, width = 390) {
  const origin = new URL(baseURL).origin;
  expect(origin).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
  await page.route('**/*', route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  await page.routeWebSocket(/.*/, ws => ws.close());
  page.on('pageerror', err => { throw err; });
  await page.setViewportSize({width,height:width===320 ? 660 : 820});
  await page.emulateMedia({reducedMotion:width===320?'reduce':'no-preference'});
  await page.goto('/');
  await page.locator('#previewEntryDemo').click();
  await page.locator('[data-create-demo=lab]').click();
  await expect(page.locator('#bottomNav')).toBeVisible();
  await page.evaluate(async w => {
    const {state} = await import('/js/state.js');
    const {THEME_SETS} = await import('/js/domain/appearance.js');
    const {applyTheme} = await import('/js/ui/theme.js');
    const preset = {320:'ultra-white-glass',390:'graphite',430:'volt'}[w];
    Object.assign(state.settings, THEME_SETS.find(p => p.id===preset).appearance, {
      language:w===320?'de':'en', glassSurfaces:w!==390, clearBackgrounds:w!==390, keepOutlines:w===320,
    });
    applyTheme();
  },width);
  await page.locator('#page-today [data-open-settings]').click();
  await page.locator('[data-settings-section=backup]').click();
  await expect(restore(page)).toBeVisible();
}

async function paste(page,text=current()) {
  await restore(page).click();
  await page.locator('textarea[name=paste]').fill(text);
  await page.locator('[data-preview-backup]').click();
  await expect(review(page)).toBeVisible();
}

async function setLocal(page,key,value) {
  await page.evaluate(async ({key,value}) => {
    const {previewStorage} = await import('/js/core/store.js');
    previewStorage.setItem(key,JSON.stringify(value));
  },{key,value});
}

async function assertFits(page) {
  await page.evaluate(() => document.fonts.ready);
  expect(await page.locator('#page-settings, .sheet-body, .sheet-head, .sheet-actions, [data-backup-review] summary').evaluateAll(nodes =>
    nodes.filter(el => el.scrollWidth > el.clientWidth+1).map(el => el.className))).toEqual([]);
}

for (const width of [320,390,430]) test('read-only comparison, keyboard and focus at '+width, async ({page,baseURL}) => {
  await open({page,baseURL},width);
  await assertFits(page);
  const local = await records(page);
  const requests = [];
  page.on('request',req => { if (!['GET','OPTIONS','HEAD'].includes(req.method())) requests.push(req.method()); });
  await page.evaluate(() => {
    window.backupWrites = [];
    for (const method of ['setItem','removeItem','clear']) {
      const orig = Storage.prototype[method];
      Storage.prototype[method] = function(...args) {
        window.backupWrites.push([method,args[0]]);
        return orig.apply(this,args);
      };
    }
  });
  const name = '<img src=x onerror=alert(1)> '+'A'.repeat(115);
  await restore(page).focus();
  await page.keyboard.press('Enter');
  const preview = page.locator('[data-preview-backup]');
  await expect(preview).toHaveAccessibleName(width===320?'Vorschau':'Preview');
  await expect(preview.locator('svg[aria-hidden=true]')).toBeVisible();
  await page.locator('#restoreFile').setInputFiles({
    name:'workout.json',mimeType:'application/json',
    buffer:Buffer.from(current({...sample,gymCustomWorkouts:{...sample.gymCustomWorkouts,[name]:[]}})),
  });
  await expect(review(page)).toBeVisible();
  await expect(page.locator('.backup-review .sheet-sub')).toContainText('5.5.2');
  await expect(review(page).locator('summary')).toHaveCount(5);
  await expect(review(page).locator('.backup-dates')).toContainText('2026');
  const group = review(page).locator('[data-backup-group="routines"]');
  await group.locator('summary').focus();
  await page.keyboard.press('Space');
  await expect(group).toHaveAttribute('open','');
  await expect(group).toContainText(name);
  await expect(group.locator('.backup-changes > b > svg[aria-hidden=true]').first()).toBeVisible();
  await expect(group.locator('img')).toHaveCount(0);
  await assertFits(page);
  await group.locator('summary').click();
  const weights = review(page).locator('[data-backup-group="weights"]');
  await weights.locator('summary').click();
  await weights.locator('[data-more-changes]').click();
  await expect(weights.locator('[data-more-changes]')).toHaveCount(0);
  await expect(weights.locator('li:focus')).toHaveCount(1);
  await next(page).focus();
  await page.keyboard.press('Tab');
  await expect(cancel(page)).toBeFocused();
  await next(page).click();
  await expect(confirm(page)).toBeVisible();
  await expect(confirm(page)).toHaveAccessibleName(width===320?'Ersetzen':'Restore');
  await expect(confirm(page).locator('svg[aria-hidden=true]')).toBeVisible();
  await page.locator('.confirmation-sheet [data-sheet-action="0"]').click();
  await expect(next(page)).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(review(page)).toBeHidden();
  await expect(restore(page)).toBeFocused();
  expect(await page.evaluate(() => window.backupWrites)).toEqual([]);
  expect(await records(page)).toEqual(local);
  expect(requests).toEqual([]);
});

test('Save file and Copy round-trip, bad files cannot advance, Food backup stays separate', async ({page,baseURL}) => {
  await open({page,baseURL});
  const local = await records(page);
  const file = page.waitForEvent('download');
  await page.locator('[data-backup-file]').click();
  const saved = readWorkoutBackup(await readFile(await (await file).path(), 'utf8'));
  await page.evaluate(() => Object.defineProperty(navigator,'clipboard',{value:{writeText:async text => {window.copiedBackup=text;}}}));
  await page.locator('[data-backup-copy]').click();
  const text = await page.evaluate(() => window.copiedBackup);
  expect(readWorkoutBackup(text).data).toEqual(saved.data);
  await paste(page,text);
  await expect(review(page).getByText('No changes')).toHaveCount(5);
  await cancel(page).click();
  await restore(page).click();
  const source = page.locator('.backup-source:not([inert])');
  for (const bad of ['{','{"app":"tracker","data":[]}','{"gymLogs":{"no":3}}','{"gymLogs":{},"gymSettings":false}',
    '{"version":2,"owner":"dietDiary:guest","entries":[]}']) {
    await source.locator('textarea').fill(bad);
    await source.locator('[data-preview-backup]').click();
    await expect(source.locator('.form-status')).not.toBeEmpty();
    await expect(review(page)).toHaveCount(0);
  }
  await expect(source.locator('.form-status')).toContainText('food backup');
  await source.locator('[data-open-food-backup]').click();
  await expect(page.locator('[data-key=food-backup] summary')).toBeFocused();
  await expect(page.locator('[data-key=food-backup] [data-diet-import]')).toBeAttached();
  expect(await records(page)).toEqual(local);
});

test('a late file read cannot open a canceled review or cross accounts',async ({page,baseURL}) => {
  await open({page,baseURL});
  const original = await records(page);
  await page.evaluate(() => {
    File.prototype.text = () => new Promise(resolve => { window.completeRead=resolve; });
  });
  for (const switched of [false,true]) {
    await restore(page).click();
    await page.locator('#restoreFile').setInputFiles({name:'saved.json',mimeType:'application/json',buffer:Buffer.from(legacy)});
    await expect(page.locator('[data-preview-backup]')).toBeDisabled();
    if (!switched) await page.keyboard.press('Escape');
    await page.evaluate(async ({input,switched}) => {
      if (switched) {
        const {account} = await import('/js/cloud/sync.js');
        account.user={id:'synthetic-other'};
      }
      window.completeRead(input);
    },{input:legacy,switched});
    if (switched) await expect(page.locator('.backup-source .form-status')).toContainText('changed');
    else await expect(restore(page)).toBeFocused();
    await expect(review(page)).toHaveCount(0);
  }
  expect(await records(page)).toEqual(original);
});

test('a previously mismatched account cannot replace another local copy', async ({page,baseURL}) => {
  await open({page,baseURL});
  await setLocal(page,'gymAccountPreferences',{owner:'synthetic-other',accounts:{}});
  await page.evaluate(async () => {
    const {account} = await import('/js/cloud/sync.js');
    account.user={id:'synthetic-current'};
    account.ready=true;
  });
  const original = await records(page);
  await restore(page).click();
  await page.locator('textarea[name=paste]').fill(legacy);
  await page.locator('[data-preview-backup]').click();
  await expect(page.locator('.backup-source .form-status')).toContainText('changed');
  await expect(review(page)).toHaveCount(0);
  expect(await records(page)).toEqual(original);
});

test('a running workout can be inspected but never replaced and its draft survives',async ({page,baseURL}) => {
  await open({page,baseURL});
  const running = {day:'Upper', date:day, key:'new:test', startedAt:Date.now()};
  await setLocal(page,'gymDrafts',{test:{...running,ex:{Press:[{w:'20',r:'10'}]}}});
  await setLocal(page,'gymActive',running);
  const local = await records(page);
  await paste(page,legacy);
  await expect(next(page)).toBeDisabled();
  await expect(review(page)).toContainText('Finish or safely exit');
  await cancel(page).click();
  expect(await records(page)).toEqual(local);
});

for (const change of ['workout started','account changed','local edit']) test('rejects stale confirmation after '+change,async ({page,baseURL}) => {
  await open({page,baseURL});
  if (change==='account changed') await page.evaluate(async () => {
    const {account} = await import('/js/cloud/sync.js');
    account.user={id:'synthetic-first'};
    account.ready=true;
  });
  await paste(page,legacy);
  if (change==='account changed') await expect(review(page)).toContainText('replace your synced plan');
  await next(page).click();
  await expect(confirm(page)).toBeVisible();
  if (change==='account changed') {
    await expect(page.locator('.confirmation-sheet')).toContainText('next sync');
    await page.evaluate(async () => {
      const {account} = await import('/js/cloud/sync.js');
      account.user={id:'synthetic-second'};
    });
  } else if (change==='local edit') await setLocal(page,'gymSettings',{language:'de'});
  else await setLocal(page,'gymActive',{day:'Legs',date:day,startedAt:Date.now()});
  const local = await records(page);
  await confirm(page).click();
  await expect(page.getByText(change==='workout started' ? /Finish or safely exit/ : /local data changed/).first()).toBeVisible();
  expect(await records(page)).toEqual(local);
});

test('a quota failure mid-restore restores the previous local snapshot',async ({page,baseURL}) => {
  await open({page,baseURL});
  // A larger replacement consumes the space freed by a smaller one. The
  // rollback must shrink the enlarged entry before it can restore the first.
  await setLocal(page,'gymLegacyStats',{source:'x'.repeat(50000)});
  const local = await records(page);
  const stats = Object.keys(local).find(k => k.endsWith(':gymLegacyStats'));
  const logged = Object.keys(local).find(k => k.endsWith(':gymLogs'));
  const budget = local[stats].length+local[logged].length;
  await paste(page,current({...sample,gymLegacyStats:{source:'x'.repeat(budget-250)}}));
  await next(page).click();
  await page.evaluate(({stats,logged,budget}) => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function(k,v) {
      const other = k===stats ? logged : stats;
      if (([logged,stats].includes(k) && v.length+(this.getItem(other)?.length || 0)>budget) ||
          (k.endsWith(':gymSyncState') && (this.getItem(stats)?.length || 0)>50050)) {
        throw new DOMException('Full','QuotaExceededError');
      }
      return orig.call(this,k,v);
    };
  },{stats,logged,budget});
  await confirm(page).click();
  await expect(page.locator('#toast .toast-message')).toContainText('Could not restore');
  expect(await records(page)).toEqual(local);
});

for (const format of ['legacy','current']) test('explicit '+format+' restore keeps food, saved drafts and sync recovery safeguards after reload',async ({page,baseURL}) => {
  await open({page,baseURL});
  const draft = {day:'Upper',date:day,key:'new:unsent',active:Date.now(),ex:{Press:[{w:'21',r:'9'}]}};
  await setLocal(page,'gymDrafts',{draft});
  await setLocal(page,'dietDiary:guest:water',[{date:day,id:'food',ml:200}]);
  const payload = format==='legacy' ? legacy : current({...sample,gymDeletedWorkouts:['Upper'],gymDeletedSessions:['test-session'],gymDeletedLogDates:{[day]:1}});
  await paste(page,payload);
  if (format==='legacy') await expect(page.locator('.backup-review .sheet-sub')).toContainText('Older format');
  await next(page).click();
  const reload = page.waitForEvent('framenavigated',frame => frame===page.mainFrame());
  await confirm(page).click();
  await reload;
  await expect(page.locator('#page-today')).toBeVisible();
  const actual = await page.evaluate(async () => {
    const {read,KEYS} = await import('/js/core/store.js');
    const {state} = await import('/js/state.js');
    return {days:Object.keys(state.logs), workouts:Object.keys(state.workouts),schedule:state.schedule,settings:state.settings,
      weights:state.weights, drafts:read(KEYS.drafts,{}), water:read('dietDiary:guest:water',[]),
      planCopy:read(KEYS.planSafety,null)?.copies[0]?.reason, sync:state.sync, deleted:state.deletedSessions,
      deletedDates:state.deletedDates, removed:read(KEYS.deletedWorkouts,[])};
  });
  expect(actual).toMatchObject({
    days:[day],weights:sample.bodyWeightLogs,drafts:{draft},water:[{date:day,id:'food',ml:200}],
    workouts:format==='legacy'?[]:['Upper'],planCopy:'Before backup restore',
    sync:{untrusted:{plan:true,data:true},restoredSessions:['test-session'],dirtyWeightDates:[day]},
    deleted:[],deletedDates:{},removed:[],
  });
  if(format==='current') {
    expect(actual.schedule).toMatchObject(sample.gymPlanSchedule);
    expect(actual.settings).toMatchObject(sample.gymSettings);
  }
});
