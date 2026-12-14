import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { CATALOG } from '../../js/domain/catalog.js';
import { exerciseId } from '../../js/domain/exercises.js';
import { gripOptions } from '../../js/domain/attachments.js';
import { getGuideMedia, guideAttachments, GUIDE_MEDIA_KEYS } from '../../js/domain/guide-media.js';

describe('transparent exercise library', () => {
  it('resolves both positions, the thumbnail and every supported grip and attachment', () => {
    const paths = new Set();
    function check(art) {
      if (!art || art.images.length !== 2) throw Error('Missing pose pair ' + art?.alt);
      for (const url of [art.thumbnail, ...art.images]) paths.add(url);
    }
    let grips = 0;
    for (const {name} of CATALOG) {
      const key = exerciseId(name);
      check(getGuideMedia('exercise',key));
      for (const id of guideAttachments(key)) check(getGuideMedia('exercise',key,id));
      for (const grip of gripOptions(name).slice(1)) {
        const art = getGuideMedia('exercise',key,undefined,grip);
        expect(art.thumbnail).toContain('/grips/');
        check(art);
        grips++;
      }
    }
    expect(grips).toBeGreaterThanOrEqual(80);
    for (const {kind,key} of GUIDE_MEDIA_KEYS) {
      const {images,thumbnail} = getGuideMedia(kind,key);
      for (const url of [thumbnail,...images]) paths.add(url);
    }
    expect([...paths].filter(url=>!existsSync(new URL(url)))).toEqual([]);
  });
});
