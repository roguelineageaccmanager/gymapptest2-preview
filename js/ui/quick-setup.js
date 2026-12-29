// First sign-in. Only the resume point is device-local. Answers use the
// existing account preferences and picture service, never a separate profile.
import { html, raw, replaceContent, avatar } from '../core/dom.js';
import { readText, writeText } from '../core/store.js';
import { state, saveSettings } from '../state.js';
import { account } from '../cloud/sync.js';
import { profilePicture, loadProfilePictures, prepareProfilePicture, saveProfilePicture } from '../cloud/profile-pictures.js';
import { locationById, switchLocation } from '../domain/locations.js';
import { COMMON_PLATES, cleanPlates, gymPlateInventory } from '../domain/load-equipment.js';
import { openSheet, markBusy } from './sheet.js';
import { icons } from './icons.js';
import { savedPlateList } from './plate-picker.js';

const pages = {gym:gymPage, plates:platePage, picture:picturePage, training:trainingPage, tools:toolsPage};
const steps = Object.keys(pages);
export const welcomeCount = steps.length;

export function welcomeStep(id) {
  if (!id || state.settings.quickSetupDone) return null;
  const saved = readText('welcome:' + id);
  // Keep the meaning of older three-page checkpoints.
  const legacy = {'step-0':'gym', 'step-1':'training', 'step-2':'tools'};
  const index = steps.indexOf(legacy[saved] ?? saved?.replace(/^step-/, ''));
  return index < 0 ? null : index;
}

function choices(name, label, options, value) {
  return html`<fieldset class="welcome-choice"><legend>${label}</legend>
    <div>${options.map(([id,text])=>html`<label>
      <input type="radio" name="${name}" value="${id}"${id === value ? raw(' checked') : ''}>
      <span>${text}</span></label>`)}
    </div>
  </fieldset>`;
}

const units = [['kg','kg'],['lb','lb']];

function gymPage({tr,chooseGym}) {
  const {locationId,weightUnit} = state.settings;
  return {
    icon:icons.pin, title:tr('Where do you train?','Wo trainierst du?'),
    body:html`<input type="hidden" name="locationId" value="${locationId || ''}">
      <div class="welcome-places">
        <button type="button" data-choose-gym aria-haspopup="dialog" aria-expanded="false">
          ${icons.search}<span><b data-gym-name></b><small data-address></small></span>${icons.edit}
        </button>
        <button type="button" data-other-gym>${icons.dumbbell}<b>${tr('Home or another gym','Zu Hause oder woanders')}</b>${icons.check}</button>
      </div>
      ${choices('weightUnit',tr('Show weights in','Gewichtseinheit'),units,weightUnit || 'kg')}`,
    mount(sheet) {
      const field = sheet.elements.locationId;
      const search = sheet.querySelector('[data-choose-gym]');
      const other = sheet.querySelector('[data-other-gym]');
      const select = id => {
        field.value = id || '';
        const gym = locationById(id);
        search.querySelector('[data-gym-name]').textContent = gym?.name || tr('Find your gym','Studio suchen');
        search.querySelector('[data-address]').textContent = gym?.address || tr('Search by name, district or street','Name, Bezirk oder Straße');
        search.setAttribute('aria-pressed',String(!!gym));
        other.setAttribute('aria-pressed',String(id === ''));
      };
      select(locationId);
      other.addEventListener('click',()=>select(''));
      search.addEventListener('click',async ()=>{
        if (search.getAttribute('aria-expanded') === 'true') return;
        search.setAttribute('aria-expanded','true');
        try {
          const id = await chooseGym(search,field.value,state.settings.passLocations || []);
          if (sheet.isConnected && id != null) select(id);
        } finally { search.setAttribute('aria-expanded','false'); }
      });
    },
    save(sheet) {
      const id = sheet.elements.locationId.value;
      if (state.settings.locationId !== locationId) return tr('Your gym changed. Reopen setup to continue.','Studio geändert. Öffne die Einrichtung erneut.');
      if (id !== locationId && (id || sheet.querySelector('[data-other-gym]').getAttribute('aria-pressed') === 'true')) {
        switchLocation(state.settings,id);
      }
      state.settings.weightUnit = sheet.elements.weightUnit.value;
    },
  };
}

const plateSizes = {kg:COMMON_PLATES, lb:[1.25,2.5,5,10,25,35,45,55,100]};
const gymKey = () => state.settings.locationId || 'other';
function platePage({tr}) {
  const gym = gymKey();
  const inventory = gymPlateInventory(state.settings);
  const site = state.settings.loadEquipment?.[gym];
  const place = locationById(gym)?.name || tr('Home or another gym','Zu Hause oder woanders');
  const page = {icon:icons.plate, title:tr('Which plates are available?','Welche Scheiben gibt es?')};
  // Counts describe the stock of each size. Never turn a counted set into
  // unlimited pairs by overwriting it with just a list of sizes.
  if (inventory.counts || inventory.plates?.some(n=>n<0.1 || n>100)) return {...page,
    body:html`<b>${place}</b>${savedPlateList(inventory)}
      <p class="muted small">${tr('Edit in Training → Weights.','Unter Training → Gewichte bearbeiten.')}</p>`};

  const hasLegacy = !site && Object.keys(state.settings.machineLoads || {}).length > 0;
  const fixedUnit = hasLegacy || !!site && Object.keys(site).some(key=>key!=='unit' && key!=='plates');
  const initialUnit = inventory.plates ? inventory.unit : site?.unit || (hasLegacy ? 'kg' : state.settings.weightUnit || 'kg');
  const drafts = new Map();
  let unit = initialUnit;
  const customLabel = tr('Other sizes','Weitere Größen');
  const skip = tr('Skip for now','Überspringen');
  const fields = () => {
    const sizes = plateSizes[unit];
    const saved = unit === initialUnit ? inventory.plates || [] : [];
    const {checked,custom} = drafts.get(unit) || {checked:saved,custom:saved.filter(n=>!sizes.includes(n)).join(' ')};
    return html`<div class="plate-options">${sizes.map(n=>html`
      <label class="plate-option">
        <input type="checkbox" name="plate" value="${n}"${checked.includes(n) ? raw(' checked') : ''}>
        ${icons.plate}<b>${n}<span class="sr-only"> ${unit}</span></b>
      </label>`)}</div>
      <label class="welcome-custom"><span>${customLabel} · ${unit}</span>
        <input type="text" name="custom" class="input" value="${custom}" placeholder="${unit === 'kg' ? '3.75  7.5' : '7.5  15'}" autocomplete="off">
      </label>`;
  };
  const draft = sheet => ({checked:new FormData(sheet).getAll('plate').map(Number),custom:sheet.elements.custom.value.trim()});
  return {...page,
    body:html`<div class="welcome-site">${icons.pin}<span>${place}</span></div>
      ${fixedUnit ? html`<b>${tr('Plate sizes','Scheibengrößen')} · ${initialUnit}</b>`
        : choices('plateUnit',tr('Unit on the plates','Einheit auf den Scheiben'),units,initialUnit)}
      <div data-plate-fields>${fields()}</div>`,
    mount(sheet) {
      const submit = sheet.querySelector('[type=submit]');
      function update() {
        const {checked,custom} = draft(sheet);
        submit.textContent = checked.length || custom ? tr('Next','Weiter') : skip;
        sheet.querySelector('.form-status').textContent = '';
      }
      sheet.addEventListener('input',event=>{
        if (event.target.name === 'plateUnit') {
          drafts.set(unit,draft(sheet));
          unit = event.target.value;
          replaceContent(sheet.querySelector('[data-plate-fields]'),fields());
        }
        update();
      });
      update();
    },
    save(sheet) {
      const {checked,custom} = draft(sheet);
      if (!checked.length && !custom) return;
      const extra = custom ? custom.split(/,\s+|[;\s]+/).map(value =>
        /^\d+(?:[.,]\d{1,2})?$/.test(value) ? Number(value.replace(',','.')) : NaN) : [];
      const values = [...new Set([...checked,...extra])];
      const sizes = cleanPlates(values);
      if (sizes.length !== values.length) {
        sheet.elements.custom.focus();
        return tr('Use 0.1–100 per plate. Separate sizes with spaces.','0,1–100 pro Scheibe. Größen mit Leerzeichen trennen.');
      }
      const current = state.settings.loadEquipment?.[gym];
      if (gymKey() !== gym || JSON.stringify(current) !== JSON.stringify(site) ||
          JSON.stringify(gymPlateInventory(state.settings)) !== JSON.stringify(inventory)) {
        return tr('Equipment changed. Go back and check your gym.','Geräte geändert. Gehe zurück und prüfe dein Studio.');
      }
      if (inventory.unit === unit && JSON.stringify(sizes) === JSON.stringify(inventory.plates)) return;
      // The kg size list can coexist with native lb bars and racks. Keep
      // their markings independent when the user edits just that list.
      if (!inventory.fromEquipment && unit === 'kg') {
        switchLocation(state.settings,state.settings.locationId || '',sizes);
      } else {
        state.settings.loadEquipment = {...state.settings.loadEquipment,[gym]:{...current,unit,plates:sizes}};
      }
    },
  };
}

function picturePage({owner,tr}) {
  const name = account.profile?.username || account.user.user_metadata?.username || '';
  let preview = '', preparing = false;
  return {
    icon:icons.camera, title:tr('Your profile picture','Dein Profilbild'),
    body:html`<div class="welcome-picture">
        <button type="button" data-choose-picture>
          <span class="welcome-avatar"><span data-preview></span><span class="welcome-camera">${icons.camera}</span></span>
          <span data-photo-label></span>
        </button>
        <input type="file" data-profile-picture-file accept="image/jpeg,image/png,image/webp" hidden>
        <button type="button" class="link-btn" data-discard-picture hidden>${tr('Discard change','Änderung verwerfen')}</button>
        <p class="small muted">${tr('Visible to people who can see your profile.','Sichtbar für alle, die dein Profil sehen dürfen.')}</p>
      </div>`,
    mount(sheet) {
      const file = sheet.querySelector('[data-profile-picture-file]');
      const choose = sheet.querySelector('[data-choose-picture]');
      const discard = sheet.querySelector('[data-discard-picture]');
      const next = sheet.querySelector('[type=submit]');
      const status = sheet.querySelector('.form-status');
      function paint() {
        if (!sheet.isConnected || sheet.dataset.busy || account.user?.id !== owner) return;
        const picture = preview || profilePicture(owner);
        replaceContent(sheet.querySelector('[data-preview]'),avatar(name,'lg',picture));
        sheet.querySelector('[data-photo-label]').textContent = picture ? tr('Change photo','Foto ändern') : tr('Choose photo','Foto auswählen');
        next.textContent = preview ? tr('Save photo','Foto speichern') : picture ? tr('Next','Weiter') : tr('Skip for now','Überspringen');
        discard.hidden = !preview;
        choose.disabled = next.disabled = discard.disabled = preparing;
      }
      choose.addEventListener('click',()=>{ if (!sheet.dataset.busy) file.click(); });
      discard.addEventListener('click',()=>{
        if (sheet.dataset.busy) return;
        preview = '';
        status.textContent = '';
        paint();
      });
      file.addEventListener('change',async ()=>{
        const selected = file.files?.[0];
        if (!selected || preparing || sheet.dataset.busy) return;
        file.value = '';
        preparing = true;
        status.textContent = tr('Preparing photo…','Foto wird vorbereitet…');
        paint();
        try {
          preview = await prepareProfilePicture(selected);
          status.textContent = '';
        } catch {
          status.textContent = tr('Choose a JPEG, PNG or WebP under 10 MB.','Wähle ein JPEG, PNG oder WebP unter 10 MB.');
        } finally { preparing = false; paint(); }
      });
      paint();
      if (!profilePicture(owner)) void loadProfilePictures([owner]).then(paint);
    },
    async save(sheet,button) {
      if (!preview) return;
      const reset = markBusy(sheet,button,tr('Saving…','Speichern…'));
      try { await saveProfilePicture(preview,owner); }
      catch { return tr('Photo not saved. Retry or discard the change to skip.','Foto nicht gespeichert. Erneut versuchen oder Änderung verwerfen.'); }
      finally { reset(); }
    },
  };
}

function trainingPage({tr}) {
  const s = state.settings;
  return {icon:icons.dumbbell, title:tr('Your training','Dein Training'),
    body:html`${choices('experience',tr('Lifting experience','Erfahrung im Krafttraining'),[
      ['new',tr('New','Neu')],['regular',tr('Regular','Regelmäßig')],['experienced',tr('Advanced','Erfahren')]
    ],s.experience)}
    ${choices('splitStatus',tr('Already have a routine?','Schon einen Trainingsplan?'),[
      ['existing',tr('Yes','Ja')],['none',tr('No','Nein')],['unsure',tr('Not sure','Unsicher')]
    ],s.splitStatus)}`,
    save(sheet) {
      const data = new FormData(sheet);
      for (const key of ['experience','splitStatus']) if (data.has(key)) state.settings[key] = data.get(key);
    }};
}

function toolsPage({tr}) {
  const s = state.settings;
  return {icon:icons.sliders, title:tr('Workout tools','Trainingshilfen'),
    body:html`${choices('entry',tr('Enter weights and reps','Gewicht und Wiederholungen'),[
      ['type',tr('Keyboard','Tastatur')],['scroll',tr('Scroll wheel','Drehrad')]
    ],s.weightPicker ? 'scroll' : 'type')}
    <label class="toggle">${icons.clock}<span>${tr('Rest timers','Pausentimer')}</span>
      <input type="checkbox" name="restTimers"${s.restTimers !== false ? raw(' checked') : ''}></label>`,
    save(sheet) {
      state.settings.weightPicker = sheet.elements.entry.value === 'scroll';
      state.settings.restTimers = sheet.elements.restTimers.checked;
    }};
}

export async function quickSetup({tr,chooseGym}) {
  const owner = account.user?.id;
  const current = () => owner && account.ready && owner === account.user?.id;
  if (!current() || state.settings.quickSetupDone || document.querySelector('.welcome-setup:not([inert])')) return;
  const key = 'welcome:' + owner;
  let index = welcomeStep(owner) ?? 0;
  while (current()) {
    const name = steps[index], page = pages[name]({tr,chooseGym,owner}), last = index === steps.length - 1;
    writeText(key, 'step-' + name);
    const result = await openSheet({
      title:page.title, fullScreen:true,
      className:'welcome-setup welcome-' + name + '-step', navigation:'close', settleHistory:true,
      onMount(sheet) {
        // Keep progress pinned while the question and its fields scroll together.
        const title = sheet.querySelector('.sheet-head h2');
        title.before(sheet.querySelector('.welcome-progress'));
        sheet.querySelector('.welcome-content').prepend(title);
        page.mount?.(sheet);
      },
      body:html`<div class="welcome-progress" role="progressbar" aria-label="${tr('Quick setup','Schnellstart')}"
          aria-valuemin="1" aria-valuenow="${index + 1}" aria-valuemax="${steps.length}">
          ${page.icon}
          ${steps.map((_,i)=>html`<span class="${i <= index ? 'on' : ''}"></span>`)}
          <small>${index + 1} / ${steps.length}</small>
        </div><div class="welcome-content">${page.body}</div>`,
      actions:[
        ...(index ? [{label:tr('Back','Zurück'),tone:'ghost',value:'back'}] : []),
        {label:last ? tr('Finish','Fertig') : tr('Next','Weiter'),tone:'primary',submit:true,
          async onClick(close,sheet,button) {
            if (!current() || sheet.inert || button.disabled) return;
            const error = await page.save?.(sheet,button);
            if (!current() || !sheet.isConnected || sheet.inert) return;
            if (error) { sheet.querySelector('.form-status').textContent = error; return; }
            if (last) state.settings.quickSetupDone = true;
            if (name !== 'picture') saveSettings();
            writeText(key, last ? '1' : 'step-' + steps[index + 1]);
            close('next');
          }}
      ]
    });
    if (!result || (result === 'next' && last)) break;
    index += result === 'back' ? -1 : 1;
  }
}
