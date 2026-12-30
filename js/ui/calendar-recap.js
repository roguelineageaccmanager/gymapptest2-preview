// Read-only stories for a selected calendar month or year.
import { html, render, reducedMotion, toast } from '../core/dom.js';
import { listen } from '../core/store.js';
import { playMotion } from '../core/router.js';
import { DOW_LETTER, MONTHS, fmtShort, mondayIndex, parseYmd, ymd } from '../core/dates.js';
import { calendarRecap } from '../domain/calendar.js';
import { rankFromScore } from '../domain/ranks.js';
import { fromKg } from '../domain/load-values.js';
import { exerciseDisplayName } from '../domain/exercises.js';
import { account } from '../cloud/sync.js';
import { state, currentStrengthStats } from '../state.js';
import { paintStrength, rankBadge, showRankInfo } from './strength.js';
import { openSheet } from './sheet.js';
import { openRecapImages } from './workout-recap.js';
import { tr } from './preferences.js';
import { icons } from './icons.js';
import { setupArtwork } from './exercise-guide.js';

const format = value => value.toLocaleString('en-US', {maximumFractionDigits:0});
const count = (n, noun) => format(n) + ' ' + noun + (n === 1 ? '' : 's');
const monthName = date => MONTHS[parseYmd(date).getMonth()];
const title = report => report.annual ? report.period : monthName(report.start) + ' ' + report.start.slice(0,4);
function duration(seconds) {
  if (!seconds) return '—';
  const minutes = Math.max(1,Math.round(seconds / 60));
  return [minutes >= 60 && Math.floor(minutes / 60) + 'h', minutes % 60 && minutes % 60 + 'm'].filter(Boolean).join(' ');
}

function comparison(report) {
  const {current,prior,previousStart,previousEnd,annual} = report;
  if (!prior.workouts) {
    const average = (current.sets/current.workouts).toLocaleString('en-US',{maximumFractionDigits:1});
    return average + (average === '1' ? ' set' : ' sets') + ' per workout';
  }
  const diff = current.sets - prior.sets;
  const previous = annual ? previousStart.slice(0,4) : monthName(previousStart);
  const reference = report.end < report.last ? fmtShort(previousStart) + ' – ' + fmtShort(previousEnd) + (annual ? ' ' + previous : '') : previous;
  return (diff ? (diff > 0 ? '+' : '−') + count(Math.abs(diff),'set') : 'Same sets') + ' vs ' + reference;
}

function calendarDays(report) {
  const trained = new Set(report.days.map(day => day.date));
  const year = Number(report.start.slice(0,4));
  return Array.from({length:report.annual ? 12 : 1}, (_,index) => {
    const m = report.annual ? index : parseYmd(report.start).getMonth();
    const first = mondayIndex(new Date(year,m,1).getDay());
    const days = Array.from({length:new Date(year,m+1,0).getDate()}, (_,i) => {
      const date = ymd(new Date(year,m,i+1));
      return {day:i+1, pos:first+i, trained:trained.has(date), future:date > report.end};
    });
    return {name:MONTHS[m].slice(0,3), first, days};
  });
}

function activity(report) {
  const {current,annual,rank} = report;
  return html`<div class="story-hero"><strong>${format(current.workouts)}</strong><div><h3>${current.workouts === 1 ? 'Workout' : 'Workouts'}</h3>
    <p>${count(report.days.length,'gym day')}${current.seconds ? ' · ' + duration(current.seconds) : ''}</p></div></div>
    <div class="story-months${annual ? ' story-year' : ''}" aria-hidden="true">${report.months.map(month => html`
      <div>${annual ? html`<b>${month.name}</b>` : ''}
        <div class="story-grid">
          ${annual ? '' : DOW_LETTER.map(letter => html`<b>${letter}</b>`)}
          ${Array.from({length:month.first},() => html`<i></i>`)}
          ${month.days.map(day => html`<span class="${day.trained ? 'trained' : day.future ? 'future' : ''}">${annual ? '' : day.day}</span>`)}
        </div></div>`)}</div>
    <span class="sr-only">${report.days.map(d=>fmtShort(d.date)).join(', ')}</span>
    <button class="story-rank" type="button" data-story-ladder aria-haspopup="dialog">
      ${rankBadge(rank,'mini')}
      <b>${rank?.name || 'Unranked'}${rank ? html` <small>${rank.lp} LP</small>` : ''}</b>
      <span>${tr('Rank ladder','Rangliste')} ${icons.chevron}</span>
    </button>`;
}

function rhythm(report) {
  const highest = Math.max(...report.weekdays);
  return html`<div class="story-hero"><strong>${format(report.streak)}</strong><div><h3>${icons.flame}${report.ongoing ? 'Day streak' : 'Closing streak'}</h3>
    <p>${report.ongoing ? 'As of ' : 'Days as of '}${fmtShort(report.end)}</p></div></div>
    <div class="story-week">${report.weekdays.map((days,i)=>html`
      <div class="${highest === days ? 'peak' : ''}"><b>${days}</b><span data-height="${100*days/highest}"></span><small>${DOW_LETTER[i]}</small></div>`)}</div>
    <p class="story-caption">Training days by weekday</p>`;
}

function favorites({topLifts}) {
  const [first,...rest] = topLifts;
  const art = lift => setupArtwork('exercise',lift.name,lift.attachment,{grip:lift.grip});
  return html`<div class="story-favorite">
      <div>${art(first)}</div>
      <small>${icons.trophy} Most working sets</small>
      <h3>${exerciseDisplayName(first.name)}</h3><b>${count(first.sets,'set')}</b>
    </div>
    ${rest.map(lift=>html`<div class="story-lift">${art(lift)}<b>${exerciseDisplayName(lift.name)}</b><span>${count(lift.sets,'set')}</span></div>`)}`;
}

function progress(report) {
  const {current,prior} = report;
  const unit = state.settings.weightUnit === 'lb' ? 'lb' : 'kg';
  const points = curve(report,300,90);
  return html`<div class="story-hero${current.sets >= 1000 ? ' long-total' : ''}"><strong>${format(current.sets)}</strong><div><h3>Working sets</h3>
      <p>${comparison(report)}</p></div></div>
    <div class="story-trend">
      <svg viewBox="0 0 300 94" preserveAspectRatio="none" role="img" aria-label="Cumulative working sets">
        <polygon points="${points.join(' ')} 300,90" fill="currentColor" opacity=".09"/>
        <polyline points="${points.join(' ')}" fill="none" stroke="currentColor" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/></svg>
      <div><small>${fmtShort(report.start)}</small><small>${fmtShort(report.end)}</small></div>
    </div>
    <dl class="story-totals">
      <div><dt>Training time</dt><dd>${duration(current.seconds)}</dd></div>
      ${current.volume ? html`<div><dt>Volume</dt><dd>${format(fromKg(current.volume,unit))} ${unit}</dd></div>` : ''}
      ${prior.workouts ? html`<div><dt>Previous period</dt><dd>${count(prior.sets,'set')}</dd></div>` : ''}
    </dl>`;
}

// Each point is the running count as of the end of that local day.
function curve(report,w,h) {
  const day = date => Date.parse(date + 'T00:00:00Z') / 86400000;
  const first = day(report.start), length = day(report.end)-first+1;
  const points = [[0,h]];
  for (const entry of report.days) {
    const offset = day(entry.date)-first;
    const y = h * (1-entry.sets/Math.max(1,report.current.sets));
    points.push([w*offset/length,points.at(-1)[1]],[w*(offset+1)/length,y]);
  }
  points.push([w,points.at(-1)[1]]);
  return points;
}

export function openCalendarRecap(period, shareOnly) {
  const owner = account.user?.id, today = ymd();
  const history = currentStrengthStats().history;
  const reports = new Map();
  function get(key) {
    if (!reports.has(key)) {
      const report = calendarRecap(state,key,today);
      if (!report) return null;
      // Reuse the calendar's overall strength history, including hidden-lift
      // settings. A later workout cannot change a past period's closing tier.
      const score = history.findLast(point => point.date <= report.end);
      report.rank = score ? rankFromScore(score.w) : null;
      report.months = calendarDays(report);
      reports.set(key,report);
    }
    return reports.get(key);
  }
  const year = period.slice(0,4);
  let report = get(year);
  if (!report) return toast('No workouts logged in this period.');
  const periods = [[year,year]];
  if (period !== year && get(period)) periods.push([period,monthName(get(period).start)]);
  function share() {
    if (owner !== account.user?.id) return;
    return openRecapImages({
      title:tr('Share stats','Statistik teilen'), className:'stats-share', groupLabel:'Period',
      styles:periods, initial:report.period,
      headerAction:{label:tr('Rank ladder','Rangliste'), open:key => showRankInfo(get(key).rank)},
      async paint(canvas,key) {
        const card = get(key);
        const {renderStatsCard} = await import('./recap-card.js');
        const label = title(card), change = comparison(card);
        await renderStatsCard(canvas,card,{label,change,time:duration(card.current.seconds),points:curve(card,936,120)});
        return {filename:'gym-stats-' + key + '.png', label:[label,count(card.current.workouts,'workout'),
          count(card.streak,'day') + ' streak',count(card.current.sets,'set'),
          card.rank ? card.rank.name + ' · ' + card.rank.lp + ' LP' : 'Unranked',change].join(' · ')};
      },
    });
  }
  if (shareOnly) return share();
  let stop;
  return openSheet({
    title:tr('Training recap','Trainingsrückblick'), className:'calendar-story', navigation:'close',
    body:html`${periods.length > 1 ? html`<div class="recap-styles" role="group" aria-label="Period">
      ${periods.map(([key,label])=>html`<button type="button" data-story-period="${key===year ? 'year' : 'month'}" data-period="${key}">${label}</button>`)}
    </div>` : html`<b>${year}</b>`}
    <div class="story-rail" aria-hidden="true"></div>
    <div class="story-stage" aria-live="polite" aria-atomic="true"></div>`,
    actions:[{label:icons.back,tone:'soft'}, {label:html`${icons.share} ${tr('Share stats','Teilen')}`,tone:'soft'},
      {label:tr('Next','Weiter'),tone:'primary'}],
    onMount(sheet,close) {
      stop = listen('gym:account',()=>{ if (owner !== account.user?.id) close(); });
      const stage = sheet.querySelector('.story-stage');
      const [prev,send,next] = sheet.querySelectorAll('[data-sheet-action]');
      const steps = () => report.topLifts.length ? [activity,rhythm,favorites,progress] : [activity,rhythm,progress];
      prev.setAttribute('aria-label','Previous slide');
      send.setAttribute('data-story-share','');
      next.setAttribute('data-story-next','');
      let step = 0;
      const show = index => {
        const slides = steps();
        if (index < 0 || index >= slides.length) return;
        const direction = index < step ? -1 : 1;
        step = index;
        sheet.querySelector('.sheet-body').scrollTop = 0;
        render(stage,html`<div data-slide="${step}"><span class="sr-only">${step+1} of ${slides.length}</span>${slides[step](report)}</div>`);
        if (step === 0) paintStrength(stage,{animate:false});
        stage.querySelectorAll('[data-height]').forEach(bar => bar.style.height = bar.dataset.height * .68 + '%');
        if (step === 0) render(sheet.querySelector('.story-rail'),html`${slides.map(()=>html`<span></span>`)}`);
        sheet.querySelectorAll('[data-story-period]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.period === report.period)));
        sheet.querySelectorAll('.story-rail span').forEach((el,i)=>el.classList.toggle('filled',i<=step));
        prev.disabled = step === 0;
        next.textContent = step === slides.length-1 ? tr('Done','Fertig') : tr('Next','Weiter');
        if (!reducedMotion()) {
          playMotion(stage,[{opacity:.35,transform:'translateX('+direction*14+'px)'},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
          stage.querySelectorAll('.story-months:not(.story-year) .trained,.story-year > div,.story-week span,.story-favorite .setup-art,.story-lift').forEach((el,i) => playMotion(el,
            [{transform:'scale(.4)',opacity:.2},{transform:'scale(1)',opacity:1}],
            {duration:230, delay:Math.min(i*23,350), fill:'backwards', easing:'ease-out'}));
        }
      };
      sheet.querySelectorAll('[data-story-period]').forEach(b=>b.onclick=()=>{report=get(b.dataset.period);show(0);});
      stage.addEventListener('click',event=>{
        if (event.target.closest('[data-story-ladder]') && owner === account.user?.id) showRankInfo(report.rank);
      });
      prev.onclick = () => show(step-1);
      next.onclick = () => step === steps().length-1 ? close() : show(step+1);
      send.onclick = share;
      sheet.addEventListener('keydown',e=>{
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        e.preventDefault(); e.stopPropagation();
        show(step+(e.key === 'ArrowLeft' ? -1 : 1));
      });
      let touch;
      stage.addEventListener('touchstart',e=>{touch=e.touches.length===1 ? e.touches[0] : null;},{passive:true});
      stage.addEventListener('touchend',e=>{
        if (!touch) return;
        const dx = e.changedTouches[0].clientX-touch.clientX, dy=e.changedTouches[0].clientY-touch.clientY;
        touch=null;
        if (Math.abs(dx)>Math.max(40,2*Math.abs(dy))) show(step+(dx<0 ? 1 : -1));
      });
      show(0);
    },
  }).finally(()=>stop?.());
}
