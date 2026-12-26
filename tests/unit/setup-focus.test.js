import { expect, test } from 'vitest';
import { CATALOG } from '../../js/domain/catalog.js';
import { setupAttachments, loggingPositions } from '../../js/domain/attachments.js';
import { setupFocus, suggestedSetup } from '../../js/ui/setup-focus.js';

test('every configured position and attachment has a named focus and cue', () => {
  for (const {name,unilateral} of CATALOG) {
    const hardware = setupAttachments(name,unilateral).filter(id => id !== 'none');
    for (const attachment of [undefined,...hardware]) {
      const positions = loggingPositions(name,attachment,unilateral);
      if (!hardware.length && !positions.length) continue;
      for (const grip of [undefined,...positions]) {
        const focus = setupFocus({name,unilateral,attachment,grip});
        expect(focus?.title,name).toBeTruthy();
        expect(focus.cue,name).toBeTruthy();
        expect(focus.main.length,name).toBeGreaterThan(0);
        expect(focus.assist.some(id => focus.main.includes(id))).toBe(false);
        if (grip) expect(focus.pick).toBe(grip);
        else if (!positions.length && attachment) expect(focus.pick).toBe(attachment);
      }
    }
  }
});

test('preview suggestions do not write a grip and only compatible choices affect the map', () => {
  const row = {name:'Seated Cable Row'};
  expect(setupFocus(row)).toMatchObject({suggested:true,pick:'neutralhandle',main:['lats']});
  expect(row).toEqual({name:'Seated Cable Row'});
  expect(setupFocus({...row,attachment:'widehandle',grip:'underhand'})).toMatchObject({pick:'widehandle',main:['midback','traps']});
  const lat = {name:'Lat Pulldown',attachment:'latbar'};
  expect(setupFocus({...lat,grip:'wide'}).main).toEqual(setupFocus({...lat,grip:'overhand'}).main);
  expect(setupFocus({name:'Leg Press',grip:'feetHigh'}).main).toContain('hips');
});

test('suggested controls match available hardware and retain compatible picks', () => {
  for (const {name,unilateral} of CATALOG) {
    const hardware = setupAttachments(name,unilateral).filter(id => id !== 'none');
    for (const attachment of [undefined,...hardware]) {
      const draft = suggestedSetup({name,unilateral,attachment});
      if (attachment) expect(draft.attachment,name).toBe(attachment);
      if (hardware.length) expect(hardware,name).toContain(draft.attachment);
      const positions = loggingPositions(name,draft.attachment,unilateral);
      if (positions.length) expect(positions,name).toContain(draft.grip);
      else expect(draft.grip,name).toBeUndefined();
      for (const grip of positions) expect(suggestedSetup({name,unilateral,...draft,grip}).grip).toBe(grip);
    }
  }
});
