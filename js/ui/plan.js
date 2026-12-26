import { focusPanel } from './setup-focus.js';
import { loggingHint, withLoggingSides } from '../domain/exercise-logging.js';
import { exactEntry, canAddExercise, configureLibraryExercise, chooseMovementVersion, chooseAttachment, chooseGrip, completeGrip, defaultExerciseSetup, libraryMatches, libraryNeedsChoice, libraryRowDetail, popularExerciseEntries, recentExerciseEntries } from './exercise-picker.js';
import { exerciseGuideButton, openExerciseGuide } from './exercise-guide.js';
import { guideCatalogEntry } from '../domain/exercise-guide-data.js';
import { acceptsGuideAttachment, searchExerciseGuide } from '../domain/exercise-guide-search.js';
import { movementFor, movementVersions, equipmentLabel, changeMovement } from '../domain/movement-groups.js';
import { ATTACHMENTS, attachmentArms, needsNewAttachment, attachmentFor, attachmentLabel, positionTitle, needsGrip, needsSetup, setupPositions, setupAttachments, gripFor, gripLabel } from '../domain/attachments.js';
import { streakBadge } from './streak.js';
import { dayUnset, setRestDay, missingAttachments, paintPlanDot, initPlanAttention } from './plan-attention.js';
import { measurement, targetValue, withUnit } from '../domain/measurement.js';
import { exerciseFamily, sideLabel, changeExerciseVariant, variantAlreadyIn } from '../domain/exercise-families.js';
import { exerciseDisplayName, exerciseId, sameExercise, workoutExerciseTitle } from '../domain/exercises.js';
// Plan: weekly schedule, routine library and the routine editor.
import { sharedRoutinesPanel, loadSharing } from './sharing.js';
import { $, html, raw, render, replaceContent, on, toast, busyAttr } from '../core/dom.js';
import { DOW, fmtClock, mondayIndex, addDays, parseYmd, MONTHS_SHORT, ymd } from '../core/dates.js';
import { animateViewArrival, go, pushLayer, switchSectionTab } from '../core/router.js';
import { listen, read, write } from '../core/store.js';
import { state, savePlan, saveSettings, createWorkout, deleteWorkout, planTombstones, setPlanTombstones, restImage } from '../state.js';
import { editRestSound } from './rest-sound-editor.js';
import { restSound } from '../domain/rest-sounds.js';
import { editRestDay } from './rest-day-editor.js';
import { capitalizedWorkoutName, sanitizeWorkout, workoutBadge, displaySets, workoutSummary, renameInSchedule, MAX_SETS, DEFAULT_TARGET, copyName, moveWorkout, progressionHint, supersetLinks, weeklyMuscleSets } from '../domain/plan.js';
import { baseLift, comparableRows } from '../domain/set-setup.js';
import { catalogueRegionLabels, CATALOG, GROUP_FILTERS, EQUIPMENT_FILTERS } from '../domain/catalog.js';
import { account } from '../cloud/sync.js';
import { PROGRESSION_INCREMENTS, trainingIncrease } from '../domain/settings.js';
import { plateFields, readPlateFields } from './plate-picker.js';
import { cleanMachineLoads, cleanLoadEquipment } from '../domain/load-equipment.js';
import { exerciseLoad } from '../domain/exercise-loads.js';
import { isSelectableGuideExercise } from '../domain/exercise-guide-data.js';
import { confirmDialog, promptDialog, openSheet } from './sheet.js';
import { rotationOn, saveRotation } from './rotation.js';
import { MAX_ROTATION } from '../domain/rotation.js';
import { weekPlanOn, saveWeekPlan } from './week-plan.js';
import { freestyleOn, pickWeekDay, copyLastWeek, weekPicks, lastWeekPicks, weekSchedule, weekKey, renameInWeekPlan, MAX_WEEKS_AHEAD } from '../domain/week-plan.js';
import { renameRunningWorkout } from './session.js';
import { icons, navIcons } from './icons.js';
import { choiceField, chooseOption, formChoice } from './choice.js';

let planPane = 'workouts';
let editing = null; // routine name open in the editor
let editorCopy = null; // what the editor last showed, to offer it back if the routine is deleted elsewhere
let closeEditorLayer = null;
let exerciseEditor = null;
const libraryPageSize = 24;
let libraryLimit = libraryPageSize;
let libraryRows = new Map();
let query = '';
let group = 'All';
let equipment = 'All equipment';
const REST_OPTIONS = [0, 30, 45, 60, 75, 90, 120, 150, 180, 240, 300];


// Working sets per muscle group for one week of the schedule; groups at 0 are named.
function muscleSetsCard() {
  if (!DOW.some((_, i) => state.schedule[i] && state.workouts[state.schedule[i]]?.length)) return '';
  const counts = weeklyMuscleSets(state.workouts, state.schedule);
  const trained = counts.filter(c => c.sets > 0), missing = counts.filter(c => !c.sets);
  return html`<section class="card plan-muscles" data-key="muscle-sets" aria-labelledby="muscleSetsTitle">
    <h3 id="muscleSetsTitle">Weekly sets per muscle</h3>
    <ul class="muscle-sets">${trained.map(c => html`<li><span>${c.muscle}</span><b>${c.sets}</b></li>`)}</ul>
    ${missing.length ? html`<p class="muscle-sets-warn"><span class="attn-pop" aria-hidden="true">!</span><span>No sets: ${missing.map(c => c.muscle).join(', ')}</span></p>` : ''}
  </section>`;
}

// Rotation: the order is editable in one place. The dates below are projected.
function rotationCard() {
  const cycle = state.settings.rotation?.cycle || [];
  return html`<section class="card plan-rotation schedule-rotation" data-key="rotation" aria-labelledby="scheduleRotationTitle">
    <div><h3 id="scheduleRotationTitle">Workout order</h3><button type="button" class="btn btn-soft btn-sm" data-edit-rotation>${icons.edit} Edit order</button></div>
    <ol class="rotation-steps">${cycle.map((name, i) => html`<li class="${name && state.workouts[name] ? '' : 'rest'}"><span>${i + 1}</span>${name && state.workouts[name] ? name : 'Rest'}</li>`)}</ol>
    <p class="muted">Upcoming dates shift as you log workouts.</p></section>`;
}

const planMode = () => (freestyleOn(state.settings.weekPlan) ? 'freestyle' : weekPlanOn() && !state.settings.weekPlan.repeats ? 'this-week' : rotationOn() ? 'rotation' : 'week');
const SCHEDULE_TYPES = [
  {value:'week', label:'Repeat weekly', description:'Repeat the same days with optional one-off changes.'},
  {value:'this-week', label:'Plan by week', description:'Pick workouts separately each week.'},
  {value:'rotation', label:'Rotation', description:'Follow an order that advances as you log.'},
  {value:'freestyle', label:'Freestyle', description:'Pick a workout on Today whenever you train.'},
];
// Which week the By week view shows: 0 = this week, 1 = next week, ...
let weekOffset = 0;
const viewDate = () => addDays(new Date(), 7 * weekOffset);
const weekTitle = () => (weekOffset === 0 ? 'This week' : weekOffset === 1 ? 'Next week' : `In ${weekOffset} weeks`);
const shortDate = d => `${d.getDate()} ${MONTHS_SHORT[d.getMonth()]}`;

const setupKey = () => 'scheduleSetupLater:' + (account.user?.id || 'guest');
const starterNames = ['Leg Press', 'Chest Press Machine', 'Machine Low Row'];

function scheduleEmpty() {
  const plan = state.settings.weekPlan;
  return !rotationOn() && !Object.values(state.schedule).some(name => name && Object.hasOwn(state.workouts,name))
    && !Object.entries(plan?.on ? plan.weeks : {}).some(([date, days]) => date >= weekKey() &&
      Object.values(days).some(name => name && Object.hasOwn(state.workouts,name)));
}

function scheduleSetupCard() {
  if (planMode() === 'freestyle' || !scheduleEmpty()) return '';
  return html`<button type="button" class="link-btn" data-schedule-setup>${read(setupKey(),false) ? 'Set up schedule' : 'Quick setup'}</button>`;
}

function scheduleWeek() {
  const mode = planMode();
  const dated = mode === 'this-week', rotating = mode === 'rotation';
  const now = new Date(), when = viewDate();
  const start = rotating ? now : parseYmd(weekKey(when));
  const plan = state.settings.weekPlan;
  const picks = plan?.on ? weekPicks(plan, when) : {};
  const slots = plan?.on ? weekSchedule(plan, state.workouts, when) : state.schedule;
  const previous = dated ? lastWeekPicks(plan, when) : {};
  const canCopy = Object.keys(previous).some(i => !Object.hasOwn(picks, i) && (previous[i] === null || state.workouts[previous[i]]));
  const type = SCHEDULE_TYPES.find(item => item.value === mode);
  const typeControl = html`<button type="button" class="input schedule-type" data-schedule-type aria-haspopup="dialog" aria-label="Schedule type: ${type.label}">
    ${navIcons.calendar}<span><small>Schedule type</small><strong>${type.label}</strong></span>${icons.chevron}</button>`;
  if (mode === 'freestyle') return html`<section class="schedule-week" data-key="week" aria-label="Schedule">
    ${typeControl}
    <div class="card freestyle-schedule"><p>Choose your workout when you’re ready to train.</p>
      <button type="button" class="btn btn-soft" data-freestyle-today>Go to Today</button></div>
  </section>`;
  const dateLabel = html`<div class="schedule-week-date" aria-live="polite">
    <h2 id="scheduleWeekTitle">${rotating ? 'Next 7 days' : weekTitle()}</h2>
    <p>${shortDate(start)} – ${shortDate(addDays(start, 6))}</p>
  </div>`;
  const weekAction = weekOffset && !dated
    ? html`<button type="button" class="link-btn" data-current-week>${navIcons.calendar}This week</button>`
    : html`<button type="button" class="link-btn" data-edit-week>${icons.edit}${dated ? 'Edit week' : 'Edit weekly plan'}</button>`;
  return html`<section class="schedule-week" data-key="week" aria-labelledby="scheduleWeekTitle">
    ${typeControl}
    ${!rotating ? html`<div class="schedule-week-tools" aria-label="Browse weeks">
      <button type="button" class="icon-btn" data-week-step="-1" aria-label="Previous week"${weekOffset <= 0 ? raw(' disabled') : ''}>${icons.back}</button>
      ${dateLabel}
      <button type="button" class="icon-btn" data-week-step="1" aria-label="Next week"${weekOffset >= MAX_WEEKS_AHEAD ? raw(' disabled') : ''}>${icons.chevron}</button>
    </div>` : ''}
    <header class="schedule-week-header">
      ${rotating ? dateLabel : weekAction}
    </header>
    ${canCopy ? html`<button type="button" class="link-btn" data-copy-last-week>${icons.copy}Copy previous week</button>` : ''}
    ${rotating ? rotationCard() : ''}
    <ol class="plan-week schedule-days">
      ${DOW.map((_, offset) => {
        const date = addDays(start, offset), i = mondayIndex(date.getDay()), day = DOW[i];
        const name = Object.hasOwn(state.workouts, slots[i]) ? slots[i] : null;
        const exception = mode === 'week' && Object.hasOwn(picks,i);
        const unset = dated ? !name && picks[i] !== null : !rotating && !plan?.on && dayUnset(i);
        const today = ymd(date) === ymd(now);
        const label = name || (unset ? 'Nothing planned' : 'Rest day');
        const body = html`<span class="schedule-day-date"><span>${today ? 'Today' : day.slice(0, 3)}</span><b>${date.getDate()}</b></span>
          <span class="schedule-day-copy"><strong>${label}</strong>
            ${exception || name ? html`<small>${exception ? 'One-off' : workoutSummary(state.workouts[name])}</small>` : ''}</span>`;
        return html`<li data-key="wd-${i}" class="schedule-day${today ? ' is-today' : ''}${name ? '' : ' is-open'}">
          ${rotating ? html`<div class="schedule-day-row" aria-current="${today ? 'date' : 'false'}">${body}</div>`
            : html`<button type="button" class="schedule-day-row" data-day="${i}"
                aria-haspopup="dialog" aria-current="${today ? 'date' : 'false'}" aria-label="${unset ? 'Plan' : 'Edit'} ${day} ${shortDate(date)}: ${label}${exception ? ', one-off' : ''}">
                ${body}<span class="schedule-day-arrow" aria-hidden="true">${unset ? icons.plus : icons.chevron}</span></button>`}
        </li>`;
      })}
    </ol>
  </section>`;
}


function scheduleSnapshot() {
  return {
    schedule: {...state.schedule},
    plan: structuredClone(state.settings.weekPlan ?? null),
    rests: DOW.map((_, i) => !state.schedule[i] && !dayUnset(i)),
  };
}

function scheduleUpdate(changes, when, recurring, {keepExceptions = false} = {}) {
  const plan = state.settings.weekPlan;
  if (!recurring) {
    const next = plan?.on ? plan : {...plan, on:true, repeats:true, fixed:{...state.schedule}};
    const updated = Object.entries(changes).reduce((result,[day,name]) => pickWeekDay(result,+day,name,when),next);
    saveWeekPlan(updated,{deliberateRemoval:true});
  } else if (plan?.on) {
    const picks = weekPicks(plan,when);
    const exceptions = {...plan.exceptions};
    if (!keepExceptions) {
      for (const day of Object.keys(changes)) delete picks[day];
      if (Object.keys(picks).length) exceptions[weekKey(when)] = picks;
      else delete exceptions[weekKey(when)];
    }
    saveWeekPlan({...plan, fixed:{...plan.fixed,...changes}, exceptions},{deliberateRemoval:true});
  } else {
    for (const [day,name] of Object.entries(changes)) setRestDay(+day,!name);
    state.schedule = {...state.schedule,...changes};
    savePlan({deliberateRemoval:true});
  }
  renderPlan();
  paintPlanDot();
}

const scheduleDayName = name => name || 'Rest day';
const scheduleDayTitle = (i, when) => DOW[i] + ' ' + shortDate(addDays(parseYmd(weekKey(when)),i));
const scheduleScope = (i,j) => html`<fieldset class="schedule-scope"><legend>Apply to</legend>
  <label class="check-row"><input type="radio" name="scope" value="once" checked> This week only</label>
  <label class="check-row"><input type="radio" name="scope" value="repeat"> Every ${DOW[i]} and ${DOW[j]}</label></fieldset>`;

async function editScheduledDay(trigger, i) {
  const mode = planMode(), owner = account.user?.id, when = viewDate();
  const before = scheduleSnapshot(), original = JSON.stringify(before);
  const stillCurrent = () => account.user?.id === owner && planMode() === mode
    && weekKey(viewDate()) === weekKey(when) && JSON.stringify(scheduleSnapshot()) === original;
  const slots = before.plan?.on ? weekSchedule(before.plan,state.workouts,when) : before.schedule;
  const overrides = before.plan?.on && before.plan.repeats ? weekPicks(before.plan,when) : {};
  const days = skip => DOW.flatMap((_, n) => n === skip ? [] : [{
    value:n, label:scheduleDayTitle(n,when), description:scheduleDayName(slots[n]),
  }]);
  const names = Object.keys(state.workouts);
  const canRepeat = mode === 'week' && !weekOffset;
  const isRest = mode === 'this-week' ? weekPicks(before.plan,when)[i] === null : !slots[i] && (before.plan?.on || !dayUnset(i));
  let selected = slots[i] || (isRest ? '' : null);
  const workoutLabel = () => selected === null ? 'Choose a workout or rest' : scheduleDayName(selected);
  const workoutDetail = () => selected ? workoutSummary(state.workouts[selected]) : '';
  const result = await openSheet({
    title:scheduleDayTitle(i,when), className:'schedule-day-sheet', settleHistory:true, navigation:'close',
    body:html`<span class="field-label">Workout</span>
      <button type="button" class="input choice-trigger schedule-workout-trigger" data-schedule-pick
        aria-haspopup="dialog" aria-expanded="false" aria-label="Workout: ${workoutLabel()}">
        <span><b data-schedule-workout>${workoutLabel()}</b>
          <small data-schedule-detail${selected ? '' : raw(' hidden')}>${workoutDetail()}</small></span>
        <span class="choice-chevron" aria-hidden="true">${icons.chevron}</span>
      </button>
      ${canRepeat ? html`<label class="toggle schedule-repeat">
        <span><b>Repeat weekly</b><small data-schedule-repeat-label>This week only</small></span>
        <input type="checkbox" role="switch" name="repeat" aria-label="Repeat every ${DOW[i]}">
      </label>` : ''}
      <div class="schedule-extra">
        ${Object.hasOwn(overrides,i) ? html`<button type="button" class="link-btn" data-use-weekly>Use weekly plan (${scheduleDayName(before.plan.fixed[i])})</button>` : ''}
        <button type="button" class="link-btn" data-schedule-swap>Swap with another day</button>
        ${names.length ? '' : html`<button type="button" class="link-btn" data-schedule-new>Create a workout</button>`}
      </div>`,
    actions:[{label:'Save schedule',tone:'primary',submit:true,onClick:(close,sheet)=>{
      const form = new FormData(sheet);
      if (selected === null) {
        sheet.querySelector('.form-status').textContent = 'Choose a workout or rest day.';
        sheet.querySelector('[data-schedule-pick]').focus();
        return;
      }
      close({name:selected || null, scope:form.has('repeat') ? 'repeat' : 'once'});
    }}],
    onMount(sheet,close) {
      const pick = sheet.querySelector('[data-schedule-pick]');
      pick.onclick = async () => {
        const choice = await chooseOption({trigger:pick,title:'Choose workout',layout:'cards',selected,
          options:[...names.map(name=>({value:name,label:name,badge:workoutBadge(name,state.settings),
            description:workoutSummary(state.workouts[name])})),{value:'',label:'Rest day',badge:icons.minus}]});
        if (choice === null || !pick.isConnected) return;
        selected = choice;
        pick.setAttribute('aria-label', 'Workout: ' + workoutLabel());
        pick.querySelector('[data-schedule-workout]').textContent = workoutLabel();
        const detail = pick.querySelector('[data-schedule-detail]');
        detail.textContent = workoutDetail();
        detail.hidden = !selected;
        sheet.querySelector('.form-status').textContent = '';
      };
      const repeat = sheet.elements.namedItem('repeat');
      if (repeat) repeat.onchange = () => {
        sheet.querySelector('[data-schedule-repeat-label]').textContent = repeat.checked ? 'Every ' + DOW[i] : 'This week only';
      };
      sheet.querySelector('[data-schedule-swap]').onclick = () => close('swap');
      const restore = sheet.querySelector('[data-use-weekly]');
      if (restore) restore.onclick = () => close('restore');
      const create = sheet.querySelector('[data-schedule-new]');
      if (create) create.onclick = () => close('create');
    },
  });
  if (!result || !stillCurrent()) return;
  if (result === 'create') { $('page-plan').querySelector('[data-new]')?.click(); return; }
  if (result === 'restore') {
    scheduleUpdate({[i]:before.plan.fixed[i]},when,true);
    offerScheduleUndo(before,owner,'Weekly plan restored.');
    return;
  }
  let j = null, changes, scope;
  if (result === 'swap') {
    j = await chooseOption({trigger,title:'Swap with another day',subtitle:scheduleDayTitle(i,when)+' · '+scheduleDayName(slots[i]),options:days(i)});
    if (j === null || !stillCurrent()) return;
    changes = {[i]:slots[j] ?? null,[j]:slots[i] ?? null};
    scope = await openSheet({
      title:'Review swap', className:'schedule-review-sheet', settleHistory:true,
      body:html`<ul class="schedule-review">${[i,j].map(day=>html`<li><span>${scheduleDayTitle(day,when)}</span><b>${scheduleDayName(changes[day])}</b></li>`)}</ul>
        ${canRepeat && !Object.hasOwn(overrides,i) && !Object.hasOwn(overrides,j) ? scheduleScope(i,j) : ''}`,
      actions:[{label:'Swap ' + DOW[i].slice(0,3) + ' and ' + DOW[j].slice(0,3),tone:'primary',submit:true,onClick:(close,sheet)=>close(new FormData(sheet).get('scope') || 'once')}],
    });
  } else {
    changes = {[i]:result.name};
    scope = result.scope;
  }
  if (!scope) return;
  if (!stillCurrent() || Object.values(changes).some(name=>name && !Object.hasOwn(state.workouts,name))) {
    toast('Schedule changed. Try again.');
    return;
  }
  scheduleUpdate(changes,when,scope === 'repeat');
  offerScheduleUndo(before,owner,j === null ? 'Schedule updated.' : 'Days swapped.');
}

function offerScheduleUndo(before,owner,message) {
  const applied = JSON.stringify(scheduleSnapshot());
  const currentWeek = weekKey();
  toast(message,{placement:'top',action:{label:'Undo',onClick:()=>{
    if (owner !== account.user?.id || JSON.stringify(scheduleSnapshot()) !== applied ||
      weekKey() !== currentWeek) return;
    saveWeekPlan(before.plan,{deliberateRemoval:true});
    if (!before.plan?.on) {
      DOW.forEach((_, day)=>setRestDay(day,before.rests[day]));
      state.schedule = before.schedule;
      savePlan({deliberateRemoval:true});
    }
    renderPlan();
    paintPlanDot();
    toast('Schedule restored.');
  }}});
}

// Edit the recurring template separately from the dates it supplies. A one-off
// stays in place until the user explicitly restores the regular day.
async function editWeek() {
  const mode = planMode(), owner = account.user?.id, when = viewDate();
  if (mode === 'rotation') return;
  const before = scheduleSnapshot();
  const weekly = mode === 'week';
  const base = weekly ? (before.plan?.on ? before.plan.fixed : before.schedule) : weekPicks(before.plan,when);
  const names = Object.keys(state.workouts);
  const choices = names.map((name,index)=>[index,name]);
  const values = DOW.map((_,i) => {
    if (base[i] === null && (!weekly || before.plan?.on || before.rests[i])) return 'rest';
    return names.includes(base[i]) ? String(names.indexOf(base[i])) : '';
  });
  const result = await openSheet({
    title:weekly ? 'Edit weekly plan' : weekTitle(),
    subtitle:weekly ? 'Repeats every week. One-off changes stay in place.' : 'Changes apply to this week only.',
    className:'schedule-batch', settleHistory:true,
    body:html`${DOW.map((day,i) => formChoice(day,'day'+i,[
      ...(!values[i] ? [['','Nothing planned']] : []),...choices,['rest','Rest day'],
    ],values[i]))}`,
    actions:[{label:'Save schedule',tone:'primary',submit:true,onClick:(close,sheet)=>{
      const form = new FormData(sheet);
      const changes = {};
      values.forEach((value,i)=>{
        const next = form.get('day'+i);
        if (next !== value && next) changes[i] = next === 'rest' ? null : names[Number(next)];
      });
      close(changes);
    }}],
  });
  if (!result || !Object.keys(result).length || owner !== account.user?.id) return;
  if (mode !== planMode() || weekKey(viewDate()) !== weekKey(when) ||
      JSON.stringify(before) !== JSON.stringify(scheduleSnapshot()) ||
      Object.values(result).some(name=>name !== null && !Object.hasOwn(state.workouts,name))) {
    toast('Schedule changed. Try again.');
    return;
  }
  scheduleUpdate(result,when,weekly,{keepExceptions:true});
  offerScheduleUndo(before,owner,'Schedule updated.');
}

function deferScheduleSetup() {
  write(setupKey(),true);
  renderPlan();
}

// Confirm the new hardware and its grip together. A cancelled edit must
// never persist a half-configured version or carry a grip to another bar.
async function completePlanSetup(trigger, exercise) {
  if (needsNewAttachment(exercise)) {
    const value = await chooseAttachment(trigger,exercise);
    if (!value || !trigger.isConnected) return false;
    exercise.attachment = value;
    delete exercise.grip;
  }
  return completeGrip(trigger,exercise);
}

async function quickScheduleSetup(event, trigger) {
  if (!scheduleEmpty()) return;
  const owner = account.user?.id, names = Object.keys(state.workouts);
  const when = viewDate();
  const result = await openSheet({
    title:'Quick setup', className:'schedule-review-sheet', settleHistory:true,
    body:html`${names.length ? formChoice('Workout','workout',names.map(name=>[name,name]),names[0])
      : html`<div class="schedule-starter"><b>Full body starter</b><p>${starterNames.join(' · ')}</p></div>`}
      ${formChoice('First training day','day',DOW.map((label,i)=>[i,label]),mondayIndex(when.getDay()))}`,
    actions:[
      {label:'Later',value:'later',tone:'ghost'},
      ...(!names.length ? [{label:'Create a workout',value:'create'}] : []),
      {label:'Save schedule',tone:'primary',submit:true,onClick:(close,sheet)=>{
        const form = new FormData(sheet);
        close({name:form.get('workout'),day:Number(form.get('day'))});
      }},
    ],
  });
  if (!result || owner !== account.user?.id) return;
  if (result === 'later') { deferScheduleSetup(); return; }
  if (result === 'create') { $('page-plan').querySelector('[data-new]')?.click(); return; }
  if (!scheduleEmpty() || !Number.isInteger(result.day) || result.day < 0 || result.day > 6) return;
  let name = result.name;
  if (!name) {
    const entries = starterNames.map(n=>CATALOG.find(entry=>entry.name === n));
    if (entries.some(entry=>!entry)) return;
    const exercises = entries.map(defaultExerciseSetup);
    for (const exercise of exercises) {
      if (!await completeGrip(trigger,exercise) || owner !== account.user?.id || !scheduleEmpty()) return;
    }
    name = Object.hasOwn(state.workouts,'Full body') ? copyName('Full body',state.workouts) : 'Full body';
    createWorkout(name,exercises);
  } else if (!Object.hasOwn(state.workouts,name)) return;
  const repeating = planMode() === 'week' && !weekOffset;
  scheduleUpdate({[result.day]:name}, when, repeating);
  toast('First workout scheduled.');
}

// Default cycle: the workouts in this week's order, then one rest day.
function startingCycle() {
  const seen = [];
  for (let i = 0; i < 7; i++) { const name = state.schedule[i]; if (name && state.workouts[name] && !seen.includes(name)) seen.push(name); }
  if (!seen.length) seen.push(...Object.keys(state.workouts).slice(0, 3));
  return [...seen, null];
}

function activateRotation(rotation) {
  // Rotation writes its rolling seven days into state.schedule. Save the
  // regular weekdays first, including plans that have never had an exception.
  if (planMode() === 'week' && !weekPlanOn()) {
    state.settings.weekPlan = {...state.settings.weekPlan,on:false,repeats:true,fixed:{...state.schedule}};
  }
  weekOffset = 0;
  saveRotation(rotation);
}

async function editRotation() {
  const owner = account.user?.id, mode = planMode();
  const names = Object.keys(state.workouts);
  let cycle = [...(state.settings.rotation?.cycle?.length ? state.settings.rotation.cycle : startingCycle())].map(n => (n && state.workouts[n] ? n : null));
  const body = () => html`<ol class="rotation-edit">${cycle.map((name, i) => html`<li><span class="rotation-num">${i + 1}</span><b class="${name ? '' : 'muted'}">${name || 'Rest'}</b>
      <button type="button" class="icon-btn sm" data-rot-move="${i}" data-dir="-1" aria-label="Move ${name || 'Rest'} up"${i === 0 ? raw(' disabled') : ''}>${icons.up}</button>
      <button type="button" class="icon-btn sm" data-rot-move="${i}" data-dir="1" aria-label="Move ${name || 'Rest'} down"${i === cycle.length - 1 ? raw(' disabled') : ''}>${icons.down}</button>
      <button type="button" class="icon-btn sm" data-rot-remove="${i}" aria-label="Remove step ${i + 1}">${icons.x}</button></li>`)}</ol>
    ${cycle.length ? '' : html`<p class="hint">Add your workouts in the order you do them, with Rest where you take a day off.</p>`}
    <p class="rotation-add-label">Add a step</p>
    <div class="rotation-add">${names.map(n => html`<button type="button" class="chip" data-rot-add="${n}"${cycle.length >= MAX_ROTATION ? raw(' disabled') : ''}>${icons.plus} ${n}</button>`)}<button type="button" class="chip" data-rot-add=""${cycle.length >= MAX_ROTATION ? raw(' disabled') : ''}>${icons.plus} Rest</button></div>`;
  const result = await openSheet({ title: 'Rotation', subtitle: 'Your workouts in order. It repeats when it reaches the end.', className: 'rotation-sheet', body: body(),
    onMount(sheet) {
      const paint = () => render(sheet.querySelector('.sheet-body'), body());
      sheet.addEventListener('click', ({ target }) => {
        const add = target.closest('[data-rot-add]'), move = target.closest('[data-rot-move]'), drop = target.closest('[data-rot-remove]');
        if (add && cycle.length < MAX_ROTATION) cycle.push(add.dataset.rotAdd || null);
        else if (move) { const i = +move.dataset.rotMove, j = i + +move.dataset.dir; if (j >= 0 && j < cycle.length) [cycle[i], cycle[j]] = [cycle[j], cycle[i]]; }
        else if (drop) cycle.splice(+drop.dataset.rotRemove, 1);
        else return;
        paint();
      });
    },
    actions: [{ label: 'Cancel' }, { label: 'Save', tone: 'primary', onClick: close => close(cycle.some(Boolean) ? [...cycle] : null) }] });
  if (!result || owner !== account.user?.id || mode !== planMode() ||
      result.some(name => name && !Object.hasOwn(state.workouts, name))) return false;
  activateRotation({ on: true, cycle: result });
  renderPlan();
  toast('Rotation saved. Your week follows it now.');
  return true;
}

function planPaneBody(pane) {
  if (pane === 'training') return trainingSettings();
  if (pane === 'schedule') return html`${scheduleSetupCard()}
    ${scheduleWeek()}
    ${account.statusTone === 'error' && account.status ? html`<p class="hint" role="status" data-key="schedule-sync-error">${account.status}</p>` : ''}`;
  const names = Object.keys(state.workouts);
  return html`<div class="plan-routines-heading"><h2 class="sr-only" data-key="mine">My workouts</h2>
      <button type="button" class="btn btn-primary btn-block" data-new data-key="new">${icons.plus} New workout</button></div>
    ${names.length ? html`<div class="routine-list plan-workout-list${names.length > 1 ? ' reorderable' : ''}" data-key="routines">${names.map((n, index) => {
      const missing=missingAttachments(n);
      return html`<div class="routine-item" data-key="routine-${n}" data-routine="${n}">${names.length > 1 ? html`<button type="button" class="drag-handle routine-drag" data-drag-workout aria-label="${n}: position ${index + 1}. Drag to reorder or use Alt and arrow up or down." aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown">${icons.grip}</button>` : ''}<button type="button" class="routine" data-edit="${n}">
        <span class="row-main"><span class="routine-title"><b>${n}</b><span class="routine-mark" aria-hidden="true">${workoutBadge(n, state.settings)}</span></span>
          <small>${workoutSummary(state.workouts[n])}</small>
          ${missing.length ? html`<small class="routine-missing">${missing.length} ${missing.length === 1 ? 'attachment needed' : 'attachments needed'}</small>` : ''}</span>
        <span class="routine-days">${DOW.filter((_,i)=>state.schedule[i]===n).map(d=>d.slice(0,3)).join(', ')}</span>
        <span class="chev">${icons.chevron}</span></button>
        </div>`;
    })}</div>` : html`<div class="empty-inline" data-key="no-routines"><p>No workouts yet.</p><p class="muted">Create one like Push, Pull, Legs, Upper or Lower.</p></div>`}
    ${muscleSetsCard()}
    <section class="plan-rest" data-key="rest-controls" aria-label="Rest">
      <button type="button" class="routine rest-day-routine" data-edit-rest-day data-key="rest-day"><img src="${restImage()}" alt=""><span class="row-main"><b>Rest day</b></span><span class="chev">${icons.image}</span></button>
      <button type="button" class="routine rest-alert-option" data-edit-rest-sound data-key="rest-sound"><span class="row-main"><b>Rest alert</b></span><small class="rest-alert-name">${restSound(state.settings.restSound).name}</small><span class="chev">${icons.chevron}</span></button>
    </section>
    <section class="shared-workouts-section" aria-label="Shared workouts" data-key="shared-workouts">
      <h2 class="section-title">Shared workouts</h2>
      ${sharedRoutinesPanel()}
    </section>`;
}

function weekView() {
  return html`
    <header class="top" data-view="week"><h1>${navIcons.plan}<span>Plan</span></h1>
      <div class="top-actions">${streakBadge()}<button type="button" class="icon-btn" data-open-settings aria-label="Settings">${icons.settings}</button></div></header>
    <div class="section-tabs app-section-tabs plan-section-tabs" role="tablist" data-section-tabs="plan" aria-label="Plan sections" data-key="plan-tabs">
      ${[['workouts','My workouts',icons.dumbbell],['schedule','Schedule',navIcons.calendar],['training','Training',icons.bolt]].map(([id,label,icon])=>html`<button type="button" role="tab" id="plan-tab-${id}" data-key="plan-tab-${id}"
        data-plan-pane="${id}" aria-controls="plan-pane-${id}" aria-selected="${planPane === id ? 'true' : 'false'}" tabindex="${planPane === id ? 0 : -1}">${icon}<span>${label}</span></button>`)}
    </div>
    ${['schedule','workouts','training'].map(pane => html`<section class="plan-pane" id="plan-pane-${pane}" role="tabpanel"
      aria-labelledby="plan-tab-${pane}" data-key="${pane}-pane"${planPane === pane ? '': raw(' hidden')}>
      ${planPane === pane ? planPaneBody(pane) : ''}</section>`)}`;
}

// A one-arm exercise can't keep a bar, and a two-arm one can't keep a single
// handle or cuff: clear it so the Plan reminder asks for a fitting one.
function dropMismatchedAttachment(ex) {
  if (!setupPositions(ex.name,ex.attachment,ex.unilateral).includes(ex.grip)) delete ex.grip;
  const arms = ex.attachment ? attachmentArms(ex.name, ex.attachment) : null;
  if ((arms === 'one' && !ex.unilateral) || (arms === 'two' && ex.unilateral) || (ex.attachment && !attachmentFor(ex.name, ex.attachment))) delete ex.attachment;
}

function executionControl(e) {
  const family = exerciseFamily(e.name);
  if (family?.variants.length > 1) return choiceField({ label: 'Version', value: sideLabel(e, family), field: 'variant', context: e.name });
  // Custom movements retain manual tracking. Known catalogue entries keep their
  // actual execution instead of offering impossible one-arm barbell versions.
  if (!CATALOG.some(x => sameExercise(x.name, e.name))) return html`<label class="toggle compact side-toggle"><input type="checkbox" data-field="unilateral" aria-label="Track left/right for ${e.name}"${e.unilateral ? ' checked' : ''}><span>Track left/right</span></label>`;
  return html`<span class="exercise-execution">${e.unilateral ? (/leg/i.test(e.name) ? 'One leg / side' : /alternat/i.test(e.name) ? 'Alternating sides' : 'Left/right separately') : 'Both sides together'}</span>`;
}

function lastRows(e) {
  return comparableRows(state.logs, withLoggingSides(e));
}

function planProgression(e) {
  const step = trainingIncrease(state.settings, e);
  const exercise = withLoggingSides(e);
  return step > 0 && measurement(exercise) !== 'seconds' ? progressionHint(exercise, lastRows(exercise), step) : null;
}

function exerciseRow(e, index, link = {}) {
  const name = workoutExerciseTitle(baseLift(e.name), e.unilateral);
  const hint = planProgression(e);
  const count = displaySets(e);
  const sets = count + (count === 1 ? ' set' : ' sets') + (e.unilateral ? '/side' : '');
  const target = targetValue(e) + (measurement(e) === 'seconds' ? ' s' : ' reps');
  const summary = [sets, target, gripLabel(e), hint?.next ? 'next ' + hint.next + ' kg' : ''].filter(Boolean).join(' · ');
  return html`<li class="ex-edit plan-summary-row ${link.out ? 'ss-out' : ''} ${link.in ? 'ss-in' : ''}" data-ex="${e.name}" data-key="ex-${e.name}">
    <span data-ex-position aria-hidden="true">${index + 1}.</span>
    ${exerciseGuideButton(e, { thumbnail:true })}
    <button type="button" class="row-btn plan-exercise-open" data-open-exercise aria-label="Edit ${name}${needsNewAttachment(e) ? ', attachment not picked' : needsGrip(e) ? ', '+positionTitle(e.name).toLowerCase()+' not picked' : ''}"><span class="row-main">${link.out && !link.in ? html`<span class="ss-tag">Superset</span>` : ''}<b>${name}</b><small>${summary}</small></span>${needsSetup(e) ? html`<span class="attn-pop" aria-hidden="true" title="Complete exercise setup">!</span>` : ''}<span class="chev">${icons.chevron}</span></button>
    <button type="button" class="drag-handle exercise-position" data-drag aria-label="Exercise ${index + 1}: ${e.name}. Drag to reorder or use Alt and arrow up or down." aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" title="Drag to reorder · Alt + ↑ / ↓">${icons.grip}</button>
  </li>`;
}

// Progression rule and superset pairing, both optional and stored on the exercise.
function planExtras(e) {
  const routine = list() || [], index = routine.findIndex(x => x.name === e.name), next = routine[index + 1];
  const seconds = measurement(e) === 'seconds';
  const hint = seconds ? null : planProgression(e);
  const advice = !hint ? '' : hint.next == null ? `After every set reaches ${hint.top || 'the top of the'} reps, add ${hint.step} kg. Log this exercise once to get a suggestion.`
    : hint.ready ? `Last time every set reached ${hint.top} reps at ${hint.last} kg. Next: ${hint.next} kg.`
    : `Stay at ${hint.last} kg until every set reaches ${hint.top} reps, then add ${hint.step} kg.`;
  return html`<div class="plan-extras" data-key="plan-extras">
    ${advice ? html`<div class="plan-progress"><p class="hint progress-hint ${hint?.ready ? 'ready' : ''}" data-key="progress-hint">${advice}</p></div>` : ''}
    ${next ? html`<label class="toggle compact side-toggle superset-toggle"><input type="checkbox" data-field="superset" aria-label="Superset ${e.name} with ${next.name}"${e.supersetNext ? raw(' checked') : ''}><span>Superset with ${exerciseDisplayName(next.name)}</span></label>` : ''}
  </div>`;
}

function exerciseEditorView(e) {
  const name = workoutExerciseTitle(baseLift(e.name), e.unilateral);
  const favorite = (state.settings.favoriteExercises || []).includes(e.name);
  const entry=CATALOG.find(x=>sameExercise(x.name,e.name));
  const sideChoice=exerciseFamily(e.name)?.variants.length>1||!entry;
  const warmup=html`<label class="toggle compact side-toggle warmup-toggle"><input type="checkbox" data-field="warmup" aria-label="Warm-up sets for ${e.name}"${e.warmupSets>0?' checked':''}><span>Warm-up</span></label>`;
  const grip = setupPositions(e.name,e.attachment,e.unilateral).length
    ? choiceField({ label: positionTitle(e.name), value: gripLabel(e) || 'Choose…', field: 'grip', context: name, attention:needsGrip(e) ? 'Pick a '+positionTitle(e.name).toLowerCase() : '' }) : '';
  const attachment=setupAttachments(e.name,e.unilateral).some(id => !['none','liftingstraps'].includes(id))?choiceField({label:'Attachment',value:needsNewAttachment(e)&&!e.attachment?'Choose…':attachmentLabel(e)||ATTACHMENTS.none,field:'attachment',context:e.name,attention:needsNewAttachment(e)?'Pick the one you use':''}):'';
  const equipment = entry ? choiceField({ label: 'Equipment', value: equipmentLabel(entry.equipment, movementFor(e.name)), field: 'exercise-equipment', context: name }) : '';
  const setupFields = [equipment, attachment, grip];
  const muscles = catalogueRegionLabels(e).join(' · ');

  return html`<header class="top editor-top plan-exercise-top" data-view="exercise"><button type="button" class="icon-btn" data-close-exercise aria-label="Back to ${editing}">${icons.back}</button><div class="grow">
      <small>${editing}</small>
      <h1 class="h1-sm" tabindex="-1" title="${name}">${icons.dumbbell}<span>${name}</span></h1>
      ${muscles ? html`<p class="plan-exercise-muscles muted">${muscles}</p>` : ''}
    </div></header>
    <section class="ex-edit plan-exercise-detail" data-ex="${e.name}" data-key="exercise-detail">
    <div class="plan-exercise-section-head">
      <h2>Set targets</h2>
      ${exerciseGuideButton(e, { thumbnail:true })}
      <button type="button" class="icon-btn plan-favorite" data-favorite="${e.name}" aria-label="Favorite ${name}" title="${favorite ? 'Remove from favorites' : 'Add to favorites'}" aria-pressed="${favorite ? 'true' : 'false'}">${favorite ? '★' : '☆'}</button>
    </div>
    <div class="ex-edit-fields">
      <div class="field compact"><span>${e.unilateral ? 'Sets / side' : 'Sets'}</span>
        <div class="stepper"><button type="button" data-sets="-1" aria-label="Fewer sets for ${e.name}">${icons.minus}</button><output aria-live="off">${displaySets(e)}</output><button type="button" data-sets="1" aria-label="More sets for ${e.name}">${icons.plus}</button></div></div>
      <label class="field compact"><span>${measurement(e) === 'seconds' ? 'Seconds' : 'Reps'}</span><input class="input" data-field="target" value="${targetValue(e)}" maxlength="18" placeholder="${measurement(e) === 'seconds' ? '30' : DEFAULT_TARGET}"></label>
      ${choiceField({ label: 'Measure', value: measurement(e) === 'seconds' ? 'Seconds' : 'Reps', field: 'measurement', context: e.name })}
      ${choiceField({ label: 'Rest', value: e.rest ? fmtClock(e.rest) : '30 s minimum', field: 'rest', context: e.name })}
    </div>

    <details class="plan-logging-hint"><summary>Logging instructions</summary>
      <p class="hint">${loggingHint(withLoggingSides(e))}</p>
    </details>
    <h2 class="plan-setup-title">Setup</h2>
    <div class="exercise-setup">${setupFields}</div>
    ${attachment || grip ? focusPanel(e) : ''}
    <div class="exercise-options">${sideChoice ? executionControl(e) : ''}${warmup}</div>
    ${e.warmupSets > 0 ? html`<div class="warmup-count field compact"><span>Warm-up sets${e.unilateral ? ' / side' : ''}</span><div class="stepper"><button type="button" data-warmup-count="-1" aria-label="Fewer warm-up sets for ${e.name}">${icons.minus}</button><output>${e.unilateral ? e.warmupSets / 2 : e.warmupSets}</output><button type="button" data-warmup-count="1" aria-label="More warm-up sets for ${e.name}">${icons.plus}</button></div></div>` : ''}
    ${planExtras(e)}
    <label class="field compact plan-exercise-note"><span>Exercise note</span><input class="input input-note" data-field="note" value="${e.note}" maxlength="200" placeholder="Seat height, grip…"></label>
    <button type="button" class="btn btn-ghost btn-sm plan-remove-exercise" data-remove aria-label="Remove ${e.name}">${icons.trash} Remove exercise</button>
    </section>
    <p class="sr-only" role="status" id="planStatus"></p>`;
}

function updateLibraryFilters(){
 for(const [id,label,value]of [['exMuscle','Muscle',group==='All'?'All muscles':group],['exEquipment','Equipment',equipmentLabel(equipment)]]){
  const button=$(id);if(!button)continue;button.querySelector('span').textContent=value;button.setAttribute('aria-label',label+': '+value);
 }
}

function searchResults(list) {
  const searching = !!query.trim();
  const filtered = group !== 'All' || equipment !== 'All equipment';
  const recent = !searching && !filtered ? recentExerciseEntries(state.lastUsed) : [];
  const popular = !searching && !filtered ? popularExerciseEntries(canAddExercise).filter(item=>!recent.some(r=>r.name===item.name)) : [];
  const hits = libraryMatches(query, group, equipment, canAddExercise);
  const popularGroups = new Set(popular.map(item => item.movement.id));
  const results = hits.filter(item => !popularGroups.has(item.movement.id) && !(item.exact && recent.some(r=>r.name===item.name)));
  libraryRows = new Map();

  const row = (item, key, showVersions = false) => {
    libraryRows.set(key, item);
    const complete = item.exact ? variantAlreadyIn(list, item) : item.movement.variants.every(entry => variantAlreadyIn(list, entry));
    const choice = !complete && libraryNeedsChoice(item);
    const variants = showVersions && item.exact ? movementVersions(movementFor(item.name), equipment === 'All equipment' ? undefined : equipment)
      .filter(entry => canAddExercise(entry) && entry.name !== item.name && !variantAlreadyIn(list, entry)) : [];
    return html`<div class="exercise-library-result${showVersions && item === results[0] && item.exact ? ' best-match' : ''}" data-key="${key}">
      <div class="exercise-guide-result-line"><button type="button" class="exercise-library-row${complete ? ' added' : ''}" data-add="${item.name}" data-library-key="${key}"${busyAttr(complete)}>
        <span class="exercise-library-name"><b>${item.displayName}</b><small>${libraryRowDetail(item)}</small></span>
        <span class="exercise-library-action"${complete ? '' : html` aria-hidden="true"`}>${complete ? 'Added' : choice ? 'Choose' : html`${icons.plus} Add`}</span>
      </button>${exerciseGuideButton(item.name,{thumbnail:true})}</div>
      ${variants.length ? html`<button type="button" class="link-btn exercise-library-versions" data-library-versions="${key}">Other versions<span class="sr-only"> of ${item.displayName}</span></button>` : ''}
    </div>`;
  };

  return html`<div class="exercise-library-results-head">
      <span role="status">${searching || filtered ? hits.length + (hits.length === 1 ? ' match' : ' matches') : ''}</span>
      ${filtered ? html`<button type="button" class="link-btn" data-reset-library>Reset filters</button>` : ''}
    </div>
    ${recent.length ? html`<h3 class="exercise-library-section">Favorites &amp; recent</h3>
      ${recent.slice(0,3).map(entry => row(exactEntry(entry), 'recent-' + entry.name))}
      ${recent.length > 3 ? html`<details class="exercise-library-recent" data-key="exercise-recents"><summary>More recent exercises</summary>
        ${recent.slice(3).map(entry => row(exactEntry(entry), 'recent-' + entry.name))}</details>` : ''}` : ''}
    ${popular.length ? html`<h3 class="exercise-library-section">Popular exercises</h3><div class="exercise-library-popular">
      ${popular.map(item => row(item, 'popular-' + item.name))}
    </div>` : ''}
    ${!searching && !filtered && results.length ? html`<h3 class="exercise-library-section">All exercises</h3>` : ''}
    ${results.slice(0, libraryLimit).map(item => row(item, item.movement.id, searching))}
    ${results.length > libraryLimit ? html`<button type="button" class="btn btn-soft library-more" data-library-more>Show more exercises</button>` : ''}
    ${!hits.length ? html`<div class="exercise-library-empty"><b>No matching exercises</b><p class="muted">${filtered ? 'Reset the filters to search the full library.' : 'Try a shorter name or the equipment you use.'}</p></div>` : ''}`;
}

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

function gymLoadFields() {
  const saved = equipmentHere();
  const unitChoice = (label,name,current) => html`<label class="field">${label}
    <select class="input" name="${name}">${['kg','lb'].map(u=>html`<option value="${u}"${current===u?' selected':''}>${u}</option>`)}</select>
  </label>`;
  const rack = (label,key) => html`<label class="field">${label}
    <input class="input" name="${key}" value="${saved[key]?.join(', ') || ''}" placeholder="List each available size">
  </label>`;
  const bar = (label,key) => html`<label class="field">${label}
    <input class="input" type="number" step=".01" min="0" max="1000" name="${key}" value="${saved[key] ?? ''}">
  </label>`;
  return html`<details class="training-setting" data-key="load-equipment">
    <summary>Weight units and equipment</summary>
    <form data-load-equipment>
      ${unitChoice('Workout display','display',state.settings.weightUnit || 'kg')}
      ${unitChoice('Equipment markings at this gym','unit',saved.unit)}
      <p class="muted small">Use the numbers on the equipment. Separate sizes with commas. Leave unknown fields blank.</p>
      ${bar('Standard empty bar','bar')}${bar('Empty EZ bar','ezBar')}
      ${rack('Dumbbells, one per hand','dumbbellRack')}${rack('Kettlebells, one per bell','kettlebellRack')}
      ${rack('Plate sizes for this gym','plates')}
      <label class="field">Optional plate counts in the same order
        <input class="input" name="counts" placeholder="Total plates of each size" value="${saved.counts && saved.plates ? saved.plates.map(w=>saved.counts[w] ?? 0).join(', ') : ''}">
      </label>
      <p class="muted small">These plate sizes take priority over the kg plate selector. Display changes leave equipment and saved sets unchanged.</p>
      <button class="btn btn-soft" type="submit">Save equipment</button>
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
      const positions = setupPositions(name,attachment,unilateral);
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
    <label>Optional last weight in ${unit} <input class="input" name="max" type="number" min=".01" max="1000" step=".01" value="${saved.max ?? ''}"></label>
    <label>Or list the available weights in ${unit} <input class="input" name="stack" value="${saved.stack?.join(', ') || ''}" placeholder="8, 16, 24, 32"></label>`}
    <button class="btn btn-soft" type="submit">Save loading</button>`;
}

function trainingSettings() {
  const warmupsOn = state.settings.autoWarmup !== false;
  const warmup = state.settings.warmupEveryLift ? 'all' : 'first';
  const increase = state.settings.progressIncreaseKg || 'saved';
  const increaseOn = state.settings.progressSuggestions ?? (state.settings.progressIncreaseKg !== undefined
    ? state.settings.progressIncreaseKg > 0
    : Object.values(state.workouts).some(list => list.some(exercise => exercise.progressKg > 0)));
  return html`<section class="card training-settings" aria-label="Training defaults">
    <h2 class="section-title">Workout setup</h2>
    <div class="training-setting" data-key="warmups">
      <label class="toggle"><input type="checkbox" role="switch" data-warmup-enabled ${warmupsOn?raw('checked'):''}><span><b>Automatic warm-ups</b></span></label>
      ${formChoice('Apply to','warmup',[['first','First lift'],['all','Each lift']],warmup,html` data-plan-warmup`,!warmupsOn)}
    </div>
    ${gymLoadFields()}
    <details class="training-setting" data-key="gym-plates">
      <summary>Gym weight plates</summary>
      <form data-gym-plates>
        <p class="muted">Choose available kg sizes for the picker and warm-ups. Leave blank for exact entry.</p>
        ${plateFields(state.settings.gymPlates)}
        <button class="btn btn-soft" type="submit">Save plates</button>
      </form>
    </details>
    <details class="training-setting" data-key="machine-loading">
      <summary>Stack and bar loading</summary>
      <form data-machine-load>
        <p class="muted">Use the markings for this exercise. List exact pins for uneven stacks. Clear all fields to remove the override.</p>
        <label>Exercise
          <select class="input" name="exercise"><option value="">Choose an exercise</option>
            ${equipmentExercises.map(e=>html`<option value="${exerciseId(e.name)}">${e.name}</option>`)}
          </select>
        </label>
        <div data-machine-fields></div>
      </form>
    </details>
    <div class="training-setting" data-key="progression">
      <label class="toggle"><input type="checkbox" role="switch" data-increase-enabled ${increaseOn?raw('checked'):''}><span><b>Weight increase</b><small>Suggest more weight when all sets reach the rep target.</small></span></label>
      ${formChoice('Increase by','increase',[['saved','Use exercise settings'],...PROGRESSION_INCREMENTS.filter(Boolean).map(value=>[value,'+' + value + ' kg'])],increase,html` data-plan-increase`,!increaseOn)}
    </div>
    <div class="training-setting" data-key="deload">
      <label class="toggle"><input type="checkbox" role="switch" data-deload ${state.settings.deloadWeek?raw('checked'):''}><span><b>Deload week</b><small>Start workouts with about 60% of their usual working sets.</small></span></label>
    </div>
  </section>
  <section class="card training-settings" aria-label="Training session controls">
    <h2 class="section-title">During a workout</h2>
    <div class="training-setting" data-key="rest-timers">
      <label class="toggle"><input type="checkbox" role="switch" data-plan-rest-timers ${state.settings.restTimers!==false?raw('checked'):''}><span><b>Rest timers</b><small>Start a countdown when you finish a set.</small></span></label>
      <button type="button" class="btn btn-soft btn-sm" data-edit-rest-sound>Rest alert · ${restSound(state.settings.restSound).name}</button>
    </div>
    <div class="training-setting" data-key="weight-picker">
      <label class="toggle"><input type="checkbox" role="switch" data-plan-weight-picker ${state.settings.weightPicker?raw('checked'):''}><span><b>Tap to pick weight</b><small>Choose an available load or type an exact weight.</small></span></label>
    </div>
  </section>`;
}

function editorView() {
  const name = editing, list = state.workouts[name];
  editorCopy = { name, list: JSON.parse(JSON.stringify(list)) };
  return html`
    <header class="top editor-top plan-routine-top" data-view="editor-${name}"><button type="button" class="icon-btn" data-routine-back aria-label="Back">${icons.back}</button>
      <div class="grow"><h1 class="h1-sm">${navIcons.plan}<span>${name}</span></h1></div>
      <input class="input routine-badge-input" aria-label="Workout badge" data-workout-badge value="${workoutBadge(name, state.settings)}" maxlength="3" autocomplete="off" placeholder="${Array.from(name)[0] || 'W'}">
    </header>
    <div class="plan-routine-actions" aria-label="Workout actions">
      <button type="button" class="icon-btn" data-rename data-key="rename" aria-label="Rename workout">${icons.edit}</button>
      <button type="button" class="icon-btn" data-duplicate data-key="duplicate" aria-label="Duplicate workout">${icons.copy}</button>
      <button type="button" class="icon-btn danger" data-delete data-key="delete" aria-label="Delete workout">${icons.trash}</button>
    </div>
    ${list.some(needsSetup) ? html`<p class="attn-note" data-key="attn-note"><span class="attn-pop attn-pulse" aria-hidden="true">!</span><span>Choose the missing grip or attachment for each marked exercise.</span></p>` : ''}
    ${list.length ? html`<div class="plan-exercise-list-head" data-key="jump-add"><h2>${list.length} ${list.length === 1 ? 'exercise' : 'exercises'}</h2><button type="button" class="link-btn jump-add" aria-label="Add exercises" data-jump-exercises>${icons.plus} Add</button></div><ol class="ex-edit-list" data-surface="group" data-key="ex-list">${(links => list.map((e, i) => exerciseRow(e, i, links[i])))(supersetLinks(list))}</ol>`
      : html`<div class="empty-inline" data-key="ex-empty"><p>Start with one exercise.</p><p class="muted">Search the library below.</p></div>`}
    <section class="card add-ex exercise-library" data-key="add-ex">
      <header class="exercise-library-head"><h2>Exercise library</h2></header>
      <div class="exercise-library-controls">
        <div class="exercise-library-search">${icons.search}
          <label for="exSearch" class="sr-only">Search the exercise library</label>
          <input class="input" id="exSearch" type="search" value="${query}" placeholder="Search exercises" autocomplete="off" enterkeyhint="search">
          <button type="button" class="icon-btn exercise-library-clear" aria-label="Clear exercise search" data-clear-ex-search${query ? '' : html` hidden`}>${icons.x}</button>
        </div>
        <div class="exercise-library-filters">${choiceField({label:'Muscle',value:group==='All'?'All muscles':group,field:'muscle',id:'exMuscle'})}${choiceField({ label: 'Equipment', value: equipmentLabel(equipment), field: 'equipment', id: 'exEquipment' })}</div>
      </div>
      <div class="exercise-library-list" id="exResults">${searchResults(list)}</div>
    </section>
    <p class="sr-only" role="status" id="planStatus"></p>`;
}

// Plan scrolls with the window. Keep its lower edge above the floating timer
// and navigation without putting a solid rectangle behind the controls.
function updatePlanClip() {
  if (document.body.dataset.page === 'plan' && document.body.classList.contains('has-active')) {
    $('app').style.setProperty('--plan-scroll', window.scrollY + 'px');
  }
}

export function renderPlan() {
  updatePlanClip();
  initPlanAttention();
  paintPlanDot();
  const page = $('page-plan');
  if (editing && !Object.hasOwn(state.workouts, editing)) {
    // Deleted on another device or tab: say so, keep focus on the plan, and offer it back.
    const gone = editorCopy, hadFocus = page.contains(document.activeElement);
    // Keep what was being typed, so "Keep it" brings it back too.
    const field = document.activeElement?.closest?.('#page-plan [data-ex] [data-field]');
    if (gone && field?.matches('input:not([type=checkbox]), textarea, select')) {
      const ex = gone.list.find((x) => x.name === field.closest('[data-ex]').dataset.ex);
      if (ex) {
        const key = field.dataset.field;
        ex[key] = key === 'target' ? withUnit(field.value, measurement(ex)) : key === 'rest' ? +field.value : field.value;
      }
    }
    closeEditor();
    render(page, weekView());
    const h = page.querySelector('[data-key="mine"]');
    if (hadFocus && h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
    if (gone) {
      toast(`${gone.name} was deleted or renamed on another device or tab.`, {
        action: { label: 'Keep it', onClick: () => { if (!Object.hasOwn(state.workouts, gone.name)) { state.workouts[gone.name] = sanitizeWorkout(gone.list); savePlan(); } openEditor(gone.name); } },
      });
    }
    return;
  }
  if (exerciseEditor) {
    const exercise = list()?.find(item => item.name === exerciseEditor.name);
    if (exercise) {
      editorCopy = { name: editing, list: structuredClone(list()) };
      render(page, exerciseEditorView(exercise));
      return;
    }
    void closeExerciseEditor();
  }
  render(page, editing ? editorView() : weekView());
}

function openEditor(name) {
  if (exerciseEditor) void closeExerciseEditor({restore:false});
  editing = name;
  libraryLimit = libraryPageSize;
  query = '';
  if (!closeEditorLayer) closeEditorLayer = pushLayer(() => {
    closeEditorLayer = null;
    editing = null;
    renderPlan();
    animateViewArrival($('page-plan'));
  });
  renderPlan();
  window.scrollTo(0, 0);
  animateViewArrival($('page-plan'));
}

/** Called when the user switches tabs: the editor's back entry must not linger. */
export function leavePlan() {
  if (editing) closeEditor();
}

function closeEditor() {
  if (exerciseEditor) void closeExerciseEditor({restore:false});
  editing = null;
  if (closeEditorLayer) { const c = closeEditorLayer; closeEditorLayer = null; c(); }
}

function openExerciseEditor(name) {
  if (exerciseEditor || !list()?.some(item => item.name === name)) return;
  exerciseEditor = { name, index: list().findIndex(item => item.name === name), routine: editing, owner: account.user?.id, scroll: window.scrollY,
    closeLayer: pushLayer(() => closeExerciseEditor({fromBack:true})) };
  renderPlan();
  window.scrollTo(0, 0);
  const page = $('page-plan');
  page.querySelector('h1')?.focus({preventScroll:true});
  animateViewArrival(page);
}

async function closeExerciseEditor({fromBack = false, restore = true} = {}) {
  const editor = exerciseEditor;
  if (!editor) return;
  if (restore && editor.owner === account.user?.id && document.activeElement?.matches('.plan-exercise-detail input')) {
    document.activeElement.blur();
  }
  exerciseEditor = null;
  if (!fromBack) await editor.closeLayer();
  if (!restore || exerciseEditor || editor.routine !== editing || editor.owner !== account.user?.id || !$('page-plan').classList.contains('active')) return;
  renderPlan();
  window.scrollTo(0, editor.scroll);
  const page = $('page-plan');
  const rows = [...page.querySelectorAll('.plan-summary-row')];
  const button = rows.find(row => row.dataset.ex === editor.name)?.querySelector('[data-open-exercise]')
    || rows[Math.min(editor.index, rows.length - 1)]?.querySelector('[data-drag]')
    || page.querySelector('[data-jump-exercises], #exSearch');
  button?.focus({preventScroll:true});
  animateViewArrival(page);
}

function list() { return state.workouts[editing]; }

/** The exercise a control belongs to, found by name (positions can change under a sync). */
function exerciseOf(el) {
  const l = list();
  if (editing && !l) setTimeout(renderPlan); // the routine went away meanwhile: tell the user
  const name = el.closest('[data-ex]')?.dataset.ex;
  return l && name ? { l, i: l.findIndex((x) => x.name === name), name } : { l: null, i: -1, name };
}

function nameError(v, current) {
  const n = capitalizedWorkoutName(v);
  if (!n) return 'Give it a name.';
  if (n !== current && Object.hasOwn(state.workouts, n)) return 'You already have a workout with that name.';
  return '';
}

function movedExercise(routine, name, originalIndex, originalNext, message) {
  const owner=account.user?.id || null;
  toast(message,{action:{label:'Undo',onClick:()=>{
    const items=state.workouts[routine];
    if((account.user?.id || null)!==owner || !items)return;
    const at=items.findIndex(item=>item.name===name);
    if(at<0)return;
    const [item]=items.splice(at,1);
    const anchor=items.findIndex(other=>other.name===originalNext);
    items.splice(anchor<0?Math.min(originalIndex,items.length):anchor,0,item);
    savePlan();
    if(editing===routine)renderPlan();
  }}});
}

// Drag an exercise by its grip to reorder (from upstream v2.12.3); near the
// top or bottom edge the page scrolls on its own (upstream e622386).
// Handles also support Alt + Up/Down without opening a picker.
function enableDragReorder(page) {
  page.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('[data-drag]');
    if (!handle || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const row = handle.closest('.ex-edit'), listEl = row?.parentElement;
    if (!row || !listEl) return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    // Rows go by exercise name: a sync or another tab may change the list during the drag.
    const rows = [...listEl.children];
    const from = rows.indexOf(row), name = row.dataset.ex, startY = e.clientY, startScroll = window.scrollY;
    const routine = editing, owner = account.user?.id || null;
    let to = from, before = null, pointerY = e.clientY, raf = 0, moved = false;
    row.classList.add('dragging');
    const update = () => {
      // The row follows the finger, also while the page scrolls under it.
      row.style.transform = `translateY(${pointerY - startY + window.scrollY - startScroll}px)`;
      // Use the finger position so cards of different heights reorder predictably.
      const mid = pointerY;
      const others = rows.filter((r) => r !== row && r.isConnected);
      const above = others.filter((r) => r.getBoundingClientRect().top + r.offsetHeight / 2 < mid).length;
      before = others[above] || null; // dropped in front of this row (null: at the end)
      to = rows.indexOf(before) - (before && rows.indexOf(before) > from ? 1 : 0);
      if (!before) to = others.length;
      rows.forEach((r) => r.classList.toggle('drop-before', r === before));
    };
    const autoScroll = () => {
      if (!row.isConnected) { end({ type: 'pointercancel' }); return; } // the routine went away
      const top = 110, bottom = window.innerHeight - 130; // clear of the header and the bottom bar
      // Only a drag scrolls: a press held still near the edge does nothing.
      const speed = !moved ? 0 : pointerY < top ? -(4 + 20 * Math.min(1, (top - pointerY) / top))
        : pointerY > bottom ? 4 + 20 * Math.min(1, (pointerY - bottom) / 110) : 0;
      if (speed) {
        const before = window.scrollY;
        window.scrollBy(0, Math.round(speed));
        if (window.scrollY !== before) update();
      }
      raf = requestAnimationFrame(autoScroll);
    };
    const move = (ev) => {
      pointerY = ev.clientY;
      if (!moved && Math.abs(pointerY - startY) < 8) return;
      moved = true;
      update();
    };
    // pointerup drops the row; pointercancel (the system took the gesture) puts it back.
    const end = (ev) => {
      cancelAnimationFrame(raf);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      row.classList.remove('dragging');
      row.style.transform = '';
      rows.forEach((r) => r.classList.remove('drop-before'));
      const l = list();
      if (ev.type === 'pointercancel' || editing !== routine || (account.user?.id || null) !== owner || !l || to === from) return;
      const at = l.findIndex((x) => x.name === name);
      if (at < 0 || (before && !l.some((x) => x.name === before.dataset.ex))) return; // changed meanwhile: nothing moves
      const originalNext=l[at+1]?.name;
      const [item] = l.splice(at, 1);
      const place = before ? l.findIndex((x) => x.name === before.dataset.ex) : l.length;
      if (place === at) { l.splice(at, 0, item); return; }
      l.splice(place, 0, item);
      savePlan();
      movedExercise(routine,item.name,at,originalNext,`Moved to position ${place + 1}: ${item.name}.`);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    raf = requestAnimationFrame(autoScroll);
  });
}

// Hold the grip of a routine in My workouts and drag it to a new place.
function enableWorkoutDrag(page) {
  page.addEventListener('pointerdown', (e) => {
    const handle = e.target.closest('[data-drag-workout]');
    if (!handle || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const row = handle.closest('[data-routine]'), listEl = row?.parentElement;
    if (!row || !listEl) return;
    e.preventDefault();
    handle.setPointerCapture(e.pointerId);
    const rows = [...listEl.children], name = row.dataset.routine, startY = e.clientY, startScroll = window.scrollY;
    const owner = account.user?.id || null;
    let before = null, pointerY = e.clientY, raf = 0, moved = false;
    row.classList.add('dragging');
    const update = () => {
      row.style.transform = `translateY(${pointerY - startY + window.scrollY - startScroll}px)`;
      const others = rows.filter((r) => r !== row && r.isConnected);
      const above = others.filter((r) => r.getBoundingClientRect().top + r.offsetHeight / 2 < pointerY).length;
      before = others[above] || null;
      rows.forEach((r) => r.classList.toggle('drop-before', r === before));
    };
    const autoScroll = () => {
      if (!row.isConnected) { end({ type: 'pointercancel' }); return; }
      const top = 110, bottom = window.innerHeight - 130;
      const speed = !moved ? 0 : pointerY < top ? -(4 + 20 * Math.min(1, (top - pointerY) / top))
        : pointerY > bottom ? 4 + 20 * Math.min(1, (pointerY - bottom) / 110) : 0;
      if (speed) { const was = window.scrollY; window.scrollBy(0, Math.round(speed)); if (window.scrollY !== was) update(); }
      raf = requestAnimationFrame(autoScroll);
    };
    const move = (ev) => { pointerY = ev.clientY; if (!moved && Math.abs(pointerY - startY) < 8) return; moved = true; update(); };
    const end = (ev) => {
      cancelAnimationFrame(raf);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      row.classList.remove('dragging');
      row.style.transform = '';
      rows.forEach((r) => r.classList.remove('drop-before'));
      if (ev.type === 'pointercancel' || !moved || (account.user?.id || null) !== owner || !Object.hasOwn(state.workouts, name)) return;
      const order = Object.keys(state.workouts).filter((n) => n !== name);
      const target = before?.dataset.routine;
      const at = target && order.includes(target) ? order.indexOf(target) : order.length;
      order.splice(at, 0, name);
      if (order.join('\n') === Object.keys(state.workouts).join('\n')) return;
      // Step by step with moveWorkout, so anything it keeps in step with the order stays right.
      let workouts = state.workouts;
      for (let from = Object.keys(workouts).indexOf(name); from !== at; from += from < at ? 1 : -1) workouts = moveWorkout(workouts, name, from < at ? 1 : -1);
      state.workouts = workouts;
      savePlan();
      renderPlan();
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
    raf = requestAnimationFrame(autoScroll);
  });
}

export function initPlan() {
  window.addEventListener('scroll', updatePlanClip, {passive:true});
  listen('gym:active-changed', updatePlanClip);
  // The Plan tab's "!" shows from start-up, once the account (or guest) is known.
  listen('gym:account', initPlanAttention);
  // Mouse wheels scroll the sideways Favorites and recent row (touch already swipes it).
  document.addEventListener('wheel', (event) => {
    const row = event.target.closest?.('.library-shortcuts');
    if (!row || Math.abs(event.deltaX) > Math.abs(event.deltaY) || row.scrollWidth <= row.clientWidth) return;
    const before = row.scrollLeft;
    row.scrollBy({ left: event.deltaY, behavior: 'auto' });
    if (row.scrollLeft !== before) event.preventDefault();
  }, { passive: false });
  listen('gym:edit-running-plan', ({detail: name}) => {
    go('plan');
    if (name && Object.hasOwn(state.workouts, name)) openEditor(name);
    const heading = $('page-plan').querySelector('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus({ preventScroll: true });
  });
  const page = $('page-plan');
  on(page, 'click', '[data-edit-rest-sound]', async () => { await editRestSound(); renderPlan(); });
  enableDragReorder(page);
  on(page, 'change', '[data-workout-badge]', (e, input) => {
    if (!editing) return;
    state.settings.workoutBadges = { ...state.settings.workoutBadges, [editing]: Array.from(input.value.trim()).slice(0, 3).join('').toUpperCase() };
    saveSettings();
    renderPlan();
  });
  on(page, 'click', '[data-plan-pane]', (_, button) => {
    const changed = switchSectionTab(button, () => {
      const previous = $('plan-pane-' + planPane);
      const empty = previous.cloneNode(false);
      empty.hidden = true;
      previous.replaceWith(empty);
      planPane = button.dataset.planPane;
      const destination = $('plan-pane-' + planPane);
      replaceContent(destination, planPaneBody(planPane));
      destination.hidden = false;
      for (const tab of button.closest('[role=tablist]').querySelectorAll('[data-plan-pane]')) {
        tab.setAttribute('aria-selected', String(tab === button));
        tab.tabIndex = tab === button ? 0 : -1;
      }
    });
    if (changed && planPane === 'workouts') loadSharing('workouts');
  });
  on(page, 'click', '[data-schedule-setup]', quickScheduleSetup);
  on(page, 'click', '[data-schedule-later]', deferScheduleSetup);
  on(page, 'click', '[data-day]', (e, b) => editScheduledDay(b,+b.dataset.day));
  on(page, 'click', '[data-edit-week]', editWeek);
  on(page, 'click', '[data-current-week]', () => { weekOffset = 0; renderPlan(); });
  on(page, 'click', '[data-copy-last-week]', () => {
    const before = scheduleSnapshot();
    saveWeekPlan(copyLastWeek(before.plan, viewDate()));
    renderPlan();
    offerScheduleUndo(before,account.user?.id,'Copied.');
  });
  on(page, 'click', '[data-week-step]', (e, b) => { weekOffset = Math.min(MAX_WEEKS_AHEAD, Math.max(0, weekOffset + Number(b.dataset.weekStep))); renderPlan(); });
  on(page, 'click', '[data-edit-rotation]', () => editRotation());
  on(page, 'click', '[data-freestyle-today]', () => go('today'));
  on(page, 'click', '[data-schedule-type]', async (e, b) => {
    const was = planMode(), owner = account.user?.id;
    const mode = await chooseOption({trigger:b,title:'Schedule type',selected:was,options:SCHEDULE_TYPES,className:'schedule-type-sheet'});
    if (!mode || mode === was || was !== planMode() || owner !== account.user?.id) return;
    const weekPlan = state.settings.weekPlan;
    if (mode === 'freestyle') {
      const fixed = was === 'week' && !weekPlanOn() ? {...state.schedule} : weekPlan?.fixed;
      weekOffset = 0;
      saveWeekPlan({...weekPlan, fixed, on:true, freestyle:true}, {deliberateRemoval:true});
      renderPlan();
      return;
    }
    if (mode === 'this-week') {
      // Remember the weekday plan so switching back restores it.
      saveWeekPlan({ ...weekPlan, on:true, freestyle:false, repeats:false, fixed:was === 'week' ? {...(weekPlan?.repeats ? weekPlan.fixed : state.schedule)} : weekPlan?.fixed });
      weekOffset = 0; renderPlan(); paintPlanDot(); return;
    }
    if (mode === 'week') {
      weekOffset = 0;
      if (weekPlan?.fixed) {
        saveWeekPlan({...weekPlan,on:true,freestyle:false,repeats:true},{deliberateRemoval:true});
      } else {
        if (was === 'rotation') saveRotation({...state.settings.rotation,on:false});
        else saveWeekPlan({...weekPlan,on:false});
      }
      renderPlan();
      return;
    }
    if (state.settings.rotation?.cycle?.some(Boolean)) { activateRotation({ ...state.settings.rotation, on: true }); renderPlan(); return; }
    await editRotation();
  });
  on(page, 'click', '[data-open-exercise]', (_, button) => openExerciseEditor(button.closest('[data-ex]').dataset.ex));
  on(page,'click','[data-routine-back]',()=>history.back());
  on(page, 'click', '[data-close-exercise]', () => closeExerciseEditor());
  listen('gym:account', () => {
    if (exerciseEditor && exerciseEditor.owner !== account.user?.id) {
      void closeExerciseEditor({restore:false});
      renderPlan();
    }
  });
  on(page, 'click', '[data-edit]', (e, b) => openEditor(b.dataset.edit));
  on(page, 'change', '[data-plan-weight-picker]', (_, input) => {
    state.settings.weightPicker = input.checked;
    saveSettings();
  });
  on(page, 'change', '[data-plan-rest-timers]', (_, input) => {
    state.settings.restTimers = input.checked;
    saveSettings();
  });
  on(page, 'change', '[data-warmup-enabled]', (_, input) => {
    state.settings.autoWarmup = input.checked;
    saveSettings();
    renderPlan();
  });
  on(page, 'change', '[data-increase-enabled]', (_, input) => {
    if (input.checked && !state.settings.progressIncreaseKg) {
      const saved = state.settings.progressIncreaseKg !== 0
        && Object.values(state.workouts).some(list => list.some(exercise => exercise.progressKg > 0));
      if (!saved) state.settings.progressIncreaseKg = 2.5;
    }
    state.settings.progressSuggestions = input.checked;
    saveSettings();
    renderPlan();
  });
  on(page, 'change', '[data-plan-warmup]', (_, input) => {
    state.settings.warmupEveryLift = input.value === 'all';
    saveSettings();
  });
  on(page,'submit','[data-load-equipment]',(event,form)=>{
    event.preventDefault();
    const data = new FormData(form), saved = equipmentHere();
    const unit = data.get('unit');
    // A brand new lb inventory must never reinterpret older global kg pins.
    const inherited = !state.settings.loadEquipment?.[gymKey()] && unit !== saved.unit;
    const next = {unit,overrides:inherited ? {} : saved.overrides};
    for (const key of ['bar','ezBar']) if (data.get(key) !== '') next[key] = Number(data.get(key));
    for (const key of ['dumbbellRack','kettlebellRack','plates','counts']) {
      const text = data.get(key).trim();
      if (!text) continue;
      const values = text.split(/[,;\s]+/).map(Number);
      if (key === 'counts') {
        if (values.length !== next.plates?.length || values.some(n=>!Number.isSafeInteger(n) || n < 0)) {
          toast('Enter one whole count for each plate size.'); return;
        }
        next.counts = Object.fromEntries(next.plates.map((size,i)=>[size,values[i]]));
      } else {
        if (new Set(values).size !== values.length || values.length > (key === 'plates' ? 32 : 200) ||
            values.some(n=>!(n > 0 && n <= 10000) || n !== Math.round(n*100)/100)) {
          toast('Use distinct positive weights with up to two decimals.'); return;
        }
        next[key] = values;
      }
    }
    if (unit !== saved.unit && (Object.keys(next.overrides || {}).length ||
        ['bar','ezBar','plates','dumbbellRack','kettlebellRack'].some(k=>saved[k] != null && next[k] != null &&
          JSON.stringify(saved[k]) === JSON.stringify(next[k])))) {
      toast('Change only the display unit, or clear the old equipment and overrides before changing markings.'); return;
    }
    const profile = cleanLoadEquipment({[gymKey()]:next})[gymKey()];
    if (!profile) return;
    state.settings.weightUnit = data.get('display');
    saveEquipment(profile);
    const machine = page.querySelector('[data-machine-load]');
    if (machine) replaceContent(machine.querySelector('[data-machine-fields]'),machineLoadFields(machine.elements.exercise.value));
    toast('Equipment saved for this gym.');
  });
  on(page, 'submit', '[data-gym-plates]', (event, form) => {
    event.preventDefault();
    const plates = readPlateFields(form);
    if (!plates) {
      toast('Enter plate sizes from 0.1 to 100 kg, with up to two decimal places.');
      return;
    }
    state.settings.gymPlates = plates;
    saveSettings();
    toast('Gym plates saved.');
  });
  on(page,'change','[data-machine-load] select',(event,select)=>{
    const id = select.form.elements.exercise.value;
    const form = select.form, scope = select.name === 'loadSetup';
    // Each selection owns a different override. In-place rendering preserves
    // edits to a blank field, which would carry the last grip's pins across.
    replaceContent(form.querySelector('[data-machine-fields]'),machineLoadFields(id,scope ? select.value : ''));
    if (scope) form.elements.loadSetup?.focus({preventScroll:true});
  });
  on(page,'submit','[data-machine-load]',(event,form)=>{
    event.preventDefault();
    const data = new FormData(form);
    const id = data.get('exercise');
    if (!id) return;
    const rawStack = String(data.get('stack') || '').trim();
    const stack = rawStack.split(/[,;\s]+/).filter(Boolean).map(Number);
    const bar = data.get('bar');
    const start = data.get('start');
    const increment = data.get('increment');
    const max = data.get('max');
    if (max && (Number(max) < Number(start) || stack.some(w=>w>Number(max)))) {
      toast('The last weight must cover the listed weights.'); return;
    }
    const value = bar!=null && bar!=='' ? {bar:Number(bar)} :
      {...(stack.length ? {stack} : {start:Number(start),increment:Number(increment)}),...(max ? {max:Number(max)} : {})};
    const profile = cleanMachineLoads({[id]:value})[id];
    if (((rawStack || bar || start || increment || max) && !profile) || profile?.stack && stack.some(n=>!profile.stack.includes(n))) {
      toast('Enter a first weight and increment, or list the available weights.'); return;
    }
    const site = equipmentHere();
    const profiles = {...site.overrides};
    const key = data.get('loadSetup') || id;
    if (profile) profiles[key] = profile; else delete profiles[key];
    saveEquipment({...site,overrides:profiles});
    toast('Exercise loading saved.');
  });
  on(page, 'change', '[data-plan-increase]', (_, input) => {
    if (input.value === 'saved') delete state.settings.progressIncreaseKg;
    else if (PROGRESSION_INCREMENTS.includes(Number(input.value))) state.settings.progressIncreaseKg = Number(input.value);
    saveSettings();
  });
  on(page, 'change', '[data-deload]', (e, input) => {
    state.settings.deloadWeek = input.checked;
    saveSettings();
    renderPlan();
    toast(input.checked ? 'Deload week on. Today suggests fewer sets.' : 'Deload week off.');
  });
  // My workouts reorder by dragging the grip on the left (Alt + arrows from the keyboard).
  // The order is this phone's and survives sync.
  enableWorkoutDrag(page);
  on(page, 'keydown', '[data-drag-workout]', (e, handle) => {
    if (!e.altKey || (e.key !== 'ArrowUp' && e.key !== 'ArrowDown')) return;
    e.preventDefault();
    const name = handle.closest('[data-routine]')?.dataset.routine;
    if (!name || !Object.hasOwn(state.workouts, name)) return;
    state.workouts = moveWorkout(state.workouts, name, e.key === 'ArrowUp' ? -1 : 1);
    savePlan(); renderPlan();
    [...page.querySelectorAll('[data-routine]')].find(r => r.dataset.routine === name)?.querySelector('[data-drag-workout]')?.focus();
  });
  on(page, 'click', '[data-duplicate]', async () => {
    const from = editing, owner = account.user?.id || null;
    if (!from || !state.workouts[from]) return;
    const name = await promptDialog({ title: 'Duplicate workout', label: 'Name of the copy', transform: capitalizedWorkoutName, input: {autocapitalize:'sentences'}, value: copyName(from, state.workouts), maxLength: 40, ok: 'Duplicate', validate: (v) => nameError(v) });
    if (!name || (account.user?.id || null) !== owner || !state.workouts[from]) return;
    const title = capitalizedWorkoutName(name);
    if (Object.hasOwn(state.workouts, title)) { toast('You already have a workout with that name.'); return; }
    createWorkout(title, sanitizeWorkout(structuredClone(state.workouts[from])));
    // Same editor layer, now on the copy (like Rename): Back still returns to the week.
    if (editing === from) { editing = title; renderPlan(); window.scrollTo(0, 0); }
    toast(`Copied ${from} to ${title}.`);
  });
  on(page, 'click', '[data-edit-rest-day]', () => editRestDay());
  on(page, 'click', '[data-new]', async () => {
    const name = await promptDialog({ title: 'New workout', label: 'Name', transform: capitalizedWorkoutName, input: {autocapitalize:'sentences'}, placeholder: 'e.g. Push day', maxLength: 40, ok: 'Create', validate: (v) => nameError(v) });
    if (!name) return;
    const title = capitalizedWorkoutName(name);
    planPane = 'workouts';
    createWorkout(title);
    openEditor(title);
  });
  on(page, 'click', '[data-rename]', async () => {
    const from = editing;
    const to = await promptDialog({ title: 'Rename workout', label: 'Name', transform: capitalizedWorkoutName, input: {autocapitalize:'sentences'}, value: from, maxLength: 40, validate: (v) => nameError(v, from) });
    if (!to || capitalizedWorkoutName(to) === from) return;
    const name = capitalizedWorkoutName(to);
    // Rebuild the object so the routine keeps its position in the list.
    const next = {};
    Object.keys(state.workouts).forEach((k) => { next[k === from ? name : k] = state.workouts[k]; });
    state.workouts = next;
    renameInSchedule(state.schedule, from, name);
    if (state.settings.weekPlan) state.settings.weekPlan = renameInWeekPlan(state.settings.weekPlan, from, name);
    if (state.settings.rotation?.cycle?.includes(from)) { state.settings.rotation = { ...state.settings.rotation, cycle: state.settings.rotation.cycle.map(n => n === from ? name : n) }; saveSettings(); }
    const { deleted, restored } = planTombstones();
    setPlanTombstones([...new Set([...deleted, from])].filter((n) => n !== name), [...new Set([...restored.filter((n) => n !== from), ...(deleted.includes(name) ? [name] : [])])]);
    editing = name;
    if (Object.hasOwn(state.settings.workoutBadges || {}, from)) {
      const badges = { ...state.settings.workoutBadges, [name]: state.settings.workoutBadges[from] };
      delete badges[from];
      state.settings.workoutBadges = badges;
      saveSettings();
    }
    renameRunningWorkout(from, name);
    savePlan({ deliberateRemoval: true });
    toast('Renamed. Past logs keep the old name.');
  });
  on(page, 'click', '[data-delete]', async () => {
    const name = editing;
    if (!(await confirmDialog(`“${name}” will be removed from your plan. Your workout history stays.`, { title: 'Delete workout?', ok: 'Delete', danger: true }))) return;
    closeEditor();
    deleteWorkout(name);
    toast('Workout deleted.');
  });
  on(page,'click','[data-remove]',async(event,button)=>{
    const {l,i}=exerciseOf(button),routine=editing,owner=account.user?.id||null;
    if(!l||i<0)return;
    const exercise=l[i],snapshot=JSON.stringify(exercise);
    if(!await confirmDialog(`Remove “${exerciseDisplayName(exercise.name)}” from this workout? Your logged sets and records stay saved.`,{title:'Remove exercise?',ok:'Remove',cancel:'Keep exercise',danger:true}))return;
    if(editing!==routine||(account.user?.id||null)!==owner)return;
    const current=list(),index=current?.findIndex(e=>e.name===exercise.name)??-1;
    if(index<0||JSON.stringify(current[index])!==snapshot){toast('Exercise changed. Try again.');return;}
    const [removed]=current.splice(index,1);
    const returningToRoutine=closeExerciseEditor();
    savePlan({deliberateRemoval:true});
    await returningToRoutine;
    toast('Removed '+exerciseDisplayName(removed.name)+'.',{placement:'top',action:{label:'Undo',onClick:()=>{
      if((account.user?.id||null)!==owner)return;
      const r=state.workouts[routine];if(!r||r.some(e=>sameExercise(e.name,removed.name)))return;
      r.splice(Math.min(index,r.length),0,removed);savePlan();
    }}});
  });
  on(page,'click','[data-warmup-count]',(event,button)=>{
    const {l,i}=exerciseOf(button); if(!l || i<0) return;
    const ex=l[i],step=ex.unilateral ? 2 : 1;
    ex.warmupSets=Math.max(step,Math.min(step*6,ex.warmupSets+Number(button.dataset.warmupCount)*step));
    savePlan();
  });
  on(page, 'click', '[data-sets]', (e, b) => {
    const { l, i } = exerciseOf(b);
    if (!l || i < 0) return;
    const ex = l[i], step = ex.unilateral ? 2 : 1;
    ex.sets = Math.max(step, Math.min(MAX_SETS * step, ex.sets + +b.dataset.sets * step));
    savePlan();
    // Announce only the change the user made (the counters themselves are silent).
    const status = $('planStatus');
    if (status) status.textContent = `${ex.name}: ${displaySets(ex)} ${ex.unilateral ? 'sets per side' : 'sets'}`;
  });
  on(page, 'click', '[data-jump-exercises]', () => {
    const search = $('exSearch');
    search?.focus({ preventScroll: true });
    search?.scrollIntoView({ block: 'center' });
  });
  on(page, 'keydown', '[data-drag]', (event, button) => {
    if (!event.altKey || !['ArrowUp', 'ArrowDown'].includes(event.key)) return;
    event.preventDefault();
    const { l, i } = exerciseOf(button), step = event.key === 'ArrowUp' ? -1 : 1;
    if (!l || i < 0 || i + step < 0 || i + step >= l.length) return;
    const name = l[i].name;
    const top = button.getBoundingClientRect().top;
    const originalNext=l[i+1]?.name;
    l.splice(i + step, 0, l.splice(i, 1)[0]);
    savePlan();
    if (button.isConnected) window.scrollTo(0, window.scrollY + button.getBoundingClientRect().top - top);
    movedExercise(editing,name,i,originalNext,`Moved ${step < 0 ? 'up' : 'down'}: ${name}.`);
  });
  on(page, 'click', '[data-choice]:not([data-choice=form])', async (event, button) => {
    if (['exercise-equipment','attachment','grip'].includes(button.dataset.choice)) {
      const {l,i}=exerciseOf(button);
      if(!l||i<0)return;
      const ex=l[i],snapshot=JSON.stringify(ex),routine=editing,owner=account.user?.id||null;
      const field=button.dataset.choice;
      let result;
      if(field==='attachment'){
        const value=await chooseAttachment(button,ex);
        if(!value)return;
        const family = exerciseFamily(ex.name);
        // One-hand attachments (D-handle, cuffs, cable strap) mean the one-arm version;
        // bars and double handles mean both arms.
        const arms = attachmentArms(ex.name, value), wantOne = arms ? arms === 'one' : !!ex.unilateral;
        if (family?.name === 'Cable Curl' && arms){
          const one=wantOne;
          result={exercise:{...ex,name:'Cable Curl',unilateral:one,sides:one?'both':undefined,sets:displaySets(ex)*(one?2:1),attachment:value}};
          if(ex.warmupSets)result.exercise.warmupSets=Math.ceil(ex.warmupSets/(ex.unilateral?2:1))*(one?2:1);
          if(l.some(item=>item!==ex && item.name==='Cable Curl')){toast('Cable Curl is already in this routine.');return;}
        }else{
        const variant = wantOne !== !!ex.unilateral && family?.variants.find(v => !!v.unilateral === wantOne);
        result = variant ? changeExerciseVariant(ex, variant.name, l) : {exercise: {...ex}};
        if (!variant && arms) {
          const oneArm = wantOne;
          const multiplier = oneArm ? 2 : 1;
          if (oneArm !== !!ex.unilateral) {
            result.exercise.unilateral = oneArm;
            result.exercise.sides = oneArm ? 'both' : undefined;
            result.exercise.sets = displaySets(ex) * multiplier;
            result.exercise.warmupSets = Math.ceil((ex.warmupSets || 0) / (ex.unilateral ? 2 : 1)) * multiplier;
          }
        }
        }
        if (!result.error) {
          result.exercise.attachment = attachmentFor(result.exercise.name, value);
          if (!setupPositions(result.exercise.name,value,result.exercise.unilateral).includes(ex.grip)) delete result.exercise.grip;
          if (ex.attachment === 'liftingstraps') result.exercise.straps = true;
        }
      }else if(field==='grip'){
        const value=await chooseGrip(button,ex);
        if(!value)return;
        result={exercise:{...ex,grip:gripFor(ex.name,value)}};
      }else{
        const next=await chooseMovementVersion(button,movementFor(ex.name),CATALOG.find(e=>sameExercise(e.name,ex.name)),true,undefined,entry=>sameExercise(ex.name,entry.name)||canAddExercise(entry));
        if(!next)return;
        result=changeMovement(ex,next.name,l);
        if (result.exercise && !sameExercise(ex.name,next.name)) delete result.exercise.grip;
      }
      if(editing!==routine||(account.user?.id||null)!==owner||!button.isConnected)return;
      if(result.exercise && !await completePlanSetup(button,result.exercise))return;
      if(editing!==routine||(account.user?.id||null)!==owner||!button.isConnected)return;
      const current=exerciseOf(button);
      if(current.i<0||JSON.stringify(current.l[current.i])!==snapshot){toast('Exercise changed. Choose again.');return;}
      if(result.error){toast(result.error);return;}
      const top=button.getBoundingClientRect().top;
      current.l[current.i]=result.exercise;
      if (exerciseEditor) exerciseEditor.name = result.exercise.name;
      savePlan();renderPlan();
      const next=[...page.querySelectorAll('[data-ex]')].find(row=>row.dataset.ex===result.exercise.name)?.querySelector(`[data-choice="${field}"]`);
      next?.focus({preventScroll:true});
      if(next)window.scrollBy(0,next.getBoundingClientRect().top-top);
      return;
    }
    if (button.dataset.choice === 'variant') {
      const { l, i } = exerciseOf(button);
      if (!l || i < 0) return;
      const ex = l[i], family = exerciseFamily(ex.name), routine = editing, owner = account.user?.id || null;
      if (!family) return;
      const snapshot = JSON.stringify(ex);
      const chosen = await chooseOption({ trigger: button, title: 'Exercise version', subtitle: family.name,
        selected: family.variants.find(v => v.unilateral === !!ex.unilateral)?.name,
        options: family.variants.map(v => ({ value: v.name, label: sideLabel(v, family), description: v.unilateral && v.equipment === 'plate-loaded machine' ? family.limb==='leg'?'Machine must support single-leg use':'Independent arms required' : '' })) });
      if (!chosen || editing !== routine || (account.user?.id || null) !== owner || !button.isConnected) return;
      const result = changeExerciseVariant(ex, chosen, l);
      if(result.exercise && ex.name==='Cable Curl')result.exercise.name=ex.name;
      if(result.exercise)dropMismatchedAttachment(result.exercise);
      if(result.exercise && !await completePlanSetup(button,result.exercise))return;
      if (editing !== routine || (account.user?.id || null) !== owner || !button.isConnected) return;
      const current = exerciseOf(button);
      if (current.i < 0 || JSON.stringify(current.l[current.i]) !== snapshot) { toast('Exercise changed. Choose its version again.'); return; }
      if (result.error) { toast(result.error); return; }
      const top = button.getBoundingClientRect().top;
      current.l[current.i] = result.exercise;
      if (exerciseEditor) exerciseEditor.name = result.exercise.name;
      savePlan(); renderPlan();
      const next = [...page.querySelectorAll('[data-ex]')].find(row => row.dataset.ex === result.exercise.name)?.querySelector('[data-choice=variant]');
      next?.focus({ preventScroll: true });
      if (next) window.scrollBy(0, next.getBoundingClientRect().top - top);
      if (ex.name !== result.exercise.name) toast('Version updated.');
      return;
    }

    const field = button.dataset.choice;
    if (field === 'equipment'||field==='muscle') {
      const routine=editing,owner=account.user?.id||null;
      const value=await chooseOption({trigger:button,title:field==='muscle'?'Muscle group':'Equipment',selected:field==='muscle'?group:equipment,
        options:(field==='muscle'?GROUP_FILTERS:EQUIPMENT_FILTERS).map(value=>({value,label:value==='All'?'All muscles':field==='equipment'?equipmentLabel(value):value}))});
      if(value===null||editing!==routine||(account.user?.id||null)!==owner||!button.isConnected)return;
      libraryLimit = libraryPageSize;
      if(field==='muscle')group=value;else equipment=value;
      updateLibraryFilters();render($('exResults'),searchResults(list()));
      return;
    }
    const { l, i } = exerciseOf(button), routine = editing, owner = account.user?.id || null;
    if (!l || i < 0) return;
    const exercise = l[i], name = exercise.name;
    const seconds = [...new Set([...REST_OPTIONS, exercise.rest])].sort((a, b) => a - b);
    const value = await chooseOption({ trigger: button, title: field === 'rest' ? 'Rest timer' : 'Set measurement', subtitle: name,
      selected: field === 'rest' ? exercise.rest : measurement(exercise), layout: field === 'rest' ? 'timers' : 'pair',
      options: field === 'rest' ? seconds.map(value => ({ value, label: value ? fmtClock(value) : '30 s minimum', description: value ? 'min : sec' : 'No extra rest' })) : [
        { value: 'reps', label: 'Reps', description: 'Count repetitions' },
        { value: 'seconds', label: 'Seconds', description: 'Time each hold' },
      ],
    });
    if (value === null || editing !== routine || !button.isConnected || (account.user?.id || null) !== owner) return;
    const current = state.workouts[routine]?.find(ex => ex.name === name);
    if (!current) return;
    let undo;
    if (field === 'rest') current.rest = value;
    else if (measurement(current) !== value) {
      const previous = current.target, next = withUnit(value === 'seconds' ? '30' : DEFAULT_TARGET, value);
      current.target = next;
      undo = () => {
        if ((account.user?.id || null) !== owner) return;
        const exercise = state.workouts[routine]?.find(ex => ex.name === name);
        if (!exercise || exercise.target !== next) { toast('Target changed since then.'); return; }
        exercise.target = previous;
        savePlan();
        toast('Measurement restored.');
      };
    }
    else return; // Re-selecting the current unit preserves its custom target.
    savePlan();
    renderPlan();
    if (undo) toast(`${value === 'seconds' ? 'Seconds' : 'Reps'} now: ${name}.`, { action: { label: 'Undo', onClick: undo } });
  });
  on(page, 'change', '[data-field]', (e, input) => {
    const { l, i } = exerciseOf(input);
    if (!l || i < 0) return;
    const ex = l[i];
    const field = input.dataset.field;
    if (field === 'unilateral') {
      // Keep the number of sets per side when switching.
      ex.sets = input.checked ? ex.sets * 2 : Math.max(1, Math.round(ex.sets / 2));
      if (ex.warmupSets) ex.warmupSets = input.checked ? Math.min(12,ex.warmupSets * 2) : Math.max(1,Math.round(ex.warmupSets / 2));
      ex.unilateral = input.checked;
      if (input.checked) ex.sides = 'both'; else delete ex.sides;
      dropMismatchedAttachment(ex);
    } else if (field === 'target') ex.target = withUnit(input.value, measurement(ex));
    else if (field === 'warmup') ex.warmupSets = input.checked ? (ex.unilateral ? 2 : 1) : 0;
    else if (field === 'superset') ex.supersetNext = input.checked;
    else ex[field] = input.value.trim().slice(0, field === 'note' ? 200 : 20);
    savePlan();
  });
  on(page,'click','[data-favorite]',(_,btn)=>{
    const list=new Set(state.settings.favoriteExercises || []),name=btn.dataset.favorite;
    if(list.has(name))list.delete(name);else list.add(name);
    state.settings.favoriteExercises=[...list];saveSettings();renderPlan();
  });
  on(page,'click','[data-library-more]',()=>{
    const results = $('exResults');
    const firstNew = results.querySelectorAll('[data-library-key]').length;
    libraryLimit += libraryPageSize;
    render(results, searchResults(list()));
    results.querySelectorAll('[data-library-key]')[firstNew]?.focus();
  });
  on(page,'click','[data-reset-library]',()=>{
    libraryLimit = libraryPageSize;
    group='All';equipment='All equipment';updateLibraryFilters();render($('exResults'),searchResults(list()));$('exSearch')?.focus({preventScroll:true});
  });
  on(page, 'input', '#exSearch', (_event, input) => {
    libraryLimit = libraryPageSize;
    query = input.value;
    page.querySelector('[data-clear-ex-search]').hidden = !query;
    render($('exResults'), searchResults(list()));
  });
  on(page, 'click', '[data-clear-ex-search]', () => {
    const input = $('exSearch');
    input.value = '';
    input.dispatchEvent(new Event('input', {bubbles: true}));
    input.focus();
  });
  const add = (entry) => {
    const {name} = entry;
    const l = list();
    if (!l) return;
    if (l.some((x) => sameExercise(x.name, name))) return;
    const setup = defaultExerciseSetup(entry);
    if (needsSetup(setup)) return;
    l.push(setup);
    savePlan();
    toast(exerciseDisplayName(name) + ' added.');
  };

  on(page, 'click', '[data-exercise-guide]', async (_,button) => {
    const guideName = button.dataset.exerciseGuide;
    const selectedRow = button.closest('[data-ex]');
    const setup = selectedRow && list()?.find(entry => sameExercise(entry.name,selectedRow.dataset.ex));
    const selectButton = button.parentElement.querySelector('[data-library-key]');
    const item = selectButton && libraryRows.get(selectButton.dataset.libraryKey);
    if (!item) { await openExerciseGuide({exerciseId:guideName, trigger:button, setup}); return; }
    const routine = editing, owner = account.user?.id || null, filter = searchExerciseGuide('',{group,equipment});
    const enabled = new Set(filter.map(guideCatalogEntry));
    const allowed = entry => enabled.has(guideCatalogEntry(entry.name)) && !variantAlreadyIn(list() || [],entry);
    await openExerciseGuide({
      exerciseId:item.name, trigger:button, allowed,
      async onSelect(id, previewAttachment) {
        const entry = guideCatalogEntry(id);
        if (editing !== routine || (account.user?.id || null) !== owner || !allowed(entry)) return;
        const requested = previewAttachment || (sameExercise(entry.name,item.name) ? item.attachment : null);
        const attachment = requested && acceptsGuideAttachment(entry,requested) ? requested : null;
        const choice = await configureLibraryExercise(button, {...exactEntry(entry), attachment}, allowed);
        if (choice && button.isConnected && editing === routine && (account.user?.id || null) === owner && allowed(choice)) add(choice);
      },
    });
  });

  on(page, 'click', '[data-add], [data-library-versions]', async (_event, button) => {
    const more = button.dataset.libraryVersions;
    const result = libraryRows.get(more || button.dataset.libraryKey);
    if (!result || (!more && button.getAttribute('aria-disabled') === 'true')) return;
    const routine = editing, owner = account.user?.id || null;
    const allowed = entry => canAddExercise(entry) && !variantAlreadyIn(list() || [], entry);
    const base = movementFor(result.name);
    const item = more ? {...result, exact: false, attachment: undefined, movement: {...base, variants: base.variants.filter(entry =>
      entry.name !== result.name && (equipment === 'All equipment' || entry.equipment === equipment))}} : result;
    const selected = await configureLibraryExercise(button, item, allowed);
    if (!selected || editing !== routine || (account.user?.id || null) !== owner || !button.isConnected) return;
    if (allowed(selected)) add(selected);
  });
}

/** Re-render after a data change, but not while the user is typing in the editor. */
export function onPlanUpdated() {
  const page = $('page-plan');
  if (!page.classList.contains('active')) return;
  const focused = document.activeElement;
  const typing = focused && page.contains(focused) && focused.matches('input:not([type=checkbox]), select, textarea');
  if (typing && focused.id !== 'exSearch') return;
  const keepSearch = focused && focused.id === 'exSearch';
  const scroll = window.scrollY;
  // Adding a card grows the routine above the picker. Preserve the visible
  // control's position, rather than restoring a now-stale absolute scrollY.
  const picker = page.querySelector('.add-ex');
  const visible = element => {
    const rect = element.getBoundingClientRect();
    return rect.height > 0 && rect.bottom > 0 && rect.top < window.innerHeight;
  };
  const anchor = picker?.contains(focused) && visible(focused) ? focused
    : [...(picker?.querySelectorAll('#exSearch, [data-add], [data-create-exercise]') || [])].find(visible);
  const top = anchor?.getBoundingClientRect().top;
  const pickerTop = anchor && picker?.getBoundingClientRect().top;
  renderPlan();
  const stable = anchor?.isConnected ? anchor : anchor && picker?.isConnected ? picker : null;
  const previousTop = stable === anchor ? top : pickerTop;
  window.scrollTo(0, stable ? window.scrollY + stable.getBoundingClientRect().top - previousTop : scroll);
  if (keepSearch) $('exSearch')?.focus({ preventScroll: true });
}

export function onPlanShown() { if (planPane === 'workouts') loadSharing('workouts'); }
