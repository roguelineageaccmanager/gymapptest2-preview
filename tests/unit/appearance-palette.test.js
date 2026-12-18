import { expect, test } from 'vitest';
import { activePalette, PALETTES, withGlass } from '../../js/domain/appearance.js';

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
