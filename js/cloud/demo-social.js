// Preview-only social data. Never create a session or send these records to Supabase.
import { previewDemoProfile, read, write } from '../core/store.js';
import { addDays, ymd } from '../core/dates.js';
import { bestWeight, leaderboardStats } from '../domain/logs.js';
import { nextPlannedWorkout } from '../domain/plan.js';
import { state, streaks, currentStrengthStats } from '../state.js';
import { account } from './sync.js';
import { demoProgressFriends } from './demo-progress.js';

export function demoViewer() {
  if (account.user) return null;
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
export function demoActivity(userId) {
  if (!demoViewer() || !training.has(userId)) return;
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
