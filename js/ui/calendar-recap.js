// Read-only stories for a selected calendar month or year.
import { html, render, reducedMotion, toast } from '../core/dom.js';
import { listen } from '../core/store.js';
import { playMotion } from '../core/router.js';
import { DOW_LETTER, MONTHS, fmtShort, mondayIndex, parseYmd, ymd } from '../core/dates.js';
import { calendarRecap, calendarRankLabel, periodRanks } from '../domain/calendar.js';
import { fromKg } from '../domain/load-values.js';
import { exerciseDisplayName } from '../domain/exercises.js';
import { account } from '../cloud/sync.js';
import { state, currentStrengthStats } from '../state.js';
import { paintStrength, rankBadge, showRankInfo } from './strength.js';
import { openSheet } from './sheet.js';
import { openRecapImages } from './workout-recap.js';
import { tr } from './preferences.js';
import { icons } from './icons.js';
import { streakFlame } from './streak.js';
import { setupArtwork } from './exercise-guide.js';

const format = value => value.toLocaleString('en-US', {maximumFractionDigits:0});
const count = (n, noun) => format(n) + ' ' + noun + (n === 1 ? '' : 's');
const monthName = date => MONTHS[parseYmd(date).getMonth()];
const fullDate = date => fmtShort(date) + ' ' + date.slice(0,4);
const title = report => report.journey ? fullDate(report.start) + ' – ' + fullDate(report.end)
  : report.annual ? report.period : monthName(report.start) + ' ' + report.start.slice(0,4);
function duration(seconds) {
  if (!seconds) return '—';
  const minutes = Math.max(1,Math.round(seconds / 60));
  return [minutes >= 60 && Math.floor(minutes / 60) + 'h', minutes % 60 && minutes % 60 + 'm'].filter(Boolean).join(' ');
}

function comparison(report) {
  const {current,prior,previousStart,previousEnd,annual} = report;
  if (!prior.workouts || report.yearReview) {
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
  const ranks = report.progress?.ranks;
  const year = Number(report.start.slice(0,4));
  return Array.from({length:report.annual ? 12 : 1}, (_,index) => {
    const m = report.annual ? index : parseYmd(report.start).getMonth();
    const first = mondayIndex(new Date(year,m,1).getDay());
    const days = Array.from({length:new Date(year,m+1,0).getDate()}, (_,i) => {
      const date = ymd(new Date(year,m,i+1));
      return {date,day:i+1, pos:first+i, trained:trained.has(date), today:report.ongoing && date===report.end, future:date > report.end,rank:ranks?.get(date)};
    });
    return {name:MONTHS[m].slice(0,3), first, days};
  });
}

export function calendarDayContent(day, rank, summary = '') {
  return html`<span class="cal-day-content" aria-hidden="true">
    ${rank ? html`<span class="cal-day-rank">${rankBadge(rank, 'cal')}<span class="cal-rank">${calendarRankLabel(rank)}</span></span>` : ''}
    <span class="cal-num">${day}</span>${summary}
  </span>`;
}

function monthDay({day,date,trained,future,today,rank}) {
  if (!trained) return html`<span class="story-date${future ? ' future' : today ? ' today' : ''}">${day}</span>`;
  return html`<span class="cal-cell logged trained${rank ? ' ranked' : ''}${today ? ' today' : ''}" data-story-day="${date}"${rank ? html` data-rank-color="${rank.color}" data-rank-step="${rank.division || 0}"` : ''}>
    ${calendarDayContent(day,rank)}
  </span>`;
}

const promotionLabel = n => tr(n === 1 ? '1 rank-up' : n + ' rank-ups',n === 1 ? '1 Aufstieg' : n + ' Aufstiege');
const noPromotions = () => tr('No rank-ups yet.','Noch keine Aufstiege.');
function rankSummary({progress:{promotions}}) {
  if (!promotions.length) return '';
  return html`<button class="story-rank story-progress" type="button" data-story-ladder aria-haspopup="dialog">
    ${icons.trend}<b>${promotionLabel(promotions.length)}</b>
    <span>${promotions.slice(0,3).reverse().map(up=>rankBadge(up.rank,'mini'))} ${icons.chevron}</span>
  </button>`;
}

function showProgress(report) {
  if (report.annual && !report.yearReview) return showRankInfo(report.rank);
  const {promotions} = report.progress;
  const owner = account.user?.id;
  let stop;
  return openSheet({
    title:tr('Rank-ups','Aufstiege'), subtitle:title(report), className:'story-history', navigation:'back',
    body:promotions.length ? html`<ol class="rank-up-list">${promotions.map(({date,rank})=>html`<li data-rank-color="${rank.color}">
      ${rankBadge(rank,'mini')}<span><b>${rank.name}</b></span><time datetime="${date}">${report.journey ? fullDate(date) : fmtShort(date)}</time>
    </li>`)}</ol>` : html`<p class="muted">${noPromotions()}</p>`,
    onMount(sheet,close) {
      paintStrength(sheet,{animate:false});
      stop = listen('gym:account',()=>{ if (owner !== account.user?.id) close(); });
    },
  }).finally(()=>stop?.());
}

function journey(report) {
  const {current,timeline} = report;
  const most = Math.max(...timeline.map(item=>item.workouts));
  return html`<section class="story-journey">
    <h3>${icons.sparkle} ${tr('Your journey','Dein Weg')}</h3>
    <p>${title(report)}</p>
    <div class="story-hero"><strong>${format(current.workouts)}</strong><div><h3>${current.workouts === 1 ? 'Workout' : 'Workouts'}</h3>
      <p>${count(report.days.length,'gym day')}${current.seconds ? ' · ' + duration(current.seconds) : ''}</p></div></div>
    <ol aria-label="${tr('Workouts','Trainings')}">${timeline.map(({key,workouts})=>html`<li>
      <time datetime="${key}">${key.length === 4 ? key : monthName(key+'-01').slice(0,3)}</time>
      <span data-count-width="${100*workouts/most}"></span><b>${format(workouts)}</b>
    </li>`)}</ol>
    ${rankSummary(report)}
  </section>`;
}

function activity(report) {
  const {current,annual,rank} = report;
  return html`<div class="story-hero"><strong>${format(current.workouts)}</strong><div><h3>${current.workouts === 1 ? 'Workout' : 'Workouts'}</h3>
    <p>${count(report.days.length,'gym day')}${current.seconds ? ' · ' + duration(current.seconds) : ''}</p></div></div>
    <div class="story-months${annual ? ' story-year' : ' story-month'}" aria-hidden="true">${report.months.map(month => html`
      <div>${annual ? html`<b>${month.name}</b>` : ''}
        <div class="story-grid">
          ${annual ? '' : DOW_LETTER.map(letter => html`<b>${letter}</b>`)}
          ${Array.from({length:month.first},() => html`<i></i>`)}
          ${month.days.map(day => annual ? html`<span class="${day.trained ? 'trained' : day.future ? 'future' : ''}"></span>` : monthDay(day))}
        </div></div>`)}</div>
    <span class="sr-only">${report.days.map(d=>[fmtShort(d.date),report.progress?.ranks.get(d.date)?.name].filter(Boolean).join(' ')).join(', ')}</span>
    ${annual && !report.yearReview ? html`<button class="story-rank" type="button" data-story-ladder aria-haspopup="dialog">
      ${rankBadge(rank,'mini')}
      <b>${rank?.name || 'Unranked'}${rank ? html` <small>${rank.lp} LP</small>` : ''}</b>
      <span>${tr('Rank ladder','Rangliste')} ${icons.chevron}</span>
    </button>` : rankSummary(report)}`;
}

function milestones({milestones}) {
  return html`<section class="story-journey"><h3>${icons.trophy} ${tr('Milestones','Meilensteine')}</h3>
    <ol>${milestones.map(({date,workouts})=>html`<li class="story-milestone">
      <b>${workouts === 1 ? tr('First workout','Erstes Training') : count(workouts,'workout')}</b>
      <time datetime="${date}">${fullDate(date)}</time>
    </li>`)}</ol></section>`;
}

function rhythm(report) {
  const highest = Math.max(...report.weekdays);
  const best = report.journey || report.yearReview;
  return html`<div class="story-hero"><strong>${format(report.streak)}</strong><div><h3>${streakFlame(report.streak)}${best ? tr('Best streak','Beste Serie') : report.ongoing ? 'Day streak' : 'Closing streak'}</h3>
    <p>${best ? tr('Days in a row','Tage in Folge') : (report.ongoing ? 'As of ' : 'Days as of ') + fmtShort(report.end)}</p></div></div>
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
      <div><small>${report.journey ? fullDate(report.start) : fmtShort(report.start)}</small><small>${report.journey ? fullDate(report.end) : fmtShort(report.end)}</small></div>
    </div>
    <dl class="story-totals">
      <div><dt>Training time</dt><dd>${duration(current.seconds)}</dd></div>
      ${current.volume ? html`<div><dt>Volume</dt><dd>${format(fromKg(current.volume,unit))} ${unit}</dd></div>` : ''}
      ${prior.workouts && !report.yearReview ? html`<div><dt>Previous period</dt><dd>${count(prior.sets,'set')}</dd></div>` : ''}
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
      report.progress = periodRanks(history,report);
      report.rank = report.progress.rank;
      if (!report.journey) report.months = calendarDays(report);
      reports.set(key,report);
    }
    return reports.get(key);
  }
  const year = period.slice(0,4);
  let report = get(period);
  if (!report) return toast('No workouts logged in this period.');
  const periods = [];
  const month = report.journey || report.yearReview ? year+'-12' : period;
  if (get(year)) periods.push([year,year]);
  if (month !== year && get(month)) periods.push([month,monthName(get(month).start)]);
  if ((month === year || month === year+'-12') && year < today.slice(0,4)) {
    periods.push([year+'-journey',tr('All time','Gesamt')]);
  }
  function share() {
    if (owner !== account.user?.id) return;
    return openRecapImages({
      title:tr('Share stats','Statistik teilen'), className:'stats-share', groupLabel:'Period',
      styles:periods.filter(([key])=>!key.endsWith('-journey')), initial:report.journey ? year : report.period,
      headerAction:{label:key=>key===year && !get(key).yearReview ? tr('Rank ladder','Rangliste') : tr('Rank-ups','Aufstiege'), open:key => showProgress(get(key))},
      async paint(canvas,key) {
        const card = get(key);
        const {renderStatsCard} = await import('./recap-card.js');
        const label = title(card), change = comparison(card);
        await renderStatsCard(canvas,card,{label,change,time:duration(card.current.seconds)});
        return {filename:'gym-stats-' + key + '.png', label:[label,count(card.current.workouts,'workout'),
          count(card.streak,'day') + (card.yearReview ? ' best streak' : ' streak'),count(card.current.sets,'set'),
          card.rank ? card.rank.name + ' · ' + card.rank.lp + ' LP' : 'Unranked',card.progress ? promotionLabel(card.progress.promotions.length) : '',change].filter(Boolean).join(' · ')};
      },
    });
  }
  if (shareOnly) return share();
  let stop;
  return openSheet({
    title:tr('Training recap','Trainingsrückblick'), className:'calendar-story', navigation:'close',
    body:html`${periods.length > 1 ? html`<div class="recap-styles" role="group" aria-label="Period">
      ${periods.map(([key,label])=>html`<button type="button" data-story-period="${key===year ? 'year' : key.endsWith('-journey') ? 'journey' : 'month'}" data-period="${key}">${label}</button>`)}
    </div>` : html`<b>${year}</b>`}
    <div class="story-rail" aria-hidden="true"></div>
    <div class="story-stage" aria-live="polite" aria-atomic="true"></div>`,
    actions:[{label:icons.back,tone:'soft'}, {label:html`${icons.share}<span data-share-label>${tr('Share stats','Teilen')}</span>`,tone:'soft'},
      {label:tr('Next','Weiter'),tone:'primary'}],
    onMount(sheet,close) {
      stop = listen('gym:account',()=>{ if (owner !== account.user?.id) close(); });
      const stage = sheet.querySelector('.story-stage');
      const [prev,send,next] = sheet.querySelectorAll('[data-sheet-action]');
      const steps = () => [report.journey ? journey : activity,...(report.milestones?.length > 1 ? [milestones] : []),
        rhythm,...(report.topLifts.length ? [favorites] : []),progress];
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
        stage.querySelectorAll('[data-count-width]').forEach((bar,i)=>{
          bar.style.width = bar.dataset.countWidth + '%';
          if (!reducedMotion()) playMotion(bar,[{transform:'scaleX(0)'},{transform:'scaleX(1)'}],
            {duration:420,delay:Math.min(i*55,400),fill:'backwards',easing:'ease-out'});
        });
        if (step === 0) render(sheet.querySelector('.story-rail'),html`${slides.map(()=>html`<span></span>`)}`);
        sheet.querySelectorAll('[data-story-period]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.period === report.period)));
        sheet.querySelectorAll('.story-rail span').forEach((el,i)=>el.classList.toggle('filled',i<=step));
        prev.disabled = step === 0;
        send.querySelector('[data-share-label]').textContent = report.journey ? tr('Share ','Teilen ') + year : tr('Share stats','Teilen');
        next.textContent = step === slides.length-1 ? tr('Done','Fertig') : tr('Next','Weiter');
        if (!reducedMotion()) {
          playMotion(stage,[{opacity:.35,transform:'translateX('+direction*14+'px)'},{opacity:1,transform:'none'}],{duration:210,easing:'ease-out'});
          stage.querySelectorAll('.story-milestone,.story-journey h3 .icon,.story-months:not(.story-year) .trained,.story-year > div,.story-week span,.story-favorite .setup-art,.story-lift').forEach((el,i) => playMotion(el,
            [{transform:'scale(.4)',opacity:.2},{transform:'scale(1)',opacity:1}],
            {duration:230, delay:Math.min(i*23,350), fill:'backwards', easing:'ease-out'}));
        }
      };
      sheet.querySelectorAll('[data-story-period]').forEach(b=>b.onclick=()=>{report=get(b.dataset.period);show(0);});
      stage.addEventListener('click',event=>{
        if (event.target.closest('[data-story-ladder]') && owner === account.user?.id) showProgress(report);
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
