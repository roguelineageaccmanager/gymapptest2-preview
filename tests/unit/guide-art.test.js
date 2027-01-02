import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { CATALOG } from '../../js/domain/catalog.js';
import { exerciseId } from '../../js/domain/exercises.js';
import { gripOptions, setupAttachments, loggingPositions, artworkPositions } from '../../js/domain/attachments.js';
import { getGuideMedia, guideAttachments, GUIDE_MEDIA_KEYS } from '../../js/domain/guide-media.js';
import { reviewedArt } from '../../js/domain/reviewed-art.js';

import { exerciseIcons } from '../../js/domain/exercise-icons.js';

it('matches each base icon to its exact exercise, preserving guide frames and specific setups', () => {
  const ids = new Set(CATALOG.map(entry => exerciseId(entry.name)));
  expect(exerciseIcons.size).toBe(333);
  expect(new Set(exerciseIcons.values()).size).toBe(exerciseIcons.size);
  for (const [id,stem] of exerciseIcons) {
    expect(ids.has(id),id).toBe(true);
    const media = getGuideMedia('exercise',id);
    expect(getGuideMedia('exercise',id,'none','default')).toEqual(media);
    for (const [url,role,pixels] of [[media.thumbnail,'thumb',160],[media.largeIcon,'large',480]]) {
      expect(url).toContain('/positions/icons/' + stem + '-' + role + '.webp');
      const file = readFileSync(new URL(url));
      expect(file.toString('ascii',8,16)).toBe('WEBPVP8L');
      const bits = file.readUInt32LE(21);
      expect([1+(bits & 16383),1+((bits >>> 14) & 16383),!!(bits & (1 << 28))]).toEqual([pixels,pixels,true]);
    }
    expect(media.images).toHaveLength(2);
    expect(media.images.every(url => !url.includes('/positions/icons/'))).toBe(true);
    for (const [attachment,grip] of [['liftingstraps'],[undefined,'wide']]) {
      expect(getGuideMedia('exercise',id,attachment,grip)?.thumbnail).not.toBe(media.thumbnail);
    }
  }
});

it('matches only reviewed exercise, attachment and position tuples', () => {
  const keys = new Set(), paths = new Set();
  const ids = new Set(CATALOG.map(entry => exerciseId(entry.name)));
  for (const [id,attachment,position,stem] of reviewedArt) {
    const key = JSON.stringify([id,attachment,position]);
    expect(ids.has(id), key).toBe(true);
    expect(keys.has(key), key).toBe(false);
    keys.add(key);
    if (attachment) expect(setupAttachments(id)).toContain(attachment);
    if (position) expect(loggingPositions(id,attachment)).toContain(position);
    const media = getGuideMedia('exercise',id,attachment,position);
    const files = {thumb:media.thumbnail,start:media.images[0],finish:media.images[1]};
    if (position) files.detail = media.closeup;
    for (const [role,url] of Object.entries(files)) {
      expect(url).toContain('/positions/reviewed/' + stem + '-' + role + '.webp');
      expect(paths.has(url),url).toBe(false);
      paths.add(url);
      expect(existsSync(new URL(url)),url).toBe(true);
    }
  }
  expect(keys.size).toBe(991);
  expect(paths.size).toBe(3019);
  for (const setup of [
    ['overhead press'], ['t bar row',null,'close'], ['t bar row',null,'wide'],
    ['lat pulldown','latbar'], ['lat pulldown','rope','wide'],
    ['leg press',null,'wide'], ['pendulum squat'], ['plate loaded pendulum squat'],
  ]) {
    const art = getGuideMedia('exercise',...setup);
    for (const src of [art.thumbnail, ...art.images, art.closeup].filter(Boolean)) {
      expect(src).not.toContain('/positions/reviewed/');
    }
  }
});

it('keeps new machine, one-arm grip and cardio illustrations on their exact entries', () => {
  const thumb = (...setup) => getGuideMedia('exercise', ...setup).thumbnail;
  expect(thumb('leg press')).toContain('/reviewed/agent1/leg-press-thumb.webp');
  expect(thumb('linear leg press')).toContain('/reviewed/agent1/linear-leg-press-thumb.webp');
  expect(thumb('linear leg press',undefined,'feetHigh')).toContain('linear-leg-press--feetHigh-thumb.webp');
  const row = 'single arm iso lateral row machine';
  const grips = ['closeNeutral','wideNeutral','closeOverhand','wideOverhand'];
  const pictures = grips.map(grip => getGuideMedia('exercise',row,undefined,grip));
  for (const select of [m => m.thumbnail, m => m.images[0], m => m.images[1], m => m.closeup]) {
    const files = pictures.map(select);
    expect(files.every(path => path.includes('/reviewed/agent1/'))).toBe(true);
    expect(new Set(files.map(path => readFileSync(new URL(path)).toString('base64'))).size).toBe(4);
  }
  expect(thumb(row)).not.toContain('/reviewed/');
  const sprint = getGuideMedia('exercise','curved treadmill sprint');
  expect(sprint.alt).toContain('Curved Treadmill Sprint');
  expect(sprint.thumbnail).toContain('/reviewed/agent1/curved-treadmill-sprint-thumb.webp');
  expect(sprint.representative).toBeUndefined();
});

it('keeps the standard cable illustrations separate from their exact handles', () => {
  for (const [id,attachment,stem] of [
    ['lat pulldown',undefined,'agent3-cable/lat-pulldown'],
    ['lat pulldown','vbar','agent3-cable/lat-pulldown--vbar'],
    ['seated cable row',undefined,'agent3-cable/seated-cable-row'],
    ['seated cable row','neutralhandle','agent3/seated-cable-row--neutralhandle'],
  ]) {
    const art = getGuideMedia('exercise',id,attachment);
    const frame = role => new URL('../../assets/guide/positions/reviewed/'+stem+'-'+role+'.webp',import.meta.url).href;
    expect(art.thumbnail).toBe(frame('thumb'));
    expect(art.images).toEqual([frame('start'),frame('finish')]);
  }
});

it('retains the original media for cable setups awaiting grip or hardware confirmation', () => {
  for (const [id,attachment,stem] of [
    ['close grip front lat pulldown',undefined,'figures/close-grip-front-lat-pulldown'],
    ['elevated cable rows',undefined,'figures/elevated-cable-rows'],
    ['elevated cable rows','bar','held/elevated-cable-rows--bar'],
    ['elevated cable rows','neutralhandle','held/elevated-cable-rows--neutralhandle'],
    ['wide grip pulldown behind the neck','ergowideover','held/wide-grip-pulldown-behind-the-neck--ergowideover'],
    ['cable rear delt row','bar','held/cable-rear-delt-row--bar'],
    ['low pulley row to neck','bar','held/low-pulley-row-to-neck--bar'],
  ]) {
    const art = getGuideMedia('exercise',id,attachment);
    const frame = suffix => new URL('../../assets/guide/'+stem+'-'+suffix+'.webp',import.meta.url).href;
    expect(art.thumbnail).toBe(frame('t'));
    expect(art.images).toEqual([frame(1),frame(2)]);
  }
});

describe('transparent exercise library', () => {
  it('uses distinct hand or foot close-ups and both poses for selectable and retired positions', () => {
    let count = 0;
    for (const {name,unilateral} of CATALOG) {
      for (const attachment of [undefined,...setupAttachments(name,unilateral).slice(1)]) {
        const options = artworkPositions(name,attachment,unilateral);
        const frames = options.map(option => {
          const art = getGuideMedia('exercise',exerciseId(name),attachment,option);
          expect(art.images).toHaveLength(2);
          count++;
          return [art.closeup,art.thumbnail,...art.images].map(url => readFileSync(new URL(url)).toString('base64'));
        });
        for (const [i,row] of frames.entries()) {
          expect(row[2] !== row[3],name).toBe(true);
          for (const other of frames.slice(0,i)) {
            expect(row.every((data,j) => data !== other[j]),name).toBe(true);
          }
        }
      }
    }
    expect(count).toBeGreaterThanOrEqual(93);
  });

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
        const exact = reviewedArt.find(([id, attachment, position]) => id === key && !attachment && position === grip);
        if (exact) {
          expect(art.thumbnail).toContain('/positions/reviewed/' + exact[3] + '-thumb.webp');
        } else {
          expect(art.thumbnail).toContain('/grips/');
        }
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
