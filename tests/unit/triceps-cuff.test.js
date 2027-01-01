import { expect, test } from 'vitest';
import { attachmentLabel, needsSetup, setupAttachments } from '../../js/domain/attachments.js';
import { getExerciseGuide, guideCatalogEntry } from '../../js/domain/exercise-guide-data.js';
import { guideAttachmentQuery, searchExerciseGuide } from '../../js/domain/exercise-guide-search.js';
import { exerciseLoad } from '../../js/domain/exercise-loads.js';
import { getGuideMedia } from '../../js/domain/guide-media.js';
import { sanitizeLogs } from '../../js/domain/logs.js';
import { sanitizeExercise } from '../../js/domain/plan.js';
import { movement, rankSetupKey } from '../../js/domain/ranks.js';
import { comparableRows } from '../../js/domain/set-setup.js';

const pushdown = 'Single-Arm Tricep Pushdowns';
const overhead = 'Single-Arm Overhead Cable Extension';
const crossBody = 'Cross-Body Single-Arm Cable Triceps Pushdown';

test('cuff searches return single-arm triceps setups and keep ankle cuffs distinct', () => {
  for (const [query,name] of [
    ['cuff pushdown',pushdown], ['triceps pressdown with a cuff',pushdown],
    ['cross body cuff pushdown',crossBody], ['overhead triceps extension with wrist cuff',overhead],
  ]) {
    expect(guideAttachmentQuery(query)?.id).toBe('cuff');
    expect(guideCatalogEntry(searchExerciseGuide(query)[0])?.name,query).toBe(name);
  }
  expect(searchExerciseGuide('tricept extencion with a cuff')[0]).toBe(getExerciseGuide(overhead).id);
  expect(guideAttachmentQuery('ankle cuff')).toEqual({id:'ankle', rest:''});
});

test('a cuff keeps its own guide, cable load, benchmark and left/right history', () => {
  for (const name of [pushdown,overhead,crossBody]) {
    const guide = getExerciseGuide(name);
    expect(guide.attachmentIds).toContain('cuff');
    expect(guide.steps.join(' ')).toMatch(/wrist cuff/i);
    const art = getGuideMedia('exercise',guide.id,'cuff');
    expect(art.images).toHaveLength(2);
    for (const url of [art.thumbnail,...art.images]) expect(url).toContain('--cuff-');
    const exercise = sanitizeExercise({name,sets:2,unilateral:true,attachment:'cuff'});
    const handle = {...exercise,attachment:'handle'};
    expect(attachmentLabel(exercise)).toBe('Wrist cuff');
    expect(needsSetup(exercise)).toBe(false);
    expect(exerciseLoad(exercise)).toMatchObject({kind:'cable',convention:'stack-per-side',canWarmup:true});
    expect(exerciseLoad(exercise).key).not.toBe(exerciseLoad(handle).key);
    expect(rankSetupKey(exercise)).not.toBe(rankSetupKey(handle));
    expect(movement(name,{},true,exercise).setupAdjustment).toBeUndefined();
    const sets = ['L','R'].map((side,i)=>({w:10+i,r:8,done:true,setup:{side,unilateral:true,attachment:'cuff'}}));
    const logs = sanitizeLogs({'2026-03-01':[{day:'Arms',exercises:[{...exercise,sets}]}]});
    expect(comparableRows(logs,exercise).map(row=>row.w)).toEqual(['10','11']);
    expect(comparableRows(logs,handle)).toEqual([]);
  }
});

test('older side flags allow wrist cuffs without offering one to a bilateral press', () => {
  for (const name of ['Triceps Pushdown','Cable Overhead Triceps Extension']) {
    expect(setupAttachments(name,false)).not.toContain('cuff');
    expect(needsSetup({name,unilateral:true,attachment:'cuff'})).toBe(false);
    expect(needsSetup({name,unilateral:false,attachment:'rope'})).toBe(false);
  }
});
