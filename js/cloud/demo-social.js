// Preview-only social data. Never create a session or send these records to Supabase.
import { previewDemosEnabled, previewDemoProfile, read, write } from '../core/store.js';
import { addDays, mondayIndex, ymd } from '../core/dates.js';
import { CATALOG } from '../domain/catalog.js';
import { bestWeight, leaderboardStats } from '../domain/logs.js';
import { nextPlannedWorkout, sanitizeExercise } from '../domain/plan.js';
import { strengthStats } from '../domain/ranks.js';
import { sharedRankSnapshot } from '../domain/shared-ranks.js';
import { state, streaks, currentStrengthStats } from '../state.js';
import { account } from './sync.js';
import { demoProgressFriends } from './demo-progress.js';

export function demoViewer() {
  if (!previewDemosEnabled || account.user) return null;
  return previewDemoProfile?.id || (!document.documentElement.hasAttribute('data-account-required') ? 'local-guest' : null);
}

const alex = demoProgressFriends[0];
const people = [
  { ...alex, rank_score: 345, sets_count: 846, workouts_count: 63, weight_kg: 78, best_streak: 15, workout: 'Upper body' },
  { username: 'mia', userId: 'demo-mia', rank_score: 427, sets_count: 1270, workouts_count: 90, weight_kg: 65, best_streak: 21, workout: 'Legs' },
  { username: 'jay', userId: 'demo-jay', rank_score: 215, sets_count: 489, workouts_count: 37, weight_kg: 88, best_streak: 9, workout: 'Pull' },
];
// Locally simulated shared workouts. Never publish demo activity.
const training = new Map([
  [alex.userId,[['Barbell Bench Press',3,3],['Machine Low Row',2,3],['Cable Curl',0,2],['Plank',0,2]]],
  ['demo-mia',[['Leg Press',3,3],['Dumbbell Romanian Deadlift',2,3],['Seated Leg Curl',0,3],['Standing Calf Raise',0,3]]],
]);
const demoLastSeen = new Date(Date.now() - 12 * 60 * 1000).toISOString();
export function demoActivity(userId) {
  if (!demoViewer()) return;
  if (userId === 'demo-jay') return {user_id:userId, seen_at:demoLastSeen};
  if (!training.has(userId)) return;
  return {user_id:userId, workout:people.find(p=>p.userId===userId).workout, seen_at:new Date().toISOString()};
}
export function demoTraining(userId) {
  if (!demoViewer()) return [];
  return training.get(userId)?.map(([name,done,total])=>({name,done,total})) || [];
}

const person = username => ({ username, userId: 'demo-' + username, id: 'request-' + username });
const key = 'demoFriends';
function local() {
  const saved = read(key, null);
  if (saved) return saved;
  const tomorrow = addDays(new Date(), 1);
  tomorrow.setHours(18, 0, 0, 0);
  return {
    friends: people.map(({username, userId}) => ({...person(username), userId})),
    incoming: [person('sam')], outgoing: [],
    dates: [{ id: 'demo-date', host_id: alex.userId, host: alex, starts_at: tomorrow.toISOString(),
      duration_min: 90, workout: 'Upper body', note: 'Meet by the free weights.' }],
    rsvps: [], comments: [],
  };
}
function save(data, result = true) {
  return demoViewer() && write(key, data) ? { data: result } : { error: 'Could not save this preview on the device.' };
}

export function demoCrew() {
  const me = demoViewer();
  const { friends, incoming, outgoing } = local();
  const streak = streaks();
  const leaderboard = [{
    user_id: me, username: 'You', ...leaderboardStats(state.logs), rank_score: currentStrengthStats().overall?.score,
    current_streak: streak.current, best_streak: streak.best, weight_kg: state.weights.at(-1)?.weight,
    routines: Object.keys(state.workouts).length, exercises: Object.values(state.workouts).flat().length,
    exercise_bests: Object.fromEntries((state.settings.leaderboardExercises || []).map(name => [name, bestWeight(state.logs, name)])),
    last_workout_on: state.logs[ymd()]?.length ? ymd() : null,
  }];
  const nextWorkouts = [{ ...nextPlannedWorkout(state), user_id: me }];
  for (const f of friends) {
    const stats = people.find(p => p.userId === f.userId);
    leaderboard.push({ ...stats, user_id: f.userId, username: f.username,
      ...(stats && { total_seconds: stats.workouts_count * 3600, current_streak: 3, routines: 3, exercises: 17 }) });
    if (stats) nextWorkouts.push({ user_id: f.userId, workout_name: stats.workout, workout_date: ymd(addDays(new Date(), 1)) });
  }
  return { friendships: { friends, incoming, outgoing }, leaderboard, nextWorkouts, loadedFor: me, error: '' };
}

// The three local friends use the regular strength calculation and shared profile
// format. Loads are for Alex, Mia and Jay respectively, never copied into Plan.
const examples = {
  'Upper body': [
    ['Barbell Bench Press', 72.5, 82.5, 45], ['Incline Dumbbell Press', 26, 32, 16],
    ['Dumbbell Shoulder Press', 22, 26, 14], ['Dumbbell Lateral Raise', 10, 12, 6],
    ['EZ-Bar Skull Crusher', 37.5, 42.5, 22.5], ['Dumbbell Fly', 16, 20, 10],
  ],
  Pull: [
    ['Barbell Row', 65, 75, 42.5], ['Dumbbell Pullover', 30, 32, 22],
    ['EZ-Bar Curl', 30, 32.5, 20], ['Incline Dumbbell Curl', 14, 16, 8],
    ['Dumbbell Shrug', 32, 34, 22], ['Wrist Curl', 17.5, 20, 10],
  ],
  Legs: [
    ['Barbell Back Squat', 105, 135, 65], ['Romanian Deadlift', 80, 110, 50],
    ['Leg Extension', 75, 80, 45], ['Hip Thrust', 107.5, 157.5, 65], ['Standing Calf Raise', 70, 100, 45],
  ],
};

function sampleNames(person) {
  const names = Object.keys(examples);
  const first = names.indexOf(person.workout);
  return names.slice(first).concat(names.slice(0, first));
}

export function demoSharedProfiles() {
  if (!previewDemoProfile || !demoViewer()) return [];
  const {friends} = local();
  return people.filter(person => friends.some(friend => friend.userId === person.userId))
    .map(person => ({id:person.userId, name:person.username, workouts:sampleNames(person)}));
}

function sampleSplit(person, today) {
  return sampleNames(person).map((name, i) => {
    return {name, days:[mondayIndex(addDays(today, 1 + i * 3).getDay())],
      exercises:examples[name].map(([lift]) => sanitizeExercise({
        name:lift, cat:CATALOG.find(entry => entry.name === lift)?.cat, sets:3, target:'6–8 reps',
      }))};
  });
}

// Plan previews need routines only. Avoid loading profiles or calculating ranks.
export function demoSharedWorkouts(member, selection) {
  const viewer = demoViewer();
  if (!previewDemoProfile || !viewer) return [];
  if (viewer === member) {
    return Object.entries(state.workouts)
      .filter(([name, exercises]) => selection.includes(name) && exercises.length)
      .map(([name, exercises]) => ({name, days:[], exercises:exercises.map(
        ({name, cat, sets, unilateral, target, rest, grip, attachment}) =>
          ({name, cat, sets, unilateral, target, rest, grip, attachment})
      )}));
  }
  const person = people.find(p => p.userId === member);
  return person && local().friends.some(f => f.userId === member) ? sampleSplit(person,new Date()) : [];
}

function sampleTraining(person, index, today) {
  const split = sampleSplit(person, today);
  const logs = {}, dates = new Map();
  for (let i = 0; i < person.workouts_count; i++) {
    const back = Math.floor(i / 3) * 7 + (i % 3) * 3;
    const date = ymd(addDays(today, -back));
    const day = split[2 - i % 3].name;
    dates.set(date, [day]);
    // Keep only the recent working sets for the graph. The rest of the
    // calendar needs just the workout names and dates.
    if (back >= 21) continue;
    logs[date] = [{day, exercises:examples[day].map(([name, ...loads]) => ({
      name, sets:[8,7,6].map(reps => ({w:String(loads[index]), r:String(reps - Math.floor(back / 7)), done:true})),
    }))}];
  }
  return {split, rank_details:sharedRankSnapshot(strengthStats(logs)), readMonth(key) {
    const names = new Map([...dates].filter(([date]) => date.startsWith(key.slice(0,7))));
    return {names, counts:new Map([...names.keys()].map(date => [date,1]))};
  }};
}

// Sample profiles have their own fixed targets, independent of the viewer's diary.
const sampleMealGoals = new Map([
  [alex.userId, {kcal:2200, protein:145, carbs:270, fat:60}],
  ['demo-mia', {kcal:1700, protein:110, carbs:207, fat:48}],
  ['demo-jay', {kcal:2500, protein:160, carbs:285, fat:80}],
]);

function sampleMeals(date, today, index) {
  if (date > ymd(today) || date < ymd(addDays(today,-29))) return [];
  const oats = (Number(date.slice(-2)) + index) % 2;
  return [
    oats ? {meal:'Breakfast', name:'Porridge with banana', kcal:395, protein:16, carbs:67, fat:7}
      : {meal:'Breakfast', name:'Eggs on toast', kcal:352, protein:22, carbs:30, fat:16},
    {meal:'Lunch', name:'Chicken and rice bowl', kcal:580, protein:45, carbs:64, fat:16},
    {meal:'Dinner', name:'Pasta with lentils', kcal:610, protein:30, carbs:91, fat:14},
  ];
}

export function demoProfileData(row) {
  const me = demoViewer();
  if (!me || !row?.user_id) return null;
  if (row.user_id === me) {
    const split = Object.entries(state.workouts).map(([name, exercises]) => ({
      name, exercises, days:Object.keys(state.schedule).filter(day => state.schedule[day] === name).map(Number),
    }));
    return {row:{...row, weight_date:state.weights.at(-1)?.date, rank_details:sharedRankSnapshot(currentStrengthStats())},
      split, readMeals(date) {
        const diary = demoViewer() === me && read('dietDiary:guest', []);
        return Array.isArray(diary) ? diary.filter(item => item?.date === date) : [];
      }};
  }
  if (!local().friends.some(friend => friend.userId === row.user_id)) return null;
  const index = people.findIndex(person => person.userId === row.user_id);
  if (index < 0) return {row, split:[], readMonth:() => ({counts:new Map(), names:new Map()}), readMeals:() => []};
  const today = new Date();
  const {split, rank_details, readMonth} = sampleTraining(people[index], index, today);
  return {row:{...row, rank_details}, split, readMonth, readMeals:date => sampleMeals(date, today, index),
    mealGoals:sampleMealGoals.get(row.user_id)};
}

export const demoSocial = {
  sendFriendRequest(name) {
    const username = name.trim().replace(/^@/, '').toLowerCase();
    if (!/^[a-z0-9_]{3,20}$/.test(username)) return { error: 'Usernames have 3–20 letters, numbers or _.' };
    const data = local();
    const incoming = data.incoming.find(f => f.username === username);
    if (incoming) return demoSocial.acceptRequest(incoming.id);
    if (username === 'you' || [...data.friends, ...data.outgoing].some(f => f.username === username))
      return { error: 'This name is already in your preview.' };
    data.outgoing.push(person(username));
    return save(data, 'Demo request added. Nothing was sent.');
  },
  addTestRequest() {
    const data = local();
    if (![...data.friends, ...data.incoming, ...data.outgoing].some(f => f.username === 'alex')) data.incoming.unshift(person('alex'));
    return save(data);
  },
  acceptRequest(id) {
    const data = local(), friend = data.incoming.find(f => f.id === id);
    if (!friend) return { error: 'This request is no longer available.' };
    data.incoming = data.incoming.filter(f => f.id !== id);
    data.friends.push(friend);
    return save(data, 'Friend added to the preview.');
  },
  removeFriendship(id) {
    const data = local(), friend = data.friends.find(f => f.id === id);
    for (const group of ['friends', 'incoming', 'outgoing']) data[group] = data[group].filter(f => f.id !== id);
    if (friend) data.dates = data.dates.filter(d => d.host_id !== friend.userId);
    return save(data);
  },
};

function reply(dateId, status, checkIn = false) {
  const data = local(), user_id = demoViewer();
  let answer = data.rsvps.find(r => r.date_id === dateId && r.user_id === user_id);
  if (!answer) {
    answer = { date_id: dateId, user_id, user: { username: 'You' } };
    data.rsvps.push(answer);
  }
  answer.status = status;
  if (checkIn) answer.checked_in_at = new Date().toISOString();
  return save(data);
}
export const demoDates = {
  loadDates() {
    const { dates, rsvps, comments } = local();
    dates.sort((a,b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
    return { data: { dates, rsvps, comments, counts: {}, invites: [] } };
  },
  createDate({startsAt, duration, gym, workout, note, inviteIds}) {
    const data = local();
    data.dates.push({ id: crypto.randomUUID(), host_id: demoViewer(), starts_at: startsAt.toISOString(),
      duration_min: duration, gym, workout, note, invite_only: !!inviteIds.length, inviteIds });
    return save(data);
  },
  reply,
  checkIn: id => reply(id, 'going', true),
  cancelDate(id) {
    const data = local();
    data.dates = data.dates.filter(d => d.id !== id || d.host_id !== demoViewer());
    data.rsvps = data.rsvps.filter(r => r.date_id !== id);
    data.comments = data.comments.filter(c => c.date_id !== id);
    return save(data);
  },
  postComment(dateId, body) {
    const data = local(), comment = { id: crypto.randomUUID(), date_id: dateId, body,
      user_id: demoViewer(), user: { username: 'You' }, created_at: new Date().toISOString() };
    data.comments.push(comment);
    return save(data, comment);
  },
  deleteComment(id) {
    const data = local();
    data.comments = data.comments.filter(c => c.id !== id || c.user_id !== demoViewer());
    return save(data);
  },
};
