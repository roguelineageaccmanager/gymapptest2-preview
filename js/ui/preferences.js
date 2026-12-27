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
      <small>${tr('Gym, membership and plates','Studio, Mitgliedschaft und Scheiben')}</small></span></span>${icons.chevron}</button>
    <button type="button" class="row row-btn" data-pref="setup"><span>${icons.sliders}<span class="settings-menu-text">
      <b>${resume ? tr('Resume setup','Einrichtung fortsetzen') : tr('Personal setup','Persönliche Einrichtung')}</b>
      <small>${resume ? tr('Step ','Schritt ') + (step + 1) + ' / 9' : tr('Experience, goals and preferences','Erfahrung, Ziele und Vorlieben')}</small></span></span>${icons.edit}</button>
  </section>`;
}
const gymSearchText = text => text.toLowerCase().replaceAll('ß','ss').normalize('NFD')
  .replace(/\p{M}/gu,'').replace(/[^a-z0-9]+/g,' ').trim();

function chooseGym(active,pass) {
  const title = tr('Choose gym','Studio wählen');
  const sorted = [...locations].sort((a,b)=>a.name.localeCompare(b.name,'de'));
  const address = g => g.district+' · '+g.address;
  const search = tr('Name, district or street','Name, Bezirk oder Straße');
  return openSheet({
    title, className:'gym-picker-sheet choice-sheet', navigation:'back',settleHistory:true,
    body:html`<label class="gym-search">${icons.search}
        <input type="search" class="input" aria-label="${search}" placeholder="${search}" autocomplete="off" enterkeyhint="search" autofocus>
      </label>
      <div class="gym-results" data-gym-results></div>`,
    onMount(sheet,close) {
      const input = sheet.querySelector('[type=search]');
      const results = sheet.querySelector('[data-gym-results]');
      const option = (g,icon) => html`<button type="button" class="gym-result" data-gym-id="${g.id}"
        aria-pressed="${String(g.id === active)}">${icon}
        <span><b>${g.name}</b><small>${address(g)}</small></span></button>`;
      function searchLocations() {
        const words = gymSearchText(input.value).split(' ');
        const matches = sorted.filter(g=>{
          const text = gymSearchText([g.id,g.name,g.district,g.address].join(' '));
          return words.every(w=>text.includes(w));
        });
        const current = matches.find(g=>g.id === active);
        const members = matches.filter(g=>g!==current && pass.includes(g.id));
        const others = matches.filter(g=>g!==current && !pass.includes(g.id));
        replaceContent(results,html`
          <span class="sr-only" role="status">${matches.length} ${tr('gyms','Studios')}</span>
          ${current ? html`<h3>${tr('Selected','Ausgewählt')}</h3>${option(current,icons.pin)}` : ''}
          ${members.length ? html`<h3>${tr('My pass','Meine Mitgliedschaft')}</h3>
            ${members.map(g=>option(g,icons.label))}` : ''}
          ${others.length ? html`<h3>${tr('Gyms in Graz','Studios in Graz')}</h3>
            ${others.map(g=>option(g,icons.pin))}` : ''}
          ${!matches.length ? html`<p class="muted" role="status">${tr('No gyms found. Try a different name or street.','Keine Studios gefunden. Versuche einen anderen Namen oder eine andere Straße.')}</p>` : ''}
          <button type="button" class="gym-result" data-gym-id="" aria-pressed="${String(!active)}">${icons.dumbbell}
            <span><b>${tr('Other / no gym','Anderes / kein Studio')}</b></span></button>`);
        results.scrollTop = 0;
      }
      searchLocations();
      input.addEventListener('input',searchLocations);
      results.addEventListener('click',event=>{
        const button = event.target.closest('[data-gym-id]');
        if (button) close(button.dataset.gymId);
      });
      sheet.addEventListener('keydown',event=>{
        if (event.key!=='ArrowDown' && event.key!=='ArrowUp') return;
        const buttons = [...results.querySelectorAll('button')];
        const index = buttons.indexOf(event.target);
        if (index===-1 && event.target!==input) return;
        event.preventDefault();
        (event.key==='ArrowDown' ? buttons[index+1] : buttons[index-1] || input)?.focus();
      });
    }
  });
}

function gymBody() {
  const pass = state.settings.passLocations || [];
  return html`<input type="hidden" name="locationId" value="${state.settings.locationId || ''}">
    <button type="button" class="gym-current" data-choose-gym aria-haspopup="dialog" aria-expanded="false">
      ${icons.pin}<span><b data-gym-name></b><small data-address></small></span>${icons.chevron}
    </button>
    <details class="gym-group"><summary>${icons.label}<span><b>${tr('My pass','Meine Mitgliedschaft')}</b>
      <small data-pass-count></small></span>${icons.chevron}</summary>
      <p class="muted small">${tr('Select the locations included in your membership.','Wähle die Studios, die dein Vertrag abdeckt.')}</p>
      <div class="gym-pass">${locations.map(g => html`<label>
        <span><b>${g.name}</b><small>${g.district} · ${g.address}</small></span>
        <input type="checkbox" name="pass" value="${g.id}"${pass.includes(g.id) ? raw(' checked') : ''}>
      </label>`)}</div>
    </details>
    <details class="gym-group"><summary>${icons.plate}<span><b data-plate-title></b>
      <small data-gym-stock></small></span>${icons.chevron}</summary>
      <div data-inventory></div>
    </details>`;
}
function mountGym(sheet) {
  const s = state.settings, select = sheet.elements.locationId;
  const trigger = sheet.querySelector('[data-choose-gym]');
  const pass = () => [...sheet.querySelectorAll('[name=pass]:checked')].map(input=>input.value);
  function address() {
    const gym = locationById(select.value), selected = pass();
    sheet.querySelector('[data-gym-name]').textContent = gym?.name || tr('Choose gym','Studio wählen');
    sheet.querySelector('[data-address]').textContent = gym ? gym.district+' · '+gym.address : tr('Search gyms in Graz','Studios in Graz suchen');
    sheet.querySelector('[data-pass-count]').textContent = !selected.length
      ? tr('Choose covered locations','Studios auswählen')
      : selected.length + tr(' selected',' ausgewählt') + (selected.includes(select.value) ? tr(' · Includes this gym',' · Dieses Studio ist dabei') : '');
  }
  sheet.querySelectorAll('[name=pass]').forEach(input=>input.addEventListener('change',address));
  function stock(plates) {
    sheet.querySelector('[data-gym-stock]').textContent = plates === null ? tr('Check sizes','Größen prüfen')
      : plates?.length ? plates.join(' · ') : plates ? tr('Exact entry','Manuelle Eingabe') : tr('Set up for this gym','Für dieses Studio einrichten');
  }
  function show() {
    address();
    const id = select.value;
    const inventory = gymPlateInventory(s,id);
    stock(inventory.plates);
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
  sheet.querySelector('[data-inventory]').addEventListener('input', () => {
    sheet.dataset.edited = 'yes';
    stock(readPlateFields(sheet));
  });
  trigger.addEventListener('click',async ()=>{
    if (trigger.getAttribute('aria-expanded') === 'true') return;
    trigger.setAttribute('aria-expanded','true');
    try {
      const id = await chooseGym(select.value,pass());
      if (id == null || id === select.value || !sheet.isConnected) return;
      if (sheet.dataset.edited && !await confirmDialog(tr('Discard unsaved plate changes?', 'Ungespeicherte Scheiben verwerfen?'),
        {title:tr('Switch gym','Studio wechseln'),ok:tr('Discard','Verwerfen'),cancel:tr('Cancel','Abbrechen')})) return;
      select.value = id;
      sheet.querySelector('.form-status').textContent = '';
      show();
    } finally { trigger.setAttribute('aria-expanded','false'); }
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
      title, className:key==='gym' ? 'preferences-sheet gym-settings-sheet choice-sheet' : 'preferences-sheet', subtitle:wizard ? tr('Step ','Schritt ') + (index+1)+' / 9' : '', body, onMount:mount, settleHistory:true,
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
