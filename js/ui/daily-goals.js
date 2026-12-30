import { html, on, toast } from '../core/dom.js';
import { read, write } from '../core/store.js';
import { addDays, parseYmd, ymd } from '../core/dates.js';
import { goalPeriod, goalStart, goalStats, goalStreak, validDay, validWaterAmount, waterHabit } from '../domain/daily-goals.js';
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

// Keep the names and history of older goals intact. The icon is decorative.
function goalIcon(label) {
  if (/\b(read|reading|book|lesen|buch)\b/i.test(label)) return icons.book;
  if (/\b(sleep|bedtime|schlaf|schlafen)\b/i.test(label)) return icons.moon;
  if (/\b(gym|workout|train|training|lift|sporttasche|krafttraining)\b/i.test(label)) return icons.dumbbell;
  if (/\b(walk|walking|steps|schritte|spazieren|meditate|meditation)\b/i.test(label)) return icons.leaf;
  if (/\b(stretch|stretching|run|running|dehnen|laufen|cardio)\b/i.test(label)) return icons.bolt;
  if (/\b(meals?|essen|protein|eiweiß|frühstück)\b/i.test(label)) return icons.bowl;
  if (/\b(fruit|vegetables|obst|gemüse|vitamin)\b/i.test(label)) return icons.apple;
  return icons.target;
}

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

// Older drinks can have different targets or no stored target at all.
// Removing the last one must not change the goal for the remaining drinks.
function saveDrinks(entries, date, target) {
  const index=entries.findLastIndex(entry=>entry.date===date);
  if (index>=0 && date<ymd() && entries[index].target!==target)
    entries[index]={...entries[index],target};
  return write(waterKey(),entries);
}

function waterRow(date, drinks, reached) {
  const total = drinks.reduce((sum,entry)=>sum+entry.ml,0), target = targetOn(drinks,date);
  const last = drinks.at(-1);
  const remaining = reached ? tr('Goal reached','Ziel erreicht') : !last && date!==ymd() ? tr('No drinks logged','Keine Einträge') :
    mlText(target-total) + (date===ymd() ? tr(' ml left',' ml übrig') : tr(' ml short',' ml fehlten'));
  return html`<div class="goal-water meals-water" data-key="drinks" data-reached="${String(reached)}">
    <div class="goal-line">
      <span class="goal-drop" aria-hidden="true">${reached ? icons.check : icons.water}</span>
      <div class="goal-water-name"><h3 id="water-title" tabindex="-1">${waterName()}</h3><small>${remaining}</small></div>
      <span class="water-total" aria-live="polite"><b>${mlText(total)}</b> / ${mlText(target)} ml<span class="sr-only"> · ${remaining}</span></span>
      ${date === ymd() ? html`<button class="icon-btn goal-edit" type="button" data-water-target aria-label="${tr('Edit water goal','Trinkziel ändern')}">${icons.edit}</button>` : ''}
    </div>
    <progress class="goal-meter" aria-label="${tr('Daily water goal','Tägliches Trinkziel')}" value="${Math.min(total,target)}" max="${target}"></progress>
    <div class="goal-drinks">
      ${[250,500,750].map(ml=>html`<button type="button" class="btn btn-soft btn-sm" aria-label="${tr('Add ','Hinzufügen ')+ml+' ml'}" data-water-add="${ml}">+${ml}<small>ml</small></button>`)}
      <button type="button" class="btn btn-soft btn-sm" data-custom-water>${tr('Other','Andere')}</button>
    </div>
    ${last ? html`<div class="drink-actions">
      <button type="button" class="link-btn" data-drink-log>${icons.list}${drinks.length} ${drinks.length===1 ? tr('drink','Getränk') : tr('drinks','Getränke')}</button>
      <button type="button" class="link-btn" data-remove-water="${last.id}" data-amount="${last.ml}" data-date="${date}">${icons.undo}${tr('Undo','Zurück')} · ${mlText(last.ml)} ml</button>
    </div>` : ''}
  </div>`;
}

function goalRow(item,date) {
  const streak=goalStreak(item,date);
  return html`<div class="goal-line personal-goal" data-key="goal-${item.id}">
    <label><span class="check"><input type="checkbox" data-meal-check="${item.id}" ${item.days.includes(date) ? html`checked` : ''}><span aria-hidden="true">${icons.check}</span></span><span>${item.label}</span></label>
    ${streak>1 ? html`<span class="goal-streak">${icons.flame}${streak}<span class="sr-only">${tr(' consecutive days',' Tage in Folge')}</span></span>` : ''}
    <button class="icon-btn goal-edit" type="button" data-edit-check="${item.id}" aria-label="${tr('Edit ','Bearbeiten ')+item.label}">${icons.edit}</button>
  </div>`;
}

function statRow(item,range,today) {
  const stats = goalStats(item,range,today);
  const {percent,completed,missed} = stats;
  const first = goalStart(item,today);
  const summary = completed + tr(' done',' erledigt') + ' · ' + missed + tr(' missed',' verpasst');
  return html`<div class="goal-stat" data-goal-stat="${item.id}" data-key="stat-${item.id}">
    <div class="goal-stat-head">${item.id==='water' ? icons.water : goalIcon(item.label)}<b>${item.label}</b><strong>${percent == null ? '—' : percent+'%'}</strong></div>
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
    <header class="card-head"><h2>${icons.trend}${tr('Progress','Fortschritt')}</h2>
      ${date<range.start || date>range.end ? html`<button type="button" class="link-btn" data-goal-reset>${icons.undo}${date===today?tr('Today','Heute'):tr('Selected day','Gewählter Tag')}</button>`:''}
    </header>
    <div class="goal-period app-section-tabs meal-switch" role="group" aria-label="${tr('Progress period','Zeitraum')}">
      ${[['week',tr('Week','Woche')],['month',tr('Month','Monat')],['year',tr('Year','Jahr')]].map(([id,title])=>
        html`<button type="button" data-goal-period="${id}" aria-pressed="${String(id===period)}">${title}</button>`)}
    </div>
    <div class="goal-range">
      <button class="icon-btn" type="button" data-goal-move="-1" aria-label="${tr('Previous period','Voriger Zeitraum')}">${icons.back}</button>
      <b aria-live="polite">${periodLabel(range)}</b>
      <button class="icon-btn" type="button" data-goal-move="1" aria-label="${tr('Next period','Nächster Zeitraum')}" ${range.end >= today ? html`disabled` : ''}>${icons.chevron}</button>
    </div>
    ${period==='week' && tracked.length ? html`<div class="goal-days" aria-hidden="true">${Array.from(tr('MTWTFSS','MDMDFSS'),(letter,i)=>{
      const current=addDays(parseYmd(range.start),i);
      return html`<span data-current="${String(ymd(current)===date)}">${letter}<b>${current.getDate()}</b></span>`;
    })}</div>` : ''}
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
  const names=new Set(checklist().map(item=>item.label.trim().toLowerCase()));
  const suggestions=[tr('Walk outside','Spazieren gehen'),tr('Stretch','Dehnen'),tr('Read before bed','Abends lesen'),
    tr('Pack gym bag','Sporttasche packen'),tr('Plan meals','Essen planen')].filter(label=>!names.has(label.toLowerCase())).slice(0,3);
  return openSheet({
    title:html`<span class="goal-title">${current ? goalIcon(current.label) : icons.target}${title}</span>`, className:'personal-goal-sheet',
    body:html`<label class="field"><span>${tr('Goal name','Name des Ziels')}</span>
      <input class="input" type="text" name="label" required maxlength="100" autocomplete="off" placeholder="${tr('Walk 10,000 steps','10.000 Schritte gehen')}" value="${current?.label || ''}">
    </label>
    ${current ? html`<button type="button" class="link-btn" data-delete-goal>${icons.trash}${tr('Delete goal','Ziel löschen')}</button>`
      : html`<div class="goal-suggestions">${suggestions.map(label=>
        html`<button type="button" data-goal-suggestion class="btn btn-soft btn-sm">${goalIcon(label)}${label}</button>`)}</div>
        <p class="muted small">${tr('Repeats every day from ','Täglich ab ')}${dayLabel(date,{day:'numeric',month:'short',year:'numeric'})}.</p>`}
    <p class="form-error" role="alert"></p>`,
    onMount(sheet,close) {
      on(sheet,'click','[data-goal-suggestion]',(_,button)=>{
        const field=sheet.querySelector('[name=label]');
        field.value=button.textContent;
        field.focus();
        field.select();
      });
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
    actions:[{label:current ? tr('Save','Speichern') : title,submit:true,tone:'primary',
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
    title:html`<span class="goal-title">${icons.water}${target ? tr('Water goal','Trinkziel') : tr('Add water','Wasser hinzufügen')}</span>`,
    body:html`<label class="field"><span>${target ? tr('Daily target (ml)','Tagesziel (ml)') : tr('Amount (ml)','Menge (ml)')}</span>
      <input type="number" inputmode="numeric" name="water" class="input" step="1" min="1" max="10000" required value="${target ? waterGoal() : ''}" placeholder="350"></label>
      ${target ? html`<p class="small muted">${tr('Applies from today.','Gilt ab heute.')}</p>` : ''}
      <p class="form-error" role="alert"></p>`,
    actions:[{label:target ? tr('Save','Speichern') : tr('Add','Hinzufügen'),tone:'primary',submit:true,onClick(close,sheet) {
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

function editDrinks(date, refresh) {
  const storage=waterKey();
  const drinks=waterEntries().filter(entry=>entry.date===date);
  if (!drinks.length) return refresh();
  const title=tr('Drinks','Getränke');
  const total=sheet=>{
    const values=[...sheet.querySelectorAll('[data-drink-ml]:enabled')];
    const valid=values.every(input=>validWaterAmount(input.valueAsNumber));
    const ml=values.reduce((sum,input)=>sum+input.valueAsNumber,0);
    sheet.querySelector('[data-drink-total]').textContent=valid ? mlText(ml)+' ml' : '—';
  };
  return openSheet({
    title:html`<span class="goal-title">${icons.water}${title}</span>`, subtitle:dayLabel(date,{weekday:'long',day:'numeric',month:'short',year:'numeric'}),
    className:'drink-log-sheet',
    body:html`<div class="drink-sum"><b>${tr('Total','Gesamt')}</b><output data-drink-total></output></div>
      ${drinks.map((entry,index)=>html`<div class="drink-entry">
        <label><span>${tr('Drink ','Getränk ')}${index+1}</span>
          <input class="input" type="number" inputmode="numeric" min="1" max="10000" required data-drink-ml value="${entry.ml}"> ml
        </label>
        <button type="button" class="icon-btn" data-remove-drink aria-pressed="false" aria-label="${tr('Remove drink ','Getränk entfernen ')}${index+1}">${icons.trash}${icons.undo}</button>
      </div>`)}
      <p class="form-error" role="alert"></p>`,
    onMount(sheet) {
      total(sheet);
      sheet.addEventListener('input',()=>total(sheet));
      on(sheet,'click','[data-remove-drink]',(_,button)=>{
        const input=button.closest('.drink-entry').querySelector('input');
        input.disabled=!input.disabled;
        button.setAttribute('aria-pressed',String(input.disabled));
        total(sheet);
      });
    },
    actions:[{label:tr('Save','Speichern'),tone:'primary',submit:true,onClick(close,sheet) {
      if (storage!==waterKey()) return close();
      const entries=waterEntries();
      // Another tab or a sync can change the log while the sheet is open.
      // Never match a stale input to a different drink or replace another day.
      if (JSON.stringify(entries.filter(entry=>entry.date===date))!==JSON.stringify(drinks))
        return showError(sheet,tr('Drinks changed. Reopen the list to review them.','Einträge geändert. Öffne die Liste erneut.'));
      const fields=[...sheet.querySelectorAll('[data-drink-ml]')];
      const invalid=fields.find(input=>!input.disabled && !validWaterAmount(input.valueAsNumber));
      if (invalid) {
        invalid.focus();
        return showError(sheet,tr('Enter 1 to 10000 ml.','Gib 1 bis 10000 ml ein.'));
      }
      let index=0;
      const next=entries.flatMap(entry=>{
        if (entry.date!==date) return [entry];
        const input=fields[index++];
        return input.disabled ? [] : [{...entry,ml:input.valueAsNumber}];
      });
      if (!saveDrinks(next,date,targetOn(drinks,date))) return showError(sheet,errorMessage());
      close(true);
      refresh();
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
  on(page,'click','[data-drink-log]',()=>editDrinks(day(),refresh));
  on(page,'click','[data-remove-water]',(_,button)=>{
    const date=day(), entries=waterEntries(), last=entries.findLastIndex(entry=>entry.date===date);
    if (last<0 || date!==button.dataset.date || entries[last].id!==button.dataset.removeWater ||
        entries[last].ml!==Number(button.dataset.amount)) return refresh();
    const target=targetOn(entries.filter(entry=>entry.date===date),date);
    entries.splice(last,1);
    if (saveDrinks(entries,date,target)) refresh();
  });
  on(page,'click','[data-goal-period]',(_,button)=>{
    if (period===button.dataset.goalPeriod) return;
    period=button.dataset.goalPeriod;
    anchor=null;
    refresh();
  });
  on(page,'click','[data-goal-reset]',()=>{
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
