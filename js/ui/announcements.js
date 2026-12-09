import {html,on,toast} from '../core/dom.js';
import {listen,emit,read,write} from '../core/store.js';
import {APP_VERSION} from '../version.js';
import {isNewer} from '../domain/release.js';
import {fmtShort} from '../core/dates.js';
import {account} from '../cloud/sync.js';
import {announcementAdmin,loadAnnouncements as fetchAnnouncements,saveAnnouncement,deleteAnnouncement} from '../cloud/announcements.js';
import {openSheet,confirmDialog} from './sheet.js';
import {icons} from './icons.js';
import {roleBadge,roleName} from '../cloud/roles.js';
import {profileAvatar} from './profile-banner.js';

let owner=null,posts=null,error='',loading=false,tab='news';
const KINDS=[['news','News'],['update','Updates']];
const kindOf=post=>post.kind==='update'?'update':'news';
// What this person has read stays on this phone: the newest post time they've seen per tab.
const seenKey=()=>'announcementsSeen:'+(account.user?.id||'guest');
const seen=()=>read(seenKey(),null);
export function unreadAnnouncements(kind){
 const marks=seen();if(!posts||!marks)return 0;
 return posts.filter(p=>(!kind||kindOf(p)===kind)&&p.created_at>(marks[kindOf(p)]||'')).length;
}
function markSeen(kind){
 const newest=posts?.find(p=>kindOf(p)===kind)?.created_at,marks=seen()||{};
 if(newest&&(marks[kind]||'')<newest){write(seenKey(),{...marks,[kind]:newest});paintAnnouncementDots();}
}
/** Dots on the Friends nav button and the Announcements tab while something is unread. */
export function paintAnnouncementDots(){
 const n=unreadAnnouncements();
 document.querySelector('.nav-btn[data-page="crew"]')?.classList.toggle('has-news',n>0);
}
const authorName=post=>post.author_id===account.user?.id?(account.profile?.username||roleName(post.author_id)||'You'):(roleName(post.author_id)||'The team');
const versionChip=post=>post.version?html`<span class="ann-version">v${post.version}</span>`:'';
export function announcementsPanel(){
 if(owner!==account.user?.id){owner=account.user?.id;posts=null;error='';}
 const shownTab=tab,shown=posts?.filter(p=>kindOf(p)===shownTab)||null;
 const latestUpdate=shownTab==='update'?shown?.reduce((latest,post)=>
  post.version&&(!latest||isNewer(post.version,latest.version))?post:latest,null):null;
 const canUpdate=latestUpdate&&isNewer(latestUpdate.version,APP_VERSION);
 queueMicrotask(()=>{if(posts&&tab===shownTab&&document.querySelector('#page-crew.active .announcements-panel'))markSeen(shownTab);});
 return html`<section class="announcements-panel" aria-label="Announcements">
  <div class="ann-tabs" role="tablist" aria-label="Announcement type">${KINDS.map(([id,label])=>{const n=id===tab?0:unreadAnnouncements(id);return html`<button type="button" role="tab" id="ann-tab-${id}" aria-controls="ann-panel" aria-selected="${id===tab?'true':'false'}" tabindex="${id===tab?'0':'-1'}" data-ann-tab="${id}">${label}${n?html`<span class="ann-dot" aria-hidden="true"></span><span class="sr-only">, ${n} new</span>`:''}</button>`;})}</div>
  <div id="ann-panel" role="tabpanel" aria-labelledby="ann-tab-${tab}">
  ${announcementAdmin()?html`<div class="announcements-toolbar">${roleBadge(account.user?.id)||html`<span class="role-badge is-admin">Admin</span>`}<button type="button" class="btn btn-primary" data-new-announcement>${icons.plus} ${tab==='update'?'New update post':'New post'}</button></div>`:''}
  ${error?html`<div class="notice error" role="status">${error} <button type="button" class="link-btn inline" data-refresh-announcements>Try again</button></div>`:''}
  ${posts===null&&!error?html`<p class="muted small" role="status">Loading…</p>`:''}
  ${shown?.length===0?html`<div class="announcement-empty">${icons.announcement}<p>${tab==='update'?'No app updates posted yet.':'No announcements yet.'}</p></div>`:''}
  ${shown?.map(post=>html`<article class="card announcement-post${post===latestUpdate?' is-latest':''}" data-announcement="${post.id}" data-key="announcement-${post.id}">
   <header><div class="ann-author">${profileAvatar(authorName(post),'sm',post.author_id)}<span class="ann-author-text"><span class="ann-author-name"><b>${authorName(post)}</b>${roleBadge(post.author_id)}</span><small>${post===latestUpdate?html`<span class="ann-latest">Latest</span>`:''}${versionChip(post)}<time datetime="${post.created_at}">${fmtShort(post.created_at.slice(0,10))}</time></small></span></div>
   ${announcementAdmin()&&post.author_id===account.user?.id?html`<div class="announcement-actions"><button type="button" class="icon-btn sm" data-edit-announcement="${post.id}" aria-label="Edit announcement">${icons.edit}</button><button type="button" class="icon-btn sm" data-delete-announcement="${post.id}" aria-label="Remove announcement">${icons.x}</button></div>`:''}</header>
   <h2>${post.title}</h2><p class="announcement-body">${post.body}</p>
   ${post===latestUpdate?html`<p class="ann-status">${canUpdate?html`You have ${APP_VERSION}. <button type="button" class="btn btn-primary btn-sm" data-install-announced>Update now</button>`:html`You’re on the latest version (${APP_VERSION}).`}</p>`:''}
  </article>`)}
  </div>
 </section>`;
}
// Tells someone once, inside the app, that a new version was announced.
function alertNewUpdate(){
 const marks=seen();
 if(!marks){ // first time on this phone: older posts count as read, only a recent update is mentioned
  const week=new Date(Date.now()-7*864e5).toISOString(),latest=k=>posts.find(p=>kindOf(p)===k)?.created_at||'';
  write(seenKey(),{news:latest('news'),update:latest('update')>week?'':latest('update')});
 }
 const post=posts.find(p=>kindOf(p)==='update'&&p.created_at>((seen()||{}).update||''));
 const told=read(seenKey()+':told',''),key=post?.id;
 if(!post||told===key)return;
 write(seenKey()+':told',key);
 // No toast: the update tour shows what's new once the new version is installed.
}
/** Opens Friends → Announcements on the given tab. */
export function openAnnouncements(kind='news'){tab=kind==='update'?'update':'news';emit('gym:open-announcements');}
export async function refreshAnnouncements(){
 const user=account.user?.id;if(!user||!account.ready||loading)return;
 if(owner!==user){owner=user;posts=null;error='';}
 loading=true;
 try{const rows=await fetchAnnouncements();if(account.user?.id!==user)return;posts=rows.filter(p=>typeof p.title==='string'&&(p.version==null||/^\d{1,3}(\.\d{1,3}){1,2}$/.test(p.version))&&typeof p.body==='string'&&/^\d{4}-\d{2}-\d{2}T/.test(p.created_at||''));error='';}
 catch(e){if(account.user?.id===user)error=e.message;}
 finally{loading=false;if(account.user?.id===user){if(posts&&!error)alertNewUpdate();emit('gym:announcements');}else if(account.ready&&account.user)refreshAnnouncements();}
}
async function editPost(post){
 const user=account.user?.id;if(!user||!announcementAdmin())return;
 let off;const draftId=crypto.randomUUID();
 const result=await openSheet({title:post?'Edit announcement':'New announcement',className:'announcement-editor',
  body:html`<fieldset class="field ann-kind"><legend>Post in</legend>${KINDS.map(([id,label])=>html`<label class="ann-kind-option"><input type="radio" name="kind" value="${id}" ${(post?kindOf(post):tab)===id?html`checked`:''}><span>${label}</span></label>`)}</fieldset><label class="field ann-version-field"><span>Version (updates only)</span><input class="input" name="version" value="${post?.version||''}" placeholder="${APP_VERSION}" inputmode="decimal" maxlength="11" autocomplete="off"></label><label class="field"><span>Title</span><input class="input" name="title" value="${post?.title||''}" maxlength="120" autocomplete="off" autofocus></label><label class="field"><span>Message</span><textarea class="input" name="body" rows="7" maxlength="4000">${post?.body||''}</textarea></label>`,
  actions:[{label:'Cancel',value:false,tone:'ghost'},{label:post?'Save':'Publish',tone:'primary',onClick:async(close,sheet,button)=>{
    if(account.user?.id!==user){close(false);return;}
    const values={title:sheet.elements.title.value.trim(),body:sheet.elements.body.value.trim(),kind:sheet.elements.kind.value,version:sheet.elements.version.value.trim()},status=sheet.querySelector('.form-status');
    if(!values.title||!values.body){status.textContent='Add a title and message.';return;}
    sheet.dataset.busy='true';button.disabled=true;button.textContent=post?'Saving…':'Publishing…';
    try{await saveAnnouncement({...values,id:draftId},post?.id,user,post?.updated_at);if(account.user?.id===user)close(true);else close(false);}
    catch(e){if(sheet.isConnected&&account.user?.id===user)status.textContent=e.message;}
    finally{if(sheet.isConnected){delete sheet.dataset.busy;button.disabled=false;button.textContent=post?'Save':'Publish';}}
  }}],onMount:(_sheet,close)=>{off=listen('gym:account',()=>{if(account.user?.id!==user)close(false);});}
 }).finally(()=>off?.());
 if(result&&account.user?.id===user){toast(post?'Announcement saved.':'Announcement published.');await refreshAnnouncements();}
}
export function initAnnouncements(page){
 on(page,'click','[data-new-announcement]',()=>editPost());
 const selectTab = (next,focus=false) => {
  tab=next;
  emit('gym:announcements');
  if(focus)page.querySelector('[data-ann-tab="'+next+'"]')?.focus({preventScroll:true});
 };
 on(page,'click','[data-ann-tab]',(_e,b)=>selectTab(b.dataset.annTab));
 on(page,'keydown','[data-ann-tab]',(event,b)=>{
  const keys=['ArrowLeft','ArrowRight','Home','End'];
  if(!keys.includes(event.key))return;
  event.preventDefault();
  selectTab(event.key==='Home'?'news':event.key==='End'?'update':b.dataset.annTab==='news'?'update':'news',true);
 });
 on(page,'click','[data-install-announced]',async(_e,b)=>{b.disabled=true;b.textContent='Updating…';try{const {installLatestUpdate}=await import('../native.js');await installLatestUpdate();}catch{toast('Could not install the update. Try again from Settings.',{tone:'error'});}finally{if(b.isConnected){b.disabled=false;b.textContent='Update now';}}});
 on(page,'click','[data-edit-announcement]',(_e,b)=>editPost(posts?.find(p=>p.id===b.dataset.editAnnouncement)));
 on(page,'click','[data-refresh-announcements]',refreshAnnouncements);
 on(page,'click','[data-delete-announcement]',async(_e,b)=>{
  const user=account.user?.id,id=b.dataset.deleteAnnouncement;
  if(!announcementAdmin()||!await confirmDialog('Remove this announcement?',{title:'Remove announcement?',ok:'Remove',danger:true}))return;
  if(account.user?.id!==user)return;
  try{await deleteAnnouncement(id,user);if(account.user?.id!==user)return;toast('Announcement removed.');await refreshAnnouncements();}catch(e){if(account.user?.id===user)toast(e.message,{tone:'error'});}
 });
 listen('gym:account',()=>{if(owner!==account.user?.id){owner=account.user?.id;posts=null;error='';}});
}
