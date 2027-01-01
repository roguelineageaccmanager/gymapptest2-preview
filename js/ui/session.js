import { progressShared, setProgressSharing } from '../cloud/activity.js';
import { focusPanel, suggestedSetup } from './setup-focus.js';
import { plannedOn } from '../domain/workout-launch.js';
import { warmupProfile } from '../domain/auto-warmup.js';
import { exerciseLoad } from '../domain/exercise-loads.js';
import { equipmentSpec, gymPlateInventory, withStackStep } from '../domain/load-equipment.js';
import { weightPickerOptions, entryKilograms, loadHistoryRows, warmupOptions, programmedWarmups, progressionLoad } from '../domain/weight-picker.js';
import { fromKg, toKg } from '../domain/load-values.js';
import { baseLift, recordedSetup, setupKey, timerElapsed } from '../domain/set-setup.js';
import { chooseOption } from "./choice.js";
import { attachmentLabel, gripLabel, setupGripLabel, positionTitle, attachmentArms, setupAttachments, loggingPositions, withPlannedPlacement, needsSetup, attachmentFor, gripFor, setupExerciseId } from '../domain/attachments.js';
import { exerciseFamily } from '../domain/exercise-families.js';
import { measurement, isSecondsTarget, isTimedCardioExercise, defaultTarget, withUnit } from '../domain/measurement.js';
import { exerciseDisplayName, exerciseId, isTBarRow, sameExercise, workoutExerciseTitle } from '../domain/exercises.js';
import { equipmentLabel, movementFor, movementVersions, changeMovement } from '../domain/movement-groups.js';
// The workout screen: log sets, smart rest timer, autosave, start/finish.
// Every opened session has its own draft, so editing an old workout never
// touches the one that is running.
import { $, html, fragment, render, replaceContent, appendContent, on, toast, haptic, dismissUndo, reducedMotion } from '../core/dom.js';
import { KEYS, read, write, remove, emit, listen, previewSession } from '../core/store.js';
import { ymd, parseYmd, fmtLong, fmtClock, fmtShort, relativeDay } from '../core/dates.js';
import { animateAddedRows, playMotion, pushLayer } from '../core/router.js';
import { state, saveLogs, saveLastUsed, markSessionsDeleted, createWorkout, setWeight, savePlan, saveSettings, currentStrengthStats } from '../state.js';
import { plateFields, readPlateFields } from './plate-picker.js';
import { locationById } from '../domain/locations.js';
import { sanitizeExercise, sanitizeWorkout, capitalizedWorkoutName, rowCount, REST_DEFAULTS, DEFAULT_REST, defang, deloadWorkout, progressionHint } from '../domain/plan.js';
import { trainingIncrease } from '../domain/settings.js';
import { bestCompletedWeight, trimSets, loggedWorkingSets, usesSideRows, workingSetProgress, sessionKey, newSessionId } from '../domain/logs.js';
import { restState, muscleGroup } from '../domain/rest-timer.js';
import { CATALOG } from '../domain/catalog.js';
import { guideCatalogEntry, guideMuscleLabel } from '../domain/exercise-guide-data.js';
import { actionSheet, confirmDialog, openSheet, promptDialog } from './sheet.js';
import { chooseDaySetup, setupSources, attachmentTiles, chooseAttachment, canAddExercise, completeGrip, defaultExerciseSetup, libraryEntry, pickWorkoutExercise } from './exercise-picker.js';
import { exerciseGuideButton, openExerciseGuide, setupArtwork } from './exercise-guide.js';
import { ITEMS, TIMES, NOTE_MAX, sanitizeEntry, sanitizeNutrition, entrySummary } from '../domain/nutrition.js';
import { icons } from './icons.js';
import { playRestSound, unlockRestAudio } from './rest-sound-editor.js';
import { initWorkoutStatus, publishWorkoutStatus, nativeRestAlerts } from '../workout-notification.js';
import { account } from '../cloud/sync.js';
import { rankSetupKey } from '../domain/ranks.js';
import { openWorkoutRecap } from './workout-recap.js';
import { rankModelEntry } from '../domain/rank-models.js';
import { bodyLoadMode, bodyWeightOn, cleanBodyWeight, hasComparableWeight, simultaneousSides, needsLoggingSides, withLoggingSides } from '../domain/exercise-logging.js';

const displayUnit = () => state.settings.weightUnit === 'lb' ? 'lb' : 'kg';
const showLoad = w => w === '' || w == null ? displayUnit()
  : displayUnit() === 'lb' ? +fromKg(Number(w),'lb').toFixed(5) : w;
function kgLabel(e) {
  const rule = exerciseLoad(e,{historical:!!s?.existing});
  return rule.label.replace('kg',displayUnit()) || (rule.kind === 'band' ? 'Band' : 'Load');
}
const loggedBodyWeight = (e, date) => bodyLoadMode(e.name) ? bodyWeightOn(state.weights, date) : null;

// Keep working loads and assistance separate from the weigh-in in Stats.
function needsBodyLoad(e) {
  const mode = bodyLoadMode(e.name);
  return mode && (mode !== 'context' || (!isSecondsTarget(e.target) && exerciseLoad(e).kind === 'bodyweight'));
}
const weightText = kg => +fromKg(kg,displayUnit()).toFixed(1) + ' ' + displayUnit();
const workoutDateLabel = date => date === ymd() ? 'Today' : fmtShort(date);

function bodyLoadLabel(date) {
  const kg = bodyWeightOn(state.weights,date);
  return html`${icons.scale}<span>Body weight</span><strong>${kg ? weightText(kg) : 'Add weight'}</strong>${kg ? icons.edit : icons.plus}`;
}

function weighField(date, required = false) {
  const unit = displayUnit(), latest = bodyWeightOn(state.weights,date);
  return html`<label class="workout-weigh-field">
    <span class="sr-only">Body weight in ${unit}</span>
    <input class="input" type="number" inputmode="decimal" step="0.1" min="${fromKg(20,unit).toFixed(1)}" max="${fromKg(350,unit).toFixed(1)}"
      name="weighIn" data-unit="${unit}" placeholder="${latest ? +fromKg(latest,unit).toFixed(1) : 'Enter weight'}"${required ? html` required autofocus` : ''}>
    <b>${unit}</b></label>`;
}

function submitWeight(close,sheet) {
  const input = sheet.querySelector('[name=weighIn]');
  if (input && !input.validity.valid) {
    const section = input.closest('details');
    if (section) section.open = true;
    input.reportValidity();
    return;
  }
  const kg = input?.value ? Math.round(toKg(input.valueAsNumber,input.dataset.unit)*10)/10 : null;
  close({kg});
}

async function logWorkoutWeight(card,check) {
  const current = s, exercise = s.exercises[+card.dataset.index];
  const answer = await openSheet({
    title:html`${icons.scale} Body weight`, className:'session-weight-sheet',
    subtitle:exerciseDisplayName(exercise.name) + ' · ' + workoutDateLabel(s.date),
    body:html`${weighField(s.date,true)}
      <p class="muted small">This weigh-in goes to Stats. ${bodyLoadMode(exercise.name) === 'assisted'
        ? 'Log assistance separately.' : 'Log extra weight separately.'}</p>`,
    actions:[{label:'Cancel',tone:'ghost'},{label:check ? 'Log and check set' : 'Log weight',tone:'primary',submit:true,onClick:submitWeight}],
  });
  if (!answer?.kg || s !== current || s.owner !== (account.user?.id ?? null) || !card.isConnected || s.date > ymd()) return;
  setWeight(s.date,answer.kg);
  if (check?.isConnected && !check.checked && !check.disabled) check.click();
}

const DRAFT_STALE_MS = 4 * 3600 * 1000;
const DRAFT_MAX_AGE_MS = 7 * 86400 * 1000;
const ACTIVE_MAX_MS = 12 * 3600 * 1000;
const NEW = 'new:';
const equipmentByExercise = new Map(CATALOG.map(entry => [exerciseId(entry.name), entry.equipment]));

let s = null; // the open session
let closeLayer = null;
let tickTimer = null;
let holdClocks;
let wakeLock = null;
let requestingWakeLockFor = null;

let returnFocus = null;
let starting = false;

/** The workout whose timer is running: { day, date, key, startedAt }. */
export function getActive() {
  const a = read(KEYS.active, null);
  if (!a || typeof a !== 'object') return null;
  if (Date.now() - a.startedAt > ACTIVE_MAX_MS) { remove(KEYS.active); return null; }
  return a;
}

function setActive(a) {
  if (a) write(KEYS.active, a); else remove(KEYS.active);
  if (!a) publishWorkoutStatus(null);
  emit('gym:active-changed');

}

// Only the running session contributes status; previews/old logs cannot replace it.
function syncWorkoutStatus({ requestPermission = false } = {}) {
  if (s?.test) return;
  const a = getActive();
  if (!a) { publishWorkoutStatus(null); return; }
  const before = JSON.stringify(a);
  const here = s?.started && s.key === a.key && s.date === a.date && s.day === a.day;
  let status = a.status || { done: 0, total: 0, exercise: '', restUntil: 0 };
  if (here) {
    const e = restExercise();
    const restUntil = state.settings.restTimers !== false && e && s.anyAt ? liveRest(e).until : 0;
    status = { done: s.progress.done, total: s.progress.total,
      exercise: e ? workoutExerciseTitle(e.name, e.unilateral) : '', restUntil: restUntil > Date.now() ? restUntil : 0 };
    a.rest = { ownerExercise:s.restName, rounds:s.rounds, restBase:s.restBase, doneAt: s.doneAt, anyAt: s.anyAt, selected: s.selected, finished: s.finished };
  }
  if (state.settings.restTimers === false) { status = { ...status, restUntil: 0 }; delete a.rest; }
  let nextWorkout = '';
  const day = new Date(a.date + 'T12:00:00');
  for (let i = 1; i <= 7; i++) { day.setDate(day.getDate() + 1); const name = plannedOn(state, ymd(day)); if (name) { nextWorkout = name; break; } }
  const nextExercise = here ? s.progress.incomplete.find(name => name !== s.selected) || '' : a.status?.nextExercise || '';
  status = { ...status, exercise: workoutExerciseTitle(status.exercise), nextExercise: workoutExerciseTitle(nextExercise) };
  a.status = status;
  if (before !== JSON.stringify(a)) write(KEYS.active, a);
  publishWorkoutStatus({ ...status, restEnabled: state.settings.restTimers !== false, restSound: state.settings.restSound || 'beep', restVibration: state.settings.restVibration !== false, nextWorkout, title: a.day, startedAt: a.startedAt, id: a.date + '|' + a.key }, { requestPermission });
}

const draftId = (day, date, key) => date + '|' + day + '|' + key;

function readDrafts() {
  const drafts = read(KEYS.drafts, {}) || {};
  // The previous app version kept one draft for the open workout.
  const legacy = read(KEYS.draft, null);
  if (legacy && legacy.day && legacy.date && legacy.ex) {
    const active = getActive();
    const key = active && active.day === legacy.day && active.date === legacy.date && active.key ? active.key : NEW + 'legacy';
    const id = draftId(legacy.day, legacy.date, key);
    if (!drafts[id]) drafts[id] = { ...legacy, key };
    write(KEYS.drafts, drafts);
    remove(KEYS.draft);
  }
  return drafts;
}

// Only return the fields a user explicitly opted to share for this session.
// A running workout can be minimized while a different log is being edited.
export function activeProgress(active) {
  const draft = readDrafts()[draftId(active.day,active.date,active.key)];
  if (!draft || draft.startedAt !== active.startedAt) return [];
  return (draft.sessionExercises || draft.quickExercises || []).map(exercise => {
    const {done, total} = workingSetProgress({...exercise,sets:draft.ex[exercise.name] || []});
    return {name:workoutExerciseTitle(exercise.name,exercise.unilateral).slice(0,80),done,total};
  });
}

function writeDraft(id, draft) {
  const drafts = readDrafts();
  if (draft) drafts[id] = draft; else delete drafts[id];
  Object.keys(drafts).forEach((k) => { if (Date.now() - (drafts[k].active || 0) > DRAFT_MAX_AGE_MS) delete drafts[k]; });
  return write(KEYS.drafts, drafts);
}

export function isOpen() { return !!s; }

/** A routine was renamed: the running workout and its drafts follow the new name. */
export function renameRunningWorkout(from, to) {
  // The open workout follows too, so it is saved under the new name and its draft.
  if (s && !s.quick && s.day === from) {
    s.day = to;
    s.draftId = draftId(to, s.date, s.key);
    $('sessionTitle').textContent = to;
  }
  const active = getActive();
  if (active && !active.quick && active.day === from) setActive({ ...active, day: to });
  const drafts = readDrafts();
  let changed = false;
  Object.keys(drafts).forEach((k) => {
    // Keys are date|routine|session and names may contain "|": go by the draft's own routine.
    const prefix = k.slice(0, 11) + from + '|';
    if (drafts[k].quick || drafts[k].day !== from || !k.startsWith(prefix)) return;
    drafts[k.slice(0, 11) + to + '|' + k.slice(prefix.length)] = { ...drafts[k], day: to };
    delete drafts[k];
    changed = true;
  });
  if (changed) write(KEYS.drafts, drafts);
}

/**
 * Opens a workout. Without options it resumes the running session of that
 * workout and date, else edits the latest logged one, else starts a new one.
 * `key` edits a specific logged session; `fresh` starts a new one instead of
 * editing a logged one (an unsaved new one of this workout and day is continued).
 * Future dates can be previewed in the calendar but not logged.
 */
export function openSession(day, date = ymd(), { key = null, fresh = false, autoStart = false, snapshot = null } = {}) {
  const today = ymd();
  if (date > today) {
    return openFuturePreview(day, date);
  }
  const sameDay = (state.logs[date] || []).filter((x) => x.day === day);
  const active = getActive();
  const activeHere = active && active.day === day && active.date === date ? active : null;
  // The previous app version's running workout has no key: treat it as new.
  if (activeHere && !activeHere.key) { activeHere.key = NEW + 'legacy'; write(KEYS.active, activeHere); }
  let existing = null, sessionRef;
  if (autoStart) {
    if (s || starting || activeHere || date !== today) return;
    sessionRef = NEW + newSessionId();
  } else if (key) {
    existing = sameDay.find((x) => sessionKey(date, x) === key) || null;
    sessionRef = existing || key.startsWith(NEW) ? key : NEW + newSessionId();
  } else if (!fresh && activeHere) {
    existing = sameDay.find((x) => sessionKey(date, x) === activeHere.key) || null;
    sessionRef = activeHere.key;
  } else if (!fresh && sameDay.length) {
    existing = sameDay[sameDay.length - 1];
    sessionRef = sessionKey(date, existing);
  } else {
    // Continue an unsaved new session of this workout and day if there is one.
    const prefix = date + '|' + day + '|' + NEW;
    const drafts = readDrafts();
    const newest = Object.keys(drafts).filter(k => k.startsWith(prefix) && !drafts[k].quick)
      .sort((a, b) => (drafts[b].active || 0) - (drafts[a].active || 0))[0];
    sessionRef = newest ? newest.slice(date.length + day.length + 2) : NEW + newSessionId();
  }
  const id = draftId(day, date, sessionRef);
  const saved = readDrafts()[id];
  const resume = snapshot?.rows ? { ex: snapshot.rows, targets: Object.fromEntries(snapshot.exercises.map(e => [e.name, e.target])) } : saved && saved.ex ? saved : null;
  const quick = !existing && !!(snapshot || resume?.quick || (sessionRef === activeHere?.key && activeHere.quick));

  const routine = state.workouts[day] ? sanitizeWorkout(state.workouts[day]) : null;
  // Deload week (Plan): suggest about 60% of the sets without touching the saved routine.
  const planned = routine && state.settings.deloadWeek ? deloadWorkout(routine) : routine;
  // What the routine says about an exercise, or a sensible guess if it is not in it.
  const meta = (name, target = '') => routine?.find((e) => e.name === name) ||
    { name, cat: CATALOG.find((c) => c.name === name)?.cat || 'other', sets: 1, target, rest: REST_DEFAULTS[name] ?? DEFAULT_REST, note: '' };
  let exercises;
  let addedFromPlan = false;
  if (existing) {
    // Editing: exactly what was logged, in that order (the routine may have changed since).
    exercises = existing.exercises.map((e) => ({ ...meta(e.name, e.target), note:resume?.exerciseNotes?.[e.name] ?? e.note ?? '', bodyWeightKg:e.bodyWeightKg, unilateral:resume?.sideModes?.[e.name] ?? usesSideRows(e), attachment:attachmentFor(e.name,resume?.attachments?.[e.name] ?? e.attachment ?? ''), grip:gripFor(e.name,e.grip), straps:e.straps, target: e.target || '', sets: Math.max(1, e.sets.length) }));
  } else if (quick) {
    exercises = sanitizeWorkout(snapshot?.exercises || resume?.quickExercises || []);
  } else if (Array.isArray(resume?.sessionExercises)) {
    // Keep started rows stable, and append newly planned exercises in plan order.
    exercises = sanitizeWorkout(resume.sessionExercises);
    if (routine) {
      const merged = applyRunningPlan(exercises, planned.map(e=>withLoggingSides({...e,unilateral:usesSideRows(e)})), resume);
      addedFromPlan = JSON.stringify(merged) !== JSON.stringify(exercises);
      exercises = merged;
    }
  } else if (routine) {
    exercises = planned;
  } else {
    // The routine was deleted or renamed: rebuild from the draft.
    const names = resume ? Object.keys(resume.ex) : [];
    if (!names.length) {
      if (activeHere) setActive(null);
      toast('This workout no longer exists.');
      return;
    }
    exercises = names.map((name) => ({ ...meta(name), sets: Math.max(1, (resume.ex[name] || []).length) }));
  }
  if (!existing) exercises = exercises.map(e => {
    const legacyDraft = resume?.ex?.[e.name] && !Object.hasOwn(resume.targets || {}, e.name);
    const target = resume?.targets?.[e.name] ?? (legacyDraft ? (isSecondsTarget(e.target) ? withUnit('8–12','reps') : e.target) : measurement(e) === 'seconds' ? (isSecondsTarget(e.target) ? e.target : defaultTarget(e.name)) : e.target);
    const exercise = {...e,unilateral:resume?.sideModes?.[e.name] ?? usesSideRows(e),target,
      ...(Object.hasOwn(resume?.attachments || {}, e.name) ? {attachment:attachmentFor(e.name,resume.attachments[e.name])} : {})};
    // A new session started from a legacy plan can use the same visible foot
    // default as Quick Add. Existing sets and running drafts keep their setup.
    return resume?.ex?.[e.name] ? exercise : withLoggingSides(withPlannedPlacement(exercise));
  });
  const started = !!(activeHere && activeHere.key === sessionRef);
  s = {
    day, date, key: sessionRef, draftId: id, exercises, existing, quick, owner: account.user?.id ?? null,
    independent: snapshot?.independent || resume?.independent,
    sessionSetupChanges:resume?.sessionSetupChanges || [],
    sessionSwaps:resume?.sessionSwaps || {},
    skippedWarmups:resume?.skippedWarmups || [],
    existingText: existing ? JSON.stringify(existing.exercises) : '', // to see a sync change it meanwhile
    started,
    startedAt: started ? activeHere.startedAt : (resume && Date.now() - (resume.active || 0) < DRAFT_STALE_MS ? resume.startedAt || 0 : 0),
    retro: (!started && date < today) || !!existing,
    // Decided once: only a new workout started today updates "last used" (also after midnight).
    updatesLastUsed: !existing && (started || date === today),
    restName: started ? activeHere.rest?.ownerExercise || activeHere.rest?.selected : null,
    rounds: started && Array.isArray(activeHere.rest?.rounds) ? activeHere.rest.rounds : [],
    restBase: started ? activeHere.rest?.restBase : null,
    doneAt: started ? activeHere.rest?.doneAt || {} : {},
    anyAt: started ? activeHere.rest?.anyAt || 0 : 0,
    selected: started ? activeHere.rest?.selected || null : null, finished: started ? activeHere.rest?.finished || null : null, wasWaiting: false, prs: new Map(),
    // Food and drink before and after (kept with the draft and saved with the workout).
    // A draft records food only for the sides changed in it (a removed entry
    // too), so nothing removed comes back and nothing added elsewhere is hidden.
    ...draftFood(resume, existing),
  };
  returnFocus = document.activeElement;
  previewSession.setItem('gymOpenSession',s.key);
  renderSession(resume);
  $('session').inert = false;
  $('session').hidden = false;
  document.body.classList.add('session-open');
  setBackgroundInert(true);
  $('sessionList').scrollTop = 0;
  closeLayer = pushLayer(() => closeSession(true));
  clearInterval(tickTimer);
  if (s.started) startClock();
  else renderRest();
  if (addedFromPlan) saveDraft();
  $('sessionTitle').focus({ preventScroll: true });
  if (started) showGap(resume?.lastExercise || s.selected);
  if (!autoStart || s.started) void askAboutPlates();
  // Today's one-tap Start already asked to start: skip the plain confirmation.
  if (autoStart && !s.started && !s.retro) {
    unlockAudio();
    const current = s;
    start({ confirmed: true }).then(ok => {
      if (ok && s === current && current.quick && !current.exercises.length)
        $('sessionList').querySelector('[data-quick-exercise]')?.click();
      else if (ok && s === current) void askAboutPlates();
    });
  }
  emit('gym:active-changed');
}

function openFuturePreview(day, date) {
  const exercises = sanitizeWorkout(state.workouts[day] || []).map(withLoggingSides).map(e=>({...e,target:measurement(e)==='seconds' && !isSecondsTarget(e.target)?defaultTarget(e.name):e.target}));
  if (!exercises.length) { toast('This routine has no exercises yet.'); return; }
  s = { day, date, exercises, preview: true, existing: null, started: false, startedAt: 0,
    retro: false, updatesLastUsed: false, doneAt: {}, anyAt: 0, selected: null, finished: null, wasWaiting: false, prs: {}, nutrition: {}, foodChanged: [] };
  mountWorkoutSample();
}

export function openExerciseTest(workout) {
  if (s) return;
  const exercises = sanitizeWorkout(workout).map(withLoggingSides).map(exercise => ({
    ...exercise, bodyWeightKg:bodyLoadMode(exercise.name) ? 78 : null
  }));
  s = {day:'Exercise test', date:ymd(), exercises, test:true, retro:true, started:false,
    startedAt:0, doneAt:{}, anyAt:0, prs:new Map(), nutrition:{}, foodChanged:[], sessionSetupChanges:[]};
  $('session').setAttribute('data-exercise-test','');
  mountWorkoutSample();
  tickTimer = setInterval(tick, 500);
}

function mountWorkoutSample() {
  returnFocus = document.activeElement;
  renderSession(null);
  $('session').inert = false;
  $('session').hidden = false;
  document.body.classList.add('session-open');
  setBackgroundInert(true);
  $('sessionList').scrollTop = 0;
  closeLayer = pushLayer(() => closeSession(true));
  clearInterval(tickTimer);
  $('sessionTitle').focus({ preventScroll: true });
}

const updatesLastUsed = () => !!s && s.updatesLastUsed;

function previousUse(e) {
  if (s?.test) return null;
  const sets = loadHistoryRows(e,state.settings,{logs:state.logs,date:s?.date,excludeSessionId:s?.existing?.id,
    programmed:!!e.warmupSets && !s?.existing && !s?.retro && !s?.preview});
  return sets.length ? {sets} : null;
}

function snapshotRowSetup(row, exercise, index) {
  const setup = recordedSetup(exercise,row);
  return {...row,setup:{...setup,unilateral:!!setup.unilateral,
    ...(setup.unilateral ? {side:row.setup?.side || (index%2 ? 'R' : 'L')} : {})}};
}

function applyDraftSetup(draft, previous, next, plannedRows) {
  const rows = draft.ex[previous.name] || [];
  // Keep the original setup on typed rows, even before the Done tap.
  const fixed = rows.findLastIndex(enteredSet)+1;
  const oldWidth = previous.unilateral ? 2 : 1, newWidth = next.unilateral ? 2 : 1;
  const remaining = plannedRows === undefined ? Math.ceil((rows.length-fixed)/oldWidth)
    : Math.max(0,Math.ceil(plannedRows/newWidth)-Math.ceil(fixed/oldWidth));
  const reference = previousUse(next)?.sets || [];
  const future = Array.from({length:remaining * newWidth}, (_,i) =>
    snapshotRowSetup({w:reference[i]?.w ?? '',r:reference[i]?.r ?? '',done:false},next,i));
  draft.ex[previous.name] = [...rows.slice(0,fixed).map((row,i)=>snapshotRowSetup(row,previous,i)),...future];
  const warmups = (draft.warmups?.[previous.name] || []).map((row,i) =>
    enteredWarmup(row) ? snapshotRowSetup(row,previous,i) : {w:'',r:'',done:false});
  if (draft.warmups) draft.warmups[previous.name] = loggedWorkingSets(warmups,previous.unilateral);
}

// Ignore automatic prefills. A typed set, even before its checkmark, and
// a paused or running hold belong to the workout already in progress.
const enteredSet = row => row.done || row.note || row.clock?.since || row.clock?.elapsed ||
  (row.touched && (row.w || row.r));
const fixedWarmup = row => row && (row.done || row.note || row.manualWeight ||
  (!row.auto && (row.w !== '' || row.r !== '')));
const enteredWarmup = row => fixedWarmup(row) || (row.touched && row.r);

// Apply the current routine to a running draft without reassigning completed sets.
function applyRunningPlan(previous, routine, draft) {
  const started = e => draft.ex[e.name]?.some(enteredSet) || draft.warmups?.[e.name]?.some(enteredWarmup);
  // A later plan may add the machine already chosen in this workout. Use
  // its active card once so two cards never share the same draft rows.
  const swaps = new Map();
  for (const {name} of routine) {
    const target = draft.sessionSwaps?.[name];
    const replacement = target && previous.find(e => e.name === target);
    if (replacement && target !== name) swaps.set(name, replacement);
  }
  const replacements = new Set([...swaps.values()].map(e => e.name));
  const merged = routine.filter(e => !replacements.has(e.name)).map(next => {
    if (swaps.has(next.name)) return swaps.get(next.name);
    const old = previous.find(e => e.name === next.name);
    if (!old) return withPlannedPlacement(next);
    // Replaying the same legacy plan must not clear a fresh placement on sync.
    if (old.grip) next = withPlannedPlacement(next);
    if (draft.sessionSetupChanges?.includes(old.name)) {
      // Apply the planned counts while keeping the workout-only equipment.
      // Keep the number of rounds when the arm mode differs from the routine.
      const count = n => Math.ceil(n / (next.unilateral ? 2 : 1)) * (old.unilateral ? 2 : 1);
      next = {...next, sets:count(next.sets),
        ...(next.warmupSets ? {warmupSets:Math.min(12,count(next.warmupSets))} : {}),
        attachment:old.attachment, grip:old.grip, unilateral:old.unilateral, sides:old.sides};
    }
    if (needsLoggingSides(old.name) && !!old.unilateral !== !!next.unilateral && draft.ex[old.name]?.length) return old;
    if (started(old) && isSecondsTarget(old.target) !== isSecondsTarget(next.target)) return old;
    const differentSetup = setupKey({...recordedSetup(old),unilateral:!!old.unilateral}) !== setupKey(recordedSetup(next));
    if (differentSetup && (draft.ex[next.name]?.some(row => !row.done && enteredSet(row)) ||
        draft.warmups?.[next.name]?.some(row => !row.done && enteredWarmup(row)))) return old;
    if (differentSetup && draft.ex[next.name]?.length) applyDraftSetup(draft,old,next,rowCount(next));
    for (const [field, count] of [['ex','sets'], ['warmups','warmupSets']]) {
      const rows = draft[field]?.[next.name];
      if (!rows || differentSetup || next[count] === old[count]) continue;
      if (field === 'warmups' && draft.skippedWarmups?.includes(next.name)) continue;
      const lastEntry = rows.findLastIndex(field === 'ex' ? enteredSet : enteredWarmup);
      // Cutting the plan mid-round must leave the other side available.
      // An earlier change of setup can put a left side at an odd index.
      const setup = rows[lastEntry]?.setup;
      const left = lastEntry >= 0 && (setup?.unilateral ?? old.unilateral) &&
        (setup?.side ? setup.side === 'L' : lastEntry % 2 === 0);
      const keep = lastEntry + 1 + (left && rows[lastEntry+1] ? 1 : 0);
      const length = Math.max(next[count] || 0, keep);
      draft[field][next.name] = Array.from({length}, (_, i) => rows[i] || {w:'',r:'',done:false});
    }
    if (draft.targets) draft.targets[next.name] = next.target;
    if (draft.attachments) draft.attachments[next.name] = next.attachment;
    if (draft.sideModes) draft.sideModes[next.name] = !!next.unilateral;
    return next;
  });
  // Removal affects future workouts. Keep work already entered in this one.
  return [...merged, ...previous.filter(old => started(old) && !merged.some(next => next.name === old.name))];
}

function rowsFor(e, resume) {
  // Edits never get pre-filled values: only what was logged (or drafted) is shown.
  const lastUsed = s.existing ? [] : previousUse(e)?.sets || [];
  const drafted = resume?.ex[e.name];
  const logged = s.existing?.exercises.find((x) => x.name === e.name)?.sets;
  const source = drafted || logged || null;
  let n = source?.length || rowCount(e);
  if (e.unilateral && n % 2 && !source?.some(row => row.setup)) n++;
  const rows = [];
  for (let r = 0; r < n; r++) {
    const src = source ? source[r] : lastUsed[r];
    const freshPair = !source && !lastUsed[r] && !lastUsed[r ^ 1] && simultaneousSides(e);
    const data = freshPair ? { links: { w:'open', r:'open' } } : source?.[r];
    rows.push(setRow(e, r, src?.w ?? '', src?.r ?? '', !!source?.[r]?.done, data));
  }
  return rows;
}

function warmupPreferenceKey(exercise,side) {
  const key = [s.owner,baseLift(exercise.name),exercise.attachment || '',exercise.grip || '',!!exercise.unilateral,side];
  if (state.settings.locationId) key.push(state.settings.locationId);
  return 'gymWarmup:'+JSON.stringify(key);
}
function warmupSuggestions(exercise,profile,count,workingRows,source=[]) {
  const sides = exercise.unilateral ? ['L','R'] : [''];
  const rounds = count/sides.length;
  const result = [...source];
  for (const [offset,side] of sides.entries()) {
    const indices = Array.from({length:rounds},(_,i)=>i*sides.length+offset);
    if (indices.every(i=>fixedWarmup(source[i]))) continue;
    // A single saved load must never pin multiple rounds to the same weight.
    const saved = rounds === 1 ? read(warmupPreferenceKey(exercise,side),{}) : {};
    const plan = weightPickerOptions(exercise,state.settings,{
      workingRows, logs:s.test ? null : state.logs, date:s.date, side, programmed:!!exercise.warmupSets,
      preference:saved.from ? saved : undefined,
    });
    const picks = rounds === 1 ? plan.warmups : programmedWarmups(plan,
      indices.map(i=>fixedWarmup(source[i]) ? source[i].w : null));
    for (const [index,i] of indices.entries()) {
      if (fixedWarmup(source[i])) continue;
      const pick = picks[index];
      const load = !plan.estimated && pick?.detail && (plan.stockUnit !== displayUnit() ? pick.detail+' '+plan.stockUnit : pick.detail);
      result[i] = {w:pick ? +pick.kg.toFixed(6) : '',r:source[i]?.r ?? saved.r ?? profile.reps,auto:true,
        ...(load ? {load} : {}),...(plan.workingKg ? {from:plan.workingKg} : {})};
    }
  }
  return result;
}
let plateQuestionOpen = false;
async function askAboutPlates() {
  const current = s;
  if (!current?.started || current.preview || current.retro || current.existing || current.platePromptSeen || plateQuestionOpen ||
      gymPlateInventory(state.settings).plates ||
      state.settings.loadEquipment?.[state.settings.locationId || 'other']?.unit === 'lb' ||
      state.settings.autoWarmup === false ||
      !cards().some(card=>{
        if (!card.querySelector('.warmup-sets tr[data-auto="1"]:not([data-manual-weight]) .d:not(:checked), [data-needs-plates="1"]')) return false;
        const exercise = current.exercises[Number(card.dataset.index)];
        if (!['plate-loaded machine','barbell','smith machine','e-z curl bar'].includes(warmupProfile(exercise)?.equipment)) return false;
        const spec = equipmentSpec(exerciseLoad(exercise),state.settings);
        // A plate list alone cannot fill programmed sets on an unknown bar.
        if (exercise.warmupSets && spec.type === 'bar' && spec.bar == null) return false;
        return (spec.type === 'plates' || spec.type === 'bar') && !spec.plates;
      })) return;
  plateQuestionOpen = true;
  current.platePromptSeen = true;
  try {
    const gym = state.settings.locationId;
    const place = locationById(gym);
    const plates = await openSheet({
      title:'Which plates does your gym have?',
      subtitle:place ? html`${icons.pin}<span>${place.name}</span>` : '',
      className:'session-plates', navigation:'close',
      body:html`<div class="training-plates">
        <div class="session-plate-tools">
          <div><b>Sizes · kg</b><output data-plate-summary>0 selected</output></div>
          <button type="button" class="link-btn" data-plate-select>Select all</button>
        </div>
        ${plateFields([],true)}
      </div>`,
      actions:[
        {label:'Skip for now',tone:'ghost',onClick:close=>close([])},
        {label:html`${icons.check} Save plates`,tone:'primary',submit:true,onClick:(close,sheet)=>{
          const values = readPlateFields(sheet);
          if (values?.length) close(values);
          else {
            sheet.querySelector('.form-status').textContent = values
              ? 'Select a plate size or skip for now.'
              : 'Enter up to 23 sizes from 0.1 to 100 kg, with up to two decimal places.';
            if (!values) sheet.elements.custom.focus();
          }
        }},
      ],
      onMount(sheet) {
        const select = sheet.querySelector('[data-plate-select]');
        const summary = sheet.querySelector('[data-plate-summary]');
        const update = () => {
          const sizes = readPlateFields(sheet);
          summary.textContent = sizes ? sizes.length+' selected' : 'Check sizes';
          select.textContent = sizes?.length === 0 ? 'Select all' : 'Clear';
          sheet.elements.custom.setAttribute('aria-invalid', String(!sizes));
          sheet.querySelector('.form-status').textContent = '';
        };
        sheet.addEventListener('input',update);
        select.onclick = () => {
          const all = readPlateFields(sheet)?.length === 0;
          for (const box of sheet.querySelectorAll('[name=plate]')) box.checked = all;
          sheet.elements.custom.value = '';
          update();
        };
      },
    });
    if (s !== current || !plates || gym !== state.settings.locationId || gymPlateInventory(state.settings).plates ||
        state.settings.loadEquipment?.[gym || 'other']?.unit === 'lb') return;
    state.settings.gymPlates = plates;
    saveSettings();
    // Before the first plate save there may be no automatic rows to update.
    // Reuse resume's eligibility checks and preserve the current working sets.
    if (plates.length) {
      const draft = saveDraft();
      renderSession(draft);
      saveDraft();
    }
  } finally { plateQuestionOpen = false; }
}
function warmupRows(e, resume) {
  const logged=s.existing?.exercises.find(x=>x.name===e.name)?.warmups;
  let source=resume?.warmups?.[e.name] || logged || [];
  const skipped = s.skippedWarmups?.includes(e.name);
  let count=Math.max(s.existing || skipped ? 0 : e.warmupSets || 0,source.length);
  const profile = warmupProfile(e);
  const enabled = profile && !s.preview && !s.retro && !s.existing && state.settings.autoWarmup !== false;
  const first = s.exercises.find(item => warmupProfile(item)?.compound) || s.exercises.find(item => warmupProfile(item));
  const hasPreference = enabled && (e.unilateral ? ['L','R'] : ['']).some(side=>
    Object.keys(read(warmupPreferenceKey(e,side),{})).length>0);
  const suggested = enabled && !count && !skipped && !resume?.ex?.[e.name]?.some(row=>row.done)
    && (state.settings.warmupEveryLift || first === e || hasPreference);
  if (suggested) count = e.unilateral ? 2 : 1;
  if (e.unilateral && count % 2) count++;
  if (!count) return { view:'', offer:enabled };
  // A programmed count opts this lift into suggestions, even when the
  // default is first lift only. Preserve manually requested blank rows.
  if (enabled && !skipped && (suggested || e.warmupSets || source.some(row=>row.auto))) {
    const optional = suggested || (!e.warmupSets && source.every(row=>row.from && !fixedWarmup(row)));
    source = warmupSuggestions(e,profile,count,resume?.ex?.[e.name],source);
    if (optional && source.some(row=>row.w === '')) return {view:'',offer:true,needsPlates:true};
  }
  const canSkip = !s.preview && !s.retro && !skipped;
  return { offer:false, view:html`<section class="session-warmups" aria-label="Warm-up">
    <div class="warmup-head">
      <h4>${icons.flame}<span>Warm-up</span><span class="warmup-count" role="status"></span></h4>
      ${canSkip ? html`<button class="link-btn" type="button" aria-label="Skip warm-up" aria-description="Keeps completed warm-up sets." data-skip-warmup>Skip ${icons.proceed}</button>
        <span class="warmup-complete" hidden>${icons.check} Complete</span>` : ''}
    </div>
    <table class="sets warmup-sets"><thead><tr><th scope="col">Set</th><th scope="col">${setWeightHeading(e)}</th><th scope="col">${isSecondsTarget(e.target) ? 'Seconds' : 'Reps'}</th><th scope="col">Done</th></tr></thead><tbody>${Array.from({length:count},(_,i)=>setRow(e,i,source[i]?.w ?? '',source[i]?.r || '',!!source[i]?.done,source[i],true))}</tbody></table>
  </section>
  <div class="working-caption"><h4>${icons.dumbbell}Working sets</h4>
    <span class="muted warmup-lock-hint">${icons.padlock}<span></span></span>
  </div>` };
}

function setWeightHeading(e) {
  const label = kgLabel(e);
  const unit = displayUnit();
  const compact = {
    'per-dumbbell':unit+' each','per-kettlebell':unit+' each','shared-dumbbell':unit+' shared',
    'one-kettlebell':unit,'bar-included':'Total '+unit,'plates-total':'Plates '+unit,
    'plates-per-side':unit+' / side','stack-per-side':unit+' / side','stack-display':'Stack '+unit,
  }[exerciseLoad(e,{historical:!!s.existing}).convention];
  return compact ? html`<span aria-hidden="true">${compact}</span><span class="sr-only">${label}</span>` : label;
}

function setLabel(e, r) {
  return e.unilateral ? (r % 2 ? 'R' : 'L') + (Math.floor(r / 2) + 1) : String(r + 1);
}

function setRow(e, r, w, reps, done, data = {}, warmup = false) {
  const noLoad = !exerciseLoad(e,{historical:!!s.existing}).canEnterWeight;
  const pickReps = !isSecondsTarget(e.target) && !s.preview && state.settings.weightPicker === true;
  const pickWeight = !noLoad && (displayUnit() === 'lb' || (!s.preview && state.settings.weightPicker === true));
  const label = (warmup ? 'W' : '') + (data?.setup?.side ? data.setup.side + (Math.floor(r/2)+1) : setLabel(e,r));
  const setup = data?.setup || (!warmup && !s.existing && (e.attachment || e.grip)
    ? {...recordedSetup(e), unilateral:!!e.unilateral,...(e.unilateral ? {side:r%2?'R':'L'} : {})}
    : null);

  const clock = data?.clock;
  return html`<tr data-links="${data?.links ? JSON.stringify(data.links) : ''}" data-touched="${data?.touched ? '1' : ''}" data-round="${data?.round || ''}" data-note="${data?.note || ''}" data-has-note="${data?.note !== undefined ? '1' : ''}" data-setup="${setup ? JSON.stringify(setup) : ''}" data-auto="${data?.auto ? '1' : ''}"${data?.manualWeight ? html` data-manual-weight="1"` : ''}${data?.auto && data.load ? html` data-load="${data.load}"` : ''}${data?.auto && data.from ? html` data-from="${data.from}"` : ''} class="set-row${done ? ' done' : ''}"${warmup ? html` data-warmup="true"` : ''}>
    <td>${s.preview ? html`<span class="set-label">${label}</span>` : html`<button type="button" class="set-label set-adjust" data-adjust-set aria-label="Adjust set ${label}">${label}</button>`}<span class="set-round-number" aria-hidden="true" hidden></span></td>
    <td><input class="w" type="number" inputmode="decimal" enterkeyhint="next" step="any" min="0" value="${w}" placeholder="${noLoad ? '–' : 'kg'}" aria-label="${exerciseDisplayName(e.name)}, ${warmup ? 'warm-up ' : ''}set ${label}, ${kgLabel(e)}"${noLoad ? ' readonly' : ''}${pickWeight ? ' hidden' : ''}>
    ${pickWeight ? html`<button type="button" class="weight-pick" data-pick-weight aria-haspopup="dialog"><span class="sr-only">Pick weight for ${label} (${kgLabel(e)}), </span><span data-weight-value>${showLoad(w)}</span></button>` : ''}
    ${warmup ? html`<small class="wu-load"${data?.auto && data.load ? '' : html` hidden`}>${data?.auto && data.load || ''}</small>` : ''}</td>
    <td><input class="r" type="number" inputmode="numeric" enterkeyhint="next" step="1" min="0" value="${reps}" placeholder="${isSecondsTarget(e.target) ? 'sec' : 'reps'}" aria-label="${exerciseDisplayName(e.name)}, set ${label}, ${isSecondsTarget(e.target) ? 'seconds' : 'reps'}"${pickReps ? ' hidden' : ''}>
    ${pickReps ? html`<button type="button" class="weight-pick" data-pick-reps aria-haspopup="dialog"><span class="sr-only">Pick reps for ${label}, </span><span data-weight-value>${reps || 'reps'}</span></button>` : ''}
    ${!warmup && !s.preview && (!s.retro || s.test) && isSecondsTarget(e.target) ? html`<div class="hold-clock" role="group" aria-label="Set ${label} timer" data-since="${clock?.since || 0}" data-elapsed="${clock?.elapsed || 0}" data-cued="${clock?.cued ? '1':''}" data-goal="${parseInt(e.target) || 0}">
      <div class="hold-clock-readout">${icons.clock}<output role="timer" aria-live="off">${fmtClock(Math.floor(timerElapsed(clock)/1000))}</output></div>
      <div class="hold-clock-actions"><button type="button" class="btn btn-soft btn-sm" data-clock-toggle ${done ? html`disabled` : ''}>${clock?.since ? 'Pause' : clock?.elapsed ? 'Resume' : 'Start'}</button>
        <button type="button" class="icon-btn" data-clock-reset aria-label="Reset timer" ${clock?.since || clock?.elapsed ? '' : html`hidden`} ${done ? html`disabled` : ''}><span aria-hidden="true">↺</span></button></div></div>` : ''}</td>
    <td><label class="check"><input type="checkbox" class="d"${done ? ' checked' : ''}${!s.started && !s.retro ? ' disabled' : ''} aria-label="${exerciseDisplayName(e.name)}, set ${label} done"><span aria-hidden="true">${icons.check}</span></label></td>
  </tr>`;
}

// What "Change setup" can offer: another version (equipment), the attachment,
// the grip, and one or both arms. Exercises with none of these get no button.
const sameVersion = (v, e) => setupExerciseId(v.name) === setupExerciseId(e.name) || !!exerciseFamily(v.name)?.members.includes(exerciseId(e.name));
function setupChoices(e) {
  const movement = movementFor(e.name);
  const versions = movement ? movementVersions(movement).filter(v => sameVersion(v, e) || (canAddExercise(v) && !s.exercises.some(x => x !== e && sameVersion(v, x)))) : [];
  const pair = exerciseFamily(e.name);
  const family = pair && new Set(pair.variants.map(v => !!v.unilateral)).size > 1 ? pair : null;
  return { movement, versions, family, attachments: setupAttachments(e.name,e.unilateral), grips: loggingPositions(e.name,e.attachment,e.unilateral) };
}
const canChangeSetup = e => { const c = setupChoices(e); return c.versions.length > 1 || !!c.family || c.attachments.length > 0 || c.grips.length > 0; };

// The swap replaces the exercise. Sets already ticked stay under the old name,
// as their own exercise, so finished work is never lost.
function swapSessionExercise(index, name, draft, routine, selection) {
  const old = s.exercises[index];
  const changed = changeMovement(old, name, s.exercises);
  if (changed.error) { toast(changed.error); return; }
  const useSelection = item => {
    if (!selection) return item;
    return {...item, attachment:attachmentFor(item.name,selection.attachment),
      grip:gripFor(item.name,selection.grip)};
  };
  const next = withLoggingSides(useSelection(changed.exercise)), done = row => row.done;
  const keepFinished = rows => loggedWorkingSets(rows.map(row => row.done ? row : {w:'',r:'',done:false,...(row.setup ? {setup:row.setup} : {})}), old.unilateral);
  if ((draft.ex[old.name] || []).some(done) || (draft.warmups[old.name] || []).some(done)) {
    draft.ex[old.name] = keepFinished(draft.ex[old.name] || []);
    draft.warmups[old.name] = keepFinished(draft.warmups[old.name] || []);
    s.exercises.splice(index + 1, 0, next);
  } else {
    s.exercises.splice(index, 1, next);
    delete draft.ex[old.name]; delete draft.warmups[old.name];
  }
  delete draft.ex[next.name]; delete draft.warmups[next.name];
  // Keep the mapping from the original routine entry across repeated swaps.
  s.sessionSwaps ||= {};
  const source = Object.keys(s.sessionSwaps).find(name => s.sessionSwaps[name] === old.name) || old.name;
  if (source === next.name) delete s.sessionSwaps[source];
  else s.sessionSwaps[source] = next.name;
  const list = state.workouts[s.day];
  let planChanged = false;
  if (routine && list?.includes(routine)) {
    const saved = changeMovement(routine, name, list);
    if (!saved.error) { list[list.indexOf(routine)] = useSelection(saved.exercise); planChanged = true; delete s.sessionSwaps[source]; }
  }
  s.selected = next.name;
  renderSession(draft); saveDraft();
  // savePlan synchronously updates open workouts. Publish only once the
  // replacement and any completed sets are attached to the right cards.
  if (planChanged) savePlan();
  const replacement = cards().find(card => card.dataset.exerciseName === next.name);
  if (replacement) {
    const finished = cards().find(card => card.dataset.exerciseName === old.name);
    if (finished) foldCard(finished,true,false);
    foldCard(replacement,false,false);
    select(replacement);
    replacement.scrollIntoView({block:'nearest'});
  }
  toast('Swapped to ' + exerciseDisplayName(next.name) + '.');
  void askAboutPlates();
  return replacement;
}

// Keep the live setup beside the lift, independent of earlier logged sets.
function sessionSetupArt(e) {
  const {name} = e;
  const {attachment,grip,unilateral} = recordedSetup(e);
  const kit = attachment && attachment !== 'none' && attachmentLabel(e,attachment);
  const position = !needsBodyLoad(e) && loggingPositions(name,attachment,unilateral).includes(grip) && gripLabel({name,grip});
  if (!kit && !position) return '';
  return html`${kit ? html`<span data-session-attachment>${setupArtwork('attachment',attachment)}${kit}</span>` : ''}
    ${position ? html`<span data-session-position>${setupArtwork('exercise',name,attachment || undefined,{grip,closeup:true})}${position}</span>` : ''}
    ${icons.chevron}`;
}

function exerciseMeta(e, setup, target, illustrated) {
  const recorded = recordedSetup(e);
  const position = s.existing ? gripLabel : setupGripLabel;
  const kit = illustrated ? setup : [setup, recorded.attachment !== 'none' ? attachmentLabel(e,recorded.attachment) : '',
    (s.existing || s.preview || !needsBodyLoad(e)) && position({name:e.name,grip:recorded.grip})].filter(Boolean).join(' · ');
  const reps = target ? (isSecondsTarget(e.target) || /[a-z]/i.test(target) ? target : target + ' reps') : '';
  const muscle = !kit && !illustrated && !isSecondsTarget(e.target) && guideCatalogEntry(e.name)?.primaryMuscles.map(guideMuscleLabel).join(', ');
  return html`<p class="${illustrated ? 'ex-metrics' : 'ex-meta'}">${[kit || muscle, reps].filter(Boolean).join(' · ')}</p>`;
}

function nextLoad(e) {
  const step = trainingIncrease(state.settings, e);
  if (!(step > 0) || s.test || s.preview || s.retro || state.settings.deloadWeek || isSecondsTarget(e.target)) return null;
  const hint = progressionHint(e, previousUse(e)?.sets || [], step);
  if (!hint?.ready || !exerciseLoad(e).canWarmup) return null;
  return progressionLoad(e,state.settings,hint);
}

function loadHint(e) {
  const increase = nextLoad(e);
  return increase == null ? '' : html`<p class="ex-load-hint" data-load-hint>Suggested load · ${increase} ${kgLabel(e)}</p>`;
}

function renderSession(resume) {
  // Replacing a focused number input fires change synchronously while the
  // previous cards still have the old indices. Its latest input was drafted.
  const current = s;
  current.rendering = true;
  try { paintSession(resume); } finally { current.rendering = false; }
}

function paintSession(resume) {
  const expanded = new Set(cards().filter(c=>!c.classList.contains('folded')).map(c=>c.dataset.exerciseName));
  $('session').classList.toggle('session-preview', !!s.preview);
  $('sessionMain').closest('footer').hidden = !!s.preview;
  $('sessionTitle').textContent = s.day;
  $('sessionDate').textContent = s.date === ymd() ? 'Today' : fmtLong(s.date);
  replaceContent($('sessionList'), html`
    ${s.preview ? html`<p class="banner-note preview-note">Read-only preview · available ${relativeDay(parseYmd(s.date))}</p>` : s.test ? html`<p class="banner-note">Practice logging. Sets reset when you close this workout.</p>` : ''}
    ${s.existing ? html`<p class="banner-note">You are editing the workout saved on ${fmtShort(s.date)}. Saving replaces it.</p>` : ''}
    ${s.exercises.map((e, i) => {
      const cardio = isTimedCardioExercise(e.name) && isSecondsTarget(e.target);
      const seconds = Number.parseInt(e.target, 10);
      const target = cardio && /^\d+ s$/.test(e.target) ? fmtClock(seconds) : e.target;
      const equipment = equipmentByExercise.get(exerciseId(e.name));
      const label = equipmentLabel(equipment, movementFor(e.name));
      const setup = equipment === 'plate-loaded machine' || isTBarRow(e.name) || label === 'Weight stack' ? label : '';
      const art = !s.preview && !s.existing && sessionSetupArt(e);
      const warmup = warmupRows(e,resume);
      const partner = e.supersetNext ? s.exercises[i+1] : s.exercises[i-1]?.supersetNext ? s.exercises[i-1] : null;
      return html`
      <article class="ex-card" data-index="${i}" ${setup ? html`aria-label="${exerciseDisplayName(e.name)}"` : html`aria-labelledby="ex-title-${i}"`}>
        <div class="ex-head">
          ${exerciseGuideButton(e, { thumbnail:true })}
          <div class="ex-title">
            <h3 id="ex-title-${i}"><button type="button" class="exercise-title-link" ${s.preview ? html`aria-haspopup="dialog"` : html`aria-expanded="true"`}>${workoutExerciseTitle(baseLift(e.name), e.unilateral)}</button></h3>
            <div class="ex-target-line">${exerciseMeta(e, setup, target, art)}${e.rest ? html`<span class="ex-rest" title="Rest between sets" aria-label="Rest ${fmtClock(e.rest)}">${icons.clock}${fmtClock(e.rest)}</span>` : ''}</div>
          </div>
          <button type="button" class="ex-count" aria-expanded="true"><span aria-hidden="true">0/0</span>${icons.check}<span class="sr-only"></span></button>
          ${!s.preview ? html`<button type="button" class="more-trigger" data-exercise-options data-needs-plates="${warmup.needsPlates ? '1' : ''}" data-warmup-available="${warmup.offer ? '1' : ''}" aria-label="More options for ${exerciseDisplayName(e.name)}" aria-haspopup="dialog">${icons.more}</button>` : ''}
          ${art ? html`<button type="button" class="ex-meta" data-session-setup aria-haspopup="dialog"><span class="sr-only">Change setup for ${exerciseDisplayName(e.name)} </span><span class="session-kit">${art}</span></button>` : ''}
        </div>
        ${loadHint(e)}
        ${partner ? html`<p class="ex-load-hint">Superset · ${exerciseDisplayName(partner.name)}</p>` : ''}
        ${!s.preview && !s.test && !s.existing && needsBodyLoad(e) ? html`<button type="button" class="session-body-load" data-log-body aria-haspopup="dialog">${bodyLoadLabel(s.date)}</button>` : ''}
        ${warmup.view}
        ${e.unilateral && !s.existing && !s.preview ? html`<button type="button" class="link-btn" data-pair-hint aria-haspopup="dialog" hidden></button>` : ''}
        <table class="sets work-sets${isSecondsTarget(e.target) ? ' timed-sets' : ''}">
          <thead><tr><th scope="col">Set</th><th scope="col">${setWeightHeading(e)}</th><th scope="col">${isSecondsTarget(e.target) ? 'Seconds' : 'Reps'}</th><th scope="col"><span class="${isSecondsTarget(e.target) ? '' : 'sr-only'}">Done</span></th></tr></thead>
          <tbody>${rowsFor(e, resume)}</tbody>
        </table>
        ${e.unilateral && !s.preview ? html`<div class="matching-side-actions"></div>` : ''}
        <div class="ex-actions">
          <button type="button" class="btn btn-ghost btn-sm" data-add aria-label="Add a set to ${e.name}">${icons.plus} Add set</button>
          <button type="button" class="btn btn-ghost btn-sm" data-remove-set aria-label="Remove set from ${e.name}" aria-haspopup="dialog">${icons.minus} Remove set</button>
        </div>
      </article>`; })}
    ${s.quick && !s.existing ? html`<button type="button" class="btn btn-soft btn-block quick-exercise-add" data-quick-exercise>${icons.plus} Add exercise</button>` : ''}
    <div class="session-end-space"></div>`);
  // Only previously earned ranks supply color. Typing never awards a rank.
  const colors = new Map(currentStrengthStats().exercises.filter(lift => lift.rank?.color)
    .map(lift => [rankSetupKey(lift), lift.rank.color]));
  for (const card of cards()) {
    const exercise = s.exercises[+card.dataset.index];
    card.dataset.exerciseName = exercise.name;
    const color = colors.get(rankSetupKey(exercise));
    if (color) card.style.setProperty('--set-rank',color);
    // Earlier rounds may have used another handle. Never borrow the final
    // setup's earned color for a different or as-yet unranked setup.
    for (const row of card.querySelectorAll('.work-sets tr[data-setup]')) {
      if (!row.dataset.setup) continue;
      const setup = recordedSetup(exercise, {setup:JSON.parse(row.dataset.setup)});
      const earned = colors.get(rankSetupKey({...exercise, ...setup}));
      if (earned !== color) row.style.setProperty('--set-rank', earned || 'var(--accent)');
    }
  }
  if (s.preview) $('sessionList').querySelectorAll('input, button:not([data-exercise-guide],.exercise-title-link), select, textarea').forEach((control) => { control.disabled = true; });
  paintMain();
  updateProgress();
  if (!s.preview && !s.retro && s.exercises.length > 1) {
    const first = s.started && cards().find(c=>!c.classList.contains('complete'));
    const keepExpanded = resume && cards().some(card=>expanded.has(card.dataset.exerciseName));
    for (const card of cards()) foldCard(card, keepExpanded ? !expanded.has(card.dataset.exerciseName) : card !== first, false);
  }
}

const folds = new WeakMap();
function foldCard(card, folded, animate = true) {
  if (folded === card.classList.contains('folded')) return;
  const motion = animate && !reducedMotion() && typeof card.animate === 'function';
  const from = motion && card.getBoundingClientRect().height;
  // On a rapid reversal, start at the visible height and measure the new
  // natural height without the old animation overriding it.
  folds.get(card)?.cancel();
  card.classList.toggle('folded', folded);
  if (from) {
    const to = card.getBoundingClientRect().height;
    if (from !== to) folds.set(card, playMotion(card, [
      {height:from+'px',overflow:'clip'}, {height:to+'px',overflow:'clip'},
    ]));
    if (!folded) for (const section of card.querySelectorAll(':scope > :is(.session-warmups,.working-caption,.work-sets,.ex-actions)')) {
      playMotion(section, [{ opacity:.55, translate:'0 -4px' }, { opacity:1, translate:'none' }]);
    }
  }
  card.querySelector('.exercise-title-link').setAttribute('aria-expanded',String(!folded));
  card.querySelector('.ex-count').setAttribute('aria-expanded', String(!folded));
}

// Gate each exercise independently. Never lock a history edit or erase a draft.
function updateWarmupLock(card) {
  const exercise = s.exercises[+card.dataset.index];
  const skipped = s.skippedWarmups?.includes(exercise.name);
  const counter = card.querySelector('.warmup-count');
  if (counter) {
    const {done,total,partial} = workingSetProgress({...exercise, sets:collectSets(card,true)});
    const progress = skipped ? `${done} done${partialSetText(partial)} · remaining skipped` : `${done}/${total}${partialSetText(partial)}`;
    if (counter.textContent !== progress) counter.textContent = progress;
  }
  if (s.preview || s.retro) return;
  const pending = !!card.querySelector('.warmup-sets .d:not(:checked)') && !skipped;
  card.classList.toggle('warmup-pending', pending);
  const skip = card.querySelector('[data-skip-warmup]');
  if (skip) {
    skip.hidden = !pending;
    card.querySelector('.warmup-complete').hidden = pending;
    const hint = card.querySelector('.warmup-lock-hint span');
    const instruction = s.started ? 'Check each set or skip' : 'Start to log sets';
    if (hint.textContent !== instruction) hint.textContent = instruction;
  }
  // The first working load on each side drives the automatic warm-up. Let
  // the lifter adjust it before the round without unlocking set completion.
  const adjustable = pending && !!card.querySelector('.warmup-sets tr[data-auto="1"]');
  for (const control of card.querySelectorAll('.work-sets input, .work-sets button, [data-match-side]')) {
    const weight = adjustable && control.matches('.w,[data-pick-weight]') &&
      control.closest('tr').sectionRowIndex < (exercise.unilateral ? 2 : 1);
    const finishedHold = control.closest('.hold-clock') && control.closest('tr').querySelector('.d').checked;
    control.disabled = (pending && !weight) || (!s.started && control.matches('.d')) || !!finishedHold;
  }
}

function paintMain() {
  const btn = $('sessionMain');
  $('sessionOptions').hidden = !s.started || s.preview || !!s.existing;
  btn.toggleAttribute('data-save-workout', !!(s.existing || s.retro));
  $('sessionList').querySelectorAll('.d').forEach((box) => { box.disabled = !!s.preview || (!s.started && !s.retro); });
  cards().forEach(updateWarmupLock);
  const action = s.test ? 'Done' : s.existing ? 'Save changes' : s.retro ? 'Save workout' : s.started ? 'Finish workout' : 'Start workout';
  render(btn, html`<span class="session-main-content">${s.started || s.retro ? icons.check : icons.play}${action}</span>`);
  $('sessionClockLabel').textContent = s.preview || s.test ? 'Preview' : s.started ? 'In gym' : s.retro ? fmtShort(s.date) : 'Not started';
  if (!s.started) $('sessionClock').textContent = s.existing?.duration ? fmtClock(s.existing.duration) : '0:00';
}

function cards() { return [...$('sessionList').querySelectorAll('.ex-card')]; }
const validSetCount = (input) => Number.isSafeInteger(input.valueAsNumber) && input.valueAsNumber > 0;
const validSetWeight = (input, exercise) => input.validity.valid &&
  (input.value !== '' || bodyLoadMode(exercise.name) !== 'assisted' && !input.closest('tr')?.dataset.auto);

function collectSets(card, warmup = false) {
  return [...card.querySelectorAll(warmup ? '.warmup-sets tbody tr' : '.work-sets tbody tr')].map((tr) => ({
    w: tr.querySelector('.w').value.trim(),
    r: tr.querySelector('.r').value.trim(),
    done: tr.querySelector('.d').checked,
    ...(tr.dataset.links ? { links:JSON.parse(tr.dataset.links) } : {}),
    ...(tr.dataset.touched ? { touched:true } : {}),
    ...(tr.dataset.round ? { round:tr.dataset.round } : {}),
    ...(tr.dataset.hasNote ? {note:tr.dataset.note} : {}),
    ...(tr.dataset.setup ? {setup:JSON.parse(tr.dataset.setup)} : {}),
    ...(tr.dataset.auto ? {auto:true,...(tr.dataset.manualWeight ? {manualWeight:true} : {}),...(tr.dataset.load ? {load:tr.dataset.load} : {}),...(tr.dataset.from ? {from:+tr.dataset.from} : {})} : {}),
    ...(tr.querySelector('.hold-clock') ? {clock:readClock(tr.querySelector('.hold-clock'))} : {}),
  }));
}

// Pair metadata is draft-only. An independent edit breaks just that field.
// Never infer that two recorded values belong together from equality.
function sidePartner(row) {
  if (row.classList.contains('first-side')) return row.nextElementSibling;
  if (row.classList.contains('second-side')) return row.previousElementSibling;
  return null;
}
function linkedPartner(row, exercise) {
  const other = sidePartner(row);
  if (!other || !row.dataset.links || other.dataset.links !== row.dataset.links ||
      !simultaneousSides(exercise) || s.existing || s.preview || row.hasAttribute('data-warmup')) return null;
  const setup = row.dataset.setup && JSON.parse(row.dataset.setup);
  if (setup && setupKey(recordedSetup(exercise, {setup})) !== setupKey(recordedSetup(exercise))) return null;
  return other;
}
function pairedRound(row, exercise) {
  const other = linkedPartner(row, exercise);
  if (!other) return null;
  const links = JSON.parse(row.dataset.links);
  return links.w && links.r && ['.w','.r'].every(field =>
    row.querySelector(field).value === other.querySelector(field).value) ? other : null;
}
function mirrorInput(input, exercise) {
  const row = input.closest('tr');
  row.dataset.touched = '1';
  const other = linkedPartner(row, exercise);
  if (!other) return;
  const field = input.matches('.w') ? 'w' : 'r';
  const side = row.classList.contains('first-side') ? 'L' : 'R';
  const links = JSON.parse(row.dataset.links);
  const target = other.querySelector('.' + field);
  if ((field === 'w' && state.settings.suggestNextWeight && !s.retro) ||
      row.querySelector('.d').checked || other.querySelector('.d').checked ||
      !(links[field] === side || (links[field] === 'open' && !target.value))) {
    delete links[field];
  } else {
    links[field] = side;
    target.value = input.value;
    paintSetValue(target);
  }
  row.dataset.links = other.dataset.links = JSON.stringify(links);
}

// A suggestion is transient. Only accepting it writes through the normal set editor.
function nextWeightField(source, exercise) {
  if (!s?.started || s.retro || s.preview || !state.settings.suggestNextWeight ||
      !source?.isConnected || source.readOnly || !source.validity.valid || !(source.valueAsNumber > 0)) return null;
  const from = source.closest('tr'), to = from.nextElementSibling;
  if (!to || to.dataset.touched || to.dataset.manualWeight || to.querySelector('.d').checked) return null;
  // Warm-up rounds have different prescribed loads. Only offer the other side.
  if (from.hasAttribute('data-warmup') && !from.classList.contains('first-side')) return null;
  const setup = row => setupKey(recordedSetup(exercise, {setup:row.dataset.setup && JSON.parse(row.dataset.setup)}));
  if (setup(from) !== setup(to)) return null;
  const target = to.querySelector('.w');
  return !target.readOnly && !target.disabled && target.valueAsNumber !== source.valueAsNumber ? target : null;
}

function offerNextWeight(source,exercise) {
  const list = $('sessionList');
  list.querySelector('.weight-offer')?.remove();
  const target = nextWeightField(source,exercise);
  if (!target || source.closest('tr').querySelector('.d').checked) return;
  const row = target.closest('tr');
  const label = row.querySelector('.set-label').textContent;
  const side = /^R/.test(label) ? 'right' : /^L/.test(label) ? 'left' : '';
  const destination = side ? side+' side · set '+label.slice(1) : 'set '+label;
  const value = source.value;
  appendContent(source.parentElement,html`<div class="weight-offer">
    <button type="button" data-use-weight>${icons.copy} Use ${showLoad(value)} ${displayUnit()} for ${destination}</button>
    <button type="button" data-dismiss-weight aria-label="Dismiss weight suggestion">${icons.x}</button>
  </div>`);
  const offer = source.parentElement.querySelector('.weight-offer');
  if (!reducedMotion()) offer.animate?.([{opacity:0,translate:'0 -8px'},{opacity:1,translate:'0 0'}],{duration:170,easing:'ease-out'});
  offer.querySelector('[data-dismiss-weight]').onclick = () => offer.remove();
  offer.querySelector('[data-use-weight]').onclick = () => {
    offer.remove();
    if (source.value !== value || nextWeightField(source,exercise) !== target) return;
    target.value = value;
    target.dispatchEvent(new Event('input',{bubbles:true}));
    target.dispatchEvent(new Event('change',{bubbles:true}));
    (target.parentElement.querySelector('[data-pick-weight]') || target).focus({preventScroll:true});
  };
}

function lastRound(card, exercise) {
  const sets = collectSets(card);
  const key = setupKey(recordedSetup(exercise));
  const matches = set => set?.done && setupKey(recordedSetup(exercise,set)) === key;
  const rows = card.querySelector('.work-sets tbody').rows;
  for (let i = sets.length - 1; i >= 0; i--) {
    if (!matches(sets[i])) continue;
    if (!exercise.unilateral) return [sets[i]];
    if (rows[i].classList.contains('second-side') && matches(sets[i-1])) return [sets[i-1],sets[i]];
  }
  return [];
}

// The same snapping and keyboard behavior is used by Pick weight, Pick reps
// and each column in Adjust set. No workout value changes until Apply.
function wheelRows(options, empty = 'No weight entered') {
  const id = 'set-value-' + newSessionId();
  return html`${options.map(({value,detail}, i) => html`<div id="${id}-${i}" role="option" aria-selected="false" data-weight-option="${i}"
    class="${detail === 'Bodyweight only' || String(value).length > 6 ? 'long-value' : ''}">${detail === 'Bodyweight only' ? detail
      : value === '' ? html`<span aria-hidden="true">—</span><span class="sr-only">${empty}</span>` : value}</div>`)}`;
}

function bindSetWheel(wheel, onSelect) {
  let active;
  const choose = index => {
    const option = wheel.children[Math.min(wheel.children.length-1,Math.max(0,index))];
    if (!option || option === active) return;
    active?.setAttribute('aria-selected','false');
    active = option;
    option.setAttribute('aria-selected','true');
    wheel.setAttribute('aria-activedescendant',option.id);
    onSelect(Number(option.dataset.weightOption));
  };
  const center = index => {
    choose(index);
    if (active) wheel.scrollTop = Number(active.dataset.weightOption) * active.offsetHeight;
  };
  const current = () => Number(active?.dataset.weightOption || 0);
  wheel.addEventListener('scroll', () => {
    const height = wheel.firstElementChild?.offsetHeight;
    if (height) choose(Math.round(wheel.scrollTop / height));
  }, {passive:true});
  // Advance one row per coarse mouse tick. Leave trackpads and zoom native.
  wheel.addEventListener('wheel',event => {
    if (!event.cancelable || event.ctrlKey || event.metaKey || event.shiftKey ||
        Math.abs(event.deltaX) >= Math.abs(event.deltaY) ||
        (!event.deltaMode && Math.abs(event.deltaY) < wheel.firstElementChild.offsetHeight/2)) return;
    event.preventDefault();
    center(current()+Math.sign(event.deltaY));
  },{passive:false});
  wheel.addEventListener('click',event => {
    const option = event.target.closest('[data-weight-option]');
    if (option) center(Number(option.dataset.weightOption));
  });
  wheel.addEventListener('keydown',event => {
    const index = current();
    const moves = {ArrowUp:index-1,ArrowDown:index+1,PageUp:index-5,PageDown:index+5,Home:0,End:wheel.children.length-1};
    if (!Object.hasOwn(moves,event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    center(moves[event.key]);
  });
  return center;
}

function manualSetField(kind, unit, value, hidden = false) {
  const weight = kind === 'weight';
  const label = weight ? 'Exact weight ('+unit+')' : 'Exact '+kind;
  return html`<label class="manual-set-field" data-weight-manual${hidden ? ' hidden' : ''}>
    <span class="manual-set-label">${weight ? icons.dumbbell : kind === 'seconds' ? icons.clock : icons.layers}${weight ? 'Weight' : kind === 'seconds' ? 'Time' : 'Reps'}</span>
    <span class="manual-set-number">
      <input class="input" type="text" inputmode="${weight ? 'decimal' : 'numeric'}" autocomplete="off" spellcheck="false"
        aria-label="${label}" enterkeyhint="done" value="${value}" placeholder="—">
      <b aria-hidden="true">${unit}</b>
    </span>
  </label>`;
}

function manualSetValue(field, kind, unit, initial, sheet, reference = initial) {
  const text = field.value.trim().replace(',','.');
  if (text === '' && initial !== '') return '';
  if (kind === 'weight') {
    // Don't convert an unchanged, rounded display value back to kg.
    if (reference !== '' && text === String(showLoad(reference))) return reference;
    const kg = entryKilograms(text,unit);
    if (kg != null) return String(kg);
  } else if (/^\d+$/.test(text) && Number.isSafeInteger(Number(text)) && Number(text)>0) {
    return String(Number(text));
  }
  sheet.querySelector('.form-status').textContent = kind === 'weight' ? 'Enter a valid weight.' : 'Enter a whole number of '+kind+'.';
  field.setAttribute('aria-invalid','true');
  field.focus();
  return null;
}

function bindManualSetFields(sheet) {
  const inputs = [...sheet.querySelectorAll('[data-weight-manual] input')];
  inputs.forEach((field,i) => {
    const next = inputs[i+1];
    if (next) field.enterKeyHint = 'next';
    field.addEventListener('input', () => {
      field.removeAttribute('aria-invalid');
      sheet.querySelector('.form-status').textContent = '';
    });
    field.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing) return;
      event.preventDefault();
      if (next) { next.focus(); next.select(); }
      else sheet.querySelector('[data-sheet-action="0"]').click();
    });
  });
  return inputs;
}

function selectedSetValue(option, picker) {
  if (option.value === '') return '';
  if (!picker.numeric) return String(+option.kg.toFixed(6));
  const kg = entryKilograms(option.value,picker.unit);
  return kg == null ? null : String(kg);
}

// The labels on the wheel can be rounded conversions of the actual pins.
function wheelValue(kind, options, selected, index, input, picker) {
  if (selected === index && (input.value !== '' || !options[selected] || options[selected].value === '')) return input.value;
  const option = options[selected];
  return kind === 'weight' ? selectedSetValue(option,picker) : String(option.value);
}

// Keep an exact draft when switching back to the wheels. Insert it only into
// this sheet's local options, without changing any gym or exercise settings.
function centerDraft(field, value) {
  const {kind,picker,wheel,center} = field;
  const options = picker.options;
  const weight = kind === 'weight';
  const display = weight && value !== '' ? showLoad(value) : value;
  let index = value === field.input.value && value !== '' ? picker.index : -1;
  if (index < 0) index = options.findIndex(item => value === '' ? item.value === ''
    : item.value !== '' && (weight ? Number(selectedSetValue(item,picker)) === Number(value) : String(item.value) === value));
  if (index < 0) {
    index = value === '' ? 0 : options.findIndex(item => Number(item.value) > Number(display));
    if (index < 0) index = options.length;
    if (index <= picker.index) picker.index++;
    options.splice(index,0,{value:display,kg:Number(value),exact:weight && value !== ''});
    replaceContent(wheel,wheelRows(options,'No '+kind+' entered'));
  }
  center(index);
}

function hasWeightDetail(options) {
  return options.some(item => item.exact || (item.detail && item.detail !== 'Bodyweight only'));
}

function weightDetail(option, stockUnit) {
  return option?.exact ? 'Entered manually'
    : option?.detail && option.detail !== 'Bodyweight only' ? option.detail+' · '+stockUnit : '';
}

async function adjustSet(button) {
  const session = s, row = button.closest('tr');
  if (!session || session.preview || !row) return;
  const exercise = session.exercises[Number(row.closest('.ex-card').dataset.index)];
  const partner = !row.hasAttribute('data-warmup') && sidePartner(row);
  const linked = partner && linkedPartner(row,exercise);
  const canSplit = linked && sideMode(row,exercise) !== 'Independent';
  const side = row.classList.contains('first-side') ? 'Left' : 'Right';
  let separate = false;
  const seconds = isSecondsTarget(exercise.target);
  const load = row.querySelector('.w'), reps = row.querySelector('.r');
  const picker = load.readOnly ? null : rowWeights(exercise,row,true);
  const count = repOptions(reps,exercise,seconds);
  const fields = [
    ...(picker ? [{kind:'weight',input:load,picker,heading:setWeightHeading(exercise),icon:icons.dumbbell}] : []),
    {kind:seconds?'seconds':'reps',input:reps,picker:count,heading:seconds?'Seconds':'Reps',icon:seconds?icons.clock:icons.layers},
  ];
  const canScroll = fields.every(field => field.picker.options.length) && (!reps.value || validSetCount(reps));
  for (const field of fields) {
    const {input, picker} = field;
    // A suggested load or target is not an entry. Leave a blank column
    // blank when the user adjusts just the other half of the set.
    if (!input.value && canScroll) {
      if (picker.options[0]?.value !== '') picker.options.unshift({value:''});
      picker.index = 0;
    }
    field.selected = picker.index;
  }
  const readFields = sheet => {
    const next = [];
    for (const {kind,input,exact,picker,selected} of fields) {
      let value = wheelValue(kind,picker.options,selected,picker.index,input,picker);
      if (!sheet.querySelector('[data-adjust-manual]').hidden) {
        value = exact.value || input.value ? manualSetValue(exact,kind,picker.unit,input.value,sheet,value) : '';
      }
      if (value == null) return null;
      next.push(value);
    }
    return next;
  };
  const exactToggle = manual => manual ? html`${icons.sliders} Use wheels` : html`${icons.edit} Enter manually`;
  const values = await openSheet({
    title:button.getAttribute('aria-label'), subtitle:exerciseDisplayName(exercise.name),
    className:'adjust-set-sheet weight-picker-sheet', navigation:'close',
    body:html`${partner ? html`<div class="set-side-mode">
      <span role="status" data-side-status>${pairedRound(row,exercise) ? icons.layers : icons.swap}${sideMode(row,exercise)}</span>
      ${canSplit ? html`<button type="button" class="link-btn" data-split-round>${icons.swap} Separate sides</button>`
        : html`<span>${side} side</span>`}
    </div>` : ''}
    ${canScroll ? html`<div class="adjust-set-grid" data-adjust-wheels>
      ${fields.map(({heading,icon,kind,picker}) => html`<div>
        <div class="adjust-set-label">${icon}${heading}</div>
        <div class="weight-wheel" role="listbox" aria-label="${picker.label}" data-adjust-wheel="${kind}" tabindex="0">
          ${wheelRows(picker.options,'No '+kind+' entered')}
        </div>
      </div>`)}
    </div>` : ''}
    <div class="adjust-set-grid" data-adjust-manual${canScroll ? ' hidden' : ''}>
      ${fields.map(({kind,picker,input}) => manualSetField(kind,picker.unit,kind === 'weight' && input.value ? showLoad(input.value) : input.value))}
    </div>
    <p class="muted small" data-weight-detail hidden></p>
    <div class="adjust-set-tools">
      ${canScroll ? html`<button type="button" class="link-btn" data-adjust-exact>${exactToggle(false)}</button>` : ''}
    </div>`,
    actions:[{label:'Apply',tone:'primary',onClick(close,sheet) {
      const next = readFields(sheet);
      if (next) close(next);
    }}],
    onMount(sheet) {
      const wheels = sheet.querySelector('[data-adjust-wheels]');
      const manual = sheet.querySelector('[data-adjust-manual]');
      const detail = sheet.querySelector('[data-weight-detail]');
      const inputs = bindManualSetFields(sheet);
      let hints = picker && hasWeightDetail(picker.options);
      const split = sheet.querySelector('[data-split-round]');
      if (split) split.onclick = () => {
        separate = !separate;
        replaceContent(split,separate ? html`${icons.undo} Undo` : html`${icons.swap} Separate sides`);
        replaceContent(sheet.querySelector('[data-side-status]'),separate ? html`${icons.swap} ${side} only`
          : html`${pairedRound(row,exercise) ? icons.layers : icons.swap}${sideMode(row,exercise)}`);
      };
      fields.forEach((field,i) => {
        field.exact = inputs[i];
        if (!canScroll) return;
        const wheel = wheels.querySelector('[data-adjust-wheel="'+field.kind+'"]');
        field.wheel = wheel;
        field.center = bindSetWheel(wheel,index => {
          field.selected = index;
          if (field.kind === 'weight') {
            detail.textContent = weightDetail(picker.options[index], picker.stockUnit);
            detail.hidden = !hints;
          }
        });
        field.center(field.selected);
      });
      if (!canScroll) { inputs[0].focus(); inputs[0].select(); return; }
      wheels.querySelector('.weight-wheel').focus({preventScroll:true});
      const toggle = sheet.querySelector('[data-adjust-exact]');
      toggle.onclick = () => {
        const draft = readFields(sheet);
        if (!draft) return;
        manual.hidden = !manual.hidden;
        wheels.hidden = !manual.hidden;
        replaceContent(toggle,exactToggle(!manual.hidden));
        sheet.querySelector('.form-status').textContent = '';
        detail.hidden = true;
        if (manual.hidden) {
          fields.forEach((field,i) => centerDraft(field,draft[i]));
          hints = picker && hasWeightDetail(picker.options);
          detail.hidden = !hints;
          wheels.querySelector('.weight-wheel').focus({preventScroll:true});
        } else {
          fields.forEach((field,i) => {
            field.exact.value = field.kind === 'weight' && draft[i] ? showLoad(draft[i]) : draft[i];
            field.exact.removeAttribute('aria-invalid');
          });
          inputs[0].focus();
          inputs[0].select();
        }
      };
    },
  });
  if (!values || s !== session || s.owner !== (account.user?.id ?? null) || !row.isConnected) return;
  if (separate) {
    row.dataset.links = linked.dataset.links = '';
    updateProgress(row.closest('.ex-card'));
    saveDraft();
  }
  fields.forEach(({input},index)=>{
    if (values[index] === null || input.value === values[index]) return;
    input.value = values[index];
    input.dispatchEvent(new Event('input',{bubbles:true}));
    input.dispatchEvent(new Event('change',{bubbles:true}));
  });
}

function paintSetValue(input) {
  const display = input.parentElement.querySelector('[data-weight-value]');
  if (display) display.textContent = input.matches('.w') ? showLoad(input.value) : input.value || input.placeholder;
}

// Update the suggestion in place so typing a working load never moves focus
// or resets the other sets. A lift without history can become eligible here.
function refreshWarmup(card, exercise, final) {
  if (s.retro || s.preview || s.existing || state.settings.autoWarmup === false || s.skippedWarmups?.includes(exercise.name)) return;
  const menu = card.querySelector('[data-exercise-options]');
  const table = card.querySelector('.warmup-sets');
  if (!table && !menu?.dataset.needsPlates) return;
  const profile = warmupProfile(exercise);
  if (!profile) return;
  const working = collectSets(card);
  if (!table) {
    if (working.some(row=>row.done) || !working.some(row=>Number(row.w)>0)) return;
    const warmup = warmupRows(exercise,{ex:{[exercise.name]:working}});
    if (!warmup.view) return;
    card.querySelector('.work-sets').before(fragment(warmup.view));
    menu.dataset.needsPlates = menu.dataset.warmupAvailable = '';
    updateProgress(card);
    return;
  }
  const rows = [...table.tBodies[0].rows];
  const source = collectSets(card,true);
  const pending = rows.filter((row,i)=>row.dataset.auto && !fixedWarmup(source[i]));
  if (!pending.length) return;
  const plans = warmupSuggestions(exercise,profile,rows.length,working,source);
  for (const row of pending) {
    const plan = plans[row.sectionRowIndex];
    if (plan.w === '') {
      // Avoid dropping the row mid-keystroke. Once committed, an impossible
      // suggestion must neither block work nor leave the old load on screen.
      if (!final) continue;
      if (!exercise.warmupSets && pending.length === rows.length && rows.every(item=>item.dataset.from)) {
        table.closest('.session-warmups').remove();
        card.querySelector('.working-caption')?.remove();
        menu.dataset.needsPlates = menu.dataset.warmupAvailable = '1';
        updateProgress(card);
        return;
      }
    }
    const input = row.querySelector('.w');
    input.value = plan.w;
    paintSetValue(input);
    if (plan.load) row.dataset.load = plan.load; else delete row.dataset.load;
    if (plan.from) row.dataset.from = plan.from; else delete row.dataset.from;
    const hint = row.querySelector('.wu-load');
    if (hint) { hint.textContent = plan.load || ''; hint.hidden = !plan.load; }
  }
}

function repOptions(input,exercise,seconds = false) {
  const target = parseInt(exercise.target,10);
  const count = validSetCount(input) ? input.valueAsNumber : Number.isSafeInteger(target) && target > 0 ? target : 1;
  const low = Math.max(1,count-(seconds ? 180 : 40));
  const options = Array.from({length:Math.max(seconds ? 120 : 100,count+40)-low+1},(_,i)=>({value:low+i}));
  return {options,index:count-low,unit:seconds ? 'sec' : 'reps',label:seconds ? 'Seconds' : 'Reps'};
}

// A numeric input method, never a list of equipment or a source for warm-ups.
// Keep the window in display units and convert only a chosen number on Apply.
function numberWheel(plan, warmup) {
  const step = plan.unit === 'lb' ? 1 : 0.5;
  const kg = plan.currentKg ?? (warmup ? null : plan.workingKg);
  const value = kg == null ? null : Number(showLoad(kg));
  const start = Math.max(0,Math.floor(value / step)-200);
  const options = Array.from({length:401},(_,i)=>({value:(start+i)*step}));
  if (!start && plan.rule.convention === 'added-only') options[0].detail = 'Bodyweight only';
  // Keep blanks blank and retain exact entries between steps, including converted lb.
  if (value == null) options.unshift({value:''});
  const index = value == null ? 0 : options.findIndex(item=>item.value >= value);
  if (value != null && options[index].value !== value) options.splice(index,0,{value});
  return {options,index,unit:plan.unit,label:plan.label,numeric:true};
}

function rowWeights(exercise, row, wheel = false, settings = state.settings) {
  const saved = row.dataset.setup && JSON.parse(row.dataset.setup);
  const target = saved ? {...exercise,...recordedSetup(exercise,{setup:saved})} : exercise;
  const side = saved?.side || (target.unilateral ? row.sectionRowIndex%2 ? 'R' : 'L' : '');
  const plan = weightPickerOptions(target,settings,{
    historical:!!s.existing, side, currentKg:row.querySelector('.w').value,
    workingRows:collectSets(row.closest('.ex-card')), logs:s.test ? null : state.logs, date:s.date,
  });
  const warmup = row.hasAttribute('data-warmup');
  if (wheel && plan.exactAllowed && !plan.values.some(item=>item.kg > 0)) return numberWheel(plan,warmup);
  const used = warmup ? collectSets(row.closest('.ex-card'),true).filter((other,i) =>
    i !== row.sectionRowIndex && (!side || (other.setup?.side || (i%2 ? 'R':'L')) === side) && other.w !== '')
    .map(other=>Number(other.w)) : [];
  const eligible = warmup ? warmupOptions(plan.values,plan.workingKg,used) : plan.values;
  // Limit DOM nodes for unusually fine increments. Exact entry stays available.
  const current = plan.currentKg ?? plan.workingKg ?? 0;
  const center = eligible.findIndex(option => option.kg >= current-1e-6);
  const start = center < 0 ? Math.max(0,eligible.length-401) : Math.max(0,center-200);
  const options = eligible.slice(start,start+401);
  let index = plan.currentKg == null ? -1 : options.findIndex(item => Math.abs(item.kg-plan.currentKg)<1e-6);
  if (wheel && index < 0 && plan.currentKg != null) {
    // A previous exact entry can fall between pins or outside this gym's rack.
    // Keep that one value selectable without adding it to the saved inventory.
    index = center < 0 ? options.length : center-start;
    options.splice(index,0,{kg:plan.currentKg,value:showLoad(plan.currentKg),exact:true});
  }
  if (wheel && index < 0 && options.length) {
    index = !warmup && plan.workingKg != null
      ? Math.max(0,options.findIndex(item=>Math.abs(item.kg-plan.workingKg)<1e-6)) : 0;
  }
  const spec = wheel && !s.existing && !s.retro && equipmentSpec(plan.rule,settings);
  const step = spec.type === 'stack' && !spec.stack && spec.increment;
  return {options,index,unit:plan.unit,label:plan.label,stockUnit:plan.stockUnit,rule:plan.rule,step};
}

function pickMachineStep(rule, step, unit) {
  const presets = unit === 'lb' ? [2.5,5,10,20] : [1.25,2.5,5,10];
  return openSheet({
    title:'Weight step', subtitle:exerciseDisplayName(rule.name)+' · This gym',
    className:'machine-step-sheet', navigation:'back', settleHistory:true,
    body:html`<div class="machine-step-grid">
      ${presets.map(n=>html`<button type="button" class="btn btn-${step===n?'primary':'soft'}"
        data-step-value="${n}" aria-pressed="${String(step===n)}">${n} ${unit}</button>`)}
    </div>
    <button type="button" class="row row-btn" data-step-value="custom" aria-expanded="false">
      ${icons.sliders}<span class="row-main">Custom step</span>${icons.down}
    </button>
    <div class="machine-step-input" hidden>
      <label class="field">Step (${unit})<input data-custom-step class="input" type="number" step="0.01"
        min="0.1" max="1000" inputmode="decimal" value="${step}"></label>
      <button type="button" class="btn btn-primary" data-apply-step>Use step</button>
    </div>`,
    onMount(sheet,close) {
      const field = sheet.querySelector('[data-custom-step]');
      const custom = sheet.querySelector('[data-step-value="custom"]');
      const editor = sheet.querySelector('.machine-step-input');
      for (const choice of sheet.querySelectorAll('.machine-step-grid button'))
        choice.onclick = () => close(Number(choice.dataset.stepValue));
      custom.onclick = () => {
        editor.hidden = !editor.hidden;
        custom.setAttribute('aria-expanded',String(!editor.hidden));
        if (!editor.hidden) { field.focus(); field.select(); }
      };
      const apply = () => {
        if (field.value && field.validity.valid) close(field.valueAsNumber);
        else {
          sheet.querySelector('.form-status').textContent = 'Enter 0.1 to 1,000 '+unit+' with up to two decimals.';
          field.focus();
        }
      };
      sheet.querySelector('[data-apply-step]').onclick = apply;
      field.onkeydown = event => {
        if (event.key === 'Enter') { event.preventDefault(); apply(); }
      };
    },
  });
}

async function pickSetValue(button) {
  const reps = button.hasAttribute('data-pick-reps');
  const session = s, row = button.closest('tr'), input = row.querySelector(reps ? '.r' : '.w');
  if (!session || session.preview || input.readOnly) return;
  const exercise = session.exercises[Number(row.closest('.ex-card').dataset.index)];
  const picker = reps ? repOptions(input,exercise) : rowWeights(exercise,row,state.settings.weightPicker);
  const {unit,label,stockUnit,numeric,rule} = picker;
  const gym = state.settings.locationId;
  let {options,index,step} = picker;
  const initial = input.value;
  const exactFirst = !options.length || !state.settings.weightPicker || (initial !== '' && index < 0);
  let selected = index;
  const optionRows = () => wheelRows(options);
  const stepLabel = () => html`${icons.sliders} Step · ${step} ${stockUnit}`;
  const toggleLabel = manual => manual
    ? html`${icons.list} ${reps ? 'Pick reps' : numeric ? 'Number wheel' : 'Available weights'}`
    : html`${icons.edit} Enter manually`;
  let manualInitial = initial;
  const value = await openSheet({
    title:reps ? 'Pick reps' : 'Pick weight', subtitle:reps ? '' : label, className:'weight-picker-sheet', navigation:'close',
    body:html`<div class="weight-wheel" role="listbox" aria-label="${label}" tabindex="0"${exactFirst ? ' hidden' : ''}>
      ${optionRows()}
    </div>
    <p class="muted small" data-weight-detail hidden></p>
    ${manualSetField(reps ? 'reps' : 'weight',unit,initial === '' || reps ? initial : showLoad(initial),!exactFirst)}
    ${options.length ? html`<div class="weight-picker-tools">
      ${step ? html`<button class="link-btn" type="button" data-machine-step aria-haspopup="dialog">${stepLabel()}</button>` : ''}
      <button class="link-btn weight-picker-exact" type="button" data-weight-exact>${toggleLabel(exactFirst)}</button>
    </div>` : ''}`,
    actions:[{label:'Apply',tone:'primary',onClick:(close,sheet)=>{
      const manual = sheet.querySelector('[data-weight-manual]');
      if (manual.hidden) {
        if (selected < 0) { sheet.querySelector('.form-status').textContent = reps ? 'Choose reps first.' : 'Choose a weight first.'; return; }
        if (reps) { close(String(options[selected].value)); return; }
        const option = options[selected];
        if (selected === index && initial !== '') { close(initial); return; }
        const value = selectedSetValue(option,picker);
        if (value == null) { sheet.querySelector('.form-status').textContent = 'Enter a valid weight.'; return; }
        close(value);
        return;
      }
      const value = manualSetValue(manual.querySelector('input'),reps ? 'reps' : 'weight',unit,initial,sheet,manualInitial);
      if (value != null) close(value);
    }}],
    onMount(sheet) {
      const wheel = sheet.querySelector('.weight-wheel');
      const manual = sheet.querySelector('[data-weight-manual]');
      const detail = sheet.querySelector('[data-weight-detail]');
      const [exact] = bindManualSetFields(sheet);
      if (exactFirst) { exact.focus(); exact.select(); }
      if (!options.length) return;
      let hints = hasWeightDetail(options);
      const center = bindSetWheel(wheel, next => {
        selected = next;
        detail.hidden = !hints;
        detail.textContent = weightDetail(options[selected],stockUnit);
        sheet.querySelector('.form-status').textContent = '';
      });
      const kind = reps ? 'reps' : 'weight';
      let manualOption;
      const restoreDraft = draft => {
        const local = {...picker,options,index};
        centerDraft({kind,picker:local,wheel,center,input},draft);
        index = local.index;
        manualOption = options[selected];
        hints = hasWeightDetail(options);
        detail.hidden = !hints;
      };
      const changeStep = sheet.querySelector('[data-machine-step]');
      if (changeStep) changeStep.onclick = async () => {
        const next = await pickMachineStep(rule,step,stockUnit);
        if (!next || next === step || !sheet.isConnected || s !== session || gym !== state.settings.locationId) return;
        const settings = withStackStep(state.settings,rule,next);
        const updated = rowWeights(exercise,row,true,settings);
        if (!updated.options.length || updated.step !== next) {
          sheet.querySelector('.form-status').textContent = 'Choose a smaller step for this machine.';
          return;
        }
        // A manual value (including a cleared set) belongs to this sheet, even
        // when it was on the old stack but falls between the new pins.
        const current = options[selected];
        const draft = !wheel.hidden && current && (current === manualOption || current.exact || current.value === '')
          ? wheelValue(kind,options,selected,index,input,picker) : null;
        ({options,index,step} = updated);
        selected = options.findIndex(item=>item.kg === current?.kg);
        if (selected < 0) selected = index;
        hints = hasWeightDetail(options);
        replaceContent(changeStep,stepLabel());
        replaceContent(wheel,optionRows());
        wheel.removeAttribute('aria-activedescendant');
        if (!wheel.hidden) {
          if (draft != null) restoreDraft(draft);
          else center(selected);
          wheel.focus({preventScroll:true});
        }
      };
      if (!exactFirst && selected >= 0) {
        center(selected);
        wheel.focus({preventScroll:true});
      }
      sheet.querySelector('[data-weight-exact]').onclick = event => {
        const draft = wheel.hidden && exact.value ? manualSetValue(exact,kind,unit,initial,sheet,manualInitial) : '';
        if (draft == null) return;
        wheel.hidden = !wheel.hidden;
        manual.hidden = !wheel.hidden;
        replaceContent(event.currentTarget,toggleLabel(wheel.hidden));
        sheet.querySelector('.form-status').textContent = '';
        exact.removeAttribute('aria-invalid');
        if (manual.hidden) {
          restoreDraft(draft);
          wheel.focus();
        } else {
          detail.hidden = true;
          if (selected >= 0) {
            manualInitial = wheelValue(kind,options,selected,index,input,picker);
            exact.value = !reps && manualInitial ? showLoad(manualInitial) : manualInitial;
          }
          exact.focus();
          exact.select();
        }
      };
    },
  });
  if (value == null || s !== session || s.owner !== (account.user?.id ?? null) || !input.isConnected) return;
  if (step && step !== picker.step) {
    if (gym !== state.settings.locationId || equipmentSpec(rule,state.settings).unit !== stockUnit) {
      toast('Gym changed. Choose the weight again.');
      return;
    }
    state.settings.loadEquipment = withStackStep(state.settings,rule,step).loadEquipment;
    saveSettings();
    const card = row.closest('.ex-card');
    card.querySelector('[data-load-hint]')?.remove();
    card.querySelector('.ex-head').after(fragment(loadHint(exercise)));
    if (input.value === value) {
      refreshWarmup(card,exercise,true);
      saveDraft(card);
    }
  }
  if (input.value === value) return;
  input.value = value;
  input.dispatchEvent(new Event('input',{bubbles:true}));
  input.dispatchEvent(new Event('change',{bubbles:true}));
}

function labelSetRounds(rows, exercise, sets, warmup = false) {
  let round = 0;
  let pending = null;
  sets.forEach((set, index) => {
    const row = rows[index];
    const isSide = set.setup?.unilateral ?? exercise.unilateral;
    const side = isSide ? set.setup?.side || (index % 2 ? 'R' : 'L') : '';
    const setup = setupKey(recordedSetup(exercise, set));
    const paired = side === 'R' && pending?.setup === setup;
    row.classList.remove('first-side', 'second-side');
    row.querySelector('.set-round-number').hidden = true;
    if (paired) {
      pending.row.classList.add('first-side');
      row.classList.add('second-side');
      const badge = pending.row.querySelector('.set-round-number');
      badge.hidden = false;
      badge.textContent = round;
      for (const [tr,letter] of [[pending.row,'L'],[row,'R']]) {
        const number = document.createElement('span');
        number.className = 'sr-only';
        number.textContent = round;
        tr.querySelector('.set-label').replaceChildren(letter,number);
      }
    } else round++;
    if (!paired) row.querySelector('.set-label').textContent = side + round;
    if (!s.preview) {
      const label = side + round;
      const name = exerciseDisplayName(exercise.name);
      row.querySelector('[data-adjust-set]').setAttribute('aria-label', 'Adjust ' + (warmup ? 'warm-up ' : '') + 'set ' + label);
      row.querySelector('.w').setAttribute('aria-label', `${name}, ${warmup ? 'warm-up ' : ''}set ${label}, ${kgLabel(exercise)}`);
      const setName = `${name}, ${warmup ? 'warm-up ' : ''}set ${label}`;
      row.querySelector('.r').setAttribute('aria-label', `${setName}, ${isSecondsTarget(exercise.target) ? 'seconds' : 'reps'}`);
      row.querySelector('.d').setAttribute('aria-label', `${setName} done`);
      const repPicker = row.querySelector('[data-pick-reps] .sr-only');
      const target = warmup ? 'warm-up ' + label : label;
      if (repPicker) repPicker.textContent = 'Pick reps for ' + target + ', ';
      const pick = row.querySelector('[data-pick-weight] .sr-only');
      if (pick) pick.textContent = 'Pick weight for ' + target + ', ';
      row.querySelector('.hold-clock')?.setAttribute('aria-label', 'Set ' + label + ' timer');
    }
    if (paired && !warmup) {
      const both = pairedRound(row, exercise);
      for (const tr of [pending.row,row]) {
        const label = tr.querySelector('.set-label').textContent;
        tr.querySelector('.d').setAttribute('aria-label', exerciseDisplayName(exercise.name) + ', set ' + label + (both ? ' done, both sides' : ' done'));
      }
    }
    pending = side === 'L' ? {row, setup} : null;
  });
}

// The current step is local to the visible workout and never drives the rest clock.
function highlightSet(preferred, card) {
  if (!s || s.preview || s.existing || !(s.started || s.test)) return;
  const list = $('sessionList');
  const current = list.querySelector('.set-row[aria-current="step"]');
  const eligible = row => row?.querySelector('.d:enabled:not(:checked)') &&
    (!row.hasAttribute('data-warmup') || row.closest('.warmup-pending'));
  const first = scope => scope?.querySelector('.warmup-pending .warmup-sets .d:enabled:not(:checked), .work-sets .d:enabled:not(:checked)')?.closest('tr');
  let next = eligible(preferred) ? preferred : null;
  if (!next && !card && eligible(current)) next = current;
  card ??= current?.closest('.ex-card') || cards().find(c => s.exercises[+c.dataset.index].name===s.selected);
  if (!next && card) {
    for (let row = (preferred || current)?.nextElementSibling; row && card.contains(row); row = row.nextElementSibling) {
      if (eligible(row)) { next = row; break; }
    }
    next ||= first(card);
    for (let item = card.nextElementSibling; !next && item; item = item.nextElementSibling) next = first(item);
  }
  next ||= first(list);
  if (next === current) return;
  current?.removeAttribute('aria-current');
  if (!next) return;
  next.setAttribute('aria-current','step');
}

function revealNextSet(list, card, check) {
  const next = list.querySelector('[aria-current="step"]');
  const nextCard = next?.closest('.ex-card');
  if (!nextCard || nextCard === card || !(card.compareDocumentPosition(nextCard) & Node.DOCUMENT_POSITION_FOLLOWING)) return;
  if (check.matches(':focus-visible') || document.activeElement?.matches('.set-row :is(.w,.r)')) return;

  // Keep the new set just above the dock if it is obscured. Leave visible work in place.
  const dock = $('session').querySelector('.session-dock').getBoundingClientRect();
  const bottom = list.getBoundingClientRect().bottom;
  const edge = dock.height ? Math.min(bottom,dock.top) : bottom;
  const clipped = next.getBoundingClientRect().bottom - edge + 12;
  if (clipped > 0) list.scrollTop += clipped;
}

function sideMode(row, exercise) {
  if (pairedRound(row,exercise)) return 'Paired';
  const links = linkedPartner(row,exercise) && JSON.parse(row.dataset.links);
  if (links?.w && !links.r) return 'Weight linked';
  if (links?.r && !links.w) return isSecondsTarget(exercise.target) ? 'Time linked' : 'Reps linked';
  return 'Independent';
}

function updateSideActions(card, exercise, sets) {
  const actions = card.querySelector('.matching-side-actions');
  if (!actions) return;
  const rows = card.querySelector('.work-sets tbody').rows;
  const hint = card.querySelector('[data-pair-hint]');
  if (hint) {
    const row = [...rows].find(tr => sidePartner(tr) && !tr.querySelector('.d').checked);
    hint.hidden = !row;
    if (row) {
      const mode = sideMode(row,exercise);
      const label = row.querySelector('.set-label').textContent;
      hint.dataset.pairHint = row.sectionRowIndex;
      render(hint,html`<span>${mode === 'Paired' ? icons.layers : icons.swap}Set ${label.slice(1)} · ${mode}</span>
        <span>${icons.edit} Edit ${label.startsWith('R') ? 'right' : 'left'}</span>`);
    }
  }
  render(actions, sets.map((set,i) => {
    const row = rows[i];
    const partner = sidePartner(row)?.sectionRowIndex;
    const target = sets[partner];
    if (!set.done || !target || target.done || target.touched || target.clock?.since || target.clock?.elapsed ||
        (target.w && target.w !== set.w) || (target.r && target.r !== set.r)) return '';
    const from = row.querySelector('.set-label').textContent, to = rows[partner].querySelector('.set-label').textContent;
    const timed = isSecondsTarget(exercise.target);
    return html`<button type="button" class="btn btn-soft btn-sm" data-match-side="${i}" data-match-target="${partner}" data-key="match-${i}"
      aria-label="Log ${to} with the same weight and ${timed ? 'seconds' : 'reps'} as ${from}">
      ${icons.copy}Log ${to} like ${from}
      <span>${set.w ? showLoad(set.w)+' '+displayUnit()+' × ' : ''}${set.r}${timed ? ' sec' : set.w ? '' : ' reps'}</span>
    </button>`;
  }));
}

function updateProgress(changedCard) {
  if (!changedCard) s.progressByExercise = [];
  for (const card of changedCard ? [changedCard] : cards()) {
    const index = Number(card.dataset.index);
    const exercise = s.exercises[index];
    const sets = collectSets(card);
    const rows = card.querySelector('.work-sets tbody').rows;
    labelSetRounds(rows, exercise, sets);
    const removable = [...rows].filter(row => !row.classList.contains('second-side')).length > 1;
    card.toggleAttribute('data-removable-set', removable);
    card.querySelector('[data-remove-set]').disabled = s.preview || !removable;
    const warmups = card.querySelector('.warmup-sets tbody');
    if (warmups) labelSetRounds(warmups.rows, exercise, collectSets(card,true), true);
    const progress = workingSetProgress({...exercise, sets});
    s.progressByExercise[index] = {...progress, hasUnchecked: sets.some(set => !set.done)};
    const count = card.querySelector('.ex-count');
    count.firstElementChild.textContent = progress.done + '/' + progress.total;
    count.lastElementChild.textContent = `${progress.done} of ${progress.total} working sets complete${partialSetText(progress.partial)}`;
    count.toggleAttribute('data-started', progress.done > 0);
    card.classList.toggle('complete', progress.total > 0 && progress.done === progress.total);
    updateSideActions(card,exercise,sets);
    updateWarmupLock(card);
  }
  let done = 0, total = 0, partial = 0;
  const incomplete = [];
  s.progressByExercise.forEach((progress, index) => {
    done += progress.done;
    total += progress.total;
    partial += progress.partial;
    if (progress.hasUnchecked) incomplete.push(s.exercises[index].name);
  });
  s.progress = {done, total, partial, incomplete};
  highlightSet();
  const progress = $('sessionProgress');
  const percent = total ? done / total * 100 : 0;
  progress.style.strokeDasharray = percent + ' 100';
  progress.parentElement.setAttribute('aria-valuenow', String(Math.round(percent)));
  $('sessionSets').textContent = done + '/' + total + ' sets' + partialSetText(partial);
  progress.parentElement.setAttribute('aria-valuetext', `${done} of ${total} working sets complete${partialSetText(partial)}`);
  if (!s.retro && !s.preview && !s.test && total) $('sessionDate').textContent = done + '/' + total + ' sets' + (s.started && progressShared() ? ' · Sharing' : '');
  syncWorkoutStatus();
}

function refreshPersonalRecord(exercise, card) {
  if (s.test || isSecondsTarget(exercise.target) || !hasComparableWeight(exercise.name)) return;
  const currentSetup = setupKey(recordedSetup(exercise));
  const key = JSON.stringify([exercise.name,currentSetup]);
  const previous = s.prs.get(key) || {baseline: bestCompletedWeight(state.logs, exercise), current: 0};
  const best = collectSets(card).reduce((max, set) =>
    setupKey(recordedSetup(exercise,set)) === currentSetup && set.done && Number(set.r) > 0 ? Math.max(max, Number(set.w) || 0) : max, 0);
  const message = previous.baseline > 0 && best > previous.baseline && best !== previous.current
    ? 'New PR · ' + exercise.name + ' · ' + showLoad(best) + ' ' + displayUnit() : '';
  s.prs.set(key, {baseline: previous.baseline, current: best});
  return message;
}

function partialSetText(n) {
  return n ? ` · ${n} incomplete ${n === 1 ? 'pair' : 'pairs'}` : '';
}

const draftRows = new WeakMap();
function saveDraft(changedCard) {
  if (!s || s.preview) return null;
  const ex = {}, warmups = {}, targets = {};
  for (const card of cards()) {
    const exercise = s.exercises[+card.dataset.index];
    let rows = changedCard && changedCard !== card ? draftRows.get(card) : null;
    if (!rows) {
      rows = { working: collectSets(card), warmups: collectSets(card, true) };
      draftRows.set(card, rows);
    }
    ex[exercise.name] = rows.working;
    warmups[exercise.name] = rows.warmups;
    targets[exercise.name] = exercise.target;
  }
  const draft = { lastExercise:s.selected, exerciseNotes:Object.fromEntries(s.exercises.map(e => [e.name,e.note || ''])), sessionSetupChanges:s.sessionSetupChanges || [], sessionSwaps:s.sessionSwaps || {}, skippedWarmups:s.skippedWarmups || [], day: s.day, date: s.date, key: s.key, startedAt: s.startedAt, active: Date.now(), ex, warmups, targets,
    sideModes: Object.fromEntries(s.exercises.map(e => [e.name, !!e.unilateral])),
    attachments: Object.fromEntries(s.exercises.map(e => [e.name, e.attachment || 'none'])),
    ...(s.quick ? { quick: true, quickExercises: s.exercises, independent:s.independent } : s.existing ? {} : {sessionExercises:s.exercises}),
    ...(s.foodChanged.length ? { nutrition: sanitizeNutrition(pick(s.nutrition, s.foodChanged)), foodChanged: s.foodChanged } : {}) };
  if (!s.test) writeDraft(s.draftId, draft);
  return draft;
}

function select(card, target) {
  // Skip replaces the cards before its click finishes bubbling.
  if (!card?.isConnected) return;
  const row = target?.closest('.set-row');
  if (!row || !row.querySelector('.d').checked) highlightSet(row,card);
  const e = s.exercises[+card.dataset.index];
  if (s.selected === e.name && card.classList.contains('active')) return;
  s.selected = e.name;
  cards().forEach((c) => c.classList.toggle('active', c === card));
  renderRest();
}

// A tap changes the editing position only. The exercise that finished the
// round keeps its countdown, including across Back, restore and adjustments.
function restExercise() {
  const name = s?.rounds?.at(-1)?.name || s?.restName;
  return s?.exercises.find(e => e.name === name);
}

// The rest policy stays in restState. A round owns its deadline change.
function liveRest(exercise) {
  const now = Date.now();
  const result = restState(exercise, s.doneAt, s.anyAt, now, s.finished);
  const latest = s.rounds?.at(-1);
  const until = latest?.adjusted?.[exercise.name] ??
    (result.remaining ? s.anyAt + restState(exercise, s.doneAt, s.anyAt, s.anyAt, s.finished).remaining * 1000 : 0);
  const remaining = Math.max(0, Math.ceil((until - now) / 1000));
  return { ...result, until, remaining, ready:remaining === 0 };
}
function recordRest(row, exercise, complete) {
  if (!s.started || state.settings.restTimers === false) return;
  s.rounds ??= [];
  if (!s.rounds.length) s.restBase = { doneAt:{...s.doneAt}, anyAt:s.anyAt, finished:s.finished };
  const id = newSessionId(), at = Date.now();
  row.dataset.round = id;
  const partner = sidePartner(row);
  if (partner) partner.dataset.round = id;
  const group = muscleGroup(exercise.cat);
  s.doneAt[group] = s.anyAt = at;
  s.finished = complete && exercise.rest ? { at, rest:exercise.rest } : null;
  s.rounds.push({ id, group, at, name:exercise.name, finished:s.finished });
  s.wasWaiting = true;
}
function undoRest(row) {
  const id = row.dataset.round;
  if (!id || !s.rounds?.some(item => item.id === id)) return;
  s.rounds = s.rounds.filter(item => item.id !== id);
  replayRest();
}

function replayRest() {
  const last = s.rounds.at(-1);
  s.doneAt = {...s.restBase?.doneAt};
  for (const item of s.rounds) s.doneAt[item.group] = item.at;
  s.anyAt = last?.at || s.restBase?.anyAt || 0;
  s.finished = last ? last.finished : s.restBase?.finished || null;
  s.wasWaiting = false;
  renderRest();
}

function renderRest() {
  const bar = $('restBar');
  syncWorkoutStatus();
  if (state.settings.restTimers === false || !s?.started) { bar.hidden = true; if (s) s.wasWaiting = false; return; }
  const e = restExercise();
  if (!e || !s.anyAt) { bar.hidden = true; return; }
  const r = liveRest(e);
  bar.hidden = r.ready;
  bar.classList.toggle('ready', r.ready);
  bar.querySelector('.rest-adjust').hidden = r.ready || !s.rounds?.length;
  $('restEx').textContent = workoutExerciseTitle(e.name, e.unilateral);
  $('restTime').textContent = r.ready ? 'GO' : fmtClock(r.remaining);
  $('restSub').textContent = r.ready ? 'Rested. You are good to go.' : r.reason === 'next' ? 'Before next exercise' : r.reason === 'same' ? 'Same muscle' : '30 s minimum';
  if (s.wasWaiting && r.ready) { if (!nativeRestAlerts() && state.settings.restVibration !== false) haptic([200, 100, 200]); beep(); $('restAnnounce').textContent = 'Rest over for ' + workoutExerciseTitle(e.name, e.unilateral); }
  s.wasWaiting = !r.ready;
}

function beep() { if (!nativeRestAlerts()) playRestSound(); }
function unlockAudio() { unlockRestAudio(); }

function readClock(el) {
  return {since:Number(el.dataset.since), elapsed:Number(el.dataset.elapsed), cued:!!el.dataset.cued};
}
function paintClock(el) {
  const clock = readClock(el);
  const seconds = Math.floor(timerElapsed(clock)/1000);
  const display = el.querySelector('output'), time = fmtClock(seconds);
  if (display.textContent !== time) display.textContent = time;
  const toggle = el.querySelector('[data-clock-toggle]'), reset = el.querySelector('[data-clock-reset]');
  const action = clock.since ? 'Pause' : clock.elapsed ? 'Resume' : 'Start';
  if (toggle.textContent !== action) toggle.textContent = action;
  const done = el.closest('tr').querySelector('.d').checked || !!el.closest('.warmup-pending .work-sets');
  if (toggle.disabled !== done) toggle.disabled = done;
  if (reset.disabled !== done) reset.disabled = done;
  const hideReset = !clock.since && !clock.elapsed;
  if (reset.hidden !== hideReset) reset.hidden = hideReset;
  if (clock.since && !clock.cued && +el.dataset.goal > 0 && seconds >= +el.dataset.goal) {
    el.dataset.cued = '1';
    if (!document.hidden) { haptic(100); playRestSound(); }
    saveDraft(el.closest('.ex-card'));
  }
}
function tick() {
  if (!s) return;
  for (const clock of holdClocks) if (Number(clock.dataset.since)) paintClock(clock);
  if (s.started) $('sessionClock').textContent = fmtClock((Date.now() - s.startedAt) / 1000);
  renderRest();
}

function startClock() {
  tick();
  tickTimer = setInterval(tick, 1000);
  lockScreen();
}

async function lockScreen() {
  const session = s;
  if (!session?.started || document.hidden || !navigator.wakeLock || wakeLock || requestingWakeLockFor === session) return;
  requestingWakeLockFor = session;
  try {
    const lock = await navigator.wakeLock.request('screen');
    if (s !== session || document.hidden) {
      await lock.release();
      return;
    }
    wakeLock = lock;
    lock.addEventListener('release', () => { if (wakeLock === lock) wakeLock = null; });
  } catch { /* The device can deny screen wake locks. */ }
  finally { if (requestingWakeLockFor === session) requestingWakeLockFor = null; }
}

function unlockScreen() {
  const lock = wakeLock;
  wakeLock = null;
  if (lock) lock.release().catch(() => {});
}

function setBackgroundInert(on) {
  ['app', 'bottomNav', 'activeBar', 'accountGate'].forEach((id) => { const el = $(id); if (el) el.inert = on; });
}

export function closeSession(fromBack) {
  if (!s) return;
  if (!s.test) previewSession.removeItem('gymOpenSession');
  s = null;
  clearInterval(tickTimer);
  unlockScreen();
  $('session').inert = true;
  $('session').hidden = true;
  $('session').removeAttribute('data-exercise-test');
  $('restBar').hidden = true;
  document.body.classList.remove('session-open');
  setBackgroundInert(false);
  const historyClosed = !fromBack && closeLayer ? closeLayer() : undefined;
  closeLayer = null;
  dismissUndo(); // an Undo for a set can't act once the workout is closed
  // Show the "Workout running" bar first, so focus can go back to it.
  emit('gym:active-changed');
  if (returnFocus && document.contains(returnFocus)) returnFocus.focus({ preventScroll: true });
  if (document.activeElement !== returnFocus) {
    const fallback = document.querySelector('#activeBar:not([hidden]) button, .page.active [data-start], .page.active h1');
    if (fallback?.matches('h1') && !fallback.hasAttribute('tabindex')) fallback.setAttribute('tabindex', '-1');
    fallback?.focus({ preventScroll: true });
  }
  returnFocus = null;
  return historyClosed;
}

// Back restores the page scroll asynchronously. Let that finish before
// positioning the editor at the top, even when Plan was far down its list.
async function editPlanFromSession(name) {
  const owner = account.user?.id;
  await closeSession(false);
  if (!s && owner === account.user?.id && Object.hasOwn(state.workouts,name)) emit('gym:edit-running-plan',name);
}

async function start({ confirmed = false } = {}) {
  if (!s || s.preview || s.started || starting) return false;
  const current = s, routine = JSON.stringify(state.workouts[s.day]);
  starting = true;
  try {
    if (!s.quick && !s.existing && s.exercises.some(needsSetup)) {
      const incomplete=Object.entries(state.workouts).map(([name,items])=>[name,items.filter(needsSetup)]).filter(([,items])=>items.length);
      const edit=await openSheet({title:'Complete exercise setup',subtitle:'Choose the missing attachment or position in Plan, then start.',className:'attach-needed-sheet',body:html`${incomplete.map(([name,items])=>html`<button type="button" class="row row-btn" data-fix-routine="${name}"><span class="row-main"><b>${name}</b><small>${items.map(e=>exerciseDisplayName(e.name)).join(', ')}</small></span>${icons.chevron}</button>`)}`,
        onMount(sheet,close){on(sheet,'click','[data-fix-routine]',(_,button)=>close(button.dataset.fixRoutine));},actions:[{label:'Not now',tone:'ghost'}],settleHistory:true});
      if(edit && s===current) await editPlanFromSession(edit);
      return false;
    }
    const other = getActive();
    if (other && other.key !== s.key) {
      const mins = Math.round((Date.now() - other.startedAt) / 60000);
      const ok = await confirmDialog(`${other.day} has been running for ${mins} min. Its sets stay saved as a draft, but its timer stops.`, { title: 'Start this workout instead?', ok: 'Start this one', cancel: 'Keep the other' });
      if (!ok || s !== current) return false;
    } else if (!confirmed) {
      const ok = await confirmDialog('', { title: 'Start workout?', ok: 'Start workout' });
      if (!ok || s !== current) return false;
    }
    if (s.owner !== (account.user?.id ?? null) || s.date !== ymd() ||
        getActive()?.key !== other?.key || (!s.quick && routine !== JSON.stringify(state.workouts[s.day]))) return false;
    s.started = true;
    const first = cards().find(card=>!card.classList.contains('complete'));
    if (first && !cards().some(card=>!card.classList.contains('folded'))) foldCard(first,false);
    s.startedAt = Date.now();
    setActive({ day: s.day, date: s.date, key: s.key, startedAt: s.startedAt, ...(s.quick ? { quick: true } : {}) });
    syncWorkoutStatus({ requestPermission: true });
    saveDraft();
    paintMain();
    highlightSet();
    startClock();
    void askAboutPlates();
    $('restAnnounce').textContent = 'Workout started. The timer is running.';
    return true;
  } finally { starting = false; }
}

async function cancelWorkout() {
  if (!s || !s.started || s.preview || s.existing) return;
  const current = s;
  const ok = await confirmDialog('Discard this unfinished workout and stop its timer?', { title: 'Cancel workout?', ok: 'Cancel workout', cancel: 'Keep workout', danger: true });
  if (!ok || s !== current || s.owner !== (account.user?.id ?? null)) return;
  writeDraft(s.draftId, null);
  const active = getActive();
  if (active && active.key === s.key && active.date === s.date && active.day === s.day) setActive(null);
  closeSession(false);
  toast('Workout cancelled.');
}

function savedRow({w,r,done,note,setup}) {
  return {w,r,done,...(note !== undefined ? {note}:{}),...(setup ? {setup}:{})};
}
function showGap(preferred, focus = false) {
  const open = cards().filter(card => card.querySelector('.work-sets .d:not(:checked)'));
  const card = open.find(c => s.exercises[+c.dataset.index].name === preferred) || open[0];
  const table = card?.classList.contains('warmup-pending') ? '.warmup-sets' : '.work-sets';
  const row = card?.querySelector(table + ' .d:not(:checked):enabled')?.closest('tr');
  if (!row) return;
  foldCard(card,false,false);
  select(card,row);
  if (focus) row.querySelector('[data-adjust-set]')?.focus({preventScroll:true});
  row.scrollIntoView({block:'nearest'});
}

async function finish() {
  if (!s || s.preview) return;
  const current = s;
  const all = cards().map((card) => ({ e: s.exercises[+card.dataset.index], sets: collectSets(card), warmups:collectSets(card,true), hasWarmups:!!card.querySelector('.warmup-sets') || !!s.existing?.exercises.find(x=>x.name===s.exercises[+card.dataset.index].name)?.warmups }));
  const entry = all
    .map(({ e, sets, warmups, hasWarmups }) => ({ name: e.name, note:e.note || '', target: e.target, ...(typeof e.straps === 'boolean' ? {straps:e.straps} : {}), ...(attachmentFor(e.name,e.attachment ?? '')!==undefined?{attachment:e.attachment}:{}), ...(gripFor(e.name,e.grip)!==undefined?{grip:e.grip}:{}), ...(e.unilateral || usesSideRows({name:e.name}) ? {unilateral:!!e.unilateral} : {}), sets: loggedWorkingSets(sets,e.unilateral).map(savedRow), ...(hasWarmups ? {warmups:loggedWorkingSets(warmups.map(row => row.auto && !row.done && !row.note && !row.manualWeight ? {w:'',r:'',done:false} : row),e.unilateral).map(savedRow)} : {}) }))
    .filter((x) => x.sets.length || x.warmups?.length);
  if (!entry.length) { toast('Log at least one set first.'); return; }
  if (!s.existing && !entry.some(e => e.sets.some(row => row.done) || e.warmups?.some(row => row.done))) {
    saveDraft();
    toast('Check a completed set first. Your entries are still in this workout.');
    return;
  }
  const {done, total, partial} = s.progress;
  const duration = s.started ? Math.round((Date.now() - s.startedAt) / 1000) : s.existing?.duration;
  const savedWeight = state.weights.find(item => item.date === s.date)?.weight;
  const requireWeight = !s.existing && !s.test && !bodyWeightOn(state.weights,s.date) &&
    entry.some(e => needsBodyLoad(e) && [...e.sets,...(e.warmups || [])].some(row => row.done));
  const weighIn = !s.existing && !s.test && (s.date === ymd() || requireWeight);
  const showField = requireWeight || (!savedWeight && state.settings.weighInReminder !== false);
  const weighSummary = savedWeight ? weightText(savedWeight) : requireWeight ? 'Required' : 'Optional';
  const unchecked = total - done - partial;
  const remaining = [partialSetText(partial).replace(/^ · /,''),unchecked ? unchecked+' unchecked' : ''].filter(Boolean).join(' · ');
  const completed = entry.filter(e => e.sets.some(set => set.done)).length;
  const answer = await openSheet({
    title:s.existing ? 'Save your changes?' : 'Finish workout?',
    subtitle:s.day + ' · ' + workoutDateLabel(s.date),
    className:'workout-save-sheet',
    onMount(sheet, close) {
      sheet.querySelector('[data-show-gap]')?.addEventListener('click', () => close('gap'));
      sheet.querySelector('[name=weighIn]')?.addEventListener('input', ({target}) => {
        sheet.querySelector('.finish-weigh summary small').textContent = target.value && target.validity.valid
          ? target.value + ' ' + target.dataset.unit : weighSummary;
      });
    },
    body:html`<p class="sr-only">${done} of ${total} working sets complete${remaining ? ' · ' + remaining : ''}</p>
      <div class="workout-finish-totals">
        <div><span>${icons.check} Sets</span><strong>${done}<small> / ${total}</small></strong></div>
        <div><span>${icons.dumbbell} Exercises</span><strong>${completed}</strong></div>
        ${duration != null ? html`<div><span>${icons.clock} Time</span><strong>${fmtClock(duration)}</strong></div>` : ''}
      </div>
      ${s.progress.incomplete.length ? html`<button type="button" class="row row-btn" data-show-gap>
        <span class="row-main"><b>Review unfinished sets</b><small>${remaining}</small></span>${icons.chevron}</button>` : ''}
      ${done === 0 && partial === 0 ? html`<p class="hint">No working sets are checked off. Close this sheet and check off your sets if you want them to count toward your strength rank.</p>` : ''}
      ${weighIn ? html`<details class="finish-weigh"${showField ? html` open` : ''}>
        <summary>${icons.scale} Weigh in<small>${weighSummary}</small>${icons.down}</summary>
        ${weighField(s.date,requireWeight)}
      </details>` : ''}`,
    actions:[{label:'Cancel',tone:'ghost'},{label:'Save workout',tone:'primary',submit:true,onClick:submitWeight}],
  });
  if (!answer || s !== current || s.owner !== (account.user?.id ?? null)) return;
  if (answer === 'gap') { showGap(null, true); return; }
  if (s.date > ymd() || (s.started && getActive()?.key !== s.key) ||
      (s.existing && !state.logs[s.date]?.some(record => sessionKey(s.date, record) === s.key))) return;
  const id = s.existing?.id || (s.key.startsWith(NEW) && s.key !== NEW + 'legacy' ? s.key.slice(NEW.length) : newSessionId());
  // A logged workout that a sync defused while it was open: its text stays defused.
  const stored = s.existing && (state.logs[s.date] || []).find((x) => sessionKey(s.date, x) === sessionKey(s.date, s.existing));
  if (stored && JSON.stringify(stored.exercises) !== s.existingText) {
    entry.forEach((x) => { x.name = defang(x.name); if (x.target) x.target = defang(x.target); [...x.sets,...(x.warmups || [])].forEach((y) => { y.w = defang(String(y.w)); y.r = defang(String(y.r)); }); });
  }
  const time = new Date().toISOString();
  // Sync needs the edit time. Ranks need the time the workout actually occurred.
  const performedAt = s.existing ? s.existing.performedAt ?? s.existing.time ?? ''
    : s.started ? new Date(s.startedAt).toISOString() : time;
  for (const exercise of entry) {
    if (!bodyLoadMode(exercise.name)) continue;
    const saved = s.existing?.exercises.find(item => item.name === exercise.name)?.bodyWeightKg;
    const bodyWeightKg = s.existing ? saved : (cleanBodyWeight(answer.kg) ?? loggedBodyWeight(exercise, s.date));
    if (bodyWeightKg != null) exercise.bodyWeightKg = bodyWeightKg;
  }
  if (s.independent && state.settings.rotation?.on && state.settings.rotation.cycle?.includes(s.day)) {
    toast('This name now matches your rotation. Change the rotation before saving. Your draft is kept.');
    return;
  }
  const record = { id, day: s.day, exercises: entry, time, performedAt };
  const nutrition = sanitizeNutrition(s.nutrition);
  if (nutrition) record.nutrition = nutrition;
  if (duration) record.duration = duration;
  const previous = state.logs[s.date];
  let list = previous || [];
  const oldKey = s.existing ? sessionKey(s.date, s.existing) : null;
  if (oldKey) list = list.filter((x) => sessionKey(s.date, x) !== oldKey);
  state.logs[s.date] = [...list, record];
  if (!saveLogs()) {
    // Nothing was stored (phone storage full): keep the draft and the running timer.
    if (previous) state.logs[s.date] = previous; else delete state.logs[s.date];
    toast('This phone’s storage is full, so the workout was not saved. Your sets are kept: free up space or make a backup, then try again.', { tone: 'error', ms: 9000 });
    return;
  }
  // Sessions saved before ids existed are keyed by their time, which changes now.
  if (oldKey && oldKey !== record.id) markSessionsDeleted([oldKey]);
  if (updatesLastUsed()) {
    entry.forEach(({ name, target, sets }) => {
      const filled = trimSets(sets);
      if (filled.length) state.lastUsed[name] = { sets: filled, ...(isSecondsTarget(target) ? { target } : {}), updatedAt: Date.now() };
    });
    saveLastUsed();
  }
  writeDraft(s.draftId, null);
  const active = getActive();
  if (active && active.key === s.key && active.date === s.date) setActive(null);
  const quickRoutine = s.quick && !s.existing ? sanitizeWorkout(s.exercises.filter(exercise => entry.some(logged => logged.name === exercise.name))) : null;
  const { owner, date, existing } = s;
  if (weighIn && Number.isFinite(answer.kg)) setWeight(s.date,answer.kg);
  const closed = closeSession(false);
  haptic(30);
  if (existing) { toast('Workout saved.'); return; }
  // Wait for Back to restore the page before anchoring it behind the recap.
  await closed;
  if (s || owner !== (account.user?.id ?? null)) return;
  if (date === ymd()) {
    const hero = document.querySelector('#page-today.active .hero-card.done');
    const rect = hero?.getBoundingClientRect();
    if (rect && (rect.top < 0 || rect.bottom > $('bottomNav').getBoundingClientRect().top)) {
      hero.scrollIntoView({block:'center', behavior:'instant'});
    }
  }
  openWorkoutRecap(date, id, { saved: true,
    saveRoutine: quickRoutine?.length ? () => saveQuickRoutine(owner, quickRoutine) : null });
}

async function saveQuickRoutine(owner, exercises) {
  if ((account.user?.id ?? null) !== owner) return;
  const invalid = value => {
    const name = capitalizedWorkoutName(value);
    return !name ? 'Give the routine a name.' : Object.hasOwn(state.workouts, name) ? 'A routine already uses this name.' : '';
  };
  const value = await promptDialog({ title: 'Save as routine', label: 'Routine name', transform: capitalizedWorkoutName, input: {autocapitalize:'sentences'}, ok: 'Save routine', validate: invalid });
  if (value === null || (account.user?.id ?? null) !== owner || invalid(value)) return;
  createWorkout(capitalizedWorkoutName(value), exercises);
  toast('Routine saved to Plan.');
}

// Food and drink before or after the session: what (quick picks and/or a
// short note), when, and optionally water and protein. No calories on purpose.
const pick = (obj, keys) => Object.fromEntries(keys.filter((k) => obj[k]).map((k) => [k, obj[k]]));

/** The open workout's food: the saved workout's, with the sides changed in its draft taken from the draft. */
function draftFood(resume, existing) {
  const saved = sanitizeNutrition(existing?.nutrition) || {};
  if (!resume || !('nutrition' in resume)) return { nutrition: saved, foodChanged: [] };
  // Drafts from before per-side tracking changed both sides.
  const changed = Array.isArray(resume.foodChanged) ? resume.foodChanged.filter((k) => k === 'pre' || k === 'post') : ['pre', 'post'];
  const fromDraft = sanitizeNutrition(resume.nutrition) || {};
  const nutrition = { ...saved };
  changed.forEach((k) => { if (fromDraft[k]) nutrition[k] = fromDraft[k]; else delete nutrition[k]; });
  return { nutrition, foodChanged: changed };
}

/**
 * The food and drink sheet for one side ('pre' or 'post'). Resolves with
 * { entry } (entry null when removed), or null when cancelled.
 */
export function foodSheet(side, current) {
  const now = current || { items: [], note: '', when: '' };
  const label = side === 'pre' ? 'Before training' : 'After training';
  return openSheet({
    title: label,
    subtitle: 'Food and drink. Saved with this workout; friends never see it.',
    className: 'food-sheet',
    body: html`
      <fieldset class="field"><legend>What</legend>
        <div class="chips wrap">${ITEMS.map(([id, name]) => html`<button type="button" class="chip${now.items.includes(id) ? ' on' : ''}" aria-pressed="${now.items.includes(id) ? 'true' : 'false'}" data-item="${id}">${name}</button>`)}</div></fieldset>
      <label class="field"><span>Details (optional)</span><input class="input" name="note" maxlength="${NOTE_MAX}" value="${now.note}" placeholder="e.g. banana and oats" autocomplete="off"></label>
      <fieldset class="field"><legend>When</legend>
        <div class="chips wrap" role="radiogroup">${TIMES[side].map(([id, name], i) => html`<button type="button" class="chip${now.when === id ? ' on' : ''}" role="radio" aria-checked="${now.when === id ? 'true' : 'false'}" tabindex="${now.when === id || (!now.when && i === 0) ? '0' : '-1'}" data-when="${id}">${name}</button>`)}</div></fieldset>
      <div class="food-amounts">
        <label class="field"><span>Water (ml, optional)</span><input class="input" name="water" aria-describedby="food-error" type="number" inputmode="numeric" min="0" max="5000" step="1" value="${now.water ?? ''}"></label>
        <label class="field"><span>Protein (g, optional)</span><input class="input" name="protein" aria-describedby="food-error" type="number" inputmode="decimal" min="0" max="300" step="0.1" value="${now.protein ?? ''}"></label>
      </div>
      <p class="form-error" id="food-error" aria-live="polite"></p>`,
    actions: [
      {
        label: 'Save', tone: 'primary', submit: true,
        onClick: (finish, sheet) => {
          const field = (n) => sheet.querySelector(`[name=${n}]`);
          // badInput: something typed that is not a number (the field's value is then empty).
          const bad = ['water', 'protein'].find((n) => field(n).validity.badInput || (field(n).value !== '' && !field(n).checkValidity()));
          ['water', 'protein'].forEach((n) => (n === bad ? field(n).setAttribute('aria-invalid', 'true') : field(n).removeAttribute('aria-invalid')));
          if (bad) { sheet.querySelector('.form-error').textContent = bad === 'water' ? 'Water: a whole number from 0 to 5000 ml.' : 'Protein: a number from 0 to 300 g (one decimal).'; field(bad).focus(); return; }
          finish({
            entry: sanitizeEntry({
              items: [...sheet.querySelectorAll('[data-item][aria-pressed="true"]')].map((b) => b.dataset.item),
              note: field('note').value,
              when: sheet.querySelector('[data-when][aria-checked="true"]')?.dataset.when || '',
              water: field('water').value,
              protein: field('protein').value,
            }, side),
          });
        },
      },
      ...(current ? [{ label: 'Remove', tone: 'ghost', value: { entry: null } }] : []),
      { label: 'Cancel', tone: 'ghost', value: null },
    ],
    onMount: (sheet) => {
      // "Nothing" and the other picks exclude each other.
      const picks = [...sheet.querySelectorAll('[data-item]')];
      const press = (b, on) => { b.setAttribute('aria-pressed', String(on)); b.classList.toggle('on', on); };
      picks.forEach((b) => {
        b.onclick = () => {
          const on = b.getAttribute('aria-pressed') !== 'true';
          press(b, on);
          if (on) picks.filter((x) => x !== b && (x.dataset.item === 'nothing' || b.dataset.item === 'nothing')).forEach((x) => press(x, false));
        };
      });
      const radios = [...sheet.querySelectorAll('[data-when]')];
      radios.forEach((b) => {
        b.onclick = () => {
          // A second tap clears the choice (it is optional).
          const on = b.getAttribute('aria-checked') !== 'true';
          // The chip used keeps the tab stop, also when its choice was cleared.
          radios.forEach((x) => { const sel = x === b && on; x.setAttribute('aria-checked', String(sel)); x.classList.toggle('on', sel); x.tabIndex = x === b ? 0 : -1; });
        };
      });
    },
  });
}

/**
 * Accessible name of a food button: it starts with the button's visible text
 * (so voice control finds it), then says which side and what was logged.
 */
export function foodLabel(visible, side, entry) {
  return `${visible} ${side === 'pre' ? 'food before' : 'food after'}${entry ? ': ' + entrySummary(entry, side) : ''}`;
}



export function initSession() {
  initWorkoutStatus(() => {
    const a = getActive();
    if (!a) return;
    if (s) closeSession(false);
    openSession(a.day, a.date, { key: a.key });
  });
  const settingsChanged = () => {
    if (state.settings.restTimers === false && s) { s.rounds = []; s.restBase = null; s.doneAt = {}; s.anyAt = 0; s.finished = null; s.wasWaiting = false; }
    if (s) renderRest(); else syncWorkoutStatus();
  };
  listen('gym:settings-changed', settingsChanged);
  listen('gym:preferences-updated', settingsChanged);
  listen('gym:active-changed', () => syncWorkoutStatus());
  listen('gym:logs-updated', () => syncWorkoutStatus());
  // Routines renamed by the sync's defusing: the running workout and drafts follow.
  listen('gym:routines-renamed', (e) => Object.entries(e.detail || {}).forEach(([from, to]) => renameRunningWorkout(from, to)));
  // A sync defused exercise names in the open workout's routine: the workout
  // follows, so it is saved (and its last-used values kept) under the new names.
  listen('gym:plan-updated', () => {
    if (s?.preview || s?.test || s?.quick) return;
    const routine = new Map((state.workouts[s?.day] || []).map((e) => [e.name, e]));
    if (!s || !state.workouts[s.day]) return;
    let changed = false;
    s.exercises = s.exercises.map((e, i) => {
      const clean = defang(e.name);
      const now = routine.get(e.name) || (clean !== e.name ? routine.get(clean) : null);
      if (!now) return e;
      // The routine has the defused name or target: the workout takes it.
      const target = now.target !== e.target && now.target === defang(e.target || '') ? now.target : e.target;
      if (now.name === e.name && target === e.target) return e;
      changed = true;
      if (now.name !== e.name) {
        const title = document.getElementById('ex-title-' + i);
        if (title) title.textContent = now.name;
        // Its last-used values move along, so there are not two for one exercise.
        if (state.lastUsed[e.name] && !state.lastUsed[now.name]) state.lastUsed[now.name] = { ...state.lastUsed[e.name], updatedAt: Date.now() };
        delete state.lastUsed[e.name];
      }
      return { ...e, name: now.name, target };
    });
    if (changed) { saveDraft(); saveLastUsed(); }
    if (s.started && !s.existing && !s.quick && state.workouts[s.day]) {
      // Match the workout entry path so a sync of identical rows preserves focus.
      const saved = sanitizeWorkout(state.workouts[s.day]);
      const plan = (state.settings.deloadWeek ? deloadWorkout(saved) : saved).map(exercise =>
        withLoggingSides({ ...exercise, unilateral: usesSideRows(exercise) }));
      const draft = saveDraft();
      const merged = applyRunningPlan(s.exercises, plan, draft);
      if (JSON.stringify(merged) !== JSON.stringify(s.exercises)) {
        s.exercises = merged;
        if (!merged.some(e => e.name === s.selected)) s.selected = merged[0]?.name;
        renderSession(draft);
        saveDraft();
        renderRest();
      }
    }
  });
  const root = $('session');
  replaceContent(root, html`
    <div class="session-workspace">
      <header class="session-top">
        <div class="session-top-row">
          <div class="session-heading">
            <button type="button" class="icon-btn session-back" id="sessionBack" aria-label="Back">${icons.back}</button>
            <div class="session-heading-text">
              <p class="eyebrow" id="sessionDate"></p>
              <h2 id="sessionTitle" tabindex="-1"></h2>
            </div>

          </div>
          <div class="session-clock"><span id="sessionClock">0:00</span><small id="sessionClockLabel">Not started</small></div>
        </div>

        <svg class="workout-progress" aria-label="Working sets" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0"><path id="sessionProgress" pathLength="100" /></svg>
        <span class="sr-only" id="sessionSets">0/0 sets</span>
      </header>
      <div class="session-scroll" id="sessionList"></div>
    </div>
    <div class="session-dock">
    <div class="set-keyboard-actions">
      <button type="button" class="btn btn-ghost" data-set-keyboard="done">Done typing</button>
      <button type="button" class="btn btn-soft" data-set-keyboard="next">Next field</button>
    </div>
    <div class="rest-bar" id="restBar" hidden role="timer" aria-label="Rest timer" aria-live="off">
      <div class="rest-main"><small class="rest-label">Rest</small><span class="rest-time" id="restTime"></span></div>
      <span class="rest-exercise" id="restEx"></span><span class="sr-only" id="restSub"></span>
      <div class="rest-adjust"><button class="link-btn" type="button" data-rest-delta="-15" aria-label="Shorten rest by 15 seconds">−15 s</button>
        <button class="link-btn" type="button" data-rest-delta="15" aria-label="Extend rest by 15 seconds">+15 s</button></div>
      <button type="button" class="btn btn-ghost btn-sm" id="restSkip">Skip</button>
    </div>
    <p class="sr-only" id="restAnnounce" aria-live="polite"></p>
    <footer class="session-footer"><button type="button" class="btn btn-primary btn-lg" id="sessionMain">Start workout</button><button type="button" class="btn btn-ghost" id="sessionOptions" aria-label="Workout options" aria-haspopup="dialog" hidden>${icons.more}</button></footer></div>`);

  // Supply the workout overlay with masks from the same stroke icons used by Plan.
  const sheets = $('sheetRoot');
  for (const [name,icon] of Object.entries({overview:icons.label,gear:icons.dumbbell,variants:icons.copy})) {
    const svg = String(icon).replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" fill="none" stroke="black" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" ');
    sheets.style.setProperty('--workout-' + name, 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")');
  }

  const dock = root.querySelector('.session-dock');
  new ResizeObserver(() => {
    root.style.setProperty('--session-dock-height', dock.offsetHeight + 'px');
  }).observe(dock);
  const header = root.querySelector('.session-top');
  new ResizeObserver(() => {
    const width = header.clientWidth;
    const height = header.clientHeight;
    if (width > 44 && height >= 22) $('sessionProgress').setAttribute('d',
      `M 1.5 ${height - 22} a 20.5 20.5 0 0 0 20.5 20.5 H ${width - 22} a 20.5 20.5 0 0 0 20.5 -20.5`);
  }).observe(header);

  $('sessionOptions').onclick = async () => {
    if (!s?.started || s.preview || s.existing) return;
    const current = s, button = $('sessionOptions');
    const sharing = progressShared();
    const action = await actionSheet(button, s.day, [
      s.exercises.length > 1 && {key:'jump', label:'Jump to exercise', icon:icons.list},
      s.quick && {key:'add', label:'Add exercise', icon:icons.plus},
      !s.independent && Object.hasOwn(state.workouts,s.day) && {
        key:'plan', label:'Edit plan', icon:icons.edit,
        detail:s.quick ? 'Changes apply to future workouts' : '',
      },
      account.ready && account.user && !s.test && (sharing || s.exercises.length) &&
        {key:'share', label:sharing ? 'Stop sharing progress' : 'Share live progress', icon:icons.users},
      {key:'cancel', label:'Cancel workout', icon:icons.trash, danger:true},
    ]);
    if (!action || current !== s) return;
    if (action === 'share') {
      if (!sharing && !await confirmDialog('Accepted friends can see exercise names and completed set counts for this workout. Weights, reps and notes stay private. Sharing ends when you stop or finish. Offline changes can take up to 90 seconds to clear.',
        {title:'Share live progress?',ok:'Share this workout'})) return;
      if (current !== s || current.owner !== account.user?.id || !s.started || getActive()?.key !== s.key) return;
      if (!sharing) saveDraft();
      const message = await setProgressSharing(!sharing);
      if (current === s && current.owner === account.user?.id) { updateProgress(); toast(message); }
      return;
    }
    if (action === 'cancel') return cancelWorkout();
    if (action === 'add') return list.querySelector('[data-quick-exercise]')?.click();
    if (action === 'jump') {
      const picked = await chooseOption({trigger:button, title:'Jump to exercise', selected:s.selected,
        options:s.exercises.map((exercise,i) => ({
          value:exercise.name, label:exerciseDisplayName(exercise.name),
          description:cards()[i].querySelector('.ex-count .sr-only').textContent,
        }))});
      if (current !== s || !picked) return;
      const card = cards().find(el => s.exercises[+el.dataset.index].name === picked);
      if (!card) return;
      foldCard(card,false);
      select(card);
      card.scrollIntoView({block:'start'});
      card.querySelector('.exercise-title-link').focus({preventScroll:true});
      return;
    }
    saveDraft();
    await editPlanFromSession(s.day);
  };
  listen('gym:open-update', () => closeSession(false));
  $('sessionMain').onclick = () => { if (!s || s.preview) return; if (s.test) { closeSession(false); return; } unlockAudio(); if (s.retro || s.started) finish(); else start(); };
  on($('restBar'),'click','[data-rest-delta]',(_, button) => {
    const latest = s?.rounds?.at(-1);
    const exercise = restExercise();
    if (!latest || !exercise || liveRest(exercise).ready) return;
    latest.adjusted = { ...latest.adjusted, [exercise.name]:liveRest(exercise).until + Number(button.dataset.restDelta)*1000 };
    renderRest();
  });
  $('restSkip').onclick = () => {
    const e = restExercise();
    if (!e) return;
    // Like the original app: skip the rest for this muscle group only.
    s.rounds = [];
    s.restBase = null;
    s.doneAt[muscleGroup(e.cat)] = 0;
    s.anyAt = 0;
    s.finished = null;
    renderRest();
  };
  $('sessionBack').addEventListener('click', () => { if (s) closeSession(false); });
  root.addEventListener('keydown', (e) => { if (e.key === 'Escape' && s && !document.querySelector('.sheet-backdrop')) closeSession(false); });

  const list = $('sessionList');
  on(list,'click','[data-exercise-guide], .exercise-title-link', (_,button) => {
    if (!s?.preview && button.matches('.exercise-title-link')) {
      const card = button.closest('.ex-card');
      foldCard(card,!card.classList.contains('folded'));
      return;
    }
    const index = Number(button.closest('.ex-card')?.dataset.index);
    const setup = s?.exercises[index];
    if (setup) void openExerciseGuide({ exerciseId:setup.name, trigger:button, setup });
  });
  on(list,'click','.ex-count',(_,button)=>{
    const card = button.closest('.ex-card');
    foldCard(card,!card.classList.contains('folded'));
  });
  on(list,'click','[data-adjust-set]',(_,button)=>void adjustSet(button));
  on(list,'click','[data-pair-hint]',(_,button)=>{
    const row = button.closest('.ex-card').querySelector('.work-sets tbody').rows[Number(button.dataset.pairHint)];
    const adjust = row?.querySelector('[data-adjust-set]');
    if (adjust && !adjust.disabled) void adjustSet(adjust);
  });
  holdClocks = list.getElementsByClassName('hold-clock');
  on(list,'click','[data-pick-weight],[data-pick-reps]',(_,button)=>void pickSetValue(button));
  const setField = '.set-row :is(.w,.r):not([readonly],:disabled,[hidden])';
  const nextSetField = (field) => {
    const row = field.closest('.set-row');
    const fields = [...list.querySelectorAll(setField)];
    const next = fields.slice(fields.indexOf(field) + 1).find((input) =>
      (row.contains(input) || !input.closest('.set-row').classList.contains('done')) &&
      !input.closest('.folded') && input.getClientRects().length);
    if (!next) return field.blur();
    next.focus({ preventScroll: true });
    next.closest('.set-row').scrollIntoView({block:'nearest'});
  };
  list.addEventListener('keydown', (event) => {
    if (event.key !== 'Enter' || event.isComposing || !event.target.matches(setField)) return;
    event.preventDefault();
    nextSetField(event.target);
  });
  const keyboardActions = dock.querySelector('.set-keyboard-actions');
  keyboardActions.addEventListener('pointerdown', (event) => {
    if (event.target.closest('button')) event.preventDefault();
  });
  on(keyboardActions, 'click', 'button[data-set-keyboard]', (_, button) => {
    const field = document.activeElement;
    if (!field?.matches(setField)) return;
    if (button.dataset.setKeyboard === 'next') nextSetField(field);
    else field.blur();
  });
  on(list,'click','[data-log-body]',(_,button) => logWorkoutWeight(button.closest('.ex-card')));
  listen('gym:weights-updated', () => {
    if (s) for (const button of list.querySelectorAll('[data-log-body]')) render(button,bodyLoadLabel(s.date));
  });
  on(list,'click','[data-session-setup]',async (_,button) => {
    if (!s || s.preview || s.existing) return;
    const current = s, index = +button.closest('.ex-card').dataset.index;
    const replacement = await changeSetup(button);
    if (s === current && !button.isConnected) {
      const card = replacement || cards()[index];
      (card?.querySelector('[data-session-setup]') || card?.querySelector('[data-exercise-options]'))?.focus({preventScroll:true});
    }
  });
  on(list,'click','[data-exercise-options]',async (_, button) => {
    if (!s || s.preview) return;
    const card = button.closest('.ex-card'), index = +card.dataset.index;
    const current = s, exercise = s.exercises[index];
    const action = await actionSheet(button, exerciseDisplayName(exercise.name), [
      {key:'guide', label:'Exercise guide', icon:icons.image},
      !s.existing && canChangeSetup(exercise) && {key:'setup', label:'Change setup', icon:icons.settings},
      !s.existing && setupSources(exercise,s.day).length > 0 && {key:'copy-setup', label:'Copy setup from another day', icon:icons.copy},
      s.existing && setupAttachments(exercise.name,exercise.unilateral).length && {key:'attachment', label:'Change attachment', icon:icons.edit},
      button.dataset.warmupAvailable && {key:'warmup', label:'Add warm-up', icon:icons.flame},
    ]);
    if (!action || current !== s || s.exercises[index] !== exercise || !card.isConnected) return;
    if (action === 'guide') await openExerciseGuide({exerciseId:exercise.name, setup:exercise, trigger:button});
    const preset = action === 'copy-setup' && await chooseDaySetup(button,exercise,s.day);
    if (current !== s || s.exercises[index] !== exercise || !card.isConnected) return;
    const replacement = action === 'setup' || preset ? await changeSetup(button,preset) : null;
    if (action === 'attachment') await editAttachment(button);
    if (action === 'warmup') offerWarmup(button);
    if (s === current && !card.isConnected) {
      (replacement || cards()[index])?.querySelector('[data-exercise-options]')?.focus({preventScroll:true});
    }
  });
  function offerWarmup(button) {
    const card=button.closest('.ex-card'), exercise=s.exercises[+card.dataset.index];
    const draft=saveDraft(), profile=warmupProfile(exercise);
    if (!profile || !draft) return;
    s.skippedWarmups=s.skippedWarmups.filter(name=>name!==exercise.name);
    draft.warmups[exercise.name]=warmupSuggestions(exercise,profile,exercise.unilateral ? 2 : 1,draft.ex[exercise.name]);
    renderSession(draft);saveDraft();
    void askAboutPlates();
  }
  on(list,'click','[data-skip-warmup]',(_,button) => {
    const card = button.closest('.ex-card');
    s.skippedWarmups.push(s.exercises[+card.dataset.index].name);
    const draft=saveDraft();
    const exercise = s.exercises[+card.dataset.index];
    const rows = draft.warmups[exercise.name];
    const keep = row => row.done || !!row.note;
    draft.warmups[exercise.name] = exercise.unilateral
      ? loggedWorkingSets(rows.map(row => keep(row) ? row : {w:'',r:'',done:false}),true)
      : rows.filter(keep);
    const index = +card.dataset.index;
    renderSession(draft);saveDraft();
    const next = cards()[index];
    highlightSet(next?.querySelector(".work-sets tbody tr"),next);
    next?.querySelector('.work-sets [data-adjust-set]')?.focus({preventScroll:true});
    next?.scrollIntoView({block:'start'});
  });
  on(list,'click','[data-clock-toggle],[data-clock-reset]',(_,btn) => {
    if (!s?.started && !s?.test) { toast('Start the workout first.'); return; }
    const row = btn.closest('tr'), el = btn.closest('.hold-clock');
    if (row.querySelector('.d').checked) return;
    const clock = readClock(el);
    if (btn.hasAttribute('data-clock-reset')) {
      el.dataset.elapsed = el.dataset.since = '0'; el.dataset.cued = '';
      row.querySelector('.r').value = '';
    } else if (clock.since) {
      el.dataset.elapsed = timerElapsed(clock); el.dataset.since = '0';
      row.querySelector('.r').value = Math.floor(Number(el.dataset.elapsed)/1000);
    } else el.dataset.since = Date.now();
    paintClock(el);
    if (btn.hidden) el.querySelector('[data-clock-toggle]').focus({preventScroll:true});
    saveDraft(row.closest('.ex-card'));
  });
  async function changeSetup(button, preset) {
    const card = button.closest('.ex-card'), index = +card.dataset.index, exercise = s.exercises[index];
    const current = s;
    const routineEntry = () => !s.test && !s.quick && !s.existing && state.workouts[s.day]?.find(item => item.name === exercise.name);
    const initial = routineEntry();
    const initialPlan = initial && JSON.stringify(sanitizeExercise(initial));
    const {movement, versions, family, attachments} = setupChoices(exercise);
    const here = versions.find(v => sameVersion(v, exercise))?.name;
    const limb = family?.limb === 'leg' ? 'leg' : 'arm';
    const currentSetup = recordedSetup(exercise);
    const initialSetup = preset || currentSetup;
    const kit = card.querySelector('.session-kit');
    const canChangeMode = !!family;
    const oneSideAtATime = needsLoggingSides(exercise.name)
      ? rankModelEntry(exercise.name)?.unilateral ?? false : exercise.unilateral;
    // Both catalogue spellings describe the same machine. Keep the active ID for its history.
    const assisted = ['Assisted Pull-Up','Assisted Pull-Ups'];
    const assistedId = assisted.includes(here) ? here : versions.find(v => assisted.includes(v.name))?.name;
    const versionItems = versions.filter(v => !assisted.includes(v.name) || v.name === assistedId).map(v => [
      v.name, html`<b>${exerciseFamily(v.name)?.name || exerciseDisplayName(v.name)}</b>${v.equipment && v.equipment !== 'other'
        ? html`<small>${equipmentLabel(v.equipment, movement)}</small>` : ''}`,
    ]);
    const versionCopy = name => versionItems.find(([value]) => value === name)?.[1] || exerciseDisplayName(exercise.name);
    const choices = (name, items, selected) => html`<div class="setup-choices setup-${name === 'attachment' ? 'hardware' : name}">${items.map(([value,label,wide]) => {
      const option = html`<label class="${wide ? 'setup-wide' : ''}"><input type="radio" name="${name}" value="${value}"${selected === value ? ' checked' : ''}>
        <span>${name === 'mode' ? html`<b>${label}</b>` : label}</span></label>`;
      return name === 'version' ? html`<div class="exercise-guide-version">${option}${exerciseGuideButton(value)}</div>` : option;
    })}</div>`;
    // The fields and the saved values must describe the same equipment and side mode.
    function resolveSetup(version, single, attachment, grip) {
      const base = !version || version === here ? exercise.name : version;
      // Several aliases can share a family. Applying the same mode must keep
      // the original movement and the sets already logged under its name.
      if (base === exercise.name && single === !!oneSideAtATime) {
        return {name:base, unilateral:single, attachment, grip};
      }
      const pair = exerciseFamily(base);
      const variant = pair?.variants.find(v => !!v.unilateral === single);
      const name = variant?.name || base;
      const unilateral = !!(variant?.unilateral ?? (base === exercise.name ? single : libraryEntry(name)?.unilateral));
      return {name, unilateral, attachment, grip};
    }
    const setupFields = ({name,unilateral,attachment,grip}) => {
      const hardware = setupAttachments(name,unilateral).filter(key => key !== 'none');
      const positions = loggingPositions(name,attachment,unilateral);
      return html`<div class="setup-overview">${positions.length || hardware.length ? html`<div class="setup-preview" data-position-preview>${setupArtwork('exercise',name,attachment,{detail:true,grip})}</div>` : ''}
        <div data-live-focus>${focusPanel({name,unilateral,attachment,grip},hardware)}</div></div>
        ${hardware.length ? html`<fieldset><legend>Attachment</legend>${choices('attachment', attachmentTiles({name,unilateral,attachment},hardware).map(tile => [tile.value,html`${tile.badge}<b>${tile.label}</b>`,tile.wide]), attachment)}</fieldset>` : ''}
        ${positions.length ? html`<fieldset><legend>${positionTitle(name)}</legend>${choices('grip', positions.map(key => [key, html`${setupArtwork('exercise',name,attachment,{grip:key,closeup:true})}<b>${gripLabel({name,grip:key})}</b>`]), grip)}</fieldset>` : ''}`;
    };
    const selectedSetup = sheet => {
      const selected = id => sheet.querySelector(`[name="${id}"]:checked`)?.value;
      const version = selected('version');
      const single = canChangeMode ? selected('mode') === 'single' : version && version !== here
        ? !!libraryEntry(version)?.unilateral : !!oneSideAtATime;
      return {...resolveSetup(version,single,selected('attachment'),selected('grip')), version};
    };
    const result = await openSheet({ title:'Change setup', className:'setup-sheet',
      body:html`${versionItems.length > 1 ? html`<div class="setup-version-picker">
          <details>
            <summary><span data-version-copy>${versionCopy(here)}</span><span>Change version ${icons.down}</span></summary>
            <fieldset><legend class="sr-only">Version</legend>${choices('version',versionItems,here)}</fieldset>
          </details>
          <div data-version-guide>${exerciseGuideButton(here || exercise.name)}</div>
        </div>` : ''}
        <div data-this-version>${setupFields(resolveSetup(here,!!oneSideAtATime,initialSetup.attachment,initialSetup.grip))}</div>
        ${canChangeMode ? html`<fieldset><legend>${limb === 'leg' ? 'Leg mode' : 'Arm mode'}</legend>${choices('mode', [['both', limb === 'leg' ? 'Both legs' : 'Both arms'], ['single', limb === 'leg' ? 'Single leg' : 'Single arm']], oneSideAtATime ? 'single' : 'both')}</fieldset>` : ''}
        ${initial ? html`<label class="toggle"><input type="checkbox" name="routine" checked><span>Save as routine default</span></label>` : ''}`,
      onMount(sheet) {
        // Keep the scope of Apply visible even while scrolling through a long list.
        if (initial) sheet.querySelector('.sheet-actions').prepend(sheet.querySelector('.toggle'));
        const picker = sheet.querySelector('.setup-version-picker details');
        on(sheet,'click','[name=version]',event => {
          if (!event.detail) return; // Arrow keys should keep the radio group open.
          picker.open = false;
          picker.querySelector('summary').focus();
        });
        on(sheet,'click','[data-exercise-guide]',(_,preview) => void openExerciseGuide({
          exerciseId:preview.dataset.exerciseGuide, trigger:preview,
        }));
        const apply = sheet.querySelector('[data-sheet-action="1"]');
        const validate = () => { apply.disabled = needsSetup(selectedSetup(sheet)); };
        validate();
        sheet.addEventListener('change', ({target}) => {
          if (target.name === 'grip') {
            const next = selectedSetup(sheet);
            render(sheet.querySelector('[data-live-focus]'),focusPanel(next));
            render(sheet.querySelector('[data-position-preview]'),setupArtwork('exercise',next.name,next.attachment,{detail:true,grip:next.grip}));
          }
          if (['version','mode','attachment'].includes(target.name)) {
            const next = selectedSetup(sheet);
            if (target.name === 'version') {
              render(sheet.querySelector('[data-version-copy]'),versionCopy(next.version));
              render(sheet.querySelector('[data-version-guide]'),exerciseGuideButton(next.version));
              next.attachment = next.version === here ? currentSetup.attachment : undefined;
              next.grip = next.version === here ? currentSetup.grip : undefined;
              const pair = exerciseFamily(next.version);
              const mode = sheet.querySelector('[name=mode]')?.closest('fieldset');
              if (mode) mode.hidden = !pair || pair.variants.length < 2;
            }
            if (!setupAttachments(next.name,next.unilateral).includes(next.attachment)) next.attachment = undefined;
            Object.assign(next,suggestedSetup(next));
            render(sheet.querySelector('[data-this-version]'),setupFields(next));
          }
          if (kit && ['version','mode','attachment','grip'].includes(target.name)) render(kit,sessionSetupArt(selectedSetup(sheet)));
          validate();
        });
      },
      actions:[{label:'Cancel'},{label:'Apply',tone:'primary',onClick:(close,sheet)=>{
        const selection = selectedSetup(sheet);
        if (!needsSetup(selection)) close({...selection,routine:!!sheet.querySelector('[name=routine]')?.checked});
      }}]});
    if (kit && kit.isConnected) render(kit,sessionSetupArt(exercise));
    if (!result || s !== current || s.owner !== (account.user?.id ?? null) || !button.isConnected) return;
    const draft = saveDraft();
    const routine = result.routine && routineEntry();
    if (result.routine && (!routine || JSON.stringify(sanitizeExercise(routine)) !== initialPlan)) {
      toast('Routine changed. Reopen Setup to apply your changes.');
      return;
    }
    // Cable Curl retains its historical side flag on the base movement.
    const name = exercise.name === 'Cable Curl' &&
      (!result.version || result.version === here) ? exercise.name : result.name;
    if (name !== exercise.name) {
      return swapSessionExercise(index,name,draft,routine,result);
    }
    const remember = () => { if (!s.sessionSetupChanges.includes(exercise.name)) s.sessionSetupChanges.push(exercise.name); };
    const modeChanged = attachments.length > 0 && result.unilateral !== !!exercise.unilateral;
    const attachmentChanged = result.attachment && result.attachment !== (currentSetup.attachment || 'none');
    const gripChanged = result.grip && result.grip !== currentSetup.grip;
    const changed = modeChanged || attachmentChanged || gripChanged;
    const next = {
      attachment: result.attachment ?? exercise.attachment,
      grip: result.grip ?? (modeChanged || attachmentChanged ? undefined : exercise.grip),
      unilateral: modeChanged ? result.unilateral : !!exercise.unilateral,
    };
    // A session-only copy can later become the default without resetting any sets.
    const saveDefault = routine && (changed || (preset && (routine.attachment !== next.attachment ||
      routine.grip !== next.grip || !!routine.unilateral !== next.unilateral)));
    if (changed) {
      applyDraftSetup(draft,exercise,{...exercise,...next});
      remember();
      Object.assign(exercise,next,{sides:next.unilateral?'both':undefined});
    } else if (!preset) {
      const currentKey = setupKey(currentSetup);
      const reference = previousUse(exercise)?.sets || [];
      let index = 0;
      for (const row of draft.ex[exercise.name] || []) {
        if (setupKey(recordedSetup(exercise,row)) !== currentKey) continue;
        const prior = reference[index++];
        if (prior && !row.done && !row.w && !row.r && !row.note && !row.clock?.elapsed && !row.clock?.since) {
          row.w = prior.w;
          row.r = prior.r;
        }
      }
    }
    if (saveDefault) {
      const scale=(next.unilateral?2:1)/(routine.unilateral?2:1);
      routine.attachment=next.attachment;
      routine.grip=next.grip;
      if (scale !== 1) {
        Object.assign(routine,{unilateral:next.unilateral,sides:next.unilateral?'both':undefined,sets:Math.ceil(routine.sets*scale)});
        if(routine.warmupSets) routine.warmupSets=Math.ceil(routine.warmupSets*scale);
      }
    }
    renderSession(draft);saveDraft();
    if (saveDefault) savePlan();
  }
  async function editAttachment(button) {
    const current = s;
    if (!current?.existing || current.preview) return;
    const index = Number(button.closest('.ex-card').dataset.index);
    const exercise = current.exercises[index];
    const options = setupAttachments(exercise.name,exercise.unilateral).filter(value => {
      const arms = attachmentArms(exercise.name,value);
      return !arms || (arms === 'one') === !!exercise.unilateral;
    });
    const value = await chooseAttachment(button,exercise,options);
    if (!value || current !== s || !button.isConnected || value === exercise.attachment) return;
    // Editing a past workout must not leave the old bar grip on a fixed
    // handle or silently assign today's grip to a different completed set.
    const corrected = {...exercise,attachment:value,grip:undefined};
    if (!await completeGrip(button,corrected) || current !== s || !button.isConnected ||
        current.owner !== (account.user?.id ?? null)) return;
    const draft = saveDraft();
    for (const row of draft.ex[exercise.name]) {
      if (row.setup && (row.setup.attachment || 'none') === (exercise.attachment || 'none') &&
          row.setup.unilateral === !!exercise.unilateral) {
        row.setup.attachment = value;
        row.setup.grip = corrected.grip || 'default';
      }
    }
    exercise.attachment = value;
    exercise.grip = corrected.grip;
    renderSession(draft);
    saveDraft();
  }
  on(list, 'click', '[data-match-side]', (event, button) => {
    if (!s || (!s.started && !s.retro) || s.preview) return;
    const rows = button.closest('.ex-card').querySelector('.work-sets tbody').rows;
    const i = Number(button.dataset.matchSide);
    const source = rows[i], target = rows[Number(button.dataset.matchTarget)];
    if (!source?.querySelector('.d').checked || !target || target.querySelector('.d').checked) return;
    if (target.dataset.touched || ['.w','.r'].some(field => target.querySelector(field).value &&
        target.querySelector(field).value !== source.querySelector(field).value)) return;
    for (const field of ['.w', '.r']) target.querySelector(field).value = source.querySelector(field).value;
    paintSetValue(target.querySelector('.w'));
    paintSetValue(target.querySelector('.r'));
    const checkbox = target.querySelector('.d');
    checkbox.focus({preventScroll:true});
    checkbox.click();
  });
  on(list, 'click', '[data-quick-exercise]', async () => {
    if (!s?.quick || s.existing) return;
    const current = s;
    const entry = await pickWorkoutExercise(current.exercises, state.lastUsed);
    if (!entry || s !== current || s.owner !== (account.user?.id ?? null)) return;
    if (s.exercises.some(exercise => sameExercise(exercise.name, entry.name))) return;
    const setup = defaultExerciseSetup(entry);
    if (needsSetup(setup)) return;
    const draft = saveDraft();
    s.exercises.push(withLoggingSides(setup));
    renderSession(draft);
    saveDraft();
    list.querySelector('[data-quick-exercise]')?.focus({ preventScroll: true });
    void askAboutPlates();
    foldCard(cards().at(-1),false);
    list.querySelector('.ex-card:last-of-type')?.scrollIntoView({ block: 'nearest' });
  });
  list.addEventListener('focusin', (e) => {
    if (!s || e.target.closest('[data-exercise-guide], .exercise-title-link')) return;
    if (e.target.matches('input[type=number]')) setTimeout(() => {
      if (document.activeElement !== e.target) return;
      try { e.target.select(); } catch { /* ignore */ }
    }, 0);
    select(e.target.closest('.ex-card'),e.target);
  });
  list.addEventListener('click', (e) => {
    if (!s || e.target.closest('[data-exercise-guide], .exercise-title-link')) return;
    unlockAudio();
    select(e.target.closest('.ex-card'),e.target);
  });
  on(list, 'click', '[data-add]', (e, btn) => {
    if (!s) return;
    const card = btn.closest('.ex-card'), ex = s.exercises[+card.dataset.index], body = card.querySelector('.work-sets tbody');
    const n = body.rows.length;
    const add = ex.unilateral ? 2 : 1;
    const prior = lastRound(card, ex);
    const link = simultaneousSides(ex) && !s.existing && (!prior.length || (prior[0].links?.w && prior[0].links.r));
    for (let k = 0; k < add; k++) {
      const data = link ? { links:prior[k]?.links || { w:'open', r:'open' } } : {};
      appendContent(body, setRow(ex, n + k, prior[k]?.w ?? '', prior[k]?.r ?? '', false, data));
    }
    animateAddedRows([...body.rows].slice(n));
    updateProgress(card); saveDraft(card);
  });
  on(list, 'click', '[data-remove-set]', async (_, btn) => {
    if (!s || s.preview) return;
    const current = s, card = btn.closest('.ex-card'), ex = s.exercises[+card.dataset.index];
    const body = card.querySelector('.work-sets tbody'), rows = [...body.rows], groups = [];
    for (const row of rows) {
      if (row.classList.contains('second-side')) groups.at(-1).push(row);
      else groups.push([row]);
    }
    if (groups.length < 2) return;
    const unit = isSecondsTarget(ex.target) ? 's' : ' reps';
    const picked = await chooseOption({trigger:btn,title:'Remove a set',subtitle:exerciseDisplayName(ex.name),layout:'cards',
      options:groups.map((group, value) => ({value, label:'Set ' + group.map(row => row.querySelector('.set-label').textContent).join(' / '),
        description:group.map(row => {
          const reps = row.querySelector('.r').value, weight = row.querySelector('.w').value, done = row.querySelector('.d').checked;
          return [weight && showLoad(weight) + ' ' + displayUnit(), reps && reps + unit, done ? 'Completed' : ''].filter(Boolean).join(' · ');
        }).filter(Boolean).join(' / ') || 'Empty set'}))});
    if (picked === null || s !== current || !card.isConnected || rows.length !== body.rows.length || rows.some((row,i)=>row !== body.rows[i])) return;
    const removed = groups[picked], index = rows.indexOf(removed[0]);
    const before = rows[index - 1], after = rows[index + removed.length];
    const hadWarmup = !!card.querySelector('.warmup-sets');
    const refreshRounds = () => {
      // The first usable working weight on either side may have changed.
      if (hadWarmup) refreshWarmup(card,ex,true);
      updateProgress(card);
      saveDraft(card);
    };
    for (const row of removed) {
      const clock = row.querySelector('.hold-clock');
      if (Number(clock?.dataset.since)) {
        clock.dataset.elapsed = timerElapsed(readClock(clock));
        clock.dataset.since = '0';
        paintClock(clock);
      }
    }
    const originalRounds = s.rounds;
    removed.forEach((tr) => { undoRest(tr); tr.remove(); });
    const remaining = s.rounds, roundCount = remaining?.length, adjusted = remaining?.at(-1)?.adjusted;
    refreshRounds();
    if (btn.disabled) card.querySelector('[data-add]').focus({preventScroll:true});
    toast('Set removed.', {
      action: {
        label: 'Undo',
        onClick: () => {
          if (s !== current || !card.isConnected) return;
          const anchor = after?.parentElement === body ? after : before?.parentElement === body ? before.nextElementSibling : body.rows[index] || null;
          removed.forEach(row => body.insertBefore(row,anchor));
          // Keep the original timestamps and any +/- adjustments. A later
          // checkoff, Skip or timer reset takes precedence over Undo.
          if (originalRounds !== remaining && s.rounds === remaining &&
              remaining.length === roundCount && remaining.at(-1)?.adjusted === adjusted) {
            s.rounds = originalRounds;
            replayRest();
          }
          animateAddedRows(removed);
          refreshRounds();
        },
      },
    });
  });
  list.addEventListener('input', (e) => {
    if (!s || s.rendering) return;
    const card = e.target.closest('.ex-card');
    if (!card) return;
    const exercise = s.exercises[+card.dataset.index];
    if (e.target.matches('.warmup-sets .w,.warmup-sets .r')) e.target.closest('tr').dataset.touched = '1';
    if (e.target.matches('.work-sets .w,.work-sets .r')) {
      mirrorInput(e.target, exercise);
      if (e.target.matches('.w') && e.target.valueAsNumber > 0) refreshWarmup(card,exercise,false);
      if (!e.target.closest('tr').querySelector('.d').checked) highlightSet(e.target.closest('tr'),card);
    }
    if (e.target.matches('.w')) offerNextWeight(e.target,exercise);
    if (e.target.matches('.w,.r')) {
      const row = e.target.closest('tr'), done = row.querySelector('.d');
      const valid = validSetCount(row.querySelector('.r')) && validSetWeight(row.querySelector('.w'), exercise);
      if (done.checked && !valid) {
        row.dataset.correcting = '1';
        done.checked = false;
        row.classList.remove('done');
        const clock = row.querySelector('.hold-clock');
        if (clock) paintClock(clock);
        updateProgress(card);
      } else if (valid && row.dataset.correcting) {
        delete row.dataset.correcting;
        done.checked = true;
        row.classList.add('done');
        updateProgress(card);
      }
    }
    saveDraft(card);
  });
  list.addEventListener('change', (e) => {
    if (!s || s.rendering) return;
    const card = e.target.closest('.ex-card');
    if (!card) return;
    const ex = s.exercises[+card.dataset.index];
    if (e.target.matches('.w,.r')) paintSetValue(e.target);
    if (e.target.matches('.d,.r')) {
      const offer = card.querySelector('.weight-offer');
      if (offer?.closest('tr').nextElementSibling === e.target.closest('tr')) offer.remove();
    }
    if (!s.retro && !s.preview && e.target.matches('.warmup-sets tr[data-auto="1"] :is(.w,.r)')) {
      const row=e.target.closest('tr'), side=ex.unilateral ? (row.sectionRowIndex%2 ? 'R':'L') : '';
      const key=warmupPreferenceKey(ex,side), pref=read(key,{});
      const field=e.target.matches('.w') ? 'w':'r';
      if (!e.target.value) delete pref[field];
      else if (e.target.validity.valid && (field==='w' || validSetCount(e.target))) pref[field]=e.target.valueAsNumber;
      if (field==='w') {
        if (row.dataset.from && pref.w != null) pref.from = Number(row.dataset.from);
        else delete pref.from;
        if (e.target.value && e.target.validity.valid) row.dataset.manualWeight = '1';
        else delete row.dataset.manualWeight;
        delete row.dataset.load;
        const hint=row.querySelector('.wu-load');
        if (hint) hint.hidden=true;
      }
      if (row.parentElement.rows.length === (ex.unilateral ? 2 : 1)) write(key,pref);
      else if (field==='w' && row.dataset.manualWeight) refreshWarmup(card,ex,true);
      saveDraft(card);
    }
    if (e.target.matches('.work-sets .w')) {
      refreshWarmup(card,ex,true);
      saveDraft(card);
    }
    if (e.target.classList.contains('d')) {
      const row = e.target.closest('tr');
      const count = row.querySelector('.r');
      const clock = row.querySelector('.hold-clock');
      if (e.target.checked && Number(clock?.dataset.since)) {
        clock.dataset.elapsed = timerElapsed(readClock(clock)); clock.dataset.since = '0';
        count.value = Math.floor(Number(clock.dataset.elapsed)/1000); paintClock(clock);
      }
      if (e.target.checked && !validSetCount(count)) {
        e.target.checked = false;
        if (clock) paintClock(clock);
        toast(isSecondsTarget(ex.target) ? 'Enter the time in seconds first.' : 'Enter your reps first.');
        (row.querySelector('[data-pick-reps]') || count).focus({ preventScroll: true });
        saveDraft();
        return;
      }
      if (e.target.checked && !s.existing && !s.test && needsSetup(ex)) {
        e.target.checked = false;
        toast('Choose the attachment or position in Change setup first.');
        card.querySelector('[data-exercise-options]')?.focus({preventScroll:true});
        return;
      }
      const weight = row.querySelector('.w');
      if (e.target.checked && !validSetWeight(weight, ex)) {
        e.target.checked = false;
        if (clock) paintClock(clock);
        toast(bodyLoadMode(ex.name) === 'assisted' ? 'Enter the assistance first.' : 'Enter the load first.');
        (row.querySelector('[data-pick-weight]') || weight).focus({ preventScroll: true });
        saveDraft();
        return;
      }
      if (e.target.checked && !s.existing && !s.test && needsBodyLoad(ex) && !loggedBodyWeight(ex,s.date)) {
        e.target.checked = false;
        if (clock) paintClock(clock);
        saveDraft(card);
        void logWorkoutWeight(card,e.target);
        return;
      }
      delete row.dataset.correcting;
      const partner = pairedRound(row, ex);
      if (partner && partner.querySelector('.d').checked !== e.target.checked) {
        partner.querySelector('.d').checked = e.target.checked;
        partner.classList.toggle('done', e.target.checked);
      }
      row.classList.toggle('done', e.target.checked);
      if(row.hasAttribute('data-warmup')) {
        updateWarmupLock(card);
        highlightSet(row,card);
        saveDraft(card);
        return;
      }
      if (!e.target.checked) highlightSet(row,card);
      const wasComplete = card.classList.contains('complete');
      const completedBefore = s.progressByExercise[+card.dataset.index].done;
      updateProgress(card);
      if (e.target.checked) {
        haptic(15);
        // Starting the timer is an explicit, confirmed action. One arm at a time: the
        // first side goes straight into the other side, so the rest starts after both.
        s.selected = ex.name;
        const completedRound = s.progressByExercise[+card.dataset.index].done > completedBefore;
        if (completedRound) recordRest(row, ex, card.classList.contains('complete'));
        renderRest();
        if (!wasComplete && card.classList.contains('complete') && !s.retro) {
          foldCard(card,true);
          const next = list.querySelector('[aria-current="step"]')?.closest('.ex-card') || cards().find(c=>!c.classList.contains('complete'));
          if (next) foldCard(next,false);
          (next || card).querySelector('.ex-count').focus({preventScroll:true});
          revealNextSet(list,card,e.target);
        }
      }
      if (!e.target.checked) undoRest(row);
      const record = refreshPersonalRecord(ex, card);
      if(e.target.checked) {
        if (record) toast(record,{tone:'accent'});
        else $('restAnnounce').textContent = workoutExerciseTitle(ex.name,ex.unilateral) + ', ' + row.querySelector('.set-label').textContent + ' logged.';
      }
    } else if (e.target.matches('.work-sets .w, .work-sets .r')) {
      if (ex.unilateral) updateSideActions(card,ex,collectSets(card));
      const row = e.target.closest('tr');
      if (row.querySelector('.d').checked) {
        const record = refreshPersonalRecord(ex, card);
        if(record)toast(record,{tone:'accent'});
      }
    }
    saveDraft(card);
  });
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) { if (s?.started) { tick(); lockScreen(); } syncWorkoutStatus(); }
  });
  syncWorkoutStatus();
}
