import { equipmentSettings, bindEquipmentSettings } from './gym-equipment.js';
import { showExerciseGuide } from './guide-library.js';
import { recapAlertsOn, setRecapAlerts } from './recap-alerts.js';
import { formChoice } from './choice.js';
import { applyLanguage, editPreferences, preferenceCard, tr } from './preferences.js';
import { dateAlertsOn, setDateAlerts, requestAlertsOn, setRequestAlerts, updateAlertsOn, setUpdateAlerts, updateAlertsSupport, syncPushQuietHours, previewWeb } from '../update-push.js';
import { foodBackupControls, bindFoodBackup, setMealReminders, sharesFood, setFoodSharing } from './diet.js';
// Settings: account, privacy, training options, rest-day image, backup, about.
import { $, html, raw, render, replaceContent, appendContent, on, toast, toastLater, busyAttr } from '../core/dom.js';
import { loadProfilePictures } from '../cloud/profile-pictures.js';
import { loadProfileBanners } from '../cloud/profile-banners.js';
import { editProfileAppearance } from './profile-editors.js';
import { bannerMarkup, paintProfileBanners, profileAvatar } from './profile-banner.js';
import { openMemberProfile, openDemoProfile } from './profile.js';
import { demoViewer } from '../cloud/demo-social.js';
import { emit, listen, readText, write, KEYS, previewStorage, previewDemosEnabled, previewDemoProfile } from '../core/store.js';
import { animateViewArrival, pushLayer, go, currentPage, switchSectionTab } from '../core/router.js';
import { state, saveSettings, loadState, planTombstones, setPlanTombstones, localPlan, approvePlanLoss, preservePlanCopy } from '../state.js';
import { makeBackup, BACKUP_KEYS } from '../domain/backup.js';
import { inspectWorkoutBackup } from '../domain/backup-inspection.js';
import { sessionKey, exerciseNames } from '../domain/logs.js';
import { cloudConfigured } from '../cloud/client.js';
import {
  account, signIn, signUp, resendConfirmation, resetPassword, verifyRecoveryCode, updatePassword, signOut, changeUsername, changeDisplayName, changeEmail,
  deleteAccount, stopSyncs, signOutFinishing, refreshCalendarData, setPublicProfile, setScoreSharing, setShareWeight,
} from '../cloud/sync.js';
import { shareTheme } from '../cloud/themes.js';
import { APPEARANCE_CHOICES, THEME_SETS, PALETTES, activePalette, paletteAppearance, cleanAppearance, cleanThemePresets, keepsOutlines, usesClearBackgrounds, usesGlassSurfaces } from '../domain/appearance.js';
import { MIN_NAV_OPACITY, navOpacity } from '../domain/settings.js';
import { openSheet, confirmDialog, promptDialog, markBusy } from './sheet.js';
import { icons, navIcons } from './icons.js';
import { APP_VERSION } from '../version.js';
import { PRESETS, sanitizeTheme, themeColors, inkFor, contrast, selectionInk } from '../domain/theme.js';
import { applyTheme, buttonGlow, changeAppearance, currentTheme, fullVisualEffects, paintPaletteSwatches, setVisualEffects } from './theme.js';
import { storeUpdateLink, previewBuilds, updateOffer, installLatestUpdate, isNativeApp, APK_URL } from '../native.js';
import { sharedThemesPanel, loadSharing } from './sharing.js';
import { showPatchNotes } from './patch-notes.js';
import { hasPlanUpdateTour, openTutorial, openWhatsNew, PLAN_UPDATE_VERSION } from './tutorial.js';
import { isAppOwner, loadOwnerRole } from '../cloud/owner.js';
import { openOwnerTools } from './owner-tools.js';

const MIN_AGE = 14;
const sectionDE = {
  language:['Sprache','Deutsch (Österreich)'],
  appearance:['Darstellung','Design, Hintergrund, Farben und Kalender'],
  training:['Training und Ranglisten','Pausen, Wiegen und Geräte'],
  privacy:['Datenschutz und Mitteilungen','Profilsichtbarkeit und Erinnerungen'],
  backup:['Synchronisierung und Sicherungen','Training und Ernährung sichern'],
  app:['App und Updates','Version, Änderungen und Einführung']
};
const SETTINGS_SECTIONS = [
  ['appearance', 'Customize', 'Theme, background, colors and calendar', icons.palette],
  ['language', 'Language', 'English', icons.globe],
  ['training', 'Training & rankings', 'Rest timers, weigh-ins and gym equipment', icons.dumbbell],
  ['privacy', 'Privacy & notifications', 'Sharing, reminders and alerts', icons.shield],
  ['backup', 'Sync & backups', 'Backup & Recovery Center', icons.cloud],
  ['app', 'App & updates', 'Version, patch notes and tours', icons.update],
];

let authMode = 'signin';
const openColorGroups = new Set();
let accentOpen = false;
let settingsSection = '';
const settingsLinks = [
  ['Rest timers','[data-rest-timers]',icons.clock,'Pausentimer'],
  ['Rest timer sound','#plan-pane-training [data-edit-rest-sound]',icons.volume,'Pausenton','rest alert beep bell chime vibrate'],
  ['Automatic warm-ups','#plan-pane-training [data-warmup-enabled]',icons.flame,'Automatisches Aufwärmen','warmup warm up first lift'],
  ['Weight progression','#plan-pane-training [data-increase-enabled]',icons.trend,'Gewichtssteigerung','weight increase rep target'],
  ['Deload week','#plan-pane-training [data-deload]',icons.dumbbell,'Entlastungswoche','fewer sets'],
  ['Weight and rep picker','#plan-pane-training [data-plan-weight-picker]',icons.sliders,'Gewicht und Wiederholungen'],
  ['Suggest the same weight','#plan-pane-training [data-suggest-next-weight]',icons.copy,'Gleiches Gewicht vorschlagen','copy side next set arm'],
  ['Backup files','[data-backup-file]',icons.download,'Sicherungen','sync restore recovery center export wiederherstellen'],
  ['Themes and colors','[data-settings-section="appearance"]',icons.palette,'Designs und Farben','customize appearance wallpaper background glass themes hintergrund glas clear stars sterne'],
  ['Calendar','[data-settings-section="calendar"]',navIcons.calendar,'Kalender'],
  ['Weights','#plan-pane-training .gym-weights [data-workout-unit][aria-pressed=true]',icons.plate,'Gewichte','gym weight plates gewichte platten'],
  ['Gym equipment','[data-advanced-equipment]',icons.dumbbell,'Studiogeräte','dumbbells rack machine stack add-ons equipment kurzhanteln bar plate counts'],
  ['Gym membership','[data-pref="gym"]',icons.pin,'Studio und Mitgliedschaft','graz gym membership fitnessstudio'],
  ['Language','[data-settings-section="language"]',icons.globe,'Sprache','english deutsch german englisch'],
  ['Personal setup','[data-pref="setup"]',icons.sliders,'Persönliche Einrichtung','onboarding resume fortsetzen'],
  ['Privacy and notifications','[data-settings-section="privacy"]',icons.shield,'Datenschutz und Mitteilungen','quiet hours alerts reminders meals friend requests invites gym dates push ruhezeiten erinnerungen freundschaftsanfragen studioeinladungen sharing public gemini share recent foods chat scan essen teilen'],
  ['App and updates','[data-settings-section="app"]',icons.update,'App und Updates','version patch notes tour'],
  ['View my profile','[data-view-my-profile]',icons.person,'Mein Profil ansehen','profile stats ranks'],
  ['Account settings','[data-account-settings]',icons.padlock,'Kontoeinstellungen','password email username passwort benutzername'],
  ['Weigh-in reminder','[data-training-pref="weighInReminder"]',icons.scale,'Wiegeerinnerung','weigh in weighin wiegen training'],
  ['Exercise leaderboards','#exerciseBoardName',icons.trophy,'Übungsranglisten','rankings'],
  ['Exercise guide','[data-guide-library]',icons.book,'Übungsanleitung','training'],
  ['Preview tools','[data-preview-tools]',icons.sliders,'Vorschau-Tools','test scenarios screens demo'],
];
let closeSectionLayer = null;
let closeSettingsLayer = null;
let previousPage = 'today';

let accountView=false, accountViewOwner=null, closeAccountLayer=null, settingsScroll=0;
let busy = false;
let signingOut = false;
let authError = '';
let confirmationEmail = '';
let deleting = false;
let applyingUpdate = false;
let exerciseBoardDraft = '';
const MAX_EXERCISE_BOARDS = 8;

export function openSettings() {
  if (currentPage() === 'settings') return;
  settingsSection = '';
  previousPage = currentPage();
  go('settings');
  closeSettingsLayer = pushLayer(() => { closeSettingsLayer = null; leaveSettings(); });
}

function openSettingsSection(section) {
  if (settingsSection) return;
  // Calendar & this week now lives in Customize, on its own tab.
  if (section === 'calendar') { customizeTab = 'calendar'; section = 'appearance'; }
  const page = $('page-settings');
  const scroll = window.scrollY;
  settingsSection = section;
  closeSectionLayer = pushLayer(() => {
    closeSectionLayer = null;
    settingsSection = '';
    renderSettings();
    window.scrollTo(0, scroll);
    page.querySelector('[data-settings-section="' + section + '"]')?.focus({preventScroll:true});
    animateViewArrival(page);
  });
  renderSettings();
  window.scrollTo(0, 0);
  page.querySelector('h1')?.focus({preventScroll:true});
  animateViewArrival(page);
  if (section === 'appearance') loadSharing();
}

// Back where the user came from, on the settings button they used.
function leaveSettings() {
  const wasHere = $('page-settings').contains(document.activeElement);
  go(previousPage);
  if (wasHere) document.querySelector('.page.active [data-open-settings]')?.focus({ preventScroll: true });
}

async function launchFromSettings(open) {
  await closeSectionLayer?.();
  closeSectionLayer = null;
  await closeSettingsLayer?.();
  closeSettingsLayer = null;
  settingsSection = '';
  leaveSettings();
  return open();
}

function closeAccountSettings(fromBack=false) {
  if(!fromBack)closeAccountLayer?.();
  closeAccountLayer=null;accountView=false;accountViewOwner=null;
  renderSettings();window.scrollTo(0,settingsScroll);$('page-settings').querySelector('[data-account-settings]')?.focus({preventScroll:true});
}
function openAccountSettings() {
  if(!account.user || accountView)return;
  settingsScroll=window.scrollY;accountView=true;accountViewOwner=account.user.id;
  closeAccountLayer=pushLayer(()=>closeAccountSettings(true));
  renderSettings();window.scrollTo(0,0);$('page-settings').querySelector('h1')?.focus({preventScroll:true});
  animateViewArrival($('page-settings').querySelector('[data-account-page]'));
}
function renderAccountSettings() {
  const p=account.profile;
  render($('page-settings'),html`<div class="account-full-page" data-account-page>
    <header class="top editor-top" data-view="account-settings"><button type="button" class="icon-btn" data-settings-back aria-label="Back">${icons.back}</button><h1 class="h1-sm" tabindex="-1">${icons.person}<span>${tr('Account settings','Kontoeinstellungen')}</span></h1></header>
    <div class="account-page-identity">${profileAvatar(p?.username,'lg',account.user.id)}<div><strong>${p?.display_name||p?.username||'…'}</strong><small class="muted">@${p?.username||'…'}</small></div><button type="button" class="icon-btn account-name-edit" data-edit-names aria-label="Edit names">${icons.edit}</button></div>
    <div class="card account-security-fields">
      <section class="account-security-field">
        <h2>${icons.envelope}${tr('Email','E-Mail')}</h2>
        <p class="account-value" data-account-email>${account.user.email}</p>
        ${account.user.new_email && account.user.new_email!==account.user.email ? html`<p class="muted small">${tr('Pending confirmation','Bestätigung ausstehend')} · ${account.user.new_email}</p>` : ''}
        <button type="button" class="link-btn" data-change-email aria-label="${tr('Change email','E-Mail ändern')}">${tr('Change','Ändern')}</button>
      </section>
      <section class="account-security-field">
        <h2>${icons.padlock}${tr('Password','Passwort')}</h2><p class="account-value password-mask" aria-label="${tr('Password hidden','Passwort verborgen')}">••••••••</p>
        <button type="button" class="link-btn" data-change-password aria-label="${tr('Change password','Passwort ändern')}">${tr('Change','Ändern')}</button>
      </section>
    </div>
    <div class="account-session-actions"><button type="button" class="btn btn-soft btn-block" data-signout${busyAttr(signingOut)}>${icons.signOut}${tr('Sign out','Abmelden')}</button>${dangerCard()}</div>
  </div>`);
  paintProfileBanners($('page-settings'));
}
async function ownedPrompt(options) {
  const owner=account.user?.id;if(!owner)return null;let off;
  return promptDialog({...options,submit:value=>account.user?.id===owner?options.submit(value,owner):'The account changed. Try again.',onMount(sheet,close){off=listen('gym:account',()=>{if(account.user?.id!==owner)close();});}}).finally(()=>off?.());
}
async function editNames() {
  const owner=account.user?.id;if(!owner)return;let off;
  await openSheet({title:'Edit names',className:'identity-names-sheet',body:html`<div class="list">
    <button type="button" class="row row-btn" data-change-display-name><span class="row-main"><small>Display name</small><b>${account.profile?.display_name||account.profile?.username||''}</b></span>${icons.edit}</button>
    <button type="button" class="row row-btn" data-change-username><span class="row-main"><small>Username</small><b>@${account.profile?.username||''}</b></span>${icons.edit}</button>
  </div>`,onMount(sheet,close){sheet.addEventListener('click',event=>{if(event.target.closest('[data-change-display-name],[data-change-username]'))close();});off=listen('gym:account',()=>{if(account.user?.id!==owner)close();});}}).finally(()=>off?.());
}

export function renderAccountGate() {
  const panel = $('accountGateForm');
  if (account.user && account.ready) { render(panel, ''); return; }
  if (!account.checked || account.user) {
    render(panel, html`<p class="account-gate-status" role="status">${account.status || (account.user ? 'Opening your account…' : 'Checking your sign-in…')}</p>`);
    return;
  }
  if (!cloudConfigured()) {
    render(panel, html`<p class="account-gate-status" role="alert">Sign-in is unavailable in this build.</p>`);
    return;
  }
  const signup = authMode === 'signup';
  // The DOM reconciler matches input types. Mask a revealed field before
  // validation redraws it to keep its value and restore the reveal button.
  const password = panel.querySelector('#entryPassword');
  if (password?.type === 'text') password.type = 'password';
  render(panel, html`<form class="auth account-entry" id="authForm" novalidate>
      <div class="segmented small app-section-tabs" role="tablist" aria-label="Account">
        <button type="button" role="tab" id="auth-tab-signin" aria-controls="authPanel" aria-selected="${!signup ? 'true' : 'false'}" tabindex="${!signup ? '0' : '-1'}" data-auth-mode="signin">${navIcons.crew}<span>Sign in</span></button>
        <button type="button" role="tab" id="auth-tab-signup" aria-controls="authPanel" aria-selected="${signup ? 'true' : 'false'}" tabindex="${signup ? '0' : '-1'}" data-auth-mode="signup">${icons.plus}<span>Create account</span></button>
      </div>
      <div id="authPanel" role="tabpanel" aria-labelledby="auth-tab-${authMode}">
      ${confirmationEmail && !signup ? html`<p class="account-entry-note" role="status"><b>Check your email.</b> Open the link we sent to ${confirmationEmail}, then sign in.</p>` : ''}
      <label class="field entry-input"><span class="sr-only">Email</span>${icons.envelope}<input placeholder="Email address" class="input" name="email" type="email" autocomplete="email" inputmode="email" required></label>
      <div class="field entry-input"><label for="entryPassword" class="sr-only">Password</label>${icons.padlock}
        <input class="input" id="entryPassword" name="password" type="password" minlength="8" autocomplete="${signup ? 'new-password' : 'current-password'}" placeholder="${signup ? 'Password · 8+ characters' : 'Password'}" required>
        <button type="button" data-reveal-password aria-label="Show password" aria-controls="entryPassword">${icons.reveal}</button>
      </div>
      ${signup ? html`<div class="field entry-input"><label for="authUsername" class="sr-only">Username</label><span class="entry-at" aria-hidden="true">@</span><input class="input" id="authUsername" name="username" autocomplete="nickname" autocapitalize="none" spellcheck="false" maxlength="20" placeholder="Username"></div>
        <label class="check-row consent"><span class="check"><input type="checkbox" name="consent"><span>${icons.check}</span></span> <span>I am ${MIN_AGE} or older, or a parent or guardian agreed.</span></label>` : ''}
      <p class="form-error" aria-live="polite">${authError}</p>
      <button class="btn btn-primary btn-block" type="submit"${busyAttr(busy)}>${busy ? (signOutFinishing() ? 'Finishing the last sign-out…' : 'Please wait…') : signup ? 'Create account' : 'Sign in'}${busy ? '' : icons.proceed}</button>
      ${signup ? html`<p class="account-entry-sharing">Public by default. Members can see shared workouts, recent meals and your latest shared weight.</p>` : html`<div class="account-entry-links"><button type="button" class="link-btn" data-forgot>Forgot password?</button>
        <button type="button" class="link-btn" data-resend-confirmation aria-label="Resend confirmation">Resend email</button></div>`}
      </div>
    </form>`);
}

function accountCard() {
  if (!account.user) {
    const id = demoViewer();
    return id ? html`<section class="settings-destinations settings-menu settings-profile">
      <button type="button" class="row row-btn" data-view-my-profile>
        <span>${profileAvatar('You', 'sm', id)}<span class="settings-menu-text"><b>${tr('View my profile','Mein Profil ansehen')}</b>
          <small>${tr('Ranks, workouts and meals','Ränge, Trainings und Mahlzeiten')}</small></span></span>${icons.chevron}
      </button></section>` : '';
  }
  const p = account.profile;
  return html`<section class="card settings-account">
    ${bannerMarkup(account.user.id, 'account-banner-preview')}
    <header class="card-head"><div class="account-identity">${profileAvatar(p?.username, 'lg', account.user.id)}<div class="account-name-copy"><div class="account-name-line"><h2><button type="button" class="account-profile-link" data-view-my-profile>${p?.display_name || p?.username || '…'}</button></h2><button type="button" class="icon-btn account-name-edit" data-edit-names aria-label="Edit names">${icons.edit}</button></div><small class="muted">@${p?.username || '…'}</small></div></div></header>
    <div class="btn-row profile-edit-actions"><button type="button" class="btn btn-soft" data-edit-picture>${icons.camera}${tr('Edit picture','Bild ändern')}</button><button type="button" class="btn btn-soft" data-edit-banner>${icons.image}${tr('Edit banner','Banner ändern')}</button></div>
    <button type="button" class="row row-btn" data-account-settings>${icons.padlock}${tr('Account settings','Kontoeinstellungen')}${icons.chevron}</button>
  </section>`;
}

function selectedExerciseBoards() {
  if (!Array.isArray(state.settings.leaderboardExercises)) return [];
  return [...new Set(state.settings.leaderboardExercises
    .filter((x) => typeof x === 'string')
    .map((x) => x.trim().slice(0, 80))
    .filter(Boolean))].slice(0, MAX_EXERCISE_BOARDS);
}

function exerciseLeaderboardsCard() {
  const selected = selectedExerciseBoards();
  const options = [...new Set([
    ...exerciseNames(state.logs),
    ...Object.values(state.workouts).flatMap((workout) => workout.map((e) => e.name)),
  ])].sort((a, b) => a.localeCompare(b));
  return html`<section class="card" data-key="exercise-leaderboards">
    <div class="card-head"><h2>${icons.trophy}${tr('Exercise leaderboards','Übungsranglisten')}</h2><span class="muted small">${selected.length}/8</span></div>
    <form id="exerciseBoardForm" class="exercise-board-form">
      <label class="field"><span>Add an exercise</span>
        <input class="input" id="exerciseBoardName" value="${exerciseBoardDraft}" maxlength="80" placeholder="Search or type an exercise" autocomplete="off" enterkeyhint="done">
      </label>
      <div id="exerciseBoardSuggestions" class="board-suggestions">${boardSuggestions(exerciseBoardDraft, options)}</div>
      <button class="btn btn-soft btn-block" type="submit"${busyAttr(selected.length >= MAX_EXERCISE_BOARDS)}>${icons.plus} Add exercise leaderboard</button>
    </form>
    ${selected.length ? html`<div class="list" data-key="exercise-board-list">${selected.map((name) => html`
      <div class="row" data-key="exercise-board-${name}"><div class="row-main"><b>${name}</b><small>Best weight</small></div>
        <button type="button" class="icon-btn" data-remove-exercise-board="${name}" aria-label="Remove the ${name} leaderboard">${icons.x}</button></div>`)}</div>` : html`<p class="hint" data-key="no-exercise-boards">No exercise leaderboards yet.</p>`}
  </section>`;
}

function boardSuggestions(value, options = [...new Set([...exerciseNames(state.logs), ...Object.values(state.workouts).flatMap(list => list.map(e => e.name))])]) {
  if (!value.trim()) return '';
  const selected = selectedExerciseBoards();
  return html`${options.filter(name => !selected.includes(name) && name.toLowerCase().includes(value.trim().toLowerCase())).slice(0, 5).map(name => html`<button type="button" class="row row-btn" data-board-suggestion="${name}"><span>${name}</span>${icons.plus}</button>`)}`;
}

function appearancePreview() {
  return html`<div class="preview-slot" data-key="appearance-preview"><div class="appearance-preview">
    <div class="preview-caption"><b>${tr('Preview','Vorschau')}</b><span aria-live="polite" data-current-theme>${currentPreset()?.name || tr('Custom','Individuell')}</span></div>
    <div class="preview-screen" role="img" aria-label="Live theme preview showing a workout badge, streak, button, input field and selected navigation tab">
      <div class="preview-card" aria-hidden="true">
        <div class="preview-workout"><span class="preview-badge">P</span><div class="grow"><b>Push day</b></div><span class="preview-streak">${icons.flame} 3</span></div>
        <div class="preview-controls"><span class="input preview-field">8–12 reps</span><span class="btn btn-primary btn-sm">${icons.check} Done</span></div>
      </div>
      <div class="preview-nav" aria-hidden="true"><span class="preview-tab active">${navIcons.today}<span>Today</span></span><span class="preview-tab">${navIcons.plan}<span>Plan</span></span><span class="preview-tab">${navIcons.stats}<span>Stats</span></span></div>
    </div>
  </div></div>`;
}

// Presets copy their accent into both highlights. Return those matching
// defaults to the CSS fallback and keep independently edited colors.
function setAccent(settings, change) {
  const previous = sanitizeTheme(settings.theme);
  settings.theme = sanitizeTheme({ ...previous, ...change });
  if (previous.color === settings.theme.color) return;
  const preset = THEME_SETS.find(p => p.appearance.theme.color === previous.color);
  if (!preset) return;
  for (const key of ['selectedColor', 'navColor']) {
    if (settings[key] === preset.appearance[key]) delete settings[key];
  }
}

// Only the sample changes while a native color picker is open. The existing
// change handlers commit settings; closing/canceling a picker restores the sample.
function previewColor(input) {
  const preview = $('page-settings')?.querySelector('.preview-screen');
  if (!preview || !/^#[0-9a-f]{6}$/i.test(input.value)) return;
  const set = (name, value) => preview.style.setProperty(name, value);
  const color = input.value;
  if (input.matches('[data-custom-color]')) {
    const sample = {...state.settings};
    setAccent(sample, {preset:'custom', color});
    const t = currentTheme(sample);
    for (const [key, value] of [['--accent', t.accent], ['--accent-soft', t.soft], ['--accent-text', t.text], ['--accent-ink', t.ink]]) set(key, value);
    const selected = sample.selectedColor || t.accent;
    const nav = sample.navColor || selected;
    set('--selected-bg', selected);
    set('--selected-ink', selectionInk(selected, sample.selectedTextColor));
    set('--nav-selected-bg', nav);
    set('--nav-selected-ink', selectionInk(nav, sample.navTextColor));
  }
  const tokens = [
    ['background-color', '--page-bg'], ['surface-color', '--surface'], ['text-color', '--text'],
    ['border-color', '--glow-color'], ['button-text-color', '--button-text'], ['button-color', '--control-bg'],
    ['selected-color', '--selected-bg'], ['selected-text-color', '--selected-ink'], ['input-color', '--field-bg'],
    ['body-color', '--body-color'], ['badge-color', '--badge-bg'], ['streak-color', '--streak-bg'], ['update-color', '--update-bg'],
    ['nav-color', '--nav-selected-bg'], ['nav-text-color', '--nav-selected-ink'],
  ];
  for (const [attribute, token] of tokens) if (input.hasAttribute('data-' + attribute)) set(token, color);
  if (input.matches('[data-surface-color]')) {
    set('--panel-fill', usesClearBackgrounds(state.settings) ? 'transparent' : 'color-mix(in srgb, var(--surface) var(--surface-alpha,100%), transparent)');
    set('--surface-2', 'color-mix(in srgb, var(--surface) 88%, var(--text))');
    set('--surface-3', 'color-mix(in srgb, var(--surface) 78%, var(--text))');
  }
  if (input.matches('[data-text-color]')) { set('--muted', color); set('--dim', color); }
  for (const [attribute, ink] of [['button-color', '--control-ink'], ['badge-color', '--badge-ink'], ['streak-color', '--streak-ink']]) {
    if (input.hasAttribute('data-' + attribute)) set(ink, inkFor(color));
  }
  if (input.matches('[data-selected-color],[data-selected-text-color],[data-nav-color],[data-nav-text-color]')) {
    const s = state.settings;
    const selected = input.matches('[data-selected-color]') ? color : s.selectedColor || currentTheme().accent;
    const ink = selectionInk(selected, input.matches('[data-selected-text-color]') ? color : s.selectedTextColor);
    const nav = input.matches('[data-nav-color]') ? color : s.navColor;
    const navInk = input.matches('[data-nav-text-color]') ? color : s.navTextColor;
    set('--selected-ink', ink);
    set('--nav-selected-ink', nav || navInk ? selectionInk(nav || selected, navInk) : ink);
  }
}

const radio = (on, attrs, label, swatch = '', stop = on) => html`<button type="button" class="chip${on ? ' on' : ''}" role="radio" aria-checked="${on ? 'true' : 'false'}" tabindex="${stop ? '0' : '-1'}"${attrs}>${swatch}${label}</button>`;

// Settings → Customize: one page, four tabs. Every panel stays in the page
// (only the chosen one is shown), so its controls keep their state.
const CUSTOMIZE_TABS = [['theme', 'Theme'], ['background', 'Background'], ['colors', 'Colors'], ['calendar', 'Calendar']];
let customizeTab = 'theme';

// A titled group with a one-line hint (the cards inside each tab).
const customizeGroup = (key, title, hint, body) => html`<section class="card theme-section" data-customize-group="${key}"><h3>${title}</h3>${hint ? html`<p class="hint">${hint}</p>` : ''}${body}</section>`;

function customizeTabs() {
  return html`<div class="section-tabs app-section-tabs customize-tabs" role="tablist" data-section-tabs="appearance" aria-label="Customize sections">${CUSTOMIZE_TABS.map(([id, label]) => html`<button type="button" role="tab" id="customize-tab-${id}" data-key="customize-tab-${id}" data-customize-tab="${id}" aria-controls="customize-panel-${id}" aria-selected="${customizeTab === id ? 'true' : 'false'}" tabindex="${customizeTab === id ? '0' : '-1'}">${({theme:icons.sparkle,background:icons.image,colors:icons.edit,calendar:navIcons.calendar})[id]}<span>${label}</span></button>`)}</div>`;
}

function calendarPanel() {
  const opacity = state.settings.calendarOutline ?? 65;
  return html`${customizeGroup('week', 'This week', 'The week strip at the top of Today.', html`<div class="field"><span id="weekStyleLabel" class="sr-only">This week style</span><div class="chips wrap" role="radiogroup" aria-labelledby="weekStyleLabel">${[['circles', 'Circles and dashes'], ['boxes', 'Boxes']].map(([value, label]) => radio((state.settings.weekStyle === 'boxes' ? 'boxes' : 'circles') === value, raw(` data-week-style="${value}"`), label))}</div></div>`)}
    ${customizeGroup('calendar', 'Calendar', 'How your training calendar shows the days.', html`<div class="field"><span id="calendarViewLabel" class="sr-only">Calendar view</span><div class="chips wrap" role="radiogroup" aria-labelledby="calendarViewLabel">${[['months', 'Monthly'], ['years', 'Compact years']].map(([value, label]) => radio((state.settings.calendarView === 'years' ? 'years' : 'months') === value, raw(` data-calendar-view="${value}"`), label))}</div></div>
      <label class="field nav-opacity-control"><span>Day outlines <output>${opacity}%</output></span><input type="range" data-alpha="calendarOutline" min="0" max="100" value="${opacity}" aria-label="Calendar outline opacity"></label>`)}`;
}

function clashingColors() {
  const s = state.settings;
  return [['selectedColor','selectedTextColor'],['buttonColor','buttonTextColor'],['navColor','navTextColor'],['backgroundColor','textColor']]
    .filter(([fill, ink]) => s[fill] && s[ink] && contrast(s[fill], s[ink]) < 4.5);
}

function appearanceCard() {
  const t = currentTheme();
  const glass = state.settings.navGlass !== false;
  const opacity = navOpacity(state.settings.navOpacity);
  const backgroundColor = state.settings.backgroundColor || (t.shown === 'light' ? '#f5f6f8' : '#0d0e10');
  const surfaceColor = state.settings.surfaceColor || (t.shown === 'light' ? '#ffffff' : '#16181b');
  const textColor = state.settings.textColor || (t.shown === 'light' ? '#14171a' : '#f2f4f6');
  const borderColor = state.settings.borderColor || (t.shown === 'light' ? '#d6dae0' : '#30343a');
  const buttonTextColor = state.settings.buttonTextColor || textColor;
  const fieldColor = t.shown === 'light' ? '#eef0f3' : '#202328';
  const groups = [
    ['Screen', [
      ['background-color', 'backgroundColor', 'Page background', backgroundColor],
      ['surface-color', 'surfaceColor', 'Cards and panels', surfaceColor],
      ['text-color', 'textColor', 'Main text', textColor],
      ['border-color', 'borderColor', 'Glow color', borderColor],
    ]],
    ['Buttons and fields', [
      ['button-color', 'buttonColor', 'Button backgrounds', surfaceColor],
      ['update-color', 'updateColor', 'Update section', surfaceColor],
      ['button-text-color', 'buttonTextColor', 'Button text', buttonTextColor],
      ['input-color', 'inputColor', 'Input borders', fieldColor],
      ['selected-color', 'selectedColor', 'Selected controls', t.accent],
      ['selected-text-color', 'selectedTextColor', 'Selected text', t.ink],
    ]],
    ['Bottom navigation', [
      ['nav-color', 'navColor', 'Highlight', state.settings.selectedColor || t.accent],
      ['nav-text-color', 'navTextColor', 'Active icon', state.settings.navColor ? inkFor(state.settings.navColor) : state.settings.selectedTextColor || (state.settings.selectedColor ? inkFor(state.settings.selectedColor) : t.ink)],
    ]],
    ['Workout, streak and bodygraph', [
      ['body-color', 'bodyColor', 'Body color', '#525d68'],
      ['badge-color', 'badgeColor', 'Workout badges', t.accent],
      ['streak-color', 'streakColor', 'Streak background', t.accent],
    ]],
  ];

  const pick = (attrs, label, value) => html`<label class="color-pick"><input type="color"${raw(attrs)} value="${value}"><span>${label}</span><code class="color-hex" aria-hidden="true">${value.toUpperCase()}</code></label>`;
  const toggle = (attrs, label, on) => html`<label class="toggle"><input type="checkbox"${raw(attrs)}${on ? raw(' checked') : ''}><span>${label}</span></label>`;
  const slider = (key, label, fallback) => html`<label class="field nav-opacity-control"><span>${label} <output>${state.settings[key] ?? fallback}%</output></span><input type="range" min="0" max="100" data-alpha="${key}" value="${state.settings[key] ?? fallback}" aria-label="${label}"></label>`;
  const panel = (id, body) => html`<div class="customize-panel" role="tabpanel" id="customize-panel-${id}" data-customize-panel="${id}" aria-labelledby="customize-tab-${id}"${customizeTab === id ? '' : raw(' hidden')}>${body}</div>`;

  const themePanel = html`${customizeGroup('themes', tr('Themes','Designs'), tr('Tap a theme to apply it.','Tippe auf ein Design, um es anzuwenden.'), html`${toggle(' data-glass-look', tr('Glass look','Glasoptik'), usesGlassSurfaces(state.settings))}
      ${themeGrid()}
      <button type="button" class="btn btn-soft" data-reset-appearance>Reset appearance</button>`)}
    ${customizeGroup('saved', 'Your themes', 'Themes save colors and surface styles. Bottom bar opacity and glass, badge visibility and calendar outlines stay separate.', savedThemes())}
    <details class="card theme-section accent-options" data-customize-group="accent"${accentOpen ? raw(' open') : ''}><summary>Accent color</summary>
      <p class="hint">Buttons, highlights and selected tabs.</p>
      <div class="field"><span id="colorLabel" class="sr-only">Accent colors</span>
      <div class="chips wrap" role="radiogroup" aria-labelledby="colorLabel">${PRESETS.map((p, i) => radio(t.preset === p.id, raw(` data-preset="${p.id}"`), p.name, html`<span class="swatch" data-swatch="${p.id}" aria-hidden="true"></span>`, t.preset === p.id || (t.preset === 'custom' && i === 0)))}</div>
      <label class="color-pick"><input type="color" data-custom-color value="${t.preset === 'custom' ? t.color : t.accent}"><span>Your own color${t.preset === 'custom' ? ' (chosen)' : ''}</span><code class="color-hex" aria-hidden="true">${String(t.preset === 'custom' ? t.color : t.accent).toUpperCase()}</code></label>
    </div></details>
    ${sharedThemesPanel()}`;

  const appearanceSelect = (key, label) => formChoice(label, key, Object.entries(APPEARANCE_CHOICES[key]),
    state.settings[key], html` data-appearance-choice="${key}"`);
  const gradient = state.settings.wallpaperGlass ?? usesGlassSurfaces(state.settings);
  const backgroundPanel = html`
    ${customizeGroup('glass', 'Glass, outlines and stars', '', html`
      ${toggle(' data-glass-surfaces', 'Glass surfaces', usesGlassSurfaces(state.settings))}
      ${toggle(' data-wallpaper-toggle="clearBackgrounds"', 'Clear interface backgrounds', usesClearBackgrounds(state.settings))}
      ${toggle(' data-wallpaper-toggle="keepOutlines"', 'Keep outlines', keepsOutlines(state.settings))}
      ${toggle(' data-wallpaper-toggle="starBackground"', 'Animated stars', state.settings.starBackground !== false)}`)}
${customizeGroup('wallpaper', 'Wallpaper', '', html`
      ${toggle(' data-wallpaper-toggle="wallpaperGlass"', 'Gradient wallpaper', gradient)}
      <div class="wallpaper-palette">
        ${pick(' data-wallpaper-color="backgroundColor"', gradient ? 'Start color' : 'Solid wallpaper color', backgroundColor)}
        ${gradient ? html`${pick(' data-wallpaper-color="wallpaperMiddle"', 'Second color', state.settings.wallpaperMiddle || surfaceColor)}
          ${toggle(' data-wallpaper-toggle="thirdWallpaperColor"', 'Third color', state.settings.thirdWallpaperColor)}
          ${state.settings.thirdWallpaperColor ? pick(' data-wallpaper-color="wallpaperEnd"', 'End color', state.settings.wallpaperEnd || t.accent) : ''}` : ''}
      </div>
      ${gradient ? appearanceSelect('wallpaperAngle','Gradient direction') : ''}`)}
    ${customizeGroup('button-finish', 'Buttons and workout controls', '', html`
      ${appearanceSelect('buttonFinish','Button finish')}
      ${['tinted','glass'].includes(state.settings.buttonFinish) ? slider('buttonAlpha', 'Button opacity', 55) : ''}
      ${appearanceSelect('workoutDock','Workout controls layout')}`)}
    ${customizeGroup('opacity', 'Opacity and glow', 'How much of the wallpaper shows through.', html`
      ${slider('surfaceAlpha', 'Surface opacity', 77)}
      ${slider('outlineAlpha', 'Button glow', buttonGlow(state.settings))}
      ${toggle(' data-wallpaper-toggle="clearBadgeBackgrounds"', 'Clear Plan and leaderboard icon backgrounds', state.settings.clearBadgeBackgrounds !== false)}`)}
    ${customizeGroup('nav', 'Bottom bar', 'The tab bar at the bottom of the screen.', html`
      ${toggle(' data-nav-glass', 'Glass bottom bar', glass)}
      <label class="field nav-opacity-control"><span>Bottom bar opacity <output>${opacity}%</output></span><input type="range" min="${MIN_NAV_OPACITY}" max="100" step="1" value="${opacity}" data-nav-opacity aria-label="Bottom navigation opacity"${glass ? '' : raw(' disabled')}></label>`)}
    ${customizeGroup('device', 'This device', '', html`
      ${toggle(' data-visual-effects', 'Full visual effects on this device', fullVisualEffects())}
      <div class="motion-preference"><p class="hint">Reduce Motion is on. Animations are paused.</p>
        <button type="button" class="link-btn" data-allow-motion>Play animations on this device</button></div>`)}`;

  const colorsPanel = html`${customizeGroup('colors', 'Colors by element', 'Open a group and tap a circle. The preview shows the change.', html`<div class="customize-colors" data-key="customize-colors">
      ${groups.map(([title, colors]) => html`<details class="color-group" data-color-group="${title}"${openColorGroups.has(title) ? raw(' open') : ''}><summary>${title}</summary>
        <div class="background-color-controls">${colors.map(([attribute, key, label, fallback]) => html`<label class="color-pick"><input type="color"${raw(' data-' + attribute)} aria-label="${title === 'Bottom navigation' ? 'Bottom navigation ' + label.toLowerCase() : label === 'Input fields' ? 'Input fields and set controls' : label === 'Workout badges' ? 'Workout letter badges' : label}" value="${state.settings[key] || fallback}"><span>${label}</span><code class="color-hex" aria-hidden="true">${(state.settings[key] || fallback).toUpperCase()}</code></label>`)} </div></details>`)}
    </div>`)}
    ${customizeGroup('reset', 'Start over', 'Back to the theme’s own colors, wallpaper and opacity.', html`<button type="button" class="btn btn-soft btn-sm reset-colors" data-reset-background>Reset custom colors</button>`)}`;

  return html`<section class="card" data-key="appearance">
    ${customizeTab === 'calendar' ? '' : appearancePreview()}
    ${clashingColors().length ? html`<button type="button" class="link-btn" data-readable>Use readable text</button>` : ''}
    ${panel('theme', themePanel)}
    ${panel('background', backgroundPanel)}
    ${panel('colors', colorsPanel)}
    ${panel('calendar', calendarPanel())}
  </section>`;
}


function currentPreset() {
  return activePalette(state.settings);
}

function themeGrid() {
  const active = currentPreset();
  return html`<div class="theme-grid">${PALETTES.map(p => html`
    <button type="button" class="theme-tile" data-key="preset-${p.id}" data-theme-set="${p.id}" aria-pressed="${active===p?'true':'false'}">
      <span class="theme-palette" data-theme-swatch="${p.id}" aria-hidden="true"></span>
      <b>${p.name}</b>
    </button>`)}</div>`;
}

function savedThemes() {
  const presets = cleanThemePresets(state.settings.themePresets);
  return html`${presets.length ? html`<div class="theme-presets">${presets.map(p => html`<div class="theme-preset-row" data-key="preset-${p.id}"><button type="button" class="btn btn-soft theme-preset-name" data-use-theme="${p.id}">${p.name}</button>${account.user ? html`<button type="button" class="icon-btn" data-share-theme="${p.id}" aria-label="Share ${p.name}">${icons.share}</button>` : ''}<button type="button" class="icon-btn" data-delete-theme="${p.id}" aria-label="Delete preset ${p.name}">${icons.trash}</button></div>`)}</div>` : ''}
    <button type="button" class="btn btn-soft btn-sm" data-save-theme>${icons.plus} Save current theme</button>`;
}

function trainingCard() {
  return html`<section class="card" data-key="training">
    <h2 tabindex="-1">Training</h2>
    <button type="button" class="row row-btn" data-guide-library>${icons.book}<span>${tr('Exercise guide','Übungsanleitung')}</span>${icons.chevron}</button>
    <label class="toggle"><input type="checkbox" role="switch" data-training-pref="weighInReminder"${state.settings.weighInReminder !== false ? ' checked' : ''}><span>${icons.scale}${tr('Weigh-in reminder after a workout','Nach dem Training ans Wiegen erinnern')}</span></label>
    <label class="toggle"><input type="checkbox" role="switch" data-rest-timers${state.settings.restTimers !== false ? ' checked' : ''}><span>${icons.clock}${tr('Rest timers','Pausentimer')}</span></label>
  </section>`;
}

function backupRange(range) {
  const format = new Intl.DateTimeFormat(tr('en-GB','de-AT'), {dateStyle:'medium'});
  return [...new Set(range)].map(day => format.format(new Date(day+'T12:00:00'))).join(' – ');
}

function backupCard() {
  const switched = !!readText(KEYS.switchBackup);
  const dates = Object.keys(state.logs).sort();
  const metrics = [
    [icons.list, tr('Routines','Pläne'), Object.keys(state.workouts).length],
    [icons.dumbbell, tr('Workouts','Trainings'), dates.reduce((sum,d) => sum + state.logs[d].length, 0)],
    [icons.scale, tr('Weigh-ins','Wiegedaten'), state.weights.length],
  ];
  return html`<section class="card workout-backup" data-key="backup">
    <h2>${icons.dumbbell}${tr('Workout backup','Trainingssicherung')}</h2>
    <p class="muted small">${tr('On this device','Auf diesem Gerät')}${dates.length ? ' · '+backupRange([dates[0],dates.at(-1)]) : ''}</p>
    <dl class="backup-metrics">${metrics.map(([icon,label,value]) => html`<div><dt>${icon}${label}</dt><dd>${value}</dd></div>`)}</dl>
    <div class="btn-row">
      <button type="button" class="btn btn-primary" data-backup-file>${icons.download}${tr('Save file','Speichern')}</button>
      <button type="button" class="btn btn-soft" data-backup-copy>${icons.copy}${tr('Copy','Kopieren')}</button>
    </div>
    <button type="button" class="row row-btn" data-restore aria-label="${tr('Restore','Wiederherstellen')}" aria-describedby="restore-note">
      ${icons.rotate}<span class="row-main"><b>${tr('Restore','Wiederherstellen')}</b><small id="restore-note">${tr('Review a file or pasted backup first.','Datei oder eingefügten Text zuerst prüfen.')}</small></span>${icons.chevron}
    </button>
    ${account.user && account.ready ? html`<button type="button" class="row row-btn" data-sync-schedule><span>${navIcons.calendar} ${tr('Sync schedule & calendar','Plan und Kalender synchronisieren')}</span> ${icons.chevron}</button>` : ''}
    ${switched ? html`<p class="hint">${tr('A copy from before the account switch is available.','Eine Kopie vor dem Kontowechsel ist verfügbar.')} <button type="button" class="link-btn inline" data-switch-backup>${tr('Save it as a file','Als Datei speichern')}</button></p>` : ''}
  </section>`;
}

function dangerCard() {
  return account.user ? html`<button type="button" class="btn btn-danger" data-delete-account${busyAttr(deleting)}>${icons.trash}${deleting ? tr('Deleting…','Wird gelöscht…') : tr('Delete account','Konto löschen')}</button>` : '';
}

function setAuthError(message) {
  authError = message;
  renderAccountGate();
}

function settingsSectionBody(section) {
  if (section === 'appearance') return html`${customizeTabs()}${appearanceCard()}`;
  if (section === 'language') return html`<div class="card language-options" role="radiogroup" aria-label="${tr('Language','Sprache')}">
    ${[['en','English'],['de','Deutsch (Österreich)']].map(([value,label])=>html`
      <label class="language-choice">
        <input type="radio" name="language" data-language value="${value}" ${(state.settings.language || 'en') === value ? raw('checked') : ''}>
        <span lang="${value}">${label}</span>${icons.check}
      </label>`)}
  </div>`;
  if (section === 'training') return html`${trainingCard()}${equipmentSettings()}${account.user ? exerciseLeaderboardsCard() : ''}`;
  if (section === 'backup') return html`
    ${account.user && account.ready && account.status ? html`<p class="muted small" role="status" data-account-sync>${account.status}</p>` : ''}
    ${backupCard()}${foodBackupControls()}`;
  if (section === 'privacy') {
    const web = previewWeb(), support = updateAlertsSupport();
    const visible = account.profile?.public_profile !== false;
    const toggle = (key, checked, title, hint) => html`
      <label class="toggle" data-key="privacy-${key}">
        <span><b id="privacy-${key}">${title}</b>${hint ? html`<small id="hint-${key}">${hint}</small>` : ''}</span>
        <input type="checkbox" data-${key} aria-labelledby="privacy-${key}"${hint ? html` aria-describedby="hint-${key}"` : ''}${checked ? raw(' checked') : ''}>
      </label>`;
    return html`<div class="settings-privacy" data-key="privacy-options">
      <section class="card" aria-labelledby="sharing-title">
        <h2 id="sharing-title">${icons.users}${tr('Sharing','Freigaben')}</h2>
        ${toggle('public-profile', visible, tr('Public profile','Öffentliches Profil'), visible
          ? tr('Anyone signed in can find and view your profile.','Alle angemeldeten Mitglieder können dein Profil finden und ansehen.')
          : tr('Only friends can see your profile. You can still invite others.','Nur Freunde sehen dein Profil. Du kannst weiterhin andere einladen.'))}
        ${toggle('score-sharing', account.profile?.share_scores === true, tr('Join friends leaderboard','An der Rangliste teilnehmen'),
          tr('Accepted friends see your rank, workouts and completed set totals.','Freunde sehen deinen Rang, deine Trainings und die Zahl abgeschlossener Sätze.'))}
        ${toggle('share-weight', account.profile?.share_latest_weight === true, tr('Share latest weigh-in','Letztes Gewicht teilen'),
          tr('Share your most recent weight with accepted friends.','Teile nur dein letztes Gewicht mit Freunden.'))}
        ${toggle('chat-history', sharesFood(), tr('Share with Gemini','Mit Gemini teilen'),
          tr('Include recent foods and portions in meal scans and chats.','Letzte Lebensmittel und Portionen bei Scans und Chats einbeziehen.'))}
      </section>
      <section class="card" aria-labelledby="reminders-title">
        <h2 id="reminders-title">${icons.clock}${tr('Reminders','Erinnerungen')}</h2>
        <div class="privacy-workout">
          <label for="workout-reminder">${tr('Workout reminder','Trainingserinnerung')}</label>
          <input class="input" type="time" id="workout-reminder" data-alert-time="trainingReminder" aria-describedby="hint-training" value="${state.settings.trainingReminder || ''}">
          <button type="button" class="link-btn" data-clear-training aria-label="${tr('Turn off workout reminders','Trainingserinnerungen ausschalten')}">${tr('Turn off','Ausschalten')}</button>
        </div>
        <small id="hint-training">${tr('On scheduled workout days while the app is open.','An Trainingstagen bei geöffneter App.')}</small>
        ${toggle('meal-reminders', state.settings.mealReminders === true, tr('Meal reminders','Mahlzeitenerinnerungen'),
          tr('For unlogged meals while the app is open.','Bei geöffneter App an fehlende Mahlzeiten erinnern.'))}
        <div class="privacy-hours">
          ${[['quietStart',tr('Quiet from','Ruhe ab')],['quietEnd',tr('Until','Bis')]].map(([key,title])=>html`
            <label class="field"><span>${title}</span>
              <input class="input" type="time" data-alert-time="${key}" aria-describedby="hint-quiet" value="${state.settings[key] || ''}">
            </label>`)}
        </div>
        <small id="hint-quiet">${web
          ? tr('Quiet hours mute reminders, gym invites and friend requests.','Ruhezeiten gelten für Erinnerungen, Studioeinladungen und Freundschaftsanfragen.')
          : tr('Quiet hours apply to workout and meal reminders only.','Ruhezeiten gelten nur für Trainings- und Mahlzeitenerinnerungen.')}</small>
      </section>
      <section class="card" aria-labelledby="notifications-title">
        <h2 id="notifications-title">${icons.announcement}${tr('Notifications','Mitteilungen')}</h2>
        ${toggle('recap-alerts',recapAlertsOn(),tr('Monthly recap','Monatsrückblick'),
          tr('When you open the app after a month of training.','Beim Öffnen der App nach einem Trainingsmonat.'))}
        ${web ? toggle('request-alerts', requestAlertsOn(), tr('Friend requests','Freundschaftsanfragen'),
          support.supported ? tr('New requests and acceptances, even with the app closed.','Neue Anfragen und Zusagen auch bei geschlossener App.') : support.hint) : ''}
        ${toggle('date-alerts', dateAlertsOn(), tr('Friends’ gym dates','Studiotreffen mit Freunden'),
          web ? tr('Get gym invites and see who accepts yours.','Erhalte Einladungen und sieh, wer deine annimmt.') : '')}
        ${toggle('update-alerts', updateAlertsOn(), tr('App updates','App-Updates'),
          web || support.supported ? tr('Know when a new version is available.','Erfahre, wenn eine neue Version verfügbar ist.') : support.hint)}
      </section>
    </div>`;
  }
  return html`
    <div class="notice update-notice" data-key="update"><div class="update-row"><span class="update-version" aria-label="Current version ${APP_VERSION}">v${APP_VERSION}</span>${storeUpdateLink() ? html`<a class="btn btn-primary btn-sm" data-apply-android-update href="${storeUpdateLink().url}" target="_blank" rel="noopener">${storeUpdateLink().title}</a>` : html`<button type="button" class="btn btn-primary btn-sm" data-apply-update${busyAttr(applyingUpdate)}>${applyingUpdate ? 'Working…' : updateOffer()?.action || 'Install latest update'}</button>`}</div>
      ${previewBuilds() ? html`<small data-preview-builds>${previewBuilds()}</small>` : ''}</div>
    ${isNativeApp() ? '' : html`<div class="notice install-apk-notice" data-key="install-apk"><div class="install-apk-row"><span class="install-apk-copy"><b>Android app</b><small class="muted">Install Gym Tracker on an Android phone. It updates itself.</small></span><a class="btn btn-primary btn-sm" data-install-apk href="${APK_URL}" rel="noopener">Install APK</a></div></div>`}
    <section class="settings-destinations settings-menu" aria-label="Help and release notes" data-key="app-help">
      ${hasPlanUpdateTour() ? html`<button type="button" class="row row-btn" data-plan-update-tour><span>${icons.sparkle} What’s new in ${PLAN_UPDATE_VERSION}</span>${icons.chevron}</button>` : ''}
      <button type="button" class="row row-btn" data-patch-notes><span>${icons.label} Patch notes</span>${icons.chevron}</button>
      <button type="button" class="row row-btn" data-show-tutorial><span>${navIcons.plan} Show the app tour</span>${icons.chevron}</button>
    </section>`;
}

function sectionHint(id, fallback) {
  if (id === 'app') return `v${APP_VERSION} · ${tr('Patch notes and tours','Änderungen und Einführung')}`;
  if (id !== 'appearance') return fallback;
  return [currentPreset()?.name || tr('Custom theme','Eigenes Design'),
    usesGlassSurfaces(state.settings) && tr('Glass','Glas'),
    usesClearBackgrounds(state.settings) && tr('Clear backgrounds','Transparente Flächen'),
  ].filter(Boolean).join(' · ');
}

function settingsMatches(value) {
  const query = value.trim().toLowerCase();
  if (!query) return '';
  const matches = settingsLinks.flatMap(([label,selector,icon,de,keywords],index) => {
    if (!account.user && ['[data-settings-section="privacy"]','[data-account-settings]','#exerciseBoardName'].includes(selector)) return [];
    if (selector === '[data-view-my-profile]' && !account.user && !demoViewer()) return [];
    if (selector === '[data-preview-tools]' && !previewDemosEnabled) return [];
    if (![label,de,keywords].join(' ').toLowerCase().includes(query)) return [];
    return [html`<button type="button" class="row row-btn" data-settings-jump="${index}">${icon}<span>${tr(label,de)}</span>${icons.chevron}</button>`];
  });
  if (query.length >= 2) {
    for (const preset of PALETTES.filter(item => item.name.toLowerCase().includes(query) || item.id.replaceAll('-', ' ').includes(query))) {
      matches.push(html`<button type="button" class="row row-btn" data-find-theme="${preset.id}"><span class="theme-palette" data-theme-swatch="${preset.id}" aria-hidden="true"></span><span>${tr('Theme','Design')} · ${preset.name}</span>${icons.chevron}</button>`);
    }
  }
  return matches.length ? matches : tr('No matching settings','Keine passenden Einstellungen');
}

export function renderSettings() {
  if(accountView && account.user?.id!==accountViewOwner){closeAccountLayer?.();closeAccountLayer=null;accountView=false;accountViewOwner=null;}
  if (settingsSection === 'privacy' && !account.user) {
    closeSectionLayer?.();
    closeSectionLayer = null;
    settingsSection = '';
  }
  document.body.classList.toggle('account-settings-open',accountView);
  if(accountView){renderAccountSettings();return;}
  const accentDetails = $('page-settings').querySelector('.accent-options');
  if (accentDetails) accentOpen = accentDetails.open;
  const accountKey = document.activeElement?.closest?.('#page-settings [data-key^="account-"], #page-settings [data-key="danger"]')?.dataset.key;
  const section = SETTINGS_SECTIONS.find(([id]) => id === settingsSection && (id !== 'privacy' || account.user));
  // A background refresh can arrive between typing a query and tapping its result.
  const search = $('page-settings').querySelector('[data-search-settings]')?.value || '';
  render($('page-settings'), section ? html`
    <header class="top editor-top" data-view="${settingsSection === 'appearance' ? 'customize' : settingsSection}"><button type="button" class="icon-btn" data-settings-back aria-label="Back">${icons.back}</button><h1 class="h1-sm" tabindex="-1">${section[3]}<span>${section[0] === 'backup' ? tr('Backup & recovery','Sicherung & Wiederherstellung') : tr(section[1],sectionDE[section[0]][0])}</span></h1></header>
    ${settingsSectionBody(settingsSection)}
  ` : html`
    <header class="top editor-top" data-view="settings"><button type="button" class="icon-btn" data-settings-back aria-label="Back">${icons.back}</button>
      <div class="grow"><h1 class="h1-sm">${icons.settings}<span>${tr('Settings','Einstellungen')}</span></h1></div></header>
    <div data-key="settings-search" class="settings-search">${icons.search}
      <input class="input" type="search" aria-label="${tr('Search settings','Einstellungen suchen')}" placeholder="${tr('Search settings','Einstellungen suchen')}" autocomplete="off" data-search-settings>
      <div data-search-results aria-live="polite">${settingsMatches(search)}</div>
    </div>
    <div data-key="account-${account.user ? 'in' : 'out'}">${accountCard()}</div>
    ${previewDemoProfile ? html`<p class="muted small" data-key="demo-alerts">${icons.announcement}${tr('Demo alerts appear in the app. Sign in on the main Preview phone for push alerts.','Demo-Hinweise erscheinen in der App. Für Push-Mitteilungen melde dich auf dem ersten Preview-Gerät an.')}</p>` : ''}
    ${account.user && isAppOwner() ? html`<section class="settings-destinations" aria-labelledby="owner-title" data-key="owner-tools"><h2 id="owner-title">Owner</h2>
      <button type="button" class="row row-btn" data-owner-tools><span>${icons.users} Manage members</span> ${icons.chevron}</button></section>` : ''}
    ${preferenceCard()}
    <section class="settings-destinations settings-menu" aria-label="Settings sections" data-key="settings-menu">
      ${SETTINGS_SECTIONS.filter(([id]) => id !== 'privacy' || account.user).map(([id,title,help,icon]) => html`
        <button type="button" class="row row-btn" data-settings-section="${id}" data-key="settings-${id}"><span>${icon}<span class="settings-menu-text"><b>${tr(title,sectionDE[id][0])}</b><small>${sectionHint(id,tr(help,sectionDE[id][1]))}</small></span></span>${icons.chevron}</button>`)}
      ${previewDemosEnabled ? html`<button type="button" class="row row-btn" data-preview-tools data-key="preview-tools" aria-haspopup="dialog">
        <span>${icons.sliders}<span class="settings-menu-text"><b>${tr('Preview tools','Vorschau-Tools')}</b><small>${tr('Test screens and scenarios','Ansichten und Szenarien testen')}</small></span></span>${icons.chevron}
      </button>` : ''}
    </section>`);
  // Color dots as they are shown in this theme (set through the CSS object model; inline styles are blocked).
  const shown = currentTheme().shown;
  $('page-settings').querySelectorAll('[data-swatch]').forEach((el) => { el.style.setProperty('background', themeColors({ preset: el.dataset.swatch }, shown).accent); });
  paintPaletteSwatches($('page-settings'));
  paintProfileBanners($('page-settings'));
  // Signed in or out from within the account card: focus its new heading.
  const card = $('page-settings').querySelector('[data-key^="account-"]');
  if (accountKey && card && card.dataset.key !== accountKey) {
    const h = card.querySelector('h2') || card.querySelector('[role=tab][tabindex="0"]');
    if (h) { if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
}

function backupText() {
  return makeBackup((k) => previewStorage.getItem(k), APP_VERSION);
}

function download(text, name) {
  const blob = new Blob([text], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function backupMetadata(file) {
  const date = file.createdAt ? new Date(file.createdAt).toLocaleString(tr('en-GB','de-AT'), {dateStyle:'medium',timeStyle:'short'})
    : tr('Date unknown','Datum unbekannt');
  const version = file.version === 'switch' ? tr('Account switch','Kontowechsel') :
    file.version ? 'v'+file.version.replace(/^v(?=\d)/i,'') : tr('Version unknown','Version unbekannt');
  return [file.legacy && tr('Older format','Älteres Format'),date,version].filter(Boolean).join(' · ');
}

function backupItem(group, {key,before,after}) {
  const value = after ?? before;
  const pair = format => [before,after].filter(v => v !== undefined).map(format).filter((v,i,a) => !i || v !== a[i-1]).join(' → ');
  if (group === 'workouts') return pair(row => row.date+' · '+row.session.day);
  if (group === 'weights') return key+' · '+pair(kg => kg+' kg');
  if (group === 'routines') return key+' · '+pair(list => list.length+' '+
    (list.length === 1 ? tr('exercise','Übung') : tr('exercises','Übungen')));
  if (group === 'schedule') {
    const days = tr(['Mon','Tue','Wed','Thu','Fri','Sat','Sun'], ['Mo','Di','Mi','Do','Fr','Sa','So']);
    if (days[key]) return days[key]+' · '+pair(name => name);
    if (key === 'rotation') return 'Rotation · '+pair(row => row.cycle.map(name => name || tr('Rest','Pause')).join(' / '));
    if (key === 'weekPlan') return tr('Dated weeks','Geplante Wochen');
    if (key === 'history') return tr('Schedule history','Planverlauf');
    return tr('Rest day image','Bild für Ruhetage');
  }
  // No raw object dumps, private values or unknown setting contents.
  const label = key.replace(/([a-z])([A-Z])/g,'$1 $2').replace(/^./, c => c.toUpperCase());
  if (['language','weightUnit','restSound','weightStep','navOpacity'].includes(key) &&
      [before,after].every(v => v === undefined || typeof v === 'string' || typeof v === 'number')) {
    return label+' · '+pair(v => String(v));
  }
  if (typeof value === 'boolean' && [before,after].every(v => v === undefined || typeof v === 'boolean')) {
    return label+' · '+pair(v => v ? tr('On','An') : tr('Off','Aus'));
  }
  return label;
}

const comparisonBatch = 20;
function comparisonItems(key, rows, offset = 0) {
  return html`${rows.slice(offset,offset+comparisonBatch).map(row => html`<li><bdi>${backupItem(key,row)}</bdi></li>`)}`;
}

function backupChanges(key, group, title, icon) {
  const kinds = [
    ['added',tr('New','Neu'),icons.plus],['missing',tr('Missing','Fehlend'),icons.minus],
    ['changed',tr('Changed','Geändert'),icons.edit],['same',tr('Unchanged','Unverändert'),icons.check],
  ];
  const changed = kinds.slice(0,3).filter(([id]) => group[id].length);
  const summary = changed.map(([id,label]) => group[id].length+' '+label.toLowerCase()).join(' · ');
  const mode = {weekly:tr('Weekly','Wöchentlich'),rotation:'Rotation',weekPlan:tr('By week','Nach Woche'),freestyle:tr('Freestyle','Frei')};
  const notes = [];
  if (group.ranges) {
    const [local, backup] = group.ranges.map(backupRange);
    if (local && local !== backup) notes.push(tr('Device','Gerät')+' · '+local);
    if (backup) notes.push(tr('Backup','Sicherung')+' · '+backup);
  }
  if (group.modes) notes.push([...new Set(group.modes.map(id => mode[id]))].join(' → ')+' · '+tr('Days per week','Tage pro Woche'));
  return html`<details data-backup-group="${key}">
    <summary>${icon}<span><b>${title}</b><small>${summary || tr('No changes','Keine Änderungen')}</small></span>
      <strong>${group.local} → ${group.backup}</strong>${icons.down}</summary>
    ${notes.map(note => html`<p>${note}</p>`)}
    ${kinds.map(([id,label,mark]) => {
      const rows = group[id];
      if (!rows.length) return '';
      return html`<div class="backup-changes"><b>${mark}${label} · ${rows.length}</b>
        <ul>${comparisonItems(key,rows)}</ul>
        ${rows.length > comparisonBatch ? html`<button type="button" class="link-btn" data-more-changes="${id}">${tr('Show more','Mehr anzeigen')}</button>` : ''}
      </div>`;
    })}
    ${!changed.length && !group.same.length ? html`<p>${tr('Empty on both sides.','Auf beiden Seiten leer.')}</p>` : ''}
  </details>`;
}

function restoreWarning(signedIn) {
  return signedIn
    ? tr('At the next sync, these routines and this schedule replace your synced plan, including newer edits. Workouts already in your account merge back in.',
      'Bei der nächsten Synchronisierung ersetzen die Pläne und Termine auch neuere Änderungen im Konto. Gespeicherte Trainings aus dem Konto werden wieder zusammengeführt.')
    : tr('Your food diary stays separate. Save a copy before replacing your workout data.',
      'Das Ernährungstagebuch bleibt erhalten.');
}

function backupReview(file, signedIn) {
  const {routines, workouts, weights, schedule, settings} = file.groups;
  return html`<div data-backup-review>
    <p class="sheet-text">${tr('Device → Backup','Gerät → Sicherung')}</p>
    <p class="muted small">${tr('Missing items will be removed from this device.','Fehlende Einträge werden lokal entfernt.')}</p>
    <div class="backup-diff">
      ${backupChanges('routines', routines, tr('Routines','Pläne'), icons.list)}
      ${backupChanges('workouts', workouts, tr('Workouts','Trainings'), icons.dumbbell)}
      ${workouts.ranges[1].length ? html`<p class="backup-dates">${backupRange(workouts.ranges[1])}</p>` : ''}
      ${backupChanges('weights', weights, tr('Body weight','Körpergewicht'), icons.scale)}
      ${backupChanges('schedule', schedule, tr('Scheduled days','Trainingstage'), navIcons.calendar)}
      ${backupChanges('settings', settings, tr('Settings','Einstellungen'), icons.sliders)}
    </div>
    <button type="button" class="btn btn-soft" data-safety-backup>${icons.download}${tr('Save safety copy','Sicherheitskopie speichern')}</button>
    <p class="backup-warning">${signedIn ? icons.cloud : icons.shield}<span>${restoreWarning(signedIn)}</span></p>
  </div>`;
}

// Never call the session readers here. They can migrate drafts or expire a
// running timer. Only an explicit workout action may clear those records.
const replacedKeys = [...BACKUP_KEYS, KEYS.sync, KEYS.accountSettings, KEYS.planBase,
  KEYS.planIntents, KEYS.planSafety, KEYS.trustedSnapshot];
const recoveryKeys = [...replacedKeys, KEYS.drafts, KEYS.draft, KEYS.active, KEYS.signingOut];
const recoveryOwner = () => JSON.stringify([previewDemoProfile?.id, account.user?.id, account.ready, state.sync.accountId]);
const runningWorkout = () => document.body.classList.contains('session-open') || !!previewStorage.getItem(KEYS.active);
const finishWorkoutFirst = () => tr('Finish or safely exit the active workout before restoring. Your draft is unchanged.',
  'Beende zuerst das laufende Training. Dein Entwurf bleibt erhalten.');
const staleBackup = () => tr('Your account or local data changed. Open Restore again to review the latest copy.',
  'Konto oder lokale Daten wurden geändert. Öffne die Wiederherstellung erneut.');
function assertCurrentBackup({owner, local}) {
  const id = account.user?.id;
  const owners = [state.sync.accountId, JSON.parse(local[KEYS.sync])?.accountId, JSON.parse(local[KEYS.accountSettings])?.owner];
  if (owner !== recoveryOwner() || signOutFinishing() || (id && (!account.ready || owners.some(value => value && value !== id))) ||
      recoveryKeys.some(key => previewStorage.getItem(key) !== local[key])) throw new Error(staleBackup());
}

function recoveryError(sheet, message) {
  const status = sheet.querySelector('.form-status');
  status.textContent = message;
  status.tabIndex = -1;
  status.focus();
}

async function chooseWorkoutBackup(snapshot) {
  return openSheet({
    title:tr('Restore workouts','Training wiederherstellen'), className:'backup-source', navigation:'close',
    body:html`<button type="button" class="btn btn-soft" data-choose-backup>${icons.upload}${tr('Choose file','Datei auswählen')}</button>
      <input type="file" id="restoreFile" accept="application/json,.json,.txt" hidden>
      <label class="field"><span>${icons.copy}${tr('Or paste backup text','Oder Sicherungstext einfügen')}</span>
        <textarea class="input" name="paste" rows="4" spellcheck="false" autocomplete="off" autocapitalize="off" placeholder="{&quot;app&quot;:&quot;tracker&quot;…"></textarea>
      </label>
      <button type="button" class="link-btn" data-open-food-backup>${navIcons.diet}${tr('Go to Food backup','Zur Ernährungssicherung')}</button>`,
    actions:[{label:html`${icons.reveal}${tr('Preview','Vorschau')}`,tone:'primary'}],
    onMount(sheet,finish) {
      const field = sheet.querySelector('textarea');
      const picker = sheet.querySelector('#restoreFile');
      const preview = sheet.querySelector('[data-sheet-action]');
      preview.dataset.previewBackup = '';
      const closed = () => !sheet.isConnected || !!sheet.closest('[inert]');
      const inspect = text => {
        if (closed()) return;
        try {
          assertCurrentBackup(snapshot);
          if (!text.trim()) throw new Error(tr('Choose a file or paste a backup first.','Wähle eine Datei oder füge eine Sicherung ein.'));
          finish(inspectWorkoutBackup(text,snapshot.local));
        } catch (error) {
          recoveryError(sheet,tr(error.message,'Diese Sicherung kann nicht gelesen werden. Prüfe die Datei und öffne die Wiederherstellung erneut.'));
        }
      };
      preview.onclick = () => inspect(field.value);
      sheet.querySelector('[data-open-food-backup]').onclick = () => finish('food');
      sheet.querySelector('[data-choose-backup]').onclick = () => picker.click();
      picker.onchange = async () => {
        const file = picker.files[0];
        if (!file) return;
        picker.value = '';
        // Leave Cancel available during a read. Never reopen a discarded sheet.
        preview.disabled = field.disabled = sheet.querySelector('[data-choose-backup]').disabled = true;
        try { inspect(await file.text()); }
        catch { if (!closed()) recoveryError(sheet,tr('Could not read the file.','Datei konnte nicht gelesen werden.')); }
        finally { preview.disabled = field.disabled = sheet.querySelector('[data-choose-backup]').disabled = false; }
      };
    },
  });
}

async function reviewWorkoutBackup(snapshot, file) {
  const signedIn = !!account.user;
  return openSheet({
    title:tr('Review backup','Sicherung prüfen'), subtitle:html`${icons.clock}<span>${backupMetadata(file)}</span>`,
    fullScreen:true, navigation:'close', className:'backup-review',
    body:backupReview(file,signedIn),
    actions:[{label:html`${tr('Continue','Weiter')}${icons.proceed}`,tone:'primary',async onClick(finish,sheet,button) {
      try {
        if (runningWorkout()) throw new Error(finishWorkoutFirst());
        assertCurrentBackup(snapshot);
        const ok = await confirmDialog(tr('Replace this device’s workouts, plan, weigh-ins and settings?','Trainings, Plan, Wiegedaten und Einstellungen dieses Geräts ersetzen?')+
          (signedIn ? ' '+restoreWarning(true) : ' '+tr('Missing items will be removed.','Fehlende Einträge werden entfernt.')),
          {title:tr('Restore this backup?','Sicherung wiederherstellen?'), ok:html`${icons.rotate}${tr('Restore','Ersetzen')}`, cancel:tr('Cancel','Abbrechen'), danger:true});
        if (ok && sheet.isConnected && !sheet.closest('[inert]')) finish(true);
      } catch (error) { button.disabled = true; recoveryError(sheet,error.message); }
    }}],
    onMount(sheet) {
      const close = sheet.querySelector('[data-sheet-close]');
      close.dataset.backupCancel = '';
      close.setAttribute('aria-label',tr('Cancel','Abbrechen'));
      on(sheet,'click','[data-more-changes]',(_,button) => {
        const key = button.closest('[data-backup-group]').dataset.backupGroup;
        const rows = file.groups[key][button.dataset.moreChanges];
        const list = button.previousElementSibling, offset = list.childElementCount;
        appendContent(list,comparisonItems(key,rows,offset));
        if (list.childElementCount === rows.length) button.remove();
        const first = list.children[offset];
        first.tabIndex = -1;
        first.focus();
      });
      const next = sheet.querySelector('[data-sheet-action]');
      next.dataset.backupContinue = '';
      if (runningWorkout()) {
        next.disabled = true;
        sheet.querySelector('.backup-warning span').textContent = finishWorkoutFirst();
      }
      sheet.querySelector('[data-safety-backup]').onclick = () => {
        try {
          assertCurrentBackup(snapshot);
          download(makeBackup(k => snapshot.local[k], APP_VERSION),'tracker-before-restore-'+new Date().toISOString().slice(0,10)+'.json');
        } catch (error) { recoveryError(sheet,error.message); }
      };
    },
  });
}

let restoring = false;
async function restoreWorkoutBackup() {
  if (restoring) return;
  restoring = true;
  try {
    const snapshot = {owner:recoveryOwner(), local:Object.fromEntries(recoveryKeys.map(k => [k,previewStorage.getItem(k)]))};
    const file = await chooseWorkoutBackup(snapshot);
    if (!file) return;
    if (file === 'food') {
      const food = $('page-settings').querySelector('[data-key="food-backup"]');
      if (food) { food.open = true; food.querySelector('summary').focus(); }
      return;
    }
    assertCurrentBackup(snapshot);
    if (!await reviewWorkoutBackup(snapshot,file)) return;
    // The final confirmation is asynchronous. No await or writes between
    // these checks and applying the exact payload the user reviewed.
    if (runningWorkout()) throw new Error(finishWorkoutFirst());
    assertCurrentBackup(snapshot);
    applyWorkoutBackup(file.data, snapshot.local);
  } catch (error) { toast(error.message, {tone:'error'}); }
  finally { restoring = false; }
}

function applyWorkoutBackup(data, original) {
  // stopSyncs and every mutating helper stay behind the last confirmation.
  // Some existing writers signal quota failures via an event instead of throwing.
  let failed = false;
  const off = listen('gym:storage-error', () => { failed = true; });
  try {
    replaceWorkoutData(data);
    if (failed) throw new Error('Storage error');
    saveSettings(); // Restored preferences are new edits for the current account.
    if (failed) throw new Error('Storage error');
  } catch {
    // Restore only the affected keys if the device runs out of space mid-write.
    const changed = replacedKeys.filter(k => original[k] !== previewStorage.getItem(k));
    // Free space before putting back large original records. Never touch drafts.
    const delta = k => (original[k]?.length || 0) - (previewStorage.getItem(k)?.length || 0);
    for (const k of changed.sort((a,b) => delta(a)-delta(b))) {
      if (original[k] == null) previewStorage.removeItem(k);
      else previewStorage.setItem(k,original[k]);
    }
    loadState();
    throw new Error(tr('Could not restore. Check available storage.','Wiederherstellung fehlgeschlagen. Prüfe den freien Speicherplatz.'));
  } finally { off(); }
  toast(tr('Backup restored.','Sicherung wiederhergestellt.'));
  setTimeout(() => location.reload(), 600);
}

function replaceWorkoutData(data) {
  // A sync on its way would mark the restored data as checked when it lands.
  stopSyncs();
  const previousPlan = structuredClone(localPlan());
  preservePlanCopy(previousPlan, 'Before backup restore');
  previewStorage.removeItem(KEYS.planIntents);
  // Do not install deletion records even transiently. Drafts are outside the backup.
  const excluded = [KEYS.deletedWorkouts, KEYS.deletedSessions, KEYS.deletedDates];
  for (const k of BACKUP_KEYS) if (!Object.hasOwn(data,k) || excluded.includes(k)) previewStorage.removeItem(k);
  for (const [k,v] of Object.entries(data)) if (!excluded.includes(k)) previewStorage.setItem(k,v);
  previewStorage.removeItem(KEYS.planBase);
  state.sync.syncedWeightDates = [];
  state.sync.pendingWeightDeletes = {};
  previewStorage.setItem(KEYS.sync, JSON.stringify(state.sync));
  loadState();
  approvePlanLoss(previousPlan, localPlan());
  // What the backup holds comes back, also if it was deleted in the account since.
  state.sync.restoredSessions = Object.entries(state.logs).flatMap(([d, list]) => list.map((x) => sessionKey(d, x)));
  state.sync.dirtyWeightDates = state.weights.map((x) => x.date);
  // A backup file can come from anyone: what it adds to the account is defused at the next sync
  // (all of it: nothing restored counts as unchanged since a sign-out).
  state.sync.untrusted = { plan: true, data: true };
  previewStorage.removeItem(KEYS.trustedSnapshot);
  previewStorage.setItem(KEYS.sync, JSON.stringify(state.sync));
  // The backup's routines and week count as changed now, so they win over
  // deletions and edits made in the account since.
  const now = Date.now(), names = Object.keys(state.workouts);
  write(KEYS.planTimes, { workouts: Object.fromEntries(names.map((n) => [n, now])), schedule: Object.fromEntries([0, 1, 2, 3, 4, 5, 6].map((d) => [d, now])), restImage: now });
  // Deletion records are not taken from a backup file either (the account keeps its own).
  const { restored } = planTombstones();
  setPlanTombstones([], [...new Set([...restored, ...names])]);
}

async function requestConfirmation() {
  const email = await promptDialog({
    title: 'Resend confirmation',
    label: 'Your account email',
    type: 'email',
    value: $('authForm')?.email.value || '',
    ok: 'Send email',
    busy: 'Sending…',
    maxLength: 254,
    validate: (value) => /^\S+@\S+\.\S+$/.test(value) ? '' : 'Enter a valid email address.',
    submit: resendConfirmation,
  });
  if (email) toast('If this account is awaiting confirmation, check your inbox and spam folder.', { ms: 6000 });
}

async function forgotPassword() {
  // Each step waits for the server inside its own prompt ("Saving…"), so no
  // answer arrives later and opens something while the user is elsewhere.
  const email = await promptDialog({ title: 'Reset password', label: 'Your account email', type: 'email', value: $('authForm')?.email.value || '', ok: 'Send email', busy: 'Sending…', maxLength: 120, submit: resetPassword });
  if (!email) return;
  // The email has a link (opens the web app) and, if the project's email
  // template includes it, a code that works right here, e.g. in the Android app.
  const code = await promptDialog({
    title: 'Check your email',
    label: 'Code from the email',
    hint: 'Or tap the link in the email instead. It opens Gym Tracker in your browser.',
    ok: 'Continue', busy: 'Checking…', maxLength: 10, type: 'text', input: { inputmode: 'numeric', autocomplete: 'one-time-code' },
    validate: (v) => (/^\d{6,10}$/.test(v) ? '' : 'Enter the code from the email.'),
    submit: (v) => verifyRecoveryCode(email, v),
  });
  if (!code) return;
  // On success the PASSWORD_RECOVERY event asks for the new password.
}

async function submitAccountForm(event) {
  event.preventDefault();
  if (busy) return;
  const form = event.target;
  const signup = authMode === 'signup';
  const email = form.email.value.trim();
  const password = form.password.value;
  const username = signup ? form.username.value.trim().toLowerCase() : '';

  if (!/^\S+@\S+\.\S+$/.test(email)) return setAuthError('Enter a valid email address.');
  if (password.length < 8) return setAuthError('Use a password with at least 8 characters.');
  if (signup && !/^[a-z0-9_]{3,20}$/.test(username)) return setAuthError('Usernames have 3–20 letters, numbers or _.');
  if (signup && !form.consent.checked) {
    setAuthError(`Please confirm you are ${MIN_AGE} or older, or have a parent's permission.`);
    form.consent.focus();
    return;
  }

  const notify = toastLater();
  authError = '';
  busy = true;
  renderAccountGate();
  const result = await (signup ? signUp(email, password, username) : signIn(email, password));
  busy = false;
  if (result === 'confirm-email') {
    confirmationEmail = email;
    authMode = 'signin';
  } else if (result) {
    return setAuthError(result);
  } else {
    confirmationEmail = '';
    notify('Signed in.', { ms: 1800 });
  }
  renderAccountGate();
  if (result === 'confirm-email') {
    const form = $('authForm');
    if (form) { form.email.value = email; form.password.value = ''; form.password.focus(); }
  }
}

export function initSettings() {
  listen('gym:open-score-sharing', () => {
    if (!account.user || currentPage() !== 'crew') return;
    openSettings();
    openSettingsSection('privacy');
    const toggle = $('page-settings').querySelector('[data-score-sharing]');
    toggle?.focus({preventScroll:true});
    toggle?.scrollIntoView({block:'center'});
  });
  applyLanguage();
  listen('gym:preferences-updated', applyLanguage);
  const page = $('page-settings');
  bindFoodBackup(page);
  bindEquipmentSettings(page);
  function openEquipment(editPlates) {
    const tools = page.querySelector('.equipment-settings');
    tools.open = true;
    if (editPlates) tools.querySelector('[data-key="load-equipment"]').open = true;
    const target = tools.querySelector(editPlates ? '[name=plates]' : '[data-advanced-equipment]');
    target.focus({preventScroll:true});
    target.scrollIntoView({block:editPlates ? 'center' : 'start'});
  }
  listen('gym:edit-plates', () => {
    if (currentPage() !== 'plan') return;
    openSettings();
    settingsSection = 'training';
    renderSettings();
    openEquipment(true);
  });
  on(page,'change','[data-language]',(_,input)=>{
    state.settings.language = input.value;
    saveSettings();
    applyLanguage();
    renderSettings();
    page.querySelector('[data-language]:checked')?.focus({preventScroll:true});
  });
  on(page,'click','[data-pref]',async (_,button)=>{
    await editPreferences(button.dataset.pref);
    renderSettings();
  });
  on(page,'input','[data-search-settings]',(_,input)=>{
    const results = page.querySelector('[data-search-results]');
    render(results,html`${settingsMatches(input.value)}`);
    paintPaletteSwatches(results);
  });
  on(page,'click','[data-find-theme]',(_,button)=>{
    const id=button.dataset.findTheme;
    customizeTab='theme';
    openSettingsSection('appearance');
    const target=page.querySelector('[data-theme-set="'+id+'"]');
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'center'});
  });
  on(page,'click','[data-settings-jump]',async (_,button)=>{
    const [,selector]=settingsLinks[Number(button.dataset.settingsJump)];
    const owner=account.user?.id;
    if(selector.startsWith('[data-pref=') || selector==='[data-account-settings]' || selector==='[data-view-my-profile]' || selector==='[data-preview-tools]') {
      page.querySelector(selector)?.click();
      return;
    }
    if(selector.startsWith('[data-settings-section=')) {
      const section=selector.split('"')[1];
      if(section==='appearance') { customizeTab='theme'; }
      openSettingsSection(section);
      return;
    }
    if(selector.startsWith('#plan-pane-training')){
      await closeSettingsLayer?.();
      if(owner!==account.user?.id || currentPage()!=='settings')return;
      go('plan');
      $('plan-tab-training')?.click();
      const tab = selector.includes('.gym-weights') ? '1' : '0';
      $('plan-pane-training')?.querySelector('[data-seg-tab="'+tab+'"]')?.click();
    }
    if(selector==='[data-advanced-equipment]') {
      openSettingsSection('training');
      openEquipment(false);
      return;
    }
    if(['[data-rest-timers]','[data-training-pref="weighInReminder"]','#exerciseBoardName','[data-guide-library]'].includes(selector))openSettingsSection('training');
    if(selector==='[data-backup-file]')openSettingsSection('backup');
    const target=document.querySelector(selector);
    target?.focus({preventScroll:true});
    target?.scrollIntoView({block:'center'});
  });
  on(page,'click','[data-settings-back]',()=>history.back());
  on(page, 'click', '[data-settings-section]', (event, button) => openSettingsSection(button.dataset.settingsSection));
  // The chosen tab is kept while the app is open (Back and return lands on it again).
  on(page, 'click', '[data-customize-tab]', (event, button) => {
    switchSectionTab(button, () => { customizeTab = button.dataset.customizeTab; renderSettings(); });
  });
  // The what's-new tour shows a Customize tab without opening a history layer;
  // without a tab it puts Settings back on its main page.
  listen('gym:show-customize', (event) => {
    if (accountView || closeSectionLayer) return;
    const tab = event.detail;
    if (CUSTOMIZE_TABS.some(([id]) => id === tab)) { settingsSection = 'appearance'; customizeTab = tab; }
    else settingsSection = '';
    if (currentPage() === 'settings') { renderSettings(); window.scrollTo(0, 0); }
  });
  on(page, 'change', '[data-wallpaper-toggle], [data-wallpaper-color]', (event, input) => {
    if (input.dataset.wallpaperToggle === 'wallpaperGlass') state.settings.glassSurfaces ??= usesGlassSurfaces(state.settings);
    if (input.dataset.wallpaperToggle) state.settings[input.dataset.wallpaperToggle] = input.checked;
    else state.settings[input.dataset.wallpaperColor] = input.value;
    saveSettings();
    applyTheme();
    renderSettings();
  });
  on(page, 'change', '[data-appearance-choice]', (event, input) => {
    const key = input.dataset.appearanceChoice;
    if (!Object.hasOwn(APPEARANCE_CHOICES[key], input.value)) return;
    state.settings[key] = input.value;
    saveSettings();
    applyTheme();
    renderSettings();
  });
  on(page, 'input', '[data-alpha]', (event, input) => {
    input.closest('label').querySelector('output').value = input.value + '%';
    state.settings[input.dataset.alpha] = input.valueAsNumber;
    applyTheme();
  });
  on(page, 'change', '[data-alpha]', (event, input) => {
    state.settings[input.dataset.alpha] = input.valueAsNumber;
    saveSettings();
    applyTheme();
  });
  on(page, 'click', '[data-preview-tools]', () => launchFromSettings(() => emit('gym:preview-tools')));
  on(page, 'click', '[data-patch-notes]', () => showPatchNotes(() => launchFromSettings(openWhatsNew)));
  on(page, 'click', '[data-plan-update-tour]', () => launchFromSettings(openWhatsNew));
  on(page, 'click', '[data-guide-library]', (_, button) => void showExerciseGuide(button));
  on(page, 'click', '[data-show-tutorial]', () => launchFromSettings(openTutorial));
  on(page,'change','[data-recap-alerts]',(_,input)=>{
    if (!setRecapAlerts(input.checked)) input.checked = recapAlertsOn();
  });
  const alertSwitches = '[data-update-alerts],[data-date-alerts],[data-request-alerts]';
  on(page, 'change', alertSwitches, async (event, input) => {
    const on = input.checked;
    const change = input.hasAttribute('data-request-alerts') ? setRequestAlerts : input.hasAttribute('data-date-alerts') ? setDateAlerts : setUpdateAlerts;
    const pending = change(on); // starts the permission prompt straight from the tap
    const switches = page.querySelectorAll(alertSwitches);
    switches.forEach(control=>{ control.disabled = true; });
    const status = document.createElement('p');
    status.className = 'muted small';
    status.setAttribute('role', 'status');
    const delayed = setTimeout(() => {
      if (!input.isConnected) return;
      input.closest('label').after(status);
      status.textContent = on ? tr('Connecting this phone to notifications…','Dieses Gerät wird für Benachrichtigungen registriert…') : tr('Saving…','Wird gespeichert…');
    }, 750);
    const problem = await pending;
    clearTimeout(delayed);
    status.remove();
    switches.forEach(control=>{ control.disabled = false; });
    if (problem) { input.checked = !on; toast(problem, { tone: 'error' }); return; }
    toast(tr('Notification setting saved.','Benachrichtigungseinstellung gespeichert.'));
  });
  on(page,'click','[data-clear-training]',()=>{
    state.settings.trainingReminder = '';
    saveSettings();
    renderSettings();
  });
  on(page,'change','[data-alert-time]',(_,input)=>{
    state.settings[input.dataset.alertTime] = input.value;
    saveSettings();
    if (input.dataset.alertTime !== 'trainingReminder') void syncPushQuietHours().catch(error => toast(error.message, { tone: 'error' }));
    if (input.dataset.alertTime === 'trainingReminder' && input.value && globalThis.Notification?.permission === 'default') {
      void Notification.requestPermission().catch(()=>{});
    }
  });
  on(page, 'change', '[data-chat-history]', (_, input) => {
    if (!account.user || !setFoodSharing(input.checked)) input.checked = sharesFood();
  });
  on(page, 'change', '[data-meal-reminders]', async (_, input) => {
    input.disabled = true;
    try { await setMealReminders(input.checked); }
    finally { input.disabled = false; }
  });
  on(page, 'change', '[data-public-profile]', async (event, input) => {
    const on = input.checked;
    input.disabled = true;
    const problem = await setPublicProfile(on);
    input.disabled = false;
    if (problem) { input.checked = !on; toast(problem, { tone: 'error' }); return; }
    toast(on ? 'Your profile is public.' : 'Only friends can see your profile now.');
  });
  on(page, 'change', '[data-score-sharing], [data-share-weight]', async (_, input) => {
    const on = input.checked;
    input.disabled = true;
    const save = input.hasAttribute('data-score-sharing') ? setScoreSharing : setShareWeight;
    const problem = await save(on);
    input.disabled = false;
    if (problem) { input.checked = !on; toast(problem, {tone:'error'}); return; }
    renderSettings();
    toast('Privacy setting saved.');
  });
  on(page, 'click', '[data-owner-tools]', () => { void openOwnerTools(); });
  on(page, 'click', '[data-account-settings]', openAccountSettings);
  on(page, 'click', '[data-edit-names]', editNames);
  const useTheme = (appearance, message) => changeAppearance(appearance, () => {
    if (currentPage() === 'settings') renderSettings();
  }, message);
  on(page, 'click', '[data-reset-appearance]', () => {
    const graphite = THEME_SETS.find(p => p.id === 'graphite');
    useTheme(paletteAppearance(graphite.appearance, true, {}), 'Appearance reset.');
  });
  on(page, 'click', '[data-readable]', () => {
    const next = cleanAppearance(state.settings);
    for (const [fill, ink] of clashingColors()) next[ink] = inkFor(next[fill]);
    useTheme(next, 'Text colors adjusted.');
    page.querySelector('[data-customize-tab][aria-selected=true]')?.focus({ preventScroll: true });
  });
  on(page, 'change', '[data-glass-look]', (_, input) => {
    const appearance = cleanAppearance(state.settings);
    useTheme(paletteAppearance(appearance, input.checked, state.settings), input.checked ? tr('Glass on.', 'Glas an.') : tr('Glass off.', 'Glas aus.'));
  });
  on(page, 'click', '[data-theme-set]', (_, button) => {
    const preset=THEME_SETS.find(p=>p.id===button.dataset.themeSet);
    if (preset && currentPreset() !== preset) {
      const next = paletteAppearance(preset.appearance, usesGlassSurfaces(state.settings), state.settings);
      useTheme(next, tr(preset.name+' applied.',preset.name+' aktiviert.'));
    }
  });
  on(page, 'click', '[data-use-theme]', (e, button) => useTheme(cleanThemePresets(state.settings.themePresets).find(p => p.id === button.dataset.useTheme)?.appearance));
  on(page, 'click', '[data-save-theme]', async () => {
    const uid = account.user?.id, appearance = cleanAppearance(state.settings), presets = cleanThemePresets(state.settings.themePresets);
    if (presets.length >= 20) { toast('You can save up to 20 themes.'); return; }
    const name = await promptDialog({ title: 'Save theme', label: 'Theme name', maxLength: 40, ok: 'Save', validate: value => !value.trim() ? 'Give it a name.' : presets.some(p => p.name.toLowerCase() === value.trim().toLowerCase()) ? 'Choose a different name.' : '' });
    if (!name || account.user?.id !== uid) return;
    state.settings.themePresets = [...presets, { id: crypto.randomUUID(), name: name.trim(), appearance }];
    saveSettings(); renderSettings(); toast('Theme saved.');
  });
  on(page, 'click', '[data-delete-theme]', async (e, button) => {
    const uid = account.user?.id, id = button.dataset.deleteTheme;
    if (!await confirmDialog('Remove this saved preset?', { title: 'Delete theme?', ok: 'Delete', danger: true }) || account.user?.id !== uid) return;
    state.settings.themePresets = cleanThemePresets(state.settings.themePresets).filter(p => p.id !== id);
    saveSettings(); renderSettings();
  });
  on(page, 'click', '[data-share-theme]', async (e, button) => {
    const uid = account.user?.id, preset = cleanThemePresets(state.settings.themePresets).find(p => p.id === button.dataset.shareTheme);
    if (!uid || !preset) return;
    if (!await confirmDialog('Everyone signed in can use this theme.', { title: 'Share ' + preset.name + '?', ok: 'Share with everyone' }) || account.user?.id !== uid) return;
    try { await shareTheme(preset, uid); if (account.user?.id === uid) toast('Theme shared with everyone.'); }
    catch (error) { if (account.user?.id === uid) toast(error.message, { tone: 'error' }); }
  });
  on(page, 'toggle', 'details.color-group', (event, group) => {
    if (group.open) openColorGroups.add(group.dataset.colorGroup); else openColorGroups.delete(group.dataset.colorGroup);
  }, true);
  on(page, 'change', '[data-visual-effects]', (event, input) => setVisualEffects(input.checked));
  on(page, 'click', '[data-allow-motion]', () => {
    setVisualEffects(true);
    page.querySelector('[data-visual-effects]')?.focus({preventScroll:true});
  });
  on(page, 'change', '[data-glass-surfaces]', (event, input) => {
    state.settings.wallpaperGlass ??= usesGlassSurfaces(state.settings);
    state.settings.glassSurfaces = input.checked;
    saveSettings();
    applyTheme();
    renderSettings();
  });
  on(page, 'change', '[data-nav-glass]', (event, input) => {
    state.settings.navGlass = input.checked;
    saveSettings();
    applyTheme();
    page.querySelector('[data-nav-opacity]').disabled = !input.checked;
  });
  on(page, 'input', '[data-nav-opacity]', (event, input) => {
    const value = navOpacity(input.valueAsNumber) + '%';
    input.closest('label').querySelector('output').value = value;
    document.documentElement.style.setProperty('--nav-opacity', value);
  });
  on(page, 'change', '[data-nav-opacity]', (event, input) => {
    state.settings.navOpacity = navOpacity(input.valueAsNumber);
    saveSettings();
    applyTheme();
  });
  on(page, 'input', '#exerciseBoardName', (e, input) => { exerciseBoardDraft = input.value; render($('exerciseBoardSuggestions'), boardSuggestions(input.value)); });
  on(page, 'click', '[data-board-suggestion]', (e, button) => {
    const input = $('exerciseBoardName'); input.value = button.dataset.boardSuggestion; exerciseBoardDraft = input.value;
    input.blur(); $('exerciseBoardForm').requestSubmit();
  });
  on(page, 'submit', '#exerciseBoardForm', (e) => {
    e.preventDefault();
    const name = String($('exerciseBoardName')?.value || '').trim().slice(0, 80);
    if (!name) { $('exerciseBoardName')?.focus(); return; }
    const selected = selectedExerciseBoards();
    if (selected.some((x) => x.toLowerCase() === name.toLowerCase())) { toast('That exercise leaderboard already exists.'); return; }
    if (selected.length >= MAX_EXERCISE_BOARDS) { toast('You can add up to ' + MAX_EXERCISE_BOARDS + ' exercise leaderboards.'); return; }
    state.settings.leaderboardExercises = [...selected, name];
    exerciseBoardDraft = '';
    saveSettings();
    renderSettings();
    toast(name + ' leaderboard added.');
  });
  on(page, 'toggle', '.accent-options', (event, group) => { accentOpen = group.open; }, true);
  on(page, 'click', '[data-remove-exercise-board]', (e, button) => {
    const name = button.dataset.removeExerciseBoard;
    state.settings.leaderboardExercises = selectedExerciseBoards().filter((x) => x !== name);
    saveSettings();
    renderSettings();
    toast(name + ' leaderboard removed.');
  });
  const gate = $('accountGate');
  if (!isNativeApp() && !document.documentElement.hasAttribute('data-ios-web') &&
      !matchMedia('(display-mode: standalone)').matches && !navigator.standalone) {
    const download = $('gateDownload');
    download.querySelector('a').href = APK_URL;
    download.hidden = false;
  }
  on(gate, 'click', '[data-auth-mode]', (_, button) => {
    if (busy) return;
    authMode = button.dataset.authMode;
    authError = '';
    renderAccountGate();
    $('auth-tab-' + authMode)?.focus({ preventScroll: true });
  });
  on(gate, 'click', '[data-reveal-password]', (_, button) => {
    const field = $('entryPassword');
    const reveal = field.type === 'password';
    field.type = reveal ? 'text' : 'password';
    button.setAttribute('aria-label', reveal ? 'Hide password' : 'Show password');
    replaceContent(button, reveal ? icons.conceal : icons.reveal);
  });
  on(gate, 'submit', '#authForm', submitAccountForm);
  on(gate, 'click', '[data-forgot]', forgotPassword);
  on(gate, 'click', '[data-resend-confirmation]', requestConfirmation);
  // Each choice signs out inside the sheet ("Syncing…"), so its result and the
  // "Not synced yet" question come while the user is still in it, never later.
  const signOutStep = (choice) => async (finish, sheet, button) => {
    if (signingOut) return;
    signingOut = true; renderSettings();
    let done = markBusy(sheet, button, 'Syncing…');
    try {
      const r = await signOut({ removeLocalData: choice === 'remove', everywhere: choice === 'everywhere' });
      if (r !== 'not-synced') { finish(r === 'everywhere-failed' ? r : r === 'unsynced' ? 'out-unsynced' : choice === 'everywhere' ? 'out-everywhere' : 'out'); return; }
      done(); done = null;
      const next = await openSheet({
        title: 'Not synced yet',
        body: html`<p class="sheet-text">Some data on this device has not reached your account yet. Keep the local copy until it finishes syncing.</p>`,
        actions: [
          { label: 'Sign out, keep data here', value: 'keep', tone: 'primary' },
          { label: 'Remove anyway', value: 'remove', tone: 'danger' },
          { label: 'Stay signed in', value: null, tone: 'ghost' },
        ],
      });
      if (!next) { finish('stayed'); return; }
      done = markBusy(sheet, button, 'Signing out…');
      await signOut({ removeLocalData: next === 'remove', force: true });
      finish(next === 'remove' ? 'removed' : 'kept');
    } finally {
      done?.();
      signingOut = false; renderSettings();
    }
  };
  on(document, 'click', '[data-signout]', async () => {
    if (signingOut) return;
    const result = await openSheet({
      title: 'Sign out?',
      className: 'signout-sheet',
      body: html`<p class="sheet-text">If this is a shared device, you can remove your local data after syncing. If a device was lost or shared, choose to sign out everywhere.</p>`,
      actions: [
        { label: 'Sign out, keep data here', tone: 'secondary', onClick: signOutStep('keep') },
        { label: 'Sign out and remove my data', tone: 'danger', onClick: signOutStep('remove') },
        { label: 'Sign out on all devices', tone: 'secondary', onClick: signOutStep('everywhere') },
        { label: 'Cancel', value: null, tone: 'ghost' },
      ],
    });
    const messages = {
      out: 'Signed out.',
      'out-everywhere': 'Signed out here and on all your other devices.',
      'out-unsynced': 'Signed out. Your latest changes had not reached your account yet (no connection?); they stay on this phone.',
      removed: 'Signed out and removed from this phone.',
      kept: 'Signed out. Your data stays on this phone.',
      stayed: 'You are still signed in. Nothing was removed.',
    };
    if (result === 'everywhere-failed') toast('Signed out here, but your other devices could not be signed out (no connection?). Try again online, or change your password.', { tone: 'error' });
    else if (messages[result]) toast(messages[result], { ms: result === 'out-unsynced' ? 7000 : 2600 });
  });
  on(document, 'click', '[data-change-email]', async () => {
    const email=await ownedPrompt({title:'Change email',label:'New email',type:'email',value:account.user?.email||'',maxLength:254,input:{autocomplete:'email'},hint:'Confirm the change from your inbox.',submit:changeEmail});
    if(email!==null)toast(account.user?.email===email?'Email updated.':'Check your email to confirm the change.');
  });
  on(document, 'click', '[data-change-password]', async () => {
    const pw = await ownedPrompt({ title: 'Change password', label: 'New password', type: 'password', maxLength: 72, ok: 'Save password', input: { autocomplete: 'new-password' }, trim: false, validate: (v) => (v.length >= 8 ? '' : 'Use at least 8 characters.'), submit: updatePassword });
    if (pw) toast('Password changed.');
  });
  on(document, 'click', '[data-change-display-name]', async () => {
    const owner=account.user?.id;
    const value=await ownedPrompt({title:'Display name',label:'Display name',value:account.profile?.display_name||'',maxLength:40,hint:'Leave blank to use your username.',validate:()=>'',submit:name=>account.user?.id===owner?changeDisplayName(name):'The account changed. Try again.'});
    if(value!==null && account.user?.id===owner)toast('Display name saved.');
  });
  on(document, 'click', '[data-change-username]', async () => {
    const name = await ownedPrompt({ title: 'Change username', label: 'Username', value: account.profile?.username || '', maxLength: 20, hint: 'Friends find you by this exact name.', validate: (v) => (/^[a-z0-9_]{3,20}$/.test(v.toLowerCase()) ? '' : 'Use 3–20 letters, numbers or _.'), submit: changeUsername });
    if (name) toast(`Username changed to @${name.toLowerCase()}.`);
  });
  const setTheme = (change) => {
    setAccent(state.settings, change);
    saveSettings();
    applyTheme();
    renderSettings();
  };
  on(page, 'input', 'input[type="color"]', (e, input) => {
    previewColor(input);
    const hex = input.closest('.color-pick')?.querySelector('.color-hex');
    if (hex && /^#[0-9a-f]{6}$/i.test(input.value)) hex.textContent = input.value.toUpperCase();
  });
  on(page, 'focusout', 'input[type="color"]', () => page.querySelector('.preview-screen')?.removeAttribute('style'));
  on(page, 'change', '[data-training-pref]', (_, input) => {
    state.settings[input.dataset.trainingPref] = input.checked;
    saveSettings();
  });
  on(page, 'change', '[data-rest-timers]', (e, input) => {
    state.settings.restTimers = input.checked;
    saveSettings();
  });
  on(page, 'click', '[data-week-style]', (e, button) => {
    state.settings.weekStyle = button.dataset.weekStyle;
    saveSettings();
    renderSettings();
  });
  on(page, 'click', '[data-calendar-view]', (e, button) => {
    state.settings.calendarView = button.dataset.calendarView;
    saveSettings();
    renderSettings();
  });
  on(page, 'click', '[data-preset]', (e, b) => setTheme({ preset: b.dataset.preset }));
  on(page, 'change', '[data-custom-color]', (e, input) => setTheme({ preset: 'custom', color: input.value }));
  on(page, 'change', '[data-background-color]', (e, input) => {
    state.settings.backgroundColor = input.value.toLowerCase();
    saveSettings();
    applyTheme();
    renderSettings();
  });
  on(page, 'change', '[data-surface-color]', (e, input) => {
    state.settings.surfaceColor = input.value.toLowerCase();
    saveSettings();
    applyTheme();
    renderSettings();
  });
  on(page, 'change', '[data-text-color]', (e, input) => {
    state.settings.textColor = input.value.toLowerCase();
    saveSettings();
    applyTheme();
    renderSettings();
  });
  on(page, 'click', '[data-reset-background]', () => {
    const next = cleanAppearance(state.settings);
    for (const key of Object.keys(next)) {
      if (key.endsWith('Color') || ['wallpaperMiddle','wallpaperEnd','thirdWallpaperColor','surfaceAlpha','outlineAlpha'].includes(key)) delete next[key];
    }
    useTheme(next, 'Custom colors reset.');
  });
  for (const [selector, key] of [['[data-body-color]', 'bodyColor'], ['[data-border-color]', 'borderColor'], ['[data-button-text-color]', 'buttonTextColor'], ['[data-button-color]', 'buttonColor'], ['[data-update-color]', 'updateColor'], ['[data-selected-color]', 'selectedColor'], ['[data-selected-text-color]', 'selectedTextColor'], ['[data-input-color]', 'inputColor'], ['[data-badge-color]', 'badgeColor'], ['[data-streak-color]', 'streakColor'], ['[data-nav-color]', 'navColor'], ['[data-nav-text-color]', 'navTextColor']]) {
    on(page, 'change', selector, (e, input) => {
      state.settings[key] = input.value.toLowerCase();
      saveSettings();
      applyTheme();
      renderSettings();
    });
  }
  on(page, 'click', '[data-backup-file]', () => download(backupText(), 'tracker-backup-' + new Date().toISOString().slice(0, 10) + '.json'));
  on(page, 'click', '[data-switch-backup]', () => download(readText(KEYS.switchBackup), 'tracker-backup-before-switch.json'));
  on(page, 'click', '[data-backup-copy]', async () => {
    try { await navigator.clipboard.writeText(backupText()); toast('Backup copied. Paste it somewhere safe.'); } catch { toast('Copying is blocked here. Use “Save file” instead.', { tone: 'error' }); }
  });
  on(page, 'click', '[data-restore]', restoreWorkoutBackup);
  on(document, 'click', '[data-delete-account]', async () => {
    const result = await openSheet({
      title: 'Delete your account?',
      body: html`<p class="sheet-text">Your account, friends and everything synced to the cloud are deleted. This cannot be undone.</p>
        <label class="field"><span>Type DELETE to confirm</span><input class="input" name="confirm" autocomplete="off" autocapitalize="characters" maxlength="10"></label>
        <label class="check-row"><span class="check"><input type="checkbox" name="wipe" checked><span>${icons.check}</span></span> <span>Also remove my workouts from this phone</span></label>
        <p class="form-error" aria-live="polite"></p>`,
      actions: [
        {
          label: 'Delete forever', tone: 'danger', submit: true,
          onClick: (finish, sheet) => {
            if (sheet.querySelector('[name=confirm]').value !== 'DELETE') { sheet.querySelector('.form-error').textContent = 'Type DELETE in capital letters.'; return; }
            finish({ wipe: sheet.querySelector('[name=wipe]').checked });
          },
        },
        { label: 'Cancel', value: null, tone: 'ghost' },
      ],
    });
    if (!result || deleting) return;
    const toast = toastLater();
    deleting = true; renderSettings();
    const r = await deleteAccount({ removeLocalData: result.wipe });
    deleting = false; renderSettings();
    toast(r || 'Your account was deleted.', { tone: r ? 'error' : 'default' });
  });
  // Busy while it works (a second tap must not start a second download).
  // Retries the cloud sync of the weekly schedule and calendar (moved here from Plan).
  on(page, 'click', '[data-sync-schedule]', async (event, button) => {
    const owner = account.user?.id;
    button.disabled = true;
    try {
      const synced = await refreshCalendarData({ force: true });
      if (owner !== account.user?.id) return;
      toast(synced ? 'Schedule and calendar synced.' : account.status || 'Could not sync. Try again.', { tone: synced ? undefined : 'error' });
    } finally {
      button.disabled = false;
    }
  });
  const restoreUpdateFocus = () => {
    if (currentPage() === 'settings' && document.activeElement === document.body) {
      page.querySelector('[data-apply-update],[data-apply-android-update]')?.focus({preventScroll:true});
    }
  };
  on(page, 'click', '[data-apply-update]', async () => {
    applyingUpdate = true;
    renderSettings();
    try { await installLatestUpdate(); } finally { applyingUpdate = false; renderSettings(); restoreUpdateFocus(); }
  });
  listen('gym:theme-changed', () => { if (currentPage() === 'settings') renderSettings(); });
  on(page, 'click', '[data-edit-picture]', () => editProfileAppearance('picture'));
  on(page, 'click', '[data-edit-banner]', () => editProfileAppearance('banner'));
  on(page, 'click', '[data-view-my-profile]', () => account.user ? openMemberProfile(account.user.id) : openDemoProfile(demoViewer()));
  listen('gym:banners', () => { if (currentPage() === 'settings') renderSettings(); });
  listen('gym:pictures', () => { if (currentPage() === 'settings') renderSettings(); });
  listen('gym:open-update', async () => {
    openSettings();
    if(accountView)closeAccountSettings();
    if (settingsSection && settingsSection !== 'app') {
      await closeSectionLayer?.();
      closeSectionLayer = null;
      settingsSection = '';
    }
    if (currentPage() !== 'settings') return;
    if (settingsSection !== 'app') openSettingsSection('app');
    const button = page.querySelector('[data-apply-update],[data-apply-android-update]');
    button?.closest('.update-notice')?.scrollIntoView({ block: 'center' });
    button?.focus({ preventScroll: true });
  });
  listen('gym:update-ready', () => {
    const focused = document.activeElement?.matches('[data-apply-update],[data-apply-android-update]');
    if (currentPage() !== 'settings') return;
    renderSettings();
    if (focused) restoreUpdateFocus();

  });

  listen('gym:account', () => {
    if (account.ready) void loadOwnerRole().then(() => { if (currentPage() === 'settings') renderSettings(); }).catch(() => {});
    if (currentPage() === 'settings' && account.ready) loadProfilePictures([]);
    if (currentPage() === 'settings' && account.ready) loadProfileBanners([]);
    if (currentPage() === 'settings') renderSettings();
  });
  listen('gym:username-taken', async (e) => {
    const name = await promptDialog({
      title: 'Choose another username',
      label: 'Username',
      hint: `@${e.detail.wanted} was already taken, so your account got @${e.detail.given} for now. Friends find you by this exact name.`,
      maxLength: 20, ok: 'Save', input: { autocomplete: 'nickname', autocapitalize: 'none' },
      validate: (v) => (/^[a-z0-9_]{3,20}$/.test(v.toLowerCase()) ? '' : 'Use 3–20 letters, numbers or _.'),
      submit: changeUsername, // a taken name keeps the prompt open with the reason
    });
    if (name) toast(`Username saved: @${name.toLowerCase()}.`);
  });
  let askingPassword = false;
  listen('gym:password-recovery', async () => {
    if (askingPassword) return;
    askingPassword = true;
    // Kept exactly as typed (the sign-in form does not trim either); a refusal keeps the prompt open.
    // A stray tap must not end the reset: only "Not now" or a saved password closes it.
    const pw = await promptDialog({ title: 'Choose a new password', label: 'New password', type: 'password', maxLength: 72, ok: 'Save password', cancel: 'Not now', required: true, input: { autocomplete: 'new-password' }, trim: false, validate: (v) => (v.length >= 8 ? '' : 'Use at least 8 characters.'), submit: updatePassword });
    askingPassword = false;
    toast(pw ? 'Password changed.' : 'You can set a password later with “Change password” in Settings.');
  });
}

export function onSettingsShown() {
  loadProfilePictures([]);
  loadProfileBanners([]);
}
