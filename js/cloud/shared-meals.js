// Opt-in meal sharing: when "Share meals with friends" is on, the last 60 days
// of the food diary are uploaded (one row per person) so friends can read them
// through member_meals(). Turning it off deletes the uploaded copy.
import { supabase } from './client.js';
import { account } from './sync.js';
import { read, write, listen } from '../core/store.js';
import { ymd } from '../core/dates.js';

const prefKey = () => 'shareMeals:' + (account.user?.id || 'guest');
// On unless the person turned it off (since 6 Dec 2026 meals are shared by default).
export const sharingMeals = () => !!account.user && read(prefKey(), true) !== false;

const servingText = row => row.gramsPerServing ? Math.round(row.portions * row.gramsPerServing) + ' g'
  : row.mlPerServing ? Math.round(row.portions * row.mlPerServing) + ' ml' : '';

const num = value => value === null || value === undefined || value === '' || !Number.isFinite(+value) ? null : +value;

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

/** Turns sharing on (uploads now) or off (deletes the shared copy). Returns false when it failed. */
export async function setSharingMeals(on) {
  if (!supabase || !account.user) return false;
  if (on) {
    write(prefKey(), true);
    const { error } = await supabase.from('shared_meals').upsert({ user_id: account.user.id, days: sharedDays(), updated_at: new Date().toISOString() });
    if (error) { write(prefKey(), false); return false; }
    return true;
  }
  const { error } = await supabase.from('shared_meals').delete().eq('user_id', account.user.id);
  if (error) return false;
  write(prefKey(), false);
  return true;
}

export function initSharedMeals() {
  listen('gym:diary-changed', () => { if (sharingMeals()) { clearTimeout(timer); timer = setTimeout(pushSharedMeals, 4000); } });
  listen('gym:account', () => { if (sharingMeals()) pushSharedMeals(); });
}
