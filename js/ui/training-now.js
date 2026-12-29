import { html, render } from '../core/dom.js';
import { listen } from '../core/store.js';
import { displaySets } from '../domain/plan.js';
import { workoutExerciseTitle } from '../domain/exercises.js';
import { gripLabel, attachmentLabel } from '../domain/attachments.js';
import { activityLabel, activityFor, refreshPresence } from '../cloud/activity.js';
import { demoViewer, demoTraining } from '../cloud/demo-social.js';
import { supabase } from '../cloud/client.js';
import { profileAvatar } from './profile-banner.js';
import { sharedRoutines } from './profile.js';
import { setupArtwork } from './exercise-guide.js';
import { icons } from './icons.js';
import { openSheet } from './sheet.js';

// A person's presence is independent of sharing scores. Never include a
// pending request, public profile, or someone no longer on the friend list.
export function trainingFriends(friends = []) {
  const members = new Map();
  for (const friend of friends) {
    const row = activityFor(friend.userId);
    if (row && activityLabel(row).startsWith('In workout') && typeof row.workout === 'string' && row.workout.trim()) {
      members.set(friend.userId,{...friend,workout:row.workout});
    }
  }
  return [...members.values()];
}

const ended = () => html`<p class="muted training-empty" role="status">This workout is no longer available.</p>`;
const countText = count => count === 1 ? '1 set' : count + ' sets';
function rosterBody(members) {
  if (!members.length) return html`<p class="muted training-empty">No friends are training right now.</p>`;
  return html`<p class="training-count" role="status">${members.length} ${members.length === 1 ? 'friend' : 'friends'} in a workout</p>
    ${members.map(person => html`<button type="button" class="row row-btn training-person" data-training-member="${person.userId}" data-key="${person.userId}" aria-haspopup="dialog">
      ${profileAvatar(person.username,'md',person.userId)}
      <span class="row-main"><b>${person.username}</b><small>${person.workout}</small></span>
      <span class="training-live">Live</span><span class="chev">${icons.chevron}</span>
    </button>`)}`;
}

export async function openTrainingRoster(viewer, friends) {
  const owner = viewer();
  const members = () => owner && viewer() === owner ? trainingFriends(friends()) : [];
  const stops = [];
  let detail = null;
  try {
    await openSheet({
      title:'Training now', className:'training-roster-sheet',
      body:html`<div data-training-list>${rosterBody(members())}</div>`,
      onMount(sheet, close) {
        const list = sheet.querySelector('[data-training-list]');
        let last = JSON.stringify(members());
        const update = () => {
          const current = members();
          if (last !== JSON.stringify(current)) {
            last = JSON.stringify(current);
            render(list,rosterBody(current));
          }
          if (viewer() !== owner) close();
        };
        for (const event of ['gym:account','gym:presence','gym:crew-updated']) stops.push(listen(event,update));
        list.onclick = async event => {
          const button = event.target.closest('[data-training-member]');
          const selected = members().find(x=>x.userId === button?.dataset.trainingMember);
          if (!selected || detail) return;
          detail = openTrainingDetail(selected, members, ()=>owner === viewer());
          try { await detail; } finally { detail = null; }
          if (sheet.isConnected && !button.isConnected) sheet.querySelector('[data-sheet-close]').focus();
        };
        refreshPresence();
      },
    });
  } finally { stops.forEach(stop=>stop()); }
}

function validProgress(rows) {
  return Array.isArray(rows) && rows.length > 0 && rows.length <= 80 && rows.every(row =>
    typeof row?.name === 'string' && row.name.trim() && row.name.length <= 80 &&
    Number.isInteger(row.done) && Number.isInteger(row.total) && row.done >= 0 &&
    row.total >= row.done && row.total <= 200);
}

function workoutBody(rows,live) {
  const total = rows.reduce((sum,row)=>sum+row.total,0);
  const done = live && rows.reduce((sum,row)=>sum+row.done,0);
  return html`<div class="training-summary"><span class="${live ? 'training-live' : 'muted'}">${live ? 'Live progress' : 'Planned routine'}</span>
    <b>${live ? done+' / '+countText(total) : countText(total)}</b></div>
    ${live && total ? html`<progress value="${done}" max="${total}" aria-label="Completed working sets"></progress>` : ''}
    <ol class="training-lifts">${rows.map((row,index)=>{
      const complete = live && row.total > 0 && row.done === row.total;
      const exercise = live ? {name:row.name} : row.exercise;
      return html`<li data-key="lift-${index}" class="${complete ? 'training-complete' : ''}">
        ${setupArtwork('exercise',exercise.name,exercise.attachment,{grip:exercise.grip})}
        <span><b>${row.name}</b>${row.detail ? html`<small>${row.detail}</small>` : ''}</span>
        <b>${complete ? icons.check : ''}${live ? row.done+' / '+row.total : countText(row.total)}</b>
      </li>`;
    })}</ol>
    ${live ? '' : html`<p class="small muted">This is the saved plan. Changes during the workout and completed sets are private.</p>`}`;
}

async function openTrainingDetail(person, members, sameViewer) {
  const {userId,username,workout} = person;
  const demo = demoViewer();
  const current = () => sameViewer() && members().some(x=>x.userId === userId && x.workout === workout);
  const stops = [];
  let closed = false, busy = false, finished = false, plan, lastRead = 0, legacy = false;
  try {
    await openSheet({
      title:workout, subtitle:username, className:'training-workout-sheet', navigation:'back',
      body:html`<div data-training-detail><p class="muted" role="status">Loading workout…</p></div>`,
      onMount(sheet,close) {
        const body = sheet.querySelector('[data-training-detail]');
        const usable = () => !closed && !finished && sheet.isConnected && current();
        const paint = content => { if (usable()) render(body,content); };
        const refresh = async (force = false) => {
          if (!sameViewer()) { close(); return; }
          if (!current()) { finished = true; render(body,ended()); return; }
          if (!usable() || busy || (legacy && plan !== undefined) || (!force && Date.now()-lastRead < 5000)) return;
          busy = true;
          lastRead = Date.now();
          try {
            const response = demo ? {data:[{progress:demoTraining(userId)}]} :
              await supabase.rpc('friend_workout_progress',{member:userId,workout_name:workout});
            if (!usable()) return;
            legacy = response.error?.code === 'PGRST202' || response.error?.code === '42883';
            const progress = response.data?.[0]?.progress;
            if (validProgress(progress)) {
              paint(workoutBody(progress,true));
              plan = undefined;
              return;
            }
            // Older servers offer the same saved split as the profile. Never
            // substitute another day, or report planned sets as completed.
            if (plan === undefined && !demo) {
              const split = await supabase.rpc('member_workout_split',{member:userId});
              if (!usable()) return;
              if (split.error) throw split.error;
              const match = sharedRoutines(split.data).find(x=>x.name === workout);
              plan = match?.exercises.map(e=>({
                exercise:e,name:workoutExerciseTitle(e.name,e.unilateral),total:displaySets(e),
                detail:[e.unilateral ? 'Per side' : '',e.target,e.attachment && e.attachment !== 'none' ? attachmentLabel(e) : '',gripLabel(e)].filter(Boolean).join(' · ')
              })) || [];
            }
            if (plan?.length) paint(workoutBody(plan,false));
            else paint(html`<p class="muted training-empty">No exercise details have been shared for this workout.</p>`);
          } catch {
            paint(html`<p class="muted" role="status">Couldn’t load the workout.</p><button type="button" class="link-btn" data-training-retry>Try again</button>`);
          } finally { busy = false; }
        };
        body.onclick = e=>{ if (e.target.closest('[data-training-retry]')) refresh(true); };
        for (const event of ['gym:account','gym:presence','gym:crew-updated']) stops.push(listen(event,()=>refresh()));
        refresh(true);
      },
    });
  } finally { closed = true; stops.forEach(stop=>stop()); }
}
