import { $, html, render, on, toast } from '../core/dom.js';
import { listen, previewDemoProfile } from '../core/store.js';
import { ymd, fmtShort } from '../core/dates.js';
import { refresh, currentPage } from '../core/router.js';
import { account } from '../cloud/sync.js';
import { loadProfilePictures } from '../cloud/profile-pictures.js';
import { loadProfileBanners } from '../cloud/profile-banners.js';
import { loadFriendships } from '../cloud/social.js';
import { profileAvatar, paintProfileBanners } from './profile-banner.js';
import { openMemberProfile, openDemoProfile } from './profile.js';
import { validProgressImage, prepareProgressImage } from '../domain/progress.js';
import * as cloud from '../cloud/progress.js';
import { demoProgress, demoProgressFriends } from '../cloud/demo-progress.js';
import { actionSheet, openSheet, confirmDialog, markBusy } from './sheet.js';
import { pickEmoji } from './emoji-picker.js';
import { openProgressComments } from './progress-comments.js';
import { icons } from './icons.js';
import { nativeCameraAvailable, takeNativePhoto } from '../native.js';

const api = previewDemoProfile ? demoProgress : cloud;
const viewerId = () => previewDemoProfile?.id ?? account.user?.id;
const viewerReady = () => Boolean(previewDemoProfile || account.ready);

function openProgressProfile(id) {
  return previewDemoProfile ? openDemoProfile(id) : openMemberProfile(id);
}

let reactions=[], reactionRevision=0;
const reactionPending=new Set();
const collaboratorPending = new Set();
let collaborators = new Map(), mineOnly = false;
let owner, rows = [], loading = false, error = '', older = false, revision = 0, queued = false, loadedAt = 0;
function reset() { if (owner !== viewerId()) { owner = viewerId(); rows = []; reactions=[]; collaborators = new Map(); mineOnly = false; reactionRevision++; error = ''; older = false; loadedAt = 0; loading = queued = false; revision++; } }

async function refreshCollaborators(ids) {
  const viewer = owner, version = revision;
  for (let i = 0; i < ids.length; i += 30) {
    const batch = ids.slice(i, i + 30);
    const result = await api.progressCollaborators(batch, viewer);
    if (viewerId() !== viewer || version !== revision) return;
    for (const id of batch) collaborators.delete(id);
    for (const tag of result) collaborators.set(tag.photo_id, tag);
  }
}

function collaboratorLabel(photoId) {
  const tag = collaborators.get(photoId);
  if (!tag) return '';
  const username = tag.collaborator?.username;
  if (tag.accepted && username) return html`<button type="button" class="link-btn progress-collaborator" data-progress-profile="${tag.invited_id}">With @${username}</button>`;
  if (tag.accepted) return '';
  if (tag.invited_id !== owner) return html`<p class="progress-collaboration muted">Invitation pending</p>`;
  const busy = collaboratorPending.has(owner + ':' + photoId);
  return html`<div class="progress-collaboration"><b>Collaborator invitation</b><div class="btn-row">
    <button type="button" class="btn btn-primary btn-sm" data-collab-accept="${photoId}"${busy ? ' disabled' : ''}>Accept</button>
    <button type="button" class="btn btn-ghost btn-sm" data-collab-remove="${photoId}"${busy ? ' disabled' : ''}>Decline</button>
  </div></div>`;
}

async function changeCollaboration(photoId, operation) {
  const viewer = owner, key = viewer + ':' + photoId;
  if (!viewer || collaboratorPending.has(key)) return;
  collaboratorPending.add(key);
  repaint();
  try {
    await operation(viewer);
    if (viewerId() === viewer) await refreshCollaborators([photoId]);
  } catch (e) { if (viewerId() === viewer) toast(e.message, {tone:'error'}); }
  finally {
    collaboratorPending.delete(key);
    if (viewerId() === viewer) repaint();
  }
}

async function chooseCollaborator(photoId, viewer) {
  const result = previewDemoProfile ? { data:{ friends:demoProgressFriends } } : await loadFriendships();
  if (viewerId() !== viewer) return;
  if (result.error) { toast(result.error, {tone:'error'}); return; }
  const friends = result.data.friends;
  const friendId = await openSheet({
    title: 'Invite a collaborator',
    body: friends.length ? html`<p class="muted small">Their profile is tagged after they accept.</p>`
      : html`<p class="muted">Add a friend before inviting a collaborator.</p>`,
    actions: [...friends.map(friend => ({label: '@' + friend.username, tone: 'secondary', value: friend.userId})), {label:'Cancel', tone:'ghost'}],
  });
  if (friends.some(friend => friend.userId === friendId) && viewerId() === viewer) {
    await changeCollaboration(photoId, id => api.inviteProgressCollaborator(photoId, friendId, id));
  }
}
function reactionBar(photoId) {
  return html`<div class="photo-reactions" role="group" aria-label="Picture reactions">${reactions.filter(item=>item.photo_id===photoId).map(item=>{
    const emoji=item.emoji;
    return item?.reaction_count > 0 ? html`<button type="button" class="photo-reaction${item.mine ? ' selected' : ''}" data-key="reaction-${photoId}-${emoji}" data-photo-reaction="${photoId}" data-emoji="${emoji}" aria-pressed="${item.mine ? 'true' : 'false'}" aria-label="${emoji}: ${item.reaction_count} reactions${item.mine ? ', including yours' : ''}"${reactionPending.has(owner+':'+photoId) ? ' disabled' : ''}><span>${emoji}</span><b>${item.reaction_count}</b></button>` : '';
  })}<button type="button" class="photo-reaction add-reaction" data-add-reaction="${photoId}" aria-label="Add reaction"${reactionPending.has(owner+':'+photoId) ? ' disabled' : ''}>☺ +</button></div>`;
}
async function refreshReactions(ids=rows.map(row=>row.id)) {
  const user=owner,rev=reactionRevision;
  if (!ids.length || !user) return false;
  const result=await api.progressReactions(ids,user);
  if(user!==viewerId() || rev!==reactionRevision) return false;
  const selected=new Set(ids);
  const previous = reactions.filter(row => selected.has(row.photo_id));
  if (result.length === previous.length && result.every((row,index) =>
    row.photo_id === previous[index].photo_id && row.emoji === previous[index].emoji
    && row.mine === previous[index].mine && row.reaction_count === previous[index].reaction_count)) return false;
  reactions=[...reactions.filter(r=>!selected.has(r.photo_id)),...result];
  return true;
}
async function toggleReaction(photoId,emoji) {
  const user=owner,key=user+':'+photoId;
  if(!user || reactionPending.has(key) || !rows.some(r=>r.id===photoId)) return;
  const remove=!!reactions.find(r=>r.photo_id===photoId && r.emoji===emoji)?.mine;
  reactionPending.add(key); reactionRevision++; repaint();
  try {
    await api.setProgressReaction(photoId,emoji,remove,user);
    if(viewerId()!==user) return;
    await refreshReactions([photoId]);
  } catch(e) { if(viewerId()===user) toast(e.message,{tone:'error'}); }
  finally { reactionPending.delete(key); if(viewerId()===user) repaint(); }
}
export function progressPanel() {
  reset();
  if (!owner) return html`<section class="card empty"><h2>Progress pictures</h2><button type="button" class="btn btn-soft" data-open-settings>Sign in</button></section>`;
  const visible = rows.filter(row => (!mineOnly || row.user_id === owner) && validProgressImage(row.image_data));
  return html`<section class="card progress-intro">
    <header class="progress-heading">
      <h2>Progress pictures</h2>
      <small class="muted">${previewDemoProfile ? icons.padlock : icons.users}${previewDemoProfile ? 'Demo pictures stay on this device' : 'Visible to accepted friends'}</small>
      <button type="button" class="more-trigger" data-progress-options aria-label="Progress picture options" aria-haspopup="dialog">${icons.more}</button>
    </header>
    <div class="progress-filters" role="group" aria-label="Progress feed">
      <button type="button" class="chip${mineOnly ? '' : ' on'}" aria-label="All pictures" aria-pressed="${String(!mineOnly)}" data-progress-filter="all">All</button>
      <button type="button" class="chip${mineOnly ? ' on' : ''}" aria-pressed="${String(mineOnly)}" data-progress-filter="mine">My pictures</button>
      <button type="button" class="btn btn-primary btn-sm" data-add-progress aria-label="Add picture">${icons.plus} Add</button>
    </div></section>
    ${error ? html`<p class="notice error">${error} <button type="button" class="link-btn inline" data-refresh-progress>Try again</button></p>` : ''}
    <div class="progress-feed">${visible.map(row => html`<article class="progress-post" data-key="photo-${row.id}">
      <header><button type="button" class="friend-profile-link" data-progress-profile="${row.user_id}" aria-label="View @${row.owner?.username || 'friend'} profile">${profileAvatar(row.owner?.username, 'sm', row.user_id)}<b>@${row.owner?.username || account.profile?.username || 'friend'}</b></button><time datetime="${row.photo_date}">${fmtShort(row.photo_date)}</time></header>
      <button type="button" class="progress-image-button" data-button-appearance="local" data-open-progress="${row.id}" aria-label="View progress picture from ${fmtShort(row.photo_date)}"><img src="${row.image_data}" alt="Progress picture" loading="lazy" decoding="async"></button>
      ${row.caption ? html`<p>${row.caption}</p>` : ''}
      ${collaborators.has(row.id) ? collaboratorLabel(row.id) : row.user_id === owner ? html`<button type="button" class="link-btn progress-collaborator" data-invite-progress="${row.id}">${icons.users} Invite collaborator</button>` : ''}
      <footer>${reactionBar(row.id)}<button type="button" class="photo-comments-link btn btn-ghost btn-sm" data-photo-comments="${row.id}">Comments</button></footer>
    </article>`)}</div>
    ${!error && !visible.length ? html`<div class="card empty-inline progress-empty" role="status">${icons.image}<b>${loading ? 'Loading pictures…' : mineOnly ? 'No pictures by you here yet' : 'No progress pictures yet'}</b>${loading ? '' : html`<p class="muted">Add a picture to mark where you started.</p>`}</div>` : ''}
    ${older ? html`<button type="button" class="btn btn-soft btn-block" data-more-progress${loading ? ' disabled' : ''}>${loading ? 'Loading…' : 'Earlier pictures'}</button>` : ''}`;
}
function repaint() { if (currentPage() === 'stats' && $('page-stats').querySelector('[data-add-progress]')) { refresh('stats'); paintProfileBanners($('page-stats')); } }
export async function loadProgress({ more = false, cached = false } = {}) {
  reset(); if (!owner || !viewerReady()) return;
  if (cached && (loading || Date.now() - loadedAt < 60000)) return;
  if (loading) { if (!more) queued = true; return; }
  const id = owner, version = revision; loading = true;
  try {
    const page = await api.progressPhotos(more ? rows.at(-1) : null);
    if (viewerId() !== id || version !== revision) return;
    rows = more ? [...new Map([...rows, ...page].map(row => [row.id, row])).values()] : page;
    older = page.length === 30; error = '';
    if (!more) loadedAt = Date.now();
    repaint();
    await Promise.all([refreshReactions(page.map(row=>row.id)), refreshCollaborators(page.map(row=>row.id)).catch(() => {})]);
    if (!previewDemoProfile) await Promise.all([loadProfilePictures(page.map(row => row.user_id)), loadProfileBanners(page.map(row => row.user_id))]);
  } catch (e) { if (viewerId() === id && version === revision) error = e.message; }
  finally { if(viewerId()===id && version===revision) {loading=false;repaint();if(queued){queued=false;loadProgress();}} }
}
async function addPicture() {
  const id = viewerId();
  if (!id || !viewerReady()) return;
  let image = '', preparation = 0, requestId = crypto.randomUUID(), remove, dismissed = false;
  try {
    await openSheet({ title: 'Progress picture', className: 'progress-editor', body: html`<div class="progress-picture-preview" data-progress-preview>${icons.image}</div><div class="btn-row"><button type="button" class="btn btn-soft" data-progress-camera>Take picture</button><button type="button" class="btn btn-soft" data-progress-choose>Choose picture</button></div><input type="file" accept="image/jpeg,image/png,image/webp" data-progress-file hidden><input type="file" accept="image/*" capture="environment" data-progress-capture hidden><label class="field"><span>Date</span><input class="input" type="date" name="date" value="${ymd()}"></label><label class="field"><span>Caption</span><textarea class="input" name="caption" maxlength="160" rows="2" placeholder="Optional"></textarea></label><p class="muted small">Visible to your accepted friends.</p><p class="form-error" role="status"></p>`,
      actions: [{ label: 'Post picture', submit: true, onClick: async (close, sheet, button) => {
        if (!image) { sheet.querySelector('.form-error').textContent = 'Choose a picture first.'; return; }
        if (viewerId() !== id) { close(); return; }
        const done = markBusy(sheet, button, 'Posting…');
        sheet.querySelectorAll('[data-progress-camera], [data-progress-choose]').forEach(b => { b.disabled = true; });
        try {
          await api.postProgressPhoto({ id: requestId, image_data: image, photo_date: sheet.elements.date.value, caption: sheet.elements.caption.value.trim() }, id);
          if (viewerId() === id) { close(); toast('Picture posted.'); loadProgress(); }
        } catch (e) { if (viewerId() === id) sheet.querySelector('.form-error').textContent = e.message; }
        finally { done(); sheet.querySelectorAll('[data-progress-camera], [data-progress-choose]').forEach(b => { b.disabled = false; }); }
      } }],
      onMount(sheet, close) {
        remove = listen('gym:account', () => { if (viewerId() !== id) close(); });
        const file = sheet.querySelector('[data-progress-file]'), capture = sheet.querySelector('[data-progress-capture]');
        const apply = async selected => {
          if (!selected) return;
          const current = ++preparation;
          const button = sheet.querySelector('[type=submit]'); button.disabled = true;
          try {
            const prepared = await prepareProgressImage(selected);
            if (dismissed || current !== preparation || !sheet.isConnected || viewerId() !== id) return;
            image = prepared; requestId = crypto.randomUUID();
            render(sheet.querySelector('[data-progress-preview]'), html`<img src="${image}" alt="Picture to post">`);
            sheet.querySelector('.form-error').textContent = '';
          } catch (e) { if (!dismissed && viewerId() === id) sheet.querySelector('.form-error').textContent = e.message; }
          finally { if (current === preparation) { button.disabled = false; file.value = ''; capture.value = ''; } }
        };
        file.onchange = () => apply(file.files[0]); capture.onchange = () => apply(capture.files[0]);
        sheet.querySelector('[data-progress-choose]').onclick = () => file.click();
        sheet.querySelector('[data-progress-camera]').onclick = async () => {
          if (!nativeCameraAvailable()) { capture.click(); return; }
          try {
            const picture = await takeNativePhoto();
            if (!dismissed && viewerId() === id) await apply(picture);
          } catch (e) { if (!dismissed && viewerId() === id && !/cancel/i.test(e.message)) sheet.querySelector('.form-error').textContent = 'Could not open the camera. Choose a picture instead.'; }
        };
      },
    });
  } finally { dismissed = true; remove?.(); image = ''; }
}
async function openPicture(photoId) {
  const row = rows.find(photo => photo.id === photoId), id = viewerId();
  if (!row || !id) return;
  let remove;
  try {
    const collaborator = collaborators.get(photoId);
    const actions = [];
    if (row.user_id === id) actions.push({label: collaborator ? 'Remove collaborator or invitation' : 'Invite collaborator', value: collaborator ? 'remove-collaborator' : 'invite', tone:'secondary'});
    if (collaborator?.accepted && collaborator.invited_id === id) actions.push({label:'Remove my tag', value:'remove-collaborator', tone:'secondary'});
    if (row.user_id === id) actions.push({ label: 'Delete picture', value: 'delete', tone: 'danger' });
    const action = await openSheet({ title: fmtShort(row.photo_date), className: 'progress-viewer', body: html`<img class="progress-full-image" src="${row.image_data}" alt="Progress picture"><p>${row.caption}</p>`,
      actions,
      onMount(sheet, close) { remove = listen('gym:account', () => { if (viewerId() !== id) close(); }); },
    });
    if (viewerId() !== id) return;
    if (action === 'invite') return await chooseCollaborator(photoId, id);
    if (action === 'remove-collaborator') return await changeCollaboration(photoId, viewer => api.respondToProgressCollaboration(photoId, false, viewer));
    if (action !== 'delete' || viewerId() !== id || !await confirmDialog('Delete this progress picture?', { title: 'Delete picture?', ok: 'Delete', danger: true }) || viewerId() !== id) return;
    await api.deleteProgressPhoto(photoId, id);
    if (viewerId() === id) { rows = rows.filter(row => row.id !== photoId); repaint(); }
  } catch (e) { if (viewerId() === id) toast(e.message, { tone: 'error' }); }
  finally { remove?.(); }
}
export function initProgress(root) {
  const comments = { api, viewerId, viewerReady, openProfile:openProgressProfile };
  on(root,'click','[data-photo-comments]',(event,button)=>openProgressComments(button.dataset.photoComments, comments));
  on(root,'click','[data-photo-reaction]',(event,button)=>toggleReaction(button.dataset.photoReaction,button.dataset.emoji));
  on(root,'click','[data-add-reaction]',async(event,button)=>{
    const user=owner,photoId=button.dataset.addReaction;
    const emoji=await pickEmoji();
    if(emoji && viewerId()===user) await toggleReaction(photoId,emoji);
  });
  setInterval(()=>{if(!document.hidden && currentPage()==='stats' && document.querySelector('[data-add-progress]') && !reactionPending.size)refreshReactions().then(changed=>{if(changed)repaint();}).catch(()=>{});},15000);

  on(root, 'click', '[data-add-progress]', addPicture);
  on(root, 'click', '[data-progress-filter]', (_, button) => { mineOnly = button.dataset.progressFilter === 'mine'; repaint(); });
  on(root, 'click', '[data-progress-options]', async (_, button) => {
    const viewer = viewerId();
    const choice = await actionSheet(button, 'Progress picture options', [
      { key: 'refresh', label: 'Refresh', icon: icons.update },
    ]);
    if (choice === 'refresh' && viewerId() === viewer) await loadProgress();
  });
  on(root, 'click', '[data-collab-accept]', (_, button) => changeCollaboration(button.dataset.collabAccept, viewer => api.respondToProgressCollaboration(button.dataset.collabAccept, true, viewer)));
  on(root, 'click', '[data-collab-remove]', (_, button) => changeCollaboration(button.dataset.collabRemove, viewer => api.respondToProgressCollaboration(button.dataset.collabRemove, false, viewer)));
  on(root, 'click', '[data-refresh-progress]', () => loadProgress());
  on(root, 'click', '[data-more-progress]', () => loadProgress({ more: true }));
  on(root, 'click', '[data-open-progress]', (e, button) => openPicture(button.dataset.openProgress));
  on(root, 'click', '[data-invite-progress]', (_, button) => chooseCollaborator(button.dataset.inviteProgress, viewerId()));
  on(root, 'click', '[data-progress-profile]', (e, button) => openProgressProfile(button.dataset.progressProfile));
  listen('gym:account', () => { if (currentPage() === 'stats' && root.querySelector('[data-add-progress]')) loadProgress({ cached: true }); });
  listen('gym:crew-updated', () => { if (currentPage() === 'stats' && document.querySelector('[data-add-progress]')) loadProgress({ cached: true }); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden && currentPage() === 'stats' && document.querySelector('[data-add-progress]')) loadProgress({ cached: true }); });
}
