import { html, on, raw, render, reducedMotion } from '../core/dom.js';
import { ATTACHMENTS, attachmentLabel, positionTitle, setupGripLabel, loggingPositions } from '../domain/attachments.js';
import { exerciseDisplayName } from '../domain/exercises.js';
import { workoutBadge } from '../domain/plan.js';
import {
  getExerciseGuide, guideCatalogueImages, guideCatalogEntry, guideEquipmentId, guideInstructionSource,
  guideVariantDetail, isSelectableGuideExercise,
} from '../domain/exercise-guide-data.js';
import { equipmentLabel, movementFor } from '../domain/movement-groups.js';
import { icons } from './icons.js';
import { exerciseTargets } from './setup-focus.js';
import { segTabs, resetSegTabs } from './seg-tabs.js';
import { openSheet } from './sheet.js';

let getGuideMedia, attachmentsFor;
let openEquipmentGuide;
let serial = 0;
const sourceSelector = 'img[data-guide-source]';
const processed = new WeakMap();
let artworkWired = false;
function wireArtwork() {
  if (artworkWired) return;
  artworkWired = true;
  const root = document.documentElement;
  const palette = () => {
    const css = getComputedStyle(root);
    return [css.getPropertyValue('--accent'),css.getPropertyValue('--text'),root.dataset.theme].join('|');
  };
  let colors = palette();
  new MutationObserver(() => {
    const next = palette();
    if (colors === next) return;
    colors = next;
    document.querySelectorAll(sourceSelector).forEach(img => {
      processed.get(img)?.output?.remove();
      processed.delete(img);
      cutout(img);
    });
  }).observe(root, {attributes:true, attributeFilter:['style','data-theme','class']});
  document.addEventListener('load', event => {
    if (event.target.matches?.(sourceSelector)) cutout(event.target);
  }, true);
  document.addEventListener('error', event => {
    const img = event.target;
    if (!img.matches?.('.exercise-guide-thumb, [data-setup-art]')) return;
    // The workout list may have cached only the small drawing before going offline.
    const fallback = img.dataset.guideFallback;
    if (fallback && fallback !== img.src) img.src = fallback;
    else img.hidden = true;
  }, true);
  // A keyed rerender can remove the generated canvas without reloading the image.
  // Restore it before paint, including for images already in the browser cache.
  new MutationObserver(records => {
    const images = new Set();
    for (const record of records) {
      if (record.type === 'attributes') {
        if (record.target.matches(sourceSelector) && !record.target.dataset.cutout) images.add(record.target);
        continue;
      }
      for (const node of record.addedNodes) {
        if (node.nodeType !== 1) continue;
        if (node.matches(sourceSelector)) images.add(node);
        else if (!node.matches('canvas')) node.querySelectorAll(sourceSelector).forEach(img => images.add(img));
      }
      if ([...record.removedNodes].some(node => node.matches?.('.guide-cutout'))) {
        const img = record.target.querySelector(':scope > ' + sourceSelector);
        if (img) images.add(img);
      }
    }
    images.forEach(cutout);
  }).observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:['src','data-cutout']});
}
export function localGuideSource(src) {
  if (!src?.startsWith(location.origin + '/') || !new URL(src).pathname.includes('/assets/guide/')) return '';
  wireArtwork();
  return raw(' data-guide-source');
}
const info = raw('<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></svg>');

// Agent B can wire the two optional modules after both patches are present.
// The local catalogue works without either integration.
export function configureExerciseGuide(dependencies = {}) {
  getGuideMedia = dependencies.getGuideMedia;
  attachmentsFor = dependencies.attachmentsFor;
  openEquipmentGuide = dependencies.openEquipmentGuide;
}

function sourceUrl(value, video = false) {
  const src = typeof value === 'string' ? value : value?.src ?? value?.url;
  if (!src || typeof src !== 'string') return '';
  try {
    const url = new URL(src, document.baseURI);
    if (url.username || url.password) return '';
    if (['http:', 'https:'].includes(url.protocol) && url.origin === location.origin) return url.href;
    if (!video && url.origin === 'https://raw.githubusercontent.com') return url.href;
  } catch { /* Invalid asset references do not prevent opening a guide. */ }
  return '';
}

function readMedia(key,attachment,grip) {
  try { return getGuideMedia?.('exercise',key,attachment,grip) || {}; }
  catch { return {}; }
}

function thumbnailFallback(art,src) {
  const thumb = sourceUrl(art?.thumbnail);
  return thumb && thumb !== src ? html` data-guide-fallback="${thumb}"` : '';
}

function iconSource(media, detail) {
  return sourceUrl((detail && !media?.representative && (media?.largeIcon || media?.images?.[0])) || media?.thumbnail);
}

export function setupArtwork(kind, key, attachment, { detail = false, closeup = false, grip } = {}) {
  if (kind === 'exercise' && attachment === 'none') attachment = undefined;
  const guide = kind === 'exercise' && getExerciseGuide(key);
  const id = guide ? guide.mediaKey : key;
  const showAttachmentOnly = kind === 'exercise' && attachment && !attachmentsFor?.(id).includes(attachment);
  const art = showAttachmentOnly ? getGuideMedia?.('attachment', attachment) : getGuideMedia?.(kind, id, attachment, grip);
  const src = closeup && art?.closeup ? sourceUrl(art.closeup) : iconSource(art,detail);
  const hands = closeup && art?.closeup && positionTitle(key) === 'Grip';
  return html`<span class="setup-art${hands ? ' setup-hand-detail' : ''}" data-key="art-${kind}-${id}-${attachment || 'standard'}-${grip || 'default'}" aria-hidden="true">${icons.dumbbell}${src
    ? html`<img data-setup-art data-key="setup-${src}"${localGuideSource(src)}${detail ? thumbnailFallback(art,src) : ''} src="${src}" alt="" loading="${detail ? 'eager' : 'lazy'}" decoding="async">` : ''}</span>`;
}

// Today, My workouts and Schedule share the saved badge or first exercise.
export function routineCover(name, first, settings) {
  const art = settings.workoutBadges?.[name]
    ? html`<span class="routine-mark">${workoutBadge(name,settings)}</span>`
    : first ? setupArtwork('exercise',first.name,first.attachment,{grip:first.grip}) : icons.dumbbell;
  return html`<span class="routine-cover" aria-hidden="true">${art}</span>`;
}

export function exerciseIcon(exercise, thumbnail = true, detail = false) {
  const name = typeof exercise === 'string' ? exercise : exercise.name;
  const guide = thumbnail && getGuideMedia ? getExerciseGuide(name) : null;
  const media = guide && readMedia(guide.mediaKey,attachmentsFor?.(guide.mediaKey).includes(exercise.attachment) ? exercise.attachment : undefined,exercise.grip);
  const thumb = media && iconSource(media,detail);
  return html`${info}${thumb ? html`<img class="exercise-guide-thumb" data-key="thumb-${thumb}"${localGuideSource(thumb)}${detail ? thumbnailFallback(media,thumb) : ''} src="${thumb}" alt="" width="40" height="40" loading="lazy" decoding="async" referrerpolicy="no-referrer">` : ''}`;
}

export function exerciseGuideButton(exercise, { thumbnail = false, detail = false } = {}) {
  const name = typeof exercise === 'string' ? exercise : exercise.name;
  return html`<button type="button" class="icon-btn exercise-guide-button" data-exercise-guide="${name}"
    aria-label="Exercise guide for ${exerciseDisplayName(name)}" aria-haspopup="dialog" title="Exercise guide">
    ${exerciseIcon(exercise, thumbnail, detail)}
  </button>`;
}

function mediaFor(guide,attachment,grip) {
  if (!guide) return { images:[], video:'' };
  const supply = readMedia(guide.mediaKey,attachment,grip);
  const pictures = source => (Array.isArray(source) ? source : []).slice(0,8).flatMap(item => {
    const src = sourceUrl(item);
    const alt = item?.alt || supply.alt;
    return src ? [{ src, alt:typeof alt === 'string' ? alt : '' }] : [];
  });
  if (supply.representative) return {images:pictures([supply.thumbnail]), equipmentOnly:true, video:''};
  const supplied = pictures(supply.images);
  const images = supplied.length ? supplied : pictures(guideCatalogueImages(guide.id));
  return { images, setup:supply.setup, video:sourceUrl(supply.video,true) };
}

const exerciseTitle = (guide, fallback) => guide ? exerciseDisplayName(guide.name) : fallback;
function positionLabel(index, length) {
  return length === 2 ? (index ? 'Finish position' : 'Start position') :
    length === 1 ? 'Exercise photo' : 'Position ' + (index + 1);
}

function exercisePhoto(image, label) {
  return html`<img data-key="photo-${image.src}"${localGuideSource(image.src)} src="${image.src}" alt="${image.alt || label}" width="360" height="300"
    decoding="async" loading="lazy" referrerpolicy="no-referrer">
    <span class="exercise-guide-media-error" hidden>Image unavailable</span>`;
}

// Remove the matte only after the browser has loaded a local guide image.
// Color the transparent artwork at display time so changing themes needs no extra image downloads.
function cutout(img) {
  if (!img.isConnected || !img.complete || !img.naturalWidth || !img.matches(sourceSelector)) return;
  const src = img.currentSrc || img.src;
  const saved = processed.get(img);
  if (saved?.src === src) {
    if (saved.output && saved.output.previousElementSibling !== img) img.after(saved.output);
    if (img.dataset.cutout !== saved.state) img.dataset.cutout = saved.state;
    return;
  }
  saved?.output?.remove();
  const fallback = () => {
    processed.set(img, {src, state:'fallback'});
    img.dataset.cutout = 'fallback';
  };
  const w = img.naturalWidth, h = img.naturalHeight;
  if (w !== h || w > 480) { fallback(); return; }
  const layer = document.createElement('canvas');
  layer.width = w;
  layer.height = h;
  const ctx = layer.getContext('2d');
  if (!ctx) { fallback(); return; }
  let pixels;
  try {
    ctx.drawImage(img,0,0);
    pixels = ctx.getImageData(0,0,w,h);
  } catch { fallback(); return; }
  const data = pixels.data, count = w*h;
  // Local WebPs already carry an alpha channel. Tint the midtones without
  // treating pale skin or shiny metal as background.
  const style = getComputedStyle(document.documentElement);
  const hex = style.getPropertyValue('--accent').trim();
  const accent = /^#[0-9a-f]{6}$/i.test(hex) ? hex.slice(1).match(/../g).map(x => parseInt(x,16)) : [128,128,128];
  const text = getComputedStyle(img.closest('.choice-option, .sheet') || img.parentElement).color.match(/\d+/g);
  const dark = text && Number(text[1]) > 145;
  let left = w, top = h, right = 0, bottom = 0;
  for (let i = 0; i < count; i++) {
    const p = i*4;
    if (!data[p+3]) continue;
    // Keep the renderer's antialiasing. A soft rim on dark pages follows
    // partial pixel coverage, including fine cables and the inside of a grip.
    const neighbours = dark ? (i%w ? data[p-1] : 255) + (i%w < w-1 ? data[p+7] : 255) +
      (i >= w ? data[p-4*w+3] : 255) + (i < count-w ? data[p+4*w+3] : 255) : 1020;
    const edge = Math.min(1, (1020 - neighbours) / 420);
    const v = data[p];
    if (data[p+3] >= 100) {
      const x = i % w, y = Math.floor(i / w);
      left = Math.min(left,x); right = Math.max(right,x);
      top = Math.min(top,y); bottom = Math.max(bottom,y);
    }
    const base = dark ? 27 + v*.87 : v;
    const tone = base + edge * Math.max(0, 205 - base);
    const strength = .07 + .46 * Math.sin(Math.PI * v / 255) + .12 * edge;
    for (let channel = 0; channel < 3; channel++) {
      data[p+channel] = tone * (1-strength) + accent[channel] * strength;
    }
  }
  ctx.putImageData(pixels,0,0);
  // A single bilinear reduction can lose an entire thin cable. Pre-filter
  // small drawings at display density and keep the full source for zoom.
  let output = layer;
  const target = img.closest('.plan-target-summary') ? 180 : img.closest('.guide-tile') ? 96 :
    img.closest('.choice-illustrated,.guide-preview-choice,.choice-badge,.guide-current-grip,.session-kit') ? 48 :
    img.closest('.guide-exercises-panel') ? 60 : img.matches('.guide-list-thumb, .exercise-guide-thumb') ? 48 : img.closest('.exercise-guide-photo') ? 180 : w;
  const thumbnail = img.matches('[data-setup-art], .exercise-guide-thumb, .guide-list-thumb');
  const inkSize = Math.max(right - left + 1, bottom - top + 1);
  // Keep the whole drawing, including handles and cables. Keep the guide's
  // paired start/finish frames at their original scale.
  // Keep the same scale for close and wide hands so their spacing stays comparable.
  const crop = thumbnail && inkSize > 0 && !img.closest('.setup-hand-detail') ? Math.min(w, Math.max(w * .55, inkSize + w * .09)) : w;
  const x = Math.max(0, Math.min(w - crop, (left + right + 1 - crop) / 2));
  const y = Math.max(0, Math.min(h - crop, (top + bottom + 1 - crop) / 2));
  const size = Math.min(w, Math.ceil(target * window.devicePixelRatio));
  if (size < w || crop < w) {
    const small = document.createElement('canvas');
    small.width = small.height = size;
    const brush = small.getContext('2d');
    if (brush) {
      brush.imageSmoothingQuality = 'high';
      brush.drawImage(layer,x,y,crop,crop,0,0,size,size);
      output = small;
    }
  }
  output.setAttribute('aria-hidden','true');
  output.className = 'guide-cutout';
  processed.set(img, {src, state:'ready', output});
  img.after(output);
  img.dataset.cutout = 'ready';
}

export function wireGuideArt(root) {
  root.querySelectorAll(sourceSelector).forEach(cutout);
}

function bindMediaErrors(root) {
  wireGuideArt(root);
  const mark = element => {
    const frame = element.closest('[data-guide-frame]');
    if (!frame) {
      if (element.matches('.guide-list-thumb')) element.hidden = true;
      return;
    }
    element.hidden = true;
    const message = frame.querySelector('.exercise-guide-media-error');
    if (message) message.hidden = false;
  };
  root.addEventListener('error', event => {
    if (event.target.matches?.('img,video')) mark(event.target);
  }, true);
  root.querySelectorAll('img').forEach(image => {
    if (image.complete && !image.naturalWidth) mark(image);
  });
}

function mediaOverview(media, name) {
  return html`${media.video ? html`<div class="exercise-guide-video" data-guide-frame>
      <video controls playsinline preload="none" src="${media.video}" aria-label="Demonstration of ${name}"></video>
      <p class="exercise-guide-media-error" hidden>Video unavailable</p>
    </div>` : ''}
    ${media.images.length ? html`<div class="exercise-guide-images">${media.images.length === 2 ? html`<span class="guide-direction" aria-hidden="true">${icons.chevron}</span>` : ''}${media.images.map((image,index) => {
      const label = media.equipmentOnly ? 'Equipment example' : media.setup ? (index ? 'Position' : 'Setup') : positionLabel(index,media.images.length);
      return html`<button type="button" class="btn exercise-guide-photo" data-guide-photo="${index}" data-guide-frame
        aria-label="Enlarge ${label.toLowerCase()} for ${name}">
        ${exercisePhoto(image, name + ' · ' + label)}<span class="exercise-guide-caption">${media.setup ? label : media.images.length === 2 ? (index ? 'Finish' : 'Start') : label}</span>
      </button>`;
    })}</div>` : ''}
    ${!media.images.length && !media.video ? html`<p class="exercise-guide-no-media muted">${icons.image} Demonstration unavailable</p>` : ''}`;
}

function photoViewer(images, name, first) {
  return openSheet({
    title:name, className:'exercise-guide-viewer', navigation:'back',
    body:html`<div class="exercise-guide-track no-swipe" tabindex="0" role="region" aria-label="Exercise photos">${images.map((image,index) => {
      const label = positionLabel(index,images.length);
      return html`<figure data-guide-frame>${exercisePhoto(image, name + ' · ' + label)}<figcaption>${label}</figcaption></figure>`;
    })}</div>
    ${images.length > 1 ? html`<div class="exercise-guide-photo-controls">
      <button type="button" class="icon-btn" data-guide-step="-1" aria-label="Previous photo">${icons.back}</button>
      <span data-guide-photo-count role="status">${first+1} of ${images.length}</span>
      <button type="button" class="icon-btn" data-guide-step="1" aria-label="Next photo">${icons.chevron}</button>
    </div>` : ''}`,
    onMount(sheet) {
      bindMediaErrors(sheet);
      const track = sheet.querySelector('.exercise-guide-track');
      const count = sheet.querySelector('[data-guide-photo-count]');
      const index = () => Math.min(images.length-1, Math.max(0,Math.round(track.scrollLeft / (track.clientWidth || 1))));
      const show = (next, instant = false) => track.scrollTo({
        left:Math.min(images.length-1,Math.max(0,next))*track.clientWidth,
        behavior:instant || reducedMotion() ? 'instant' : 'smooth',
      });
      const paint = () => {
        if (!count) return;
        const i = index();
        const label = (i+1) + ' of ' + images.length;
        if (count.textContent !== label) count.textContent = label;
        sheet.querySelector('[data-guide-step="-1"]').disabled = i === 0;
        sheet.querySelector('[data-guide-step="1"]').disabled = i === images.length-1;
      };
      on(sheet,'click','[data-guide-step]', (_,button) => show(index()+Number(button.dataset.guideStep)));
      track.addEventListener('keydown', event => {
        if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
        event.preventDefault();
        show(({ ArrowLeft:index()-1, ArrowRight:index()+1, Home:0, End:images.length-1 })[event.key]);
      });
      track.addEventListener('scroll',paint,{passive:true});
      requestAnimationFrame(() => { if (track.isConnected) { show(first,true); paint(); } });
    },
  });
}

function linkArt(kind, id) {
  const src = sourceUrl(getGuideMedia?.(kind,id)?.thumbnail);
  return src ? html`<img class="guide-list-thumb"${localGuideSource(src)} src="${src}" width="48" height="48" alt="" loading="lazy" decoding="async">` : '';
}

// A native control owns the full tap area and keyboard interaction. The visible
// copy can wrap without truncating long handle names or their illustrations.
function previewFields(setup, hardware) {
  if (!setup) return '';
  const {name,unilateral,attachment,grip} = setup;
  const positions = loggingPositions(name,attachment,unilateral);
  const field = (kind,title,choices,selected,art,label) => {
    if (!choices.length) return '';
    const empty = kind === 'attachment' ? 'Standard' : 'Choose';
    const value = selected && label(selected) ? selected : '';
    return html`<label class="guide-preview-choice" data-key="preview-${kind}">
      ${value ? art(value) : html`<span class="guide-preview-default" aria-hidden="true">${icons.sliders}</span>`}
      <span class="guide-preview-copy" aria-hidden="true"><small>${title}</small><b>${value ? label(value) : empty}</b></span>
      ${icons.down}
      <select ${kind==='attachment' ? html`data-guide-attachment` : html`data-guide-grip`} aria-label="${title}">
        <option value="">${empty}</option>
        ${value && !choices.includes(value) ? html`<option value="${value}" selected disabled>${label(value)}</option>` : ''}
        ${choices.map(id=>html`<option value="${id}" ${value===id ? 'selected' : ''}>${label(id)}</option>`)}
      </select>
    </label>`;
  };
  return html`${field('attachment','Attachment',hardware,attachment,id=>setupArtwork('attachment',id),
    id=>attachmentLabel(setup,id) || ATTACHMENTS[id])}
    ${field('grip',positionTitle(name),positions,grip,id=>setupArtwork('exercise',name,attachment,{grip:id,closeup:true}),
      id=>setupGripLabel({name,grip:id}))}`;
}

function setupFacts(actual) {
  const attachment = actual && attachmentLabel(actual);
  const grip = actual && setupGripLabel(actual);
  return html`${attachment && attachment!==ATTACHMENTS.none ? html`<div><dt>Attachment</dt>
      <dd class="guide-current-grip">${setupArtwork('attachment',actual.attachment)}${attachment}</dd></div>` : ''}
    ${grip ? html`<div><dt>${positionTitle(actual.name)}</dt><dd class="guide-current-grip">
      ${setupArtwork('exercise',actual.name,actual.attachment,{grip:actual.grip,closeup:true})}${grip}</dd></div>` : ''}`;
}

function equipmentPanel(guide, actual) {
  if (!guide) return '';
  const entry = guideCatalogEntry(guide.id);
  const gear = equipmentLabel(entry.equipment,movementFor(entry.name));
  const attachment = actual && attachmentLabel(actual);
  const grip = actual && setupGripLabel(actual);
  const equipmentRow = (kind,id,label) => openEquipmentGuide
    ? html`<button type="button" class="row-btn exercise-guide-link" data-guide-gear="${id}" data-guide-gear-kind="${kind}">${linkArt(kind,id)}<span>${label}</span>${icons.chevron}</button>`
    : html`<li>${label}</li>`;
  const related = new Map();
  for (const id of guide.variantIds) {
    const option = guideCatalogEntry(id);
    const equipment = guideEquipmentId(option.equipment);
    if (equipment && equipment !== 'other' && !guide.equipmentIds.includes(equipment)) {
      related.set(equipment, equipmentLabel(option.equipment,movementFor(option.name)));
    }
  }
  if (!guide.equipmentIds.length && !guide.attachmentIds.length && !attachment && !grip && !related.size) return '';
  return html`<dl class="exercise-guide-facts">${setupFacts(actual)}</dl>
    ${guide.equipmentIds.length ? html`<h3>Equipment</h3><ul class="exercise-guide-equipment">
      ${guide.equipmentIds.map(id => openEquipmentGuide ? html`<li>${equipmentRow('equipment',id,gear)}</li>` : equipmentRow('equipment',id,gear))}
    </ul>` : ''}
    ${guide.attachmentIds.length ? html`<h3>Compatible attachments</h3><ul class="exercise-guide-equipment">
      ${guide.attachmentIds.map(id => openEquipmentGuide ? html`<li>${equipmentRow('attachment',id,ATTACHMENTS[id])}</li>` : equipmentRow('attachment',id,ATTACHMENTS[id]))}
    </ul>` : ''}
    ${related.size ? html`<h3>Related equipment</h3><ul class="exercise-guide-equipment">
      ${[...related].map(([id,name]) => openEquipmentGuide ? html`<li>${equipmentRow('equipment',id,name)}</li>` : equipmentRow('equipment',id,name))}
    </ul>` : ''}`;
}

export async function openExerciseGuide({ exerciseId, trigger, onSelect, allowed = isSelectableGuideExercise, setup, label = 'Add exercise' }) {
  const initial = getExerciseGuide(exerciseId);
  let guide = initial;
  const history = [];
  const fallback = String(setup?.name || exerciseId || '').trim();
  if (!guide && !fallback) return null;
  if (trigger && (!trigger.isConnected || trigger.closest('[inert]'))) return null;
  trigger?.focus({ preventScroll:true });
  const key = 'exercise-guide-' + ++serial;
  const choices = () => guide && attachmentsFor ? attachmentsFor(guide.mediaKey) : [];
  const previews = new Map();
  const previewSetup = () => {
    if (!guide) return null;
    const saved = guide === initial ? setup : null;
    return previews.get(guide.id) || {name:guide.name, unilateral:saved?.unilateral,
      attachment:saved?.attachment==='none' ? undefined : saved?.attachment, grip:saved?.grip};
  };
  const pictures = () => {
    const current = previewSetup();
    return mediaFor(guide,choices().includes(current?.attachment) ? current.attachment : undefined,current?.grip);
  };
  const techniqueTitle = current => current?.attachment || current?.grip ? 'Standard setup instructions' : 'How to do it';
  let media = pictures(), allVariants = false;
  const canSelect = () => guide && onSelect && allowed(guideCatalogEntry(guide.id));
  const body = () => {
    const name = exerciseTitle(guide,fallback), source = guide && guideInstructionSource(guide.id);
    const variants = guide?.variantIds || [], visible = allVariants ? variants : variants.slice(0,8);
    const actual = previewSetup();
    const equipment = equipmentPanel(guide,actual);
    const overview = html`<div data-guide-pictures>${mediaOverview(media,name)}</div>
      <div class="guide-preview-fields">${previewFields(actual,choices())}</div>
      ${guide ? html`<div data-guide-targets aria-live="polite">${exerciseTargets(actual)}</div>` : html`<p class="muted">This custom exercise has no catalogue guide yet.</p>`}
      ${guide?.steps.length ? html`<h3 data-guide-technique>${techniqueTitle(actual)}</h3><ol class="exercise-guide-instructions">${guide.steps.map(step => html`<li>${step}</li>`)}</ol>` : ''}
      ${guide?.commonMistakes.length ? html`<details class="guide-notes"><summary>Common mistakes</summary><ul class="exercise-guide-instructions">${guide.commonMistakes.map(tip => html`<li>${tip}</li>`)}</ul></details>` : ''}
      ${source ? html`<a class="link-btn" href="${source}" target="_blank" rel="noopener noreferrer">Instruction source</a>` : ''}
      ${guide?.aliases.length ? html`<details class="guide-notes"><summary>Also called</summary><p class="muted">${guide.aliases.join(' · ')}</p></details>` : ''}`;
    const tabs = [{ label:'Overview', body:overview }];
    if (equipment) tabs.push({ label:'Equipment', body:equipment });
    if (visible.length) tabs.push({ label:'Variants', body:html`<ul class="exercise-guide-variants">${visible.map(id => html`<li>
        <button type="button" class="row-btn exercise-guide-link" data-guide-variant="${id}">
          ${linkArt('exercise',id)}<span class="row-main"><b>${exerciseTitle(getExerciseGuide(id),id)}</b><small>${guideVariantDetail(id)}</small></span>${icons.chevron}
        </button>
      </li>`)}
      </ul>${visible.length < variants.length ? html`<button type="button" class="btn btn-soft" data-guide-more>Show more variants</button>` : ''}` });
    return html`${history.length ? html`<button type="button" class="link-btn exercise-guide-back" data-guide-back>${icons.back} ${exerciseTitle(history.at(-1).guide,fallback)}</button>` : ''}
      ${tabs.length > 1 ? segTabs(key,tabs) : overview}`;
  };

  let selected;
  try {
    selected = await openSheet({
      title:exerciseTitle(guide,fallback), className:'exercise-guide-sheet', settleHistory:true,
      body:html`<div class="exercise-guide-content">${body()}</div>`,
      actions:onSelect ? [{label, tone:'primary', onClick(close) { if (canSelect()) close(guide.id); }}] : [],
      onMount(sheet) {
        bindMediaErrors(sheet);
        const content = sheet.querySelector('.exercise-guide-content');
        const actions = sheet.querySelector('.sheet-actions');
        if (actions) {
          actions.hidden = !canSelect();
          actions.querySelector('button').setAttribute('data-guide-select','');
        }
        const title = sheet.querySelector('.sheet-head h2');
        const paint = () => {
          render(content,body());
          if (actions) actions.hidden = !canSelect();
          title.textContent = exerciseTitle(guide,fallback);
        };
        const navigate = (next, restore) => {
          guide = next;
          media = pictures();
          allVariants = restore?.expanded ?? false;
          resetSegTabs(key);
          paint();
          const scroller = sheet.querySelector('.sheet-body');
          if (restore) {
            content.querySelectorAll('[data-seg-tab]')[restore.tab]?.click();
            scroller.scrollTop = restore.scroll;
            const previous = [...content.querySelectorAll('[data-guide-variant]')].find(el => el.dataset.guideVariant === restore.id);
            previous?.focus({ preventScroll:true });
            if (previous) return;
          }
          scroller.scrollTop = 0;
          title.tabIndex = -1;
          title.focus({ preventScroll:true });
        };
        on(content,'change','[data-guide-attachment], [data-guide-grip]', (_,select) => {
          if (!guide) return;
          const current = previewSetup();
          const value = select.value || undefined;
          const hardware = select.hasAttribute('data-guide-attachment');
          if (hardware && value && !choices().includes(value)) return;
          const attachment = hardware ? value : current.attachment;
          const positions = loggingPositions(current.name,attachment,current.unilateral);
          const grip = hardware ? current.grip : value;
          const next = {...current,attachment,grip:positions.includes(grip) ? grip : undefined};
          previews.set(guide.id,next);
          media = pictures();
          const heading = content.querySelector('[data-guide-technique]');
          if (heading) heading.textContent = techniqueTitle(next);
          render(content.querySelector('.guide-preview-fields'),previewFields(next,choices()));
          render(content.querySelector('[data-guide-pictures]'),mediaOverview(media,exerciseTitle(guide,fallback)));
          render(content.querySelector('[data-guide-targets]'),exerciseTargets(next));
          render(content.querySelector('.exercise-guide-facts'),setupFacts(next));
        });
        on(content,'click','[data-guide-variant]', (_,button) => {
          const next = getExerciseGuide(button.dataset.guideVariant);
          if (!next || next === guide) return;
          history.push({ guide, id:button.dataset.guideVariant, expanded:allVariants,
            tab:Number(content.querySelector('[data-seg-tab][aria-selected=true]').dataset.segTab),
            scroll:sheet.querySelector('.sheet-body').scrollTop });
          navigate(next);
        });
        on(content,'click','[data-guide-back]', () => { const state = history.pop(); if (state) navigate(state.guide,state); });
        on(content,'click','[data-guide-more]', () => {
          const first = content.querySelectorAll('[data-guide-variant]').length;
          allVariants = true;
          paint();
          content.querySelectorAll('[data-guide-variant]')[first]?.focus({ preventScroll:true });
        });
        on(content,'click','[data-guide-gear]', (_,button) => {
          button.focus({preventScroll:true});
          openEquipmentGuide?.({ kind:button.dataset.guideGearKind, id:button.dataset.guideGear, trigger:button });
        });
        on(content,'click','[data-guide-photo]', (_,button) => {
          const index = Number(button.dataset.guidePhoto);
          if (!media.images[index]) return;
          button.focus({preventScroll:true});
          void photoViewer(media.images,exerciseTitle(guide,fallback),index);
        });
      },
    });
  } finally { resetSegTabs(key); }
  if (selected && onSelect && (!trigger || trigger.isConnected) && allowed(guideCatalogEntry(selected))) {
    const current = previewSetup();
    await onSelect(selected,current?.attachment,current?.grip);
  }
  return selected;
}
