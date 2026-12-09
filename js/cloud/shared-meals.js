// Meal sharing: the last 60 days of the food diary are uploaded (one row per
// person) so others can read them through member_meals(), which follows the
// person's Public profile switch (everyone, or friends only).
import { supabase } from './client.js';
import { account } from './sync.js';
import { foodBackupStatus } from './food-diary.js';
import { read, listen } from '../core/store.js';
import { ymd } from '../core/dates.js';

// Meals are always shared for signed-in people (owner's decision, 6 Dec 2026); who sees them
// follows the Public profile switch (everyone, or friends only).
export const sharingMeals = () => !!account.user && account.ready;

const servingText = row => row.gramsPerServing ? Math.round(row.portions * row.gramsPerServing) + ' g'
  : row.mlPerServing ? Math.round(row.portions * row.mlPerServing) + ' ml' : '';

const num = value => value === null || value === undefined || value === '' || !Number.isFinite(+value) ? null : +value;

/** Your own meals for one day, straight from this phone's diary (same shape as member_meals). */
export const myMealsOn = date => account.user ? (sharedDays()[date] || []) : [];

function sharedDays() {
  const since = ymd(new Date(Date.now() - 60 * 86400000));
  const days = {};
  for (const row of read('dietDiary:' + account.user.id, []) || []) {
    if (!row || typeof row.date !== 'string' || row.date < since) continue;
    (days[row.date] ||= []).push({ meal: String(row.meal || '').slice(0, 20), name: String(row.name || '').slice(0, 80),
      kcal: Number.isFinite(+row.kcal) ? +row.kcal : 0, portions: Number.isFinite(+row.portions) ? +row.portions : 1, serving: servingText(row),
      protein: num(row.protein), carbs: num(row.carbs), fat: num(row.fat) });
  }
  return days;
}

let timer = 0;
export async function pushSharedMeals() {
  clearTimeout(timer);
  if (!supabase || !sharingMeals()) return;
  const { error } = await supabase.from('shared_meals').upsert({ user_id: account.user.id, days: sharedDays(), updated_at: new Date().toISOString() });
  if (error) console.warn('Could not share meals', error);
}

export function initSharedMeals() {
  listen('gym:diary-changed', ({ detail }) => {
    const uid = account.user?.id;
    if (!sharingMeals() || detail.key !== 'dietDiary:' + uid) return;
    clearTimeout(timer);
    timer = setTimeout(() => { if (account.user?.id === uid) pushSharedMeals(); }, 4000);
  });
  listen('gym:food-backup-status', ({ detail }) => {
    if (sharingMeals() && account.user.id === detail.uid && foodBackupStatus(detail.uid) === 'synced' &&
        Object.keys(sharedDays()).length) pushSharedMeals();
  });
}
