import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_VERSION } from '../../js/version.js';

describe('preview update artifacts', () => {
  it('uses the preview environment and keeps its metadata current', () => {
    const manifest = JSON.parse(readFileSync('Version', 'utf8'));
    expect(manifest).toMatchObject({ version: APP_VERSION, environment: 'preview' });
    expect(manifest.build).toMatch(/^[a-f0-9]{16}$/);
    expect(() => execFileSync(process.execPath, ['tools/sw-hash.mjs', '--check'], { stdio: 'pipe' })).not.toThrow();
  });

  it('includes the app modules and wrapper in the offline shell', () => {
    const worker = readFileSync('sw.js', 'utf8');
    const cached = [...worker.matchAll(/^ {2}'([^']+)',$/gm)].map(([, path]) => path);
    for (const path of cached) expect(existsSync(path), path).toBe(true);
    const modules = readdirSync('js', { recursive: true }).filter(path => path.endsWith('.js'));
    for (const module of modules) {
      const path = 'js/' + module.replace(/\\/g, '/');
      expect(cached, path).toContain(path);
    }
    expect(cached).toEqual(expect.arrayContaining(['index.html', 'phone.html', 'dev-panel.js']));
    expect(cached).not.toContain('Version');
  });
});
