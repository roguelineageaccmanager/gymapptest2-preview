import { expect, test } from 'vitest';
import { activePalette, keepsOutlines, PALETTES, withGlass } from '../../js/domain/appearance.js';

test('Glass and optional display settings preserve the identity of every named palette', () => {
  for (const preset of PALETTES) {
    for (const glass of [true,false]) {
      const appearance = withGlass(preset.appearance,glass);
      expect(activePalette({
        ...appearance, keepOutlines: !appearance.keepOutlines, surfaceAlpha: 45, starBackground: true,
      })?.id).toBe(preset.id);
    }
  }
});

test('all Glass looks default to outlines and preserve an explicit Off preference', () => {
  for (const {appearance} of PALETTES) {
    expect(keepsOutlines(withGlass(appearance, true))).toBe(true);
    expect(keepsOutlines(withGlass(appearance, true, false))).toBe(false);
  }
  expect(keepsOutlines({wallpaperGlass:true})).toBe(true);
  expect(keepsOutlines({glassSurfaces:false, wallpaperGlass:true})).toBe(false);
});

test('each new named palette gets Classic outlines, including older saved copies', () => {
  for (const {appearance} of PALETTES.filter(preset => preset.isNew)) {
    const classic = withGlass(appearance, false);
    expect(keepsOutlines(classic)).toBe(true);
    expect(keepsOutlines({...classic, keepOutlines:undefined})).toBe(true);
    expect(keepsOutlines({...classic, keepOutlines:false})).toBe(false);
  }
  expect(keepsOutlines(withGlass(PALETTES.find(preset => preset.id === 'graphite').appearance, false))).toBe(false);
});
