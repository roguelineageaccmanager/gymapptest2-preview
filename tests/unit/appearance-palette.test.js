import { expect, test } from 'vitest';
import { activePalette, keepsOutlines, paletteAppearance, PALETTES, THEME_SETS, usesClearBackgrounds, usesGlassSurfaces, withGlass } from '../../js/domain/appearance.js';
import { contrast, selectionInk } from '../../js/domain/theme.js';

test('the short picker keeps legacy colors readable and honors existing surface choices', () => {
  expect(new Set(PALETTES.map(p => p.appearance.selectedColor)).size).toBe(12);
  expect(PALETTES.map(p => p.name)).toEqual(['White','Gray','Black','Brown','Red','Orange','Lime','Green','Teal','Blue','Purple','Pink']);
  expect(usesClearBackgrounds({})).toBe(true);
  expect(usesClearBackgrounds({clearBackgrounds:false})).toBe(false);
  expect(usesGlassSurfaces({})).toBe(true);
  expect(usesGlassSurfaces({wallpaperGlass:false})).toBe(false);
  expect(usesGlassSurfaces({glassSurfaces:false,wallpaperGlass:true})).toBe(false);
  for (const {id, appearance} of THEME_SETS) {
    expect(activePalette(appearance)?.id).toBe(id.replace(/-glass$/, ''));
  }
});

test('Glass has its own tint and preserves independent visibility and glow choices', () => {
  for (const {appearance} of PALETTES) {
    const glass = paletteAppearance(appearance,true,{});
    expect(glass.clearBackgrounds).toBe(true);
    expect(glass.surfaceAlpha).toBeGreaterThan(0);
    expect(glass.surfaceAlpha).toBeLessThan(100);
    for (const enabled of [true,false]) {
      const saved = {clearBackgrounds:enabled,keepOutlines:false,starBackground:false,outlineAlpha:0,surfaceAlpha:0};
      expect(paletteAppearance(appearance,enabled,saved)).toMatchObject({...saved,glassSurfaces:enabled});
    }
    expect(paletteAppearance(appearance,true,{})).toEqual(glass);
  }
});

test('selection text keeps readable custom inks and replaces conflicting ones at render time', () => {
  expect(selectionInk('#c4f657','#10212e')).toBe('#10212e');
  for (const fill of ['#111111','#777777','#f5f5f5']) {
    expect(contrast(fill,selectionInk(fill,fill))).toBeGreaterThanOrEqual(4.5);
  }
});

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
