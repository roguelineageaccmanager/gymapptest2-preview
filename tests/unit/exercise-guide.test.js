import { expect, test } from 'vitest';
import { CATALOG } from '../../js/domain/catalog.js';
import { exerciseId } from '../../js/domain/exercises.js';
import {
  getExerciseGuide, guideCatalogueImages, guideCatalogEntry, guideInstructionSource,
  guideVariantDetail, isSelectableGuideExercise,
} from '../../js/domain/exercise-guide-data.js';
import { acceptsGuideAttachment, guideAttachmentQuery, searchExerciseGuide } from '../../js/domain/exercise-guide-search.js';
import { searchMovements } from '../../js/domain/movement-groups.js';

test('all built-in catalogue IDs resolve and custom exercises stay outside the catalogue', () => {
  const ids = [...new Set(CATALOG.map(entry => exerciseId(entry.name)))];
  expect(ids.length).toBeGreaterThan(1000);
  for (const id of ids) {
    const guide = getExerciseGuide(id);
    expect(guide).toMatchObject({ id, mediaKey:id, name:expect.any(String) });
    expect(exerciseId(guide.name)).toBe(id);
    expect(guide.variantIds.every(other => other !== id && guideCatalogEntry(other))).toBe(true);
    for (const field of ['aliases','primaryMuscles','secondaryMuscles','equipmentIds','attachmentIds','steps','commonMistakes','variantIds']) {
      expect(Array.isArray(guide[field])).toBe(true);
      if (field !== 'steps') expect(new Set(guide[field]).size).toBe(guide[field].length);
    }
  }
  expect(getExerciseGuide('A Synthetic Custom Exercise')).toBeNull();
  expect(getExerciseGuide('')).toBeNull();
});

test('legacy aliases resolve to the canonical record without conflating different press angles', () => {
  expect(getExerciseGuide('Shoulder Press Machine')).toBe(getExerciseGuide('Machine Shoulder Press'));
  expect(getExerciseGuide('Hip Abduction Machine').name).toBe('Hip Abduction');
  expect(getExerciseGuide('Flat Dumbbell Bench Press')).toMatchObject({
    primaryMuscles:['chest'], equipmentIds:['dumbbell'],
    variantIds:expect.arrayContaining(['incline dumbbell press','decline dumbbell press','chest press machine','plate loaded chest press']),
  });
  expect(guideVariantDetail('Incline Dumbbell Press')).toMatch(/Dumbbell · Incline/);
  expect(getExerciseGuide('Pec Deck').variantIds).not.toContain('reverse pec deck');
});

test('source-reviewed instructions retain provenance and mismatched photos stay out', () => {
  const press = getExerciseGuide('Leg Press'), split = getExerciseGuide('Bulgarian Split Squat');
  expect(press.commonMistakes).toContain('Locking the knees at the end of the press.');
  expect(guideInstructionSource(press.id)).toMatch(/acefitness\.org\/.*seated-leg-press/);
  expect(guideCatalogueImages(press.id)).toEqual([]);
  expect(guideCatalogueImages('plate loaded leg press')).not.toBe(guideCatalogueImages(press.id));
  expect(split.steps).toHaveLength(2);
  expect(guideInstructionSource(split.id)).toMatch(/nasm\.org\/.*bulgarian-split-squat/);
  expect(guideCatalogueImages('plank')).toHaveLength(2);
  expect(guideCatalogueImages('single arm chest press machine')).toEqual([]);
});

test('unverified information is omitted while known attachment and side information is retained', () => {
  expect(getExerciseGuide('Pendulum Squat').steps).toEqual([]);
  expect(getExerciseGuide('Plank').commonMistakes).toEqual([]);
  expect(getExerciseGuide('Rope Triceps Pushdown').attachmentIds).toContain('rope');
  expect(guideVariantDetail('Single-Arm Chest Press Machine')).toContain('One side at a time');
});

test.each([
  ['Chest machine','chest press machine'],
  ['Butterfly','pec deck'],
  ['Back machine','lat pulldown'],
  ['Cable push down','triceps pushdown'],
  ['Rope triceps','rope triceps pushdown'],
  ['Dumbbell press','flat dumbbell bench press'],
  ['Leg machine','leg press'],
  ['Plate loaded chest press','plate loaded chest press'],
  ['Shoulder machine','machine shoulder press'],
  ['DuMBel bench pres','flat dumbbell bench press'],
  ['PREACHER-CURL','preacher curl'],
])('ranks %s with %s first', (query, first) => {
  expect(searchExerciseGuide(query)[0]).toBe(first);
});

test('attachment-only search returns compatible concrete exercises and unknown words yield nothing', () => {
  expect(guideAttachmentQuery('single handle')).toEqual({id:'handle',rest:''});
  const ids = searchExerciseGuide('Single handle');
  expect(ids.length).toBeGreaterThan(0);
  expect(ids.every(id => acceptsGuideAttachment(guideCatalogEntry(id),'handle'))).toBe(true);
  expect(searchExerciseGuide('zzzx no exercise')).toEqual([]);
});

test('search respects equipment and live availability even with a cached query', () => {
  const query = 'Chest machine';
  expect(searchExerciseGuide(query,{equipment:'plate-loaded machine'})).toEqual(['plate loaded chest press']);
  expect(searchExerciseGuide(query,{equipment:'dumbbell'})).toEqual([]);
  expect(searchExerciseGuide(query,{group:'Conditioning'})).toEqual([]);
  expect(searchExerciseGuide(query)[0]).toBe('chest press machine');
  expect(searchExerciseGuide(query,{allowed:entry=>entry.equipment === 'machine' && entry.name !== 'Chest Press Machine'})[0]).toBe('pec deck');
  expect(searchExerciseGuide('Smith Machine Leg Press')).not.toContain('smith machine leg press');
  expect(isSelectableGuideExercise(guideCatalogEntry('Dumbbell External Rotation'))).toBe(false);
  expect(guideCatalogEntry('Dumbbell External Rotation')).toBeDefined();
});

test('picker grouping preserves exact versions and consumes the new ranked results', () => {
  const query = 'flat dumbbell bench press';
  const ranked = searchExerciseGuide(query).map(guideCatalogEntry);
  const hits = searchMovements(query,'All','All equipment',isSelectableGuideExercise,ranked);
  expect(hits[0]).toMatchObject({name:'Flat Dumbbell Bench Press',exact:true});
  expect(hits[0].movement.variants.map(item=>item.name)).toEqual(['Flat Dumbbell Bench Press']);
});
