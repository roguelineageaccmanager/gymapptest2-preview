// A read-only view over one saved session. Nothing in this sheet is persisted.
import { html, reducedMotion, toast, fragment } from '../core/dom.js';
import { fmtClock, fmtShort } from '../core/dates.js';
import { playMotion } from '../core/router.js';
import { listen } from '../core/store.js';
import { account } from '../cloud/sync.js';
import { fromKg } from '../domain/load-values.js';
import { sessionKey } from '../domain/logs.js';
import { exerciseDisplayName } from '../domain/exercises.js';
import { attachmentLabel, gripLabel } from '../domain/attachments.js';
import { recordLoadLabel, workoutRecap } from '../domain/workout-recap.js';
import { currentStrengthStats, state } from '../state.js';
import { setupArtwork } from './exercise-guide.js';
import { figure } from './setup-focus.js';
import { icons } from './icons.js';
import { openSheet } from './sheet.js';
import { rankBadge, rankMeter, paintStrength } from './strength.js';

const count = (n, label) => n + ' ' + label + (n === 1 ? '' : 's');
const number = n => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
const dayLabel = date => fmtShort(date) + ' ' + date.slice(0,4);
const signed = (n, format = number) => (n > 0 ? '+' : n < 0 ? '−' : '') + format(Math.abs(n));
const artwork = ex => setupArtwork('exercise', ex.name, ex.attachment, { grip: ex.grip });

function totals(recap, unit) {
  const { previous, sets, reps, seconds, volume, duration } = recap;
  const mass = kg => number(fromKg(kg, unit));
  const stats = [
    ['sets', 'Sets', number],
    reps && ['reps', 'Reps', number],
    seconds && ['seconds', 'Timed work', fmtClock],
    volume && ['volume', 'Volume · ' + unit, mass],
  ].filter(Boolean);
  if (!sets) return html`<p class="recap-note">No completed working sets. Warm-ups and unfinished rounds are saved in your log.</p>`;
  const rows = [...stats];
  if (duration && previous?.duration) rows.push(['duration', 'Duration', fmtClock]);
  // Show the most useful comparison without making the whole table permanent.
  const difference = previous && (volume && previous.volume ? signed(volume - previous.volume, mass) + ' ' + unit
    : reps ? signed(reps - previous.reps) + (Math.abs(reps - previous.reps) === 1 ? ' rep' : ' reps')
    : signed(seconds - previous.seconds,fmtClock) + ' timed');
  return html`<dl class="recap-totals">${stats.map(([key, label, format]) => html`
    <div><dt>${label}</dt><dd>${format(recap[key])}</dd></div>`)}</dl>
    ${previous ? html`<details class="recap-compare"><summary>${icons.trend} <span>${difference} vs ${dayLabel(previous.date)}</span> ${icons.chevron}</summary>
      <table aria-label="Previous equivalent workout">
        <thead><tr><th>Metric</th><th>Previous</th><th>Now</th><th>Change</th></tr></thead>
        <tbody>${rows.map(([key,label,format]) => html`<tr>
          <th scope="row">${label}</th><td>${format(previous[key])}</td><td>${format(recap[key])}</td>
          <td>${signed(recap[key] - previous[key], format)}</td></tr>`)}</tbody>
      </table>
    </details>` : ''}`;
}

function setup(ex) {
  return [ex.attachment && ex.attachment !== 'none' && attachmentLabel(ex), gripLabel(ex), ex.straps && 'Straps']
    .filter(Boolean).join(' · ');
}

function recordRow(record, unit) {
  const { exercise, metric, weight, previous, value } = record;
  const mass = kg => number(fromKg(kg,unit)) + ' ' + unit;
  const format = metric === 'weight' ? mass : metric === 'seconds' ? fmtClock : n => count(n,'rep');
  const label = metric === 'weight' ? 'Heaviest' : metric === 'seconds' ? 'Longest' : 'Most reps';
  const loadType = weight ? recordLoadLabel(record) : '';
  const context = [label + (metric !== 'weight' && weight ? ' at ' + mass(weight) : ''), loadType, setup(exercise)].filter(Boolean);
  return html`<li class="recap-result">${artwork(exercise)}
    <div><b>${exerciseDisplayName(record.name)}</b><small>${context.join(' · ')}</small></div>
    <div><strong>${format(value)}</strong><small>was ${format(previous)}</small></div>
  </li>`;
}

function progression({ overall, lifts }) {
  const { before, after, delta } = overall;
  const promotion = delta > 0 && before.name !== after.name;
  const heading = !before ? 'First strength rank' : promotion ? 'Rank up from ' + before.name
    : before.name !== after?.name ? 'From ' + before.name : 'Strength rank';
  return html`${after ? html`<section class="recap-rank" aria-label="Strength rank" data-rank-color="${after.color}">
    <div class="recap-emblem">${rankBadge(after,'large')}${promotion ? html`<span class="recap-sparks" aria-hidden="true">${icons.sparkle}${icons.sparkle}${icons.sparkle}</span>` : ''}</div>
    <div><p class="eyebrow">${heading}</p>
      <div class="recap-rank-line"><b>${after.name}</b><span>${after.lp} LP</span>${delta ? html`<strong>${signed(delta)} LP</strong>` : ''}</div>
      ${rankMeter(after)}
      ${after.next ? '' : html`<small>Highest tier reached</small>`}
    </div>
  </section>` : ''}
  ${lifts.length ? html`<details class="recap-lifts"><summary>${icons.bolt} Lift ranks <span>${lifts.length}</span>${icons.chevron}</summary>
    <ul>${lifts.map(lift => html`<li class="recap-result">
      ${rankBadge(lift.after)}
      <div><b>${exerciseDisplayName(lift.name)}</b><small>${[setup(lift.exercise), lift.before ? 'From ' + lift.before.name + ' · ' + lift.before.lp + ' LP' : 'First rank'].filter(Boolean).join(' · ')}</small></div>
      <div><strong>${lift.after.name}</strong><small>${lift.after.lp} LP${lift.delta != null ? ' (' + signed(lift.delta) + ')' : ''}</small></div>
    </li>`)}</ul>
  </details>` : ''}`;
}

function musclePanel(muscles) {
  const focus = { main: muscles.map(m => m.id), assist: [] };
  return html`<section class="recap-muscles">
    <h3>Muscles trained</h3>
    <div class="focus-map" aria-hidden="true">${figure('front',focus)}${figure('back',focus)}</div>
    <ul aria-label="Primary muscle groups">${muscles.map(m => html`<li><b>${m.name}</b> ${count(m.sets,'set')}</li>`)}</ul>
  </section>`;
}

function recapContent(recap, quick) {
  const { highlights, date, day, duration, exercises, records, muscles } = recap;
  const unit = state.settings.weightUnit === 'lb' ? 'lb' : 'kg';
  const meta = [dayLabel(date), duration && fmtClock(duration), exercises && count(exercises,'exercise')].filter(Boolean);
  return html`<div class="recap-intro"><div><h3>${day}</h3><p>${meta.join(' · ')}</p></div>
      ${highlights.length ? artwork(highlights[0]) : ''}
    </div>
    ${totals(recap, unit)}
    ${quick ? html`<button type="button" class="btn btn-soft btn-block" data-recap-routine>${icons.plus} Save as routine</button>` : ''}
    ${recap.sets ? progression(recap) : ''}
    ${records.length ? html`<section class="recap-records">
      <h3>${icons.star} Personal records <span>${records.length}</span></h3>
      <ul>${records.map(record => recordRow(record,unit))}</ul>
    </section>` : ''}
    ${muscles.length ? musclePanel(muscles) : ''}`;
}

function animateRecap(sheet, { overall }) {
  paintStrength(sheet);
  if (reducedMotion() || !sheet.animate) return;
  const badge = sheet.querySelector('.recap-rank .rank-emblem');
  const fill = sheet.querySelector('.rank-progress span');
  if (badge && fill) {
    const start = overall.before?.name === overall.after.name ? overall.before.progress : 0;
    playMotion(badge, [{ transform:'scale(.86)', opacity:.45 }, { transform:'scale(1.05)', offset:.65 }, { transform:'none', opacity:1 }],
      { duration:420, easing:'ease-out' });
    playMotion(fill, [{ width:start + '%' }, { width:overall.after.progress + '%' }],
      { delay:90, duration:490, easing:'ease-out', fill:'backwards' });
    if (document.documentElement.hasAttribute('data-star-background')) {
      sheet.querySelectorAll('.recap-sparks .icon').forEach((spark,i) => {
        const [x,y] = [[-26,-25],[26,-20],[-23,22]][i];
        playMotion(spark, [
          { opacity:0, transform:`translate(${x * .75}px,${y * .75}px) scale(.3)` },
          { opacity:1, offset:.35 },
          { opacity:0, transform:`translate(${x * 1.4}px,${y * 1.4}px) scale(1.1)` },
        ], { delay:180 + i * 70, duration:480, easing:'ease-out' });
      });
    }
  }
  [...sheet.querySelectorAll('.recap-records li')].slice(0,3).forEach((row,i) =>
    playMotion(row, [{ opacity:.3, transform:'translateY(6px)' }, { opacity:1, transform:'none' }],
      { delay:80 + i * 55, duration:230, easing:'ease-out', fill:'backwards' }));
}

export async function openWorkoutRecap(date, key, { saved = false, saveRoutine } = {}) {
  const session = state.logs[date]?.find(log => sessionKey(date,log) === key);
  if (!session) { toast('This workout is no longer in your log.'); return; }
  try {
    const recap = workoutRecap(state, date, session, currentStrengthStats);
    const result = await openSheet({
      title: saved ? html`${icons.check} Workout saved` : 'Workout recap',
      className:'workout-recap', navigation:'close',
      body:recapContent(recap, !!saveRoutine),
      actions:[
        ...(recap.sets ? [{ label:html`${icons.share} Share card`, tone:'primary', onClick:() => openCards(recap) }] : []),
        { label:'Done', tone:recap.sets ? 'soft' : 'primary' },
      ],
      onMount(sheet,close) {
        if (recap.sets) sheet.querySelector('[data-sheet-action="0"]').setAttribute('data-recap-share','');
        sheet.querySelector('[data-recap-routine]')?.addEventListener('click', () => close('routine'));
        animateRecap(sheet,recap);
      },
    });
    if (result === 'routine') saveRoutine();
  } catch {
    // Recap failure must never send a user back through the save step.
    toast(saved ? 'Workout saved. Recap unavailable.' : 'Recap unavailable.', saveRoutine
      ? { action: { label:'Save as routine', shortcut:false, onClick:saveRoutine } } : {});
  }
}

function openCards(recap) {
  return openRecapImages({
    title:'Share workout', initial:'summary',
    styles:[['summary',html`${icons.list} Summary`],['performance',html`${icons.bolt} Performance`]],
    async paint(canvas,style) {
      const {renderRecapCard} = await import('./recap-card.js');
      await renderRecapCard(canvas,recap,style);
      return {filename:'workout-' + recap.date + '-' + style + '.png',
        label:recap.day + ' · ' + style + ' · ' + count(recap.sets,'set')};
    },
  });
}

export function openRecapImages({title, initial, styles, paint, headerAction, className = '', groupLabel = 'Card style', fullScreen = false}) {
  const owner = account.user?.id;
  let stop;
  return openSheet({
    title, navigation:'back', className:'recap-share ' + className, fullScreen,
    body:html`${styles.length > 1 ? html`<div class="recap-styles" role="group" aria-label="${groupLabel}">
      ${styles.map(([key,label]) => html`<button type="button" data-card-style="${key}">${label}</button>`)}
    </div>` : ''}
    <div class="recap-preview"><span role="status">Creating card…</span></div>`,
    actions:[{ label:html`${icons.download} Save PNG`, tone:'primary' },
      { label:html`${icons.share} Share`, tone:'soft' }],
    onMount(sheet,close) {
      stop = listen('gym:account', () => { if (account.user?.id !== owner) close(); });
      const [download,share] = sheet.querySelectorAll('[data-sheet-action]');
      const preview = sheet.querySelector('.recap-preview');
      const status = sheet.querySelector('.form-status');
      const choices = sheet.querySelectorAll('[data-card-style]');
      let action;
      if (headerAction) {
        action = fragment(html`<button type="button" class="link-btn" aria-haspopup="dialog"></button>`).firstElementChild;
        sheet.querySelector('.sheet-head').append(action);
        action.onclick = () => {
          if (account.user?.id === owner) headerAction.open(sheet.querySelector('[data-card-style][aria-pressed=true]')?.dataset.cardStyle || initial);
        };
      }
      download.setAttribute('data-recap-download','');
      let version = 0, file;
      // Prepare the file ahead of the tap so native Share keeps user activation.
      async function select(style) {
        const request = ++version;
        if (action) action.textContent = headerAction.label(style);
        download.disabled = share.disabled = true;
        share.hidden = !navigator.canShare || !navigator.share;
        file = null;
        status.textContent = '';
        preview.setAttribute('aria-busy','true');
        choices.forEach(b => b.setAttribute('aria-pressed',String(style === b.dataset.cardStyle)));
        try {
          const canvas = document.createElement('canvas');
          const {filename,label} = await paint(canvas,style);
          if (request !== version || !sheet.isConnected || account.user?.id !== owner) return;
          const png = await new Promise(resolve => canvas.toBlob(resolve,'image/png'));
          if (request !== version || !sheet.isConnected || account.user?.id !== owner) return;
          if (!png) throw new Error('Empty image');
          file = new File([png], filename, { type:'image/png' });
          canvas.setAttribute('role','img');
          canvas.setAttribute('aria-label',label + ' · 1080 × 1920 PNG');
          preview.replaceChildren(canvas);
          preview.removeAttribute('aria-busy');
          download.disabled = false;
          if (!share.hidden) {
            try { share.hidden = !navigator.canShare({files:[file]}); } catch { share.hidden = true; }
            share.disabled = share.hidden;
          }
          if (!reducedMotion() && canvas.animate) playMotion(canvas,[{ opacity:.6 },{ opacity:1 }],{ duration:180 });
        } catch {
          if (request !== version) return;
          preview.removeAttribute('aria-busy');
          preview.replaceChildren();
          status.textContent = 'Couldn’t create the image. Reopen this preview to try again.';
        }
      }
      choices.forEach(b => { b.onclick = () => select(b.dataset.cardStyle); });
      download.onclick = () => {
        if (!file || account.user?.id !== owner) return;
        const link = document.createElement('a');
        link.href = URL.createObjectURL(file);
        link.download = file.name;
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      };
      share.onclick = async () => {
        if (!file || account.user?.id !== owner) return;
        try { await navigator.share({files:[file]}); }
        catch (error) {
          if (error.name !== 'AbortError') status.textContent = 'Sharing is unavailable. Use Save PNG to keep the image.';
        }
      };
      select(initial);
    },
  }).finally(() => stop?.());
}
