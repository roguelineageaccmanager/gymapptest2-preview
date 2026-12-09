import {state} from '../state.js';
import { icons } from './icons.js';
import {ATTACHMENTS,attachmentOptions,setupShortcut} from '../domain/attachments.js';
import {exerciseId,exerciseDisplayName,matchesExerciseName} from '../domain/exercises.js';
import {exerciseFamily,sideLabel,variantAlreadyIn} from '../domain/exercise-families.js';
import {equipmentOptions,equipmentLabel,movementVersions,searchMovements,hasExplicitEquipment,movementFor,pickerMovement} from '../domain/movement-groups.js';
import {defaultTarget,isTimedCardioExercise} from '../domain/measurement.js';
import {DEFAULT_REST,DEFAULT_SETS} from '../domain/plan.js';
import {CATALOG} from '../domain/catalog.js';
import {html,render} from '../core/dom.js';
import {chooseOption} from './choice.js';
import {openSheet} from './sheet.js';

export function defaultExerciseSetup(entry) {
  const shortcut = setupShortcut(entry.name);
  const {name, cat, unilateral} = entry;
  return {
    name, cat, ...shortcut, sets: unilateral ? DEFAULT_SETS * 2 : DEFAULT_SETS,
    target: entry.defaultTarget ?? defaultTarget(name), rest: isTimedCardioExercise(name) ? 0 : DEFAULT_REST,
    note: '', ...(unilateral ? {unilateral: true, sides: 'both'} : {}),
  };
}

// Keep historical identities addressable while removing a confusing setup
// from the list of exercises that can be added to new sessions or routines.
export const canAddExercise = (entry) => entry.name !== 'Dumbbell External Rotation'
  && !(entry.equipment === 'smith machine' && movementFor(entry.name)?.id === 'leg press');

export function addableMovements(query, group, equipment) {
  const direct=searchMovements(query, group, equipment, canAddExercise);
  const text=(query || '').trim().toLowerCase().replace(/-/g,' ');
  const match=Object.entries(ATTACHMENTS).find(([key,name])=>key!=='none' && text.includes(name.toLowerCase().replace(/-/g,' ')));
  if(!match)return direct;
  const rest=text.replace(match[1].toLowerCase().replace(/-/g,' '),'').trim();
  const candidates=searchMovements(rest,group,equipment,entry=>canAddExercise(entry) && attachmentOptions(entry.name).includes(match[0]));
  const byId=new Map([...direct,...candidates].map(item=>[item.movement.id,item]));
  return [...byId.values()];
}

export function recentExerciseEntries(lastUsed) {
  const entries = new Map(CATALOG.map(entry => [exerciseId(entry.name), entry]));
  const favorites=(state.settings?.favoriteExercises || []).map(name=>entries.get(exerciseId(name))).filter(Boolean);
  const recent=Object.entries(lastUsed).sort((a, b) => (b[1].updatedAt || 0) - (a[1].updatedAt || 0))
    .map(([name]) => entries.get(exerciseId(name))).filter(entry => entry && canAddExercise(entry)).slice(0, 5);
  return [...new Set([...favorites,...recent])];
}

export function pickWorkoutExercise(exercises, lastUsed) {
  const allowed = entry => canAddExercise(entry) && !variantAlreadyIn(exercises, entry);
  const button = (entry, label, description, exact = false) => html`<button type="button" class="row row-btn" data-quick-pick="${entry.name}"${exact ? html` data-quick-exact` : ''}>
    <span class="row-main"><b>${label}</b><small class="equip-tags">${tags(description)}</small></span><span class="chev" aria-hidden="true">${icons.chevron}</span></button>`;
  // Equipment as small tags: the first three, then "+N more".
  const tags = list => { const all = [].concat(list).filter(Boolean).sort((a, b) => (a === 'Other equipment') - (b === 'Other equipment')); return html`${all.slice(0, 3).map(t => html`<span class="equip-tag">${t}</span>`)}${all.length > 3 ? html`<span class="equip-tag more">+${all.length - 3}</span>` : ''}`; };
  const pageSize = 24;
  let limit = pageSize;
  const options = query => {
    const recent = query.trim() ? [] : recentExerciseEntries(lastUsed).filter(allowed);
    const matches = addableMovements(query).filter(item => matchesExerciseName(item.name,query) ? allowed(item) : item.movement.variants.some(allowed));
    const results = matches.slice(0, limit);
    return html`${recent.length ? html`<p class="muted small">Favorites and recent</p>${recent.map(entry => button(entry, exerciseDisplayName(entry.name), equipmentLabel(entry.equipment), true))}` : ''}
      <p class="picks-count muted small" role="status">${matches.length} movements</p>
      ${results.length ? results.map(entry => matchesExerciseName(entry.name,query)
        ? button(entry, exerciseDisplayName(entry.name), equipmentLabel(entry.equipment))
        : button(entry, entry.displayName, equipmentOptions(entry.movement).map(value=>equipmentLabel(value,entry.movement)))) : html`<p class="muted">No matching exercises.</p>`}
      ${matches.length > limit ? html`<button type="button" class="btn btn-soft library-more" data-quick-more>Show ${Math.min(pageSize, matches.length - limit)} more</button>` : ''}`;
  };
  return openSheet({
    title: 'Add exercise', className: 'quick-exercise-sheet', settleHistory: true,
    body: html`<label class="field picker-search"><span class="sr-only">Search exercises</span>${icons.search}<input class="input" type="search" autocomplete="off" placeholder="Search exercises"></label><div class="list" data-quick-results>${options('')}</div>`,
    onMount(sheet, close) {
      const search = sheet.querySelector('input'), results = sheet.querySelector('[data-quick-results]');
      search.addEventListener('input', () => {
        limit = pageSize;
        render(results, options(search.value));
      });
      results.addEventListener('click', async event => {
        if (event.target.closest('[data-quick-more]')) {
          const firstNew = results.querySelectorAll('[data-quick-pick]').length;
          limit += pageSize;
          render(results, options(search.value));
          results.querySelectorAll('[data-quick-pick]')[firstNew]?.focus();
          return;
        }
        const trigger = event.target.closest('[data-quick-pick]');
        if (!trigger) return;
        const entry = CATALOG.find(item => item.name === trigger.dataset.quickPick);
        if (trigger.hasAttribute('data-quick-exact')) { close(entry); return; }
        const movement = pickerMovement(entry.name, search.value);
        const exact = matchesExerciseName(entry.name, search.value);
        const choice = await chooseMovementVersion(trigger, movement, entry, !exact && !hasExplicitEquipment(search.value, entry), undefined, allowed);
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
  const name=await chooseOption({trigger,title:'Exercise version',subtitle:movement.name,selected:entry.name,options:versions.map(v=>({value:v.name,label:exerciseFamily(v.name)?.name||exerciseDisplayName(v.name)}))});
  if(!name||!trigger.isConnected)return null;
  entry=versions.find(v=>v.name===name);
 }
 const knownFamily=exerciseFamily(entry.name),family=knownFamily?{...knownFamily,variants:knownFamily.variants.filter(allowed)}:null;
 if(knownFamily?.name==='Cable Curl')return family.variants.find(v=>v.name==='Cable Curl') || entry;
 if(knownFamily?.variants.length>1){
  const selected=await chooseOption({trigger,title:family.name,subtitle:equipmentLabel(entry.equipment),selected:family.variants.find(v=>v.name===preferred.name)?.name||entry.name,options:family.variants.map(v=>({value:v.name,label:sideLabel(v,family),description:v.unilateral&&['machine','plate-loaded machine'].includes(v.equipment)?(family.limb==='leg'?'Machine must support single-leg use':'Independent arms required'):''}))});
  if(!selected)return null;
  entry=family.variants.find(v=>v.name===selected);
 }else if(family?.variants.length===1)entry=family.variants[0];
 return entry;
}

