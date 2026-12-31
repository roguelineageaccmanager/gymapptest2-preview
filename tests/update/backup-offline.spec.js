import {readFile} from 'node:fs/promises';
import {test, expect} from '@playwright/test';
import {build, server, version, workerReady} from './fixture.js';
import {BACKUP_KEYS, parseBackup} from '../../js/domain/backup.js';

test('installed Preview reviews a legacy backup offline and saves the original without applying changes', async ({page, context}) => {
  const site = await server(build('backup'));
  try {
    await page.goto(site.url);
    await workerReady(page);
    await page.locator('#previewEntryDemo').click();
    await page.locator('[data-create-demo=lab]').click();
    await expect(page.locator('#bottomNav')).toBeVisible();
    await context.setOffline(true);
    await page.reload();
    await page.locator('#page-today [data-open-settings]').click();
    await page.locator('[data-settings-section=backup]').click();
    const restore = page.locator('[data-restore]');
    await expect(restore).toBeVisible();

    // Catch even temporary changes and attempts to write the same values.
    const original = await page.evaluate(async keys => {
      const {previewStorage} = await import('./js/core/store.js');
      window.backupWrites = [];
      for (const method of ['setItem', 'removeItem', 'clear']) {
        const run = Storage.prototype[method];
        Storage.prototype[method] = function(...args) {
          window.backupWrites.push([method, args[0]]);
          return run.apply(this, args);
        };
      }
      return Object.fromEntries(keys.map(key => [key, previewStorage.getItem(key)]).filter(([, value]) => value != null));
    }, BACKUP_KEYS);
    expect(Object.keys(JSON.parse(original.gymLogs)).length).toBeGreaterThan(0);
    const requests = [], downloads = [];
    context.on('request', request => {
      if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method())) requests.push(request.method());
    });
    page.on('download', file => downloads.push(file));

    await restore.click();
    await page.locator('textarea[name=paste]').fill(JSON.stringify({
      gymLogs: '{}', gymCustomWorkouts: JSON.stringify({'Offline sample': [{name: 'Bench Press', sets: 2}]}),
    }));
    await page.locator('[data-preview-backup]').click();
    const review = page.locator('[data-backup-review]');
    await expect(review).toBeVisible();
    expect(downloads).toHaveLength(0);

    const nextDownload = page.waitForEvent('download');
    await page.locator('[data-safety-backup]').click();
    const download = await nextDownload;
    const text = await readFile(await download.path(), 'utf8');
    expect(JSON.parse(text)).toMatchObject({app: 'tracker', version, data: original});
    expect(parseBackup(text)).toEqual(original);
    await page.locator('[data-backup-cancel]').click();
    await expect(review).toBeHidden();
    await expect(restore).toBeVisible();
    expect(downloads).toHaveLength(1);
    expect(requests).toEqual([]);
    expect(await page.evaluate(() => window.backupWrites)).toEqual([]);
  } finally {
    await context.setOffline(false);
    await site.close();
  }
});
