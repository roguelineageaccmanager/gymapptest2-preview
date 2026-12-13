import { state } from '../state.js';
import { icons } from './icons.js';
import { GRIPS, ATTACHMENTS, attachmentFor, setupShortcut } from '../domain/attachments.js';
import { exerciseId, exerciseDisplayName, exerciseName } from '../domain/exercises.js';
import { exerciseFamily, sideLabel, variantAlreadyIn } from '../domain/exercise-families.js';
import { equipmentOptions, equipmentLabel, movementVersions, searchMovements, movementFor } from '../domain/movement-groups.js';
import { defaultTarget, isTimedCardioExercise } from '../domain/measurement.js';
import { DEFAULT_REST, DEFAULT_SETS } from '../domain/plan.js';
import { CATALOG, catalogueRegionLabels } from '../domain/catalog.js';
import { POPULAR_EXERCISES } from '../domain/exercise-aliases.js';
import { html, render } from '../core/dom.js';
import { chooseOption } from './choice.js';
import { openSheet } from './sheet.js';
import { exerciseGuideButton, openExerciseGuide } from './exercise-guide.js';
import { guideCatalogEntry, isSelectableGuideExercise } from '../domain/exercise-guide-data.js';
import { acceptsGuideAttachment, guideAttachmentQuery, normalizeGuideQuery, searchExerciseGuide } from '../domain/exercise-guide-search.js';

const entries = new Map(CATALOG.filter(entry => exerciseName(entry.name) === entry.name)
  .map(entry => [exerciseId(entry.name), entry]));
export const libraryEntry = name => entries.get(exerciseId(name));

export function defaultExerciseSetup(entry) {
  const shortcut = setupShortcut(entry.name);
  const {name, cat, unilateral, defaultSets = DEFAULT_SETS} = entry;
  const attachment = attachmentFor(shortcut?.name || name, entry.attachment ?? shortcut?.attachment ?? entry.defaultAttachment);
  return {
    name, cat, ...shortcut, ...(attachment ? {attachment} : {}), sets: unilateral ? defaultSets * 2 : defaultSets,
    target: entry.defaultTarget ?? defaultTarget(name), rest: isTimedCardioExercise(name) ? 0 : DEFAULT_REST,
    note: '', ...(unilateral ? {unilateral: true, sides: 'both'} : {}),
  };
}

// Keep historical identities addressable while removing confusing setups from new workouts.
export const canAddExercise = isSelectableGuideExercise;

export function addableMovements(query, group, equipment, allowed = canAddExercise) {
  const movements = (text, available, attachments = false) => {
    const ids = searchExerciseGuide(text, { group, equipment, allowed:available, attachments });
    return searchMovements(normalizeGuideQuery(text), group, equipment, available, ids.map(guideCatalogEntry));
  };
  const direct = movements(query, allowed);
  const request = guideAttachmentQuery(query);
  if (!request) return direct;
  const { id, rest } = request;
  const compatible = entry => allowed(entry) && acceptsGuideAttachment(entry,id);
  const attached = (rest ? movements(rest,compatible) : movements(query,compatible,true))
    .map(item => ({ ...item, attachment:id }));
  const exact = direct.filter(item => item.exact).map(item => compatible(item) ? { ...item, attachment:id } : item);
  const seen = new Set();
  return [...exact,...attached,...direct].filter(item => !seen.has(item.movement.id) && seen.add(item.movement.id));
}

const previewVersion = (exerciseId, trigger) => openExerciseGuide({ exerciseId, trigger });
export function recentExerciseEntries(lastUsed) {
  const favorites = (state.settings?.favoriteExercises || []).map(libraryEntry).filter(entry => entry && canAddExercise(entry));
  const recent = Object.entries(lastUsed).sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
    .map(([name]) => libraryEntry(name)).filter(entry => entry && canAddExercise(entry)).slice(0, 5);
  return [...new Map([...favorites, ...recent].map(entry => [entry.name,entry])).values()];
}

export const exactEntry = entry => ({...entry, displayName: exerciseDisplayName(entry.name), movement: {...movementFor(entry.name), variants: [entry]}, exact: true});
export const popularExerciseEntries = allowed => POPULAR_EXERCISES.map(libraryEntry).filter(entry => entry && allowed(entry)).map(exactEntry);

export function libraryMatches(query, group, equipment, allowed) {
  const hits = addableMovements(query, group, equipment, allowed);
  return query.trim() ? hits : hits.sort((a, b) => a.displayName.localeCompare(b.displayName));
}

export function libraryRowDetail(item) {
  const versions = movementVersions(item.movement);
  const gear = versions.length <= 1 || item.exact ? equipmentLabel(item.equipment, item.movement)
    : equipmentOptions(item.movement).length > 1 ? equipmentOptions(item.movement).length + ' equipment types'
      : equipmentLabel(item.equipment, item.movement) + ' · ' + versions.length + ' versions';
  return [catalogueRegionLabels(item).join(' / '), gear, ATTACHMENTS[item.attachment], GRIPS[item.grip]].filter(Boolean).join(' · ');
}

export function libraryNeedsChoice(item) {
  if (!item.exact && movementVersions(item.movement).length > 1) return true;
  const family = exerciseFamily(item.name);
  return !item.attachment && !(item.exact && item.unilateral) && family?.name !== 'Cable Curl' && family?.variants.length > 1;
}

// Resolve the exact result shown in the library. One version list keeps the
// equipment and angle visible together when a search has several matches.
export async function chooseLibraryExercise(trigger, item, allowed = canAddExercise) {
  const selected = item.exact && allowed(item) ? item : undefined;
  const choices = selected ? [selected] : movementVersions({...item.movement, variants: item.movement.variants.filter(allowed)});
  if (!choices.length) return null;
  let entry = choices.find(e => e.name === item.name) || choices[0];
  if (choices.length > 1) {
    const name = await chooseOption({trigger, title: item.movement.name, selected: entry.name, onPreview:previewVersion, options: choices.map(version => ({
      value: version.name, label: exerciseDisplayName(version.name), description: equipmentLabel(version.equipment, item.movement),
    }))});
    if (!name || !trigger.isConnected) return null;
    entry = choices.find(version => version.name === name);
  }
  if (item.attachment && attachmentFor(entry.name, item.attachment)) return {...entry, attachment: item.attachment};
  if (item.exact && entry.unilateral) return entry;
  return chooseSides(trigger, entry, entry, allowed);
}

export function pickWorkoutExercise(exercises, lastUsed) {
  const allowed = entry => canAddExercise(entry) && !variantAlreadyIn(exercises, entry);
  const pageSize = 24;
  let limit = pageSize, shown = new Map();
  const options = query => {
    const searching = !!query.trim();
    const recent = searching ? [] : recentExerciseEntries(lastUsed).filter(allowed);
    const popular = searching ? [] : popularExerciseEntries(allowed).filter(item=>!recent.some(r=>r.name===item.name)).slice(0, 5);
    const popularGroups = new Set(popular.map(item => item.movement.id));
    const matches = libraryMatches(query, 'All', 'All equipment', allowed).filter(item => !popularGroups.has(item.movement.id) && !(item.exact && recent.some(r=>r.name===item.name)));
    shown = new Map();
    const row = (item, key) => {
      shown.set(key, item);
      return html`<div class="exercise-guide-result-line"><button type="button" class="exercise-library-row" data-quick-pick="${key}">
        <span class="exercise-library-name"><b>${item.displayName}</b><small>${libraryRowDetail(item)}</small></span>
        <span class="quick-pick-action" aria-hidden="true">${libraryNeedsChoice(item) ? icons.chevron : icons.plus}</span>
        <span class="sr-only">${libraryNeedsChoice(item) ? 'Choose a version' : 'Add exercise'}</span>
      </button>${exerciseGuideButton(item.name,{thumbnail:true})}</div>`;
    };
    return html`<p class="sr-only" role="status">${matches.length} exercises</p>
      ${recent.length ? html`<h3 class="exercise-library-section">Favorites &amp; recent</h3>
        ${recent.slice(0,3).map(entry => row(exactEntry(entry), 'recent-' + entry.name))}
        ${recent.length > 3 ? html`<details class="exercise-library-recent"><summary>More recent exercises</summary>${recent.slice(3).map(entry => row(exactEntry(entry), 'recent-' + entry.name))}</details>` : ''}` : ''}
      ${popular.length ? html`<h3 class="exercise-library-section">Popular exercises</h3>${popular.map(item => row(item, 'popular-' + item.name))}` : ''}
      ${!searching && matches.length ? html`<h3 class="exercise-library-section">All exercises</h3>` : ''}
      ${matches.slice(0, limit).map(item => row(item, item.movement.id))}
      ${matches.length > limit ? html`<button type="button" class="btn btn-soft library-more" data-quick-more>Show more exercises</button>` : ''}
      ${!matches.length && !popular.length ? html`<p class="exercise-library-empty muted">No matching exercises. Try another name.</p>` : ''}`;
  };
  return openSheet({
    title: 'Add exercise', className: 'quick-exercise-sheet', settleHistory: true,
    body: html`<div class="exercise-library-search">${icons.search}
      <label for="quickExerciseSearch" class="sr-only">Search exercises</label>
      <input id="quickExerciseSearch" class="input" type="search" autocomplete="off" placeholder="Search exercises">
      <button type="button" class="icon-btn exercise-library-clear" aria-label="Clear exercise search" data-quick-clear hidden>${icons.x}</button>
    </div><div class="exercise-library-list" data-quick-results>${options('')}</div>`,
    onMount(sheet, close) {
      const search = sheet.querySelector('input'), results = sheet.querySelector('[data-quick-results]');
      const clear = sheet.querySelector('[data-quick-clear]');
      const update = () => {
        limit = pageSize;
        clear.hidden = !search.value;
        render(results, options(search.value));
      };
      search.addEventListener('input', update);
      clear.addEventListener('click', () => { search.value = ''; update(); search.focus(); });
      results.addEventListener('click', async event => {
        const preview = event.target.closest('[data-exercise-guide]');
        if (preview) {
          const button = preview.parentElement.querySelector('[data-quick-pick]');
          const item = button && shown.get(button.dataset.quickPick);
          if (!item) return;
          await openExerciseGuide({
            exerciseId:item.name, trigger:preview, allowed,
            onSelect(id) {
              const entry = guideCatalogEntry(id);
              if (!allowed(entry) || !preview.isConnected) return;
              const attachment = id === exerciseId(item.name) && item.attachment && acceptsGuideAttachment(entry,item.attachment) ? item.attachment : null;
              close(attachment ? { ...entry, attachment } : entry);
            },
          });
          return;
        }
        if (event.target.closest('[data-quick-more]')) {
          const firstNew = results.querySelectorAll('[data-quick-pick]').length;
          limit += pageSize;
          render(results, options(search.value));
          results.querySelectorAll('[data-quick-pick]')[firstNew]?.focus();
          return;
        }
        const trigger = event.target.closest('[data-quick-pick]');
        const item = trigger && shown.get(trigger.dataset.quickPick);
        if (!item) return;
        const choice = await chooseLibraryExercise(trigger, item, allowed);
        if (choice && trigger.isConnected) close(choice);
      });
    },
  });
}

// Only existing, compatible catalogue setups are offered; no synthesized lifts.
export async function chooseMovementVersion(trigger,movement,preferred,chooseEquipment,filter='All equipment',allowed=()=>true,chooseVersion=chooseEquipment){
 if(!movement||!preferred)return null;
 movement={...movement,variants:movement.variants.filter(allowed)};
 if(!movement.variants.length)return null;
 if(movement.id==='t bar row'&&movement.variants.length===1)return movement.variants[0];
 if(movement.variants.length===1&&isTimedCardioExercise(movement.variants[0].name))return movement.variants[0];
 let equip=filter!=='All equipment'?filter:preferred.equipment;
 if (chooseEquipment) {
  const options = equipmentOptions(movement);
  equip = options.length === 1 ? options[0] : await chooseOption({
    trigger, title: 'Equipment', selected: equip,
    options: options.map(value => ({ value, label: equipmentLabel(value, movement) })),
  });
  if (!equip || !trigger.isConnected) return null;
 }
 let versions=movementVersions(movement,equip);
 if(!versions.length)return null;
 let entry=versions.find(v=>v.name===preferred.name||exerciseFamily(v.name)?.members.includes(exerciseId(preferred.name)))||versions[0];
 if(chooseVersion&&versions.length>1){
  const name=await chooseOption({trigger,title:'Exercise version',subtitle:movement.name,selected:entry.name,onPreview:previewVersion,options:versions.map(v=>({value:v.name,label:exerciseFamily(v.name)?.name||exerciseDisplayName(v.name)}))});
  if(!name||!trigger.isConnected)return null;
  entry=versions.find(v=>v.name===name);
 }
 return chooseSides(trigger, entry, preferred, allowed);
}

async function chooseSides(trigger, entry, preferred, allowed) {
 const knownFamily=exerciseFamily(entry.name),family=knownFamily?{...knownFamily,variants:knownFamily.variants.filter(allowed)}:null;
 if(knownFamily?.name==='Cable Curl')return family.variants.find(v=>v.name==='Cable Curl') || entry;
 if(knownFamily?.variants.length>1){
  const selected=await chooseOption({trigger,title:family.name,subtitle:equipmentLabel(entry.equipment),onPreview:previewVersion,selected:family.variants.find(v=>v.name===preferred.name)?.name||entry.name,options:family.variants.map(v=>({value:v.name,label:sideLabel(v,family),description:v.unilateral&&['machine','plate-loaded machine'].includes(v.equipment)?(family.limb==='leg'?'Machine must support single-leg use':'Independent arms required'):''}))});
  if(!selected)return null;
  entry=family.variants.find(v=>v.name===selected);
 }else if(family?.variants.length===1)entry=family.variants[0];
 return entry;
}

