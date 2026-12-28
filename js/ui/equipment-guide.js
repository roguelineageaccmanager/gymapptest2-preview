import { localGuideSource, wireGuideArt } from './exercise-guide.js';
import { equipmentLabel } from '../domain/movement-groups.js';
import { exerciseDisplayName } from '../domain/exercises.js';
import { chooseLibraryFilter } from './exercise-picker.js';
import { html, fragment, replaceContent } from '../core/dom.js';
import { isMenuAttachment, setupAttachments } from '../domain/attachments.js';
import { EQUIPMENT_GUIDE_CATEGORIES, getEquipmentExercises, getEquipmentGuide, searchEquipmentGuide } from '../domain/equipment-guide-data.js';
import { guideMuscleLabel, guideCatalogEntry, isSelectableGuideExercise } from '../domain/exercise-guide-data.js';
import { GYM_BASICS } from '../domain/gym-basics.js';
import { icons } from './icons.js';
import { resetSegTabs, segTabs } from './seg-tabs.js';
import { openSheet } from './sheet.js';

const sections = ['exercises', 'equipment', 'basics'];
const tabKey = 'equipment-guide-library';
const comparison = ['weight-stack-machine', 'plate-loaded-machine'];

function mediaUrl(value) {
  if (typeof value !== 'string' || !value.trim()) return null;
  try {
    const url = new URL(value, document.baseURI);
    return url.protocol === 'https:' || (url.protocol === 'http:' && url.origin === location.origin)
      ? url.href : null;
  } catch { return null; }
}

function guidePhoto(record, getGuideMedia, detail) {
  try {
    const media = getGuideMedia?.(record.kind, record.mediaKey);
    const images = Array.isArray(media?.images) ? media.images : [];
    const variants = detail ? [...images, media?.thumbnail] : [media?.thumbnail, ...images];
    for (const candidate of variants) {
      const url = mediaUrl(typeof candidate === 'string' ? candidate : candidate?.src ?? candidate?.url);
      if (url) return { url, alt: candidate?.alt || media?.alt || record.name };
    }
  } catch { /* Optional media must not prevent equipment identification. */ }
  return null;
}

function illustration(record, integrations, detail = false) {
  const photo = guidePhoto(record, integrations.getGuideMedia, detail);
  return html`<span class="guide-visual" data-guide-visual data-shape="${record.shape}">
    <span class="guide-drawing" aria-hidden="true"><i></i><i></i><i></i></span>
    ${photo ? html`<img${localGuideSource(photo.url)} src="${photo.url}" alt="${detail ? photo.alt : ''}" decoding="async" loading="${detail ? 'eager' : 'lazy'}">` : ''}
  </span>`;
}

function settlePhoto(img) {
  if (!img.complete) return;
  if (!img.naturalWidth) img.remove();
  else img.parentElement?.setAttribute('data-photo-ready', '');
}

function wirePhotos(sheet) {
  wireGuideArt(sheet);
  const update = event => {
    if (event.type === 'error' && event.target.matches?.('.guide-list-thumb')) event.target.hidden = true;
    if (event.target.matches?.('[data-guide-visual] > img')) settlePhoto(event.target);
  };
  sheet.addEventListener('load', update, true);
  sheet.addEventListener('error', update, true);
  sheet.querySelectorAll('[data-guide-visual] > img').forEach(settlePhoto);
}

const relatedButton = record => html`<button type="button" class="btn btn-soft guide-related"
  data-guide-kind="${record.kind}" data-guide-id="${record.id}">${record.name}</button>`;

function detailLinks(sheet, integrations) {
  sheet.addEventListener('click', event => {
    const trigger = event.target.closest('[data-guide-kind][data-guide-id]');
    if (trigger) void openEquipmentGuide({ kind: trigger.dataset.guideKind, id: trigger.dataset.guideId, trigger, integrations });
    const preview = event.target.closest('[data-guide-exercise]');
    // Informational only. The workout picker owns the optional onSelect callback.
    if (preview) integrations.openExerciseGuide?.({ exerciseId: preview.dataset.guideExercise, trigger: preview });
  });
}

function exerciseRow(item, canOpen, integrations, library = false) {
  const guide = integrations.getExerciseGuide?.(item.id);
  const photo = guide && guidePhoto({kind:'exercise', mediaKey:guide.mediaKey}, integrations.getGuideMedia, false);
  const muscle = guide?.primaryMuscles?.map(guideMuscleLabel).join(', ');
  const name = library ? exerciseDisplayName(item.name) : item.name;
  const equipment = library && guideCatalogEntry(item.id)?.equipment;
  const gear = equipment && equipment !== 'other' ? equipmentLabel(equipment) : '';
  return html`<li>${canOpen
    ? html`<button type="button" class="row-btn guide-exercise" data-guide-exercise="${item.id}" aria-haspopup="dialog">
        ${photo ? html`<img class="guide-list-thumb"${localGuideSource(photo.url)} src="${photo.url}" alt="" loading="lazy" decoding="async" width="54" height="54">` : ''}
        <span class="guide-list-copy">${name}${muscle || gear ? html`<small>${muscle ? html`<span>${muscle}</span>` : ''}${muscle && gear ? ' · ' : ''}${gear || ''}</small>` : ''}</span>${library ? '' : icons.chevron}</button>`
    : html`<span class="guide-exercise-name">${item.name}</span>`}</li>`;
}

function exerciseInfo(item, integrations) {
  if (!integrations.getExerciseGuide) return item;
  const guide = integrations.getExerciseGuide(item.id);
  return { ...item, name: guide?.name || item.name, available: Boolean(guide) };
}

/** Opens a read-only equipment or attachment reference sheet. */
export function openEquipmentGuide({ kind, id, trigger, integrations = {} } = {}) {
  const record = getEquipmentGuide(kind, id);
  trigger?.focus({ preventScroll: true });
  if (!record) {
    const inGuide = trigger?.closest('.guide-sheet');
    return openSheet({
      title: 'Guide details unavailable', navigation: inGuide ? 'back' : 'close',
      className: 'guide-sheet',
      body: html`<p class="sheet-text">Browse equipment or attachments to find a matching item.</p>`,
      actions: inGuide ? [] : [{ label: 'Browse equipment', value: 'browse' }],
    }).then(choice => {
      if (choice === 'browse') return openGuideLibrary({ trigger, integrations });
    });
  }
  const exercises = getEquipmentExercises(record, setupAttachments).filter(item => isSelectableGuideExercise(guideCatalogEntry(item.id))).map(item => exerciseInfo(item, integrations));
  const related = [
    ...(record.relatedEquipment ?? (kind === 'attachment' ? ['cable'] : [])).map(key => getEquipmentGuide('equipment', key)),
    ...record.relatedAttachments.filter(isMenuAttachment).map(key => getEquipmentGuide('attachment', key)),
  ].filter(Boolean);
  const canPreview = typeof integrations.openExerciseGuide === 'function';
  return openSheet({
    title: record.name, subtitle: EQUIPMENT_GUIDE_CATEGORIES[record.category], className: 'guide-sheet guide-detail',
    navigation: trigger?.closest('.sheet') ? 'back' : 'close',
    body: html`<div class="guide-detail-content">
      ${illustration(record, integrations, true)}
      <p class="sheet-text">${record.purpose}</p>
      <section><h3>How to spot it</h3>
        <ul class="guide-cues">${record.cues.map(cue => html`<li>${cue}</li>`)}</ul>
      </section>
      ${kind === 'attachment'
        ? html`<section><h3>Grip or fit</h3><p>${record.grip}</p></section>`
        : html`<section><h3>Adjustments</h3><p>${record.adjustments}</p></section>
          <section><h3>Resistance</h3><p>${record.resistance}</p></section>`}
      ${record.logging ? html`<section><h3>In Gym Tracker</h3><p>${record.logging}</p></section>` : ''}
      ${exercises.length ? html`<section><h3>Compatible exercises</h3>
        ${canPreview ? '' : html`<p class="muted">Exercise previews are unavailable here.</p>`}
        <ul class="guide-exercise-list">${exercises.map(item => exerciseRow(item, canPreview && item.available !== false, integrations))}</ul>
      </section>` : ''}
      ${related.length ? html`<section><h3>Similar equipment and attachments</h3>
        <div class="guide-related-list">${related.map(relatedButton)}</div>
      </section>` : ''}
    </div>`,
    onMount(sheet) { wirePhotos(sheet); detailLinks(sheet, integrations); },
  });
}

function compareLoading(trigger, integrations) {
  trigger.focus({ preventScroll: true });
  return openSheet({
    title: 'Compare loading', className: 'guide-sheet guide-detail', navigation: 'back',
    body: html`<p class="sheet-text">A stack and loading pegs describe how resistance is selected. A cable describes how the pull is transmitted. A cable station can use a stack.</p>
      <div class="guide-comparison">${comparison.map(id => {
        const record = getEquipmentGuide('equipment', id);
        return html`<section>${illustration(record, integrations, true)}
          <h3>${record.name}</h3><p>${record.cues[0]}</p><p>${record.resistance}</p></section>`;
      })}</div>`,
    onMount: wirePhotos,
  });
}

function searchField(name, key) {
  return html`<label class="guide-search">
    <span class="sr-only">${name}</span>${icons.search}
    <input type="search" class="input" placeholder="${name}" data-guide-search="${key}" autocomplete="off">
  </label>`;
}

function equipmentPanel() {
  return html`<div class="guide-equipment-panel">
    ${searchField('Search equipment', 'equipment')}
    <div class="guide-filters" role="group" aria-label="Equipment categories">
      ${[['', 'All equipment'], ...Object.entries(EQUIPMENT_GUIDE_CATEGORIES)].map(([key, label]) => html`
        <button type="button" class="chip${key ? '' : ' on'}" data-guide-category="${key}" aria-pressed="${key ? 'false' : 'true'}">${label}</button>`)}
    </div>
    <button type="button" class="link-btn guide-compare" data-guide-compare>Compare machine loading</button>
    <div class="guide-results" data-equipment-results></div>
    <span class="sr-only" role="status" data-guide-count></span>
  </div>`;
}

function exercisesPanel(integrations) {
  return typeof integrations.searchExerciseGuide === 'function'
    ? html`<div class="guide-exercises-panel">${searchField('Search exercises', 'exercises')}
        <div class="guide-exercise-filters">
          <button type="button" class="input" data-choice="muscle" aria-haspopup="dialog" aria-expanded="false"><span>All muscles</span>${icons.down}</button>
          <button type="button" class="input" data-choice="equipment" aria-haspopup="dialog" aria-expanded="false"><span>All equipment</span>${icons.down}</button>
        </div>
        <div class="guide-result-head"><span role="status" data-guide-exercise-count></span>
          <button type="button" class="link-btn" data-guide-reset hidden>Reset</button></div>
        <div data-exercise-results></div>
        <button type="button" class="btn btn-soft" data-guide-next hidden>Show more exercises</button>
      </div>`
    : html`<p class="guide-empty">Exercise previews and search are unavailable here. You can still browse equipment and learn the basics.</p>`;
}

function basicsPanel() {
  return html`<div class="guide-articles">${GYM_BASICS.map(topic => html`
    <details class="guide-article"><summary><span>${topic.title}</span>${icons.down}</summary>
      <div><p>${topic.body}</p>
        ${topic.action === 'compare' ? html`<button type="button" class="btn btn-soft" data-guide-compare>Compare machine loading</button>` : ''}
        ${topic.action === 'attachments' ? html`<button type="button" class="btn btn-soft" data-guide-attachments>Browse attachments</button>` : ''}
      </div>
    </details>`)}</div>`;
}

// Keep related handles, ropes and bars adjacent regardless of the order art was added.
const attachmentOrder = [
  'handle','softhandle','handles','rope','longrope','singlerope',
  'bar','ezbar','vbar','latbar','ergowideover','neutralhandle','mediumhandle','widehandle',
  'cuff','ankle','hipbelt','headharness',
];

function renderEquipment(sheet, integrations) {
  const results = sheet.querySelector('[data-equipment-results]');
  const query = sheet.querySelector('[data-guide-search=equipment]').value;
  const category = sheet.querySelector('[data-guide-category][aria-pressed=true]').dataset.guideCategory;
  const records = searchEquipmentGuide(query, category).filter(item => item.kind !== 'attachment' || isMenuAttachment(item.id));
  const rank = item => item.kind === 'attachment' ? attachmentOrder.indexOf(item.id) : -1;
  records.sort((a,b) => rank(a) - rank(b));
  const prefix = sheet.querySelector('.sheet-body').id;
  replaceContent(results, records.length ? html`<ul class="guide-grid">${records.map(record => {
    const cueId = prefix + '-' + record.kind + '-' + record.id;
    return html`<li><button type="button" class="guide-tile" data-guide-kind="${record.kind}" data-guide-id="${record.id}"
      aria-label="${record.name}" aria-describedby="${cueId}">
      ${illustration(record, integrations)}
      <span class="guide-tile-name">${record.name}</span>
      <span class="guide-tile-cue" id="${cueId}">${record.cues[0]}</span>
    </button></li>`;
  })}</ul>` : html`<p class="guide-empty">No matches. Try a shorter search or choose a different category.</p>`);
  results.querySelectorAll('img').forEach(settlePhoto);
  sheet.querySelector('[data-guide-count]').textContent = records.length + (records.length === 1 ? ' guide found' : ' guides found');
}

function wireExerciseSearch(sheet, integrations) {
  const field = sheet.querySelector('[data-guide-search=exercises]');
  if (!field) return;
  const results = sheet.querySelector('[data-exercise-results]');
  const muscle = sheet.querySelector('[data-choice=muscle]');
  const gear = sheet.querySelector('[data-choice=equipment]');
  const reset = sheet.querySelector('[data-guide-reset]');
  const more = sheet.querySelector('[data-guide-next]');
  const count = sheet.querySelector('[data-guide-exercise-count]');
  const pageSize = 24;
  let version = 0, searched = false, group = 'All', equipment = 'All equipment';
  const search = async (append = false) => {
    searched = true;
    const current = ++version;
    const offset = append ? results.querySelectorAll('li').length : 0;
    more.disabled = true;
    const query = field.value.trim();
    muscle.querySelector('span').textContent = group === 'All' ? 'All muscles' : group;
    gear.querySelector('span').textContent = equipmentLabel(equipment);
    reset.hidden = !query && group === 'All' && equipment === 'All equipment';
    try {
      const found = await integrations.searchExerciseGuide(query,{group,equipment,offset,limit:pageSize+1});
      if (current !== version || !results.isConnected) return;
      const items = (Array.isArray(found) ? found : [])
        .filter(item => typeof item?.id === 'string' && typeof item.name === 'string');
      more.hidden = items.length <= pageSize;
      const rows = items.slice(0,pageSize).map(item=>exerciseRow(item, Boolean(integrations.openExerciseGuide), integrations, true));
      if (append) {
        const list = results.querySelector('ul');
        list.append(fragment(html`${rows}`));
        list.children[offset]?.querySelector('button')?.focus({preventScroll:true});
      } else {
        replaceContent(results, rows.length ? html`<ul class="guide-exercise-list">${rows}</ul>`
          : html`<p class="guide-empty">No matches. Try another name or reset the filters.</p>`);
      }
      const total = offset + rows.length;
      count.textContent = total + (more.hidden ? (total === 1 ? ' exercise' : ' exercises') : ' exercises shown');
    } catch {
      if (current !== version || !results.isConnected) return;
      more.hidden = true;
      count.textContent = '';
      replaceContent(results, html`<p class="guide-empty">Exercise search is unavailable right now.</p>`);
    } finally {
      if (current === version) more.disabled = false;
    }
  };
  for (const button of [muscle,gear]) button.addEventListener('click',async ()=>{
    const value = await chooseLibraryFilter(button,group,equipment);
    if (!value || !sheet.isConnected) return;
    if (button === muscle) group = value;
    else equipment = value;
    void search();
  });
  reset.addEventListener('click',()=>{
    group = 'All';
    equipment = 'All equipment';
    field.value = '';
    void search();
    field.focus();
  });
  more.addEventListener('click',()=>void search(true));
  field.addEventListener('input',()=>void search());
  field.addEventListener('keydown', event => {
    if (event.key === 'Enter') {
      event.preventDefault();
      results.querySelector('[data-guide-exercise]')?.focus();
    }
  });
  sheet.addEventListener('click', event => {
    if (!searched && event.target.closest('[data-seg-tab="0"]')) void search();
  });
  sheet.addEventListener('focusin', event => {
    if (!searched && event.target.matches('[data-seg-tab="0"][aria-selected="true"]')) void search();
  });
  if (sheet.querySelector('[data-seg-tab="0"]').getAttribute('aria-selected') === 'true') void search();
}

/** Opens the optional library. Provide integrations only from the entry point
 *  that owns the exercise guide and media bindings. */
export function openGuideLibrary({ section = 'equipment', trigger, integrations = {} } = {}) {
  const initial = sections.includes(section) ? section : 'equipment';
  trigger?.focus({ preventScroll: true });
  resetSegTabs(tabKey);
  return openSheet({
    title: 'Exercise Guide', className: 'guide-sheet guide-library', navigation: 'close',
    body: segTabs(tabKey, [
      { label: 'Exercises', body: exercisesPanel(integrations) },
      { label: 'Equipment', body: equipmentPanel() },
      { label: 'Basics', body: basicsPanel() },
    ]),
    onMount(sheet) {
      const group = sheet.querySelector('[role=tablist]');
      group.setAttribute('aria-label', 'Exercise Guide sections');
      const prefix = sheet.querySelector('.sheet-body').id;
      for (const [index, section] of sections.entries()) {
        const tab = sheet.querySelector(`[data-seg-tab="${index}"]`);
        const panel = sheet.querySelector(`[data-seg-panel="${index}"]`);
        tab.id = prefix + '-tab-' + section;
        panel.id = prefix + '-panel-' + section;
        tab.setAttribute('aria-controls', panel.id);
        panel.setAttribute('aria-labelledby', tab.id);
        panel.removeAttribute('aria-label');
      }
      const selectSection = section => sheet.querySelector(`[data-seg-tab="${sections.indexOf(section)}"]`).click();
      selectSection(initial);
      group.querySelector('[aria-selected=true]').setAttribute('autofocus', '');
      wirePhotos(sheet);
      detailLinks(sheet, integrations);
      wireExerciseSearch(sheet, integrations);
      renderEquipment(sheet, integrations);
      sheet.querySelector('[data-guide-search=equipment]').addEventListener('input', () => renderEquipment(sheet, integrations));
      const selectCategory = button => {
        sheet.querySelectorAll('[data-guide-category]').forEach(option => {
          option.classList.toggle('on', option === button);
          option.setAttribute('aria-pressed', String(option === button));
        });
        renderEquipment(sheet, integrations);
      };
      sheet.addEventListener('click', event => {
        const category = event.target.closest('[data-guide-category]');
        if (category) {
          selectCategory(category);
          category.scrollIntoView({ block:'nearest', inline:'nearest' });
        }
        const compare = event.target.closest('[data-guide-compare]');
        if (compare) void compareLoading(compare, integrations);
        if (event.target.closest('[data-guide-attachments]')) {
          selectSection('equipment');
          const attachments = sheet.querySelector('[data-guide-category=attachments]');
          sheet.querySelector('[data-guide-search=equipment]').value = '';
          selectCategory(attachments);
          attachments.focus();
        }
      });
    },
  });
}
