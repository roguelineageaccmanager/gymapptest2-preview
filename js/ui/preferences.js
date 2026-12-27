import { html, raw, replaceContent } from '../core/dom.js';
import { state, saveSettings } from '../state.js';
import { account, setPublicProfile } from '../cloud/sync.js';
import { locations, locationById, switchLocation } from '../domain/locations.js';
import { PALETTES, paletteAppearance, applyAppearance, usesGlassSurfaces } from '../domain/appearance.js';
import { applyTheme } from './theme.js';
import { openSheet, markBusy, confirmDialog } from './sheet.js';
import { icons } from './icons.js';
import { plateFields, readPlateFields } from './plate-picker.js';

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
export function preferenceCard() {
  const step = state.settings.setupStep || 0;
  const resume = step > 0 && step < 9;
  return html`<section class="settings-destinations settings-menu" data-key="personal-setup" aria-labelledby="setup-heading">
    <h2 id="setup-heading">${tr('Your setup','Deine Einstellungen')}</h2>
    <button type="button" class="row row-btn" data-pref="gym"><span>${icons.dumbbell}<span class="settings-menu-text">
      <b>${locationById(state.settings.locationId)?.name || tr('Choose gym','Studio wählen')}</b>
      <small>${tr('Membership and plate sizes','Mitgliedschaft und Scheiben')}</small></span></span>${icons.edit}</button>
    <button type="button" class="row row-btn" data-pref="setup"><span>${icons.sliders}<span class="settings-menu-text">
      <b>${resume ? tr('Resume setup','Einrichtung fortsetzen') : tr('Personal setup','Persönliche Einrichtung')}</b>
      <small>${resume ? tr('Step ','Schritt ') + (step + 1) + ' / 9' : tr('Experience, goals and preferences','Erfahrung, Ziele und Vorlieben')}</small></span></span>${icons.edit}</button>
  </section>`;
}
function gymBody() {
  const pass = state.settings.passLocations || [];
  return html`${locationField()}<p class="muted small" data-address></p>
    <details><summary>${tr('Locations covered by my pass','Studios in meiner Mitgliedschaft')}</summary>
      <p class="muted small">${tr('Select only locations included in your membership.','Wähle nur Studios, die dein Vertrag abdeckt.')}</p>
      ${locations.map(g => html`<label class="toggle"><input type="checkbox" name="pass" value="${g.id}"${pass.includes(g.id) ? raw(' checked') : ''}><span>${g.name}</span></label>`)}
    </details>
    <details><summary data-plate-title></summary>
      <p class="muted small" data-plate-tip>${tr('Use a decimal point. Separate sizes with spaces.','Dezimalpunkt verwenden. Größen mit Leerzeichen trennen.')}</p>
      <div data-inventory></div>
    </details>`;
}
function mountGym(sheet) {
  const s = state.settings, select = sheet.elements.locationId;
  function address() {
    const id = select.value;
    const covered = [...sheet.querySelectorAll('[name=pass]:checked')].some(input=>input.value === id);
    sheet.querySelector('[data-address]').textContent = (locationById(id)?.address || '') + (covered ? tr(' · My pass',' · Meine Mitgliedschaft') : '');
  }
  sheet.querySelectorAll('[name=pass]').forEach(input=>input.addEventListener('change',address));
  function show() {
    address();
    const id = select.value;
    const profile = s.loadEquipment?.[id || 'other'];
    sheet.querySelector('[data-plate-title]').textContent = profile?.plates
      ? tr('Available plates','Verfügbare Scheiben') : tr('Available plates (kg)','Verfügbare Scheiben (kg)');
    sheet.querySelector('[data-plate-tip]').hidden = !!profile?.plates;
    sheet.dataset.edited = '';
    if (profile?.plates) {
      const sizes = profile.plates.map(w=>w+' '+profile.unit+(profile.counts ? ' × '+(profile.counts[w] ?? 0) : ''));
      replaceContent(sheet.querySelector('[data-inventory]'),html`<p>${sizes.join(' · ')}</p>
        <p class="muted small">${tr('Edit these sizes under Training → Defaults → Weight units and equipment.','Bearbeite die Größen unter Training → Defaults → Weight units and equipment.')}</p>`);
      return;
    }
    const plates = id === (s.locationId || '') ? s.gymPlates : s.plateInventories?.[id || 'other'];
    replaceContent(sheet.querySelector('[data-inventory]'), plateFields(plates));
    const customLabel = sheet.elements.custom.parentElement;
    if (state.settings.language === 'de') customLabel.firstChild.textContent = 'Weitere Größen in kg';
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

export async function editPreferences(mode = 'setup') {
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
