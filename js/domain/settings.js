import { locationById } from './locations.js';
import { validTime } from './reminders.js';
import { exerciseId, exerciseName } from './exercises.js';
import { restSound } from './rest-sounds.js';
import { cleanPlates, cleanMachineLoads, cleanLoadEquipment, equipmentSpec } from './load-equipment.js';
import { exerciseLoad } from './exercise-loads.js';
import { toKg } from './load-values.js';
// Account preferences, with per-setting edit times so devices merge independently.
import { sanitizeTheme, isHex } from './theme.js';
import { APPEARANCE_OPTIONS, cleanThemePresets, cleanAppearance } from './appearance.js';
import { cleanRotation } from './rotation.js';
import { cleanWeekPlan } from './week-plan.js';

const COLORS = ['wallpaperMiddle', 'wallpaperEnd', 'updateColor', 'backgroundColor', 'surfaceColor', 'textColor', 'borderColor', 'buttonTextColor', 'buttonColor', 'selectedColor', 'selectedTextColor', 'inputColor', 'badgeColor', 'streakColor', 'navColor', 'navTextColor', 'bodyColor'];
export const SETTING_KEYS = [
  'language', 'locationId', 'plateInventories', 'weightUnit', 'loadEquipment', 'passLocations', 'setupStep', 'quickSetupDone', 'experience', 'dietExperience',
  'splitStatus', 'ageGroup', 'quietStart', 'quietEnd', 'trainingReminder', 'dateAlerts', 'updateAlerts',
  'gymPlates', 'machineLoads', 'autoWarmup', 'warmupEveryLift', 'progressSuggestions', 'progressIncreaseKg', 'weightPicker', 'suggestNextWeight', 'weighInReminder', 'mealReminders', 'favoriteExercises', 'weightStep', 'shareScores', 'chatNotifications', 'restSound', 'restVibration', 'restTimers', 'deloadWeek', 'theme', ...COLORS, ...APPEARANCE_OPTIONS, 'navGlass', 'glassSurfaces', 'wallpaperGlass', 'thirdWallpaperColor', 'clearBackgrounds', 'surfaceAlpha', 'outlineAlpha', 'navOpacity', 'workoutBadges', 'leaderboardExercises', 'weekStyle', 'calendarView', 'calendarOutline', 'clearBadgeBackgrounds', 'keepOutlines', 'starBackground', 'themePresets', 'hiddenStatsExercises', 'rotation', 'weekPlan'];
export const PROGRESSION_INCREMENTS = [0, 1, 1.25, 2.5, 5];
export function trainingIncrease(settings, exercise) {
  const step = settings.progressIncreaseKg ?? exercise.progressKg ?? 0;
  if (settings.progressSuggestions === false || !(step > 0)) return 0;
  const rule = exerciseLoad(exercise);
  if (!rule.canWarmup) return step;
  const spec = equipmentSpec(rule,settings);
  return spec.type === 'stack' && spec.increment ? toKg(spec.increment,spec.unit) : step;
}
export const DEFAULT_NAV_OPACITY = 91;
export const MIN_NAV_OPACITY = 75;
const validNavOpacity = value => Number.isInteger(value) && value >= MIN_NAV_OPACITY && value <= 100;
export const navOpacity = value => validNavOpacity(value) ? value : DEFAULT_NAV_OPACITY;

export function cleanHiddenStatsExercises(input) {
  if (!Array.isArray(input)) return [];
  const seen=new Set();
  return input.slice(0,200).flatMap(value=>{
    if(typeof value!=='string'||value.length>100||!value.trim())return [];
    const name=exerciseName(value),id=exerciseId(name);if(seen.has(id))return [];seen.add(id);return [name];
  });
}
export function cleanSettings(input) {
  const out = {};
  if (!input || typeof input !== 'object') return out;
  const choices = {
    language:['en','de'], weightUnit:['kg','lb'], experience:['new','regular','experienced'], dietExperience:['new','regular'],
    splitStatus:['existing','none','unsure'], ageGroup:['skip','14–17','18–24','25–34','35–44','45–54','55+']
  };
  for (const [key, values] of Object.entries(choices)) if (values.includes(input[key])) out[key] = input[key];
  if (Number.isInteger(input.setupStep) && input.setupStep >= 0 && input.setupStep <= 9) out.setupStep = input.setupStep;
  for (const key of ['quickSetupDone','dateAlerts','updateAlerts']) if (typeof input[key] === 'boolean') out[key] = input[key];
  for (const key of ['quietStart','quietEnd','trainingReminder']) if (input[key] === '' || validTime(input[key])) out[key] = input[key];
  if (input.locationId === '' || locationById(input.locationId)) out.locationId = input.locationId;
  if (Array.isArray(input.passLocations)) out.passLocations = [...new Set(input.passLocations.filter(locationById))];
  if (input.plateInventories && typeof input.plateInventories === 'object') {
    out.plateInventories = Object.fromEntries(Object.entries(input.plateInventories)
      .filter(([id, sizes]) => (id === 'other' || locationById(id)) && Array.isArray(sizes))
      .map(([id, sizes]) => [id, cleanPlates(sizes)]));
  }
  if (Array.isArray(input.gymPlates)) out.gymPlates = cleanPlates(input.gymPlates);
  if (input.loadEquipment && typeof input.loadEquipment === 'object') out.loadEquipment = cleanLoadEquipment(input.loadEquipment);
  if (input.machineLoads && typeof input.machineLoads === 'object') out.machineLoads = cleanMachineLoads(input.machineLoads);
  for (const key of ['autoWarmup','warmupEveryLift','progressSuggestions','weightPicker','suggestNextWeight','weighInReminder','mealReminders']) if (typeof input[key] === 'boolean') out[key] = input[key];
  if (PROGRESSION_INCREMENTS.includes(input.progressIncreaseKg)) out.progressIncreaseKg = input.progressIncreaseKg;
  if (Array.isArray(input.favoriteExercises)) out.favoriteExercises = cleanHiddenStatsExercises(input.favoriteExercises);
  if (Array.isArray(input.hiddenStatsExercises)) out.hiddenStatsExercises=cleanHiddenStatsExercises(input.hiddenStatsExercises);
  if (typeof input.restSound === 'string' && restSound(input.restSound).id === input.restSound) out.restSound = input.restSound;
  if (typeof input.restVibration === 'boolean') out.restVibration = input.restVibration;
  if (typeof input.shareScores === 'boolean') out.shareScores = input.shareScores;
  if (typeof input.chatNotifications === 'boolean') out.chatNotifications = input.chatNotifications;
  if (typeof input.restTimers === 'boolean') out.restTimers = input.restTimers;
  if (typeof input.deloadWeek === 'boolean') out.deloadWeek = input.deloadWeek;
  const rotation = cleanRotation(input.rotation);
  if (rotation) out.rotation = rotation;
  const weekPlan = cleanWeekPlan(input.weekPlan);
  if (weekPlan) out.weekPlan = weekPlan;
  if (typeof input.clearBadgeBackgrounds === 'boolean') out.clearBadgeBackgrounds = input.clearBadgeBackgrounds;
  // Experimental glass extras (only used with glass surfaces and clear backgrounds).
  for (const key of ['keepOutlines', 'starBackground']) if (typeof input[key] === 'boolean') out[key] = input[key];
  if (typeof input.navGlass === 'boolean') out.navGlass = input.navGlass;
  const appearance = cleanAppearance(input);
  for (const key of [...APPEARANCE_OPTIONS, 'glassSurfaces', 'wallpaperGlass', 'thirdWallpaperColor', 'clearBackgrounds', 'surfaceAlpha', 'outlineAlpha']) {
    if (appearance && Object.hasOwn(appearance, key)) out[key] = appearance[key];
  }
  if (Number.isInteger(input.calendarOutline) && input.calendarOutline >= 0 && input.calendarOutline <= 100) out.calendarOutline = input.calendarOutline;
  if (validNavOpacity(input.navOpacity)) out.navOpacity = input.navOpacity;
  if (Array.isArray(input.themePresets)) out.themePresets = cleanThemePresets(input.themePresets);
  if (['circles', 'boxes'].includes(input.weekStyle)) out.weekStyle = input.weekStyle;
  if (['months', 'years'].includes(input.calendarView)) out.calendarView = input.calendarView;
  if (Number.isFinite(input.weightStep) && input.weightStep >= 0 && input.weightStep <= 100) out.weightStep = input.weightStep;
  if (input.theme && typeof input.theme === 'object') out.theme = sanitizeTheme(input.theme);
  for (const key of COLORS) if (isHex(input[key])) out[key] = input[key].toLowerCase();
  if (input.workoutBadges && typeof input.workoutBadges === 'object' && !Array.isArray(input.workoutBadges)) {
    out.workoutBadges = Object.fromEntries(Object.entries(input.workoutBadges).slice(0, 200)
      .filter(([key, value]) => key.length <= 100 && typeof value === 'string')
      .map(([key, value]) => [key, Array.from(value.trim()).slice(0, 3).join('').toUpperCase()]));
  }
  if (Array.isArray(input.leaderboardExercises)) out.leaderboardExercises = [...new Set(input.leaderboardExercises.filter(x => typeof x === 'string' && x.length <= 100))].slice(0, 8);
  return out;
}

export function cleanPreferences(input) {
  const values = cleanSettings(input?.values);
  const times = {};
  for (const key of SETTING_KEYS) {
    const time = input?.times?.[key];
    if (Number.isSafeInteger(time) && time >= 0) times[key] = time;
    else if (Object.hasOwn(values, key)) times[key] = 0;
  }
  return { values, times };
}

export function editPreferences(previous, settings, now = Date.now()) {
  const next = cleanPreferences(previous), values = cleanSettings(settings);
  for (const key of SETTING_KEYS) {
    if (JSON.stringify(values[key]) !== JSON.stringify(next.values[key])) next.times[key] = Math.max(now, (next.times[key] || 0) + 1);
  }
  return { values, times: next.times };
}

export function mergePreferences(local, remote) {
  const a = cleanPreferences(local), b = cleanPreferences(remote), values = {}, times = {};
  for (const key of SETTING_KEYS) {
    if (!Object.hasOwn(a.times, key) && !Object.hasOwn(b.times, key)) continue;
    const at = a.times[key] ?? -1, bt = b.times[key] ?? -1;
    // Deterministic tie resolution makes simultaneous edits converge.
    // A plate list from a different selected gym must never overwrite this one.
    if (key === 'gymPlates' && a.values.locationId !== b.values.locationId) {
      const current = values.locationId === a.values.locationId ? a : b;
      if (Object.hasOwn(current.times,key)) times[key] = current.times[key];
      if (Object.hasOwn(current.values,key)) values[key] = current.values[key];
      continue;
    }
    const winner = at > bt || (at === bt && JSON.stringify(a.values[key] ?? null) > JSON.stringify(b.values[key] ?? null)) ? a : b;
    times[key] = winner.times[key];
    if (Object.hasOwn(winner.values, key)) values[key] = winner.values[key];
  }
  return { values, times };
}
