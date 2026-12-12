import { formChoice } from './choice.js';
import { bodyWeightOn, needsLoggingSides, bodyLoadMode, cleanBodyWeight, effectiveLoadKg } from '../domain/exercise-logging.js';
import {baseLift,liftTimeline,setupText} from '../domain/set-setup.js';
import {attachmentLabel} from '../domain/attachments.js';
import { bodyRegions } from '../domain/body-regions.js';
import { html, render, toast } from '../core/dom.js';
import { fmtShort, ymd } from '../core/dates.js';
import { refresh } from '../core/router.js';
import { listen } from '../core/store.js';
import { cleanHiddenStatsExercises } from '../domain/settings.js';
import { exerciseDisplayName, exerciseId } from '../domain/exercises.js';
import { state, saveSettings } from '../state.js';
import { account } from '../cloud/sync.js';
import { MAX_CALCULATOR_LOAD, MAX_STRENGTH_REPS, RANKS, calculatorSet, movement, rankSetupKey } from '../domain/ranks.js';
import { isTimedCardioExercise } from '../domain/measurement.js';
import { chooseLibraryExercise, libraryMatches } from './exercise-picker.js';
import { rankModelEntry } from '../domain/rank-models.js';
import { BODY_GEOMETRY, BACK_ANCHORS } from './body-geometry.js';
import { openSheet } from './sheet.js';
import { lineChart } from './graph.js';
import { icons } from './icons.js';
import { rankUps } from '../domain/stats-insights.js';

let rankObserver;
const observedRanks = new Set();
const rankMotionTargets = '.strength-hero, .rank-ladder .current, .rank-emblem.large:not([data-rank-mark="unranked"])';
export function paintStrength(root, { animate = true } = {}) {
  if (animate && typeof IntersectionObserver !== 'undefined') {
    rankObserver ||= new IntersectionObserver(entries=>entries.forEach(entry=>entry.target.classList.toggle('rank-in-view',entry.isIntersecting)));
    for (const node of observedRanks) if (!node.isConnected) { rankObserver.unobserve(node); observedRanks.delete(node); }
    root?.querySelectorAll(rankMotionTargets).forEach(node=>{ if (!observedRanks.has(node)) { observedRanks.add(node); rankObserver.observe(node); } });
  } else if (animate) root?.querySelectorAll(rankMotionTargets).forEach(node=>node.classList.add('rank-in-view'));
  root?.querySelectorAll('[data-rank-color]').forEach(node => node.style.setProperty('--rank-color', node.dataset.rankColor));
  root?.querySelectorAll('[data-muscle-color]').forEach(node => node.style.setProperty('--muscle-color', node.dataset.muscleColor));
  root?.querySelectorAll('[data-rank-width]').forEach(node => { node.style.width = Math.max(0, Math.min(100, Number(node.dataset.rankWidth) || 0)) + '%'; });
}

const ladderName = rank => rank.index < 7 ? rank.name + ' 4 → 1' : rank.name;
const ladderPoints = rank => rank.index < 7 ? '100 LP / division' : rank.index === 7 ? '0–99 LP' : rank.index === 8 ? '100–199 LP' : '200+ LP';

const color = rank => rank?.color || 'var(--muted)';
// Original emblems: metal bars, chevrons, gems and crowns.
const RANK_MARKS = [
  'M24 19h16v6h-5v20h5v6H24v-6h5V25h-5Z',
  'm17 25 15 10 15-10v9L32 45 17 34Zm0-12 15 10 15-10v7L32 30 17 20Z',
  'm15 17 17 9 17-9v8L32 35l-17-10Zm0 18 17 10 17-10v8L32 53 15 43Z',
  'm15 24 10 7 7-15 7 15 10-7-4 23H19Zm7 27h20v5H22Z',
  'm32 13 13 20-13 23-13-23Zm0 10-6 10 6 12 6-12ZM9 26l9 5-3 14-6-6Zm46 0-9 5 3 14 6-6Z',
  'm23 15 18 0 12 18-12 21H23L11 33Zm3 7-7 11 7 14h12l7-14-7-11Zm6 3 6 9-6 10-6-10Z',
  'm20 17 24 0 11 15-23 25L9 32Zm3 6-6 7h10l5-7Zm14 0 5 7h7l-6-7ZM18 35l10 11-4-11Zm12 0 2 13 2-13Zm10 0-4 11 10-11Z',
  'm11 25 13 6 8-17 8 17 13-6-7 25H18Zm12 30h18v5H23Zm9-24 6 9-6 9-6-9Z',
  'm11 19 11 11 10-18 10 18 11-11-6 32H17Zm11 37h20v5H22Zm10-25 6 9-6 9-6-9Z',
  'm12 26 10 8 10-20 10 20 10-8-6 26H18Zm10 31h20v5H22Zm10-21 5 8-5 8-5-8Z',
];

export function rankBadge(rank, size = '') {
  const stage = rank?.division ? 5 - rank.division : 0;
  const evolution = ['', '', 'M12 48l8 6v5l-8-6Zm40 0-8 6v5l8-6Z', 'M7 43l12 9v6L7 49Zm50 0-12 9v6l12-9ZM17 57l9 5v4l-9-5Zm30 0-9 5v4l9-5Z', 'M2 38l16 12v7L2 45Zm60 0L46 50v7l16-12ZM12 55l13 8v5l-13-8Zm40 0-13 8v5l13-8ZM24 4l8-4 8 4-8 7Z'][stage];
  return html`<span class="rank-emblem ${size}" data-rank-division="${rank?.division || 'none'}" data-rank-color="${color(rank)}" data-rank-mark="${rank?.index ?? 'unranked'}" aria-hidden="true"><svg viewBox="0 0 64 72"><path class="emblem-wing" d="M2 19 17 23 17 45 6 38ZM62 19 47 23 47 45 58 38Z"/><path class="emblem-edge" d="m32 2 24 14v32L32 68 8 48V16Z"/><path class="emblem-face" d="m32 10 17 10v24L32 59 15 44V20Z"/><path class="emblem-shine" d="m32 10 17 10-17 39Z"/><path class="emblem-mark" fill-rule="evenodd" d="${RANK_MARKS[rank?.index] || 'M25 23q7-8 14 0 5 7-4 12v5h-6v-8q9-5 4-8-4-2-5 3ZM29 45h6v6h-6Z'}"/>${evolution ? html`<path class="emblem-evolution" d="${evolution}"/>` : ''}${stage ? html`<g class="emblem-division">${Array.from({length:stage},(_,i)=>html`<path d="M${32 - (stage-1)*4 + i*8} 59l3 3-3 3-3-3Z"/>`)}</g>` : ''}</svg></span>`;
}
export function rankMeter(rank) {
  return html`<div class="rank-progress" role="progressbar" aria-label="Progress to ${rank.next?.name || 'maximum rank'}" aria-valuenow="${rank.progress}" aria-valuemin="0" aria-valuemax="100"><span data-rank-width="${rank.progress}" data-rank-color="${color(rank)}"></span></div>`;
}
function rankHero(stats) {
  const rank = stats.overall;
  return html`<section class="strength-hero" data-rank-color="${color(rank)}">
    ${rankBadge(rank, 'large')}<div class="strength-hero-main">
      <p class="eyebrow">Your strength rank</p>
      <div class="rank-hero-heading">
        <h2>${rank?.name || 'Unranked'}</h2>
        ${rank ? html`<span class="rank-hero-lp"><strong>${rank.lp}</strong> <small>LP</small></span>` : ''}
      </div>
      ${rank ? rankMeter(rank) : html`<p>Complete a working set to get a strength rank.</p>`}
    </div>
    <button type="button" class="rank-help" data-rank-info aria-label="Rank ladder" aria-haspopup="dialog">?</button>
    </section>`;
}
const bodyGroups = { chest: 'chest', biceps: 'biceps', brachialis: 'biceps', triceps: 'triceps', forearm: 'forearms', brachioradialis: 'forearms', 'front-deltoids': 'shoulders', 'back-deltoids': 'shoulders', trapezius: 'traps', 'mid-back': 'midback', 'upper-back': 'lats', lats: 'lats', 'lower-back': 'lowerback', abs: 'abs', obliques: 'abs', adductor: 'adductors', abductors: 'hips', gluteal: 'hips', hamstring: 'hamstrings', quadriceps: 'quads', calves: 'calves', 'left-soleus': 'calves', 'right-soleus': 'calves' };
// Original neutral silhouette joins the licensed muscle regions into one complete body.
const halfBody = 'M500 0C445 0 401 26 400 96L415 184Q425 223 449 241L421 301Q398 329 360 345L275 358Q215 364 196 410L187 485Q176 534 155 568L130 664 100 720Q58 766 43 838L0 995Q-7 1018-20 1035L-49 1087Q-54 1096-47 1100Q-40 1104-35 1095L-16 1064-35 1114Q-39 1125-31 1128Q-23 1131-19 1121L3 1076-12 1134Q-14 1144-6 1146Q2 1148 5 1138L22 1085 16 1130Q15 1140 23 1141Q31 1141 33 1132L44 1083Q48 1069 54 1061L69 1085Q75 1093 82 1088Q88 1083 82 1075L69 1045Q72 1037 77 1030L126 949Q177 886 211 803L237 708 293 585 314 683 336 783 333 886 299 950Q272 1001 257 1109L247 1275 257 1410 266 1506Q241 1571 211 1668L217 1851 204 1946 165 2004Q140 2031 167 2043L241 2048Q290 2046 293 2018L282 1954 316 1842Q362 1758 369 1660L369 1570 410 1410 455 1264 482 1130Q492 1100 500 1100Z';
function roundedMuscle(points) {
  const numbers = points.trim().split(/\s+/).map(Number), vertices = [];
  for (let i = 0; i < numbers.length; i += 2) vertices.push([numbers[i], numbers[i + 1]]);
  const near = (a, b) => { const distance = Math.hypot(b[0] - a[0], b[1] - a[1]); const t = Math.min(.18, 13 / (distance || 1)); return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t].map(x => x.toFixed(1)).join(' '); };
  return vertices.map((point, i) => `${i ? 'L' : 'M'}${near(point, vertices[(i + vertices.length - 1) % vertices.length])}Q${point.join(' ')} ${near(point, vertices[(i + 1) % vertices.length])}`).join(' ') + 'Z';
}
// Fit the posterior mesh to the same head, joints and feet as the original front.
function alignedBack(points) {
  return points.trim().split(/\s+/).map(Number).map((value,i)=>{
    if (!(i%2)) return value;
    const end=BACK_ANCHORS.findIndex(anchor=>anchor[0]>=value), hi=BACK_ANCHORS[Math.max(1,end)],lo=BACK_ANCHORS[Math.max(1,end)-1];
    return lo[1]+(value-lo[0])*(hi[1]-lo[1])/(hi[0]-lo[0]);
  }).join(' ');
}
const meshPaths = new Map();
function musclePaths(side, part) {
  if (!meshPaths.has(part)) {
    meshPaths.set(part, part.points.map(points => html`<path d="${roundedMuscle(side === 'back' ? alignedBack(points) : points)}"/>`));
  }
  return meshPaths.get(part);
}
function bodyFigure(side, stats, scope = 'original-body') {
  const glassId = scope + '-' + side + '-glass';
  return html`<figure><svg class="rank-body" viewBox="-65 -15 1130 2090" role="group" aria-label="${side === 'front' ? 'Front' : 'Back'} muscle ranks"><defs><clipPath id="${scope}-${side}"><path d="${halfBody}"/><path d="${halfBody}" transform="translate(1000 0) scale(-1 1)"/></clipPath><linearGradient id="${glassId}" x2="1" y2="1"><stop offset="0" stop-color="currentColor" stop-opacity=".35"/><stop offset=".23" stop-color="currentColor" stop-opacity=".06"/><stop offset=".36" stop-color="currentColor" stop-opacity=".22"/><stop offset=".58" stop-color="currentColor" stop-opacity="0"/></linearGradient></defs><g class="body-outline"><path d="${halfBody}"/><path d="${halfBody}" transform="translate(1000 0) scale(-1 1)"/></g><g clip-path="url(#${scope}-${side})"><rect class="body-glass-reflection" x="-65" width="1130" height="2060" fill="url(#${glassId})" aria-hidden="true"/>${BODY_GEOMETRY[side].filter(part => part.muscle !== 'head').map(part => {
    const id = bodyGroups[part.muscle], muscle = stats.muscles.find(muscle => muscle.id === id);
    const label = ({'back-deltoids':'Rear delt',brachialis:'Brachialis (Biceps)',adductor:'Adductors',brachioradialis:'Brachioradialis (Forearms)'})[part.muscle] || muscle?.name || part.muscle;
    return html`<g class="body-muscle ${id ? 'interactive' : 'body-neutral'} ${muscle?.rank ? '' : 'unranked'}" data-region="${part.muscle}" data-muscle-color="${color(muscle?.rank)}"${id ? html` data-muscle="${id}" role="button" tabindex="0" aria-label="${label}: ${muscle.rank?.name || 'Unranked'}"` : ''}><title>${label}${muscle ? ': ' + (muscle.rank?.name || 'Unranked') : ''}</title>${musclePaths(side, part)}</g>`;
  })}</g></svg><figcaption>${side === 'front' ? 'FRONT' : 'BACK'}</figcaption></figure>`;
}
// strengthStats retains a local estimate alongside a confirmed score only when it is higher.
const liftDisplayRank = lift => lift.estimatedRank || lift.rank || lift.trainingRank;
const lpLabel = (rank, {training, estimated}) => rank.lp + (training ? ' Training LP' : estimated ? ' Est. LP' : ' LP');
const liftRankType = lift => ({ training: !!lift.trainingRank, estimated: !!lift.estimatedRank });
const workingRounds = lift => lift.sets - (lift.pairedSets || 0) - (lift.unpairedSets || 0);
const countLabel = (count, label) => count + ' ' + label + (count === 1 ? '' : 's');
function strongestSetups(lifts) {
  const best=new Map();
  for(const lift of lifts){
    const key=exerciseId(baseLift(lift.name));
    if(!best.has(key) || (liftDisplayRank(lift)?.score??-1)>(liftDisplayRank(best.get(key))?.score??-1))best.set(key,lift);
  }
  return [...best.values()];
}
function exerciseRow(lift) {
  const rank = liftDisplayRank(lift);
  const best = lift.estimatedBestSet || lift.bestSet;
  const side = best?.singleSide ? 'One side' : best?.paired ? 'Left/right pair' : '';
  const count = countLabel(workingRounds(lift), 'working set');
  const summary = bodyLoadMode(lift.name)==='assisted' ? count : best ? `${best.w} ${side ? 'kg/side' : 'kg'} × ${best.r} · ${side || fmtShort(best.date)}`
    : lift.timedSets ? `${lift.bestSeconds} s best · ${count}` : lift.sets ? count : 'Ready to train';
  return html`<button type="button" class="rank-exercise" data-key="${rankSetupKey(lift)}" data-strength-key="${rankSetupKey(lift)}" data-strength-lift="${lift.name}" data-strength-setup="${lift.attachment||''}" data-rank-color="${color(rank)}">${rankBadge(rank, 'mini')}<span class="rank-exercise-name"><b>${exerciseDisplayName(lift.name)}${lift.unilateral && needsLoggingSides(lift.name) ? ' · L/R' : ''}${lift.attachment?' · '+attachmentLabel(lift):''}</b><small>${summary}</small></span><span class="rank-exercise-result"><b>${rank?.name || 'History only'}</b><small>${rank ? lpLabel(rank, liftRankType(lift)) : 'View history'}</small></span>${icons.chevron}</button>`;
}
export function bodygraphPanel(stats, {groupSetups=true, regions=bodyRegions(stats)} = {}) {
  stats = { ...stats, muscles: regions };
  const rankedMuscles = [...stats.muscles].sort((a, b) => (b.rank?.score ?? -1) - (a.rank?.score ?? -1));
  const body = muscle => html`<div class="muscle-rank-body">${muscle.rank ? html`${rankMeter(muscle.rank)}<div class="rank-next"><span>${lpLabel(muscle.rank, muscle)}</span><span>${muscle.rank.next?.name || 'Maximum rank'}</span></div>` : ''}${muscle.exercises.length ? (groupSetups ? strongestSetups(muscle.exercises) : muscle.exercises).map(exerciseRow) : html`<p class="muted small">No completed ${muscle.name.toLowerCase()} sets yet.</p>`}</div>`;
  const ranked = rankedMuscles.filter(muscle => muscle.rank), unranked = rankedMuscles.filter(muscle => !muscle.rank);
  // Unranked muscles fold into one line; each stays a card the bodygraph can open.
  const fold = unranked.length ? html`<details class="muscle-unranked-fold" data-unranked-fold data-key="muscle-unranked"><summary><span class="muscle-unranked-label">Unranked <small>${unranked.length}</small></span><span class="muscle-unranked-names">${unranked.map(muscle => muscle.name).join(', ')}</span>${icons.chevron}</summary><div class="muscle-unranked-list">${unranked.map(muscle => html`<details class="muscle-rank-card muscle-unranked-chip" data-key="muscle-${muscle.id}" data-rank-muscle="${muscle.id}" data-rank-color="${color(null)}"><summary><span class="muscle-rank-name"><b>${muscle.name}</b><strong class="sr-only">Unranked</strong></span></summary>${body(muscle)}</details>`)}</div></details>` : '';
  return html`<section class="bodygraph-panel" aria-label="Bodygraph"><div class="bodygraph-figures">${bodyFigure('front', stats)}${bodyFigure('back', stats)}</div></section>
    <header class="strength-section-head"><h2>Muscle rankings</h2><small>${ranked.length} / ${stats.muscles.length}</small></header>
    <div class="muscle-rankings">${ranked.map(muscle => html`<details class="muscle-rank-card " data-key="muscle-${muscle.id}" data-rank-muscle="${muscle.id}" data-rank-color="${color(muscle.rank)}"><summary>${rankBadge(muscle.rank)}<span class="muscle-rank-name"><b>${muscle.name}</b><strong>${muscle.rank.name}</strong></span><span class="muscle-rank-score">${lpLabel(muscle.rank, muscle)}</span>${icons.chevron}</summary>${body(muscle)}</details>`)}${fold}</div>`;
}
/** Opens a muscle's card (unfolding the unranked line if needed), scrolls to it and marks it briefly. */
export function revealMuscleCard(root, id, block = 'center') {
  const card = [...root.querySelectorAll('[data-rank-muscle]')].find(node => node.dataset.rankMuscle === id);
  if (!card) return null;
  const fold = card.closest('[data-unranked-fold]');
  if (fold) fold.open = true;
  card.open = true;
  card.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block });
  card.querySelector('summary').focus({ preventScroll: true });
  card.classList.remove('muscle-card-flash');
  void card.offsetWidth;
  card.classList.add('muscle-card-flash');
  return card;
}
const MIN_SCORE_WORKOUTS = 3;
const historyDate = date => fmtShort(date) + (date.slice(0, 4) === String(new Date().getFullYear()) ? '' : ' ' + date.slice(0, 4));
function scoreChart(stats, workouts) {
  if (workouts < MIN_SCORE_WORKOUTS) {
    const left = MIN_SCORE_WORKOUTS - workouts;
    return html`<div class="score-chart-wait" data-score-chart-wait><p>Your strength score chart appears after ${MIN_SCORE_WORKOUTS} workouts.</p><p class="muted small">It plots your overall score after each training day, so you can see it climb. ${countLabel(left, 'more workout')} to go.</p></div>`;
  }
  return stats.lifetimeHistory.length ? lineChart(stats.lifetimeHistory, { unit: 'score', label: 'Overall strength score over time', summaryInHeader: true }) : html`<p class="muted small">Complete ranked sets to start your strength history.</p>`;
}
// Latest score in the header like Body weight, with the change over the last 30 days.
function scoreHead(stats, workouts) {
  const list = stats.lifetimeHistory;
  if (workouts < MIN_SCORE_WORKOUTS || !list.length) return '';
  const latest = list.at(-1), since = new Date(latest.date); since.setDate(since.getDate() - 30);
  const cut = since.toISOString().slice(0, 10);
  const base = [...list].reverse().find(point => point.date <= cut) || list[0];
  const change = latest.w - base.w;
  return html`<div class="big-num"><span data-chart-value>${latest.w.toLocaleString()}</span><span class="chart-current-date" data-chart-date>${fmtShort(latest.date)}</span>${change && base !== latest ? html`<span class="delta${change > 0 ? ' up' : ''}">${change > 0 ? '+' : ''}${change} / 30 d</span>` : ''}</div>`;
}
const RANK_UPS_SHOWN = 6;
function rankUpHistory(stats, showAll) {
  const ups = rankUps(stats.history), shown = showAll ? ups : ups.slice(0, RANK_UPS_SHOWN);
  return html`<section class="card rank-up-history" data-rank-ups><header class="strength-section-head"><h2>Rank-ups</h2><small>${ups.length}</small></header>
    ${ups.length ? html`<ol class="rank-up-list">${shown.map(up => html`<li data-rank-color="${up.rank.color}">${rankBadge(up.rank, 'mini')}<span><b>${up.rank.name}</b><small>${up.first ? 'First rank' : 'Ranked up'}</small></span><time datetime="${up.date}">${historyDate(up.date)}</time></li>`)}</ol>
      ${ups.length > RANK_UPS_SHOWN ? html`<button type="button" class="link-btn" data-rank-ups-all aria-expanded="${showAll ? 'true' : 'false'}">${showAll ? 'Show fewer' : 'Show all ' + ups.length}</button>` : ''}`
      : html`<p class="muted small">Each time your overall rank rises, the day appears here.</p>`}
  </section>`;
}
export function yourRankPanel(stats, { workouts = Infinity, allRankUps = false } = {}) {
  const regions = bodyRegions(stats);
  const ranked = regions.filter(region => region.rank);
  const best = ranked.filter(region => region.confirmedRank)
    .reduce((top, region) => !top || region.confirmedRank.score > top.confirmedRank.score ? region : top, null);
  return html`<div class="rank-overview">${rankHero(stats)}</div>
    ${bodygraphPanel(stats, { regions })}
    <div class="tiles rank-coverage">
      <div class="tile"><b>${ranked.length}<small> / ${regions.length}</small></b><span>Ranked muscles</span></div>
      <div class="tile"><b>${stats.exercises.filter(liftDisplayRank).length}</b><span>Ranked exercises</span></div>
      <div class="tile"><b>${best?.name || "–"}</b><span>Strongest muscle</span></div>
    </div>
    <section class="card score-card"><header class="card-head"><h2>Strength score</h2>${scoreHead(stats, workouts)}</header>${scoreChart(stats, workouts)}</section>
    ${rankUpHistory(stats, allRankUps)}
    <button type="button" class="rank-calculator-launch card" data-open-calculator aria-haspopup="dialog">Rank calculator<span>Preview a lift ${icons.chevron}</span></button>`;
}
const liftSearch = new WeakMap();
export function exerciseRankingList(stats, query = '') {
  const search = query.trim().toLowerCase();
  if (search && !liftSearch.has(stats)) {
    liftSearch.set(stats, stats.exercises.map(lift => ({
      lift, name: [lift.name, exerciseDisplayName(lift.name), attachmentLabel(lift)].join(' ').toLowerCase(),
    })));
  }
  const lifts = search ? liftSearch.get(stats).filter(entry => entry.name.includes(search)).map(entry => entry.lift) : stats.exercises;
  return html`<div class="strength-lift-list">${lifts.length ? strongestSetups(lifts).map(exerciseRow) : html`<p class="empty-inline">${query ? 'No matching exercises.' : 'Your completed exercises appear here.'}</p>`}</div>`;
}
function setStatsExerciseHidden(name, hidden) {
  const list=cleanHiddenStatsExercises(state.settings.hiddenStatsExercises).filter(item=>exerciseId(item)!==exerciseId(name));
  if(hidden&&list.length>=200){toast('You can hide up to 200 exercises.');return false;}
  state.settings.hiddenStatsExercises=hidden?cleanHiddenStatsExercises([...list,name]):list;
  saveSettings();refresh('stats');return true;
}
export function showHiddenStatsExercises() {
  const owner=account.user?.id,list=cleanHiddenStatsExercises(state.settings.hiddenStatsExercises);let off;
  return openSheet({title:'Hidden exercises',body:html`<div class="hidden-stats-exercises">${list.map((name,index)=>html`<div class="row"><b class="grow">${name}</b><button type="button" class="btn btn-soft btn-sm" data-restore-stats="${index}" aria-label="Restore ${name}">Restore</button></div>`)}</div>`,actions:[{label:'Done',value:true}],onMount(sheet,close){
    off=listen('gym:account',()=>{if(owner!==account.user?.id)close();});
    sheet.addEventListener('click',event=>{const button=event.target.closest('[data-restore-stats]');if(!button||owner!==account.user?.id)return;setStatsExerciseHidden(list[Number(button.dataset.restoreStats)],false);close();toast('Restored to Stats.');});
  }}).finally(()=>off?.());
}

function unrankedReason(lift, onlyTimed) {
  if (!lift.active) return 'Add this exact setup to a routine assigned to your weekly plan to earn LP.';
  if (!lift.trainingDays) return 'Complete a working set with the setup in your split to start earning LP.';
  if (onlyTimed || !movement(lift.name, state.workouts).reference) return 'Training LP advances each day you complete a working set of this exercise.';
  if (movement(lift.name, state.workouts).unilateral) return 'For a strength score, complete both sides of the same working set pair with a load and reps.';
  return 'For a strength score, log a completed working set with a load and reps.';
}

function rankWorkout(lift, best, rank) {
  if (!best || !lift.rankSession?.length) return '';
  const perSide = best.singleSide || best.paired;
  return html`<section class="rank-workout" data-rank-color="${color(rank)}" aria-label="Workout used for rank">
    <h3 class="section-title">Workout used for rank · ${fmtShort(best.date)}</h3>
    <ol class="strength-history">${lift.rankSession.map(set => html`<li${set.round === best.round ? html` class="scoring-set"` : ''}>
      <span>Set ${set.round}${set.singleSide ? ' · ' + set.side + ' only' : set.paired ? ' · both sides' : ''}${set.round === best.round ? html`<small>Used for rank</small>` : ''}</span>
      <b>${set.w} ${rank.unit} × ${set.r}</b>
    </li>`)}</ol>
    ${rank.mode === 'load' && perSide ? html`<p class="muted small">Load used for LP is ${best.w} kg per side.</p>` : ''}
    ${best.paired ? html`<p class="muted small">Each pair uses its weaker side.</p>` : ''}
    <details class="rank-formula"><summary>Rank calculation</summary>
      <p>Reference target · ${rank.fixedReferenceKg} kg for everyone.</p>
      ${rank.standardBodyLoadKg ? html`<p>Added load plus ${rank.standardBodyLoadKg} kg standard body load.</p>` : ''}
      <p>Equivalent 1RM ÷ fixed reference load × 300 gives a score of <b>${rank.score}</b> after rounding down and applying the 999 cap.</p>
      <p>${rank.name} · ${rank.lp} LP. ${rank.source ? html`<a href="${rank.source}" target="_blank" rel="noopener noreferrer">Lifting-data reference</a>` : 'Estimated movement target.'}</p>
    </details>
  </section>`;
}

export function liftRankHeading(lift) {
  const rank = liftDisplayRank(lift);
  const estimate = lift.estimatedBestSet;
  return html`<div class="lift-rank-heading" data-rank-color="${color(rank)}">${rankBadge(rank, 'large')}<div><span class="eyebrow">${estimate ? 'ESTIMATED STRENGTH' : lift.rank ? 'STRENGTH RANK' : lift.trainingRank ? 'TRAINING RANK' : 'EXERCISE HISTORY'}</span><h3>${rank?.name || 'History only'}</h3>${rank ? html`<b>${lpLabel(rank, liftRankType(lift))}</b>` : ''}</div></div>
    ${rank ? rankMeter(rank) : ''}`;
}

function nextDivisionLoad(rank,best) {
  if(!rank?.next || !rank.fixedReferenceKg || !best?.r)return null;
  const threshold=rank.score+rank.lpToNext/(rank.score<700?4:1);
  const repFactor=best.r===1 ? 1 : 1+Math.min(12,best.r)/30;
  const equivalent=threshold*rank.fixedReferenceKg/300;
  return Math.max(0,Math.ceil((equivalent/repFactor/rank.multiplier-(rank.standardBodyLoadKg||0))*10)/10);
}

function timelinePanel(entries,filter) {
  const groups = new Map(), rows = [];
  let previous;
  for (const entry of entries) {
    const {date,key,row,setup,timed} = entry;
    const label=setupText(setup)+(timed?' · Seconds':'');
    const group=groups.get(key) || {label,unit:timed?'s':'kg',points:new Map(),best:null};
    const assisted=!timed && bodyLoadMode(entry.name)==='assisted';
    const value=assisted
      ? (cleanBodyWeight(entry.bodyWeightKg)==null || row.w==null || row.w==='' ? null : effectiveLoadKg(entry,row.w))
      : Number(timed?row.r:row.w);
    if(assisted)group.unit='kg effective';
    if(value!=null){
      if(!group.best || value>group.best.value || (value===group.best.value && +row.r>+group.best.row.r))group.best={...entry,value};
      group.points.set(date,Math.max(group.points.get(date)||0,value));
    }
    groups.set(key,group);
    if(!filter || key===filter){
      const changed=previous && previous.key!==key;
      rows.push(html`<li><div><button type="button" class="link-btn" data-log-day="${date}"><time datetime="${date}">${fmtShort(date)}</time></button> · ${entry.day}
        ${changed ? html`<p>${setupText(previous.setup)} → ${label}</p>` : ''}
        <p>${label}${row.setup?.side ? ' · '+row.setup.side : ''} · ${assisted ? row.w || (row.w===0?0:'—') : row.w || 0} kg${assisted?' assistance':''} × ${row.r}${timed?' s':''}</p>
        ${row.note ? html`<small>${row.note}</small>` : ''}</div></li>`);
    }
    previous=entry;
  }
  return html`${formChoice('Setup','setup',[['','All setups'],...[...groups].map(([key,g])=>[key,g.label])],filter,html` data-timeline-filter`)}
    ${[...groups].filter(([key])=>!filter||filter===key).map(([,g])=>html`<h3>${g.label}</h3>${g.best ? html`<p>Best · ${Math.round(g.best.value*100)/100} ${g.unit}${g.unit!=='s'?' × '+g.best.row.r:''} · ${fmtShort(g.best.date)}</p>` : ''}
      ${g.points.size>1 ? lineChart([...g.points].map(([date,w])=>({date,w})),{label:g.label,unit:g.unit}) : ''}`)}
    <ol class="strength-history">${rows.reverse()}</ol>`;
}

export async function openStrengthLift(lift, {shared=false,onOpen} = {}) {
  const owner=account.user?.id;let off;
  const onlyTimed = lift.timedSets > 0 && lift.timedSets === lift.sets;
  const cardio = isTimedCardioExercise(lift.name);
  const rank = liftDisplayRank(lift);
  const estimate = lift.estimatedBestSet;
  const best = estimate || lift.bestSet;
  const max = rank?.max ?? lift.max;
  const timeline=shared ? [] : liftTimeline(state.logs,lift.name);
  const localTimeline=timeline.length>0;
  const assisted=!shared && bodyLoadMode(lift.name)==='assisted';
  const nextLoad = nextDivisionLoad(rank,best);
  const result=await openSheet({ title: exerciseDisplayName(baseLift(lift.name))+(baseLift(lift.name)!=='Cable Curl' && lift.attachment?' · '+attachmentLabel(lift):''), className: shared ? 'strength-detail shared-rank-calculation' : 'strength-detail', onMount(sheet,close){onOpen?.(close);paintStrength(sheet);
    if(!shared)sheet.addEventListener('click',event=>{
      const date=event.target.closest('[data-log-day]')?.dataset.logDay;
      if(date && owner===account.user?.id)close({date});
    });
    sheet.addEventListener('change',event=>{
      if(event.target.matches('[data-timeline-filter]'))render(sheet.querySelector('[data-lift-timeline]'),timelinePanel(timeline,event.target.value));
    });
    off=listen('gym:account',()=>{if(owner!==account.user?.id)close();});}, body: html`
    ${liftRankHeading(lift)}
    ${!shared && nextLoad !== null ? html`<p>Next division at ${nextLoad} ${rank.unit} × ${best.r}</p>` : ''}
    ${estimate ? html`
      <p class="muted small">Only one side was logged for this set. Log the other side to confirm the pair.</p>
      <p class="muted small">${lift.rank ? `Last confirmed for your overall rank: ${lift.rank.name} · ${lift.rank.lp} LP.` : 'Confirmed scores count toward your overall rank.'}</p>` : lift.rank ? html`<p class="rank-next">${rank.next ? rank.lpToNext + ' LP to ' + rank.next.name : 'Highest tier reached'}</p>` : html`<p class="muted small">${unrankedReason(lift, onlyTimed)}</p>`}
    <div class="strength-metrics">${assisted ? '' : html`<div><b>${onlyTimed ? lift.bestSeconds : Math.round(max * 10) / 10 || '—'}<small>${onlyTimed ? ' s' : ' kg'}</small></b><span>${onlyTimed ? cardio ? 'Longest interval' : 'Longest hold' : 'Equivalent 1RM'}</span></div>${!(onlyTimed && cardio) ? html`<div><b>${onlyTimed ? lift.timedBestWeight : lift.best}<small> kg</small></b><span>${onlyTimed ? 'Added weight' : best?.paired || estimate?.singleSide ? 'All-time heaviest / side' : 'All-time heaviest'}</span></div>` : ''}`}<div><b>${workingRounds(lift)}</b><span>Working sets</span>${lift.unpairedSets ? html`<span>${countLabel(lift.unpairedSets, 'one-sided set')}</span>` : ''}</div></div>
    ${rankWorkout(lift, best, rank)}
    ${localTimeline ? html`<section data-lift-timeline><h3 class="section-title">Exercise log</h3>${timelinePanel(timeline,'')}</section>` : ''}
    ${lift.timedSets ? html`<h3 class="section-title">${cardio ? 'Cardio duration' : 'Hold duration'}</h3>${lineChart(lift.timedPoints.slice(-60), {unit:'s',label:lift.name+' duration'})}<ol class="strength-history">${lift.timedPoints.slice(-12).reverse().map(point=>html`<li><time datetime="${point.date}">${fmtShort(point.date)}</time><b>${point.w} s</b></li>`)}</ol>` : ''}
    ${lift.points.length ? lineChart(lift.points.slice(-60), { label: lift.name + ' equivalent 1RM' }) : ''}
    ${onlyTimed ? '' : html`<h3 class="section-title">Recent rep sessions</h3><ol class="strength-history">${lift.points.slice(-12).reverse().map(point => html`<li><time datetime="${point.date}">${fmtShort(point.date)}</time><b>${point.w} kg <small>${point.singleSide ? 'one-side estimate' : 'e1RM'}</small></b></li>`)}</ol>`}`,
    actions: [...(shared ? [] : [{label:'Remove from Stats',value:'hide',tone:'ghost'}]),{ label: 'Done', value: true, tone:'primary' }],
  }).finally(()=>off?.());
  if(result?.date && owner===account.user?.id)return result.date;
  if(result==='hide' && owner===account.user?.id&&setStatsExerciseHidden(lift.name,true)){toast('Removed from Stats.',{placement:'top',action:{label:'Undo',onClick:()=>{if(owner===account.user?.id)setStatsExerciseHidden(lift.name,false);}}});}
}
export function showRankInfo(overall) {
  return openSheet({
    title:'Rank ladder', onMount:paintStrength,
    body:html`<div class="rank-ladder">${RANKS.map(rank => {
      const current = overall?.id === rank.id ? overall : null;
      return html`<div data-rank-color="${color(rank)}"${current ? html` class="current" aria-current="true"` : ''}>
        ${rankBadge(current || rank)}
        <b>${ladderName(rank)}${current ? html`<small>You · ${current.name} · ${current.lp} LP</small>` : ''}</b>
        <span>${ladderPoints(rank)}</span>
      </div>`;
    })}</div><p class="muted small">100 LP per division. Working sets only. Paired sides use the weaker side. Exercise LP uses the best working set from your latest scored session. Overall rank averages the best confirmed score from each ranked muscle group. The bodygraph shows more regions because it splits Back and separates Adductors from Glutes.</p>`,
    actions:[{label:'Done',value:true}],
  });
}
export function openRankCalculator() {
  const owner = account.user?.id;
  let stopWatchingAccount;
  return openSheet({
    title: 'Rank calculator',
    className: 'rank-calculator',
    body: html`<label for="rankMovementName">Exercise</label><input type="hidden" name="exercise" value="Barbell Bench Press"><button type="button" id="rankMovementName" class="rank-movement-picker input" data-pick-rank-exercise><span>${exerciseDisplayName('Barbell Bench Press')}</span>${icons.chevron}</button><div class="rank-calculator-fields"><label><span data-rank-weight-label>Weight</span> <span data-rank-unit>kg total</span><input class="input" type="number" name="weight" inputmode="decimal" min="0" max="${MAX_CALCULATOR_LOAD}" step="any" placeholder="0" required></label><label>Reps in one set<input class="input" type="number" name="reps" inputmode="numeric" min="1" step="1" value="1" required aria-describedby="rankCalculatorHelp"></label></div><p class="muted small" data-rank-weight-help hidden>Leave added weight blank for a bodyweight set.</p><p class="muted small" id="rankCalculatorHelp">1–${MAX_STRENGTH_REPS} reps estimate strength. Higher reps show endurance and set volume.</p><div id="rankCalculatorResult" aria-live="polite"></div>`,
    actions: [{ label: 'Calculate', tone: 'primary', submit: true, onClick: (_, form) => {
      if (form.reportValidity()) calculateRank(form);
    } }],
    onMount(form, close) {
      form.id = 'rankCalculator';
      form.querySelector('[data-pick-rank-exercise]').onclick = () => pickRankExercise(form);
      form.addEventListener('input', () => render(form.querySelector('#rankCalculatorResult'), ''));
      stopWatchingAccount = listen('gym:account', () => { if (account.user?.id !== owner) close(); });
    },
  }).finally(() => stopWatchingAccount?.());
}
export async function pickRankExercise(form) {
  const owner = account.user?.id;
  const customs = [...new Set(Object.values(state.workouts).flatMap(list=>list.map(e=>e.name)))].filter(name=>!rankModelEntry(name) && movement(name,state.workouts).reference);
  const allowed = entry => !!movement(entry.name).reference;
  let rows = new Map();
  const options = query => {
    const matches = libraryMatches(query, 'All', 'All equipment', allowed).slice(0, 60);
    rows = new Map(matches.map(item => [item.name, item]));
    return html`${matches.map(item => html`<button type="button" data-rank-choice="${item.name}">${item.displayName}${icons.chevron}</button>`)}
      ${customs.filter(name => name.toLowerCase().includes(query.trim().toLowerCase())).slice(0, 20).map(name => html`<button type="button" data-rank-choice="${name}">${name}${icons.chevron}</button>`)}`;
  };
  let name = await openSheet({ title: 'Choose exercise', className: 'rank-exercise-picker', body: html`<label class="sr-only" for="rankExerciseSearch">Search exercises</label><input id="rankExerciseSearch" class="input" type="search" placeholder="Bench press, RDL, pull-up" autocomplete="off"><div class="rank-pick-list">${options('')}</div>`, onMount: (sheet, finish) => {
    sheet.querySelector('input').addEventListener('input', event => render(sheet.querySelector('.rank-pick-list'), options(event.target.value)));
    sheet.addEventListener('click', event => { const button = event.target.closest('[data-rank-choice]'); if (button) finish(button.dataset.rankChoice); });
  } });
  if (!name || account.user?.id !== owner || !form.isConnected) return;
  const result = rows.get(name);
  if (result) {
    const picked = await chooseLibraryExercise(form.querySelector('[data-pick-rank-exercise]'), result, allowed);
    if (!picked || account.user?.id !== owner || !form.isConnected) return;
    name = picked.name;
  }
  form.querySelector('[name=exercise]').value = name;
  const model = movement(name, state.workouts);
  const bodyweight = model.mode === 'bodyweight';
  const load = form.elements.weight;
  load.required = !bodyweight;
  load.value = '';
  form.querySelector('[data-rank-weight-label]').textContent = bodyweight ? 'Added weight' : 'Weight';
  form.querySelector('[data-rank-unit]').textContent = bodyweight ? 'kg' : model.unit;
  form.querySelector('[data-rank-weight-help]').hidden = !bodyweight;
  form.querySelector('[data-pick-rank-exercise] span').textContent = exerciseDisplayName(name);
  render(form.querySelector('#rankCalculatorResult'), '');
}
export function calculateRank(form) {
  const values = new FormData(form), name = String(values.get('exercise'));
  const set = calculatorSet(name, Number(values.get('weight')), Number(values.get('reps')), {
    bodyWeightKg: bodyWeightOn(state.weights, ymd()), workouts: state.workouts,
  });
  const result = form.querySelector('#rankCalculatorResult');
  if (!set) {
    render(result, html`<p class="form-error">Enter a positive load and a whole number of reps. For bodyweight sets, added weight can be blank.</p>`);
    return;
  }
  const { rank, reps, weight, usesBodyWeight, weighIn, load, volume, perSide } = set;
  const format = value => value.toLocaleString(undefined, { maximumFractionDigits: 2 });
  const details = load === null
    ? html`<p>${weight ? format(weight) + ' kg added. ' : 'Bodyweight only. '}Log a weigh-in to see estimated set volume.</p>`
    : html`<dl class="calculator-metrics">
        <div><dt>${usesBodyWeight ? 'Estimated load per rep' : 'Load per rep'}</dt><dd>${format(load)} kg${perSide ? ' / side' : ''}</dd></div>
        <div><dt>${usesBodyWeight ? 'Estimated set volume' : 'Set volume'}</dt><dd>${format(volume)} kg${perSide ? ' / side' : ''}</dd></div>
      </dl>${usesBodyWeight ? html`<p>Uses your latest weigh-in of ${format(weighIn)} kg${weight ? ' and ' + format(weight) + ' kg added' : ''}.</p>` : ''}`;
  render(result, rank
    ? html`<div class="calculator-result" data-rank-color="${color(rank)}">
        ${rankBadge(rank, 'large')}<h3>${rank.name}</h3><b>${rank.lp} LP</b>${rankMeter(rank)}
        <p>${rank.max} kg estimated 1RM · ${rank.fixedReferenceKg} kg game benchmark</p>
        ${usesBodyWeight ? html`<p>The strength rank uses ${rank.standardBodyLoadKg} kg standard body load.</p>` : ''}
        ${details}
      </div>`
    : html`<div class="calculator-result calculator-endurance">
        <small>Endurance result</small><h3>${format(reps)} reps</h3>${details}
        <p>Strength ranks use a hard set of 1–${MAX_STRENGTH_REPS} reps.</p>
      </div>`);
  if (rank) paintStrength(result);
}
