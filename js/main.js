// App start-up: load data, wire pages and events, then connect the cloud.
import { initSharedMeals } from './cloud/shared-meals.js';
import { $, html, render, on, toast, enableArrowKeys } from './core/dom.js';
import { listen, emit, previewStorageEventKey, previewSession, previewDemoProfile, secondPreviewPhone } from './core/store.js';
import { registerPage, initNav, go, refresh, currentPage, TABS } from './core/router.js';
import { loadState, state } from './state.js';
import { initAccount, onAccountSwitch, account, answeredElsewhere, refreshCalendarData } from './cloud/sync.js';
import { renderToday, initToday } from './ui/today.js';
import { renderPlan, initPlan, onPlanUpdated, leavePlan, onPlanShown } from './ui/plan.js';
import { initRotation } from './ui/rotation.js';
import { initWeekPlan } from './ui/week-plan.js';
import { initCalendar } from './ui/calendar.js';
import { renderDiet, initDiet, syncEveningReminder } from './ui/diet.js';
import { renderStats, initStats, onStatsShown, isStatsCalendar } from './ui/stats.js';
import { renderCrew, initCrew, onCrewShown, onCrewHidden } from './ui/crew.js';
import { renderSettings, initSettings, openSettings, onSettingsShown, renderAccountGate } from './ui/settings.js';
import { retireChat } from './chat-retirement.js';
import { initUpdatePush } from './update-push.js';
import { notificationTarget, takeNotificationTarget, watchNotificationTaps } from './notification-target.js';
import { openAnnouncements } from './ui/announcements.js';
import { initSharing } from './ui/sharing.js';
import { initSession, getActive, isOpen, openSession, closeSession } from './ui/session.js';
import { openSheet, discardAccountSheets } from './ui/sheet.js';
import { navIcons } from './ui/icons.js';
import { initNative, isNativeApp } from './native.js';
import { fmtClock, ymd } from './core/dates.js';
import { initStreak } from './ui/streak.js';
import { initTheme, applyTheme } from './ui/theme.js';
import { initKeyboard } from './ui/keyboard.js';
import { initFormChoices } from './ui/choice.js';
import { initSliders } from './ui/sliders.js';
import { initColorPicker } from './ui/color-picker.js';
import { dismissTutorial, maybeShowTutorial, welcomeNewAccount } from './ui/tutorial.js';

loadState();
initTheme();
initKeyboard();
initSliders();
initFormChoices();
initColorPicker();

// Bottom navigation
const NAV_LABELS = { today: 'Today', plan: 'Plan', stats: 'Stats', diet: 'Meals', crew: 'Friends' };
render($('bottomNav'), html`${TABS.map((id) => html`<button type="button" class="nav-btn${id === 'today' ? ' active' : ''}" data-page="${id}"${id === 'today' ? html` aria-current="page"` : ''}>${navIcons[id]}<span>${NAV_LABELS[id]}</span>${id === 'crew' ? html`<span class="badge" hidden></span>` : ''}</button>`)}`);

registerPage('today', { render: renderToday, shown: () => refreshCalendarData() });
registerPage('plan', { render: renderPlan, leave: leavePlan, shown: onPlanShown });
registerPage('diet', {render:renderDiet});
registerPage('stats', { render: renderStats, shown: onStatsShown });
registerPage('crew', { render: renderCrew, shown: onCrewShown, leave: onCrewHidden });
registerPage('settings', { render: renderSettings, shown: onSettingsShown });

initToday();
initDiet();
initSharedMeals();
initPlan();
initRotation();
initWeekPlan();
initSharing();
initCalendar();
initStats();
initCrew();
initSettings();
initStreak();
initSession();
initNav();

on(document.body, 'click', '[data-open-settings]', openSettings);
enableArrowKeys();

// Date-based views and streaks update even if the app stays open overnight.
let localDay = ymd();
function checkLocalDay() {
  const day = ymd();
  if (day === localDay) return;
  localDay = day;
  const page = currentPage();
  if (page === 'plan') onPlanUpdated(); else refresh();
  // Today and Meals already sync their reminder when rendered.
  if (page !== 'today' && page !== 'diet') syncEveningReminder();
  emit('gym:day-changed');
}
// Align the existing minute check to the clock so it also catches midnight.
// Recompute the delay after sleep or a clock adjustment.
function watchLocalDay() {
  setTimeout(watchLocalDay, (60 - new Date().getSeconds()) * 1000);
  checkLocalDay();
}
watchLocalDay();
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkLocalDay(); });
window.addEventListener('focus', checkLocalDay);

// Re-render whatever is visible when data changes.
listen('gym:plan-updated', () => { if (currentPage() === 'plan') onPlanUpdated(); else refresh(); });
listen('gym:logs-updated', () => refresh());
listen('gym:weights-updated', () => refresh('stats'));
listen('gym:preferences-updated', () => { applyTheme(); refresh(); });
listen('gym:crew-updated', () => { if (currentPage() === 'today') refresh(); });
// The plan editor shows account-only controls (Share).
listen('gym:account', () => { if (currentPage() === 'plan') onPlanUpdated(); });
listen('gym:storage-error', () => toast('This phone’s storage is full. Free up space or make a backup.', { tone: 'error', ms: 5000 }));

// "Workout running" bar while a started workout is closed.
const activeBar = $('activeBar');
let activeTimer = null;
function paintActive() {
  const a = getActive();
  const show = !!a && !isOpen();
  if (!show && !activeBar.hidden && activeBar.contains(document.activeElement)) {
    // The workout ended elsewhere (another tab): keep focus on the page.
    const to = document.querySelector('.page.active [data-start], .page.active h1');
    if (to?.matches('h1') && !to.hasAttribute('tabindex')) to.setAttribute('tabindex', '-1');
    to?.focus({ preventScroll: true });
  }
  activeBar.hidden = !show;
  document.body.classList.toggle('has-active', show);
  if (show) render(activeBar, html`<button type="button" class="active-btn" aria-label="Open the running workout, ${a.day}"><span><small>Workout running</small><b>${a.day}</b></span><b class="clock" aria-hidden="true"></b></button>`);
  watchActiveClock();
}

function watchActiveClock() {
  clearInterval(activeTimer);
  if (activeBar.hidden || document.hidden) return;
  const clock = activeBar.querySelector('.clock');
  const tick = () => {
    const active = getActive();
    if (!active) {
      // Expiration removes both the bar and Today's Resume button.
      refresh('today');
      paintActive();
      return;
    }
    const elapsed = (Date.now() - active.startedAt) / 1000;
    const time = fmtClock(elapsed);
    if (clock.textContent !== time) clock.textContent = time;
    const minutes = currentPage() === 'today' && $('activeMinutes');
    if (minutes) {
      const value = String(Math.floor(elapsed / 60));
      if (minutes.textContent !== value) minutes.textContent = value;
    }
  };
  activeTimer = setInterval(tick, 1000);
  tick(); // Resume from the saved start time even after a suspended tab wakes.
}
document.addEventListener('visibilitychange', watchActiveClock);
activeBar.addEventListener('click', () => { const a = getActive(); if (a) openSession(a.day, a.date, a.key ? { key: a.key } : {}); });
listen('gym:active-changed', () => { paintActive(); if (currentPage() === 'today') refresh('today'); });
paintActive();

// Another tab or window of the app changed the data: load it at once, so
// neither copy overwrites the other. An open workout keeps its own exercise
// list, and saving it re-reads the logs, so it is safe to reload under it.
window.addEventListener('storage', (e) => {
  if (!previewStorageEventKey(e.key)?.startsWith('gym')) return;
  loadState();
  applyTheme();
  paintActive();
  refresh();
  // Another tab answered the account question: close it here too.
  if (accountQuestion && answeredElsewhere(account.user)) accountQuestion('elsewhere');
});

// An account this phone's data did not come from signed in: nothing joins it
// without asking, and the question names the account.
let accountQuestion = null; // closes the open account question
onAccountSwitch(({ email, first, guestFoodOnly, hasGuestFood, deleted }) => openSheet(first ? {
  dismissible: false,
  onMount: (sheet, finish) => { accountQuestion = finish; },
  title: 'Bring over your saved progress?',
  body: html`<p class="sheet-text">Signed in as <b>${email}</b>. ${guestFoodOnly ? 'Add the meals and favorites saved before sign-in.' : 'Add the meals, favorites, weigh-ins and any other progress saved here before sign-in.'} ${hasGuestFood ? 'Recent meals follow your profile’s sharing settings.' : ''}</p>`,
  actions: [
    { label: 'Add to my account', value: 'merge', tone: 'primary' },
    ...(guestFoodOnly ? [{ label: 'Keep my meals on this device for now', value: 'keep', tone: 'secondary' }] : []),
    { label: 'Sign out', value: 'cancel', tone: 'ghost' },
  ],
} : deleted ? {
  dismissible: false,
  onMount: (sheet, finish) => { accountQuestion = finish; },
  title: 'Keep progress from the deleted account?',
  body: html`<p class="sheet-text">You are signed in as <b>${email}</b>. This device still has progress from an account that was deleted. Add them to this account, or start fresh (a backup file of them is kept in Settings).</p>`,
  actions: [
    { label: 'Add them to this account', value: 'merge', tone: 'primary' },
    { label: 'Start fresh', value: 'replace', tone: 'secondary' },
    { label: 'Cancel and sign out', value: 'cancel', tone: 'ghost' },
  ],
} : {
  dismissible: false,
  onMount: (sheet, finish) => { accountQuestion = finish; },
  title: 'Someone else used this phone',
  body: html`<p class="sheet-text">You are signed in as <b>${email}</b>, but this device has progress from another account. Replace them with your account’s data (a backup file of them is kept in Settings), or add them to your account?</p>`,
  actions: [
    { label: 'Replace with my account’s data', value: 'replace', tone: 'secondary' },
    { label: 'Add them to my account', value: 'merge', tone: 'secondary' },
    { label: 'Cancel and sign out', value: 'cancel', tone: 'ghost' },
  ],
}).then((v) => {
  accountQuestion = null;
  if (v === 'elsewhere') return v;
  if (!v || v === 'cancel') toast('Signed out. Nothing from this phone was added to that account.');
  return v || 'cancel';
}));

go('today');
const launchTarget = takeNotificationTarget();
const receivesNotifications = !previewDemoProfile && !secondPreviewPhone;
let pendingOpen = receivesNotifications ? launchTarget : null;
const unfinished = getActive();
const openSessionKey = previewSession.getItem('gymOpenSession');
if (unfinished && (openSessionKey === unfinished.key || (openSessionKey === null && isNativeApp()))) {
  const restore = () => {
    // Demo profiles have their own storage and never start cloud auth.
    if (!previewDemoProfile && (!account.ready || state.sync.accountId !== account.user?.id)) return;
    stopListening();
    if (!pendingOpen && !isOpen() && getActive()?.key === unfinished.key) openSession(unfinished.day, unfinished.date, {key:unfinished.key});
  };
  const stopListening = listen('gym:account', restore);
  restore();
}
const root = document.documentElement;
const hadAccountOnThisDevice = Boolean(state.sync.accountId);
let activeAccount = null;
let sessionAccount = null;
let opened = false;
// Wait for sign-in and any open dialog. A tap never confirms or discards a
// dialog. Minimize an active workout just as Back does, retaining its draft.
const waitForDialog = new MutationObserver(openPendingNotification);
async function openPendingNotification() {
  const target = pendingOpen, owner = activeAccount;
  if (!target || !owner) return;
  if (root.classList.contains('sheet-open')) {
    waitForDialog.observe(root, { attributes: true, attributeFilter: ['class'] });
    return;
  }
  waitForDialog.disconnect();
  if (isOpen()) await closeSession(false);
  if (activeAccount !== owner || pendingOpen !== target) return;
  pendingOpen = null;
  if (target.open === 'updates') openAnnouncements('update');
  else emit('gym:open-' + target.open, target);
}
function receiveNotification(target) {
  if (!target || (target.recipientId && sessionAccount && target.recipientId !== sessionAccount)) return;
  pendingOpen = target;
  void openPendingNotification();
}
if (receivesNotifications) {
  watchNotificationTaps(receiveNotification);
  if (window.parent !== window) listen('gym:notification-click', event => receiveNotification(notificationTarget(event.detail)));
}

let welcomeOwner = null;
// Give the first sync a chance to restore an existing setup or workout
// before offering questions on a second device.
listen('gym:synced', () => {
  const id = welcomeOwner;
  welcomeOwner = null;
  if (id && account.ready && account.user?.id === id && !state.settings.setupStep &&
      !state.settings.quickSetupDone && !Object.keys(state.workouts).length && !Object.keys(state.logs).length) {
    void welcomeNewAccount(id);
  }
});
function updateAccountGate() {
  const id = account.ready ? account.user?.id : null;
  const previous = activeAccount;
  const nextSessionAccount = account.user?.id || null;
  if (sessionAccount && sessionAccount !== nextSessionAccount) accountQuestion?.('cancel');
  sessionAccount = nextSessionAccount;
  activeAccount = id;
  if ((previous && previous !== id) || (id && pendingOpen?.recipientId && pendingOpen.recipientId !== id)) {
    pendingOpen = null;
    waitForDialog.disconnect();
  }
  if (id !== previous) welcomeOwner = null;
  const needsAccount = !id && !previewDemoProfile;
  if (root.hasAttribute('data-account-required') !== needsAccount) {
    root.toggleAttribute('data-account-required', needsAccount);
    applyTheme();
  }
  if (previous && previous !== id) {
    dismissTutorial();
    discardAccountSheets();
    closeSession(false);
    go('today');
    if (!document.querySelector('#sheetRoot .sheet-backdrop:not(.closing)')) $('accountGateTitle').focus({ preventScroll: true });
  }
  renderAccountGate();
  if (!id || id === previous) return;
  const firstLoginHere = !opened && !hadAccountOnThisDevice && !isOpen();
  // Confirmation can follow registration by several days. A new user may
  // also be signing in on a device previously used by a different account.
  const confirmed = Date.parse(account.user.email_confirmed_at || account.user.created_at);
  const age = Date.now() - confirmed;
  const newAccount = !previewDemoProfile && !isOpen() && !state.settings.setupStep && !state.settings.quickSetupDone
    && age >= -60000 && age < 86400000
    && !Object.keys(state.workouts).length && !Object.keys(state.logs).length;
  if (firstLoginHere) go('today');
  else refresh();
  if (pendingOpen) {
    void openPendingNotification();
  } else if (newAccount) {
    welcomeOwner = id;
  } else if (opened || hadAccountOnThisDevice) {
    maybeShowTutorial();
  }
  opened = true;
}

listen('gym:account', () => {
  updateAccountGate();
  if (!root.hasAttribute('data-starting')) return;
  if (account.checked && (!account.user || account.ready)) emit('gym:startup-ready');
  else emit('gym:startup-checking', account.status);
});
emit('gym:startup-checking');
initAccount({calendarVisible: () => currentPage() === 'today' || isStatsCalendar()});
initNative();
retireChat();
initUpdatePush();
