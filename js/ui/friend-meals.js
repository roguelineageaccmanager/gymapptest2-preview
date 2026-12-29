// A friend's shared meals, one day at a time (Meals button on their profile).
import { html, render } from '../core/dom.js';
import { supabase } from '../cloud/client.js';
import { account } from '../cloud/sync.js';
import { myMealsOn } from '../cloud/shared-meals.js';
import { addDays, ymd, parseYmd, fmtLong } from '../core/dates.js';
import { icons, navIcons } from './icons.js';
import { foodKcalText, mealIcons, mealName, rowKcal } from './diet.js';

/** "P 120 g · C 210 g · F 60 g" for a list of rows with per-serving macros and portions. */
export function macroLine(rows) {
  const sum = field => rows.some(row => row[field] != null) ? Math.round(rows.reduce((n, row) => n + (Number(row[field]) || 0) * (Number(row.portions) || 1), 0)) : null;
  const parts = [['Protein', 'protein'], ['Carbs', 'carbs'], ['Fat', 'fat']].map(([label, field]) => [label, sum(field)]).filter(([, value]) => value != null);
  return parts.length ? html`<p class="day-macros">${parts.map(([label, value]) => html`<span><b>${value} g</b> ${label}</span>`)}</p>` : '';
}

const dayOf = new Map(), cache = new Map();
const MEALS = ['Breakfast', 'Lunch', 'Dinner', 'Snacks'];
// A local reader belongs only to its profile, and never enters the shared cache.
const localReaders = new WeakMap();
let wired = false;

export const friendMealsMarkup = member => html`<div class="friend-meals" data-friend-meals="${member}"></div>`;

function list(rows, own) {
  if (!rows.length) return html`<p class="muted small">${own ? 'Nothing logged for this day.' : 'Nothing logged for this day. Meals show here once they log food in an up-to-date app.'}</p>`;
  const meals = [...MEALS, ...new Set(rows.map(row => row.meal).filter(meal => !MEALS.includes(meal)))];
  return html`<section class="day-section day-meals"><header class="day-section-head"><h3>Meals eaten</h3><small>${foodKcalText(rows)} kcal</small></header>${macroLine(rows)}
    ${meals.map(meal => {
      const items = rows.filter(row => row.meal === meal);
      if (!items.length) return '';
      return html`<div class="day-meal"><div class="day-meal-head">
        <b>${MEALS.includes(meal) ? html`${mealIcons[meal]}${mealName(meal)}` : html`${navIcons.diet}${meal || 'Other'}`}</b><small>${foodKcalText(items)} kcal</small></div>
        <ul>${items.map(row => html`<li><span>${row.name}${row.serving ? html`<small>${row.serving}</small>` : ''}</span>${items.length > 1 ? html`<small>${rowKcal(row)} kcal</small>` : ''}</li>`)}</ul></div>`;
    })}</section>`;
}

async function paint(box) {
  const member = box.dataset.friendMeals, date = dayOf.get(member) || ymd(), key = member + date;
  // Your own profile reads this phone's diary, so it is always current.
  const local = localReaders.get(box);
  const own = member === account.user?.id;
  const rows = local ? local(date) : own ? myMealsOn(date) : cache.get(key);
  render(box, html`<div class="friend-meals-nav">
      <button type="button" class="icon-btn" data-meals-day="-1" aria-label="Previous day">${icons.back}</button>
      <b>${navIcons.calendar}${date === ymd() ? 'Today' : fmtLong(date)}</b>
      <button type="button" class="icon-btn" data-meals-day="1" aria-label="Next day"${date >= ymd() ? html` disabled` : ''}>${icons.chevron}</button></div>
    <div>${rows ? list(rows, own || !!local) : html`<p class="muted small">Loading meals…</p>`}</div>`);
  if (local || own || rows || !supabase) return;
  const { data, error } = await supabase.rpc('member_meals', { member, meal_date: date });
  if (error) { if (box.isConnected) render(box.lastElementChild, html`<p class="muted small">Could not load meals. Try again later.</p>`); return; }
  cache.set(key, Array.isArray(data) ? data : []);
  if (box.isConnected && (dayOf.get(member) || ymd()) === date) paint(box);
}

/** Fills the Meals panel after the profile renders. */
export function connectFriendMeals(root, readMeals) {
  if (!wired) {
    wired = true;
    document.addEventListener('click', event => {
      const step = event.target.closest('[data-meals-day]'), box = step?.closest('[data-friend-meals]');
      if (!box || step.disabled) return;
      const next = ymd(addDays(parseYmd(dayOf.get(box.dataset.friendMeals) || ymd()), Number(step.dataset.mealsDay)));
      if (next > ymd()) return;
      dayOf.set(box.dataset.friendMeals, next);
      paint(box);
    });
  }
  const box = root?.querySelector('[data-friend-meals]');
  if (!box) return;
  if (readMeals) localReaders.set(box, readMeals);
  paint(box);
}
