import { describe, expect, it } from 'vitest';
import { ATTACHMENTS, attachmentOptions } from '../../js/domain/attachments.js';
import { CATALOG, EQUIPMENT_FILTERS } from '../../js/domain/catalog.js';
import {
  ATTACHMENT_GUIDE, EQUIPMENT_GUIDE, EQUIPMENT_GUIDE_CATEGORIES,
  getEquipmentExercises, getEquipmentGuide, searchEquipmentGuide,
} from '../../js/domain/equipment-guide-data.js';
import { exerciseId } from '../../js/domain/exercises.js';
import { GYM_BASICS } from '../../js/domain/gym-basics.js';

describe('equipment guide data', () => {
  it('covers the named catalogue equipment families and has unique media identifiers within each kind', () => {
    for (const kind of EQUIPMENT_FILTERS.filter(value => !['All equipment', 'other'].includes(value))) {
      expect(getEquipmentGuide('equipment', kind), kind).toBeTruthy();
    }
    for (const group of [EQUIPMENT_GUIDE, ATTACHMENT_GUIDE]) {
      expect(new Set(group.map(record => record.id)).size).toBe(group.length);
      expect(new Set(group.map(record => record.mediaKey)).size).toBe(group.length);
      for (const record of group) {
        expect(record.cues.length, record.id).toBeGreaterThan(0);
        expect(EQUIPMENT_GUIDE_CATEGORIES[record.category], record.id).toBeTruthy();
      }
    }
  });

  it('covers every physical attachment with its existing saved ID and display name', () => {
    expect(ATTACHMENT_GUIDE.map(item => item.id).sort()).toEqual(Object.keys(ATTACHMENTS).filter(id => id !== 'none').sort());
    for (const record of ATTACHMENT_GUIDE) {
      expect(record.name).toBe(ATTACHMENTS[record.id]);
      expect(record.mediaKey).toBe(record.id);
      const exercises = getEquipmentExercises(record);
      expect(exercises.length, record.id).toBeGreaterThan(0);
      for (const exercise of exercises) expect(attachmentOptions(exercise.id), record.id).toContain(record.id);
    }
  });

  it('references existing exercise identities and valid related guide records', () => {
    const catalogue = new Set(CATALOG.map(item => exerciseId(item.name)));
    for (const record of EQUIPMENT_GUIDE) {
      expect(record.exerciseIds.length, record.id).toBeGreaterThan(0);
      for (const id of record.exerciseIds) expect(catalogue.has(id), record.id + ' / ' + id).toBe(true);
    }
    for (const record of [...EQUIPMENT_GUIDE, ...ATTACHMENT_GUIDE]) {
      for (const id of record.relatedEquipment ?? []) expect(getEquipmentGuide('equipment', id), record.id + ' / ' + id).toBeTruthy();
      for (const id of record.relatedAttachments ?? []) expect(getEquipmentGuide('attachment', id), record.id + ' / ' + id).toBeTruthy();
    }
  });

  it('matches beginner descriptions, handles punctuation and limits results to the chosen category', () => {
    expect(searchEquipmentGuide('machine with a pin').map(item => item.id)).toContain('weight-stack-machine');
    expect(searchEquipmentGuide('pin-loaded').map(item => item.id)).toContain('weight-stack-machine');
    expect(searchEquipmentGuide('Bar on rails').map(item => item.id)).toContain('smith-machine');
    expect(searchEquipmentGuide('triangle HANDLE', 'attachments').map(item => item.id)).toContain('vbar');
    expect(searchEquipmentGuide('   ', 'attachments').every(item => item.kind === 'attachment')).toBe(true);
    expect(searchEquipmentGuide('tŕeadmill', 'other').map(item => item.id)).toContain('treadmill');
  });

  it('resolves known legacy labels without mapping an unknown or ambiguous ID to a different object', () => {
    expect(getEquipmentGuide('equipment', 'plate-loaded machine')?.id).toBe('plate-loaded-machine');
    expect(getEquipmentGuide('equipment', 'machine')?.id).toBe('machine');
    expect(getEquipmentGuide('equipment', 'cable machine')?.id).toBe('cable');
    expect(getEquipmentGuide('attachment', 'rotatinghandle')?.id).toBe('rotatinghandle');
    expect(getEquipmentGuide('attachment', 'none')).toBeNull();
    expect(getEquipmentGuide('equipment', 'other')).toBeNull();
    expect(getEquipmentGuide('exercise', 'latbar')).toBeNull();
  });

  it('describes loading separately from cable transmission and covers each Basics topic', () => {
    expect(getEquipmentGuide('equipment', 'cable').resistance).toMatch(/stack/);
    expect(getEquipmentGuide('equipment', 'plate-loaded-machine').logging).toMatch(/exclude|leave out/i);
    expect(GYM_BASICS).toHaveLength(13);
    expect(new Set(GYM_BASICS.map(topic => topic.id)).size).toBe(GYM_BASICS.length);
    expect(GYM_BASICS.find(topic => topic.id === 'dumbbell-weight').body).toContain('12 kg');
    expect(GYM_BASICS.find(topic => topic.id === 'unilateral-bilateral').body).toMatch(/paired rows.*L1 and R1/);
  });
});
