import { setupAttachments } from '../domain/attachments.js';
import { getGuideMedia as lookupMedia, guideAttachments } from '../domain/guide-media.js';
import { getExerciseGuide } from '../domain/exercise-guide-data.js';
import { searchExerciseGuide } from '../domain/exercise-guide-search.js';
import { configureExerciseGuide, openExerciseGuide } from './exercise-guide.js';

// Generic equipment entries use one representative example from the illustration library.
const examples = {
  'weight-stack-machine':'chest-press-stack', 'plate-loaded-machine':'chest-press-plate-loaded',
  'assisted-pull-up-machine':'assisted-pull-up-dip', 'leg-press-machine':'leg-press-45',
  'hack-squat-machine':'hack-squat-plate-loaded', 'leg-extension-machine':'leg-extension-stack',
  'leg-curl-machine':'seated-leg-curl-stack', 'chest-press-machine':'chest-press-stack',
  'shoulder-press-machine':'shoulder-press-stack', 'pec-deck-machine':'pec-deck',
  'hip-abduction-adduction-machine':'hip-abduction-stack', 'calf-raise-machine':'standing-calf-raise-stack',
  cable:'cable-column', 'lat-pulldown-machine':'lat-pulldown', 'seated-cable-row-machine':'seated-cable-row',
  'e-z-curl-bar':'e-z curl bar', 'back-extension-bench':'back-extension-bench-45',
  'exercise-bike':'stationary-bike', 'rowing-ergometer':'rowing-machine',
};
function getGuideMedia(kind,key,attachment,grip) {
  return lookupMedia(kind,key,attachment,grip) || (kind === 'equipment'
    ? lookupMedia(kind,examples[key] || key.replaceAll('-', ' ')) : null);
}

function previewFits(key, id) {
  if (!setupAttachments(key).includes(id)) return false;
  if (key === 'v bar triceps pushdown' && id === 'archedpressdownbar') return false;
  if (key === 'rocky pull ups/pulldowns') return false;
  if (key === 'neutral grip lat pulldown') return !/^ergo.*(over|under)$/.test(id);
  if (key === 'underhand lat pulldown') return !/^ergo.*(over|neutral)$/.test(id) && !['neutralhandle','mediumhandle','widehandle','parallelbar','angledrowhandle'].includes(id);
  return true;
}

const integrations = {
  getGuideMedia,
  getExerciseGuide,
  openExerciseGuide,
  searchExerciseGuide(query, { group, equipment, offset = 0, limit = 24 } = {}) {
    return searchExerciseGuide(query,{group,equipment}).slice(offset, offset+limit).map(getExerciseGuide).filter(Boolean);
  },
};

configureExerciseGuide({
  getGuideMedia,
  attachmentsFor: key => guideAttachments(key).filter(id => previewFits(key,id)),
  async openEquipmentGuide(options) {
    const { openEquipmentGuide } = await import('./equipment-guide.js');
    return openEquipmentGuide({ ...options, integrations });
  },
});

export async function showExerciseGuide(trigger) {
  const { openGuideLibrary } = await import('./equipment-guide.js');
  return openGuideLibrary({ section: 'equipment', trigger, integrations });
}
