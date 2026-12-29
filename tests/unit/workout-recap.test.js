import { expect, test, vi } from 'vitest';
import { addDays, ymd } from '../../js/core/dates.js';
import { rankDelta, recordCount, workoutRecap } from '../../js/domain/workout-recap.js';
import { rankSet, strengthStats } from '../../js/domain/ranks.js';

const date = '2026-12-09', prior = '2026-12-08';
const bench = 'Barbell Bench Press';
const set = (w, r = 10, done = true) => ({ w: String(w), r: String(r), done });
const lift = (name, sets, options) => ({ name, target: '10', sets, ...options });
const press = kg => lift(bench, [set(kg)]);
const workout = (id, exercises, options) => ({ id, day: 'Push', duration: 720, exercises, ...options });
const state = logs => ({ logs, workouts: { Push: [{ name: bench }] }, schedule: { 0: 'Push' }, settings: {} });

test('only completed working rounds count, preserving per-side volume and separating seconds', () => {
  const session = workout('a', [
    lift('Incline Dumbbell Curl', [set(12, 8), set(10, 7), set(99, 12)], { unilateral: true, warmups: [set(100)] }),
    lift('Dead Hang', [set('', 47)], { target: '30 s' }),
    lift('Pull-Up', [set(5, 6), set(90, 8, false)], { bodyWeightKg: 80 }),
    lift(bench, [set(100, 0)], { warmups: [set(60)] }),
  ]);
  const input = state({ [date]: [session] }), snapshot = structuredClone(input);
  const recap = workoutRecap(input, date, session);
  expect(recap).toMatchObject({ date, day: 'Push', duration: 720, sets: 3, exercises: 3,
    volume: 12 * 8 + 10 * 7 + 85 * 6, reps: 21, seconds: 47, records: [], lifts: [], previous: null });
  expect(recap.muscles).toEqual([
    { id: 'biceps', name: 'Biceps', sets: 1 }, { id: 'forearms', name: 'Forearms', sets: 1 },
    { id: 'lats', name: 'Lats', sets: 1 },
  ]);
  expect(recap.highlights.map(row => row.name)).toEqual(['Incline Dumbbell Curl', 'Dead Hang', 'Pull-Up']);
  expect(input).toEqual(snapshot);
});

test('same-day chronology uses performedAt, ignores a later edit, future sessions and the current ID', () => {
  const at = hour => date + 'T' + hour + ':00:00Z';
  const earlier = workout('a', [press(69)], { performedAt: at(10), time: at(20), duration: 500 });
  const current = workout('b', [press(70)], { performedAt: at(12), time: at(12) });
  const later = workout('c', [press(95)], { time: at(14) });
  const input = state({ [prior]: [workout('z', [press(65)])], [date]: [current, later, earlier],
    '2026-12-11': [workout('future', [press(155)])] });
  const recap = workoutRecap(input, date, structuredClone(current));
  expect(recap.previous).toMatchObject({ date, duration: 500, sets: 1, volume: 690 });
  expect(recap.records).toMatchObject([{ name: bench, metric: 'weight', value: 70, previous: 69, date }]);
  // 80 LP to 0 LP in the next division is a gain of 20.
  expect(recap.overall).toMatchObject({ before: { score: 345 }, after: { score: 350 }, delta: 20 });
  expect(recap.lifts).toMatchObject([{ name: bench, before: { lp: 80 }, after: { lp: 0 }, delta: 20 }]);
  expect(recap.lifts[0].after).toEqual(rankSet(bench, 70, 10));
  expect(recordCount(input, date, [current, later, earlier])).toBe(1);
});

test('uses all earlier performances for records but the last equivalent workout for comparison', () => {
  const current = workout('new', [press(80)]);
  const priorWorkout = workout('last', [press(75)]);
  const input = state({
    '2026-11-15': [workout('best', [press(90)])], '2026-12-03': [priorWorkout],
    [prior]: [workout('other', [press(45), lift('Barbell Curl', [set(20)])])],
  });
  const recap = workoutRecap(input, date, current);
  expect(recap.records).toEqual([]);
  expect(recap.previous).toMatchObject({ date: '2026-12-03', volume: 750 });
  expect(recap.overall.before).toEqual(strengthStats(input.logs, [], input.workouts, date, input.schedule).overall);
  expect(recap.overall.after).toEqual(strengthStats({ ...input.logs, [date]: [current] }, [], input.workouts, date, input.schedule).overall);
});

test('tracks a record for equal resistance, bodyweight and timed work without inventing a first best', () => {
  function exercises(n) {
    return [
      lift('Push-Up', [set('', n)]), lift('Dead Hang', [set(5, 20 + n)], { target: '30 s' }),
      lift(bench, [set(60, n)]), lift('Assisted Pull-Up', [set(5, n)]), lift('Band-Assisted Pull-Up', [set('', n)]),
    ];
  }
  const first = workout('a', exercises(8));
  const current = workout('b', [...exercises(10), lift('Barbell Curl', [set(30)])]);
  const input = state({ [date]: [first, current] });
  expect(workoutRecap(input, date, first).records).toEqual([]);
  const recap = workoutRecap(input, date, current);
  expect(recap.records).toMatchObject([
    { name: 'Push-Up', metric: 'reps', previous: 8, value: 10, weight: 0 },
    { name: 'Dead Hang', metric: 'seconds', previous: 28, value: 30, weight: 5 },
    { name: bench, metric: 'reps', previous: 8, value: 10, weight: 60 },
  ]);
  expect(recordCount(input, date, [first, current])).toBe(3);
});

test('separates changed grips, different gyms, missing hardware, historical reps and timed loads', () => {
  const old = workout('a', [
    lift('Plate-Loaded Row', [set(90)], { grip: 'wideNeutral' }), lift('Cable Curl', [set(5)]),
    lift('Dead Hang', [set(5, 10)], { target: '30 s' }), lift('Plank', [set('', 5)]),
    lift('Flat Dumbbell Bench Press', [set(10)], { unilateral: false }),
  ]);
  const current = workout('b', [
    lift('Plate-Loaded Row', [set(100)], { grip: 'closeNeutral' }), lift('Cable Curl', [set(30)]),
    lift('Dead Hang', [set('', 45)], { target: '30 s' }), lift('Plank', [set('', 30)], { target: '30 s' }),
    lift('Flat Dumbbell Bench Press', [set(15), set(15)], { unilateral: true }), press(75),
  ], { locationId: 'injoy-nord' });
  const input = state({ [prior]: [old, workout('c', [press(65)], { locationId: 'fitinn-liebenau' })] });
  expect(workoutRecap(input, date, current)).toMatchObject({ records: [], previous: null });
  expect(recordCount(input, date, [current])).toBe(0);
});

test('per-set setup changes retain separate bests and highlight the matching art', () => {
  const name = 'Triceps Pushdown';
  const row = (kg, attachment) => ({ ...set(kg), setup: { attachment, unilateral: false } });
  const first = workout('a', [lift(name, [row(30, 'rope'), row(50, 'bar')])]);
  const current = workout('b', [lift(name, [row(35, 'rope'), row(45, 'bar')], { attachment: 'bar' })]);
  const input = state({ [prior]: [first] });
  input.workouts.Push = [{ name, attachment: 'bar' }, { name, attachment: 'rope' }];
  const recap = workoutRecap(input, date, current);
  expect(recap).toMatchObject({ sets: 2, exercises: 1, muscles: [{ id: 'triceps', sets: 2 }] });
  expect(recap.records).toMatchObject([{ metric: 'weight', value: 35, previous: 30, exercise: { attachment: 'rope' } }]);
  expect(recap.highlights[0]).toMatchObject({ name, attachment: 'rope' });
  expect(recap.lifts).toHaveLength(2);
  expect(recap.lifts.find(x => x.exercise.attachment === 'bar').delta).toBeLessThan(0);
});

test('partial rounds cannot win records or earn confirmed LP and both arms must beat the best', () => {
  const name = 'Incline Dumbbell Curl';
  const pair = (...sets) => lift(name, sets, { unilateral: true });
  const old = workout('a', [pair(set(12), set(10), set(80))]);
  const input = state({ [prior]: [old] });
  input.workouts.Push = [{ name, unilateral: true }];
  const partial = workoutRecap(input, date, workout('b', [pair(set(99))]));
  expect(partial).toMatchObject({ sets: 0, reps: 0, volume: 0, highlights: [], records: [], lifts: [], muscles: [] });
  const equal = workoutRecap(input, date, workout('c', [pair(set(16), set(10))]));
  expect(equal.records).toEqual([]);
  const improved = workoutRecap(input, date, workout('d', [pair(set(16), set(12))]));
  expect(improved.records).toMatchObject([{ metric: 'weight', value: 12, previous: 10 }]);
});

test('confirmed rank changes follow the rotation, hidden stats, and Master LP boundary', () => {
  const first = workout('a', [press(139)]);
  const current = workout('b', [press(145), lift('Plank', [set('', 40)], { target: '30 s' })]);
  const input = state({ [prior]: [first] });
  input.schedule = { 0: 'Off' };
  input.workouts.Off = [{ name: 'Barbell Curl' }];
  input.settings.rotation = { on: true, cycle: ['Push', 'Off'] };
  const recap = workoutRecap(input, date, current);
  expect(recap.lifts).toMatchObject([{ name: bench, before: { score: 695 }, after: { score: 725 }, delta: 45 }]);
  expect(recap.overall.delta).toBe(45);
  expect(rankDelta(recap.overall.after, recap.overall.before)).toBe(-45);
  expect(rankDelta(null, recap.overall.after)).toBeNull();
  input.settings.hiddenStatsExercises = [bench];
  expect(workoutRecap(input, date, current)).toMatchObject({ records: [], lifts: [], overall: { before: null, after: null, delta: null } });
  expect(recordCount(input, date, [current])).toBe(0);
  input.settings = {};
  expect(workoutRecap(input, date, current).lifts).toEqual([]);
});

test('only the latest saved session today can use cached strength scores', () => {
  const today = ymd(), yesterday = ymd(addDays(new Date(), -1));
  const old = workout('a', [press(65)]);
  const early = workout('b', [press(70)], { performedAt: today + 'T09:00:00Z' });
  const latest = workout('c', [press(72)], { performedAt: today + 'T11:00:00Z' });
  const input = state({ [yesterday]: [old], [today]: [latest, early] });
  const cached = vi.fn(() => strengthStats(input.logs, [], input.workouts, today, input.schedule));
  for (const [day, session] of [[yesterday, old], [today, early], [today, structuredClone(latest)]]) {
    expect(workoutRecap(input, day, session, cached)).toEqual(workoutRecap(input, day, session));
  }
  expect(cached).not.toHaveBeenCalled();
  expect(workoutRecap(input, today, latest, cached)).toEqual(workoutRecap(input, today, latest));
  expect(cached).toHaveBeenCalledOnce();
});

test('unranked weights can set records, while unknown loads, bands and unnamed routines stay out', () => {
  const entries = kg => ['Mystery lift', 'Kettlebell Swing', 'Box Squat with Bands'].map(name => lift(name, [set(kg)]));
  const old = workout('a', entries(10), { day: '' });
  const current = workout('b', entries(20), { day: '' });
  const input = state({ [prior]: [old] });
  input.workouts.Push = entries(10);
  expect(workoutRecap(input, date, current)).toMatchObject({
    sets: 3, previous: null, records: [{ name: 'Kettlebell Swing', value: 20, previous: 10 }],
    lifts: [], overall: { before: null, after: null, delta: null },
  });
  expect(recordCount(input, date, [current])).toBe(1);
});

test('volume retains fractional kg for display in either unit', () => {
  const session = workout('a', [lift(bench, [set(4.535924, 1)])]);
  expect(workoutRecap(state({}), date, session).volume).toBeCloseTo(4.535924, 6);
});

test('a configured custom movement gets the saved muscle and strength model', () => {
  const name = 'Custom press';
  const current = workout('a', [lift(name, [set(40)])]);
  const input = state({});
  input.workouts.Push = [{ name, cat: 'chest' }];
  const recap = workoutRecap(input, date, current);
  expect(recap.muscles).toEqual([{ name: 'Chest', id: 'chest', sets: 1 }]);
  expect(recap.lifts).toMatchObject([{ name, before: null, delta: null }]);
  expect(recap.records).toEqual([]);
});
