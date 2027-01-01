import { ATTACHMENTS, attachmentArms, attachmentFor, setupAttachments, isMenuAttachment } from './attachments.js';
import { CATALOG, GROUP_FILTERS, MUSCLE_GROUPS, catalogueRegionLabels, searchCatalog } from './catalog.js';
import { exerciseDisplayName, exerciseId } from './exercises.js';
import { guideCatalogEntry, isSelectableGuideExercise } from './exercise-guide-data.js';

// Keep the heavily tested catalogue ranking for names, aliases and typos.
// These beginner queries are intentionally broad and need a short menu of
// matching exercises instead of incidental secondary-muscle results.
const starterQueries = new Map([
  ['chest machine', ['Chest Press Machine','Pec Deck','Plate-Loaded Chest Press','Machine Incline Chest Press']],
  ['back machine', ['Lat Pulldown','Seated Cable Row','Machine High Row','Machine Low Row']],
  ['leg machine', ['Leg Press','Leg Extension','Seated Leg Curl','Lying Leg Curl']],
  ['shoulder machine', ['Machine Shoulder Press','Machine Lateral Raise','Reverse Pec Deck']],
  ['cable push down', ['Triceps Pushdown','Rope Triceps Pushdown','Single-Arm Tricep Pushdowns']],
  ['dumbbell press', ['Flat Dumbbell Bench Press','Incline Dumbbell Press','Decline Dumbbell Press','Dumbbell Shoulder Press']],
]);

export function normalizeGuideQuery(query) {
  return String(query ?? '').normalize('NFKD').toLowerCase().replace(/\p{M}+/gu,'')
    .replace(/[^\p{L}\p{N}]+/gu,' ').trim()
    .replace(/\b(?:dumbbel|dumbel|dumbell|dumbbels|dumbels|dumbells)\b/g,'dumbbell')
    .replace(/\btricepts?\b/g,'triceps')
    .replace(/\bextencion\b/g,'extension');
}

const attachmentTerms = [
  ['handle','single handle'], ['handle','single d handle'],
  ['cuff','cuff'], ['cuff','cuffed'], ['cuff','cuffs'], ['cuff','wrist cuffs'],
  ...Object.entries(ATTACHMENTS).filter(([id]) => isMenuAttachment(id)).map(([id,label]) => [id,normalizeGuideQuery(label)]),
].sort((a,b) => b[1].length-a[1].length);

// A literal title such as Jump Rope or EZ-Bar Curl is not a request for a
// cable setup. A real shortcut such as Rope Triceps Pushdown still selects it.
const exerciseTitles = new Map(CATALOG.filter(isSelectableGuideExercise)
  .map(entry=>[normalizeGuideQuery(exerciseDisplayName(entry.name)),entry]));

export function guideAttachmentQuery(query) {
  const normalized = normalizeGuideQuery(query);
  const text = ' ' + normalized + ' ';
  const found = attachmentTerms.find(([,term]) => text.includes(' ' + term + ' '));
  if (!found) return null;
  const [id, term] = found;
  const exact = exerciseTitles.get(normalized);
  if (exact && !acceptsGuideAttachment(exact,id)) return null;
  const rest = text.replace(' ' + term + ' ',' ').replace(/\b(?:with|using|attachment|a|an)\b/g,' ').trim().replace(/\s+/g,' ');
  return {id, rest};
}

export function acceptsGuideAttachment(entry, id) {
  if (!isMenuAttachment(id) || !setupAttachments(entry.name,entry.unilateral).includes(id)) return false;
  const arms = attachmentArms(entry.name,id);
  return arms === null || (arms === 'one') === !!entry.unilateral;
}

const cache = new Map();
const cacheLimit = 32;
function matchesFilters(entry, group, equipment) {
  if (equipment !== 'All equipment' && entry.equipment !== equipment) return false;
  if (group === 'All') return true;
  const broad = MUSCLE_GROUPS[entry.cat];
  return (broad === group && !GROUP_FILTERS.includes(broad)) || catalogueRegionLabels(entry).includes(group);
}

function catalogueHits(query, group, equipment) {
  const beginner = starterQueries.get(query);
  if (beginner) return beginner.map(guideCatalogEntry).filter(entry => entry && matchesFilters(entry,group,equipment));
  return searchCatalog(query,group,equipment);
}

function ranked(query, group, equipment, attachments) {
  const key = JSON.stringify([query,group,equipment,attachments]);
  if (cache.has(key)) return cache.get(key);
  const direct = catalogueHits(query,group,equipment);
  const requested = attachments && guideAttachmentQuery(query);
  const compatible = requested ? entry => acceptsGuideAttachment(entry,requested.id) : null;
  let candidates = direct;
  if (compatible) {
    const choices = requested.rest ? catalogueHits(requested.rest,group,equipment) : searchCatalog('',group,equipment);
    const matches = choices.filter(compatible);
    if (!requested.rest) matches.sort((a,b) =>
      Number(attachmentFor(b.name) === requested.id) - Number(attachmentFor(a.name) === requested.id));
    candidates = [...direct.filter(compatible), ...matches];
  }
  const exact = exerciseTitles.get(query);
  if (exact && matchesFilters(exact,group,equipment)) candidates = [exact,...candidates];
  const seen = new Set();
  const ids = candidates.map(entry => exerciseId(entry.name)).filter(id => !seen.has(id) && seen.add(id));
  cache.set(key, ids);
  if (cache.size > cacheLimit) cache.delete(cache.keys().next().value);
  return ids;
}

/** Ranked stable IDs. Availability is evaluated on every call, outside the cache. */
export function searchExerciseGuide(query, {
  group = 'All', equipment = 'All equipment', allowed = isSelectableGuideExercise, attachments = true,
} = {}) {
  return ranked(normalizeGuideQuery(query),group,equipment,attachments).filter(id => allowed(guideCatalogEntry(id)));
}
