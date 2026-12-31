// A friend's shared meals, one day at a time (Meals button on their profile).
import { html, render } from '../core/dom.js';
import { supabase } from '../cloud/client.js';
import { account } from '../cloud/sync.js';
import { myMealsOn } from '../cloud/shared-meals.js';
import { demoViewer } from '../cloud/demo-social.js';
import { addDays, ymd, parseYmd } from '../core/dates.js';
import { icons, navIcons } from './icons.js';
import { dateLabel, dayGoals, diaryHeading, diarySummary, foodPortion, mealCaption, mealIcons, mealName, rowKcal } from './diet.js';
import { tr } from './preferences.js';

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

function foodRow(row, showCalories) {
  return html`<li class="row meal-row">
    <span class="row-main"><b>${row.name}</b><small>${foodPortion(row, row.serving)}</small></span>
    ${showCalories ? html`<span class="meal-row-kcal">${rowKcal(row)}<small>kcal</small></span>` : ''}
  </li>`;
}

function list(rows, totalsOnly, date, {goals, dayTarget}) {
  if (!rows.length) return html`<p class="muted small">${tr('Nothing logged for this day.','Für diesen Tag gibt es keine Einträge.')}</p>`;
  const meals = [...MEALS, ...new Set(rows.map(row => row.meal).filter(meal => !MEALS.includes(meal)))];
  return html`<div class="day-meals">${diarySummary(rows, goals, true, date, dayTarget)}
    <section class="food-diary">${diaryHeading(rows, totalsOnly)}
    ${meals.map(meal => {
      const items = rows.filter(row => row.meal === meal);
      if (!items.length) return '';
      const standard = MEALS.includes(meal);
      const name = standard ? mealName(meal) : meal || tr('Other','Sonstiges');
      return html`<section class="diary-meal card" data-key="meal-${meal}">
        <header>${standard ? mealIcons[meal] : navIcons.diet}
          ${mealCaption(items, name, totalsOnly)}
        </header>
        ${totalsOnly ? '' : html`<ul>${items.map(row => foodRow(row, items.length > 1))}</ul>`}
      </section>`;
    })}</section></div>`;
}

async function paint(box) {
  const member = box.dataset.friendMeals, date = dayOf.get(member) || ymd(), key = member + date;
  // Your own profile reads this phone's diary, so it is always current.
  const local = localReaders.get(box);
  const own = member === account.user?.id || (local && member === demoViewer());
  const rows = local ? local.readMeals(date) : own ? myMealsOn(date) : cache.get(key);
  // The shared meals endpoint returns foods only. Never apply the viewer's targets to a friend.
  const targets = own ? dayGoals(date) : {goals:local?.mealGoals};
  render(box, html`<div class="friend-meals-nav">
      <button type="button" class="icon-btn" data-meals-day="-1" aria-label="${tr('Previous day','Vorheriger Tag')}">${icons.back}</button>
      <b class="diet-day-label">${navIcons.calendar}<time datetime="${date}" aria-live="polite">${dateLabel(date)}</time></b>
      <button type="button" class="icon-btn" data-meals-day="1" aria-label="${tr('Next day','Nächster Tag')}"${date >= ymd() ? html` disabled` : ''}>${icons.chevron}</button></div>
    <div>${rows ? list(rows, box.hasAttribute('data-totals-only'), date, targets) : html`<p class="muted small">${tr('Loading meals…','Mahlzeiten werden geladen…')}</p>`}</div>`);
  if (local || own || rows || !supabase) return;
  const { data, error } = await supabase.rpc('member_meals', { member, meal_date: date });
  if (error) {
    if (box.isConnected && (dayOf.get(member) || ymd()) === date) {
      render(box.lastElementChild, html`<p class="muted small">${tr('Could not load meals. Try again later.','Mahlzeiten konnten nicht geladen werden. Versuche es später erneut.')}</p>`);
    }
    return;
  }
  cache.set(key, Array.isArray(data) ? data : []);
  if (box.isConnected && (dayOf.get(member) || ymd()) === date) paint(box);
}

/** Fills the Meals panel after the profile renders. */
export function connectFriendMeals(root, readMeals, mealGoals) {
  if (!wired) {
    wired = true;
    document.addEventListener('click', event => {
      const step = event.target.closest('[data-meals-day],[data-show-foods]'), box = step?.closest('[data-friend-meals]');
      if (!box || step.disabled) return;
      if (step.hasAttribute('data-show-foods')) {
        box.toggleAttribute('data-totals-only');
        paint(box);
        return;
      }
      const next = ymd(addDays(parseYmd(dayOf.get(box.dataset.friendMeals) || ymd()), Number(step.dataset.mealsDay)));
      if (next > ymd()) return;
      dayOf.set(box.dataset.friendMeals, next);
      paint(box);
    });
  }
  const box = root?.querySelector('[data-friend-meals]');
  if (!box) return;
  if (readMeals) localReaders.set(box, {readMeals, mealGoals});
  paint(box);
}
