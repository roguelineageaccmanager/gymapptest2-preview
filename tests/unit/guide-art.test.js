import { describe, expect, it } from 'vitest';
import { existsSync } from 'node:fs';
import { CATALOG } from '../../js/domain/catalog.js';
import { exerciseId } from '../../js/domain/exercises.js';
import { gripOptions, setupGrips, showGripArtwork } from '../../js/domain/attachments.js';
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

describe('comparison batch', () => {
  it('resolves separate art for each grip, with straps independent of the handle', () => {
    const pictures = new Set();
    function collect(media, straps) {
      expect(media.images).toHaveLength(2);
      for (const url of [media.thumbnail,...media.images]) {
        expect(existsSync(new URL(url))).toBe(true);
        expect(url.includes('--straps-')).toBe(straps);
        expect(pictures.has(url)).toBe(false);
        pictures.add(url);
      }
    }
    for (const name of ['Machine Low Row','Iso-Lateral Row Machine','Chest Press Machine','Plate-Loaded Shoulder Press']) {
      const key = exerciseId(name);
      expect(showGripArtwork(name)).toBe(true);
      for (const grip of setupGrips(name)) {
        const bare = getGuideMedia('exercise',key,undefined,grip);
        expect(bare.thumbnail).toContain('--'+grip+'-t.');
        collect(bare,false);
        const wrapped = getGuideMedia('exercise',key,'none',grip,true);
        if (name.includes('Row')) collect(wrapped,true);
        else expect(wrapped).toEqual(bare);
      }
    }
    for (const [name,handle] of [['Seated Cable Row','neutralhandle'],['Single-Arm Lat Pulldown','handle']]) {
      for (const straps of [false,true]) {
        const media = getGuideMedia('exercise',exerciseId(name),handle,'wide',straps);
        expect(media.thumbnail).toContain('--'+handle+'-');
        collect(media,straps);
      }
    }
    expect(pictures.size).toBe(63);
  });
});
