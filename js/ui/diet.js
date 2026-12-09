import {packageCanvas,scanPackage} from './package-scan.js';
import {labelColumns,parseLabel} from '../domain/food-label.js';
import { libraryFields, mountLibrary } from './food-library.js';
import { validateDiary, diaryCSV, readDiaryCSV, recipeFood, goalsOn, recordGoalChange } from '../domain/food-diary.js';
import { streakBadge } from './streak.js';
import { icons } from './icons.js';
import { switchSectionTab, animateViewArrival } from '../core/router.js';
import { $, html, render, on, replaceContent, appendContent, scriptURL, toast } from '../core/dom.js';
import { read, write, listen } from '../core/store.js';
import { addDays, ymd, parseYmd, fmtLong } from '../core/dates.js';
import { account } from '../cloud/sync.js';
import { choiceField, chooseOption } from './choice.js';
import { openSheet } from './sheet.js';
import { newSessionId } from '../domain/logs.js';
import { analyzeFood, describeFood, foodVisionReady, foodVisionStatus } from '../cloud/food-vision.js';
import { scheduleChecklistReminder } from '../workout-notification.js';

const meals = ['Breakfast','Lunch','Dinner','Snacks'];
const nutrients = [['kcal','Energy','kcal'],['protein','Protein','g'],['carbs','Carbs','g'],['fat','Fat','g']];
let selected, owner;
const key = () => 'dietDiary:' + (account.user?.id || 'guest');
const diary = () => read(key(),[]);
/** Food logged on a day (for the calendar). */
export const foodOn = date => diary().filter(row=>row.date===date);
/** Every day that has food logged. */
export const foodDays = () => new Set(diary().map(row=>row.date));
export const foodKcal = rows => Math.round(total(rows,'kcal'));
const amount = value => Math.round(value * 10) / 10;
const button = (action,label) => html`<button class="btn btn-soft btn-sm" type="button" data-diet-action="${action}">${label}</button>`;

const sections = ['Overview','Checklist'];
let section = 'Overview';
const goalKey = () => key() + ':goals';
const total = (rows,nutrient) => amount(rows.reduce((sum,row)=>sum+row[nutrient]*row.portions,0));

function gauge(progress) {
  const arc = 'M 12 100 A 88 88 0 0 1 188 100';
  return html`<svg viewBox="0 0 200 110" aria-hidden="true"><path class="dial-track" d="${arc}"/>
    ${progress>0?html`<path class="dial-fill" d="${arc}" pathLength="100" stroke-dasharray="${Math.min(progress,1)*100} 101"/>`:''}</svg>`;
}

// Whole numbers for calories, and for grams once they're above 10 (0.3 g of fat stays readable).
const kcalText = value => Math.round(value || 0).toLocaleString();
const gramText = value => (Math.abs(value) >= 10 ? Math.round(value) : Math.round(value * 10) / 10).toLocaleString();
const rowAmount = row => row.gramsPerServing ? gramText(row.portions * row.gramsPerServing)+' g' : row.mlPerServing ? gramText(row.portions * row.mlPerServing)+' ml' : amount(row.portions)+(row.portions===1?' serving':' servings');

function overview(entries,goals,past,date) {
  const calories = Math.round(total(entries,'kcal'));
  const goal = goals.kcal, fraction = goal ? Math.min(calories/goal,1) : 0, over = goal && calories > goal;
  return html`<section class="card diet-energy meals-summary${over ? ' over' : ''}"><header class="card-head"><h2>Daily energy</h2>
    ${past || !goal ? '' : html`<button type="button" class="link-btn" data-diet-goals>Edit goal</button>`}</header>
    <div class="energy-total">
      <div class="energy-dial">${gauge(fraction)}<div class="dial-value">${goal
        ? html`<strong>${kcalText(Math.abs(goal-calories))}</strong><small>kcal ${over ? 'over' : 'left'}</small>`
        : html`<strong>${kcalText(calories)}</strong><small>kcal eaten</small>`}</div></div>
      <div class="energy-summary">
        ${goal ? html`<b>${kcalText(calories)} eaten</b><small>Goal · ${goal.toLocaleString()} kcal</small>`
          : past ? html`<small>No goal that day</small>`
          : html`<small>No goal set</small><button type="button" class="btn btn-primary btn-sm" data-diet-goals>Set goal</button>`}
      </div>
    </div>
    <div class="diet-macros">${nutrients.slice(1).map(([id,label])=>{
      const grams=total(entries,id),missing=entries.some(row=>row[id]==null),goal=goals[id];
      const value=missing && entries.every(row=>row[id]==null)?'–':gramText(grams)+' g';
      return html`<div class="macro-meter" data-macro="${id}"><div class="macro-line"><b>${label}</b><span>${value}${goal?html`<small> / ${goal} g</small>`:''}</span></div>
        <progress class="macro-track" aria-label="${label} goal" max="100" value="${goal?Math.min(100,grams/goal*100):0}"></progress></div>`;
    })}</div></section>
    ${waterPanel(date)}
    ${mealDiary(entries,date)}
    `;
}
function mealDiary(entries,date) {
  const earlier = meal => diary().some(row=>row.meal===meal && row.date<date);
  return meals.map(meal=>{
    const rows=entries.filter(row=>row.meal===meal), kcal=total(rows,'kcal'), protein=total(rows,'protein');
    return html`<section class="card meal-card" data-meal="${meal}"><header class="card-head"><div class="meal-title"><h2>${meal}</h2>
        <small>${rows.length ? html`${kcalText(kcal)} kcal${protein ? html` · ${gramText(protein)} g protein` : ''}` : 'Nothing yet'}</small></div>
        <button class="icon-btn meal-add" type="button" data-diet-action="add" aria-label="Add food to ${meal}">${icons.plus}</button></header>
      ${rows.length ? html`<div class="meal-rows">${rows.map(row=>html`<button type="button" class="row row-btn meal-row" data-edit-food="${row.id}"><span class="row-main"><b>${row.name}</b><small>${rowAmount(row)}${row.protein!=null ? html` · P ${gramText(row.protein*row.portions)} g` : ''}${row.source==='AI estimate' ? ' · AI estimate' : ''}</small></span><span class="meal-row-kcal">${kcalText(row.kcal*row.portions)}<small>kcal</small></span></button>`)}</div>` : ''}
      ${rows.length || earlier(meal) ? html`<div class="meal-actions">${earlier(meal) ? html`<button class="link-btn" type="button" data-diet-action="repeat">Repeat meal</button>` : ''}${rows.length ? html`<button class="link-btn" type="button" data-diet-action="recipe">Save as recipe</button>` : ''}</div>` : ''}</section>`;
  });
}
async function takeFoodPhoto(mode) {
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  let stream;
  let stopWatchingAccount;
  const stop = () => {
    stream?.getTracks().forEach(track => track.stop());
    stream = undefined;
  };
  try {
    return await openSheet({
      title: 'Food camera',
      className: 'food-camera-sheet',
      body: html`<div class="food-camera-frame ${mode === 'barcode' ? 'barcode' : mode === 'label' ? 'label' : 'meal'}"><video class="food-camera-preview" aria-label="Camera preview" autoplay muted playsinline hidden></video><span class="food-camera-guide" aria-hidden="true"></span></div>
        <p data-camera-status class="muted small food-camera-status" role="status">Opening camera…</p>
        <input type="file" accept="image/*" data-camera-file hidden>
        <div class="food-camera-controls"><button type="button" class="icon-btn food-camera-torch" data-camera-torch aria-label="Flashlight" aria-pressed="false" hidden>${icons.bolt}</button>
          <button type="button" class="food-camera-shutter" data-capture-food aria-label="Take photo" disabled><span aria-hidden="true"></span></button><span class="food-camera-spacer" aria-hidden="true"></span></div>`,
      actions: [{label:'Choose photo',tone:'secondary',onClick:(_,sheet)=>sheet.querySelector('[data-camera-file]').click()},
        {label:'Cancel',tone:'ghost'}],
      onMount(sheet, close) {
        const fileInput = sheet.querySelector('[data-camera-file]');
        fileInput.addEventListener('change', () => {
          const photo = fileInput.files[0];
          if (photo) { stop(); close(photo); }
        });
        const video = sheet.querySelector('video');
        const status = sheet.querySelector('[data-camera-status]');
        const shutter = sheet.querySelector('[data-capture-food]');
        const torch = sheet.querySelector('[data-camera-torch]');
        let torchOn = false;
        torch.onclick = async () => {
          const track = stream?.getVideoTracks()[0];
          if (!track) return;
          try {
            await track.applyConstraints({ advanced: [{ torch: !torchOn }] });
            torchOn = !torchOn;
            torch.setAttribute('aria-pressed', String(torchOn));
            torch.classList.toggle('on', torchOn);
          } catch { torch.hidden = true; status.textContent = 'This phone does not allow the flashlight here.'; }
        };
        const isOpen = () => !signal.aborted && !sheet.closest('.sheet-backdrop')?.inert;
        const closeCamera = () => { stop(); close(); };
        stopWatchingAccount = listen('gym:account', closeCamera);
        document.addEventListener('visibilitychange', () => {
          if (document.hidden && stream) closeCamera();
        }, { signal });
        window.addEventListener('pagehide', closeCamera, { signal });
        shutter.onclick = () => {
          if (!video.videoWidth || !isOpen()) return;
          shutter.disabled = true;
          const scale = Math.min(1, (mode ? 2400 : 1280) / Math.max(video.videoWidth, video.videoHeight));
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(video.videoWidth * scale);
          canvas.height = Math.round(video.videoHeight * scale);
          const frame = canvas.getContext('2d');
          if (!frame) {
            status.textContent = 'Could not take a photo. Choose one from your library.';
            shutter.disabled = false;
            return;
          }
          frame.drawImage(video, 0, 0, canvas.width, canvas.height);
          canvas.toBlob(photo => {
            if (!isOpen()) return;
            if (photo) { stop(); close(photo); }
            else {
              status.textContent = 'Could not take a photo. Try again.';
              shutter.disabled = false;
            }
          }, 'image/jpeg', 0.88);
        };
        async function startCamera() {
          try {
            const opened = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
            if (!isOpen() || document.hidden) {
              opened.getTracks().forEach(track => track.stop());
              close();
              return;
            }
            stream = opened;
            video.srcObject = stream;
            await video.play();
            if (!isOpen()) return;
            video.hidden = false;
            // The flashlight button shows only on phones whose camera reports one (most Android phones).
            try { torch.hidden = !stream.getVideoTracks()[0]?.getCapabilities?.().torch; } catch { torch.hidden = true; }
            status.textContent = mode==='barcode' ? 'Frame the entire barcode with space at both ends.' : mode==='label' ? 'Fill the frame with the nutrition table. Tilt the pack to reduce glare.' : 'Frame one food, then take the photo.';
            shutter.disabled = false;
          } catch {
            stop();
            if (isOpen()) status.textContent = 'Camera unavailable. Choose a photo from your device.';
          }
        }
        void startCamera();
      },
    });
  } finally {
    lifecycle.abort();
    stopWatchingAccount?.();
    stop();
  }
}
const waterKey = () => key()+':water';
const waterEntries = () => read(waterKey(),[]);
const waterGoal = () => read(waterKey()+':goal',2000);
const validWaterAmount = value => Number.isInteger(value) && value>0 && value<=10000;

const checklistKey=()=>key()+':checklist';
const checklist=()=>read(checklistKey(),[]);


function checklistPanel(date){
  const items=checklist();
  return html`<section class="card water-log" data-key="checklist-${date}"><header class="card-head"><h2>Daily checklist</h2><small>${items.filter(item=>item.days.includes(date)).length} / ${items.length}</small></header>
    ${items.length ? html`<div class="check-list">${items.map(item=>html`<div class="meal-check-row" data-key="${item.id}"><label><input type="checkbox" data-meal-check="${item.id}" ${item.days.includes(date)?html`checked`:''}><span>${item.label}</span></label>
      <button class="icon-btn" type="button" data-remove-check="${item.id}" aria-label="Remove ${item.label}">${icons.trash}</button></div>`)}</div>` : ''}
    <form data-add-check><label class="sr-only" for="meal-check-name">Daily checklist item</label><input class="input" id="meal-check-name" name="label" maxlength="100" required placeholder="Add a daily item"><button class="btn btn-soft" type="submit">Add</button></form></section>`;
}

// Water lives on Overview (no tab of its own): total, quick adds, a custom amount and undo.
function waterPanel(date) {
  const drinks=waterEntries().filter(entry=>entry.date===date);
  const consumed=drinks.reduce((sum,entry)=>sum+entry.ml,0), goal=waterGoal();
  return html`<section class="card water-log meals-water">
    <header class="card-head"><h2>Water</h2><p class="water-total"><strong>${consumed.toLocaleString()}</strong> / ${goal.toLocaleString()} ml</p></header>
    <progress aria-label="Daily water goal" value="${Math.min(consumed,goal)}" max="${goal}"></progress>
    <div class="water-quick">${[250,500,750].map(ml=>html`<button class="chip" type="button" data-water-add="${ml}">+ ${ml} ml</button>`)}</div>
    <form data-custom-water class="water-custom"><label class="sr-only" for="custom-water">Custom amount in ml</label><input id="custom-water" name="ml" class="input" type="number" inputmode="numeric" min="1" max="10000" step="1" required placeholder="Other amount (ml)"><button class="btn btn-soft" type="submit">Add</button></form>
    <div class="water-links">${drinks.length?html`<button type="button" class="link-btn" data-remove-water="${drinks.at(-1).id}">Undo last drink · ${drinks.at(-1).ml} ml</button>`:html`<span></span>`}</div></section>`;
}

export function foodBackupControls() {
  return html`<details class="card"><summary>Food backup</summary>
    <div class="btn-row">${button('json','Export JSON')} ${button('csv','Export CSV')} ${button('import','Import diary')}</div>
    <input type="file" accept=".json,.csv,application/json,text/csv" data-diet-import hidden></details>`;
}
/** Today's calories and water against their goals, for the Today screen. */
// The Android evening notification: today at the reminder time while something is still
// open, otherwise tomorrow at that time with the whole list. Off when the reminder is off.
let lastReminder = '';
export function syncEveningReminder() {
  const time = eveningReminder(), items = checklist();
  let plan = null;
  if (time && items.length) {
    const [h, m] = time.split(':').map(Number), now = new Date(), at = new Date(now);
    at.setHours(h, m, 0, 0);
    const today = ymd(), open = items.filter(item => !item.days.includes(today));
    const waterLeft = waterEntries().length ? Math.max(0, waterGoal() - waterEntries().filter(e => e.date === today).reduce((s, e) => s + e.ml, 0)) : 0;
    const list = labels => labels.length === 1 ? labels[0] + ' is still open.' : labels.slice(0, 4).join(', ') + (labels.length > 4 ? ' and ' + (labels.length - 4) + ' more' : '') + ' are still open.';
    if (at > now && (open.length || waterLeft)) plan = [at.getTime(), open.length ? list(open.map(item => item.label)) : waterLeft.toLocaleString() + ' ml water left today.'];
    else if (at <= now) { at.setDate(at.getDate() + 1); plan = [at.getTime(), list(items.map(item => item.label))]; }
  }
  const value = plan ? plan.join('|') : '';
  if (value === lastReminder) return;
  lastReminder = value;
  scheduleChecklistReminder(plan?.[0] ?? null, 'Evening check-in', plan?.[1] ?? '');
}

export function todayFuel() {
  const date = ymd(), rows = diary().filter(row => row.date === date);
  const water = waterEntries().filter(entry => entry.date === date).reduce((sum, entry) => sum + entry.ml, 0);
  const open = checklist().filter(item => !item.days.includes(date));
  return { kcal: Math.round(total(rows, 'kcal')), kcalGoal: (read(goalKey(), {}) || {}).kcal || 0, water, waterGoal: waterGoal(),
    checklistOpen: open.map(item => item.label), checklistTotal: checklist().length, tracksWater: waterEntries().length > 0 };
}
const reminderKey = () => key() + ':evening-reminder';
/** Time ("HH:MM") after which Today shows the evening check-in, or '' when turned off. Default 20:00. */
export const eveningReminder = () => { const v = read(reminderKey(), '20:00'); return v === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '20:00'; };
export const setEveningReminder = value => write(reminderKey(), value);
/** Opens Meals on today's date at the given section the next time it renders. */
export function showDietSection(name) { if (name === 'Water') name = 'Overview'; if (sections.includes(name)) { owner = key(); section = name; selected = null; } }

export function renderDiet() {
  if (owner !== key()) { owner=key();selected=null;section='Overview'; }
  if(read(key()+':schema',0)!==2){
    const raw=read(key(),null);
    if(raw===null)write(key()+':schema',2);
    else try{validateDiary(raw);if(write(key(),raw.map(row=>({...row,schemaVersion:2}))))write(key()+':schema',2);}catch{/* Keep unreadable legacy data for backup. */}
  }
  const date = selected || ymd(), entries = diary().filter(row=>row.date === date);
  const goals=goalsOn(read(goalKey()+':history',null), read(goalKey(),{}) || {}, date, ymd());
  render($('page-diet'),html`<header class="top"><h1>Meals</h1><div class="top-actions">${streakBadge()}<button type="button" class="icon-btn" data-open-settings aria-label="Settings">${icons.settings}</button></div></header>
    <div role="tablist" aria-label="Meals sections" class="section-tabs app-section-tabs">${sections.map(name=>html`<button type="button" role="tab" id="diet-tab-${name}" data-diet-tab="${name}" aria-selected="${section===name ? 'true' : 'false'}" aria-controls="diet-panel" tabindex="${section===name?0:-1}">${name}</button>`)}</div>
    <div role="tabpanel" id="diet-panel" data-key="diet-${section}" aria-labelledby="diet-tab-${section}">
    <div class="diet-date"><button class="icon-btn" data-diet-action="prev" aria-label="Previous day">${icons.back}</button><b class="diet-day-label" data-key="diet-day-label-${date}">${date === ymd() ? 'Today' : fmtLong(date)}</b><button class="icon-btn" data-diet-action="next" aria-label="Next day">${icons.chevron}</button></div>
    <div class="diet-day" data-key="diet-day">${section==='Overview' ? overview(entries,goals,date<ymd(),date) : checklistPanel(date)}</div></div>`);
  syncEveningReminder();
}

const field = (name,label,value,attributes) => html`<label class="field"><span>${label}</span>
  <input class="input" name="${name}" value="${value}" ${attributes}></label>`;

function foodFields(row={}, removable=false, compact=false) {
  return html`<fieldset class="diet-food-fields${compact ? ' diet-food-card' : ''}" data-grams="${row.gramsPerServing || ''}" data-ml="${row.mlPerServing || ''}"><legend>Food</legend>
    ${field('food','Name',row.name || '',html`required maxlength="100"`)}
    ${field('portions',row.gramsPerServing ? 'Amount (g)' : row.mlPerServing ? 'Amount (ml)' : 'Servings',row.portions === '' ? '' : (row.portions ?? 1)*(row.gramsPerServing || row.mlPerServing || 1),html`type="number" step="any" min="0.01" max="100000" required`)}
    ${[['Serving',row.servingAmount],['Pack',row.packAmount],['Drained pack',row.drainedAmount]].filter(([,n])=>Number.isFinite(n)&&n>0).map(([label,n])=>html`<button type="button" class="link-btn" data-food-amount="${n}">${label} · ${n} ${row.mlPerServing?'ml':'g'}</button>`)}
    ${compact ? html`<p class="diet-row-total" data-row-total aria-live="polite"></p>` : ''}
    ${compact ? html`<details class="diet-values"><summary>Values ${row.gramsPerServing?'per 100 g':row.mlPerServing?'per 100 ml':'per serving'}</summary>` : ''}
    <div class="diet-nutrients"><p class="diet-nutrients-basis" aria-hidden="true">${row.gramsPerServing?'Per 100 g':row.mlPerServing?'Per 100 ml':'Per serving'}</p>${nutrients.map(([key,label,unit])=>{
      // Short visible label; the full one ("Energy per serving (kcal)") is still what screen readers hear.
      const basis=row.gramsPerServing?' per 100 g':row.mlPerServing?' per 100 ml':' per serving';
      return html`<label class="field"><span>${label}<span class="sr-only">${basis}</span> (${unit})</span>
  <input class="input" name="${key}" value="${row[key] ?? ''}" type="number" step="any" min="0" max="10000" inputmode="decimal"></label>`;
    })}</div>${compact ? html`</details>` : ''}
    ${removable ? html`<button type="button" class="link-btn" data-remove-food>Remove food</button>` : ''}</fieldset>`;
}

// Live totals for the AI sheets: each food's kcal and protein for the amount typed,
// and the whole meal at the top. Updated as amounts or values change.
function updateFoodTotals(sheet){
  let kcal=0, protein=0, count=0;
  for(const group of sheet.querySelectorAll('fieldset.diet-food-fields')){
    const value=name=>group.querySelector('[name="'+name+'"]')?.valueAsNumber;
    const base=Number(group.dataset.grams||group.dataset.ml)||1, factor=(value('portions')||0)/base;
    const rowKcal=(value('kcal')||0)*factor, rowProtein=(value('protein')||0)*factor;
    kcal+=rowKcal; protein+=rowProtein; count++;
    const line=group.querySelector('[data-row-total]');
    if(line)line.textContent='≈ '+kcalText(rowKcal)+' kcal'+(rowProtein?' · '+gramText(rowProtein)+' g protein':'');
  }
  const total=sheet.querySelector('[data-food-total]');
  if(total){total.hidden=!count;total.querySelector('b').textContent=kcalText(kcal)+' kcal';total.querySelector('small').textContent=(protein?gramText(protein)+' g protein · ':'')+count+(count===1?' food':' foods');}
}

const MEAL_EXAMPLES = [
  'yes i eat 1 big donner with everything its very yummy i yes hungry',
  'abhandumilah i want eat horse how much calorie does horse have',
  'i had 2 eggs and toast with a suspicious amount of butter',
  'i ate a mountain of rice and like 6 chicken nuggets',
  'one big bowl of cereal and a banana that looked at me funny',
  'i ate 2 slices of pizza and the second one was basically all cheese',
  'i had fries and then i ate three bites of someone elses burger',
  'i drank a whole iced coffee and forgot to eat breakfast',
];
let mealExampleIndex = Math.floor(Math.random() * MEAL_EXAMPLES.length);
function nextMealExample() {
  const offset = 1 + Math.floor(Math.random() * (MEAL_EXAMPLES.length - 1));
  mealExampleIndex = (mealExampleIndex + offset) % MEAL_EXAMPLES.length;
  return MEAL_EXAMPLES[mealExampleIndex];
}

// Backing out of a scan or form (say Barcode instead of Label) returns to this menu.
export async function chooseFoodMethod(meal) {
  while (await chooseFoodMethodOnce(meal)) { /* show the menu again */ }
}
async function chooseFoodMethodOnce(meal) {
  const owner=key();
  const methods=[
    ['barcode','Barcode',icons.barcode],['label','Nutrition label',icons.label],
    ['photo','Meal photo',icons.camera],['manual','Create food',icons.edit],
  ];
  if(diary().length || favorites().length || recipes().length)methods.push(['saved','Recent & saved',icons.clock]);
  // One tap logs the same food and amount again: this meal's usual foods first, then the rest.
  const seen=new Set(), quick=[];
  for(const row of [...diary()].reverse().sort((a,b)=>(b.meal===meal)-(a.meal===meal))){
    if(seen.has(row.name.toLowerCase()))continue;
    seen.add(row.name.toLowerCase());quick.push(row);
    if(quick.length===5)break;
  }
  const ai=foodVisionStatus();
  const unavailable={disabled:'AI estimates are unavailable in this build.', offline:'Go online to use AI estimates.',
    signedOut:'Sign in to use AI estimates.', connecting:'Finish signing in to use AI estimates.'};
  const choice=await openSheet({title:'Add food',subtitle:meal,settleHistory:true,className:'food-add-sheet',
    body:html`${ai === 'ready' ? html`<div class="food-describe"><label class="field"><span>Describe what you ate</span>
        <textarea class="input" name="describe" rows="2" maxlength="600" placeholder="${nextMealExample()}"></textarea></label>
        <button type="button" class="btn btn-primary btn-block" data-describe>Estimate with AI</button></div>` : html`<p class="muted small">${unavailable[ai]}</p>`}
      <div class="food-methods">${methods.map(([id,label,icon])=>html`<button type="button" class="btn btn-soft" data-food-method="${id}">${icon}<span>${label}</span></button>`)}</div>
      ${quick.length ? html`<h3 class="food-quick-title">Quick add</h3><div class="food-quick">${quick.map((row,i)=>html`<button type="button" class="row row-btn" data-quick-food="${i}" aria-label="Add ${row.name}, ${rowAmount(row)}"><span class="row-main"><b>${row.name}</b><small>${rowAmount(row)} · ${kcalText(row.kcal*row.portions)} kcal</small></span><span class="food-quick-plus" aria-hidden="true">${icons.plus}</span></button>`)}</div>` : ''}`,
    onMount(sheet,close){
      on(sheet,'click','[data-food-method]',(_,button)=>close(button.dataset.foodMethod));
      on(sheet,'click','[data-quick-food]',(_,button)=>close({quick:quick[+button.dataset.quickFood]}));
      const describe=sheet.querySelector('[name=describe]');
      describe?.addEventListener('click', () => { describe.placeholder = nextMealExample(); });
      const estimate=()=>{const text=describe.value.trim();if(text)close({describe:text});else describe.focus();};
      on(sheet,'click','[data-describe]',estimate);
      // Enter estimates (Shift+Enter still starts a new line).
      describe?.addEventListener('keydown',event=>{if(event.key==='Enter'&&!event.shiftKey){event.preventDefault();estimate();}});
    },
    actions:[{label:'Cancel'}]});
  if(!choice || owner!==key())return false;
  if(choice.quick){
    const row={...choice.quick,id:newSessionId(),date:selected||ymd(),meal};
    if(write(owner,[...diary(),row])){
      renderDiet();
      toast('Added '+row.name+'.',{action:{label:'Undo',onClick:()=>{if(key()===owner&&write(owner,diary().filter(r=>r.id!==row.id)))renderDiet();}}});
    }
    return false;
  }
  const saved=choice.describe ? await editFood(meal,null,false,null,'describe',choice.describe) : await editFood(meal,null,choice==='photo',null,choice);
  return !saved && owner===key();
}

// What the AI learns from: the foods this person logged before, with the amount
// they really ate and the values they kept. Foods named in the text come first,
// so "Landfrischkäse leicht" brings back the 200 g they logged last time.
function aiContext(text=''){
  const split=value=>String(value).toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(word=>word.length>2);
  const words=new Set(split(text));
  const latest=new Map();
  for(const row of diary())if(row.name&&row.kcal!=null)latest.set(row.name.toLowerCase(),row);
  const rows=[...latest.values()].reverse();
  const named=row=>split(row.name).some(word=>words.has(word));
  const basis=row=>row.gramsPerServing?'per 100 g':row.mlPerServing?'per 100 ml':'per serving';
  const lines=[...rows.filter(named),...rows.filter(row=>!named(row))].slice(0,30).map(row=>
    row.name+': ate '+rowAmount(row)+' ('+[basis(row),Math.round(row.kcal)+' kcal',row.protein!=null?amount(row.protein)+' g protein':'',row.carbs!=null?amount(row.carbs)+' g carbs':'',row.fat!=null?amount(row.fat)+' g fat':''].filter(Boolean).join(', ')+')');
  return lines.join('\n').slice(0,2000);
}

// One editable row per food the AI found; the caption says it is an estimate and why.
const aiRound=(value,step=1)=>value==null||!Number.isFinite(value)?null:Math.round(value/step)*step;
function aiRow(list,item){
  const range=item.grams_low&&item.grams_high&&item.grams_high>item.grams_low?'Estimate '+aiRound(item.grams_low)+'–'+aiRound(item.grams_high)+' g':'Estimate';
  appendContent(list,foodFields({name:String(item.name).slice(0,100),gramsPerServing:100,portions:Math.max(1,aiRound(item.grams))/100,
    kcal:aiRound(item.kcal_100g),protein:aiRound(item.protein_100g,.1),carbs:aiRound(item.carbs_100g,.1),fat:aiRound(item.fat_100g,.1)},true,true));
  const group=list.lastElementChild;
  group.foodSnapshot={source:'AI estimate'};group.dataset.ai='';
  const note=document.createElement('p');note.className='muted small diet-ai-note';note.textContent=range+(item.assumption?' · '+item.assumption:'');
  group.querySelector('[data-row-total]').after(note);
}
// The AI's one follow-up question, with its answers as chips.
function askChips(text,options,answer){
  const ask=document.createElement('div');ask.className='diet-ai-ask';
  const q=document.createElement('p');q.textContent=text;ask.append(q);
  const row=document.createElement('div');row.className='chips wrap';
  for(const option of options.slice(0,4)){const chip=document.createElement('button');chip.type='button';chip.className='chip';chip.textContent=option;chip.onclick=()=>answer(option);row.append(chip);}
  ask.append(row);return ask;
}

// No consent popup (the owner's call, 7 Dec 2026): the sheets say the AI is Google's Gemini instead.
const aiConsent=async()=>true;

async function editFood(meal, existing, scan=false, initialPhoto, mode='manual', describeText='') {
  const accountKey=key(), date=selected || ymd(), recent=[...new Set(diary().slice().reverse().map(row=>row.name))].slice(0,8);
  const picking=mode==='saved';
  let photoUrl, worker;
  const lifetime=new AbortController();
  const stopAccount=listen('gym:account',()=>{if(key()!==accountKey)lifetime.abort();});
  const title = {describe:'Describe your meal',barcode:'Scan barcode',label:foodVisionReady()?'AI scan':'Scan nutrition label',photo:'Scan meal photo',saved:'Recent & saved',manual:existing?'Edit food':'Create food'}[mode] || (scan?'Scan food':existing?'Edit food':'Add food');
  const saved=await openSheet({title, settleHistory:true, subtitle:meal, className:'food-sheet', body:html`
    ${scan ? html`<div class="scan-hero"><span class="scan-hero-icon" aria-hidden="true">${icons.camera}</span>
      <div class="scan-hero-text"><b>${foodVisionReady()?'AI meal scan':'Photograph one food'}</b><small>${foodVisionReady()?'Snap your plate. The AI lists each food for you to check.':'The scan runs on this device.'}</small></div>
      <div class="scan-hero-actions"><button type="button" class="btn btn-primary" data-take-meal-photo>${icons.camera} Take photo</button><button type="button" class="btn btn-soft" data-choose-meal-photo>Choose photo</button></div></div>
      <input type="file" accept="image/*" name="photo" hidden>
      <img hidden alt="Selected meal" class="diet-photo"><p data-scan-status role="status" class="muted small"></p>
      <div class="diet-ai" data-ai-box hidden><button type="button" class="btn btn-primary btn-block" data-ai-meal>Estimate again</button>
        <div data-ai-question></div><p class="muted small" data-ai-status role="status"></p>
        <div class="diet-ai-extras" data-ai-extras hidden><button type="button" class="chip" data-add-oil>+ Oil, 1 tbsp</button><button type="button" class="chip" data-add-sauce>+ Sauce</button></div></div>` : ''}
    ${mode==='barcode'||mode==='label' ? html`<div class="scan-hero"><span class="scan-hero-icon" aria-hidden="true">${mode==='barcode'?icons.barcode:icons.label}</span>
      <div class="scan-hero-text"><b>${mode==='barcode'?(foodVisionReady()?'AI barcode scan':'Photograph the barcode'):(foodVisionReady()?'AI scan':'Photograph the nutrition table')}</b><small>${mode==='barcode'?'Snap the barcode with its numbers.':foodVisionReady()?'Snap the nutrition table. The AI fills in the rest.':'Fill the photo with the table. Tilt the pack to avoid glare.'}</small></div>
      <div class="scan-hero-actions"><button type="button" class="btn btn-primary" data-package-camera>${icons.camera} Take photo</button><button type="button" class="btn btn-soft" data-package-choose>Choose photo</button></div></div><input hidden type="file" accept="image/*" data-package-file>
      <div data-package-preview hidden class="${foodVisionReady()?'package-preview ai-scan':'package-preview'}"><canvas class="package-crop-photo" aria-label="Selected package photo"></canvas><div class="btn-row"><button class="link-btn" type="button" data-rotate-package>Rotate</button><button class="link-btn" type="button" data-crop-package>Crop</button></div><p data-crop-hint hidden></p>
      <button type="button" class="btn btn-primary" data-read-package>${mode==='barcode'?'Read barcode':'Scan label'}</button>${mode==='label'&&foodVisionReady()?html`<button type="button" class="btn btn-soft" data-read-local>Read on this device</button>`:''}</div><p role="status" data-package-status></p>${mode==='label' ? html`<details data-label-transcript hidden><summary>Detected label text</summary><pre></pre></details>` : ''}` : ''}
    ${mode==='describe' ? html`<div class="diet-ai food-describe describe-head"><label class="field"><span>What you ate</span><textarea class="input" name="describe" rows="2" maxlength="600">${describeText}</textarea></label>
      <div class="describe-row"><p class="muted small" data-describe-status role="status"></p><button type="button" class="btn btn-soft btn-sm" data-describe-run>Estimate again</button></div>
      <div data-describe-question></div></div>` : ''}
    ${mode==='describe' || scan ? html`<div class="diet-food-total" data-food-total hidden><span>Meal total</span><b></b><small></small></div>` : ''}
    ${mode==='barcode' ? libraryFields() : ''}
    ${mode==='saved' && favorites().length ? choiceField({label:'Favorites',value:'Choose food',field:'diet-favorite'}) : ''}
    ${mode==='saved' && recipes().length ? choiceField({label:'Saved meals',value:'Choose recipe',field:'diet-recipe'}) : ''}
    ${mode==='saved' && recent.length ? choiceField({label:'Recent foods',value:'Choose food',field:'diet-recent'}) : ''}
    <div data-food-list>${scan || picking ? '' : foodFields(existing || {})}</div>
    ${scan || mode==='describe' ? html`<button type="button" class="link-btn" data-extra-food>Add another food</button>` : ''}
    ${!scan && mode!=='describe' ? html`<label class="toggle compact food-favorite-toggle"><input type="checkbox" data-save-favorite><span>Save to favorite foods</span></label>` : ''}
    <p class="form-error" aria-live="polite"></p>`,
    onMount(sheet) {
      const field = name=>sheet.querySelector('[name="'+name+'"]'), list=sheet.querySelector('[data-food-list]');
      on(sheet,'click','[data-food-amount]',(_,btn)=>{btn.closest('fieldset').querySelector('[name=portions]').value=btn.dataset.foodAmount;updateFoodTotals(sheet);});
      sheet.addEventListener('input',()=>updateFoodTotals(sheet));
      sheet.addEventListener('click',event=>{if(event.target.closest('[data-remove-food],[data-extra-food],[data-add-oil],[data-add-sauce]'))setTimeout(()=>updateFoodTotals(sheet));});
      function selectFood(row) {
        if(picking){
          sheet.querySelector('[data-save-favorite]').closest('label').hidden=false;
          sheet.querySelector('button[type=submit]').hidden=false;
        }
        replaceContent(list,foodFields(row));
        list.querySelector('fieldset').foodSnapshot = row;
      }
      if(picking){
        sheet.querySelector('[data-save-favorite]').closest('label').hidden=true;
        sheet.querySelector('button[type=submit]').hidden=true;
      }
      const savedForCode=code=>[...favorites()].reverse().find(r=>r.gtin===code)||diary().slice().reverse().find(r=>r.gtin===code);
      mountLibrary(sheet,selectFood,()=>key()===accountKey && sheet.isConnected && !sheet.closest('.sheet-backdrop')?.inert,{
        saved:code=>{const row=savedForCode(code);return row&&{...row,id:undefined,date:undefined,meal:undefined};},
        missing(code,name){
          // New product: the barcode goes with the food, and saving it makes the next scan instant.
          const product = {gtin:code,sourceId:'own:'+code,source:'Own entry'};
          const group = list.querySelector('fieldset');
          if (group) {
            group.foodSnapshot = {...group.foodSnapshot,...product};
            const input = group.querySelector('[name=food]');
            if (!input.value.trim() && name) input.value = name;
          } else selectFood({name,...product,gramsPerServing:100,portions:1});
          const favorite = sheet.querySelector('[data-save-favorite]');
          if (favorite) favorite.checked = true;
          list.querySelector('.diet-missing-actions')?.remove();
          const action = packageFile ? 'Read the nutrition label from this photo' : 'Scan the nutrition label';
          const row = document.createElement('div');
          row.className = 'btn-row diet-missing-actions';
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'btn btn-soft';
          button.dataset.barcodeLabel = '';
          button.textContent = action;
          row.append(button);
          list.prepend(row);
          list.querySelector('[name=food]')?.focus({preventScroll:true});
        },
      });
      let scanNumber=0, packageFile, firstCorner, crop, turns=0, cropping=false;
      const preview=sheet.querySelector('[data-package-preview]'), status=sheet.querySelector('[data-package-status]');
      let recognition;
      lifetime.signal.addEventListener('abort',()=>recognition?.abort(),{once:true});
      async function showPreview(){
        recognition?.abort();
        const request=++scanNumber;
        const canvas=await packageCanvas(packageFile,crop,turns,720);
        if(request!==scanNumber||lifetime.signal.aborted)return;
        const shown=preview.querySelector('canvas');shown.width=canvas.width;shown.height=canvas.height;
        shown.getContext('2d').drawImage(canvas,0,0);
        preview.hidden=false;
      }
      async function selectPackage(file){
        if(!file || lifetime.signal.aborted)return;
        packageFile=file;crop=null;turns=0;cropping=false;
        preview.hidden=true;preview.querySelector('[data-crop-hint]').hidden=true;
        status.textContent='';
        try{
          await showPreview();
          if(file!==packageFile||lifetime.signal.aborted)return;
          sheet.querySelector('[data-package-choose]').textContent='Replace';
          if(mode==='barcode'||mode==='label'&&foodVisionReady())await reviewPackage(preview.querySelector('[data-read-package]'));
        }catch(error){status.textContent=error.message;}
      }
      on(sheet,'click','[data-package-choose]',()=>sheet.querySelector('[data-package-file]').click());
      on(sheet,'click','[data-rotate-package]',async()=>{
        turns=(turns+1)%4;cropping=false;preview.querySelector('[data-crop-hint]').hidden=true;
        status.textContent='';await showPreview();
      });
      on(sheet,'click','[data-crop-package]',()=>{
        ++scanNumber;firstCorner=null;cropping=true;
        const hint=preview.querySelector('[data-crop-hint]');hint.hidden=false;hint.textContent='Tap two opposite corners around the area to read.';
      });
      on(sheet,'click','.package-crop-photo',async(event,img)=>{
        if(!cropping)return;
        const rect=img.getBoundingClientRect();
        let x=(event.clientX-rect.left)/rect.width,y=(event.clientY-rect.top)/rect.height;
        for(let i=0;i<turns;i++)[x,y]=[y,1-x];
        const parent=crop||{x:0,y:0,w:1,h:1};
        x=parent.x+x*parent.w;y=parent.y+y*parent.h;
        if(!firstCorner){firstCorner={x,y};preview.querySelector('[data-crop-hint]').textContent='Now tap the opposite corner.';return;}
        const w=Math.abs(x-firstCorner.x),h=Math.abs(y-firstCorner.y);
        if(w<0.01||h<0.01)return;
        crop={x:Math.min(x,firstCorner.x),y:Math.min(y,firstCorner.y),w,h};
        cropping=false;preview.querySelector('[data-crop-hint]').hidden=true;status.textContent='';await showPreview();
      });
      async function reviewPackage(trigger,kind=mode,local=false){
        if(!packageFile)return;
        // Labels: the AI reads them far better than on-device text recognition; it falls back here on failure.
        let fellBack=false;
        if(kind==='barcode'&&!local&&foodVisionReady()){
          recognition?.abort();recognition=new AbortController();
          if(await aiBarcode(trigger))return;
          fellBack=true;
        }
        if(kind==='label'&&!local&&foodVisionReady()&&await aiConsent('The label photo is sent to read the values.')){
          const outcome=await aiLabel(trigger);
          if(outcome!=='fallback')return;
          fellBack=true;
        }
        recognition?.abort();recognition=new AbortController();
        const request=++scanNumber;
        const active=()=>request===scanNumber && !lifetime.signal.aborted && sheet.isConnected && key()===accountKey;
        status.textContent=fellBack?'The AI didn’t answer, so this phone is reading the label. This can take a while…':'Reading photo on this device…';
        try{
          const result=await scanPackage(packageFile,kind,recognition.signal,crop,turns);
          if(!active())return;
          const text=kind==='barcode'?result:result.text;
          if(kind==='barcode'){
            const input=sheet.querySelector('[data-food-query]');input.value=text;input.dispatchEvent(new Event('input'));
            status.textContent='Read '+text+'.';
            sheet.querySelector('[data-barcode]')?.click(); // look it up straight away
            return;
          }
          const transcript=sheet.querySelector('[data-label-transcript]');if(transcript){transcript.hidden=false;transcript.querySelector('pre').textContent=text;}
          if(!Object.keys(parseLabel(text,0,result.blocks)).length && !Object.keys(parseLabel(text,1,result.blocks)).length){
            status.textContent='Could not read the nutrition values. Crop the table and scan again, or enter them below.';
            return;
          }
          const bases=labelColumns(text), options=bases.length?bases:['100g','100ml','portion'];
          const basis=options.length===1?options[0]:await chooseOption({trigger,title:'Choose label column',options:options.map(value=>({value,label:value}))});
          if(!basis||!active())return;
          const values=parseLabel(text,Math.max(0,bases.indexOf(basis)),result.blocks);
          if(!Object.keys(values).length){status.textContent='No readable values in this column. Enter them below.';return;}
          // Keep what is already known (name, barcode); only the read values change.
          const keep=list.querySelector('fieldset')?.foodSnapshot||{};
          selectFood({...keep,name:field('food')?.value||keep.name||'',...values,portions:1,gramsPerServing:undefined,mlPerServing:undefined,...(basis==='100g'?{gramsPerServing:100}:basis==='100ml'?{mlPerServing:100}:{}),source:keep.gtin?'Own entry':'Private label'});
          status.textContent='Check the values, enter the product name and confirm your amount.';
        }catch(error){
          if(!active()||error?.name==='AbortError')return;
          if(kind==='barcode'&&!local&&!fellBack&&foodVisionReady()&&await aiBarcode(trigger))return;
          if(active())status.textContent=error.message;
        }
      }
      // Gemini reads the barcode digits from the photo when the phone's decoder can't. True when it found them.
      async function aiBarcode(btn){
        const request=++scanNumber, file=packageFile;
        const active=()=>request===scanNumber && file===packageFile && sheet.isConnected && key()===accountKey;
        btn.disabled=true;status.textContent='Reading the barcode with AI…';
        try{
          const r=await analyzeFood(file,'barcode','',recognition.signal);
          if(!active())return true;
          const digits=String(r?.digits||'').replace(/\D/g,'');
          if(!/^\d{8,14}$/.test(digits)){status.textContent='No barcode found in this photo. Take it closer and straight on, or type the number below.';return true;}
          const input=sheet.querySelector('[data-food-query]');input.value=digits;input.dispatchEvent(new Event('input'));
          status.textContent='Read '+digits+'.';
          sheet.querySelector('[data-barcode]')?.click();
          return true;
        }catch(error){
          if(error?.name==='AbortError'||!active())return true;
          return false;
        }finally{btn.disabled=false;}
      }
      on(sheet,'click','[data-read-package]',(_,btn)=>reviewPackage(btn));
      on(sheet,'click','[data-read-local]',(_,btn)=>reviewPackage(btn,'label',true));
      // Returns 'done', 'stale' (another scan started) or 'fallback' (use the on-device reader).
      async function aiLabel(btn){
        recognition?.abort();recognition=new AbortController();
        const request=++scanNumber, file=packageFile;
        const active=()=>request===scanNumber && file===packageFile && sheet.isConnected && key()===accountKey;
        btn.disabled=true;status.textContent='Reading the label…';
        try{
          const raw=await analyzeFood(file,'label','',recognition.signal);
          if(!active())return 'stale';
          // -1 (or a missing value) means the AI couldn't read it: leave that field empty.
          const r={...raw};
          for(const k of ['kcal','protein','carbs','fat','sugar','saturated_fat','fiber','salt','serving_amount'])if(!(typeof r[k]==='number'&&r[k]>=0))r[k]=null;
          if(!r.readable||r.kcal==null){status.textContent='The AI couldn’t find a nutrition table here. Crop closer, or enter the values.';return 'done';}
          const keep=list.querySelector('fieldset')?.foodSnapshot||{};
          const basis=r.basis==='100ml'?{mlPerServing:100}:r.basis==='100g'?{gramsPerServing:100}:{};
          selectFood({...keep,name:field('food')?.value||keep.name||r.name||'',kcal:r.kcal,protein:r.protein,carbs:r.carbs,fat:r.fat,sugar:r.sugar??undefined,portions:1,gramsPerServing:undefined,mlPerServing:undefined,...basis,
            ...(r.basis==='serving'&&r.serving_amount?{servingAmount:r.serving_amount}:{}),source:keep.gtin?'Own entry':'AI label read'});
          status.textContent='Read by AI'+(r.basis==='serving'?' (per serving)':'')+'. Check each value against the pack.';
          return 'done';
        }catch(error){
          if(error?.name==='AbortError'||!active())return 'stale';
          return 'fallback';
        }finally{btn.disabled=false;}
      }
      on(sheet,'click','[data-barcode-label]',async(_,btn)=>{
        if(!packageFile){const file=await takeFoodPhoto('label');if(!file||key()!==accountKey)return;packageFile=file;crop=null;turns=0;await showPreview();}
        btn.closest('.diet-missing-actions')?.remove();
        await reviewPackage(btn,'label');
      });
      on(sheet,'click','[data-package-camera]',async()=>{const file=await takeFoodPhoto(mode);if(file && key()===accountKey)await selectPackage(file);});
      on(sheet,'change','[data-package-file]',(_,input)=>{const file=input.files[0];input.value='';void selectPackage(file);});
      on(sheet,'click','[data-choice=diet-favorite]',async (_,trigger)=>{
        const foods=favorites(), id=await chooseOption({trigger,title:'Favorite foods',options:foods.map(r=>({value:r.id,label:r.name})).sort(byLabel)});
        const found=foods.find(r=>r.id===id);
        if(found && key()===accountKey && sheet.isConnected)selectFood(found);
      });
      on(sheet,'click','[data-choice=diet-recipe]',async (_,trigger)=>{
        const versions=recipes().filter((r,i,all)=>all.findLastIndex(v=>v.name===r.name)===i);
        const id=await chooseOption({trigger,title:'Saved meals',options:versions.map(r=>({value:r.id,label:r.name})).sort(byLabel)});
        const found=versions.find(r=>r.id===id);
        if(found && key()===accountKey && sheet.isConnected) selectFood({...found.food,recipeVersion:id});
      });
      on(sheet,'click','[data-choice=diet-recent]',async (_,trigger)=>{
        const value = await chooseOption({trigger,title:'Recent foods',options:recent.map(name=>({value:name,label:name})).sort(byLabel)});
        if (!value || accountKey !== key() || !sheet.isConnected) return;
        const row = diary().slice().reverse().find(item=>item.name===value);
        if (!row) return;
        selectFood(row);
        trigger.querySelector('span').textContent = value;
        trigger.setAttribute('aria-label','Recent foods: '+value);
      });
      if(mode==='describe'){
        const status=sheet.querySelector('[data-describe-status]'), question=sheet.querySelector('[data-describe-question]'), runButton=sheet.querySelector('[data-describe-run]');
        let run;
        lifetime.signal.addEventListener('abort',()=>run?.abort(),{once:true});
        const estimate=async(extra='')=>{
          const text=field('describe').value.trim();
          if(!text){field('describe').focus();return;}
          if(!await aiConsent('What you type is sent to estimate each food and amount.'))return;
          run?.abort();run=new AbortController();
          const mine=run, current=()=>mine===run&&sheet.isConnected&&key()===accountKey;
          runButton.disabled=true;status.textContent='Estimating with Gemini AI…';question.replaceChildren();
          try{
            const r=await describeFood(text+(extra?'\n'+extra:''),mine.signal,aiContext(text));
            if(!current())return;
            replaceContent(list,html``);
            for(const item of r.items||[])aiRow(list,item);
            updateFoodTotals(sheet);
            const count=(r.items||[]).length;
            status.textContent=count?'Estimates: check the amounts, then log.':(r.note||'No food found in that text.');
            if(r.question&&(r.question_options||[]).length)question.replaceChildren(askChips(r.question,r.question_options,option=>estimate((extra?extra+'\n':'')+r.question+' '+option)));
          }catch(error){if(error?.name!=='AbortError'&&current())status.textContent=error.message;}
          finally{if(mine===run)runButton.disabled=false;}
        };
        on(sheet,'click','[data-describe-run]',()=>estimate());
        on(sheet,'click','[data-extra-food]',()=>appendContent(list,foodFields({},true)));
        on(sheet,'click','[data-remove-food]',(_,btn)=>btn.closest('fieldset').remove());
        if(describeText)void estimate();
      }
      if(scan) {
        const scanPhoto=async file => {
          if (!file) return;
          if (file.size>12*1024*1024){
            sheet.querySelector('[data-scan-status]').textContent=photoUrl
              ? 'The new photo is over 12 MB. The previous photo is still shown.'
              : 'Choose an image smaller than 12 MB.';
            return;
          }
          worker?.terminate();
          replaceContent(list,html``);
          if (photoUrl) URL.revokeObjectURL(photoUrl);
          const url = photoUrl = URL.createObjectURL(file);
          mealFile=file; sheet.querySelector('[data-ai-box]').hidden=!foodVisionReady();
          sheet.querySelector('[data-ai-question]').replaceChildren(); sheet.querySelector('[data-ai-status]').textContent='';
          const img=sheet.querySelector('.diet-photo');
          const current = () => sheet.isConnected && photoUrl === url && key() === accountKey;
          img.src=url; img.hidden=false;
          if (foodVisionReady() && await aiConsent('The meal photo is sent to estimate each food and amount.')) {
            if (!current()) return;
            if (await runMealAI('',true)) return;
          }
          if (!current()) return;
          await scanOnDevice();
        };
        async function scanOnDevice() {
          if (!photoUrl) return;
          const url = photoUrl, img = sheet.querySelector('.diet-photo'), status = sheet.querySelector('[data-scan-status]');
          const current = () => sheet.isConnected && photoUrl === url && key() === accountKey;
          worker?.terminate();
          status.textContent='Scanning on this device…';
          try {
            await img.decode();
            if (!current()) return;
            const canvas=document.createElement('canvas');
            canvas.width=canvas.height=224;
            const ctx=canvas.getContext('2d');
            const side=Math.min(img.naturalWidth,img.naturalHeight)*224/256;
            ctx.drawImage(img,(img.naturalWidth-side)/2,(img.naturalHeight-side)/2,side,side,0,0,224,224);
            const pixels=ctx.getImageData(0,0,224,224).data;
            const scanWorker=worker=new Worker(scriptURL('js/meal-worker.js'),{type:'module'});
            scanWorker.onmessage=({data})=>{
              scanWorker.terminate();
              if (!current()) return;
              if (data.food) {
                appendContent(list,foodFields({...data.food,gramsPerServing:100,portions:''},true));
                status.textContent='Suggested '+data.food.name+'. Check the food, portion and estimated nutrients.';
              } else status.textContent=data.error ? 'Scan unavailable. Add the food manually.' : 'No confident food match. Try a closer photo or add the food manually.';
            };
            scanWorker.onerror=()=>{
              scanWorker.terminate();
              if (current()) status.textContent='Scan unavailable. Add the food manually.';
            };
            scanWorker.postMessage(pixels,[pixels.buffer]);
          } catch {
            if (current()) status.textContent='Could not scan this image. Try another photo or add the food manually.';
          }
        }
        let mealFile, aiRun;
        const aiStatus=sheet.querySelector('[data-ai-status]'), aiQuestion=sheet.querySelector('[data-ai-question]');
        // One editable row per food; the caption says it is an estimate and why.
        const addRow=(food,caption)=>{
          appendContent(list,foodFields(food,true));
          const group=list.lastElementChild;
          group.foodSnapshot={source:food.source};group.dataset.ai='';
          if(caption){const note=document.createElement('p');note.className='muted small diet-ai-note';note.textContent=caption;group.querySelector('legend').after(note);}
        };
        // True when the AI answered (even with no foods); false when it failed and the on-device scan should run.
        async function runMealAI(note='',asked=false){
          if(!mealFile)return false;
          if(!asked&&!await aiConsent('The meal photo is sent to estimate each food and amount.'))return false;
          aiRun?.abort();
          const request=aiRun=new AbortController();
          const file=mealFile, button=sheet.querySelector('[data-ai-meal]');
          const current=()=>request===aiRun&&file===mealFile&&sheet.isConnected&&key()===accountKey;
          button.disabled=true;aiStatus.textContent='Looking at your meal…';aiQuestion.replaceChildren();
          try{
            const r=await analyzeFood(file,'meal',note,request.signal,aiContext(note));
            if(!current())return true;
            replaceContent(list,html``);
            for(const item of r.items||[])aiRow(list,item);
            updateFoodTotals(sheet);
            sheet.querySelector('[data-ai-extras]').hidden=!(r.items||[]).length;
            if(r.question&&(r.question_options||[]).length)aiQuestion.replaceChildren(askChips(r.question,r.question_options,option=>runMealAI((note?note+'\n':'')+r.question+' '+option,true)));
            const count=(r.items||[]).length;
            aiStatus.textContent=count?count+(count===1?' food':' foods')+' found. These are estimates: check each amount, then log.':(r.note||'No food found in this photo.');
            return true;
          }catch(error){
            if(error?.name==='AbortError'||!current())return true;
            aiStatus.textContent=error.message;
            return false;
          }
          finally{if(request===aiRun)button.disabled=false;}
        }
        on(sheet,'click','[data-ai-meal]',async()=>{
          const file=mealFile;
          if (!await runMealAI() && file===mealFile && !list.childElementCount) await scanOnDevice();
        });
        on(sheet,'click','[data-add-oil]',()=>addRow({name:'Olive oil',gramsPerServing:100,portions:.1,kcal:884,protein:0,carbs:0,fat:100,source:'Added'},'1 tablespoon ≈ 10 g'));
        on(sheet,'click','[data-add-sauce]',()=>{addRow({name:'Sauce',gramsPerServing:100,portions:.3,source:'Added'},'Enter the sauce’s values per 100 g');list.lastElementChild.querySelector('[name=kcal]')?.focus();});
        const photo = field('photo');
        on(sheet,'click','[data-take-meal-photo]',async () => {
          const captured = await takeFoodPhoto();
          if (captured && key() === accountKey && !sheet.closest('.sheet-backdrop')?.inert) scanPhoto(captured);
        });
        on(sheet,'click','[data-choose-meal-photo]',()=>photo.click());
        photo.onchange = () => {
          const file = photo.files[0];
          photo.value = '';
          if (file) scanPhoto(file);
        };
        if (initialPhoto) scanPhoto(initialPhoto);
        on(sheet,'click','[data-extra-food]',()=>appendContent(list,foodFields({},true)));
        on(sheet,'click','[data-remove-food]',(_,btn)=>btn.closest('fieldset').remove());
      }
    },
    actions:[{label:'Cancel'},...(existing ? [{label:'Remove',tone:'ghost',onClick:close=>{
      if(accountKey===key() && write(accountKey,diary().filter(row=>row.id!==existing.id))){
        close(true);
        toast('Food removed.',{action:{label:'Undo',onClick:()=>{if(key()===accountKey && !diary().some(r=>r.id===existing.id)){write(accountKey,[...diary(),existing]);renderDiet();}}}});
      }
    }}] : []),{label:scan||mode==='describe'?'Log meal':existing?'Save food':'Log food',tone:'primary',submit:true,onClick:(close,sheet)=>{
      if(accountKey!==key()){close();return;}
      const groups=[...sheet.querySelectorAll('fieldset')];
      if(!groups.length){sheet.querySelector('.form-error').textContent='Add a food first.';return;}
      const rows=[];
      for(const group of groups){
        const field=name=>group.querySelector('[name="'+name+'"]');
        if(![...group.querySelectorAll('input')].every(input=>input.reportValidity()))return;
        const name=field('food').value.trim();
        if(!name){field('food').focus();return;}
        const row={...(existing || group.foodSnapshot),schemaVersion:2,id:existing?.id || newSessionId(),date,meal,name,portions:field('portions').valueAsNumber/(Number(group.dataset.grams || group.dataset.ml)||1)};
        if (group.dataset.grams === '100') row.gramsPerServing=100;
        if (group.dataset.ml === '100') row.mlPerServing=100;
        for(const [key] of nutrients)row[key]=field(key).value === '' ? null : field(key).valueAsNumber;
        if(row.kcal == null){sheet.querySelector('.form-error').textContent='Enter calories.';return;}
        rows.push(row);
      }
      if(sheet.querySelector('[data-save-favorite]')?.checked && !write(accountKey+':favorites',[...favorites().filter(r=>r.name!==rows[0].name),rows[0]])){
        sheet.querySelector('.form-error').textContent='Could not save favorite.';return;
      }
      if(write(accountKey,[...diary().filter(item=>item.id!==existing?.id),...rows])) close(true);
      else sheet.querySelector('.form-error').textContent='Could not save this meal on this device. Your entries are still here.';
    }}]});
  lifetime.abort();stopAccount();worker?.terminate();
  if(photoUrl)URL.revokeObjectURL(photoUrl);
  renderDiet();
  return saved===true;
}

// Choice lists of foods read A to Z (accents and case ignored, numbers in order).
const byLabel = (a,b) => a.label.localeCompare(b.label, undefined, {sensitivity:'base', numeric:true});
const favorites = () => read(key()+':favorites',[]);
const recipes = () => read(key()+':recipes',[]);
async function saveRecipe(meal,date) {
  const accountKey=key(), ingredients=diary().filter(r=>r.meal===meal && r.date===date);
  await openSheet({title:'Save recipe',body:html`${field('name','Recipe name','',html`required maxlength="100"`)}
    ${field('yield','Cooked batch weight (g, optional)','',html`type="number" step="any" min="0.01"`)}
    ${field('servings','Batch servings',1,html`type="number" required step="any" min="0.01"`)}`,
    actions:[{label:'Cancel'},{label:'Save recipe',tone:'primary',submit:true,onClick:(close,sheet)=>{
      if(key()!==accountKey){close();return;}
      const name=sheet.querySelector('[name=name]').value.trim(), weight=sheet.querySelector('[name=yield]').valueAsNumber;
      const servings=sheet.querySelector('[name=servings]').valueAsNumber;
      if(!name || ![...sheet.querySelectorAll('input')].every(e=>e.reportValidity()))return;
      const yieldGrams=Number.isFinite(weight)?weight:null;
      const food=recipeFood(name,ingredients,yieldGrams,servings);
      if(write(key()+':recipes',[...recipes(),{id:newSessionId(),name,ingredients,yieldGrams,servings,food}]))close(true);
    }}]});
}
export function initDiet() {
  const page=$('page-diet');
  on(page,'click','[data-diet-tab]',(_,tab)=>switchSectionTab(tab,()=>{
    section=tab.dataset.dietTab;renderDiet();
  },'diet-panel'));
  on(page,'submit','[data-add-check]',(event,form)=>{
    event.preventDefault();
    const label=form.elements.label.value.trim();
    if(label && write(checklistKey(),[...checklist(),{id:newSessionId(),label,days:[]}])){
      form.reset();renderDiet();
    }
  });
  on(page,'change','[data-meal-check]',(_,input)=>{
    const date=selected||ymd();
    const items=checklist().map(item=>item.id===input.dataset.mealCheck ? {...item,days:input.checked?[...new Set([...item.days,date])]:item.days.filter(day=>day!==date)} : item);
    write(checklistKey(),items);renderDiet();
  });
  on(page,'click','[data-remove-check]',(_,button)=>{
    const items=checklist(),removed=items.find(item=>item.id===button.dataset.removeCheck),owner=key();
    if(removed && write(checklistKey(),items.filter(item=>item.id!==removed.id))){
      renderDiet();toast('Item removed.',{action:{label:'Undo',onClick:()=>{if(key()===owner&&!checklist().some(i=>i.id===removed.id)){write(checklistKey(),[...checklist(),removed]);renderDiet();}}}});
    }
  });
  function logWater(ml) {
    if(validWaterAmount(ml) && write(waterKey(),[...waterEntries(),{id:newSessionId(),date:selected||ymd(),ml}]))renderDiet();
  }
  on(page,'click','[data-water-add]',(_,button)=>logWater(Number(button.dataset.waterAdd)));
  on(page,'submit','[data-custom-water]',(event,form)=>{
    event.preventDefault();
    if(form.reportValidity()){logWater(form.elements.ml.valueAsNumber);form.reset();}
  });
  on(page,'click','[data-remove-water]',(_,button)=>{
    if(write(waterKey(),waterEntries().filter(entry=>entry.id!==button.dataset.removeWater)))renderDiet();
  });
  on(page,'click','[data-diet-goals]',async()=>{
    const ownerKey=key(), goals=read(goalKey(),{});
    await openSheet({title:'Daily goals',body:html`<div class="diet-goals">${nutrients.map(([id,label,unit])=>field(id,label+' ('+unit+')',goals[id]??'',html`type="number" step="any" min="0" max="10000" placeholder="Optional" inputmode="numeric"`))}
      ${field('water','Water (ml)',waterGoal(),html`type="number" step="any" min="0" max="10000" inputmode="numeric"`)}</div>`,
      actions:[{label:'Cancel'},{label:'Save goals',tone:'primary',submit:true,onClick:(close,sheet)=>{
        if(key()!==ownerKey)return close();
        // Whole numbers; an empty or 0 field means no goal. Never fail silently: say what's wrong.
        const number=input=>input.value.trim()==='' ? 0 : Math.round(Number(input.value.replace(',','.')));
        const bad=[...sheet.querySelectorAll('.diet-goals input')].find(input=>{const n=number(input);return !Number.isFinite(n) || n<0 || n>10000;});
        if(bad){bad.focus();toast('Enter a number from 0 to 10000.',{tone:'error'});return;}
        const water=number(sheet.querySelector('[name="water"]'));
        const updated={};
        for(const [id] of nutrients){
          const value=number(sheet.querySelector('[name="'+id+'"]'));
          if(value>0)updated[id]=value;
        }
        // Days before today keep the goal they had; the new one applies from today.
        const history=recordGoalChange(read(goalKey()+':history',null), read(goalKey(),{}) || {}, updated, ymd());
        if(write(goalKey()+':history',history) && write(goalKey(),updated) && (!water || write(waterKey()+':goal',water)))close();
        else toast('Could not save goals. Try again.',{tone:'error'});
      }}]});
    renderDiet();
  });
  listen('gym:account',()=>{if(page.classList.contains('active'))renderDiet();});
  on(page,'click','[data-edit-food]',(_,btn)=>{
    const row=diary().find(item=>item.id===btn.dataset.editFood);
    if(row)editFood(row.meal,row);
  });
  on(page,'click','[data-diet-action]',async (_,btn)=>{
    const action=btn.dataset.dietAction,meal=btn.closest('[data-meal]')?.dataset.meal,date=selected || ymd();
    if(action==='prev'||action==='next'){
      selected=ymd(addDays(parseYmd(date),action==='prev'?-1:1));renderDiet();
      // The day's content slides in from the side of the arrow that was tapped.
      animateViewArrival($('page-diet').querySelector('.diet-day'),action==='prev'?-1:1);
      return;
    }
    if(action==='recipe'){await saveRecipe(meal,date);return;}
    if(action==='add'){await chooseFoodMethod(meal);return;}
    if(action!=='repeat'){await editFood(meal,null,action==='scan');return;}
    const accountKey=key(), past=diary().filter(row=>row.meal===meal && row.date<date);
    const dates=[...new Set(past.map(row=>row.date))].sort().reverse();
    const from=await openSheet({title:'Repeat '+meal.toLowerCase(),body:html`${dates.length ? dates.map(day=>html`<button class="row row-btn" data-from="${day}"><span class="row-main"><b>${fmtLong(day)}</b><small>${past.filter(row=>row.date===day).map(row=>row.name).join(', ')}</small></span></button>`) : html`<p>No earlier ${meal.toLowerCase()} entries.</p>`}`,onMount(sheet,close){on(sheet,'click','[data-from]',(_,btn)=>close(btn.dataset.from));},actions:[{label:'Cancel'}]});
    if(dates.includes(from) && accountKey===key())write(accountKey,[...diary(),...past.filter(row=>row.date===from).map(row=>({...row,id:newSessionId(),date}))]);
    renderDiet();
  });
}

export function bindFoodBackup(page){
  on(page,'change','[data-diet-import]',async (_,input)=>{
    const accountKey=key(), file=input.files[0];input.value='';if(!file)return;
    try {
      if(file.size>10000000)throw Error('Backup is too large.');
      const contents=await file.text();
      const data=/\.csv$/i.test(file.name)
        ? {version:2,owner:accountKey,entries:readDiaryCSV(contents,accountKey),recipes:[],goals:{}}
        : JSON.parse(contents);
      if(data.version!==2 || data.owner!==accountKey || key()!==accountKey)throw Error('Choose a backup from this account.');
      validateDiary(data.entries);validateDiary(data.favorites || []);
      if(!Array.isArray(data.recipes) || !data.goals || typeof data.goals!=='object')throw Error('Invalid food backup.');
      for(const r of data.recipes){
        validateDiary(r.ingredients);
        if(typeof r.id!=='string'||typeof r.name!=='string'||r.name.length>100||!Number.isFinite(r.servings)||r.servings<=0||
            (r.yieldGrams!==null && (!Number.isFinite(r.yieldGrams)||r.yieldGrams<=0)))throw Error('Invalid recipe.');
        r.food=recipeFood(r.name,r.ingredients,r.yieldGrams,r.servings);
      }
      if(Object.entries(data.goals).some(([k,v])=>!nutrients.some(([id])=>id===k)||!Number.isFinite(v)||v<=0||v>10000))throw Error('Invalid goals.');
      if(data.water!==undefined && (!Array.isArray(data.water)||data.water.some(r=>!r||typeof r.id!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(r.date)||!validWaterAmount(r.ml))))throw Error('Invalid water entries.');
      if(data.waterGoal!==undefined && !validWaterAmount(data.waterGoal))throw Error('Invalid water goal.');
      if(data.checklist!==undefined && (!Array.isArray(data.checklist)||data.checklist.some(item=>!item||typeof item.id!=='string'||typeof item.label!=='string'||!item.label.trim()||item.label.length>100||!Array.isArray(item.days)||item.days.some(day=>typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)))))throw Error('Invalid checklist.');
      const merge=(existing,incoming)=>[...new Map([...incoming,...existing].map(r=>[r.id,r])).values()];
      if(!write(accountKey+':favorites',merge(favorites(),data.favorites || []))||!write(accountKey,merge(diary(),data.entries))||!write(accountKey+':recipes',merge(recipes(),data.recipes))||!write(goalKey(),{...data.goals,...read(goalKey(),{})}))throw Error('Storage full. Free space and retry.');
      if(data.checklist && !write(checklistKey(),merge(checklist(),data.checklist)))throw Error('Could not save checklist.');
      if(data.water && !write(waterKey(),merge(waterEntries(),data.water)))throw Error('Could not save water entries.');
      if(data.waterGoal && read(waterKey()+':goal',null)===null && !write(waterKey()+':goal',data.waterGoal))throw Error('Could not save water goal.');
      renderDiet();toast('Food backup imported.');
    }catch(error){toast(error.message,{tone:'error'});}
  });
  on(page,'click','[data-diet-action]',(_,btn)=>{
    const action=btn.dataset.dietAction, date=ymd();
    if(action==='import'){page.querySelector('[data-diet-import]').click();return;}
    if(action==='json'||action==='csv'){
      const json=action==='json', data=json?JSON.stringify({version:2,owner:key(),entries:diary(),checklist:checklist(),water:waterEntries(),waterGoal:waterGoal(),recipes:recipes(),favorites:favorites(),goals:read(goalKey(),{})}):diaryCSV(diary(),key());
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:json?'application/json':'text/csv'}));
      a.download='food-diary-'+date+'.'+action;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);return;
    }
  });
}
