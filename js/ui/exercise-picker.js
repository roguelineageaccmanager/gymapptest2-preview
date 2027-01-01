import { focusPanel, suggestedSetup } from './setup-focus.js';
import { state } from '../state.js';
import { account } from '../cloud/sync.js';
import { icons } from './icons.js';
import { gripLabel, setupGripLabel, attachmentLabel, attachmentArms, attachmentFor, gripFor, setupAttachments, loggingPositions, positionTitle, needsGrip, needsSetup, setupShortcut } from '../domain/attachments.js';
import { exerciseId, exerciseDisplayName, exerciseName } from '../domain/exercises.js';
import { exerciseFamily, sideLabel, variantAlreadyIn } from '../domain/exercise-families.js';
import { equipmentOptions, equipmentLabel, movementVersions, searchMovements, movementFor } from '../domain/movement-groups.js';
import { defaultTarget, isTimedCardioExercise } from '../domain/measurement.js';
import { DEFAULT_REST, DEFAULT_SETS } from '../domain/plan.js';
import { CATALOG, catalogueRegionLabels, usesWeightStack, GROUP_FILTERS, EQUIPMENT_FILTERS } from '../domain/catalog.js';
import { POPULAR_EXERCISES } from '../domain/exercise-aliases.js';
import { html, on, render, busyAttr, toast } from '../core/dom.js';
import { choiceField, chooseOption } from './choice.js';
import { openSheet } from './sheet.js';
import { exerciseIcon, openExerciseGuide, setupArtwork } from './exercise-guide.js';
import { guideCatalogEntry, isSelectableGuideExercise } from '../domain/exercise-guide-data.js';
import { acceptsGuideAttachment, guideAttachmentQuery, normalizeGuideQuery, searchExerciseGuide } from '../domain/exercise-guide-search.js';

const entries = new Map(CATALOG.filter(entry => exerciseName(entry.name) === entry.name)
  .map(entry => [exerciseId(entry.name), entry]));
export const libraryEntry = name => entries.get(exerciseId(name));

export function attachmentTiles(exercise, ids) {
  const combined = ids.includes('handle') && ids.includes('softhandle');
  return ids.filter(id => !(combined && id === 'softhandle')).map(id => {
    const pair = combined && id === 'handle';
    const value = pair && exercise.attachment === 'softhandle' ? 'softhandle' : id;
    return {
      value, wide:pair, label:pair ? 'D-handle / Soft handle' : attachmentLabel(exercise,id),
      badge:pair ? html`<span class="attachment-pair-art">${setupArtwork('attachment','handle')}${setupArtwork('attachment','softhandle')}</span>` : setupArtwork('attachment',id),
    };
  });
}

// A matching station and side mode matter: two rows in the same movement
// family can have completely different handles. Never copy targets or logs.
export function setupSources(exercise, currentDay) {
  const {name, unilateral} = exercise;
  const hardware = setupAttachments(name, unilateral).filter(id => id !== 'none' && id !== 'liftingstraps');
  if (!hardware.length && !loggingPositions(name, undefined, unilateral).length) return [];
  const id = exerciseId(name), sources = [];
  for (const [day, list] of Object.entries(state.workouts)) {
    if (day === currentDay) continue;
    const source = list.find(e => exerciseId(e.name) === id && !!e.unilateral === !!unilateral);
    if (!source || needsSetup(source)) continue;
    const attachment = hardware.length ? source.attachment : undefined;
    if (hardware.length && !hardware.includes(attachment)) continue;
    const positions = loggingPositions(name, attachment, unilateral);
    const grip = positions.includes(source.grip) ? source.grip : undefined;
    if (!attachment && !grip) continue;
    sources.push({day, attachment, grip});
  }
  return sources;
}

export function copySetupButton(exercise, day) {
  return setupSources(exercise, day).length ? html`<button type="button" class="link-btn setup-copy"
    data-choice="copy-setup" aria-haspopup="dialog">${icons.copy} Copy setup from another day</button>` : '';
}

export async function chooseDaySetup(trigger, exercise, currentDay) {
  const owner = account.user?.id;
  const sources = setupSources(exercise, currentDay);
  if (!sources.length) return;
  const day = await chooseOption({
    trigger, title:'Copy setup from', subtitle:exerciseDisplayName(exercise.name),
    options:sources.map(({day,attachment,grip}) => ({
      value:day, label:day,
      description:[attachment && attachmentLabel(exercise, attachment), grip && setupGripLabel({...exercise,attachment,grip})].filter(Boolean).join(' · '),
      badge:setupArtwork('exercise',exercise.name,attachment,{grip}),
    })),
  });
  if (!day || !trigger.isConnected || account.user?.id !== owner) return;
  const {attachment, grip} = sources.find(item => item.day === day);
  if (!setupSources(exercise, currentDay).some(item => item.day === day && item.attachment === attachment && item.grip === grip)) {
    toast('Setup changed. Choose again.');
    return;
  }
  return {attachment, grip};
}

function setupChoicePreview(exercise,hardware,attachmentOnly=false) {
  const {name,attachment,grip}=exercise;
  const art=attachmentOnly && attachment && attachment!=='none'
    ? setupArtwork('attachment',attachment,undefined,{detail:true})
    : setupArtwork('exercise',name,attachment,{grip,detail:!grip,closeup:!!grip});
  return html`<div class="setup-overview choice-setup-preview">
    <div class="setup-preview">${art}</div>
    ${focusPanel(exercise,hardware,attachmentOnly,{showTitle:true})}
  </div>`;
}

export function chooseAttachment(trigger, exercise, ids = setupAttachments(exercise.name,exercise.unilateral).filter(id=>id !== 'none')) {
  return chooseOption({
    trigger, title:'Attachment', subtitle:exerciseDisplayName(exercise.name), selected:exercise.attachment,
    detail:value => setupChoicePreview({...exercise,attachment:value,grip:undefined},ids,true),
    layout:'equipment', options:attachmentTiles(exercise,ids),
  });
}

export function chooseGrip(trigger, exercise) {
  const {name, attachment, unilateral, grip} = exercise;
  return chooseOption({
    trigger, title:positionTitle(name), subtitle:exerciseDisplayName(name), selected:grip, layout:'equipment',
    detail:value => setupChoicePreview({...exercise,grip:value}),
    options:loggingPositions(name,attachment,unilateral).map(value => ({
      value, label:gripLabel({name,grip:value}),
      badge:setupArtwork('exercise',name,attachment,{grip:value, closeup:true}),
    })),
  });
}

// Ask before writing the edited exercise. Cancel leaves the previous setup untouched.
export async function completeGrip(trigger, exercise) {
  if (!needsGrip(exercise)) return true;
  const grip = await chooseGrip(trigger,exercise);
  if (!grip) return false;
  exercise.grip = grip;
  return true;
}

export function defaultExerciseSetup(entry) {
  const shortcut = setupShortcut(entry.name);
  const {name, cat, unilateral, defaultSets = DEFAULT_SETS} = entry;
  const storedName = shortcut?.name || name;
  const attachment = attachmentFor(storedName, entry.attachment ?? shortcut?.attachment ?? entry.defaultAttachment);
  const selected = entry.grip ?? shortcut?.grip;
  const grip = loggingPositions(storedName, attachment, unilateral).includes(selected) ? gripFor(storedName, selected) : undefined;
  return {
    name:storedName, cat, ...(attachment ? {attachment} : {}), ...(grip ? {grip} : {}),
    ...(typeof entry.straps === 'boolean' ? {straps:entry.straps} : {}), sets: unilateral ? defaultSets * 2 : defaultSets,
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

function stationLabel(entry, movement) {
  const {name, equipment} = entry;
  if (isTimedCardioExercise(name)) {
    if (/sled push|parachute/i.test(name)) return 'Resistance mode';
    if (/curved treadmill/i.test(name)) return 'Curved belt';
    if (/manual treadmill/i.test(name)) return 'Flat manual belt';
    if (/treadmill/i.test(name)) return 'Motorized';
    return 'Timed';
  }
  if (equipment === 'plate-loaded machine') return 'Plate loaded';
  if (usesWeightStack(entry)) return 'Stack';
  return equipmentLabel(equipment, movement);
}

export function libraryRowDetail(item) {
  const versions = movementVersions(item.movement);
  const gear = versions.length === 1 && / · (Stack|Plate Loaded)$/.test(item.displayName) ? ''
    : versions.length <= 1 || item.exact ? stationLabel(item, item.movement)
    : item.movement.id === 'treadmill' ? versions.length + ' modes'
      : equipmentOptions(item.movement).length > 1 ? equipmentOptions(item.movement).length + ' equipment types'
      : equipmentLabel(item.equipment, item.movement) + ' · ' + versions.length + ' versions';
  return [catalogueRegionLabels(item).join(' / '), gear, item.attachment && attachmentLabel(item), setupGripLabel(item)].filter(Boolean).join(' · ');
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
      value: version.name, label: exerciseDisplayName(version.name).replace(/ · (Stack|Plate Loaded)$/,''), description: stationLabel(version, item.movement),
    }))});
    if (!name || !trigger.isConnected) return null;
    entry = choices.find(version => version.name === name);
  }
  if (item.attachment && setupAttachments(entry.name,entry.unilateral).includes(item.attachment)) return {...entry, attachment: item.attachment};
  if (item.exact && entry.unilateral) return entry;
  return chooseSides(trigger, entry, entry, allowed);
}

// Keep the chosen hardware and grip with each version. Nothing is written
// until the workout owner confirms a still-available catalogue entry.
export function configureLibraryExercise(trigger, item, allowed = canAddExercise, day) {
  if (!trigger.isConnected || trigger.closest('[inert]')) return null;
  const base = item.exact ? [item] : movementVersions({...item.movement, variants:item.movement.variants.filter(allowed)});
  const versions = [...new Map(base.flatMap(version => {
    const family = exerciseFamily(version.name);
    const related = item.exact && item.unilateral ? [] : family?.variants || [];
    // Keep an explicit guide preview when the family also lists the same exercise.
    return [version, ...related.filter(other => other.name !== version.name)];
  }).filter(allowed).map(entry => [entry.name, entry])).values()];
  if (!versions.length) return null;
  let entry = versions.find(version => version.name === item.name) || versions[0];
  const handleOptions = () => setupAttachments(setupShortcut(entry.name)?.name || entry.name, entry.unilateral).filter(id => {
    if (id === 'none' || id === 'liftingstraps') return false;
    const arms = attachmentArms(entry.name, id);
    const family = exerciseFamily(entry.name);
    return !arms || !(family?.variants.length > 1) || (arms === 'one') === Boolean(entry.unilateral);
  });
  const gripName = () => {
    const shortcut = setupShortcut(entry.name);
    return shortcut?.attachment ? shortcut.name : entry.name;
  };
  const copyTarget = () => ({name:gripName(),unilateral:entry.unilateral});
  const grips = () => loggingPositions(gripName(), attachment, entry.unilateral);
  const drafts = new Map();
  let attachment, grip, expandedAttachments = false, settingUp = versions.length === 1;
  function select(version, startingAttachment) {
    entry = version;
    expandedAttachments = false;
    const draft = drafts.get(version.name);
    if (draft) { ({attachment, grip} = draft); return; }
    const defaults = defaultExerciseSetup({...version, attachment:startingAttachment || version.attachment});
    ({attachment,grip} = suggestedSetup({...defaults,name:gripName()},handleOptions()));
  }
  select(entry, item.attachment);
  const preview = (value, attachment, detail = false) =>
    setupArtwork('exercise', detail ? gripName() : value.name, attachment, {detail, grip:detail ? grip : undefined});
  const versionBody = () => html`<div class="setup-variants" aria-label="Exercise variants">${versions.map((value, i) => {
    const family = exerciseFamily(value.name);
    return html`<button type="button" class="setup-variant" aria-pressed="${String(entry.name===value.name)}" data-setup-version="${i}">${preview(value)}
      <span><b>${exerciseDisplayName(value.name).replace(/ · (Stack|Plate Loaded)$/,'')}</b><small>${[stationLabel(value), family && sideLabel(value, family)].filter(Boolean).join(' · ')}</small></span>${icons.chevron}</button>`;
  })}</div>`;
  const focus = () => focusPanel({name:gripName(),attachment,grip,unilateral:entry.unilateral}, handleOptions());
  function setupBody() {
    const handles = handleOptions();
    const tiles = attachmentTiles({...entry,name:gripName(),attachment},handles);
    const visible = [];
    let columns = 0;
    for (const tile of tiles) {
      const width = tile.wide ? 2 : 1;
      if (!expandedAttachments && columns + width > 4) break;
      visible.push(tile);
      columns += width;
    }
    const selected = tiles.find(tile => tile.value === attachment);
    if (!expandedAttachments && selected && !visible.includes(selected)) {
      while (columns + (selected.wide ? 2 : 1) > 4) columns -= visible.pop().wide ? 2 : 1;
      visible.push(selected);
    }
    return html`<div class="setup-overview"><div class="setup-preview" data-setup-picture>${preview(entry, attachment, true)}</div><div data-live-focus>${focus()}</div></div>
    ${copySetupButton(copyTarget(),day)}
    ${handles.length ? html`<fieldset class="setup-attachments"><legend>Attachment${tiles.reduce((sum,tile)=>sum+(tile.wide ? 2 : 1),0) > 4 ? html`<button type="button" class="link-btn setup-more" data-setup-more aria-label="${expandedAttachments ? 'Show fewer attachments' : 'More attachments'}" aria-expanded="${expandedAttachments}">${expandedAttachments ? 'Less' : 'More'}</button>` : ''}</legend><div class="setup-attachment-grid">
      ${visible.map(tile => html`<label class="setup-attachment${tile.wide ? ' setup-wide' : ''}"><input type="radio" name="setup-attachment" value="${tile.value}" ${tile.value === attachment ? 'checked' : ''}>
        ${tile.badge}<span>${tile.label}</span></label>`)}</div>
      </fieldset>` : ''}
    ${grips().length ? html`<fieldset class="setup-attachments"><legend>${positionTitle(gripName())}</legend>
      <div class="setup-attachment-grid">${grips().map(id => html`<label class="setup-attachment">
        <input type="radio" name="setup-grip" value="${id}" ${id === grip ? 'checked' : ''}>
        ${setupArtwork('exercise',gripName(),attachment,{grip:id,closeup:true})}<span>${gripLabel({name:gripName(),grip:id})}</span></label>`)}</div></fieldset>` : ''}`;
  }
  const picked = () => ({...entry, ...(handleOptions().length ? {attachment} : {}),
    grip:grips().includes(grip) ? grip : undefined});
  // A named preset may supply a historical grip. Confirm only a button
  // actually selected in this draft, even when a shortcut supplies a default.
  const incomplete = () => (grips().length > 0 && !grips().includes(grip)) || needsSetup({...defaultExerciseSetup(picked()), grip});
  trigger.focus({preventScroll:true});
  return openSheet({
    title:settingUp ? exerciseDisplayName(gripName()) : item.movement.id === 'treadmill' ? 'Treadmill' : 'Choose a variant',
    className:'exercise-setup-sheet', settleHistory:true,
    body:html`<div data-setup-content>${settingUp ? setupBody() : versionBody()}</div>`,
    actions:[{label:versions.length > 1 ? 'Back' : 'Cancel', tone:'ghost', onClick(close, sheet) {
      if (!settingUp || versions.length === 1) close();
      else sheet.dispatchEvent(new Event('setup-back'));
    }}, {label:'Confirm exercise', tone:'primary', onClick(close) {
      const value = picked();
      if (settingUp && allowed(value) && !incomplete()) close(value);
    }}],
    onMount(sheet) {
      const content = sheet.querySelector('[data-setup-content]');
      const title = sheet.querySelector('.sheet-head h2');
      const confirm = sheet.querySelector('[data-sheet-action="1"]');
      const back = sheet.querySelector('[data-sheet-action="0"]');
      function actions() {
        confirm.hidden = !settingUp;
        confirm.disabled = incomplete();
        back.textContent = settingUp && versions.length > 1 ? 'Back' : 'Cancel';
      }
      function paint() {
        title.textContent = settingUp ? exerciseDisplayName(gripName()) : item.movement.id === 'treadmill' ? 'Treadmill' : 'Choose a variant';
        render(content, settingUp ? setupBody() : versionBody());
        actions();
        sheet.querySelector('.sheet-body').scrollTop = 0;
        title.tabIndex = -1;
        title.focus({preventScroll:true});
      }
      actions();
      sheet.addEventListener('setup-back', () => {
        drafts.set(entry.name, {attachment, grip});
        settingUp = false;
        paint();
      });
      on(content, 'click', '[data-setup-version]', (_, button) => {
        select(versions[Number(button.dataset.setupVersion)], item.attachment);
        settingUp = true;
        paint();
      });
      on(content, 'click', '[data-choice=copy-setup]', async (_, button) => {
        const version = entry;
        const setup = await chooseDaySetup(button,copyTarget(),day);
        if (!setup || !settingUp || entry !== version) return;
        ({attachment,grip} = setup);
        render(content, setupBody());
        actions();
        content.querySelector('[data-choice=copy-setup]')?.focus({preventScroll:true});
      });
      on(content, 'click', '[data-setup-more]', () => {
        expandedAttachments = !expandedAttachments;
        render(content, setupBody());
        content.querySelector('[data-setup-more]')?.focus({preventScroll:true});
      });
      on(content, 'change', '[name="setup-attachment"]', (_, input) => {
        attachment = input.value;
        ({grip} = suggestedSetup({name:gripName(),unilateral:entry.unilateral,attachment,grip},handleOptions()));
        render(content, setupBody());
        actions();
      });
      on(content, 'change', '[name="setup-grip"]', (_, input) => {
        grip = input.value;
        actions();
        render(content.querySelector('[data-setup-picture]'), preview(entry, attachment, true));
        render(content.querySelector('[data-live-focus]'),focus());
      });
    },
  });
}

export function libraryResult(item, key, {quick = false, complete = false} = {}) {
  const choice = libraryNeedsChoice(item);
  const action = complete ? 'Already added' : choice ? 'Choose version' : 'Add exercise';
  return html`<div class="exercise-guide-result-line picker-result">
    <button type="button" class="exercise-library-row" data-exercise-guide="${item.name}" aria-haspopup="dialog">
      <span class="exercise-guide-button">${exerciseIcon(item)}</span>
      <span class="exercise-library-name"><b>${item.displayName}</b><small>${libraryRowDetail(item)}</small></span>
      <span class="sr-only">Exercise guide</span>
    </button>
    <button type="button" class="picker-action${complete ? ' added' : ''}"
      ${quick ? html`data-quick-pick="${key}"` : html`data-add="${item.name}" data-library-key="${key}"`}
      ${busyAttr(complete)} aria-label="${action} · ${item.displayName}" aria-haspopup="dialog">
      ${complete ? icons.check : choice ? icons.list : icons.plus}
    </button>
  </div>`;
}

export function chooseLibraryFilter(button, group, equipment) {
  const muscle = button.dataset.choice === 'muscle';
  return chooseOption({
    trigger:button, title:muscle ? 'Muscle group' : 'Equipment', selected:muscle ? group : equipment,
    options:(muscle ? GROUP_FILTERS : EQUIPMENT_FILTERS).map(value => ({
      value, label:muscle ? (value === 'All' ? 'All muscles' : value) : equipmentLabel(value),
    })),
  });
}

export function pickWorkoutExercise(exercises, lastUsed) {
  let group = 'All', equipment = 'All equipment', filteredIds;
  const filtered = () => group !== 'All' || equipment !== 'All equipment';
  const filters = () => html`${choiceField({label:'Muscle',value:group === 'All' ? 'All muscles' : group,field:'muscle'})}
    ${choiceField({label:'Equipment',value:equipmentLabel(equipment),field:'equipment'})}`;
  const allowed = entry => canAddExercise(entry) && !variantAlreadyIn(exercises, entry) &&
    (!filteredIds || filteredIds.has(exerciseId(entry.name)));
  const pageSize = 24;
  let limit = pageSize, shown = new Map();
  const options = query => {
    const searching = !!query.trim();
    const recent = searching || filtered() ? [] : recentExerciseEntries(lastUsed).filter(allowed);
    const popular = searching || filtered() ? [] : popularExerciseEntries(allowed).filter(item=>!recent.some(r=>r.name===item.name)).slice(0, 5);
    const popularGroups = new Set(popular.map(item => item.movement.id));
    const matches = libraryMatches(query, group, equipment, allowed).filter(item => !popularGroups.has(item.movement.id) && !(item.exact && recent.some(r=>r.name===item.name)));
    shown = new Map();
    const row = (item, key) => {
      shown.set(key, item);
      return libraryResult(item, key, {quick:true});
    };
    return html`<div class="${filtered() ? 'exercise-library-results-head' : 'sr-only'}">
      <span role="status">${matches.length} ${matches.length === 1 ? 'match' : 'matches'}</span>
      ${filtered() ? html`<button type="button" class="link-btn" data-quick-reset>Reset filters</button>` : ''}
    </div>
      ${recent.length ? html`<h3 class="exercise-library-section">Favorites &amp; recent</h3>
        ${recent.slice(0,3).map(entry => row(exactEntry(entry), 'recent-' + entry.name))}
        ${recent.length > 3 ? html`<details class="exercise-library-recent"><summary>More recent exercises</summary>${recent.slice(3).map(entry => row(exactEntry(entry), 'recent-' + entry.name))}</details>` : ''}` : ''}
      ${popular.length ? html`<h3 class="exercise-library-section">Popular exercises</h3>${popular.map(item => row(item, 'popular-' + item.name))}` : ''}
      ${!searching && !filtered() && matches.length ? html`<h3 class="exercise-library-section">All exercises</h3>` : ''}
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
    </div><div class="exercise-library-filters">${filters()}</div>
    <div class="exercise-library-list" data-quick-results>${options('')}</div>`,
    onMount(sheet, close) {
      const search = sheet.querySelector('input'), results = sheet.querySelector('[data-quick-results]');
      const clear = sheet.querySelector('[data-quick-clear]');
      const update = () => {
        limit = pageSize;
        clear.hidden = !search.value;
        results.scrollTop = 0;
        render(results, options(search.value));
      };
      const filterBar = sheet.querySelector('.exercise-library-filters');
      function refreshFilters() {
        filteredIds = filtered() ? new Set(searchExerciseGuide('', {group,equipment}).map(id => exerciseId(guideCatalogEntry(id).name))) : null;
        render(filterBar, filters());
        update();
      }
      on(filterBar, 'click', '[data-choice]', async (_, button) => {
        const field = button.dataset.choice;
        const value = await chooseLibraryFilter(button, group, equipment);
        if (value === null || !button.isConnected) return;
        if (field === 'muscle') group = value;
        else equipment = value;
        refreshFilters();
        filterBar.querySelector('[data-choice="' + field + '"]')?.focus({preventScroll:true});
      });
      search.addEventListener('input', update);
      clear.addEventListener('click', () => { search.value = ''; update(); search.focus(); });
      results.addEventListener('click', async event => {
        if (event.target.closest('[data-quick-reset]')) {
          group = 'All';
          equipment = 'All equipment';
          refreshFilters();
          search.focus();
          return;
        }
        const preview = event.target.closest('[data-exercise-guide]');
        if (preview) {
          const button = preview.parentElement.querySelector('[data-quick-pick]');
          const item = button && shown.get(button.dataset.quickPick);
          if (!item) return;
          await openExerciseGuide({
            exerciseId:item.name, trigger:preview, allowed,
            async onSelect(id, previewAttachment, previewGrip) {
              const entry = guideCatalogEntry(id);
              if (!allowed(entry) || !preview.isConnected) return;
              const requested = previewAttachment || (id === exerciseId(item.name) ? item.attachment : null);
              const attachment = requested && acceptsGuideAttachment(entry,requested) ? requested : null;
              const choice = await configureLibraryExercise(preview, {...exactEntry(entry), attachment, grip:previewGrip}, allowed);
              if (choice && preview.isConnected) close(choice);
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
        const choice = await configureLibraryExercise(trigger, item, allowed);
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
  const selected=await chooseOption({trigger,title:family.name,subtitle:stationLabel(entry),onPreview:previewVersion,selected:family.variants.find(v=>v.name===preferred.name)?.name||entry.name,options:family.variants.map(v=>({value:v.name,label:sideLabel(v,family),description:v.unilateral&&['machine','plate-loaded machine'].includes(v.equipment)?(family.limb==='leg'?'Machine must support single-leg use':'Independent arms required'):''}))});
  if(!selected)return null;
  entry=family.variants.find(v=>v.name===selected);
 }else if(family?.variants.length===1)entry=family.variants[0];
 return entry;
}

