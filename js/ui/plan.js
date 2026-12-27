import { focusPanel } from './setup-focus.js';
import { loggingHint, withLoggingSides } from '../domain/exercise-logging.js';
import { exactEntry, canAddExercise, configureLibraryExercise, chooseAttachment, chooseGrip, completeGrip, defaultExerciseSetup, libraryMatches, libraryResult, chooseLibraryFilter, popularExerciseEntries, recentExerciseEntries } from './exercise-picker.js';
import { setupArtwork, exerciseGuideButton, openExerciseGuide } from './exercise-guide.js';
import { guideCatalogEntry } from '../domain/exercise-guide-data.js';
import { acceptsGuideAttachment, searchExerciseGuide } from '../domain/exercise-guide-search.js';
import { movementFor, movementVersions, equipmentLabel, changeMovement } from '../domain/movement-groups.js';
import { ATTACHMENTS, attachmentArms, needsNewAttachment, attachmentFor, attachmentLabel, positionTitle, needsGrip, needsSetup, withPlannedPlacement, loggingPositions, setupAttachments, gripFor, gripLabel } from '../domain/attachments.js';
import { streakBadge } from './streak.js';
import { dayUnset, setRestDay, missingAttachments, incompleteSetups, attentionCount, paintPlanDot, initPlanAttention } from './plan-attention.js';
import { measurement, targetValue, withUnit } from '../domain/measurement.js';
import { exerciseFamily, sideLabel, changeExerciseVariant, variantAlreadyIn } from '../domain/exercise-families.js';
import { exerciseDisplayName, exerciseId, sameExercise, workoutExerciseTitle } from '../domain/exercises.js';
// Plan: weekly schedule, routine library and the routine editor.
import { sharedRoutinesPanel, loadSharing } from './sharing.js';
import { $, html, raw, render, replaceContent, on, toast } from '../core/dom.js';
import { DOW, fmtClock, mondayIndex, addDays, parseYmd, MONTHS_SHORT, ymd } from '../core/dates.js';
import { animateViewArrival, go, pushLayer, switchSectionTab } from '../core/router.js';
import { emit, listen, read, write } from '../core/store.js';
import { state, savePlan, saveSettings, createWorkout, deleteWorkout, planTombstones, setPlanTombstones, restImage } from '../state.js';
import { editRestSound } from './rest-sound-editor.js';
import { restSound } from '../domain/rest-sounds.js';
import { editRestDay } from './rest-day-editor.js';
import { capitalizedWorkoutName, sanitizeWorkout, workoutBadge, displaySets, workoutSummary, renameInSchedule, MAX_SETS, DEFAULT_TARGET, copyName, moveWorkout, progressionHint, supersetLinks, weeklyMuscleSets } from '../domain/plan.js';
import { baseLift } from '../domain/set-setup.js';
import { loadHistoryRows, weightPickerOptions } from '../domain/weight-picker.js';
import { catalogueRegionLabels, CATALOG } from '../domain/catalog.js';
import { account } from '../cloud/sync.js';
import { PROGRESSION_INCREMENTS, trainingIncrease } from '../domain/settings.js';
import { segTabs, updateSegTabLabel } from './seg-tabs.js';
import { locationById } from '../domain/locations.js';
import { COMMON_PLATES, cleanMachineLoads, cleanLoadEquipment, gymPlateInventory } from '../domain/load-equipment.js';
import { loadValues, toKg, fromKg } from '../domain/load-values.js';
import { exerciseLoad } from '../domain/exercise-loads.js';
import { isSelectableGuideExercise } from '../domain/exercise-guide-data.js';
import { plateFields, readPlateFields, savedPlateList } from './plate-picker.js';
import { actionSheet, confirmDialog, promptDialog, openSheet } from './sheet.js';
import { rotationOn, saveRotation } from './rotation.js';
import { MAX_ROTATION } from '../domain/rotation.js';
import { weekPlanOn, saveWeekPlan } from './week-plan.js';
import { freestyleOn, pickWeekDay, copyLastWeek, weekPicks, lastWeekPicks, weekSchedule, weekKey, renameInWeekPlan, MAX_WEEKS_AHEAD } from '../domain/week-plan.js';
import { getActive, openSession, renameRunningWorkout } from './session.js';
import { icons, navIcons } from './icons.js';
import { choiceField, chooseOption, formChoice, setFormPicker } from './choice.js';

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
const repeatIcon = html`<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M3 11V9a3 3 0 0 1 3-3h14m-3-3 3 3-3 3M21 13v2a3 3 0 0 1-3 3H4m3 3-3-3 3-3"/></svg>`;
const restIcon = html`<svg class="icon schedule-rest" viewBox="0 0 24 24" aria-hidden="true"><path d="M20.7 14.4A9 9 0 0 1 9.6 3.3a9 9 0 1 0 11.1 11.1Z"/></svg>`;
const SCHEDULE_TYPES = [
  {value:'week', label:'Repeat weekly', badge:repeatIcon, description:'Same days each week.'},
  {value:'this-week', label:'Plan by week', badge:navIcons.calendar, description:'Set each week separately.'},
  {value:'rotation', label:'Rotation', badge:icons.list, description:'Advance after each workout.'},
  {value:'freestyle', label:'Freestyle', badge:icons.sparkle, description:'Pick a workout on Today.'},
];
const scheduleChoice = options => chooseOption({ ...options, className:'schedule-choices', layout:'schedule', navigation:'close' });
function scheduleBadge(name) {
  if (!name) return restIcon;
  const badge = workoutBadge(name, state.settings);
  return Array.from(badge).length > 1 ? html`<span class="schedule-initials">${badge}</span>` : badge;
}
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
    ${type.badge}<span><small>Schedule type</small><strong>${type.label}</strong></span>${icons.chevron}</button>`;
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
    value:n, label:scheduleDayTitle(n,when), description:scheduleDayName(slots[n]), badge:scheduleBadge(slots[n]),
  }]);
  const names = Object.keys(state.workouts);
  const canRepeat = mode === 'week' && !weekOffset;
  const isRest = mode === 'this-week' ? weekPicks(before.plan,when)[i] === null : !slots[i] && (before.plan?.on || !dayUnset(i));
  let selected = slots[i] || (isRest ? '' : null);
  const workoutLabel = () => selected === null ? 'Choose a workout or rest' : scheduleDayName(selected);
  const workoutDetail = () => selected ? workoutSummary(state.workouts[selected]) : selected === '' ? 'No workout scheduled' : '';
  const workoutMark = () => selected === null ? icons.dumbbell : scheduleBadge(selected);
  const result = await openSheet({
    title:scheduleDayTitle(i,when), className:'schedule-day-sheet', settleHistory:true, navigation:'close',
    body:html`<span class="field-label">Workout</span>
      <button type="button" class="input choice-trigger schedule-workout-trigger" data-schedule-pick
        aria-haspopup="dialog" aria-expanded="false" aria-label="Workout: ${workoutLabel()}">
        <span class="choice-badge" aria-hidden="true">${workoutMark()}</span>
        <span class="choice-copy"><b data-schedule-workout>${workoutLabel()}</b>
          <small data-schedule-detail${selected === null ? raw(' hidden') : ''}>${workoutDetail()}</small></span>
        <span class="choice-chevron" aria-hidden="true">${icons.chevron}</span>
      </button>
      ${canRepeat ? html`<label class="toggle schedule-repeat">
        <span><b>Repeat weekly</b><small data-schedule-repeat-label>This week only</small></span>
        <input type="checkbox" role="switch" name="repeat" aria-label="Repeat every ${DOW[i]}">
      </label>` : ''}
      <div class="schedule-extra">
        ${Object.hasOwn(overrides,i) ? html`<button type="button" class="link-btn" data-use-weekly>Use weekly plan (${scheduleDayName(before.plan.fixed[i])})</button>` : ''}
        <button type="button" class="link-btn" data-schedule-swap>${icons.swap}Swap with another day</button>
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
        const choice = await scheduleChoice({trigger:pick,title:'Choose workout',subtitle:scheduleDayTitle(i,when),selected,
          options:[...names.map(name=>({value:name,label:name,badge:scheduleBadge(name),
            description:workoutSummary(state.workouts[name])})),{value:'',label:'Rest day',badge:restIcon,description:'No workout scheduled'}]});
        if (choice === null || !pick.isConnected) return;
        selected = choice;
        replaceContent(pick.querySelector('.choice-badge'),html`${workoutMark()}`);
        pick.setAttribute('aria-label', 'Workout: ' + workoutLabel());
        pick.querySelector('[data-schedule-workout]').textContent = workoutLabel();
        const detail = pick.querySelector('[data-schedule-detail]');
        detail.textContent = workoutDetail();
        detail.hidden = false;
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
    j = await scheduleChoice({trigger,title:'Swap with another day',subtitle:scheduleDayTitle(i,when)+' · '+scheduleDayName(slots[i]),options:days(i)});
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
    className:'schedule-batch', settleHistory:true, navigation:'close',
    body:html`${DOW.map((day,i) => formChoice(day,'day'+i,[
      ...(!values[i] ? [['','Nothing planned']] : []),...choices,['rest','Rest day'],
    ],values[i]))}`,
    onMount(sheet) {
      setFormPicker(sheet, picker => scheduleChoice({
        ...picker,
        options:picker.options.map(option => ({...option, badge:!option.value ? icons.minus
          : option.value === 'rest' ? restIcon : scheduleBadge(option.label)})),
      }));
    },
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
    // Only a newly created starter gets this default. Never backfill saved sets.
    const exercises = entries.map(entry => defaultExerciseSetup(withPlannedPlacement(entry)));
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

function routineOptions(name) {
  return html`<button type="button" class="more-trigger" data-routine-options="${name}" aria-label="More options for ${name}" aria-haspopup="dialog">${icons.more}</button>`;
}

function routineRow(name, index, reorderable) {
  const missing = incompleteSetups(name);
  const hint = missing.length === 1
    ? (needsNewAttachment(missing[0]) ? 'Attachment' : positionTitle(missing[0].name)) + ' needed'
    : `${missing.length} incomplete setups`;
  const days = DOW.filter((_,i) => state.schedule[i] === name);
  const schedule = days.length === 7 ? 'Daily' : days.map(d => d.slice(0,3)).join(', ');
  const badge = state.settings.workoutBadges?.[name] ? workoutBadge(name,state.settings) : '';
  return html`<div class="routine-item" data-surface="group" data-key="routine-${name}" data-routine="${name}">
    ${reorderable ? html`<button type="button" class="drag-handle routine-drag" data-drag-workout
      aria-label="${name}: position ${index + 1}. Drag to reorder or use Alt and arrow up or down."
      aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown">${icons.grip}</button>` : ''}
    <button type="button" class="routine" data-edit="${name}">
      <span class="row-main">
        <b class="routine-title">${name}${badge ? html`<span class="routine-mark" aria-hidden="true">${badge}</span>` : ''}</b>
        <small>${workoutSummary(state.workouts[name])}</small>
        ${missing.length ? html`<small class="routine-missing"><i class="plan-warning" aria-hidden="true">!</i>${hint}</small>` : ''}
      </span>
      ${schedule ? html`<span class="routine-days">${schedule}</span>` : ''}
    </button>
    ${routineOptions(name)}
  </div>`;
}

const plateSummary = sizes => sizes === null ? 'Check sizes' : sizes?.length ? sizes.length + ' selected' : 'Exact entry';

function plateEditor({plates, unit, fromEquipment, counts}) {
  const title = html`<header>
    <div><h2>Plates <span>· ${unit}</span></h2>
      <output data-plate-summary>${plateSummary(plates)}</output></div>
    ${fromEquipment ? html`<button class="link-btn" type="button" data-edit-equipment>${icons.edit} Edit equipment</button>` :
      html`<button class="link-btn" type="button" data-plate-select>${plates?.length ? 'Clear' : 'Select all'}</button>`}
  </header>`;
  return fromEquipment ? html`
    <div data-gym-plates>${title}${savedPlateList({plates,unit,counts})}</div>` : html`
    <form data-gym-plates>
      ${title}
      ${plateFields(plates,true)}
      <button class="btn btn-primary" type="submit">Save plates</button>
    </form>`;
}

function updatePlateSelection(form) {
  const sizes = readPlateFields(form);
  form.querySelector('[data-plate-summary]').textContent = plateSummary(sizes);
  form.querySelector('[data-plate-select]').textContent = sizes?.length === 0 ? 'Select all' : 'Clear';
}

function weightsLabel(inventory) {
  return {label:'Weights',hint:inventory.plates ? '' : 'Set up plates'};
}

function refreshPlates(box) {
  const inventory = gymPlateInventory(state.settings);
  updateSegTabLabel(box,1,weightsLabel(inventory));
  render(box.querySelector('[data-key="gym-plates"]'),plateEditor(inventory));
}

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

function weightsTab() {
  const inventory = gymPlateInventory(state.settings);
  const gym = locationById(state.settings.locationId)?.name || 'This gym';
  return {...weightsLabel(inventory),body:html`
    <section class="gym-weights" aria-label="Weights at this gym" data-key="weights-${gymKey()}">
      <div class="weights-top">
        <h2 class="weights-location">${icons.pin} ${gym}</h2>
        <div class="weight-units" role="group" aria-label="Workout display">
          <span>Workout unit</span>
          ${['kg','lb'].map(u=>html`<button type="button" data-workout-unit="${u}" aria-pressed="${String((state.settings.weightUnit || 'kg')===u)}">${u}</button>`)}
        </div>
      </div>
      <section class="card training-plates" data-key="gym-plates">${plateEditor(inventory)}</section>
      <div class="card training-plates weight-tools">
        ${gymLoadFields()}
        <details data-key="dumbbells">${dumbbellFields()}</details>
        <details data-key="machine-loading">
          <summary data-open-machine-load>${weightSummary(icons.sliders,'Stack and bar loading','Pins, add-ons and custom bars')}</summary>
          <div data-loading-editor></div>
        </details>
      </div>
    </section>`};
}

function planPaneBody(pane) {
  if (pane === 'training') return segTabs('training', [
    {label:'Defaults',body:trainingSettings()},
    weightsTab()
  ]);
  if (pane === 'schedule') return html`${scheduleSetupCard()}
    ${scheduleWeek()}
    ${account.statusTone === 'error' && account.status ? html`<p class="hint" role="status" data-key="schedule-sync-error">${account.status}</p>` : ''}`;
  const names = Object.keys(state.workouts);
  return html`<div class="plan-routines-heading"><h2 data-key="mine">Workouts <small>${names.length}</small></h2>
      <button type="button" class="btn btn-primary" data-new data-key="new">${icons.plus} New workout</button></div>
    ${names.length ? html`<div class="routine-list plan-workout-list compact-routines${names.length > 1 ? ' reorderable' : ''}" data-key="routines">
      ${names.map((name,index) => routineRow(name, index, names.length > 1))}
    </div>` : html`<div class="empty-inline" data-key="no-routines"><p>No workouts yet.</p><p class="muted">Create one like Push, Pull, Legs, Upper or Lower.</p></div>`}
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
  const pending = attentionCount();
  return html`
    <header class="top" data-view="week"><h1>${navIcons.plan}<span>Plan</span></h1>
      <div class="top-actions">${streakBadge()}<button type="button" class="icon-btn" data-open-settings aria-label="Settings">${icons.settings}</button></div></header>
    <div class="section-tabs app-section-tabs plan-section-tabs" role="tablist" data-section-tabs="plan" aria-label="Plan sections" data-key="plan-tabs">
      ${[['workouts','My workouts',icons.dumbbell],['schedule','Schedule',navIcons.calendar],['training','Training',icons.bolt]].map(([id,label,icon])=>html`<button type="button" role="tab" id="plan-tab-${id}" data-key="plan-tab-${id}"
        data-plan-pane="${id}" aria-controls="plan-pane-${id}" aria-selected="${planPane === id ? 'true' : 'false'}" tabindex="${planPane === id ? 0 : -1}">${icon}<span>${label}</span>${id==='workouts' && pending ? html`<i class="plan-warning" aria-hidden="true">!</i><span class="sr-only">${pending} incomplete ${pending === 1 ? 'setup' : 'setups'}</span>` : ''}</button>`)}
    </div>
    ${['schedule','workouts','training'].map(pane => html`<section class="plan-pane" id="plan-pane-${pane}" role="tabpanel"
      aria-labelledby="plan-tab-${pane}" data-key="${pane}-pane"${planPane === pane ? '': raw(' hidden')}>
      ${planPane === pane ? planPaneBody(pane) : ''}</section>`)}`;
}

// A one-arm exercise can't keep a bar, and a two-arm one can't keep a single
// handle or cuff: clear it so the Plan reminder asks for a fitting one.
function dropMismatchedAttachment(ex) {
  if (!loggingPositions(ex.name,ex.attachment,ex.unilateral).includes(ex.grip)) delete ex.grip;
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

function planProgression(e) {
  const step = trainingIncrease(state.settings, e);
  const exercise = withLoggingSides(e);
  if (!(step > 0) || measurement(exercise) === 'seconds' || state.settings.deloadWeek) return null;
  const rows = loadHistoryRows(exercise, state.settings, {logs:state.logs,date:ymd()});
  const hint = progressionHint(exercise, rows, step);
  if (!hint) return null;
  const unit = state.settings.weightUnit || 'kg';
  const display = kg => +fromKg(kg,unit).toFixed(2);
  const next = hint.ready
    ? weightPickerOptions(exercise,state.settings,{workingKg:hint.next}).values.find(item=>item.kg >= hint.next-1e-7)?.value
    : hint.last != null ? display(hint.last) : null;
  return {...hint,unit,step:display(step),last:hint.last == null ? null : display(hint.last),
    next:next != null && exerciseLoad(exercise).canWarmup ? next : null};
}

function exerciseRow(e, index, link = {}) {
  const name = workoutExerciseTitle(baseLift(e.name), e.unilateral);
  const hint = planProgression(e);
  const count = displaySets(e);
  const sets = count + (count === 1 ? ' set' : ' sets') + (e.unilateral ? '/side' : '');
  const target = targetValue(e) + (measurement(e) === 'seconds' ? ' s' : ' reps');
  const summary = [sets, target, gripLabel(e), hint?.next ? 'next ' + hint.next + ' ' + hint.unit : ''].filter(Boolean).join(' · ');
  return html`<li class="ex-edit plan-summary-row ${link.out ? 'ss-out' : ''} ${link.in ? 'ss-in' : ''}" data-ex="${e.name}" data-key="ex-${e.name}">
    <span data-ex-position aria-hidden="true">${index + 1}.</span>
    ${exerciseGuideButton(e, { thumbnail:true })}
    <button type="button" class="row-btn plan-exercise-open" data-open-exercise aria-label="Edit ${name}${needsNewAttachment(e) ? ', attachment not picked' : needsGrip(e) ? ', '+positionTitle(e.name).toLowerCase()+' not picked' : ''}"><span class="row-main">${link.out && !link.in ? html`<span class="ss-tag">Superset</span>` : ''}<b>${name}</b><small>${summary}</small></span>${needsSetup(e) ? html`<span class="attn-pop" aria-hidden="true" title="Complete exercise setup">!</span>` : ''}<span class="chev">${icons.chevron}</span></button>
    <button type="button" class="drag-handle exercise-position" data-drag aria-label="Exercise ${index + 1}: ${e.name}. Drag to reorder or use Alt and arrow up or down." aria-keyshortcuts="Alt+ArrowUp Alt+ArrowDown" title="Drag to reorder · Alt + ↑ / ↓">${icons.grip}</button>
  </li>`;
}

// Suggestions use the same last working sets and increment as the session.
function progressionAdvice(e) {
  const hint = planProgression(e);
  if (!hint) return '';
  const {step, top, last, next, ready, unit} = hint;
  const reps = top + (top === 1 ? ' rep' : ' reps');
  const advice = !top ? 'Set a rep target to see your next weight.'
    : ready && next == null ? `You reached ${reps} on every set. Check the available weights at this gym.`
    : last == null ? `Log a working weight. Add ${step} ${unit} once every set reaches ${reps}.`
    : ready ? `You reached ${reps} on every set at ${last} ${unit}.`
    : `Add ${step} ${unit} once you reach ${reps} on every set.`;
  return html`<div class="plan-progress" data-key="progress-hint">
    ${icons.trend}<h3>Progression</h3>
    ${next != null ? html`<strong>${ready ? 'Try' : 'Stay at'} ${next} ${unit}</strong>` : ''}
    <p class="hint progress-hint">${advice}</p>
  </div>`;
}

function trainingOptions(e) {
  const routine = list() || [], index = routine.findIndex(x => x.name === e.name), next = routine[index + 1];
  const manual = e.warmupSets > 0;
  return html`<section class="card target-options" data-key="target-options" aria-label="Exercise options">
    <label class="toggle target-switch" data-key="warmup">
      ${icons.flame}<span>Warm-up${!manual && state.settings.autoWarmup !== false
        ? html`<small>Automatic in Training. Turn on to set your own count.</small>` : ''}</span>
      <input type="checkbox" data-field="warmup" aria-label="Warm-up sets for ${e.name}"${manual ? ' checked' : ''}>
    </label>
    ${manual ? html`<div class="warmup-count" data-key="warmup-count"><span>${e.unilateral ? 'Sets per side' : 'Warm-up sets'}</span>
      <div class="stepper">
        <button type="button" data-warmup-count="-1" aria-label="Fewer warm-up sets for ${e.name}">${icons.minus}</button>
        <output>${e.unilateral ? e.warmupSets / 2 : e.warmupSets}</output>
        <button type="button" data-warmup-count="1" aria-label="More warm-up sets for ${e.name}">${icons.plus}</button>
      </div>
    </div>` : ''}
    ${next ? html`<label class="toggle target-switch superset-toggle" data-key="superset">
      ${icons.swap}<span>Superset<small>With ${exerciseDisplayName(next.name)}</small></span>
      <input type="checkbox" data-field="superset" aria-label="Superset ${e.name} with ${next.name}"${e.supersetNext ? ' checked' : ''}>
    </label>` : ''}
    <label class="field plan-exercise-note" data-key="note"><span>${icons.edit} Exercise note</span>
      <input class="input input-note" data-field="note" value="${e.note}" maxlength="200" placeholder="Seat height, grip…">
    </label>
  </section>`;
}

function availableVersions(e) {
  const versions = [...new Map((movementFor(e.name)?.variants || [])
    .filter(v=>sameExercise(v.name,e.name)||canAddExercise(v))
    .map(v=>[exerciseId(v.name),v])).values()];
  versions.sort((a,b)=>Number(sameExercise(b.name,e.name))-Number(sameExercise(a.name,e.name)));
  return versions;
}

async function pickVersion(ex) {
  const versions = availableVersions(ex);
  const groups = new Map();
  for (const variant of versions) {
    const group = equipmentLabel(variant.equipment,movementFor(ex.name));
    if (!groups.has(group)) groups.set(group,[]);
    groups.get(group).push(variant);
  }
  const tile = variant => {
    const current = sameExercise(variant.name, ex.name);
    return html`<button type="button" data-machine="${variant.name}" aria-pressed="${String(current)}"${current ? raw(' autofocus') : ''}>
      ${setupArtwork('exercise', variant.name, current ? ex.attachment : undefined, {detail:true, grip:current ? ex.grip : undefined})}
      <b>${exerciseDisplayName(variant.name)}</b>
    </button>`;
  };
  const picked = await openSheet({
    title:'Choose a version', className:'version-gallery', settleHistory:true,
    body:html`${[...groups].map(([group,items])=>html`<section><h3>${group}</h3>
      <div class="machine-grid">${items.map(tile)}</div></section>`)}`,
    onMount(sheet,close) {
      on(sheet,'click','[data-machine]',(_,button)=>close(button.dataset.machine));
    },
  });
  return versions.find(v=>v.name===picked && !sameExercise(v.name,ex.name));
}

function equipmentControls(e) {
  const entry = CATALOG.find(x => sameExercise(x.name, e.name));
  const hasVersions = availableVersions(e).length > 1;
  const equipment = entry && equipmentLabel(entry.equipment, movementFor(e.name));
  const canChooseSides = exerciseFamily(e.name)?.variants.length > 1 || !entry;
  const attachment = setupAttachments(e.name, e.unilateral).some(id => !['none','liftingstraps'].includes(id))
    ? choiceField({label:'Attachment',value:needsNewAttachment(e) && !e.attachment ? 'Choose…' : attachmentLabel(e) || ATTACHMENTS.none,
      field:'attachment',context:e.name,attention:needsNewAttachment(e) ? 'Pick the one you use' : ''}) : '';
  const position = positionTitle(e.name);
  const grip = loggingPositions(e.name,e.attachment,e.unilateral).length
    ? choiceField({label:position, value:gripLabel(e) || 'Choose…', field:'grip', context:exerciseDisplayName(e.name),
      attention:needsGrip(e) ? 'Pick a ' + position.toLowerCase() : ''}) : '';

  return html`<section class="card target-equipment" data-key="target-equipment" aria-label="Equipment and setup">
    ${equipment ? html`<div class="equipment-line">
      <h2>${icons.dumbbell}<span>${equipment}</span></h2>
      ${hasVersions ? html`<button class="link-btn target-change" type="button" data-choice="exercise-equipment"
        aria-label="Change equipment or version for ${exerciseDisplayName(e.name)}" aria-haspopup="dialog">${icons.swap} Change</button>` : ''}
    </div>` : ''}
    <div class="exercise-setup">${attachment}${grip}${canChooseSides ? executionControl(e) : ''}</div>
    ${attachment || grip ? focusPanel(e) : ''}
  </section>`;
}

function exerciseEditorView(e) {
  const name = workoutExerciseTitle(baseLift(e.name), e.unilateral);
  const favorite = (state.settings.favoriteExercises || []).includes(e.name);
  const muscles = catalogueRegionLabels(e).join(' · ');
  const timed = measurement(e) === 'seconds';
  const unit = timed ? 'Seconds' : 'Reps';
  // Saving an edit re-renders the controls. Keep the help open so the fields stay under the user's finger.
  const loggingOpen = $('page-plan').querySelector('.plan-logging-hint')?.open;
  return html`<div class="plan-exercise-detail" data-ex="${e.name}" data-key="exercise-detail" data-view="exercise">
    <header class="top editor-top plan-exercise-top">
      <button type="button" class="icon-btn" data-close-exercise aria-label="Back to ${editing}">${icons.back}</button>
      ${exerciseGuideButton(e, { thumbnail:true })}
      <div class="grow">
        <small>${editing}</small>
        <h1 class="h1-sm" tabindex="-1">${name}</h1>
        ${muscles ? html`<p class="plan-exercise-muscles muted">${muscles}</p>` : ''}
      </div>
      <button type="button" class="icon-btn plan-favorite" data-favorite="${e.name}" aria-label="Favorite ${name}"
        title="${favorite ? 'Remove from favorites' : 'Add to favorites'}" aria-pressed="${favorite ? 'true' : 'false'}">${icons.star}</button>
    </header>

    <section class="card target-goals" aria-labelledby="exerciseGoalTitle" data-key="target-goals">
      <div class="target-heading">
        <h2 id="exerciseGoalTitle">${icons.sliders} Set targets</h2>
        <details class="plan-logging-hint"${loggingOpen ? raw(' open') : ''}>
          <summary>How to log ${icons.down}</summary>
          <p class="hint">${loggingHint(withLoggingSides(e))}</p>
        </details>
      </div>
      <div class="ex-edit-fields">
        <div class="field compact"><span>${e.unilateral ? 'Sets / side' : 'Sets'}</span>
          <div class="stepper">
            <button type="button" data-sets="-1" aria-label="Fewer sets for ${e.name}">${icons.minus}</button>
            <output aria-live="off">${displaySets(e)}</output>
            <button type="button" data-sets="1" aria-label="More sets for ${e.name}">${icons.plus}</button>
          </div>
        </div>
        <label class="field compact"><span>${unit}</span>
          <input class="input" data-field="target" value="${targetValue(e)}" maxlength="18" placeholder="${timed ? '30' : DEFAULT_TARGET}">
        </label>
        ${choiceField({label:'Measure', value:unit, field:'measurement', context:e.name})}
        ${choiceField({label:'Rest', value:e.rest ? fmtClock(e.rest) : '30 s minimum', field:'rest', context:e.name})}
      </div>
      ${progressionAdvice(e)}
    </section>
    ${equipmentControls(e)}
    ${trainingOptions(e)}
    <button type="button" class="btn btn-ghost plan-remove-exercise" data-remove aria-label="Remove ${e.name}">${icons.trash} Remove exercise</button>
    <p class="sr-only" role="status" id="planStatus"></p>
  </div>`;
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
    const variants = showVersions && item.exact ? movementVersions(movementFor(item.name), equipment === 'All equipment' ? undefined : equipment)
      .filter(entry => canAddExercise(entry) && entry.name !== item.name && !variantAlreadyIn(list, entry)) : [];
    return html`<div class="exercise-library-result${showVersions && item === results[0] && item.exact ? ' best-match' : ''}" data-key="${key}">
      ${libraryResult(item, key, {complete})}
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

function updateDisplayUnit(section) {
  for (const button of section.querySelectorAll('[data-workout-unit]')) {
    button.setAttribute('aria-pressed',String(state.settings.weightUnit === button.dataset.workoutUnit));
  }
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
  return html`<details data-key="load-equipment">
    <summary>${weightSummary(icons.scale,'Weight units and equipment','Bars, kettlebells and plate counts')}</summary>
    <form data-load-equipment>
      <div class="equipment-pair">
        ${unitChoice('Workout display','display',state.settings.weightUnit || 'kg')}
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

function trainingSettings() {
  const warmupsOn = state.settings.autoWarmup !== false;
  const warmup = state.settings.warmupEveryLift ? 'all' : 'first';
  const increase = state.settings.progressIncreaseKg || 'saved';
  const increaseOn = state.settings.progressSuggestions ?? (state.settings.progressIncreaseKg !== undefined
    ? state.settings.progressIncreaseKg > 0
    : Object.values(state.workouts).some(list => list.some(exercise => exercise.progressKg > 0)));
  const row = (key,icon,label,attr,checked,detail) => html`
    <div class="training-setting" data-key="${key}">
      ${icon}
      <div class="training-description">
        <label for="training-${key}">${label}</label>
        ${detail}
      </div>
      <label class="toggle"><input id="training-${key}" type="checkbox" role="switch" ${attr}${checked ? raw(' checked') : ''}></label>
    </div>`;
  return html`<section class="training-group" aria-labelledby="training-planning">
    <h2 id="training-planning">Workout defaults</h2>
    <div class="card training-settings">
      ${row('warmups',icons.flame,'Automatic warm-ups',raw('data-warmup-enabled'),warmupsOn,
        warmupsOn ? formChoice('Apply to','warmup',[['first','First lift only'],['all','Every lift']],warmup,html` data-plan-warmup`)
          : html`<small>Only use programmed warm-ups</small>`)}
      ${row('progression',icons.trend,'Weight increase',raw('data-increase-enabled'),increaseOn,
        increaseOn ? formChoice('Increase after hitting your rep target','increase',[['saved','Per exercise'],...PROGRESSION_INCREMENTS.filter(Boolean).map(value=>[value,'+' + value + ' kg'])],increase,html` data-plan-increase`)
          : html`<small>No increases suggested</small>`)}
      ${row('deload',icons.dumbbell,'Deload week',raw('data-deload'),state.settings.deloadWeek,
        html`<small>60% of your usual sets</small>`)}
    </div>
  </section>
  <section class="training-group" aria-labelledby="training-live">
    <h2 id="training-live">During a workout</h2>
    <div class="card training-settings">
      ${row('rest-timers',icons.clock,'Rest timers',raw('data-plan-rest-timers'),state.settings.restTimers!==false,
        html`<button type="button" class="training-sound" data-edit-rest-sound>Rest alert · ${restSound(state.settings.restSound).name} ${icons.edit}</button>`)}
      ${row('weight-picker',icons.sliders,'Tap to pick weight and reps',raw('data-plan-weight-picker'),state.settings.weightPicker,
        html`<small>Use the wheel instead of typing</small>`)}
      ${row('suggest-next',icons.copy,'Suggest the same weight',raw('data-suggest-next-weight'),state.settings.suggestNextWeight,
        html`<small>Offer it for the other side or next set</small>`)}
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
      ${routineOptions(name)}
    </header>
    ${list.some(needsSetup) ? html`<p class="attn-note" data-key="attn-note"><span class="attn-pop attn-pulse" aria-hidden="true">!</span><span>Choose the missing attachment, grip or foot placement for each marked exercise.</span></p>` : ''}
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

export function renderPlan() {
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

function openEditor(name, opener = '') {
  if (exerciseEditor) void closeExerciseEditor({restore:false});
  editing = name;
  libraryLimit = libraryPageSize;
  query = '';
  if (!closeEditorLayer) closeEditorLayer = pushLayer(() => {
    const previous = editing;
    closeEditorLayer = null;
    editing = null;
    renderPlan();
    // The list was rebuilt. Restore the actual control, including a renamed
    // workout, without moving the browser's saved scroll position.
    if (opener) {
      const routine = Object.hasOwn(state.workouts, name) ? name : previous;
      $('page-plan').querySelector(`[${opener}="${CSS.escape(routine)}"]`)?.focus({preventScroll:true});
    }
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
  listen('gym:edit-running-plan', async ({detail: name}) => {
    // A resumed workout can be above an exercise detail. Its own Back
    // navigation must settle too, or it scrolls the new editor off screen.
    if (exerciseEditor) {
      const owner = account.user?.id, view = editing;
      await closeExerciseEditor({restore:false});
      if (exerciseEditor || editing !== view || account.user?.id !== owner || !$('page-plan').classList.contains('active')) return;
    }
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
    const mode = await scheduleChoice({trigger:b,title:'Schedule type',selected:was,options:SCHEDULE_TYPES});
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
  on(page, 'click', '[data-edit]', (e, b) => openEditor(b.dataset.edit, 'data-edit'));
  on(page,'change','[data-suggest-next-weight]',(_,input)=>{
    state.settings.suggestNextWeight = input.checked;
    saveSettings();
  });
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
  on(page, 'click', '[data-edit-equipment]', (_, button) => {
    const tabs = button.closest('[data-seg="training"]');
    const field = tabs.querySelector('[data-load-equipment] [name=plates]');
    field.closest('details').open = true;
    field.focus({preventScroll:true});
    field.scrollIntoView({block:'center'});
  });
  on(page,'click','[data-workout-unit]',(_,button)=>{
    const section = button.closest('.gym-weights');
    state.settings.weightUnit = button.dataset.workoutUnit;
    section.querySelector('[data-load-equipment] [name=display]').value = state.settings.weightUnit;
    updateDisplayUnit(section);
    saveSettings();
    toast('Workout display · '+state.settings.weightUnit);
  });
  on(page,'click','[data-plate-select]',(_,button)=>{
    const form = button.form;
    const all = readPlateFields(form)?.length === 0;
    for (const box of form.querySelectorAll('[name=plate]')) box.checked = all;
    form.elements.custom.value = '';
    updatePlateSelection(form);
  });
  on(page, 'input', 'form[data-gym-plates]', (_, form) => updatePlateSelection(form));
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
    const selection = form.closest('.gym-weights').querySelector('form[data-gym-plates]');
    const picked = kg && selection ? readPlateFields(selection) : [];
    if (!picked) { toast('Check the kg plate sizes first.'); return; }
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
    state.settings.weightUnit = data.get('display');
    saveEquipment(profile);
    updateDisplayUnit(form.closest('.gym-weights'));
    // Updating a bar or the workout unit must not discard an unsaved plate selection.
    if (saved.plates || profile.plates) refreshPlates(form.closest('[data-seg="training"]'));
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
  on(page, 'submit', 'form[data-gym-plates]', (event, form) => {
    event.preventDefault();
    const plates = readPlateFields(form);
    if (!plates) {
      toast('Enter plate sizes from 0.1 to 100 kg, with up to two decimal places.');
      return;
    }
    state.settings.gymPlates = plates;
    saveSettings();
    refreshPlates(form.closest('[data-seg="training"]'));
    toast('Gym plates saved.');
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
  on(page, 'click', '[data-routine-options]', async (_, button) => {
    const name = button.dataset.routineOptions;
    const owner = account.user?.id, view = editing;
    const missing = missingAttachments(name).length;
    const available = !!state.workouts[name]?.length && !missing;
    const active = getActive();
    const choice = await actionSheet(button, name, [
      active?.day === name && {key:'resume', label:'Resume workout', icon:icons.play},
      available && !active && {key:'start', label:'Start workout', icon:icons.play},
      !view && {key:'edit', label:'Edit workout', icon:icons.edit,
        detail:missing ? (missing === 1 ? 'Choose an attachment to start' : 'Choose attachments to start') : ''},
      {key:'rename', label:'Rename workout', icon:icons.label},
      {key:'duplicate', label:'Duplicate workout', icon:icons.copy},
      {key:'delete', label:'Delete workout', icon:icons.trash, danger:true},
    ], workoutSummary(state.workouts[name]));
    if (!choice || editing !== view || account.user?.id !== owner || !Object.hasOwn(state.workouts, name)) return;
    if (choice === 'edit') openEditor(name, 'data-routine-options');
    if (choice === 'start' && !getActive()) emit('gym:start-routine', name);
    if (choice === 'resume' && active && getActive()?.key === active.key) openSession(name, active.date, {key:active.key});
    if (choice === 'duplicate') await duplicateRoutine(name);
    if (choice === 'rename') await renameRoutine(name);
    if (choice === 'delete') await deleteRoutine(name);
  });
  async function duplicateRoutine(from) {
    const owner = account.user?.id || null;
    const name = await promptDialog({ title: 'Duplicate workout', label: 'Name of the copy', transform: capitalizedWorkoutName, input: {autocapitalize:'sentences'}, value: copyName(from, state.workouts), maxLength: 40, ok: 'Duplicate', validate: (v) => nameError(v) });
    if (!name || (account.user?.id || null) !== owner || !state.workouts[from]) return;
    const title = capitalizedWorkoutName(name);
    if (Object.hasOwn(state.workouts, title)) { toast('You already have a workout with that name.'); return; }
    createWorkout(title, sanitizeWorkout(structuredClone(state.workouts[from])));
    // Same editor layer, now on the copy (like Rename): Back still returns to the week.
    if (editing === from) { editing = title; renderPlan(); window.scrollTo(0, 0); }
    toast(`Copied ${from} to ${title}.`);
  }
  on(page, 'click', '[data-edit-rest-day]', () => editRestDay());
  on(page, 'click', '[data-new]', async () => {
    const name = await promptDialog({ title: 'New workout', label: 'Name', transform: capitalizedWorkoutName, input: {autocapitalize:'sentences'}, placeholder: 'e.g. Push day', maxLength: 40, ok: 'Create', validate: (v) => nameError(v) });
    if (!name) return;
    const title = capitalizedWorkoutName(name);
    planPane = 'workouts';
    createWorkout(title);
    openEditor(title);
  });
  async function renameRoutine(from) {
    const owner = account.user?.id;
    const to = await promptDialog({ title: 'Rename workout', label: 'Name', transform: capitalizedWorkoutName, input: {autocapitalize:'sentences'}, value: from, maxLength: 40, validate: (v) => nameError(v, from) });
    if (!to || owner !== account.user?.id || !Object.hasOwn(state.workouts, from)) return;
    if (capitalizedWorkoutName(to) === from || Object.hasOwn(state.workouts, capitalizedWorkoutName(to))) return;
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
    if (editing === from) editing = name;
    if (Object.hasOwn(state.settings.workoutBadges || {}, from)) {
      const badges = { ...state.settings.workoutBadges, [name]: state.settings.workoutBadges[from] };
      delete badges[from];
      state.settings.workoutBadges = badges;
      saveSettings();
    }
    renameRunningWorkout(from, name);
    savePlan({ deliberateRemoval: true });
    if (!editing) page.querySelector(`[data-routine-options="${CSS.escape(name)}"]`)?.focus({preventScroll:true});
    toast('Renamed. Past logs keep the old name.');
  }
  async function deleteRoutine(name) {
    const owner = account.user?.id, routine = state.workouts[name];
    if (!(await confirmDialog(`“${name}” will be removed from your plan. Your workout history stays.`, { title: 'Delete workout?', ok: 'Delete', danger: true }))) return;
    if (owner !== account.user?.id || state.workouts[name] !== routine) return;
    if (editing === name) closeEditor();
    deleteWorkout(name);
    toast('Workout deleted.');
  }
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
          if (!loggingPositions(result.exercise.name,value,result.exercise.unilateral).includes(ex.grip)) delete result.exercise.grip;
          if (ex.attachment === 'liftingstraps') result.exercise.straps = true;
        }
      }else if(field==='grip'){
        const value=await chooseGrip(button,ex);
        if(!value)return;
        result={exercise:{...ex,grip:gripFor(ex.name,value)}};
      }else{
        const next = await pickVersion(ex);
        if(!next || !button.isConnected || editing!==routine || (account.user?.id||null)!==owner)return;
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
      if (result.exercise) dropMismatchedAttachment(result.exercise);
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
      const value = await chooseLibraryFilter(button, group, equipment);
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
