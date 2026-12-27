import { html, raw, replaceContent } from '../core/dom.js';
import { readText, writeText } from '../core/store.js';
import { state, saveSettings } from '../state.js';
import { account, setPublicProfile } from '../cloud/sync.js';
import { locations, locationById, switchLocation } from '../domain/locations.js';
import { PALETTES, paletteAppearance, applyAppearance, usesGlassSurfaces } from '../domain/appearance.js';
import { applyTheme } from './theme.js';
import { openSheet, markBusy, confirmDialog } from './sheet.js';
import { icons } from './icons.js';
import { gymPlateInventory } from '../domain/load-equipment.js';
import { plateFields, readPlateFields, savedPlateList } from './plate-picker.js';

export const tr = (en,de) => state.settings.language === 'de' ? de : en;
export function applyLanguage() {
  document.documentElement.lang = tr('en','de-AT');
  const labels = {today:tr('Today','Heute'),stats:tr('Stats','Statistik'),diet:tr('Meals','Essen'),crew:tr('Friends','Freunde')};
  for (const [tab,label] of Object.entries(labels)) {
    const node = document.querySelector('#bottomNav [data-page="'+tab+'"] > span:not(.badge)');
    if (node) node.textContent=label;
  }
}
const selected = yes => yes ? raw(' selected') : '';
const option = (id,name,value) => html`<option value="${id}"${selected(id === value)}>${name}</option>`;
export function locationField(shared = false) {
  const active = state.settings.locationId;
  const districts = [...new Set(locations.map(g => g.district))];
  return html`<label class="field"><span>${shared ? tr('Share gym with this date’s audience','Studio beim Treffen anzeigen') : tr('Gym in Graz','Studio in Graz')}</span>
    <select class="input" name="locationId">
      <option value="">${shared ? tr('No location shared','Kein Standort') : tr('Other / no gym','Anderes / kein Studio')}</option>
      ${districts.map(d => html`<optgroup label="${d}">${locations.filter(g => g.district === d).map(g =>
        option(g.id, g.name + (shared && g.id === active ? tr(' (my gym)',' (mein Studio)') : ''), shared ? '' : active))}</optgroup>`)}
    </select></label>`;
}
function welcomeStep(id) {
  const match = id && /^step-([012])$/.exec(readText('welcome:' + id));
  return match ? Number(match[1]) : null;
}

export function preferenceCard() {
  const pending = welcomeStep(account.user?.id);
  const step = state.settings.setupStep || 0;
  const resume = step > 0 && step < 9;
  return html`<section class="settings-destinations settings-menu" data-key="personal-setup" aria-labelledby="setup-heading">
    <h2 id="setup-heading">${tr('Your setup','Deine Einstellungen')}</h2>
    ${pending === null ? '' : html`<button type="button" class="row row-btn" data-pref="welcome"><span>${icons.bolt}<span class="settings-menu-text">
      <b>${tr('Resume quick setup','Schnellstart fortsetzen')}</b>
      <small>${tr('Step ','Schritt ') + (pending + 1)} / 3</small></span></span>${icons.chevron}</button>`}
    <button type="button" class="row row-btn" data-pref="gym"><span>${icons.dumbbell}<span class="settings-menu-text">
      <b>${locationById(state.settings.locationId)?.name || tr('Choose gym','Studio wählen')}</b>
      <small>${tr('Membership and plate sizes','Mitgliedschaft und Scheiben')}</small></span></span>${icons.edit}</button>
    <button type="button" class="row row-btn" data-pref="setup"><span>${icons.sliders}<span class="settings-menu-text">
      <b>${resume ? tr('Resume setup','Einrichtung fortsetzen') : tr('Personal setup','Persönliche Einrichtung')}</b>
      <small>${resume ? tr('Step ','Schritt ') + (step + 1) + ' / 9' : tr('Experience, goals and preferences','Erfahrung, Ziele und Vorlieben')}</small></span></span>${icons.edit}</button>
  </section>`;
}
function findGym(current, pass) {
  const title = tr('Find a gym','Studio suchen');
  const label = tr('Name, street or district','Name, Straße oder Bezirk');
  const normalize = text => text.toLowerCase().normalize('NFD').replace(/\p{M}/gu,'').replaceAll('ß','ss');
  const gyms = [{id:'',name:tr('Other / no gym','Anderes / kein Studio')}, ...locations];
  return openSheet({
    title, className:'gym-search', navigation:'back', settleHistory:true,
    body:html`<input type="search" class="input" placeholder="${label}" aria-label="${label}" autofocus autocomplete="off">
      <div data-gym-results>${gyms.map(g => html`
        <button type="button" class="row row-btn" data-gym-result="${g.id}" aria-current="${current === g.id ? 'true' : 'false'}">
          <span class="row-main"><b>${g.name}</b>
            ${g.id ? html`<small>${g.district} · ${g.address}${pass.has(g.id) ? tr(' · My pass',' · Meine Mitgliedschaft') : ''}</small>` : ''}
          </span>${current === g.id ? icons.check : ''}
        </button>`)}
      </div>
      <p class="muted small" role="status" hidden>${tr('No gyms found.','Keine Studios gefunden.')}</p>`,
    onMount(sheet,close) {
      const field = sheet.querySelector('input');
      const results = [...sheet.querySelectorAll('[data-gym-result]')];
      const names = results.map(row => normalize(row.textContent));
      field.addEventListener('input', () => {
        const words = normalize(field.value).trim().split(/\s+/);
        results.forEach((row,i) => { row.hidden = !words.every(word => names[i].includes(word)); });
        sheet.querySelector('[role=status]').hidden = results.some(row => !row.hidden);
      });
      results.forEach(row => row.addEventListener('click', () => close(row.dataset.gymResult)));
    }
  });
}
function gymBody() {
  const pass = state.settings.passLocations || [];
  return html`<div class="gym-lookup">${locationField()}
      <button type="button" class="icon-btn" data-find-gym aria-label="${tr('Find a gym','Studio suchen')}" aria-haspopup="dialog">${icons.search}</button>
    </div><p class="muted small" data-address></p>
    <details><summary>${tr('Locations covered by my pass','Studios in meiner Mitgliedschaft')}</summary>
      <p class="muted small">${tr('Select only locations included in your membership.','Wähle nur Studios, die dein Vertrag abdeckt.')}</p>
      ${locations.map(g => html`<label class="toggle"><input type="checkbox" name="pass" value="${g.id}"${pass.includes(g.id) ? raw(' checked') : ''}><span>${g.name}</span></label>`)}
    </details>
    <details><summary data-plate-title></summary>
      <div data-inventory></div>
    </details>`;
}
function mountGym(sheet) {
  const s = state.settings, select = sheet.elements.locationId;
  sheet.querySelector('[data-find-gym]').addEventListener('click', async () => {
    const pass = new Set(new FormData(sheet).getAll('pass'));
    const id = await findGym(select.value,pass);
    if (id == null || !sheet.isConnected || id === select.value) return;
    select.value = id;
    select.dispatchEvent(new Event('change',{bubbles:true}));
  });
  function address() {
    const id = select.value;
    const covered = [...sheet.querySelectorAll('[name=pass]:checked')].some(input=>input.value === id);
    sheet.querySelector('[data-address]').textContent = (locationById(id)?.address || '') + (covered ? tr(' · My pass',' · Meine Mitgliedschaft') : '');
  }
  sheet.querySelectorAll('[name=pass]').forEach(input=>input.addEventListener('change',address));
  function show() {
    address();
    const id = select.value;
    const inventory = gymPlateInventory(s,id);
    sheet.querySelector('[data-plate-title]').textContent = tr('Available plates','Verfügbare Scheiben') + ' (' + inventory.unit + ')';
    replaceContent(sheet.querySelector('[data-inventory]'), inventory.fromEquipment ? html`
      ${savedPlateList(inventory)}
      <p class="muted small">${tr('Edit these plates in Plan → Training → Weights → Weight units and equipment.',
        'Scheiben unter Plan → Training → Gewichte → Gewichtseinheiten und Geräte ändern.')}</p>` : html`
      <p class="muted small">${tr('Use a decimal point. Separate sizes with spaces.','Dezimalpunkt verwenden. Größen mit Leerzeichen trennen.')}</p>
      ${plateFields(inventory.plates)}`);
    if (sheet.elements.custom && s.language === 'de') sheet.elements.custom.parentElement.firstChild.textContent = 'Weitere Größen in kg';
    sheet.dataset.edited = '';
  }
  sheet.querySelector('[data-inventory]').addEventListener('input', () => { sheet.dataset.edited = 'yes'; });
  let last = select.value;
  select.addEventListener('change', async () => {
    if (sheet.dataset.edited && !await confirmDialog(tr('Discard unsaved plate changes?', 'Ungespeicherte Scheiben verwerfen?'),
      {title:tr('Switch gym','Studio wechseln'),ok:tr('Discard','Verwerfen'),cancel:tr('Cancel','Abbrechen')})) {
      select.value = last;
      return;
    }
    last = select.value;
    show();
  });
  show();
}
function selectField(name,label,options,value) {
  return html`<label class="field"><span class="sr-only">${label}</span><select class="input" name="${name}">${options.map(([id,text])=>option(id,text,value))}</select></label>`;
}
function steps() {
  const s = state.settings;
  const choices = (key,title,values,current = s[key]) => ({key,title,body:selectField(key,title,values,current)});
  const experience = [['new',tr('Beginner','Anfänger')],['regular',tr('Regular','Regelmäßig')]];
  return [
    choices('language','Language / Sprache',[['en','English'],['de','Deutsch (Österreich)']]),
    {key:'gym',title:tr('Your gym','Dein Studio'),body:gymBody(),mount:mountGym},
    choices('ageGroup',tr('Age range','Altersgruppe'),['skip','14–17','18–24','25–34','35–44','45–54','55+'].map(id=>[id,id==='skip'?tr('Prefer not to say','Keine Angabe'):id])),
    choices('experience',tr('Lifting experience','Krafttraining'),[...experience,['experienced',tr('Experienced','Fortgeschritten')]]),
    choices('splitStatus',tr('Do you have a routine?','Hast du einen Trainingsplan?'),[['unsure',tr('Unsure','Unsicher')],['existing',tr('Yes','Ja')],['none',tr('No','Nein')]]),
    {...choices('entry',tr('Weight and rep entry','Gewicht und Wiederholungen'),[['type',tr('Type','Tippen')],['scroll',tr('Scroll','Scrollen')]],s.weightPicker?'scroll':'type'),
      mount(sheet) {
        const sample = document.createElement('div');
        sheet.querySelector('.sheet-body').append(sample);
        let kg = 20;
        function preview() {
          const scroll = sheet.elements.entry.value === 'scroll';
          replaceContent(sample,html`<p>${tr('Try it here. No set is recorded.','Hier ausprobieren. Es wird kein Satz gespeichert.')}</p>
            <label class="field"><span>kg</span>${scroll ? html`<select class="input" size="4" name="trial">${[...new Set([10,12.5,15,17.5,20,22.5,25,kg])].sort((a,b)=>a-b).map(n=>option(n,n,kg))}</select>`
              : html`<input class="input" name="trial" type="number" step="any" inputmode="decimal" value="${kg}">`}</label>`);
          sheet.elements.trial.oninput = e => { kg = Number(e.target.value) || 0; };
        }
        sheet.elements.entry.onchange = preview;
        preview();
      }},
    choices('privacy',tr('Profile visibility','Profilsichtbarkeit'),[['keep',tr('Keep current setting','Unverändert')],['private',tr('Friends only','Nur Freunde')],['public',tr('All members','Alle Mitglieder')]],'keep'),
    choices('dietExperience',tr('Food logging experience','Erfahrung mit Ernährungstagebüchern'),experience),
    {...choices('themeChoice',tr('Theme','Design'),[['',tr('Keep current theme','Aktuelles Design')],...PALETTES.map(t=>[t.id,t.name])]),mount(sheet) {
      const controls = document.createElement('div');
      replaceContent(controls,html`<label class="toggle"><input type="checkbox" name="glassLook"><span>${tr('Glass look','Glasoptik')}</span></label>`);
      sheet.querySelector('.sheet-body').prepend(controls);
      sheet.elements.glassLook.checked = usesGlassSurfaces(state.settings);
      sheet.addEventListener('change',()=>applyTheme(setupAppearance(sheet) || state.settings));
    }}
  ];
}

function setupAppearance(sheet) {
  const palette = PALETTES.find(p=>p.id === sheet.elements.themeChoice.value);
  const glass = sheet.elements.glassLook.checked;
  if (!palette && glass === usesGlassSurfaces(state.settings)) return null;
  return paletteAppearance(palette?.appearance || state.settings, glass, state.settings);
}

function welcomeChoices(name, label, options, value) {
  return html`<fieldset class="welcome-choice"><legend>${label}</legend>
    <div>${options.map(([id,text])=>html`<label>
      <input type="radio" name="${name}" value="${id}"${id === value ? raw(' checked') : ''}>
      <span>${text}</span></label>`)}</div>
  </fieldset>`;
}

function welcomePages() {
  const s = state.settings;
  return [
    {icon:icons.pin, title:tr('Where do you train?','Wo trainierst du?'),
      body:html`${locationField()}<p class="muted small" data-address></p>
        ${welcomeChoices('weightUnit',tr('Show weights in','Gewichtseinheit'),[['kg','kg'],['lb','lb']],s.weightUnit || 'kg')}`,
      mount(sheet) {
        const gym = sheet.elements.locationId;
        const show = () => { sheet.querySelector('[data-address]').textContent = locationById(gym.value)?.address || ''; };
        gym.addEventListener('change',show);
        show();
      },
      save(data) {
        switchLocation(state.settings,data.get('locationId'));
        state.settings.weightUnit = data.get('weightUnit');
      }},
    {icon:icons.dumbbell, title:tr('Your training','Dein Training'),
      body:html`${welcomeChoices('experience',tr('Lifting experience','Erfahrung im Krafttraining'),[
        ['new',tr('New','Neu')],['regular',tr('Regular','Regelmäßig')],['experienced',tr('Advanced','Erfahren')]
      ],s.experience)}
      ${welcomeChoices('splitStatus',tr('Already have a routine?','Schon einen Trainingsplan?'),[
        ['existing',tr('Yes','Ja')],['none',tr('No','Nein')],['unsure',tr('Not sure','Unsicher')]
      ],s.splitStatus)}`,
      save(data) {
        for (const key of ['experience','splitStatus']) if (data.has(key)) state.settings[key] = data.get(key);
      }},
    {icon:icons.sliders, title:tr('Workout tools','Trainingshilfen'),
      body:html`${welcomeChoices('entry',tr('Enter weights and reps','Gewicht und Wiederholungen'),[
        ['type',tr('Keyboard','Tastatur')],['scroll',tr('Scroll wheel','Drehrad')]
      ],s.weightPicker ? 'scroll' : 'type')}
      <label class="toggle">${icons.clock}<span>${tr('Rest timers','Pausentimer')}</span>
        <input type="checkbox" name="restTimers"${s.restTimers !== false ? raw(' checked') : ''}></label>`,
      save(data) {
        state.settings.weightPicker = data.get('entry') === 'scroll';
        state.settings.restTimers = data.has('restTimers');
      }}
  ];
}

// Only the resume point is local. Each submitted page saves ordinary
// account settings without advancing the separate nine-step setup.
async function quickSetup() {
  const owner = account.user?.id;
  if (!owner) return;
  const key = 'welcome:' + owner;
  let index = welcomeStep(owner) ?? 0;
  while (owner === account.user?.id) {
    const pages = welcomePages(), page = pages[index], last = index === pages.length - 1;
    writeText(key, 'step-' + index);
    const result = await openSheet({
      title:html`${page.icon}<span>${page.title}</span>`,
      className:'welcome-setup', navigation:'close', settleHistory:true, onMount:page.mount,
      body:html`<div class="welcome-progress" aria-hidden="true">
        ${pages.map((_,i)=>html`<span class="${i <= index ? 'on' : ''}"></span>`)}
        </div><span class="sr-only">${tr('Step ','Schritt ') + (index + 1)} / ${pages.length}</span>${page.body}`,
      actions:[
        ...(index ? [{label:tr('Back','Zurück'),tone:'ghost',value:'back'}] : []),
        {label:last ? tr('Finish','Fertig') : tr('Next','Weiter'),tone:'primary',submit:true,
          onClick(close,sheet) {
            if (owner !== account.user?.id) return;
            // Sync may replace state.settings while this page is open.
            page.save(new FormData(sheet));
            saveSettings();
            writeText(key, last ? '1' : 'step-' + (index + 1));
            close('next');
          }}
      ]
    });
    if (!result || (result === 'next' && last)) break;
    index += result === 'back' ? -1 : 1;
  }
}

export async function editPreferences(mode = 'setup') {
  if (mode === 'welcome') return quickSetup();
  const owner = account.user?.id, wizard = mode === 'setup';
  let index = wizard ? (state.settings.setupStep || 0) % 9 : mode === 'gym' ? 1 : 0;
  while (index < 9 && owner === account.user?.id) {
    const {key,title,body,mount} = steps()[index];
    const next = await openSheet({
      title, className:'preferences-sheet', subtitle:wizard ? tr('Step ','Schritt ') + (index+1)+' / 9' : '', body, onMount:mount, settleHistory:true,
      actions:[
        {label:wizard && index < 8 ? tr('Save and continue','Speichern und weiter') : tr('Save','Speichern'),tone:'primary',submit:true,
          async onClick(close,sheet,button) {
            if (owner !== account.user?.id || button.getAttribute('aria-disabled') === 'true') return;
            const data = new FormData(sheet), value = data.get(key), s = state.settings;
            const error = sheet.querySelector('.form-status');
            if (key === 'gym') {
              const plates = sheet.dataset.edited ? readPlateFields(sheet) : undefined;
              if (plates === null) { error.textContent = tr('Enter plate sizes from 0.1 to 100 kg.','Scheiben von 0.1 bis 100 kg eingeben.'); return; }
              switchLocation(s,data.get('locationId'),plates);
              s.passLocations = data.getAll('pass');
            } else if (key === 'entry') s.weightPicker = value === 'scroll';
            else if (key === 'privacy') {
              if (value !== 'keep') {
                const reset = markBusy(sheet,button,tr('Saving…','Speichern…'));
                const problem = await setPublicProfile(value === 'public').catch(()=>tr('Please retry.','Bitte erneut versuchen.'));
                reset();
                if (owner !== account.user?.id || !sheet.isConnected) return;
                if (problem) { error.textContent = problem; return; }
              }
            } else if (key === 'themeChoice') {
              const appearance = setupAppearance(sheet);
              if (appearance) applyAppearance(s,appearance);
            } else s[key] = value;
            if (wizard) state.settings.setupStep = index + 1;
            saveSettings();
            applyLanguage();
            close(true);
          }}
      ]
    });
    if (key === 'themeChoice') applyTheme();
    if (!next || !wizard) break;
    index++;
  }
}
