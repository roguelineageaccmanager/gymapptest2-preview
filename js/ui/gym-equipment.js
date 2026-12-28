// Optional equipment overrides live in Settings. Training only needs the active inventory.
import { html, raw, render, replaceContent, on, toast } from '../core/dom.js';
import { state, saveSettings } from '../state.js';
import { CATALOG } from '../domain/catalog.js';
import { exerciseId } from '../domain/exercises.js';
import { exerciseLoad } from '../domain/exercise-loads.js';
import { isSelectableGuideExercise } from '../domain/exercise-guide-data.js';
import { setupAttachments, loggingPositions, attachmentLabel, gripLabel } from '../domain/attachments.js';
import { COMMON_PLATES, cleanMachineLoads, cleanLoadEquipment, gymPlateInventory } from '../domain/load-equipment.js';
import { loadValues, toKg, fromKg } from '../domain/load-values.js';
import { locationById } from '../domain/locations.js';
import { icons } from './icons.js';

const equipmentExercises = CATALOG.filter(e => isSelectableGuideExercise(e) &&
  ['machine','cable','barbell','smith machine','e-z curl bar'].includes(e.equipment) &&
  ['barbell','ez-bar','smith','stack','cable','manual','assistance'].includes(exerciseLoad(e).kind))
  .sort((a,b)=>a.name.localeCompare(b.name));

const gymKey = () => state.settings.locationId || 'other';
// At first save, keep older kg overrides with the gym they were reviewed for.
const equipmentIds = new Set(equipmentExercises.map(e=>exerciseId(e.name)));
const equipmentHere = () => state.settings.loadEquipment?.[gymKey()] ||
  {unit:'kg',overrides:Object.fromEntries(Object.entries(state.settings.machineLoads || {})
    .filter(([id])=>equipmentIds.has(id)))};
function saveEquipment(profile) {
  state.settings.loadEquipment = {...state.settings.loadEquipment,[gymKey()]:profile};
  saveSettings();
}

const plateSummary = sizes => sizes === null ? 'Check sizes' : sizes.length + ' selected';

function weightSummary(icon,title,detail) {
  return html`${icon}<span><b>${title}</b><small>${detail}</small></span>${icons.plus}`;
}

const dumbbells = {
  kg:[1,2,3,4,5,6,7,8,9,10,12,14,16,18,20,22,24,26,28,30],
  lb:Array.from({length:20},(_,i)=>(i+1)*5),
};

function dumbbellFields() {
  const {unit,dumbbellRack:rack=[]} = equipmentHere();
  const sizes = dumbbells[unit];
  return html`<summary>${weightSummary(icons.dumbbell,'Dumbbells',
    rack.length ? plateSummary(rack)+' · '+unit+' each' : 'Rack sizes in '+unit)}</summary>
    <form data-dumbbell-rack data-unit="${unit}">
      <header><h2>One dumbbell in ${unit}</h2><output data-rack-summary>${plateSummary(rack)}</output>
      </header>
      <div class="rack-actions">
        <button type="button" class="link-btn" data-rack-add="light">${icons.plus} ${unit==='kg'?'1–10':'5–50'}</button>
        <button type="button" class="link-btn" data-rack-add="heavy">${icons.plus} ${unit==='kg'?'Even 2–30':'55–100'}</button>
        <button type="button" class="link-btn" data-rack-add="clear">Clear</button>
      </div>
      <div class="plate-options rack-options">${sizes.map(size=>html`
        <label class="plate-option">
          <input type="checkbox" name="dumbbell" value="${size}" ${rack.includes(size)?raw('checked'):''}>
          <span>${size}<span class="sr-only"> ${unit}</span></span>
        </label>`)}</div>
      <label>Other sizes in ${unit}
        <input class="input" name="customRack" value="${rack.filter(n=>!sizes.includes(n)).join(', ')}" placeholder="${unit==='kg'?'2.5, 7.5, 32':'2.5, 7.5, 110'}">
      </label>
      <button class="btn btn-primary" type="submit">Save dumbbells</button>
    </form>`;
}

function readRack(form) {
  const data = new FormData(form);
  const values = [...data.getAll('dumbbell'),...data.get('customRack').split(/[,;\s]+/).filter(Boolean)].map(Number);
  const sizes = [...new Set(values)].sort((a,b)=>a-b);
  return sizes.length > 200 || sizes.some(n=>!(n>0 && n<=10000) || n!==Math.round(n*100)/100) ? null : sizes;
}

const weightList = text => text.trim() ? text.trim().split(/[,;\s]+/).map(Number) : [];
const validSizes = (sizes,max) => new Set(sizes).size === sizes.length && sizes.length <= max &&
  sizes.every(n=>n>0 && n<=10000 && n===Math.round(n*100)/100);
const validCounts = (counts,plates) => counts.length === plates?.length && counts.every(n=>Number.isSafeInteger(n) && n>=0);

// Keep the user's input order here. Only the stored inventory is sorted.
function countControls(plates, counts, unit) {
  if (!plates.length) return html`<button type="button" class="link-btn" data-stock-fill>
    ${icons.plus} ${unit==='kg'?'Use kg plate sizes':'Use common lb sizes'}</button>`;
  if (!validSizes(plates,32)) return html`<p class="muted">Check plate sizes.</p>`;
  if (!counts.length) return html`<button type="button" class="link-btn" data-stock-pairs>${icons.plus} Start with one pair each</button>`;
  if (!validCounts(counts,plates)) return html`<p class="muted">Enter a count for each size.</p>`;
  return html`${plates.map((size,i)=>html`<div class="plate-count" data-key="count-${size}">
    <b>${icons.plate} ${size} ${unit}</b>
    <button type="button" data-stock-step="-1" data-stock-index="${i}" aria-label="Remove one ${size} ${unit} plate" aria-disabled="${String(counts[i]===0)}">${icons.minus}</button>
    <output aria-label="${size} ${unit} plates">${counts[i]}</output>
    <button type="button" data-stock-step="1" data-stock-index="${i}" aria-label="Add one ${size} ${unit} plate">${icons.plus}</button>
  </div>`)}`;
}

function updateCounts(form) {
  const {plates,counts,unit} = form.elements;
  form.querySelector('[data-stock-hint]').hidden = !plates.value.trim();
  render(form.querySelector('[data-stock-controls]'),countControls(weightList(plates.value),weightList(counts.value),unit.value));
}

function gymLoadFields() {
  const saved = equipmentHere();
  const sizes = saved.plates || [];
  const counts = saved.counts ? sizes.map(w=>saved.counts[w] ?? 0) : [];
  const unitChoice = (label,name,current) => html`<label class="field">${label}
    <select class="input" name="${name}">${['kg','lb'].map(u=>html`<option value="${u}"${current===u?' selected':''}>${u}</option>`)}</select>
  </label>`;
  const rack = (label,key) => html`<label class="field">${label}
    <input class="input" name="${key}" value="${saved[key]?.join(', ') || ''}" placeholder="Separate sizes with commas">
  </label>`;
  const bar = (label,key) => html`<label class="field">${label}
    <input class="input" type="number" step=".01" min="0" max="1000" name="${key}" value="${saved[key] ?? ''}">
  </label>`;
  return html`<details name="gym-tools" data-key="load-equipment">
    <summary>${weightSummary(icons.scale,'Plates and bars','Plate counts, bar weights and kettlebells')}</summary>
    <form data-load-equipment>
      <div class="equipment-pair">
        ${unitChoice('Gym markings','unit',saved.unit)}
        ${bar('Empty bar','bar')}${bar('Empty EZ bar','ezBar')}
      </div>
      ${rack('Kettlebells','kettlebellRack')}
      ${rack('Plate sizes','plates')}
      <label class="field">Counts by size · optional
        <input class="input" name="counts" placeholder="e.g. 2, 4, 6" value="${counts.join(', ')}">
      </label>
      <div data-stock-controls>${countControls(sizes,counts,saved.unit)}</div>
      <p class="muted small" data-stock-hint${sizes.length ? '' : raw(' hidden')}>Clear sizes and counts to return to the kg selector.</p>
      <button class="btn btn-primary" type="submit">Save equipment</button>
    </form>
  </details>`;
}

function loadSetups(entry) {
  const {name} = entry;
  const modes = exerciseId(name) === 'cable curl' ? [false,true] : [exerciseLoad(entry).unilateral];
  const options = [];
  for (const unilateral of modes) {
    const hardware = setupAttachments(name,unilateral).filter(key=>!['none','liftingstraps'].includes(key));
    for (const attachment of hardware.length ? hardware : ['']) {
      const positions = loggingPositions(name,attachment,unilateral);
      for (const grip of positions.length ? positions : ['']) {
        const setup = {name,unilateral,attachment,grip};
        const rule = exerciseLoad(setup);
        const label = [modes.length>1 && (unilateral ? 'Single arm' : 'Both arms'),
          attachment && attachmentLabel(setup),grip && gripLabel(setup)].filter(Boolean).join(' · ');
        if (rule.complete && label) options.push([rule.key,label]);
      }
    }
  }
  return options;
}

function machineLoadFields(id,key = '') {
  const entry = equipmentExercises.find(e=>exerciseId(e.name)===id);
  if (!entry) return '';
  const site = equipmentHere(), unit = site.unit;
  const setups = loadSetups(entry);
  const saved = site.overrides?.[key || id] ?? {};
  const bar = ['barbell','smith','ez-bar'].includes(exerciseLoad(entry).kind);
  return html`${setups.length ? html`<label>Apply to
    <select class="input" name="loadSetup"><option value="">All setups for this exercise</option>
      ${setups.map(([value,label])=>html`<option value="${value}"${value===key?' selected':''}>${label}</option>`)}
    </select>
  </label>` : ''}${bar ? html`<label>Empty bar weight in ${unit}
      <input class="input" type="number" min="0" max="1000" step=".01" name="bar" value="${saved.bar ?? ''}">
    </label>` : html`
    <label>First stack weight in ${unit} <input class="input" name="start" type="number" min=".01" max="1000" step=".01" value="${saved.start ?? ''}"></label>
    <label>Increment in ${unit} <input class="input" name="increment" type="number" min=".01" max="1000" step=".01" value="${saved.increment ?? ''}"></label>
    <label>Or list the pins in ${unit} <input class="input" name="stack" value="${saved.stack?.join(', ') || ''}" placeholder="5, 10, 15, 20"></label>
    <label>Stack add-ons in ${unit} (optional)<input class="input" name="addons" value="${saved.addons?.join(', ') || ''}" placeholder="0.5, 1"></label>
    <p class="muted">Only list add-ons made for this machine. Each choice uses one pin and at most one add-on.</p>
    <label>Maximum total in ${unit} (optional)<input class="input" name="max" type="number" min=".01" max="1000" step=".01" value="${saved.max ?? ''}"></label>
    <output data-stack-preview></output>`}
    <button class="btn btn-soft" type="submit">Save loading</button>`;
}

function machineDraft(form) {
  const data = new FormData(form);
  const id = data.get('exercise');
  const numbers = name => String(data.get(name) || '').split(/[,;\s]+/).filter(Boolean).map(Number);
  const stack = numbers('stack'), addons = numbers('addons');
  const bar = data.get('bar'), start = data.get('start'), increment = data.get('increment'), max = data.get('max');
  if (max && (Number(max) < Number(start) || stack.some(w=>w>Number(max))))
    return {error:'The maximum must cover the listed weights.'};
  if (stack.length && (start || increment))
    return {error:'Use either a list of pins or a first weight and increment.'};
  const value = bar!=null && bar!=='' ? {bar:Number(bar)} :
    {...(stack.length ? {stack} : {start:Number(start),increment:Number(increment)}),addons,...(max ? {max:Number(max)} : {})};
  const profile = cleanMachineLoads({[id]:value})[id];
  if (((stack.length || bar || start || increment || max || addons.length) && !profile) ||
      stack.some(n=>!profile?.stack?.includes(n)))
    return {error:'Enter a first weight and increment, or list the available weights.'};
  if (addons.some(n=>!profile?.addons?.includes(n)))
    return {error:'Enter up to 32 positive add-on sizes with up to two decimals.'};
  return {profile,key:data.get('loadSetup') || id};
}

function stackPreview(form) {
  const output = form.querySelector('[data-stack-preview]');
  if (!output) return;
  const {profile,error} = machineDraft(form);
  const unit = equipmentHere().unit;
  let text = '';
  if (profile?.addons) {
    const first = profile.stack?.at(-1) ?? profile.start;
    const top = first + Math.max(...profile.addons);
    const sample = loadValues({...profile,type:'stack',unit},toKg(+top.toFixed(2),unit)).find(v=>v.detail);
    text = sample ? sample.detail+' = '+(+fromKg(sample.kg,unit).toFixed(2))+' '+unit
      : 'No extra weights within these limits.';
  }
  output.textContent = text || error || '';
}

export function equipmentSettings() {
  const name = locationById(state.settings.locationId)?.name || 'This gym';
  return html`<details class="card equipment-settings" data-key="equipment-${gymKey()}">
    <summary data-advanced-equipment>${icons.sliders}<span>Gym equipment<small>${name}</small></span>${icons.chevron}</summary>
      <div class="training-plates weight-tools">
        ${gymLoadFields()}
        <details name="gym-tools" data-key="dumbbells">${dumbbellFields()}</details>
        <details name="gym-tools" data-key="machine-loading">
          <summary data-open-machine-load>${weightSummary(icons.sliders,'Machines','Pins, add-ons and custom bars')}</summary>
          <div data-loading-editor></div>
        </details>
      </div>
  </details>`;
}

export function bindEquipmentSettings(page) {
  on(page,'click','[data-rack-add]',(_,button)=>{
    const form = button.form, unit = form.dataset.unit;
    const action = button.dataset.rackAdd;
    for (const [i,box] of [...form.querySelectorAll('[name=dumbbell]')].entries()) {
      if (action === 'clear') box.checked = false;
      else if (action === 'light' ? i<10 : unit==='kg' ? Number(box.value)%2===0 : i>=10) box.checked = true;
    }
    if (action === 'clear') form.elements.customRack.value = '';
    form.querySelector('[data-rack-summary]').textContent = plateSummary(readRack(form));
  });
  on(page,'input','[data-dumbbell-rack]',(_,form)=>{
    form.querySelector('[data-rack-summary]').textContent = plateSummary(readRack(form));
  });
  on(page,'submit','[data-dumbbell-rack]',(event,form)=>{
    event.preventDefault();
    const rack = readRack(form);
    if (!rack) { toast('Enter up to 200 positive sizes with up to two decimals.'); return; }
    const next = {...equipmentHere()};
    if (rack.length) next.dumbbellRack = rack; else delete next.dumbbellRack;
    saveEquipment(next);
    const details = form.closest('details');
    render(details,dumbbellFields());
    details.open = false;
    details.querySelector('summary').focus({preventScroll:true});
    toast('Dumbbells saved for this gym.');
  });
  on(page,'input','[data-load-equipment] :is([name=plates],[name=counts],[name=unit])',(_,field)=>updateCounts(field.form));
  on(page,'click','[data-stock-fill]',(_,button)=>{
    const form = button.form;
    const kg = form.elements.unit.value === 'kg';
    const picked = kg ? gymPlateInventory(state.settings).plates || [] : [];
    form.elements.plates.value = (picked.length ? picked : kg ? COMMON_PLATES : [2.5,5,10,25,35,45]).join(', ');
    updateCounts(form);
  });
  on(page,'click','[data-stock-pairs],[data-stock-step]',(_,button)=>{
    const form = button.form;
    const sizes = weightList(form.elements.plates.value);
    const counts = weightList(form.elements.counts.value);
    if (!counts.length) counts.push(...sizes.map(()=>2));
    else {
      const index = Number(button.dataset.stockIndex);
      const n = counts[index]+Number(button.dataset.stockStep);
      if (!Number.isSafeInteger(n) || n < 0) return;
      counts[index] = n;
    }
    form.elements.counts.value = counts.join(', ');
    updateCounts(form);
  });
  on(page,'submit','[data-load-equipment]',(event,form)=>{
    event.preventDefault();
    const data = new FormData(form), saved = equipmentHere();
    const unit = data.get('unit');
    // A brand new lb inventory must never reinterpret older global kg pins.
    const inherited = !state.settings.loadEquipment?.[gymKey()] && unit !== saved.unit;
    const next = {unit,overrides:inherited ? {} : saved.overrides};
    for (const key of ['bar','ezBar']) if (data.get(key) !== '') next[key] = Number(data.get(key));
    if (saved.dumbbellRack?.length) next.dumbbellRack = saved.dumbbellRack;
    for (const key of ['kettlebellRack','plates','counts']) {
      const text = data.get(key).trim();
      if (!text) continue;
      const values = weightList(text);
      if (key === 'counts') {
        if (!validCounts(values,next.plates)) {
          toast('Enter one whole count for each plate size.'); return;
        }
        next.counts = Object.fromEntries(next.plates.map((size,i)=>[size,values[i]]));
      } else {
        if (!validSizes(values,key === 'plates' ? 32 : 200)) {
          toast('Use distinct positive weights with up to two decimals.'); return;
        }
        next[key] = values;
      }
    }
    // Compare sorted inventories so reordering sizes cannot relabel the same weights.
    const profile = cleanLoadEquipment({[gymKey()]:next})[gymKey()];
    if (!profile) return;
    if (unit !== saved.unit && (Object.keys(profile.overrides || {}).length ||
        ['bar','ezBar','plates','dumbbellRack','kettlebellRack'].some(k=>saved[k] != null && profile[k] != null &&
          JSON.stringify(saved[k]) === JSON.stringify(profile[k])))) {
      toast('Change only the display unit, or clear the old equipment and overrides before changing markings.'); return;
    }
    saveEquipment(profile);
    if (unit !== saved.unit) {
      replaceContent(page.querySelector('[data-key="dumbbells"]'),dumbbellFields());
      const machine = page.querySelector('[data-machine-load]');
      if (machine) replaceContent(machine.querySelector('[data-machine-fields]'),machineLoadFields(machine.elements.exercise.value));
    }
    toast('Equipment saved for this gym.');
  });
  // Defer building the catalogue of stations until the editor is opened.
  on(page,'click','[data-open-machine-load]',(_,summary)=>{
    const editor = summary.parentElement.querySelector('[data-loading-editor]');
    if (!editor.firstElementChild) replaceContent(editor,html`
      <form data-machine-load>
        <p class="muted">Use the markings on this machine. Clear the fields and save to reset this setup.</p>
        <label>Exercise
          <select class="input" name="exercise"><option value="">Choose an exercise</option>
            ${equipmentExercises.map(e=>html`<option value="${exerciseId(e.name)}">${e.name}</option>`)}
          </select>
        </label>
        <div data-machine-fields></div>
      </form>
    `);
  });
  on(page,'change','[data-machine-load] select',(event,select)=>{
    const id = select.form.elements.exercise.value;
    const form = select.form, scope = select.name === 'loadSetup';
    // Each selection owns a different override. In-place rendering preserves
    // edits to a blank field, which would carry the last grip's pins across.
    replaceContent(form.querySelector('[data-machine-fields]'),machineLoadFields(id,scope ? select.value : ''));
    stackPreview(form);
    if (scope) form.elements.loadSetup?.focus({preventScroll:true});
  });
  on(page,'input','[data-machine-load] input',(_,field)=>stackPreview(field.form));
  on(page,'submit','[data-machine-load]',(event,form)=>{
    event.preventDefault();
    const {profile,key,error} = machineDraft(form);
    if (!key || error) { if (error) toast(error); return; }
    const site = equipmentHere();
    const profiles = {...site.overrides};
    if (profile) profiles[key] = profile; else delete profiles[key];
    saveEquipment({...site,overrides:profiles});
    toast('Exercise loading saved.');
  });
}
