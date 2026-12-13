import { describe, expect, it } from 'vitest';
import { isNewer, parseRelease, releaseIsNewer, validVersion } from '../../js/domain/release.js';

describe('update version comparison', () => {
  it('orders numeric components across patch, minor, and major boundaries', () => {
    expect(isNewer('5.6.10', '5.6.9')).toBe(true);
    expect(isNewer('5.10.0', '5.9.0')).toBe(true);
    expect(isNewer('6.0.0', '5.10.0')).toBe(true);
    expect(isNewer('5.10.0', '5.10.0')).toBe(false);
  });

  it('rejects missing and malformed versions and release titles', () => {
    for (const value of [undefined, null, {}, '5.6', '5.6.0-rc.1', '5.6.0junk', '5.9007199254740992.0']) {
      expect(validVersion(value)).toBe(false);
      expect(isNewer(value, '5.6.0')).toBe(false);
    }
    expect(parseRelease({ name: 'Gym Tracker v5.6.0' })).toEqual({ version: null, build: null });
    expect(parseRelease('Gym Tracker v5.6.0-rc.1 (build 237)')).toEqual({ version: null, build: null });
  });

  it('uses the Android version code and falls back for older builds without one', () => {
    const installed = { version: '5.6.0', build: 237 };
    expect(releaseIsNewer({ version: '5.6.0', build: 238 }, installed)).toBe(true);
    expect(releaseIsNewer({ version: '5.6.0', build: 237 }, installed)).toBe(false);
    expect(releaseIsNewer({ version: '5.6.0', build: 236 }, installed)).toBe(false);
    expect(releaseIsNewer({ version: '5.6.0', build: 238 }, { ...installed, build: 240 })).toBe(false);
    expect(releaseIsNewer({ version: '5.7.0', build: null }, installed)).toBe(true);
    expect(releaseIsNewer({ version: '5.5.0', build: null }, installed)).toBe(false);
    expect(releaseIsNewer({ version: null, build: 999 }, installed)).toBe(false);
  });
});
