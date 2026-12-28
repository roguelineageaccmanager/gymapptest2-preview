import { html, on, toast } from '../core/dom.js';
import { read, write } from '../core/store.js';
import { addDays, parseYmd, ymd } from '../core/dates.js';
import { goalPeriod, goalStart, goalStats, validDay, validWaterAmount, waterHabit } from '../domain/daily-goals.js';
import { newSessionId } from '../domain/logs.js';
import { account } from '../cloud/sync.js';
import { tr } from './preferences.js';
import { icons } from './icons.js';
import { confirmDialog, openSheet } from './sheet.js';

// Keep the existing private diary buckets and IDs, including on guest devices.
export const diaryOwnerKey = () => 'dietDiary:' + (account.user?.id || 'guest');
export const waterKey = () => diaryOwnerKey() + ':water';
export const waterEntries = () => read(waterKey(), []);
export const waterGoal = () => read(waterKey() + ':goal', 2000);
export const checklistKey = () => diaryOwnerKey() + ':checklist';
export const checklist = () => read(checklistKey(), []);

const locale = () => tr('en-GB', 'de-AT');
const mlText = ml => ml.toLocaleString(locale());
const waterName = () => tr('Water', 'Wasser');
const dayLabel = (date, format) => parseYmd(date).toLocaleDateString(locale(), format);
const drop = html`<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
  <path d="M12 2C10 6 5 10 5 14a7 7 0 0 0 14 0c0-4-5-8-7-12Z"/><path d="M8.5 14.5a3.5 3.5 0 0 0 3 3.2"/></svg>`;

let period = 'week', anchor = null;
export function resetGoalRange() { anchor = null; }

function periodLabel(range) {
  if (period === 'year') return range.start.slice(0, 4);
  if (period === 'month') return dayLabel(range.start, {month:'long',year:'numeric'});
  const acrossYear = range.start.slice(0,4) !== range.end.slice(0,4);
  const sameMonth = range.start.slice(0,7) === range.end.slice(0,7);
  const from = dayLabel(range.start,{day:'numeric', month:sameMonth ? undefined : 'short', year:acrossYear ? '2-digit' : undefined});
  return from + ' – ' + dayLabel(range.end,{day:'numeric',month:'short',year:acrossYear ? '2-digit' : 'numeric'});
}

const targetOn = (drinks, date) => date === ymd() ? waterGoal() :
  drinks.findLast(entry => validWaterAmount(entry.target))?.target ?? waterGoal();

function waterRow(date, drinks, reached) {
  const total = drinks.reduce((sum,entry)=>sum+entry.ml,0), target = targetOn(drinks,date);
  const last = drinks.at(-1);
  return html`<div class="goal-water" data-key="drinks" data-reached="${String(reached)}">
    <div class="goal-line">
      <span class="goal-drop" aria-hidden="true">${reached ? icons.check : drop}</span>
      <h3>${waterName()}</h3>
      <span class="water-total" aria-live="polite"><b>${mlText(total)}</b> / ${mlText(target)} ml${reached ? html`<span class="sr-only">${tr(' · Goal reached',' · Ziel erreicht')}</span>` : ''}</span>
      ${date === ymd() ? html`<button class="icon-btn goal-edit" type="button" data-water-target aria-label="${tr('Edit water goal','Trinkziel ändern')}">${icons.edit}</button>` : ''}
    </div>
    <progress class="goal-meter" aria-label="${tr('Daily water goal','Tägliches Trinkziel')}" value="${Math.min(total,target)}" max="${target}"></progress>
    <div class="goal-drinks">
      ${[250,500,750].map(ml=>html`<button type="button" class="btn btn-soft btn-sm" aria-label="${tr('Add ','Hinzufügen ')+ml+' ml'}" data-water-add="${ml}">+${ml}<small>ml</small></button>`)}
      <button type="button" class="btn btn-soft btn-sm" data-custom-water>${tr('Other','Andere')}</button>
    </div>
    ${last ? html`<button type="button" class="link-btn goal-undo" data-remove-water="${last.id}">${tr('Undo','Zurück')} · ${mlText(last.ml)} ml</button>` : ''}
  </div>`;
}

function goalRow(item,date) {
  return html`<div class="goal-line personal-goal" data-key="goal-${item.id}">
    <label><span class="check"><input type="checkbox" data-meal-check="${item.id}" ${item.days.includes(date) ? html`checked` : ''}><span aria-hidden="true">${icons.check}</span></span><span>${item.label}</span></label>
    <button class="icon-btn goal-edit" type="button" data-edit-check="${item.id}" aria-label="${tr('Edit ','Bearbeiten ')+item.label}">${icons.edit}</button>
  </div>`;
}

function statRow(item,range,today) {
  const stats = goalStats(item,range,today);
  const {percent,completed,missed} = stats;
  const first = goalStart(item,today);
  const summary = completed + tr(' done',' erledigt') + ' · ' + missed + tr(' missed',' verpasst');
  return html`<div class="goal-stat" data-goal-stat="${item.id}" data-key="stat-${item.id}">
    <div class="goal-stat-head"><b>${item.label}</b><strong>${percent == null ? '—' : percent+'%'}</strong></div>
    ${period === 'week' ? html`<div class="goal-week" aria-hidden="true">${Array.from({length:7},(_,i)=>{
      const date=ymd(addDays(parseYmd(range.start),i));
      const state = date < first || date > today ? 'off' : item.days.includes(date) ? 'done' : date === today ? 'open' : 'missed';
      return html`<span data-result="${state}" title="${dayLabel(date,{weekday:'long'})}"></span>`;
    })}</div>` : html`<progress class="goal-meter" aria-label="${item.label}" value="${percent ?? 0}" max="100"></progress>`}
    <small>${summary}${stats.pending ? html`<span> · ${tr('Open today','Heute offen')}</span>` : ''}</small>
  </div>`;
}

function progressPanel(items,date,today) {
  const range = goalPeriod(anchor || date,period);
  const tracked = items.filter(item=>goalStart(item,today)<=range.end);
  return html`<section class="card goal-progress" data-key="goal-progress">
    <header class="card-head"><h2>${icons.trend}${tr('Progress','Fortschritt')}</h2></header>
    <div class="goal-period segmented" role="group" aria-label="${tr('Progress period','Zeitraum')}">
      ${[['week',tr('Week','Woche')],['month',tr('Month','Monat')],['year',tr('Year','Jahr')]].map(([id,title])=>
        html`<button type="button" data-goal-period="${id}" aria-pressed="${String(id===period)}">${title}</button>`)}
    </div>
    <div class="goal-range">
      <button class="icon-btn" type="button" data-goal-move="-1" aria-label="${tr('Previous period','Voriger Zeitraum')}">${icons.back}</button>
      <b aria-live="polite">${periodLabel(range)}</b>
      <button class="icon-btn" type="button" data-goal-move="1" aria-label="${tr('Next period','Nächster Zeitraum')}" ${range.end >= today ? html`disabled` : ''}>${icons.chevron}</button>
    </div>
    ${period==='week' && tracked.length ? html`<div class="goal-days" aria-hidden="true">${Array.from(tr('MTWTFSS','MDMDFSS'),(day,i)=>
      html`<span data-current="${String(ymd(addDays(parseYmd(range.start),i))===today)}">${day}</span>`)}</div>` : ''}
    <div class="goal-bars" data-key="bars-${period}-${range.start}">
      ${tracked.length ? tracked.map(item=>statRow(item,range,today)) : html`<p class="muted small">${tr('No goals tracked in this period.','Keine Ziele in diesem Zeitraum.')}</p>`}
    </div>
  </section>`;
}

export function dailyGoalsPanel(date) {
  const today = ymd(), entries = waterEntries();
  const target=waterGoal();
  // A second device may change today's target while a drink is pending sync.
  const water = {id:'water',label:waterName(),...waterHabit(entries.map(entry=>
    entry.date===today ? {...entry,target} : entry),target,today)};
  const items = checklist();
  // Pin a start once for old checklists, even if they have no checks yet.
  if (items.some(item=>!validDay(item.startedOn))) {
    for (const item of items) if (!validDay(item.startedOn)) item.startedOn = goalStart(item,today);
    write(checklistKey(),items);
  }
  const reached = water.days.includes(date);
  const active = items.filter(item=>goalStart(item,today)<=date);
  const total = active.length+1, done = active.filter(item=>item.days.includes(date)).length+Number(reached);
  return html`<section class="card goal-list" data-key="goals-${date}">
    <header class="card-head"><h2 aria-live="polite">
      <svg class="daily-ring" viewBox="0 0 32 32" aria-hidden="true">
        <circle cx="16" cy="16" r="13"/>
        <circle cx="16" cy="16" r="13" pathLength="100" stroke-dasharray="${100*done/total} 100" transform="rotate(-90 16 16)"/>
        ${done===total ? html`<path d="m10 16 4 4 8-8"/>` : ''}
      </svg>
      <span>${done}${tr(' of ',' von ')}${total} ${tr('done','erledigt')}</span></h2>
      <button type="button" class="btn btn-primary btn-sm" data-new-goal>${icons.plus}${tr('Add goal','Neues Ziel')}</button></header>
    ${waterRow(date,entries.filter(entry=>entry.date===date),reached)}
    ${active.map(item=>goalRow(item,date))}
    ${!active.length ? html`<p class="goal-empty">${items.length ? tr('No other goals on this day.','Keine weiteren Ziele an diesem Tag.') :
      tr('Add a daily goal like “Sleep 8 hours” or “Go for a run”.','Füge ein Ziel wie „8 Stunden schlafen“ oder „Laufen gehen“ hinzu.')}</p>` : ''}
  </section>
  ${progressPanel([water,...items],date,today)}`;
}

const errorMessage = () => tr('Could not save. Please try again.','Speichern fehlgeschlagen. Bitte erneut versuchen.');
function showError(sheet,message) {
  sheet.querySelector('.form-error').textContent = message;
}
function editGoal(date,id,refresh) {
  const storage = checklistKey();
  const current = checklist().find(item=>item.id===id);
  if (id && !current) return;
  const title = current ? tr('Edit goal','Ziel ändern') : tr('Add goal','Neues Ziel');
  return openSheet({
    title, className:'personal-goal-sheet',
    body:html`<label class="field"><span>${tr('Goal name','Name des Ziels')}</span>
      <input class="input" type="text" name="label" required maxlength="100" autocomplete="off" placeholder="${tr('Walk 10,000 steps','10.000 Schritte gehen')}" value="${current?.label || ''}">
    </label>
    ${current ? html`<button type="button" class="link-btn" data-delete-goal>${icons.trash}${tr('Delete goal','Ziel löschen')}</button>`
      : html`<p class="muted small">${tr('Repeats every day from ','Täglich ab ')}${dayLabel(date,{day:'numeric',month:'short',year:'numeric'})}.</p>`}
    <p class="form-error" role="alert"></p>`,
    onMount(sheet,close) {
      sheet.querySelector('[data-delete-goal]')?.addEventListener('click',async ()=>{
        const confirmed = await confirmDialog(tr('This removes the goal and its history.','Das Ziel und sein Verlauf werden gelöscht.'),{
          title:tr('Delete goal?','Ziel löschen?'),ok:tr('Delete','Löschen'),cancel:tr('Cancel','Abbrechen'),danger:true,
        });
        if (!confirmed || !sheet.isConnected || storage !== checklistKey()) return;
        const items=checklist(), index=items.findIndex(item=>item.id===id);
        if (index < 0) return close();
        const [removed]=items.splice(index,1);
        if (!write(storage,items)) return showError(sheet,errorMessage());
        close();
        refresh();
        toast(tr('Goal deleted.','Ziel gelöscht.'),{action:{label:tr('Undo','Zurück'),onClick() {
          if (storage !== checklistKey()) return;
          const rows=checklist();
          if (rows.some(item=>item.id===id)) return;
          rows.splice(index,0,removed);
          if (write(storage,rows)) refresh();
        }}});
      });
    },
    actions:[{label:tr('Cancel','Abbrechen')},{label:current ? tr('Save','Speichern') : title,submit:true,tone:'primary',
      onClick(close,sheet) {
        if (storage !== checklistKey()) return close();
        const input = sheet.querySelector('[name=label]'), label = input.value.trim();
        if (!label || !input.validity.valid) {
          input.focus();
          return showError(sheet,tr('Enter a goal name.','Gib einen Namen ein.'));
        }
        const items=checklist();
        if (current) {
          const item = items.find(row=>row.id===id);
          if (!item) return close();
          item.label = label;
        } else items.push({id:newSessionId(),label,days:[],startedOn:date});
        if (!write(storage,items)) return showError(sheet,errorMessage());
        close();
        refresh();
      }}],
  });
}

function waterSheet(target,save) {
  const storage = waterKey();
  return openSheet({
    title: target ? tr('Water goal','Trinkziel') : tr('Add water','Wasser hinzufügen'),
    body:html`<label class="field"><span>${target ? tr('Daily target (ml)','Tagesziel (ml)') : tr('Amount (ml)','Menge (ml)')}</span>
      <input type="number" inputmode="numeric" name="water" class="input" step="1" min="1" max="10000" required value="${target ? waterGoal() : ''}" placeholder="350"></label>
      ${target ? html`<p class="small muted">${tr('Applies from today.','Gilt ab heute.')}</p>` : ''}
      <p class="form-error" role="alert"></p>`,
    actions:[{label:tr('Cancel','Abbrechen')},{label:target ? tr('Save','Speichern') : tr('Add','Hinzufügen'),tone:'primary',submit:true,onClick(close,sheet) {
      if (storage!==waterKey()) return close();
      const input=sheet.querySelector('[name=water]');
      if (!input.validity.valid || !validWaterAmount(input.valueAsNumber)) {
        input.focus();
        return showError(sheet,tr('Enter 1 to 10000 ml.','Gib 1 bis 10000 ml ein.'));
      }
      if (!save(input.valueAsNumber)) return showError(sheet,errorMessage());
      close();
    }}],
  });
}

export function initDailyGoals(page,{day,refresh,saveTarget}) {
  on(page,'click','[data-new-goal], [data-edit-check]',(_,button)=>editGoal(day(),button.dataset.editCheck,refresh));
  on(page,'change','[data-meal-check]',(_,input)=>{
    const date=day(), rows=checklist(), row=rows.find(item=>item.id===input.dataset.mealCheck);
    if (!row || date>ymd()) return refresh();
    const days=new Set(row.days);
    if (input.checked) days.add(date);
    else days.delete(date);
    row.days=[...days];
    row.startedOn=goalStart(row);
    if (!write(checklistKey(),rows)) input.checked=!input.checked;
    refresh();
  });
  const log = (date,ml)=>{
    if (date>ymd() || !validWaterAmount(ml)) return false;
    const entries = waterEntries(), target=targetOn(entries.filter(entry=>entry.date===date),date);
    if (!write(waterKey(),[...entries,{id:newSessionId(),date,ml,target}])) return false;
    refresh();
    return true;
  };
  on(page,'click','[data-water-add]',(_,button)=>log(day(),Number(button.dataset.waterAdd)));
  on(page,'click','[data-custom-water]',()=>{
    const date=day();
    return waterSheet(false,ml=>log(date,ml));
  });
  on(page,'click','[data-water-target]',()=>waterSheet(true,target=>{
    if (!saveTarget(target)) return false;
    refresh();
    return true;
  }));
  on(page,'click','[data-remove-water]',(_,button)=>{
    if (write(waterKey(),waterEntries().filter(entry=>entry.id!==button.dataset.removeWater))) refresh();
  });
  on(page,'click','[data-goal-period]',(_,button)=>{
    period=button.dataset.goalPeriod;
    anchor=null;
    refresh();
  });
  on(page,'click','[data-goal-move]',(_,button)=>{
    const range=goalPeriod(anchor || day(),period), step=Number(button.dataset.goalMove);
    const next=ymd(addDays(parseYmd(step<0 ? range.start : range.end),step));
    if (next>ymd()) return;
    anchor=next;
    refresh();
  });
}
