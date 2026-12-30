import {scanFields,mountScanner} from './food-scan.js';
import { libraryFields, mountLibrary } from './food-library.js';
import { normalizeGTIN, mealScore, qualityKeys, qualityAmount, macroKeys, validateGoalBackup, goalKeys, validateDiary, diaryCSV, readDiaryCSV, recipeFood, goalsOn, recordGoalChange, favoriteKey, productAmount, calorieStatus, CALORIE_STATUS_TEXT, dueMealReminder } from '../domain/food-diary.js';
import { streakBadge } from './streak.js';
import { icons, navIcons } from './icons.js';
import { switchSectionTab, animateViewArrival, refresh, go } from '../core/router.js';
import { tr } from './preferences.js';
import { diaryOwnerKey as key, checklistKey, checklist, waterKey, waterEntries, waterGoal, dailyGoalsPanel, initDailyGoals, resetGoalRange } from './daily-goals.js';
import { validDay, validWaterAmount } from '../domain/daily-goals.js';
import { isQuiet, trainingDue } from '../domain/reminders.js';
import { plannedOn } from '../domain/workout-launch.js';
import { state, saveSettings } from '../state.js';
import { $, html, render, on, replaceContent, appendContent, toast, reducedMotion } from '../core/dom.js';
import { read, readText, write, writeText, remove, listen, previewStorageEventKey, previewDemoProfile } from '../core/store.js';
import { addDays, ymd, parseYmd } from '../core/dates.js';
import { account, retryFoodBackup } from '../cloud/sync.js';
import { foodBackupStatus, hasDeferredGuestFood, setGuestFoodDecision } from '../cloud/food-diary.js';
import { actionSheet, openSheet } from './sheet.js';
import { pickDiaryDate } from './diary-date.js';
import { newSessionId } from '../domain/logs.js';
import { talkToGemini, checkFoodVision, foodVisionReady, foodVisionStatus } from '../cloud/food-vision.js';
import { scheduleChecklistReminder } from '../workout-notification.js';
import { nativeCameraAvailable, takeNativePhoto } from '../native.js';

const meals = ['Breakfast','Lunch','Dinner','Snacks'];
export const mealIcons = {Breakfast:icons.coffee,Lunch:icons.bowl,Dinner:icons.cloche,Snacks:icons.apple};
const nutrientIcons = {kcal:icons.flame,protein:icons.egg,carbs:icons.grain,fat:icons.avocado};
export const mealName = name => tr(name, {Breakfast:'Frühstück',Lunch:'Mittagessen',Dinner:'Abendessen',Snacks:'Snacks'}[name] || name);
const nutrientName = label => tr(label, {Energy:'Energie',Protein:'Eiweiß',Carbs:'Kohlenhydrate',Fat:'Fett'}[label] || label);
const macroLabel = label => label==='Carbs' ? tr(label,html`<abbr title="Kohlenhydrate" aria-label="Kohlenhydrate">KH</abbr>`) : nutrientName(label);
const nutrients = [['kcal','Energy','kcal'],['protein','Protein','g'],['carbs','Carbs','g'],['fat','Fat','g']];
const qualityName = id => tr(...{
  fiber:['Fiber','Ballaststoffe'], saturatedFat:['Saturated fat','Gesättigte Fette'],
  saltGrams:['Salt','Salz'], addedSugar:['Added sugar','Zugesetzter Zucker'],
}[id]);
const foodKeys = [...macroKeys,...qualityKeys];
const foodQuality = () => tr('Food quality','Nährwertqualität');
const macroFit = () => tr('Macro match','Makroziele');
let selected, owner, totalsOnly = false;
let diaryKey, diarySource, diaryRows = [];
function diary() {
  const activeKey = key(), source = readText(activeKey);
  if (activeKey !== diaryKey || source !== diarySource) {
    diaryKey = activeKey;
    diarySource = source;
    try { diaryRows = JSON.parse(source) || []; } catch { diaryRows = []; }
    if (!Array.isArray(diaryRows)) diaryRows = [];
  }
  return diaryRows;
}
/** Food logged on a day (for the calendar). */
export const foodOn = date => diary().filter(row=>row.date===date);
/** Every day that has food logged. */
export const foodDays = () => new Set(diary().map(row=>row.date));
export const foodKcalText = rows => nutrientTotal(rows,'kcal').text;
const amount = value => Math.round(value * 10) / 10;
const button = (action,label) => html`<button class="btn btn-soft btn-sm" type="button" data-diet-action="${action}">${label}</button>`;

const sections = ['Overview','Checklist'];
let section = 'Overview';
const goalKey = () => key() + ':goals';
// Imported diary rows can omit a nutrient entirely. Preserve real zeroes and
// distinguish a lower bound from an exact total and an unknown amount.
function nutrientTotal(rows, id) {
  let sum = 0, known = 0;
  for (const row of rows) {
    if (!Number.isFinite(row[id])) continue;
    known++;
    sum += row[id] * (row.portions ?? 1);
  }
  const value = amount(sum), missing = known < rows.length;
  const text = id === 'kcal' ? kcalText(value) : gramText(value)+' g';
  return {value, missing, text:missing ? (known ? '≥ '+text : '–') : text};
}

function energyRing(percent) {
  return html`<div class="energy-ring" data-key="energy-ring" aria-hidden="true">
    <svg viewBox="0 0 100 100">
      <circle class="dial-track" cx="50" cy="50" r="45"/>
      ${percent ? html`<circle class="dial-fill" cx="50" cy="50" r="45" pathLength="100" stroke-dasharray="${Math.min(percent,100)} 101" transform="rotate(-90 50 50)"/>` : ''}
    </svg>
    <div>${icons.flame}<b>${Math.round(percent)}%</b></div>
  </div>`;
}

// Whole numbers for calories, and for grams once they're above 10 (0.3 g of fat stays readable).
const numberText = (value,options) => value.toLocaleString(tr('en-GB','de-AT'),options);
const kcalText = value => numberText(Math.round(value || 0));
const gramText = value => numberText(Math.abs(value) >= 10 ? Math.round(value) : Math.round(value * 10) / 10);
function rowAmount(row) {
  const portions = row.portions ?? 1;
  if (row.gramsPerServing) return gramText(portions * row.gramsPerServing)+' g';
  if (row.mlPerServing) return gramText(portions * row.mlPerServing)+' ml';
  return numberText(amount(portions))+(portions===1?tr(' serving',' Portion'):tr(' servings',' Portionen'));
}

export const dateLabel = date => date === ymd() ? tr('Today','Heute') :
  parseYmd(date).toLocaleDateString(tr('en-GB','de-AT'),{weekday:'short',day:'numeric',month:'short'});

function macroStat({id,label,goal,text,value,share},readOnly,dayTarget) {
  const cycle = !readOnly && id==='carbs';
  const barLabel = goal ? tr('goal','Ziel') : tr('share of calories','Kalorienanteil');
  const content = html`<b>${nutrientIcons[id]}${macroLabel(label)}${cycle ? icons.swap : ''}</b>
    ${goal || share != null ? html`<progress aria-label="${nutrientName(label)} ${barLabel}" max="${goal || 1}" value="${goal ? Math.min(value,goal) : share}"></progress>` : ''}
    <span>${text}${goal ? html`<small> / ${numberText(goal)} g</small>` : share != null ? html`<small> · ${Math.round(share*100)}%</small>` : ''}</span>`;
  if (!cycle) return html`<div data-macro="${id}">${content}</div>`;
  const name = tr('Carb cycling','Carb Cycling');
  return html`<button type="button" class="diary-cycle" data-macro="${id}" data-carb-cycle aria-haspopup="dialog"
    aria-label="${name} · ${text}${dayTarget ? ' · '+dayTarget : goal ? ' / '+numberText(goal)+' g' : ''}" title="${name}">${content}</button>`;
}

function scoreKind({score,quality,macroScore}) {
  if (score == null || quality && macroScore != null) return 'Score';
  return quality ? tr('Quality','Qualität') : tr('Macros','Makros');
}

function scoreButton(rows,goals,name) {
  const result = mealScore(rows,goals), {score} = result;
  const title = tr('Meal score','Mahlzeiten-Score');
  const label = score == null ? tr('See what’s missing','Fehlende Angaben anzeigen') : scoreKind(result)+' '+score+' / 100';
  return html`<button type="button" class="meal-score" data-meal-score aria-haspopup="dialog"
    aria-label="${title} · ${name} · ${label}">
    <small>${scoreKind(result)}</small><b>${score ?? '–'}${score == null ? '' : html`<span>/100</span>`}</b>
  </button>`;
}

function qualityTable(quality) {
  const grams = value => (value > 0 && value < .01 ? '<'+numberText(.01) : numberText(value,{maximumFractionDigits:2}))+' g';
  return html`<table class="score-table quality-table">
    <thead><tr><th scope="col">${tr('Food quality','Nährwerte')}</th><th scope="col">${tr('Meal','Mahlzeit')}</th><th scope="col">${tr('Guide','Richtwert')}</th></tr></thead>
    <tbody>${quality.metrics.map(({key,grams:value,reference,credit})=>html`<tr data-quality="${key}">
      <th scope="row">${qualityName(key)}</th>
      <td>${grams(value)}${credit < 1-1e-9 && grams(value)!==grams(reference) ? html`<small>${key==='fiber'?tr('Below','Darunter'):tr('Above','Darüber')}</small>` : ''}</td>
      <td>${reference < .01 ? '' : key==='fiber'?'≥':'≤'} ${grams(reference)}</td>
    </tr>`)}</tbody>
  </table>`;
}

function qualityEditor(rows) {
  const foods = rows.filter(row=>qualityKeys.some(key=>qualityAmount(row,key)==null) || row.kcal==null);
  if (!foods.length) return '';
  const action = tr('Add nutrition details','Nährwerte ergänzen');
  const edit = row => html`<button type="button" class="row row-btn" data-quality-food="${row.id}">
    <span class="row-main"><b>${row.name}</b></span>${icons.edit}</button>`;
  return foods.length===1 ? html`<button type="button" class="link-btn score-edit" data-quality-food="${foods[0].id}">${icons.plus}${action}</button>` :
    html`<details class="score-edit"><summary>${action}</summary>${foods.map(edit)}</details>`;
}

function mealBreakdown(rows,{score,actual,target,macroScore,quality},past) {
  const macros = nutrients.slice(1);
  const incomplete = rows.filter(row=>macros.some(([id])=>!Number.isFinite(row[id])));
  const share = (mix,id) => Math.round(mix[id]*100)+'%';
  return html`${score == null ? '' : html`<div class="score-total">
    <strong>${score}<span>/100</span></strong>
    ${!quality ? html`<p>${tr('Macro match only. Add nutrition details to include food quality.','Nur Makros. Ergänze Nährwerte für die Qualität.')}</p>` :
      macroScore == null ? html`<p>${tr('Food quality only','Nur Nährwertqualität')}</p>` :
      html`<dl class="score-parts">
        <div><dt>${icons.leaf}${foodQuality()}</dt><dd>${quality.score}</dd></div>
        <div><dt>${icons.target}${macroFit()}</dt><dd>${macroScore}</dd></div>
      </dl>`}
  </div>`}
  ${target ? '' : html`<p class="score-notice">${past ?
    tr('This day has no complete macro targets.','Für diesen Tag fehlen Makroziele.') :
    tr('Set goals to compare your macros.','Lege Ziele für den Makrovergleich fest.')}</p>`}
  ${actual || incomplete.length ? '' : html`<p class="score-notice">${tr('A macro comparison needs more than 0 g of macros.','Der Vergleich braucht mehr als 0 g Makros.')}</p>`}
  ${quality ? qualityTable(quality) : ''}
  ${quality ? html`<p class="score-weight">${quality.metrics.length}/4 ${tr('nutrients logged','Nährwerte erfasst')}${macroScore == null ? '' :
    ' · '+numberText(quality.weight*100)+tr('% of score',' % des Scores')}</p>` : ''}
  ${qualityEditor(rows)}
  ${actual ? html`<table class="score-table">
    <thead><tr><th scope="col">${tr('Macros','Makros')}</th><th scope="col">${tr('Meal','Mahlzeit')}</th>${target ? html`<th scope="col">${tr('Target','Ziel')}</th>` : ''}</tr></thead>
    <tbody>${macros.map(([id,label])=>html`<tr>
      <th scope="row">${macroLabel(label)} <small>${nutrientTotal(rows,id).text}</small>
        <svg viewBox="0 0 100 8" preserveAspectRatio="none" aria-hidden="true">
          <rect y="2" width="100" height="4" rx="2" class="mix-track"/>
          <rect y="2" width="${actual[id]*100}" height="4" rx="2" class="mix-fill"/>
          ${target ? html`<g transform="translate(${target[id]*100} 0)">
            <line y2="8" class="mix-edge"/><line y2="8" stroke="currentColor"/>
          </g>` : ''}
        </svg>
      </th><td>${share(actual,id)}</td>${target ? html`<td>${share(target,id)}</td>` : ''}
    </tr>`)}</tbody>
  </table>` : ''}
  ${incomplete.length ? html`<h3>${tr('Missing macros','Fehlende Makros')}</h3>
    ${incomplete.map(row=>html`<button type="button" class="row row-btn" data-complete-food="${row.id}">
      <span class="row-main"><b>${row.name}</b><small>${macros.filter(([id])=>!Number.isFinite(row[id])).map(([,label])=>nutrientName(label)).join(' · ')}</small></span>${icons.edit}
    </button>`)}` : ''}
  ${rows.some(row=>row.source==='AI estimate') ? html`<p class="small muted">${tr('Includes AI estimates.','Enthält KI-Schätzungen.')}</p>` : ''}
  <details class="score-help"><summary>${tr('How scoring works','So funktioniert der Score')}</summary>
    <p>${tr('We scale FDA Daily Values to the calories in the meal. Fiber earns full credit at the guide. Saturated fat, salt and added sugar earn full credit up to the guide, then fall to zero at twice that amount.',
      'Die FDA-Tageswerte richten wir an den Kalorien der Mahlzeit aus. Ballaststoffe zählen ab dem Richtwert voll. Bei gesättigten Fetten, Salz und zugesetztem Zucker sinken die Punkte über dem Richtwert bis auf null beim Doppelten.')}</p>
    <p>${tr('Each nutrient counts for 12.5% when every food lists it. Macros cover the rest. We never substitute total sugar for added sugar. Without a macro match, we need fiber and two other nutrients.',
      'Jeder für alle Zutaten bekannte Nährwert zählt 12,5 %. Den Rest bestimmen die Makros. Nur zugesetzter Zucker zählt. Ohne Makrovergleich brauchen wir Ballaststoffe und zwei weitere Nährwerte.')}</p>
    <p>${tr('We compare the share of energy from each macro with your target for this day. The lower percentage in each pair counts toward the score. We add them before rounding.',
      'Wir vergleichen den Energieanteil jedes Makros mit deinem Tagesziel. Wir addieren jeweils den kleineren Prozentwert und runden erst die Summe.')}</p>
    <p>${tr('Doubling the meal leaves the score unchanged. This estimate covers only these nutrients.',
      'Eine doppelte Portion hat denselben Score. Die Schätzung umfasst nur diese Nährwerte.')}</p>
  </details>`;
}

async function showMealScore(button,meal,date) {
  const ownerKey=key(), rows=foodOn(date).filter(item=>item.meal===meal);
  if (!rows.length) return;
  const {goals}=dayGoals(date);
  const result=mealScore(rows,goals);
  const past=date<ymd();
  button.focus({preventScroll:true});
  const action=await openSheet({
    title:tr('Meal score','Mahlzeiten-Score'),subtitle:mealName(meal)+' · '+dateLabel(date),
    className:'meal-score-sheet',navigation:'close',settleHistory:true,
    body:mealBreakdown(rows,result,past),
    onMount(sheet,close) {
      on(sheet,'click','[data-complete-food]',(_,btn)=>close({food:btn.dataset.completeFood}));
      on(sheet,'click','[data-quality-food]',(_,btn)=>close({food:btn.dataset.qualityFood,quality:true}));
    },
    actions:!result.target && !past ? [
      {label:tr('Set goals','Ziele setzen'),tone:'primary',value:{goals:true}}
    ] : [],
  });
  if (!action || key()!==ownerKey || date!==(selected || ymd())) return;
  if (action.goals) return editDietGoals(false);
  const row=foodOn(date).find(item=>item.id===action.food && item.meal===meal);
  if (row) return editFood(meal,row,'manual',action.quality);
}

// Profiles pass only the shared entries. No goals or editing controls are shown there.
export function diarySummary(entries,goals,past,date,dayTarget) {
  const energy = nutrientTotal(entries, 'kcal'), calories = Math.round(energy.value);
  const goal = goals?.kcal, showBalance = goal && !energy.missing;
  const status = showBalance ? calorieStatus(calories,goal,date) : '';
  // Only a complete, nonzero macro mix can describe a shared day's calorie split.
  const shares = goals ? null : mealScore(entries).actual;
  const macros = nutrients.slice(1).map(([id,label])=>({id,label,goal:goals?.[id],share:shares?.[id],...nutrientTotal(entries,id)}));
  const partial = energy.missing || macros.some(m=>m.missing && m.text!=='–');
  const readOnly = past || !goals;
  const edit = goalKeys.some(id=>goals?.[id]) ? tr('Edit goal','Ziel ändern') : tr('Set goals','Ziele setzen');
  return html`<section class="card meals-summary diet-energy" data-calorie-status="${status}">
    <div class="energy-overview">
      ${showBalance ? energyRing(calories/goal*100) : ''}
      <div class="diary-balance" data-key="diary-balance">
        <header><h2>${tr('Daily energy','Tagesenergie')}</h2>
          ${readOnly ? '' : html`<button type="button" class="link-btn" data-diet-goals>${edit}</button>`}</header>
        <div class="energy-figure"><strong>${showBalance ? kcalText(Math.abs(goal-calories)) : energy.text}</strong>
          <span>kcal ${showBalance ? (calories>goal ? tr('over','darüber') : tr('left','übrig')) : tr('eaten','gegessen')}</span></div>
        ${showBalance ? html`<small>${energy.text} / ${numberText(goal)} kcal ${tr('eaten','gegessen')}</small>` :
          goal ? html`<small>${tr('Goal','Ziel')} · ${numberText(goal)} kcal</small>` :
          past ? html`<small>${tr('No goal that day','Kein Tagesziel')}</small>` : ''}
        ${status ? html`<small class="calorie-status">${tr(CALORIE_STATUS_TEXT[status],{over:'Über dem Zielbereich',near:'Nahe am Kalorienziel',behind:'Unter dem Tagesverlauf'}[status])}</small>` : ''}
      </div>
    </div>
    <div class="diary-nutrients">${macros.map(m=>macroStat(m,readOnly,dayTarget))}</div>
    ${shares ? html`<small class="diary-target-note">${tr('Bars show the calorie split by macro.','Die Balken zeigen die Kalorienanteile.')}</small>` : ''}
    ${partial ? html`<small class="diary-target-note">${tr('Some values are missing. ≥ shows the known amount.','Einige Werte fehlen. ≥ zeigt die bekannte Menge.')}</small>` : ''}
    ${dayTarget ? html`<small class="diary-target-note">${tr('Carb cycling','Carb Cycling')} · ${dayTarget}</small>` : ''}
  </section>`;
}

function overview(entries,goals,past,date,dayTarget) {
  return html`${diarySummary(entries,goals,past,date,dayTarget)}
  <div class="diary-entry-actions">
    <button class="btn btn-soft" type="button" data-quick-entry aria-haspopup="dialog">${icons.bolt}${tr('Quick log','Schnelleintrag')}</button>
    <button class="btn btn-primary" type="button" data-add-food aria-haspopup="dialog">${icons.plus}${tr('Add food','Essen hinzufügen')}</button>
  </div>
  ${mealDiary(entries,date,goals)}`;
}

export const rowKcal = row => row.kcal == null ? '–' : kcalText(row.kcal * (row.portions ?? 1));
const earlierMeal = (meal,date) => diary().some(row=>row.meal===meal && row.date<date);
const repeatLabel = () => tr('Repeat meal','Mahlzeit wiederholen');

export function diaryHeading(entries, collapsed) {
  return html`<header class="diary-heading"><h2 class="section-symbol">${icons.book}${tr('Food diary','Tagebuch')}</h2>
    ${entries.length ? html`<button class="link-btn" type="button" data-show-foods aria-expanded="${String(!collapsed)}">
      ${collapsed ? tr('Show foods','Einträge zeigen') : tr('Totals only','Nur Summen')}${collapsed ? icons.down : icons.up}
    </button>` : ''}
  </header>`;
}

export function mealCaption(rows, name, collapsed) {
  const protein = nutrientTotal(rows,'protein').text;
  return html`<div class="meal-caption"><h3>${name}</h3>
    ${rows.length ? html`<small>${foodKcalText(rows)} kcal${(collapsed || rows.length>1) && protein!=='–' ? html` · ${protein} ${tr('protein','Eiweiß')}` : ''}</small>` : ''}
  </div>`;
}

export function foodPortion(row, serving) {
  return html`${serving || rowAmount(row)}${row.protein!=null ? html` · ${gramText(row.protein*(row.portions ?? 1))} g ${tr('protein','Eiweiß')}` : ''}`;
}

function mealDiary(entries,date,goals) {
  return html`<section class="food-diary">
    ${diaryHeading(entries,totalsOnly)}
    ${meals.map(meal=>{
      const rows = entries.filter(row=>row.meal===meal);
      const name = mealName(meal);
      return html`<section class="diary-meal${rows.length ? ' card' : ''}" data-key="meal-${meal}" data-meal="${meal}">
        <header>${mealIcons[meal]}
          ${mealCaption(rows,name,totalsOnly)}
          ${rows.length ? scoreButton(rows,goals,name) : ''}
          ${rows.length ? html`<button class="link-btn meal-more" type="button" data-diet-action="options" aria-haspopup="dialog" aria-expanded="false" aria-label="${tr(name+' options',name+' Optionen')}">${icons.more}</button>`
           : earlierMeal(meal,date) ? html`<button class="link-btn meal-more" type="button" data-diet-action="repeat" aria-label="${repeatLabel()} · ${name}">${icons.copy}</button>` : ''}
          <button class="link-btn meal-add" type="button" data-diet-action="add" aria-label="${tr('Add food to '+meal,name+' hinzufügen')}">${icons.plus}</button>
        </header>
        ${totalsOnly ? '' : rows.map(row=>html`<button type="button" class="row row-btn meal-row" data-key="food-${row.id}" data-edit-food="${row.id}">
          <span class="row-main"><b>${row.name}</b><small>${foodPortion(row)}${row.source==='AI estimate' ? tr(' · AI estimate',' · KI-Schätzung') : ''}</small></span>
          ${rows.length>1 ? html`<span class="meal-row-kcal">${rowKcal(row)}<small>kcal</small></span>` : icons.edit}
        </button>`)}
      </section>`;
    })}
  </section>`;
}
async function takeFoodPhoto(mode) {
  const owner = key();
  if (nativeCameraAvailable()) {
    try {
      const photo = await takeNativePhoto();
      return key() === owner ? photo : null;
    } catch (error) {
      if (key() === owner && !/cancel/i.test(error?.message || '')) {
        toast(/permission/i.test(error?.message || '')
          ? 'Allow Camera access in Android Settings, or choose a saved photo.'
          : 'Could not open the camera. Choose a saved photo instead.', { tone: 'error' });
      }
      return null;
    }
  }
  const lifecycle = new AbortController();
  const { signal } = lifecycle;
  const phone = matchMedia('(pointer: coarse)').matches;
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
      body: html`<div class="food-camera-frame ${mode === 'barcode' ? 'barcode' : mode === 'label' ? 'label' : 'meal'}" hidden><video class="food-camera-preview" aria-label="Camera preview" autoplay muted playsinline></video><span class="food-camera-guide" aria-hidden="true"></span></div>
        <p data-camera-status class="muted small food-camera-status" role="status">${phone ? 'Take a photo with your phone camera.' : 'Opening camera…'}</p>
        <input type="file" accept="image/*" data-camera-file hidden>
        <input type="file" accept="image/*" capture="environment" data-camera-device-file hidden>
        <button type="button" class="btn btn-primary btn-block" data-camera-device>Open device camera</button>
        <button type="button" class="link-btn btn-block" data-live-camera${phone ? '' : html` hidden`}>Use live preview</button>
        <div class="food-camera-controls" hidden><button type="button" class="icon-btn food-camera-torch" data-camera-torch aria-label="Flashlight" aria-pressed="false" hidden>${icons.bolt}</button>
          <button type="button" class="food-camera-shutter" data-capture-food aria-label="Take photo" disabled><span aria-hidden="true"></span></button><span class="food-camera-spacer" aria-hidden="true"></span></div>`,
      actions: [{label:'Choose photo',tone:'secondary',onClick:(_,sheet)=>sheet.querySelector('[data-camera-file]').click()},
        {label:'Cancel',tone:'ghost'}],
      onMount(sheet, close) {
        const useFile = event => {
          const photo = event.currentTarget.files[0];
          if (photo && key() === owner) { stop(); close(photo); }
        };
        sheet.querySelector('[data-camera-file]').addEventListener('change', useFile);
        const deviceFile = sheet.querySelector('[data-camera-device-file]');
        const deviceButton = sheet.querySelector('[data-camera-device]');
        deviceFile.addEventListener('change', useFile);
        const liveButton = sheet.querySelector('[data-live-camera]');
        const frame = sheet.querySelector('.food-camera-frame');
        const controls = sheet.querySelector('.food-camera-controls');
        let cameraAttempt = 0;
        deviceButton.addEventListener('click', () => {
          cameraAttempt++;
          stop();
          frame.hidden = controls.hidden = true;
          liveButton.hidden = false;
          deviceFile.click();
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
        stopWatchingAccount = listen('gym:account', () => {
          if (key() !== owner) closeCamera();
        });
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
          const attempt = ++cameraAttempt;
          liveButton.hidden = true;
          status.textContent = 'Opening camera…';
          try {
            const opened = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' } } });
            if (attempt !== cameraAttempt || !isOpen() || document.hidden) {
              opened.getTracks().forEach(track => track.stop());
              if (attempt === cameraAttempt) close();
              return;
            }
            stream = opened;
            video.srcObject = stream;
            await video.play();
            if (!video.videoWidth) throw new Error('No camera frames received');
            if (attempt !== cameraAttempt || !isOpen()) return;
            video.hidden = false;
            frame.hidden = controls.hidden = false;
            // The flashlight button shows only on phones whose camera reports one (most Android phones).
            try { torch.hidden = !stream.getVideoTracks()[0]?.getCapabilities?.().torch; } catch { torch.hidden = true; }
            status.textContent = mode==='barcode' ? 'Frame the entire barcode with space at both ends.' : mode==='label' ? 'Fill the frame with the nutrition table. Tilt the pack to reduce glare.' : 'Frame one food, then take the photo.';
            shutter.disabled = false;
          } catch {
            if (attempt !== cameraAttempt) return;
            stop();
            if (isOpen()) {
              status.textContent = 'Camera preview unavailable. Open your device camera or choose a saved photo.';
              deviceButton.hidden = false;
              liveButton.hidden = false;
            }
          }
        }
        liveButton.addEventListener('click', startCamera);
        if (!phone) void startCamera();
      },
    });
  } finally {
    lifecycle.abort();
    stopWatchingAccount?.();
    stop();
  }
}

export function foodBackupControls() {
  return html`<details class="card" data-key="food-backup"><summary>${navIcons.diet}Food backup${icons.down}</summary>
    <p class="muted small" data-diary-backup role="status">${dietBackupText()}</p>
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
  if (time && (items.length || waterEntries().length)) {
    const [h, m] = time.split(':').map(Number), now = new Date(), at = new Date(now);
    at.setHours(h, m, 0, 0);
    const today = ymd(), open = items.filter(item => !item.days.includes(today));
    const waterLeft = waterEntries().length ? Math.max(0, waterGoal() - waterEntries().filter(e => e.date === today).reduce((s, e) => s + e.ml, 0)) : 0;
    const list = labels => labels.length === 1 ? labels[0] + ' is still open.' : labels.slice(0, 4).join(', ') + (labels.length > 4 ? ' and ' + (labels.length - 4) + ' more' : '') + ' are still open.';
    if (at > now && (open.length || waterLeft)) plan = [at.getTime(), open.length ? list(open.map(item => item.label)) : waterLeft.toLocaleString() + ' ml water left today.'];
    else if (at <= now) { at.setDate(at.getDate() + 1); plan = [at.getTime(), items.length ? list(items.map(item => item.label)) : 'Check your water goal.']; }
  }
  const value = plan ? plan.join('|') : '';
  if (value === lastReminder) return;
  lastReminder = value;
  scheduleChecklistReminder(plan?.[0] ?? null, 'Evening check-in', plan?.[1] ?? '');
}

export function addTodayWater() {
  const storage = waterKey(), id = newSessionId();
  if (!write(storage,[...waterEntries(),{id,date:ymd(),ml:250,target:waterGoal()}])) return;
  syncEveningReminder();
  refresh('today');
  toast('Added 250 ml.', {action:{label:'Undo',onClick(){
    if (storage !== waterKey()) return;
    if (write(storage,waterEntries().filter(entry => entry.id !== id))) {
      syncEveningReminder();
      refresh('today');
    }
  }}});
}

export function todayFuel() {
  const date = ymd(), rows = diary().filter(row => row.date === date);
  const water = waterEntries().filter(entry => entry.date === date).reduce((sum, entry) => sum + entry.ml, 0);
  const open = checklist().filter(item => !item.days.includes(date));
  const energy = nutrientTotal(rows,'kcal');
  return { kcal: Math.round(energy.value), kcalEstimate: energy.missing ? energy.text : '', kcalGoal: (read(goalKey(), {}) || {}).kcal || 0, water, waterGoal: waterGoal(),
    checklistOpen: open.map(item => item.label), checklistTotal: checklist().length, tracksWater: waterEntries().length > 0 };
}
const reminderKey = () => key() + ':evening-reminder';
/** Time ("HH:MM") after which Today shows the evening check-in, or '' when turned off. Default 20:00. */
export const eveningReminder = () => { const v = read(reminderKey(), '20:00'); return v === '' || /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '20:00'; };
export const setEveningReminder = value => write(reminderKey(), value);
/** Opens Meals on today's date at the given section the next time it renders. */
export function showDietSection(name) {
  if (name === 'Water' || name === 'Daily Goals') name = 'Checklist';
  if (sections.includes(name)) { owner = key(); section = name; selected = null; totalsOnly = false; resetGoalRange(); }
}

function dietBackupText() {
  if (!account.user) return tr('On this device only','Nur auf diesem Gerät');
  const status = foodBackupStatus(account.user?.id);
  if (status === 'synced') return 'Diary synced';
  if (status === 'unavailable') return 'This diary is saved on this device. Cloud backup is unavailable.';
  if (status === 'error') return html`Saved on this device <button class="link-btn" type="button" data-retry-diary>Retry backup</button>`;
  return status === 'pending' ? 'Waiting to sync diary…' : 'Checking diary backup…';
}

function carbTarget(date, goals) {
  const training = state.logs[date]?.length || (!state.bypass[date] && plannedOn(state,date));
  const override = training ? goals.trainingCarbs : goals.restCarbs;
  const label = training ? tr('Training','Training') : tr('Rest','Ruhetag');
  const grams = override || goals.carbs;
  return {label, grams, value:grams ? numberText(grams)+' g' : tr('No goal','Kein Ziel')};
}

function mountCarbPreview(sheet) {
  const input = id => sheet.querySelector('[name="'+id+'"]');
  const preview = sheet.querySelector('[data-cycle-week]');
  const dayName = new Intl.DateTimeFormat(tr('en','de'), {weekday:'short',day:'numeric',month:'short'});
  function update() {
    const goals = {};
    for (const id of ['carbs','trainingCarbs','restCarbs']) {
      const field = input(id);
      if (field.validity.valid && field.valueAsNumber > 0) goals[id] = field.valueAsNumber;
    }
    const start = parseYmd(ymd());
    render(preview,html`${Array.from({length:7},(_,i)=>{
      const day = addDays(start,i);
      const target = carbTarget(ymd(day), goals);
      return html`<div><time datetime="${ymd(day)}">${i ? dayName.format(day) : tr('Today','Heute')}</time>
        <span>${target.label}</span><b>${target.value}</b></div>`;
    })}`);
  }
  sheet.addEventListener('input',update);
  sheet.querySelector('[data-clear-cycle]').onclick=()=>{
    input('trainingCarbs').value='';
    input('restCarbs').value='';
    update();
  };
  update();
}

function dayGoals(date) {
  const goals = goalsOn(read(goalKey()+':history',null), read(goalKey(),{}) || {}, date, ymd());
  const target = carbTarget(date,goals);
  const dayTarget = goals.trainingCarbs || goals.restCarbs ? target.label+' · '+target.value : '';
  return {goals:{...goals,carbs:target.grams},dayTarget};
}

function dietSection(name) {
  const date = selected || ymd();
  if (name !== 'Overview') return dailyGoalsPanel(date);
  const {goals,dayTarget}=dayGoals(date);
  return overview(foodOn(date),goals,date<ymd(),date,dayTarget);
}

export function renderDiet() {
  if (owner !== key()) showDietSection('Overview');
  if (section==='Checklist' && selected>=ymd()) selected=null;
  if(read(key()+':schema',0)!==2){
    const raw=read(key(),null);
    if(raw===null)write(key()+':schema',2);
    else try{validateDiary(raw);if(write(key(),raw.map(row=>({...row,schemaVersion:2}))))write(key()+':schema',2);}catch{/* Keep unreadable legacy data for backup. */}
  }
  const date = selected || ymd();
  render($('page-diet'),html`<header class="top"><h1 lang="${tr('en','de')}">${navIcons.diet}<span>${tr('Meals','Mahlzeiten')}</span></h1><div class="top-actions">${streakBadge()}<button type="button" class="icon-btn" data-open-settings aria-label="${tr('Settings','Einstellungen')}">${icons.settings}</button></div></header>
    ${hasDeferredGuestFood(account.user?.id) ? html`<button class="link-btn" type="button" data-import-device-meals>Bring over meals saved on this device</button>` : ''}
    <div role="tablist" data-section-tabs="meals" aria-label="${tr('Meals sections','Mahlzeitenbereiche')}" class="section-tabs app-section-tabs meal-switch">${sections.map(name=>html`<button type="button" role="tab" id="diet-tab-${name}" data-diet-tab="${name}" aria-selected="${section===name ? 'true' : 'false'}" aria-controls="diet-panel" tabindex="${section===name?0:-1}">${name === 'Overview' ? navIcons.diet : navIcons.plan}<span>${name==='Overview'?tr('Overview','Übersicht'):tr('Daily Goals','Tagesziele')}</span></button>`)}</div>
    <div class="diary-toolbar"><div class="diet-date">
      <button type="button" class="icon-btn" data-diet-action="prev" aria-label="${tr('Previous day','Vorheriger Tag')}">${icons.back}</button>
      <button type="button" class="link-btn diet-day-label" data-key="diet-day-label" data-diet-action="date" aria-haspopup="dialog">
        ${navIcons.calendar}<time datetime="${date}" aria-live="polite">${date===ymd() ? html`${dateLabel(date)}<span> · ${parseYmd(date).toLocaleDateString(tr('en-GB','de-AT'),{day:'numeric',month:'short'})}</span>`
          : parseYmd(date).toLocaleDateString(tr('en-GB','de-AT'),{day:'numeric',month:'short',year:date.slice(0,4)!==ymd().slice(0,4)?'numeric':undefined})}</time>
      </button>
      <button type="button" class="icon-btn" data-diet-action="next" ${section==='Checklist' && date===ymd() ? html`disabled` : ''} aria-label="${tr('Next day','Nächster Tag')}">${icons.chevron}</button>
    </div></div>
    <div role="tabpanel" id="diet-panel" data-key="diet-${section}" aria-labelledby="diet-tab-${section}">
    <div class="diet-day" data-key="diet-day">${dietSection(section)}</div></div>`);
  syncEveningReminder();
}

const field = (name,label,value,attributes) => html`<label class="field"><span>${label}</span>
  <input class="input" name="${name}" value="${value}" ${attributes}></label>`;

function qualityFields(row, basis, quick=false) {
  const attrs = quick ? html`inputmode="decimal" maxlength="10" placeholder="–"` :
    html`inputmode="decimal" type="number" step="any" min="0" max="10000" placeholder="–"`;
  return html`<div class="quality-fields diet-nutrients">${qualityKeys.map(id=>{
    const label=html`${qualityName(id)} <span class="sr-only" data-nutrient-basis>${basis}</span> (g)`;
    const value=qualityAmount(row,id);
    return field(id,label,value ?? '',attrs);
  })}</div>`;
}

function checkQuality(row, group, error) {
  for (const id of qualityKeys) {
    if (row[id] == null || qualityAmount(row,id) != null) continue;
    const input=group.querySelector('[name="'+id+'"]');
    for (const details of group.querySelectorAll('details')) if (details.contains(input)) details.open=true;
    error.textContent=id==='saturatedFat' ?
      tr('Saturated fat can’t exceed total fat.','Gesättigte Fette dürfen das Gesamtfett nicht übersteigen.') :
      tr('Added sugar can’t exceed total carbs.','Zugesetzter Zucker darf die Kohlenhydrate nicht übersteigen.');
    input.focus();
    return false;
  }
  return true;
}

function foodFields(row={}, removable=false, compact=false) {
  const measured = row.gramsPerServing || row.mlPerServing;
  const measure = row.mlPerServing ? 'ml' : row.gramsPerServing ? 'g' : '';
  const basis = measure ? `per ${measured} ${measure}` : tr('per serving','pro Portion');
  const chooseBasis = !compact && (!measured || measured===100) && !['Open Food Facts','BLS 4.0'].includes(row.source);
  const portions = row.portions === '' ? '' : Math.round((row.portions ?? 1)*(measured || 1)*1e6)/1e6;
  const sizes = [['One item',row.itemAmount],['Pack',row.packAmount],['Serving',row.servingAmount],['Drained pack',row.drainedAmount]]
    .filter(([,n])=>Number.isFinite(n)&&n>0);
  return html`<fieldset class="diet-food-fields${compact ? ' diet-food-card' : ''}" data-grams="${row.gramsPerServing || ''}" data-ml="${row.mlPerServing || ''}"><legend>${tr('Food','Lebensmittel')}</legend>
    ${field('food','Name',row.name || '',html`required maxlength="100" placeholder="${tr('e.g. oats','z. B. Haferflocken')}"`)}
    ${field('portions',measure ? tr('Amount','Menge')+' ('+measure+')' : tr('Servings','Portionen'),portions,html`type="number" inputmode="decimal" step="any" min="0.01" max="100000" required`)}
    ${sizes.length && measure ? html`<div class="food-amounts" data-amount-unit="${measure}">${sizes.map(([label,n])=>html`<button type="button" class="btn btn-soft btn-sm" data-food-amount="${n}">${label} · ${n} ${measure}</button>`)}</div>` : ''}
    ${chooseBasis ? html`<label class="field diet-basis-field"><span>${tr('Nutrition values','Nährwerte')}</span><select class="input" name="foodBasis">
      ${[['',tr('Per serving','Pro Portion')],['g',tr('Per 100 g','Pro 100 g')],['ml',tr('Per 100 ml','Pro 100 ml')]].map(([value,label])=>html`<option value="${value}"${value===measure ? html` selected` : ''}>${label}</option>`)}
    </select></label>` : ''}
    ${compact ? html`<details class="diet-values"><summary>Values ${basis}${icons.chevron}</summary>` : ''}
    <div class="diet-nutrients">${!chooseBasis && !compact ? html`<p class="diet-nutrients-basis" aria-hidden="true">${basis[0].toUpperCase()+basis.slice(1)}</p>` : ''}
      ${nutrients.map(([key,label,unit])=>html`<label class="field"><span>${compact?'':nutrientIcons[key]}${nutrientName(label)}<span class="sr-only" data-nutrient-basis> ${basis}</span> (${unit})</span>
  <input class="input" name="${key}" value="${row[key] ?? ''}" type="number" step="any" min="0" max="10000" inputmode="decimal" placeholder="${key === 'kcal' ? '0' : '–'}"></label>`)}</div>
    <details class="nutrition-details"><summary>${tr('Nutrition details','Weitere Nährwerte')}<small>${qualityKeys.filter(id=>qualityAmount(row,id)!=null).length}/4</small>${compact?'':icons.down}</summary>
      ${qualityFields(row,basis)}
    </details>${compact ? html`</details>` : ''}
    <p class="diet-row-total" data-row-total aria-live="polite"></p>
    ${removable ? html`<button type="button" class="link-btn" data-remove-food>Remove food</button>` : ''}</fieldset>`;
}

// Update the totals as quantities or nutrients change.
function updateFoodTotals(sheet){
  const total=sheet.querySelector('[data-food-total]'), portions=[];
  let kcal=0, protein=0;
  for(const group of sheet.querySelectorAll('fieldset.diet-food-fields')){
    const value=name=>group.querySelector('[name="'+name+'"]')?.valueAsNumber;
    const base=Number(group.dataset.grams||group.dataset.ml)||1, factor=(value('portions')||0)/base;
    const rowKcal=(value('kcal')||0)*factor, rowProtein=(value('protein')||0)*factor;
    kcal+=rowKcal; protein+=rowProtein;
    if(total){
      const name=group.querySelector('[name=food]').value.trim();
      const unit=group.dataset.grams?' g':group.dataset.ml?' ml':' ×';
      portions.push([value('portions') ? amount(value('portions'))+unit : '', name].filter(Boolean).join(' '));
    }
    const line=group.querySelector('[data-row-total]');
    if(line) {
      const label = Number.isFinite(value('kcal')) ? kcalText(rowKcal)+tr(' kcal for this amount',' kcal für diese Menge')+(rowProtein?' · '+gramText(rowProtein)+tr(' g protein',' g Eiweiß'):'') : '';
      if (line.textContent !== label) line.textContent=label;
    }
  }
  if(total){
    total.hidden=!portions.length;
    if(total.hidden) total.setAttribute('aria-expanded','false');
    total.querySelector('b').textContent=kcalText(kcal)+' kcal';
    total.querySelector('small').textContent=[protein?gramText(protein)+tr(' g protein',' g Eiweiß'):'',...portions].filter(Boolean).join(' · ');
  }
}

// Match the Preview diary examples. No model, diary context or photo analysis
// participates in a sample conversation.
const demoChat = () => !!previewDemoProfile && !account.user;
const sampleMeals = () => [
  {name:tr('Oats with milk','Haferflocken mit Milch'), match:/\b(oats?|oatmeal|porridge|haferflocken)\b/i,
    grams:250,kcal_100g:152,protein_100g:6.4,carbs_100g:23.2,fat_100g:3.6},
  {name:tr('Chicken rice bowl','Hähnchen mit Reis'), match:/\b(chicken|rice|hähnchen|huhn|reis)\b/i,
    grams:400,kcal_100g:160,protein_100g:12,carbs_100g:18,fat_100g:3.5},
];
async function sampleReply(text, image, previous) {
  if (!reducedMotion()) await new Promise(resolve=>setTimeout(resolve,420));
  if (image) return {reply:tr('Your photo stays on this device. This demo only estimates the sample meals.',
    'Dein Foto bleibt auf diesem Gerät. Diese Demo schätzt nur die Beispielmahlzeiten.')};
  const amount=Number(text.match(/\b(\d{1,4})\s*(?:g|grams?|gramm)\b/i)?.[1]);
  const sample=sampleMeals().find(item=>item.match.test(text)) || (amount && previous);
  if (!sample) return {reply:tr('Try “oats with milk” or “chicken rice bowl”. You can include a portion in grams.',
    'Probiere „Haferflocken mit Milch“ oder „Hähnchen mit Reis“. Du kannst die Portion in Gramm angeben.')};
  const grams=amount || sample.grams;
  const label=sample.name+' · '+grams+'\u00a0g';
  return {reply:label+tr('\nEdit the portion below or send a new weight.','\nÄndere die Portion unten oder schick ein neues Gewicht.'),
    update_estimate:true,items:[{...sample,grams}]};
}

function chatStart(demo){
  return html`<div class="meal-chat-thread">
  <ol class="meal-chat-messages" data-chat-log role="log" aria-label="${tr('Meal conversation','Mahlzeiten-Chat')}" aria-live="polite">
    <li class="meal-chat-gemini"><p>${demo
      ? tr('Try a sample meal. Messages and photos stay on this device.','Teste eine Beispielmahlzeit. Nachrichten und Fotos bleiben auf diesem Gerät.')
      : tr('What did you eat? Send me a photo or describe your meal.','Was hast du gegessen? Schick mir ein Foto oder beschreibe dein Essen.')}</p></li>
  </ol>
  ${demo?html`<div class="meal-chat-samples">${sampleMeals().map(item=>html`<button class="btn btn-soft" type="button" data-chat-sample="${item.name}">${item.name}</button>`)}</div>`:''}
  <div class="meal-chat-result">
  <button type="button" class="meal-chat-estimate" data-food-total hidden aria-expanded="false">
    <span class="meal-estimate-body"><span>${tr('Estimate','Schätzung')} · <b></b></span><small></small></span>
    <span class="meal-estimate-edit">${icons.edit}${tr('Edit','Ändern')}</span>
    <span class="meal-estimate-done">${icons.check}${tr('Done','Fertig')}</span>
  </button></div></div>`;
}

function chatComposer(){
  return html`<button type="button" class="link-btn" data-extra-food hidden>${icons.plus}${tr('Add another food','Essen ergänzen')}</button>
  <div class="meal-chat-composer">
    <p data-chat-status role="status" class="muted small" hidden></p>
    <div class="meal-chat-attachment" data-chat-attachment hidden>
      <img alt="${tr('Meal photo','Foto der Mahlzeit')}" data-chat-preview>
      <button type="button" aria-label="${tr('Remove photo','Foto entfernen')}" data-chat-remove-photo>${icons.x}</button>
    </div>
    <input type="file" accept="image/*" data-chat-file hidden>
    <div class="meal-photo-tools" data-chat-tools hidden>
      <button class="btn btn-soft" type="button" data-chat-camera>${icons.camera} ${tr('Take photo','Kamera')}</button>
      <button class="btn btn-soft" type="button" data-chat-gallery>${icons.image} ${tr('Choose photo','Mediathek')}</button>
    </div>
    <div class="meal-chat-input">
      <button type="button" data-chat-pick-photo aria-expanded="false" aria-label="${tr('Add photo','Foto hinzufügen')}">${icons.plus}</button>
      <textarea id="mealChatMessage" rows="1" maxlength="600" enterkeyhint="send" aria-label="${tr('Message Gemini','Nachricht an Gemini')}" placeholder="${tr('Message Gemini','Nachricht an Gemini')}"></textarea>
      <button type="button" data-chat-send aria-label="${tr('Send','Senden')}">${icons.send}</button>
    </div>
  </div>`;
}

const sharingKey=owner=>'foodVisionShare:'+owner;
export const sharesFood=(owner=key())=>read(sharingKey(owner),true)!==false;
export const setFoodSharing=enabled=>write(sharingKey(key()),enabled);
function geminiEntry(status) {
  if (status==='demo') return html`<section class="food-gemini" data-gemini-state="demo">
    <button type="button" class="btn btn-primary btn-block food-feature" data-food-method="chat">
      ${icons.geminiBubble}${tr('Gemini chat · Demo','Gemini-Chat · Demo')}
    </button>
  </section>`;
  if (status==='signedOut') return html``;
  const available=status==='ready';
  const chat=available || status==='disconnected' || status==='unreachable';
  const message={
    checking:tr('Connecting…','Verbinden…'),connecting:tr('Signing in…','Anmeldung läuft…'),
    disconnected:tr('Not connected','Nicht verbunden'),unreachable:tr('Can’t reach Gemini','Gemini nicht erreichbar'),
    offline:'Offline',disabled:tr('Unavailable','Nicht verfügbar'),
  }[status];
  return html`<section class="food-gemini" data-gemini-state="${status}">
    ${chat?html`<div class="food-feature-pair">
      <button type="button" class="btn btn-primary food-feature" data-food-method="meal">${icons.mealLens}${tr('Scan meal','Essen scannen')}</button>
      <button type="button" class="btn btn-soft food-feature food-talk" data-food-method="chat" aria-label="${tr('Talk with Gemini','Mit Gemini sprechen')}">${icons.geminiBubble}${tr('Gemini chat','Gemini-Chat')}</button>
    </div>`:''}
    ${available?'':html`<div class="food-ai-status">${icons.sparkle}<span><b>Gemini</b> · ${message}</span>
      ${['unreachable','disconnected','offline','connecting'].includes(status) ?
        html`<button type="button" class="icon-btn" data-refresh-gemini aria-label="${tr('Check Gemini connection','Gemini-Verbindung prüfen')}">${icons.rotate}</button>` : ''}
    </div>`}
  </section>`;
}

function pantryRows(meal,section){
  if(section==='favorites')return favorites().sort((a,b)=>a.name.localeCompare(b.name,undefined,{sensitivity:'base'}));
  if(section==='recipes'){
    const latest=new Map(recipes().map(r=>[r.name,{...r.food,recipeVersion:r.id}]));
    return [...latest.values()].reverse();
  }
  const seen=new Set(), rows=[], entries=diary();
  for(const sameMeal of [true,false]){
    for(let i=entries.length-1;i>=0 && rows.length<20;i--){
      const row=entries[i], name=row.name.toLowerCase();
      if((row.meal===meal)!==sameMeal || seen.has(name))continue;
      seen.add(name);
      rows.push(row);
    }
  }
  return rows;
}

function pantryContent(rows,section){
  if(!rows.length){
    const empty={
      recent:[icons.clock,tr('No recent foods','Noch keine Einträge'),tr('Foods you log will appear here.','Deine Einträge erscheinen hier.')],
      favorites:[icons.star,tr('No favorites yet','Noch keine Favoriten'),tr('Star a food when you log it.','Markiere einen Eintrag mit einem Stern.')],
      recipes:[icons.book,tr('No recipes yet','Noch keine Rezepte'),tr('Save a recipe from a meal’s ••• menu.','Speichere ein Rezept im ••• Menü einer Mahlzeit.')],
    }[section];
    return html`<div class="pantry-empty">${empty[0]}<b>${empty[1]}</b><span>${empty[2]}</span></div>`;
  }
  return html`${rows.map((row,i)=>{
    const serving=rowAmount(row), kcal=rowKcal(row);
    return html`<div class="pantry-row" data-pantry-row>
      <button type="button" class="row row-btn" data-review-food="${i}">
        ${section==='recipes'?icons.book:mealIcons[row.meal] || navIcons.diet}
        <span class="row-main"><b>${row.name}</b><small>${serving}${row.protein!=null?' · '+gramText(row.protein*(row.portions??1))+tr(' g protein',' g Eiweiß'):''}</small></span>
        <span class="pantry-energy">${kcal}<small> kcal</small></span>
      </button>
      ${section==='favorites'?html`<button type="button" class="pantry-star" data-remove-favorite="${i}" aria-label="${tr('Remove '+row.name+' from favorites',row.name+' aus Favoriten entfernen')}">${icons.star}</button>`:''}
      <button type="button" class="pantry-add" data-quick-food="${i}" aria-label="${tr('Add '+row.name,row.name+' hinzufügen')}, ${serving}, ${kcal} kcal">${icons.plus}</button>
    </div>`;
  })}`;
}

function suggestedMeal() {
  const hour=new Date().getHours();
  return hour < 11 ? 'Breakfast' : hour < 16 ? 'Lunch' : hour < 22 ? 'Dinner' : 'Snacks';
}

export async function chooseFoodMethod(meal = suggestedMeal()) {
  const view={meal,section:'recent',scroll:0};
  while (await chooseFoodMethodOnce(view)) { /* Return to the same meal, section and row. */ }
}
async function chooseFoodMethodOnce(view) {
  const owner=key();
  const methods=[['barcode','Barcode',icons.barcode],['label',tr('Scan label','Etikett'),icons.label],['manual',tr('Create food','Manuell'),icons.edit]];
  const sections=[['recent',tr('Recent','Zuletzt'),icons.clock],['favorites',tr('Favorites','Favoriten'),icons.star],['recipes',tr('Recipes','Rezepte'),icons.book]];
  let rows=pantryRows(view.meal,view.section),stopStatus;
  const ai=demoChat()?'demo':foodVisionStatus(), menu=new AbortController();
  const subtitle=html`<label class="pantry-meal">
      <span data-meal-label>${mealIcons[view.meal]}${mealName(view.meal)}</span>${icons.down}
      <select aria-label="${tr('Meal','Mahlzeit')}" data-pantry-meal>
        ${meals.map(item=>html`<option value="${item}"${view.meal===item ? html` selected` : ''}>${mealName(item)}</option>`)}
      </select>
    </label> · ${dateLabel(selected||ymd())}`;
  const choice=await openSheet({title:tr('Add food','Essen hinzufügen'),subtitle,settleHistory:true,className:'food-add-sheet',navigation:'back',fullScreen:true,
    body:html`<div data-food-ai aria-live="polite">${geminiEntry(ai)}</div>
    <div class="food-tools">${methods.map(([id,label,icon])=>html`<button type="button" class="btn btn-soft food-tool" data-food-method="${id}">${icon}${label}</button>`)}</div>
    <div class="app-section-tabs pantry-tabs meal-switch" data-section-tabs="pantry" role="tablist" aria-label="${tr('Your foods','Deine Einträge')}">
      ${sections.map(([id,label,icon])=>html`<button type="button" id="pantry-${id}" data-pantry-tab="${id}" role="tab" aria-controls="pantry-rows" aria-selected="${String(view.section===id)}" tabindex="${view.section===id?0:-1}">${icon}<span>${label}</span></button>`)}
    </div>
    <div class="pantry-undo" data-pantry-undo role="status" hidden><span></span><button type="button" class="link-btn" data-undo-favorite>${tr('Undo','Rückgängig')}</button></div>
    <div class="pantry-rows" role="tabpanel" id="pantry-rows" aria-labelledby="pantry-${view.section}">${pantryContent(rows,view.section)}</div>`,
    onMount(sheet,close){
      const body=sheet.querySelector('.sheet-body'), panel=sheet.querySelector('#pantry-rows');
      const notice=sheet.querySelector('[data-pantry-undo]');
      let removed;
      body.scrollTop=view.scroll;
      const tabs=[...sheet.querySelectorAll('[data-pantry-tab]')];
      const refreshRows=()=>{
        rows=pantryRows(view.meal,view.section);
        render(panel,pantryContent(rows,view.section));
      };
      on(sheet,'change','[data-pantry-meal]',(_,select)=>{
        if(!meals.includes(select.value))return;
        view.meal=select.value;
        render(sheet.querySelector('[data-meal-label]'),html`${mealIcons[view.meal]}${mealName(view.meal)}`);
        refreshRows();
        body.scrollTop=view.scroll=0;
      });
      on(sheet,'click','[data-pantry-tab]',(_,btn)=>switchSectionTab(btn,()=>{
        view.section=btn.dataset.pantryTab;
        notice.hidden=view.section!=='favorites'||!removed;
        for(const tab of tabs){
          tab.setAttribute('aria-selected',String(tab===btn));
          tab.tabIndex=tab===btn?0:-1;
        }
        panel.setAttribute('aria-labelledby',btn.id);
        refreshRows();
      }));
      on(sheet,'click','[data-review-food]',(_,btn)=>{
        view.scroll=body.scrollTop;
        close({review:rows[+btn.dataset.reviewFood]});
      });
      on(sheet,'click','[data-remove-favorite]',(_,btn)=>{
        if(key()!==owner)return;
        const row=rows[+btn.dataset.removeFavorite],id=favoriteKey(row);
        if(!write(owner+':favorites',favorites().filter(item=>favoriteKey(item)!==id)))return;
        refreshRows();
        removed=row;
        notice.querySelector('span').textContent=tr(row.name+' removed',row.name+' entfernt');
        notice.hidden=false;
        notice.querySelector('button').focus();
      });
      on(sheet,'click','[data-undo-favorite]',()=>{
        if(!removed || key()!==owner)return;
        const saved=favorites();
        if(!saved.some(row=>favoriteKey(row)===favoriteKey(removed)) && !write(owner+':favorites',[...saved,removed]))return;
        const id=favoriteKey(removed);
        removed=null;
        notice.hidden=true;
        refreshRows();
        panel.querySelector('[data-review-food="'+rows.findIndex(row=>favoriteKey(row)===id)+'"]')?.focus();
      });
      const aiEntry=sheet.querySelector('[data-food-ai]');
      let shown=ai;
      async function updateGemini(retry=false) {
        if (retry) render(aiEntry,geminiEntry('checking'));
        const status=await checkFoodVision(retry);
        if (menu.signal.aborted || !sheet.isConnected || key()!==owner) return;
        if (retry || status!==shown) render(aiEntry,geminiEntry(status));
        shown=status;
        if (retry) aiEntry.querySelector('button')?.focus({preventScroll:true});
      }
      if (ai!=='demo') {
        void updateGemini();
        stopStatus=listen('gym:account',()=>updateGemini());
        window.addEventListener('online',()=>updateGemini(true),{signal:menu.signal});
        window.addEventListener('offline',()=>updateGemini(),{signal:menu.signal});
        on(sheet,'click','[data-refresh-gemini]',()=>updateGemini(true));
      }
      on(sheet,'click','[data-food-method]',(_,button)=>close(button.dataset.foodMethod));
      on(sheet,'click','[data-quick-food]',(_,button)=>close({quick:rows[+button.dataset.quickFood]}));
    }});
  menu.abort();
  stopStatus?.();
  if(!choice || owner!==key())return false;
  if(choice.quick){
    const row={...choice.quick,schemaVersion:2,id:newSessionId(),date:selected||ymd(),meal:view.meal};
    if(write(owner,[...diary(),row])){
      renderDiet();
      toast(tr('Added '+row.name+'.',row.name+' hinzugefügt.'),{action:{label:tr('Undo','Rückgängig'),onClick:()=>{if(key()===owner&&write(owner,diary().filter(r=>r.id!==row.id)))renderDiet();}}});
    }
    return false;
  }
  const saved=await editFood(view.meal,null,choice.review?'review':choice,false,choice.review);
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
const aiRound=(value,step=1)=>value==null||!Number.isFinite(value)||value<0?null:Math.round(value/step)*step;
function estimatedItems(result){
  return Array.isArray(result?.items)?result.items.slice(0,20).filter(item=>item && typeof item.name==='string' && item.name.trim() &&
    Number.isFinite(item.grams) && item.grams>0 && Number.isFinite(item.kcal_100g) && item.kcal_100g>=0):[];
}
function aiRow(list,item,pinned,demo=false){
  const range=item.grams_low&&item.grams_high&&item.grams_high>item.grams_low?'Estimate '+aiRound(item.grams_low)+'–'+aiRound(item.grams_high)+' g':'Estimate';
  appendContent(list,foodFields({name:String(item.name).slice(0,100),gramsPerServing:100,portions:Math.max(1,aiRound(item.grams))/100,
    kcal:aiRound(item.kcal_100g),protein:aiRound(item.protein_100g,.1),carbs:aiRound(item.carbs_100g,.1),fat:aiRound(item.fat_100g,.1),
    fiber:item.fiber_100g>=0 ? aiRound(item.fiber_100g,.1) : null},true,true));
  const group=list.lastElementChild;
  group.foodSnapshot={source:demo?'Demo':'AI estimate'};group.dataset.ai='';
  appendContent(group,favoriteCheckbox({name:item.name},pinned));
  const note=document.createElement('p');note.className='muted small diet-ai-note';note.textContent=range+(item.assumption?' · '+item.assumption:'');
  group.querySelector('[data-row-total]').after(note);
}
function mountMealChat(sheet, list, owner, signal) {
  const demo = demoChat(), examples = sheet.querySelector('.meal-chat-samples');
  let sample;
  const box = sheet.querySelector('#mealChatMessage'), log = sheet.querySelector('[data-chat-log]');
  const fileInput = sheet.querySelector('[data-chat-file]'), preview = sheet.querySelector('[data-chat-preview]');
  const attachment = sheet.querySelector('[data-chat-attachment]'), send = sheet.querySelector('[data-chat-send]');
  const status = sheet.querySelector('[data-chat-status]'), add = sheet.querySelector('[data-extra-food]');
  const submit = sheet.querySelector('button[type=submit]');
  const turns = [], sentPhotos = new Set();
  const summary=sheet.querySelector('[data-food-total]'), thread=sheet.querySelector('.meal-chat-thread');
  sheet.querySelector('.meal-chat-result').append(sheet.querySelector('.sheet-actions'));
  const scrollChat=()=>{thread.scrollTop=thread.scrollHeight;};
  const resizeBox=()=>{
    box.style.height='auto';
    box.style.height=Math.min(96,box.scrollHeight)+'px';
  };
  const editEstimate=open=>{
    summary.setAttribute('aria-expanded',String(open));
    sheet.classList.toggle('editing-estimate',open);
    sheet.querySelector('.sheet-body').scrollTop=0;
    if(!open) scrollChat();
  };
  summary.addEventListener('click',()=>editEstimate(summary.getAttribute('aria-expanded')!=='true'));
  sheet.querySelector('[data-sheet-close]').addEventListener('click',event=>{
    if(summary.getAttribute('aria-expanded')==='true'){
      event.stopImmediatePropagation();
      editEstimate(false);
    }
  },true);
  sheet.addEventListener('invalid',()=>editEstimate(true),true);
  let file, photo, photoAt = -1, url, pending = false;
  const say = (role, text, photoUrl) => {
    const mine=role==='user';
    const now=new Date();
    appendContent(log, html`<li class="${mine ? 'meal-chat-user' : 'meal-chat-gemini'}">
      <span class="sr-only">${mine ? tr('You','Du') : 'Gemini'}</span>
      ${photoUrl ? html`<img alt="${tr('Meal photo','Foto der Mahlzeit')}">` : ''}
      ${text?html`<p>${text}</p>`:''}<time datetime="${now.toISOString()}">${now.toLocaleTimeString(undefined,{hour:'2-digit',minute:'2-digit'})}</time></li>`);
    if(photoUrl) log.lastElementChild.querySelector('img').src=photoUrl;
    scrollChat();
    return log.lastElementChild;
  };
  const showStatus = text => { status.textContent = text; status.hidden = !text; };
  const photoTools=sheet.querySelector('[data-chat-tools]'), photoButton=sheet.querySelector('[data-chat-pick-photo]');
  function showPhotoTools(open){
    photoTools.hidden=!open;
    photoButton.setAttribute('aria-expanded',String(open));
  }
  const unavailable=tr('Gemini isn’t connected. Tap Send to retry.','Gemini ist nicht verbunden. Tippe auf Senden, um es erneut zu versuchen.');
  if(!demo && !foodVisionReady()) showStatus(unavailable);
  const choosePhoto = next => {
    if (url) URL.revokeObjectURL(url);
    file = next;
    url = next ? URL.createObjectURL(next) : '';
    if (url) preview.src = url;
    else preview.removeAttribute('src');
    attachment.hidden = !file;
  };
  const updateActions = () => {
    send.disabled = pending || !(box.value.trim() || file);
    const hasFood = !!list.querySelector('fieldset');
    submit.hidden = !hasFood;
    submit.disabled = pending || !hasFood;
    add.hidden = !hasFood;
    summary.disabled = pending;
    if(!hasFood && sheet.classList.contains('editing-estimate'))editEstimate(false);
    box.readOnly = pending;
    photoButton.disabled = pending;
    if (examples) for (const button of examples.children) button.disabled=pending || !!file || !!box.value.trim();
    sheet.querySelector('[data-chat-remove-photo]').disabled = pending;
  };
  const rows = () => [...list.querySelectorAll('fieldset')];
  const draft = () => rows().map(group => {
    const value = name => group.querySelector('[name="'+name+'"]')?.value;
    const measure = group.dataset.grams ? 'g' : group.dataset.ml ? 'ml' : 'servings';
    return value('food') ? value('food') + ', ' + value('portions') + ' ' + measure + ', ' +
      value('kcal') + (measure === 'servings' ? ' kcal per serving' : ' kcal per 100 ' + measure) : '';
  }).filter(Boolean).join('\n');
  async function sendTurn() {
    if (pending || signal.aborted || owner !== key() || (!box.value.trim() && !file)) return;
    const raw=box.value, text=raw.trim(), image=file;
    const currentTurns = [...turns, {role:'user',text:text || tr('Estimate the food in this photo.','Schätze die Mahlzeit auf diesem Foto.')}];
    const currentPhoto = image || photo, currentPhotoAt = image ? turns.length : photoAt;
    showPhotoTools(false);
    pending = true;
    updateActions();
    if(!demo && !foodVisionReady()){
      showStatus(tr('Connecting…','Verbinden…'));
      const state=await checkFoodVision(true);
      if(signal.aborted || owner!==key() || !sheet.isConnected)return;
      if(state!=='ready'){
        pending=false;
        updateActions();
        showStatus(state==='offline'?tr('You’re offline.','Du bist offline.'):unavailable);
        return;
      }
    }
    const currentDraft = draft();
    for (const group of rows()) group.disabled = true;
    showStatus('');
    box.value='';
    resizeBox();
    attachment.hidden=true;
    const outgoing=say('user',text,url);
    appendContent(log,html`<li class="meal-chat-gemini meal-chat-typing">${icons.sparkle}<span class="sr-only">${tr('Gemini is typing','Gemini schreibt')}</span><i></i><i></i><i></i></li>`);
    const typing=log.lastElementChild;
    scrollChat();
    try {
      const result = demo ? await sampleReply(text, image, sample) :
        await talkToGemini(currentTurns, currentPhoto, currentPhotoAt, currentDraft, signal, sharesFood(owner) ? aiContext(text) : '');
      if (signal.aborted || owner !== key() || !sheet.isConnected) return;
      const reply = typeof result?.reply === 'string' ? result.reply.trim().slice(0,600) : '';
      if (!reply) throw Error('Gemini sent an empty reply. Try again.');
      turns.push(currentTurns.at(-1), {role:'model',text:reply});
      photo = currentPhoto; photoAt = currentPhotoAt;
      typing.remove();
      say('model', reply);
      if(url){sentPhotos.add(url);url=null;}
      choosePhoto();
      if (result.update_estimate && Array.isArray(result.items)) {
        const items=estimatedItems(result);
        if (!result.items.length || items.length) {
          const pinned = new Map(rows().map(group =>
            [favoriteKey({name:group.querySelector('[name=food]').value}), group.querySelector('[data-save-favorite]')?.checked]));
          replaceContent(list,html``);
          if (demo) {
            sample=items[0];
            examples.hidden=true;
          }
          for (const item of items) aiRow(list,item,pinned,demo);
        }
      }
      showStatus('');
    } catch (error) {
      typing.remove();
      outgoing.remove();
      if (!signal.aborted && owner === key()) {
        box.value=raw;
        resizeBox();
        attachment.hidden=!file;
        showStatus(error.message || 'Gemini couldn’t send that. Try again.');
      }
    } finally {
      if (!signal.aborted && owner === key()) {
        for (const group of rows()) group.disabled = false;
        pending = false;
        updateFoodTotals(sheet);
        updateActions();
        scrollChat();
      }
    }
  }
  const layout=new ResizeObserver(scrollChat);
  layout.observe(thread);
  signal.addEventListener('abort', () => {
    layout.disconnect();
    if (url) URL.revokeObjectURL(url);
    for (const sent of sentPhotos) URL.revokeObjectURL(sent);
  }, {once:true});
  box.addEventListener('input',()=>{resizeBox();updateActions();});
  box.addEventListener('keydown',event => {
    if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) { event.preventDefault(); void sendTurn(); }
  });
  on(sheet,'click','[data-chat-send]',sendTurn);
  if (demo) on(sheet,'click','[data-chat-sample]',(_,button)=>{
    box.value=button.dataset.chatSample;
    void sendTurn();
  });
  const addPhoto = next => {
    if (!next || signal.aborted || owner !== key() || pending) return;
    if (next.size > 12*1024*1024) { showStatus('Choose an image smaller than 12 MB.'); return; }
    choosePhoto(next);
    showStatus(demo || foodVisionReady()?'':unavailable);
    updateActions();
  };
  photoButton.addEventListener('click',()=>showPhotoTools(photoTools.hidden));
  box.addEventListener('focus',()=>showPhotoTools(false));
  on(sheet,'click','[data-chat-gallery]',()=>{
    showPhotoTools(false);
    fileInput.click();
  });
  on(sheet,'click','[data-chat-camera]',async()=>{
    showPhotoTools(false);
    if(!signal.aborted && owner===key()) addPhoto(await takeFoodPhoto('meal'));
  });
  on(sheet,'click','[data-chat-remove-photo]',() => { choosePhoto(); updateActions(); });
  fileInput.addEventListener('change', () => {
    const next = fileInput.files[0];
    fileInput.value = '';
    addPhoto(next);
  });
  on(sheet,'click','[data-extra-food]',() => {
    appendContent(list,foodFields({},true));
    appendContent(list.lastElementChild,favoriteCheckbox());
    list.lastElementChild.querySelector('[name=food]').focus();
    updateActions();
  });
  on(sheet,'click','[data-remove-food]',(_,button) => {
    button.closest('fieldset').remove();
    updateFoodTotals(sheet);
    updateActions();
  });
  updateActions();
}


function scannedLabel(raw,product){
  if(!raw?.readable || !Number.isFinite(raw.kcal) || raw.kcal<0 || !['100g','100ml','serving'].includes(raw.basis))return null;
  const sameUnit=raw.basis==='100ml' ? product?.mlPerServing : raw.basis==='100g' && product?.gramsPerServing;
  const keep=sameUnit ? product : product ? {gtin:product.gtin,sourceId:product.sourceId} : {};
  const number=key=>Number.isFinite(raw[key]) && raw[key]>=0 ? raw[key] : null;
  const basis=raw.basis==='100ml'?{mlPerServing:100}:raw.basis==='100g'?{gramsPerServing:100}:{};
  return {...keep, name:String(product?.name || raw.name || '').slice(0,100),
    kcal:raw.kcal,protein:number('protein'),carbs:number('carbs'),fat:number('fat'),sugar:number('sugar')??undefined,
    portions:keep.portions || 1,...basis,
    fiber:number('fiber'),saturatedFat:number('saturated_fat'),saltGrams:number('salt'),
    ...(raw.basis==='serving'&&number('serving_amount')?{servingAmount:raw.serving_amount}:{}),
    source:keep.gtin?'Own entry':'AI label read'};
}

export async function editFood(meal, existing, mode='manual', showQuality=false, preset=null) {
  const accountKey=key(), date=selected || ymd();
  const chat=mode==='chat', mealScan=mode==='meal', multiple=chat || mealScan;
  const demo=chat && demoChat();
  if (chat && !demo && !account.user) return false;
  const scanning=mealScan || mode==='barcode' || mode==='label';
  const lifetime=new AbortController();
  const stopAccount=listen('gym:account',()=>{if(key()!==accountKey)lifetime.abort();});
  const title={chat:'Gemini',meal:tr('Scan meal','Essen scannen'),barcode:tr('Scan barcode','Barcode scannen'),
    label:tr('Scan nutrition label','Etikett scannen'),review:tr('Add portion','Portion hinzufügen'),
    manual:existing?tr('Edit food','Eintrag bearbeiten'):tr('Create food','Essen eintragen')}[mode];
  const saved=await openSheet({title:chat?html`<span class="meal-chat-avatar">${icons.sparkle}</span>Gemini${demo?' · Demo':''}`:title,
    fullScreen:true,settleHistory:true,subtitle:mealName(meal)+' · '+dateLabel(date),navigation:'back',
    className:'food-sheet '+(chat?'meal-chat-sheet':'food-editor'), body:html`
    ${scanning ? scanFields(mode) : ''}
    ${chat ? chatStart(demo) : ''}
    ${mode==='barcode' ? libraryFields(tr) : ''}
    ${scanning&&!mealScan?html`<button type="button" class="link-btn" data-enter-values>${icons.edit} ${tr('Enter values manually','Werte selbst eintragen')}</button>`:''}
    <div data-food-list>${chat||scanning ? '' : foodFields(existing||preset||{})}</div>
    ${chat ? chatComposer() : mealScan ? html`<button type="button" class="link-btn" data-extra-food hidden>${icons.plus} ${tr('Add another food','Essen ergänzen')}</button>` : favoriteCheckbox(existing||preset)}
    <p class="form-error" aria-live="polite"></p>`,
    onMount(sheet) {
      const list=sheet.querySelector('[data-food-list]'), submit=sheet.querySelector('button[type=submit]');
      if(preset)list.querySelector('fieldset').foodSnapshot=preset;
      if (showQuality) {
        const details=list.querySelector('.nutrition-details');
        details.open=true;
        requestAnimationFrame(()=>details.scrollIntoView({block:'nearest'}));
      }
      on(sheet,'click','[data-food-amount]',(_,btn)=>{
        const amount = btn.closest('fieldset').querySelector('[name=portions]');
        amount.value=btn.dataset.foodAmount;
        amount.dispatchEvent(new Event('input',{bubbles:true}));
      });
      on(sheet,'change','[name=foodBasis]',(_,control)=>{
        const group=control.closest('fieldset'), unit=control.value, amount=group.querySelector('[name=portions]');
        const basis=unit ? 'per 100 '+unit : 'per serving';
        group.dataset.grams=unit==='g' ? '100' : '';
        group.dataset.ml=unit==='ml' ? '100' : '';
        amount.closest('label').querySelector('span').textContent=unit ? tr('Amount','Menge')+' ('+unit+')' : tr('Servings','Portionen');
        if (!amount.dataset.entered) amount.value=unit ? 100 : 1;
        group.querySelectorAll('[data-nutrient-basis]').forEach(label=>{label.textContent=' '+basis;});
        const sizes=group.querySelector('[data-amount-unit]');
        if(sizes) sizes.hidden=sizes.dataset.amountUnit!==unit;
        updateFoodTotals(sheet);
      });
      sheet.addEventListener('input',({target})=>{
        if(target.name==='portions') target.dataset.entered='true';
        const details=target.closest('.nutrition-details');
        if (details) details.querySelector('summary small').textContent=[...details.querySelectorAll('input')].filter(el=>el.value!=='').length+'/4';
        if((target.matches('input[type=number]') || (chat && target.name==='food')) && target.closest('.diet-food-fields')) updateFoodTotals(sheet);
      });
      sheet.addEventListener('click',event=>{if(event.target.closest('[data-remove-food],[data-extra-food],[data-add-oil],[data-add-sauce]'))setTimeout(()=>updateFoodTotals(sheet));});
      function selectFood(row) {
        const favorite=sheet.querySelector('[data-save-favorite]');
        favorite.closest('label').hidden=false;
        favorite.checked=favorites().some(item=>favoriteKey(item)===favoriteKey(row));
        sheet.querySelector('[data-enter-values]').hidden=true;
        submit.hidden=false;
        replaceContent(list,foodFields(row));
        list.querySelector('fieldset').foodSnapshot=row;
        updateFoodTotals(sheet);
        list.scrollIntoView({block:'nearest'});
      }
      if(scanning) {
        submit.hidden=true;
        if(!mealScan)sheet.querySelector('[data-save-favorite]').closest('label').hidden=true;
      }
      let labelProduct;
      const savedForCode=code=>favorites().findLast(r=>r.gtin===code)||diary().findLast(r=>r.gtin===code);
      const cancelLookup=mountLibrary(sheet,selectFood,()=>key()===accountKey && sheet.isConnected && !sheet.closest('.sheet-backdrop')?.inert,{
        tr,
        saved:code=>{
          const row=savedForCode(code);
          if(!row)return null;
          const size=row.itemAmount || row.packAmount, base=row.mlPerServing || row.gramsPerServing;
          const portions=row.source==='Open Food Facts' && size && base ? size/base : row.portions;
          return {...row,id:undefined,date:undefined,meal:undefined,portions};
        },
        missing(code,name,partial){
          // New product: the barcode goes with the food, and saving it makes the next scan instant.
          const product = {gtin:code,sourceId:'own:'+code,source:'Own entry'};
          selectFood({name,...product,...productAmount(partial)});
          const favorite = sheet.querySelector('[data-save-favorite]');
          if (favorite) favorite.checked = true;
          list.querySelector('.diet-missing-actions')?.remove();
          const action = tr('Scan nutrition label','Etikett scannen');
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
      updateFoodTotals(sheet);
      lifetime.signal.addEventListener('abort',cancelLookup,{once:true});
      if(scanning){
        const valid=()=>key()===accountKey && !lifetime.signal.aborted;
        const more=sheet.querySelector('[data-extra-food]');
        const syncMeal=()=>{
          submit.hidden=more.hidden=!list.querySelector('fieldset');
          updateFoodTotals(sheet);
        };
        const clearResult=kind=>{
          if(kind!=='label')labelProduct=null;
          list.replaceChildren();
          submit.hidden=true;
          sheet.querySelector('.form-error').textContent='';
          if(mealScan)more.hidden=true;
          else {
            sheet.querySelector('[data-save-favorite]').closest('label').hidden=true;
            sheet.querySelector('[data-enter-values]').hidden=false;
          }
        };
        on(sheet,'click','[data-barcode-label]',()=>{
          const group=list.querySelector('fieldset');
          labelProduct={...group.foodSnapshot,name:group.querySelector('[name=food]').value.trim()};
        });
        on(sheet,'click','[data-enter-values]',()=>{
          stopScan();
          cancelLookup();
          selectFood(labelProduct || {});
          list.querySelector('[name=food]').focus();
        });
        if(mealScan){
          on(sheet,'click','[data-remove-food]',(_,btn)=>{btn.closest('fieldset').remove();syncMeal();});
          on(sheet,'click','[data-extra-food]',()=>{
            appendContent(list,foodFields({},true));
            appendContent(list.lastElementChild,favoriteCheckbox());
            syncMeal();
            list.lastElementChild.querySelector('[name=food]').focus();
          });
        }
        const stopScan=mountScanner(sheet,{mode,signal:lifetime.signal,valid,camera:takeFoodPhoto,cancelLookup,clearResult,
          context:note=>sharesFood(accountKey)?aiContext(note):'',
          onScan(kind,result){
            if(kind==='barcode'){
              const digits=normalizeGTIN(result?.digits);
              if(!digits || result.found===false)return tr('Check the digits or try a closer photo.','Prüfe die Nummer oder fotografiere den Code aus der Nähe.');
              const input=sheet.querySelector('[data-food-query]');
              input.value=digits;
              input.dispatchEvent(new Event('input'));
              sheet.querySelector('[data-barcode]')?.click();
              return '';
            }
            if(kind==='label'){
              const gtin=normalizeGTIN(result?.barcode);
              if(gtin && labelProduct && gtin!==labelProduct.gtin)return tr('That label has a different barcode. Check the package.','Anderer Barcode auf dem Etikett. Prüfe die Verpackung.');
              const row=scannedLabel(result,labelProduct);
              if(!row)return tr('Couldn’t read the label. Try a closer photo.','Etikett nicht erkannt. Versuche eine Nahaufnahme.');
              selectFood(row);
              if(labelProduct)sheet.querySelector('[data-save-favorite]').checked=true;
              return tr('Check the values against the label.','Vergleiche die Werte mit dem Etikett.');
            }
            const foods=estimatedItems(result);
            if(!foods.length)return result?.note||tr('No food found. Try a clearer photo.','Kein Essen erkannt. Versuche ein schärferes Foto.');
            replaceContent(list,html``);
            for(const item of foods) aiRow(list,item);
            syncMeal();
            list.scrollIntoView({block:'start'});
            return result.question||result.note||tr('Review your portions before logging.','Prüfe die Portionen vor dem Speichern.');
          }
        });
      }
      if (chat) mountMealChat(sheet, list, accountKey, lifetime.signal);
    },
    actions:[...(existing ? [{label:tr('Remove','Entfernen'),tone:'ghost',onClick:close=>{
      if(accountKey===key() && write(accountKey,diary().filter(row=>row.id!==existing.id))){
        close(true);
        toast('Food removed.',{action:{label:'Undo',onClick:()=>{if(key()===accountKey && !diary().some(r=>r.id===existing.id)){write(accountKey,[...diary(),existing]);renderDiet();}}}});
      }
    }}] : []),{label:multiple?tr('Log meal','Mahlzeit eintragen'):existing?tr('Save food','Speichern'):tr('Log food','Eintragen'),tone:'primary',submit:true,onClick:(close,sheet)=>{
      if(accountKey!==key()){close();return;}
      if((chat || scanning) && sheet.querySelector('button[type=submit]').matches('[disabled],[hidden]'))return;
      const groups=[...sheet.querySelectorAll('fieldset')];
      if(!groups.length){sheet.querySelector('.form-error').textContent='Add a food first.';return;}
      const rows=[], pinned=[];
      for(const group of groups){
        const field=name=>group.querySelector('[name="'+name+'"]');
        if(![...group.querySelectorAll('input')].every(input=>input.reportValidity()))return;
        const name=field('food').value.trim();
        if(!name){field('food').focus();return;}
        const original=group.foodSnapshot || existing || {}, base=Number(group.dataset.grams || group.dataset.ml)||1;
        const row={...original,schemaVersion:2,id:existing?.id || newSessionId(),date,meal,name,portions:field('portions').valueAsNumber/base};
        const changedUnit = Boolean(original.gramsPerServing)!==Boolean(group.dataset.grams)
          || Boolean(original.mlPerServing)!==Boolean(group.dataset.ml);
        delete row.gramsPerServing;
        delete row.mlPerServing;
        if (group.dataset.grams) row.gramsPerServing=base;
        if (group.dataset.ml) row.mlPerServing=base;
        if(changedUnit) for(const key of ['basis','packAmount','itemAmount','servingAmount','drainedAmount']) delete row[key];
        for(const [key] of nutrients)row[key]=field(key).value === '' ? null : field(key).valueAsNumber;
        for(const id of qualityKeys) {
          if (field(id).value === '') delete row[id];
          else row[id]=field(id).valueAsNumber;
        }
        if (row.saltGrams !== qualityAmount(original,'saltGrams')) delete row.sodiumGrams;
        if (!checkQuality(row,group,sheet.querySelector('.form-error'))) return;
        if(row.kcal == null){
          if(chat) {
            const summary=sheet.querySelector('[data-food-total]');
            if(summary.getAttribute('aria-expanded')==='false') summary.click();
            const details=field('kcal').closest('details');
            if(details) details.open=true;
            field('kcal').focus();
          }
          sheet.querySelector('.form-error').textContent=tr('Enter calories.','Kalorien eingeben.');return;
        }
        rows.push(row);
        if ((multiple ? group : sheet).querySelector('[data-save-favorite]')?.checked) pinned.push(row);
      }
      if (!write(accountKey,[...diary().filter(item=>item.id!==existing?.id),...rows])) {
        sheet.querySelector('.form-error').textContent='Could not save this meal on this device. Your entries are still here.';
        return;
      }
      if (pinned.length) {
        const saved = new Map(favorites().map(row => [favoriteKey(row),row]));
        pinned.forEach(row=>saved.set(favoriteKey(row),row));
        if(!write(accountKey+':favorites',[...saved.values()]))toast('Meal logged. The favorites could not be saved.',{tone:'error'});
      }
      close(true);
    }}]});
  lifetime.abort();stopAccount();
  renderDiet();
  return saved===true;
}

const favorites = () => [...new Map(read(key()+':favorites',[]).map(row=>[favoriteKey(row),row])).values()];

function favoriteCheckbox(row,pinned) {
  const checked = row && (pinned?.get(favoriteKey(row)) ?? favorites().some(item=>favoriteKey(item)===favoriteKey(row)));
  return html`<label class="toggle compact food-favorite-toggle"><span>${icons.star} ${tr('Save as favorite','Als Favorit speichern')}</span><input type="checkbox" aria-label="${tr('Save as favorite','Als Favorit speichern')}" data-save-favorite${checked ? html` checked` : ''}></label>`;
}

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
// A browser can show a local notification while this app is running. Keep a
// per-account daily receipt so reopening Today or enabling a second tab is quiet.
export async function setMealReminders(on) {
  const owner = key();
  if (on && 'Notification' in window && Notification.permission === 'default') {
    try { await Notification.requestPermission(); } catch { /* In-app alerts remain available. */ }
  }
  if (owner !== key()) return;
  state.settings.mealReminders = on;
  saveSettings();
  checkMealReminder();
}

function checkTrainingReminder() {
  const owner = key(), date = ymd(), storage = owner + ':training-shown';
  const due = () => account.ready && account.user && key() === owner && date === ymd() && !document.hidden &&
    trainingDue(state) && read(storage,'') !== date;
  if (!due()) return;
  const show = async () => {
    let registration;
    if (globalThis.Notification?.permission === 'granted') {
      try { registration = await navigator.serviceWorker?.getRegistration(); } catch { /* use toast */ }
    }
    if (!due() || !write(storage,date)) return;
    const body = tr('You have a workout scheduled today.','Heute steht ein Training an.');
    if (registration) {
      try { await registration.showNotification('Gym Tracker',{body,tag:'gym-training'}); return; } catch { /* use toast */ }
    }
    if (owner === key()) toast(body,{action:{label:tr('Today','Heute'),onClick:()=>go('today')}});
  };
  if (navigator.locks?.request) void navigator.locks.request(storage,show).catch(()=>{});
  else void show();
}

function checkMealReminder() {
  checkTrainingReminder();
  if (isQuiet(state.settings)) return;
  if (!account.user || !account.ready || !state.settings.mealReminders || document.hidden) return;
  const owner = key(), date = ymd(), storage = owner + ':meal-reminders-shown';
  const show = async () => {
    if (owner !== key() || date !== ymd() || !state.settings.mealReminders || document.hidden || isQuiet(state.settings)) return;
    const meal = dueMealReminder(diary());
    if (!meal) return;
    const receipt = read(storage, null);
    const mealsShown = receipt?.date === date && Array.isArray(receipt.meals) ? receipt.meals : [];
    if (mealsShown.includes(meal)) return;
    if (!write(storage, {date, meals:[...mealsShown, meal]})) return;
    const message = tr('What did you eat for ' + meal.toLowerCase() + '?','Was hast du zum ' + mealName(meal) + ' gegessen?');
    if ('Notification' in window && Notification.permission === 'granted') {
      try {
        const registration = await navigator.serviceWorker?.getRegistration();
        if (owner !== key() || !state.settings.mealReminders || date !== ymd() || isQuiet(state.settings)) return;
        if (registration && dueMealReminder(diary()) === meal) {
          await registration.showNotification('Gym Tracker', {body:message, tag:'gym-meal-' + meal});
          return;
        }
      } catch { /* Show the same message inside the app. */ }
    }
    if (owner === key() && date === ymd() && !isQuiet(state.settings) && state.settings.mealReminders && dueMealReminder(diary()) === meal) {
      toast(message,{action:{label:tr('Open Meals','Mahlzeiten öffnen'), onClick:() => { showDietSection('Overview'); go('diet'); }}});
    }
  };
  if (navigator.locks?.request) void navigator.locks.request(storage, show).catch(() => {});
  else void show();
}

// Only the last write notifies sync. A water-only change leaves nutrition
// targets alone, including a diary that has never set them.
function saveTargets(goals, history, water) {
  const changes = [];
  if (history) changes.push([goalKey()+':history',history]);
  if (water != null) {
    // Stamp existing drinks before changing the target. A later edit must not
    // change how a past day scores, even for an older diary without targets.
    const previous=waterGoal(), today=ymd(), entries=waterEntries();
    if (previous!==water && entries.length) {
      changes.push([waterKey(),entries.map(row=>({...row,target:row.date>=today ? water : row.target ?? previous}))]);
    }
    changes.push([waterKey()+':goal',water]);
  }
  if (goals!=null) changes.push([goalKey(),goals]);
  const restore = [];
  for (const [index,[name,value]] of changes.entries()) {
    const old = readText(name);
    if (!write(name,value,{silent:index<changes.length-1})) {
      restore.forEach(undo=>undo());
      return false;
    }
    restore.unshift(()=>old===null ? remove(name) : writeText(name,old));
  }
  return true;
}

function quickAmount(input) {
  const text=input.value.trim().replace(',','.');
  if (!text && input.name!=='kcal') return null;
  return /^(?:\d+(?:\.\d+)?|\.\d+)$/.test(text) && Number(text)<=10000 ? Number(text) : NaN;
}

function previewMealScore(sheet,date,accountKey) {
  const output=sheet.querySelector('[data-score-preview]');
  sheet.querySelector('.sheet-actions').prepend(output);
  const body=sheet.querySelector('.sheet-body');
  body.addEventListener('focusin',({target})=>{
    if (!target.matches('input')) return;
    requestAnimationFrame(()=>{
      if (target!==document.activeElement) return;
      const {top,bottom}=body.getBoundingClientRect();
      const field=target.closest('label').getBoundingClientRect();
      if (field.bottom>bottom) body.scrollTop+=field.bottom-bottom+4;
      else if (field.top<top) body.scrollTop-=top-field.top+4;
    });
  });
  const fields=sheet.elements;
  const {goals}=dayGoals(date);
  const existing=foodOn(date);
  sheet.addEventListener('input',event=>{
    if (accountKey!==key() || event.target.name==='food') return;
    const draft=Object.fromEntries(foodKeys.map(id=>[id,quickAmount(fields[id])]));
    const rows=existing.filter(item=>item.meal===fields.meal.value);
    const result=mealScore([...rows,draft],goals);
    output.hidden=result.score==null || foodKeys.some(k=>Number.isNaN(draft[k]) || draft[k]!=null && qualityAmount(draft,k)==null);
    output.querySelector('span').textContent=scoreKind(result);
    output.querySelector('b').textContent=output.hidden ? '' : result.score+'/100';
  });
}

async function quickEntry(date) {
  const accountKey = key(), meal = suggestedMeal();
  const fallback = tr('Quick entry','Schnelleintrag');
  const optional = html`inputmode="decimal" placeholder="–" maxlength="10"`;
  await openSheet({
    title:tr('Quick log','Schnelleintrag'),subtitle:dateLabel(date),className:'diary-quick-sheet',navigation:'close',
    onMount:sheet=>previewMealScore(sheet,date,accountKey),
    body:html`<div class="diary-quick-fields">
      <label class="field quick-meal"><span>${tr('Meal','Mahlzeit')}</span>
        <select class="input" name="meal">${meals.map(item=>html`<option value="${item}"${item===meal ? html` selected` : ''}>${mealName(item)}</option>`)}</select>${icons.down}
      </label>
      ${field('kcal',tr('Energy (kcal)','Energie (kcal)'),'',html`inputmode="decimal" maxlength="10" required autofocus placeholder="0"`)}
      ${field('food',tr('Food name (optional)','Name (optional)'),'',html`maxlength="100" placeholder="${fallback}"`)}
      <details><summary>${tr('Macros & food quality','Makros und Nährwertqualität')}</summary>
        <div class="diary-macro-fields">${nutrients.slice(1).map(([id,label])=>field(id,html`${macroLabel(label)} (g)`,'',optional))}</div>
        ${qualityFields({},tr('per serving','pro Portion'),true)}
        <div class="score-preview" data-score-preview hidden aria-live="polite"><span></span><b></b></div>
      </details>
      <p class="muted small">${tr('Enter totals for the portion you ate.','Gib die Werte für die gegessene Portion ein.')}</p>
      <p class="form-error" role="alert"></p>
    </div>`,
    actions:[{label:tr('Log food','Eintragen'),submit:true,tone:'primary',
      onClick(close,sheet) {
        if (accountKey !== key()) return close();
        const form=sheet.elements, error=sheet.querySelector('.form-error');
        const row={schemaVersion:2,id:newSessionId(),date,meal:form.meal.value,
          name:form.food.value.trim() || fallback,portions:1};
        for (const id of foodKeys) {
          const input=form[id], value=quickAmount(input);
          if (Number.isNaN(value)) {
            if (input.closest('details')) input.closest('details').open=true;
            error.textContent=tr('Enter a number from 0 to 10000.','Gib eine Zahl zwischen 0 und 10000 ein.');
            input.focus();
            return;
          }
          if (value != null || macroKeys.includes(id)) row[id]=value;
        }
        if (!checkQuality(row,sheet,error)) return;
        if (!write(accountKey,[...diary(),row])) {
          error.textContent=tr('Could not save food. Please retry.','Eintrag nicht gespeichert. Bitte erneut versuchen.');
          return;
        }
        close(true);
        renderDiet();
        toast(mealName(row.meal)+' · '+kcalText(row.kcal)+' kcal',{action:{label:tr('Undo','Rückgängig'),onClick() {
          if (accountKey===key() && write(accountKey,diary().filter(item=>item.id!==row.id))) renderDiet();
        }}});
      }}]
  });
}

export function initDiet() {
  setInterval(checkMealReminder, 60000);
  document.addEventListener('visibilitychange', checkMealReminder);
  listen('gym:account', checkMealReminder);
  const page=$('page-diet');
  on(page,'click','[data-quick-entry]',()=>quickEntry(selected || ymd()));
  on(page,'click','[data-add-food]',()=>chooseFoodMethod());
  on(page,'click','[data-meal-score]',(_,btn)=>showMealScore(btn,btn.closest('[data-meal]').dataset.meal,selected || ymd()));
  on(page,'click','[data-show-foods]',()=>{ totalsOnly = !totalsOnly; renderDiet(); });
  on(page,'click','[data-diet-tab]',(_,tab)=>switchSectionTab(tab,()=>{
    section=tab.dataset.dietTab;renderDiet();
  }));
  initDailyGoals(page,{
    day:()=>selected || ymd(),refresh:renderDiet,
    saveTarget:target=>saveTargets(null,null,target),
  });
  // An open checklist follows the local date, including after the app wakes.
  let lastDay=ymd();
  const rollDay=()=>{
    if (lastDay===ymd()) return;
    lastDay=ymd();
    if (page.classList.contains('active') && section==='Checklist' && !selected) {
      resetGoalRange();
      renderDiet();
    }
  };
  document.addEventListener('visibilitychange',rollDay);
  setInterval(rollDay,30000);
  on(page,'click','[data-diet-goals], [data-carb-cycle]',(_,button)=>editDietGoals(button.hasAttribute('data-carb-cycle')));
  listen('gym:account',()=>{if(page.classList.contains('active'))renderDiet();});
  listen('gym:food-restored', ({ detail }) => { if (account.user?.id === detail.uid && page.classList.contains('active')) renderDiet(); });
  on(page, 'click', '[data-import-device-meals]', async () => {
    const uid = account.user?.id;
    const confirmed = await openSheet({
      title: 'Bring over meals saved on this device?',
      body: html`<p class="sheet-text">Meals and favorites you saved before sign-in will be added to this account. Recent meals follow your profile’s sharing settings.</p>`,
      actions: [{ label: 'Add to my account', value: true, tone: 'primary' }, { label: 'Cancel' }],
    });
    if (confirmed && account.ready && account.user?.id === uid && hasDeferredGuestFood(uid) && setGuestFoodDecision(uid, true)) {
      renderDiet();
      void retryFoodBackup();
    }
  });
  window.addEventListener('storage', ({ key }) => {
    const changed = previewStorageEventKey(key);
    if (changed?.startsWith('dietDiary:') && changed.split(':')[1] === account.user?.id && page.classList.contains('active')) renderDiet();
  });
  on(page,'click','[data-edit-food]',(_,btn)=>{
    const row=diary().find(item=>item.id===btn.dataset.editFood);
    if(row)editFood(row.meal,row);
  });
  on(page,'click','[data-diet-action]',async (_,btn)=>{
    let action=btn.dataset.dietAction;
    const meal=btn.closest('[data-meal]')?.dataset.meal,date=selected || ymd(), accountKey=key();
    if(action==='prev'||action==='next'||action==='date'){
      let next;
      if(action==='date'){
        const logged = foodDays();
        waterEntries().forEach(entry=>logged.add(entry.date));
        checklist().forEach(item=>item.days.forEach(day=>logged.add(day)));
        next = await pickDiaryDate(date,logged);
        if(!next || next===date || accountKey!==key())return;
      } else next=ymd(addDays(parseYmd(date),action==='prev'?-1:1));
      if (section==='Checklist' && next>ymd()) return;
      selected=next===ymd() ? null : next;
      resetGoalRange();
      totalsOnly=false;
      renderDiet();
      animateViewArrival($('page-diet').querySelector('.diet-day'));
      return;
    }
    if(action==='options'){
      action=await actionSheet(btn,mealName(meal),[
        earlierMeal(meal,date) && {key:'repeat',label:repeatLabel(),icon:icons.copy},
        {key:'recipe',label:tr('Save as recipe','Als Rezept speichern'),icon:icons.label},
      ],dateLabel(date));
      if(!action || accountKey!==key())return;
    }
    if(action==='recipe'){await saveRecipe(meal,date);return;}
    if(action==='add'){await chooseFoodMethod(meal);return;}
    if(action!=='repeat')return;
    const past = new Map();
    for (const row of diary()) {
      if (row.meal!==meal || row.date>=date) continue;
      if (!past.has(row.date)) past.set(row.date,[]);
      past.get(row.date).push(row);
    }
    const formatter = new Intl.DateTimeFormat(tr('en-GB','de-AT'),{dateStyle:'medium'});
    const from=await openSheet({title:repeatLabel(),subtitle:mealName(meal)+' · '+dateLabel(date),className:'diary-repeat',
      body:html`${[...past.keys()].sort().reverse().map(day=>html`<button type="button" class="row row-btn" data-from="${day}">
        <span class="row-main"><b>${formatter.format(parseYmd(day))}</b><small>${past.get(day).map(row=>row.name).join(', ')}</small></span>
        <span class="meal-row-kcal">${nutrientTotal(past.get(day),'kcal').text}<small>kcal</small></span></button>`)}`,
      onMount(sheet,close){on(sheet,'click','[data-from]',(_,btn)=>close(btn.dataset.from));},
      actions:[{label:tr('Cancel','Abbrechen')}]});
    if (!past.has(from) || accountKey !== key()) return;
    const copies = past.get(from).map(row=>({...row,id:newSessionId(),date}));
    if (!write(accountKey,[...diary(),...copies])) return;
    const ids = new Set(copies.map(row=>row.id));
    toast(mealName(meal) + tr(' repeated.',' wiederholt.'), {action:{label:tr('Undo','Rückgängig'),onClick(){
      if (accountKey !== key()) return;
      if (write(accountKey,diary().filter(row=>!ids.has(row.id)))) refresh('diet');
    }}});
    renderDiet();
  });
}

export function bindFoodBackup(page){
  listen('gym:food-backup-status', ({ detail }) => {
    const label = page.querySelector('[data-diary-backup]');
    if (account.user?.id === detail.uid && label) render(label, dietBackupText());
  });
  on(page, 'click', '[data-retry-diary]', retryFoodBackup);
  on(page,'change','[data-diet-import]',async (_,input)=>{
    const accountKey=key(), file=input.files[0];input.value='';if(!file)return;
    try {
      if(file.size>10000000)throw Error('Backup is too large.');
      const contents=await file.text();
      const data=/\.csv$/i.test(file.name)
        ? {version:2,owner:accountKey,entries:readDiaryCSV(contents,accountKey),recipes:[],goals:{}}
        : JSON.parse(contents);
      if(data.version!==2 || (data.owner!==accountKey && data.owner!=='dietDiary:guest') || key()!==accountKey)throw Error('Choose a backup from this account or from your guest diary.');
      validateDiary(data.entries);validateDiary(data.favorites || []);
      if(!Array.isArray(data.recipes) || !data.goals || typeof data.goals!=='object')throw Error('Invalid food backup.');
      for(const r of data.recipes){
        validateDiary(r.ingredients);
        if(typeof r.id!=='string'||typeof r.name!=='string'||r.name.length>100||!Number.isFinite(r.servings)||r.servings<=0||
            (r.yieldGrams!==null && (!Number.isFinite(r.yieldGrams)||r.yieldGrams<=0)))throw Error('Invalid recipe.');
        r.food=recipeFood(r.name,r.ingredients,r.yieldGrams,r.servings);
      }
      validateGoalBackup(data.goals,data.goalHistory);
      if(data.water!==undefined && (!Array.isArray(data.water)||data.water.some(r=>!r||typeof r.id!=='string'||!validDay(r.date)||
          !validWaterAmount(r.ml)||(r.target!==undefined&&!validWaterAmount(r.target)))))throw Error('Invalid water entries.');
      if(data.waterGoal!==undefined && !validWaterAmount(data.waterGoal))throw Error('Invalid water goal.');
      if(data.checklist!==undefined && (!Array.isArray(data.checklist)||data.checklist.some(item=>!item||typeof item.id!=='string'||
          typeof item.label!=='string'||!item.label.trim()||item.label.length>100||!Array.isArray(item.days)||
          item.days.some(day=>!validDay(day))||(item.startedOn!==undefined&&!validDay(item.startedOn)))))throw Error('Invalid checklist.');
      const merge=(existing,incoming)=>[...new Map([...incoming,...existing].map(r=>[r.id,r])).values()];
      if(!write(accountKey+':favorites',merge(favorites(),data.favorites || []))||!write(accountKey,merge(diary(),data.entries))||!write(accountKey+':recipes',merge(recipes(),data.recipes)))throw Error('Storage full. Free space and retry.');
      // Restore dated goals together. Never change an existing timeline or re-enable cleared targets.
      if (read(goalKey(),null) === null && read(goalKey()+':history',null) === null &&
          (Object.keys(data.goals).length || Object.keys(data.goalHistory || {}).length)) {
        if (!saveTargets(data.goals,data.goalHistory)) throw Error('Could not save goals.');
      }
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
      const json=action==='json', data=json?JSON.stringify({version:2,owner:key(),entries:diary(),checklist:checklist(),water:waterEntries(),waterGoal:waterGoal(),recipes:recipes(),favorites:favorites(),goals:read(goalKey(),{}),goalHistory:read(goalKey()+':history',{})}):diaryCSV(diary(),key());
      const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:json?'application/json':'text/csv'}));
      a.download='food-diary-'+date+'.'+action;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);return;
    }
  });
}

async function editDietGoals(cycle) {
  const ownerKey=key(), goals=read(goalKey(),{});
  await openSheet({title:cycle ? tr('Carb cycling','Carb Cycling') : tr('Nutrition targets','Nährwertziele'),subtitle:tr('Changes apply from today.','Änderungen gelten ab heute.'),className:'diary-goal-sheet',navigation:'close',
    onMount: mountCarbPreview,
    body:html`${cycle ? '' : html`<p class="muted small">${tr('Leave a field blank to skip that nutrient.','Lass nicht benötigte Nährwertfelder leer.')}</p>`}
    <div class="diet-goals">${cycle ? '' : html`${nutrients.map(([id,label,unit])=>field(id,html`<span class="goal-field-title">${nutrientIcons[id]}${nutrientName(label)} (${unit})</span>`,goals[id]??'',html`type="number" step="any" min="0" max="10000" placeholder="Optional" inputmode="numeric"`))}
    ${field('water',tr('Water (ml)','Wasser (ml)'),waterGoal(),html`type="number" step="1" min="1" max="10000" required inputmode="numeric"`)}
    <h2>${tr('Carb cycling','Carb Cycling')}</h2>`}
    <p class="muted small">${tr('Scheduled or logged workouts count as training. Leave blank for the daily target.','Geplantes oder erfasstes Training zählt. Leer lassen für das Tagesziel.')}</p>
    ${field('trainingCarbs','Training (g)',goals.trainingCarbs??'',html`type="number" min="0" max="10000" inputmode="numeric"`)}
    ${field('restCarbs',tr('Rest day (g)','Ruhetag (g)'),goals.restCarbs??'',html`type="number" min="0" max="10000" inputmode="numeric"`)}
    ${cycle ? html`${field('carbs',tr('Daily fallback (g)','Tagesziel (g)'),goals.carbs??'',html`type="number" step="any" min="0" max="10000" inputmode="decimal"`)}` : ''}
    <button type="button" class="link-btn" data-clear-cycle>${tr('Use daily target every day','Jeden Tag das Tagesziel nutzen')}</button>
    <details class="cycle-preview" ${cycle ? html`open` : ''}><summary>${tr('Next 7 days','Nächste 7 Tage')}</summary>
      <div class="cycle-week" data-cycle-week></div>
    </details></div><p class="form-error" role="alert"></p>`,
    actions:[{label:tr('Save goals','Ziele speichern'),tone:'primary',submit:true,onClick:(close,sheet)=>{
      if(key()!==ownerKey)return close();
      // Blank or zero nutrition fields clear the goal. Water needs a positive whole number.
      const number=input=>input.value.trim()==='' ? 0 : Number(input.value.replace(',','.'));
      const bad=[...sheet.querySelectorAll('.diet-goals input')].find(input=>{const n=number(input);return !input.validity.valid || !Number.isFinite(n) || n<0 || n>10000;});
      if(bad){
        sheet.querySelector('.form-error').textContent=bad.name==='water'
          ? tr('Enter 1 to 10000 ml.','Gib 1 bis 10000 ml ein.')
          : tr('Enter a value between 0 and 10000.','Gib einen Wert zwischen 0 und 10000 ein.');
        bad.focus();return;
      }
      const water=cycle ? undefined : number(sheet.querySelector('[name="water"]'));
      const updated={...read(goalKey(),{})};
      for(const id of goalKeys){
        const input=sheet.querySelector('[name="'+id+'"]');
        if (!input) continue;
        const value=number(input);
        if(value>0)updated[id]=value;
        else delete updated[id];
      }
      // Days before today keep the goal they had; the new one applies from today.
      const history=recordGoalChange(read(goalKey()+':history',null), read(goalKey(),{}) || {}, updated, ymd());
      if(saveTargets(updated,history,water))close();
      else sheet.querySelector('.form-error').textContent=tr('Could not save goals. Try again.','Ziele nicht gespeichert. Bitte erneut versuchen.');
    }}]});
  renderDiet();
}
