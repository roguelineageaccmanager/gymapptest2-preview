// Tabs, the back gesture/button, and swipe navigation between tabs.
// Every overlay (workout screen, sheet, non-home tab) pushes a "layer" onto the
// browser history, so the phone's back gesture closes it instead of leaving the app.
import { dismissUndo, reducedMotion } from './dom.js';
import { cancelSectionMotion, panelArrival, panelTiming, switchSectionTab as selectSectionTab } from './section-tabs.js';

export const TABS = ['today', 'plan', 'stats', 'diet', 'crew'];
const pages = {};
let current = 'today';

const layers = [];
let skipPops = 0;
let pendingPushes = [];
const pendingCloses = [];

// history.back() is asynchronous. A layer opened while a back() is still in
// flight would have its entry popped instead, so its push waits for that popstate.
function pushEntry(layer) {
  layer.pushed = true;
  try { history.pushState({ gymLayer: true }, ''); } catch { /* sandboxed */ }
}

export function pushLayer(onBack) {
  const layer = { onBack, pushed: false };
  layers.push(layer);
  if (skipPops > 0) pendingPushes.push(layer);
  else pushEntry(layer);
  return () => closeLayer(layer);
}

function closeLayer(layer) {
  const i = layers.indexOf(layer);
  if (i < 0) return Promise.resolve();
  layers.splice(i, 1);
  if (!layer.pushed) { pendingPushes = pendingPushes.filter((l) => l !== layer); return Promise.resolve(); }
  // Callers that change layout after a dialog closes can wait until the
  // history traversal (including native scroll restoration) has finished.
  let finish;
  const closed = new Promise(resolve => { finish = resolve; });
  pendingCloses.push(finish);
  skipPops++;
  try { history.back(); } catch { skipPops--; pendingCloses.pop(); finish(); }
  return closed;
}

window.addEventListener('popstate', () => {
  if (skipPops > 0) {
    skipPops--;
    const finish = pendingCloses.shift();
    requestAnimationFrame(() => finish?.());
    if (!skipPops) { const queued = pendingPushes; pendingPushes = []; queued.forEach(pushEntry); }
    return;
  }
  const layer = layers.pop();
  if (layer) layer.onBack();
});

/** Hardware back button inside the Android app. */
export function handleNativeBack(exitApp) {
  if (layers.length) history.back();
  else if (current !== 'today') go('today');
  else exitApp();
}

export function registerPage(name, hooks) {
  pages[name] = hooks;
}

export function currentPage() {
  return current;
}

let tabLayerClose = null;
let cancelNavigationSwipe=()=>{};
const activeMotion = new Set();
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
let cancelSlide = () => {};
let arrival = [];
function cancelArrival() {
  arrival.forEach(animation => animation.cancel());
  arrival = [];
}
function stopMotion() {
  cancelNavigationSwipe();
  cancelSectionMotion();
  cancelSlide();
  cancelArrival();
  activeMotion.forEach(animation => animation.cancel());
  activeMotion.clear();
}
function canAnimate(element) {
  if (document.documentElement.hasAttribute('data-starting')) return false;
  if (!reducedMotion()) return typeof element?.animate === 'function';
  stopMotion();
  return false;
}
window.addEventListener('gym:effects-changed', () => { if (reducedMotion()) stopMotion(); });
reduceMotion.addEventListener?.('change', () => { if (reducedMotion()) stopMotion(); });

export function playMotion(element, frames, timing = panelTiming) {
  const animation = element.animate(frames, timing);
  activeMotion.add(animation);
  const clear = () => activeMotion.delete(animation);
  animation.addEventListener('finish', clear, { once: true });
  animation.addEventListener('cancel', clear, { once: true });
  return animation;
}

export function animateViewArrival(container) {
  cancelArrival();
  if (!container?.closest('.page.active') || container.closest('.sliding-panels') || !canAnimate(container)) return;
  arrival = [playMotion(container, panelArrival)];
}

export function animateAddedRows(rows) {
  if (!canAnimate(rows[0])) return;
  for (const row of rows.slice(0, 4)) {
    playMotion(row, [{ transform: 'translateY(4px)', opacity: .7 }, { transform: 'none', opacity: 1 }]);
  }
}

// Keep the outgoing tab in its original DOM position. Reparenting a large
// page into a temporary stage made WebView lay it out and restyle it twice.
function pinPage(element, left, top, width, height) {
  const inert = element.inert;
  const ariaHidden = element.getAttribute('aria-hidden');
  if (!element.contains(document.activeElement)) element.setAttribute('aria-hidden', 'true');
  element.inert = true;
  element.style.setProperty('--swipe-left', left + 'px');
  element.style.setProperty('--swipe-top', top + 'px');
  element.style.setProperty('--swipe-width', width + 'px');
  element.style.setProperty('--swipe-height', height + 'px');
  element.classList.add('swipe-preview');
  return () => {
    element.classList.remove('swipe-preview');
    for (const key of ['left', 'top', 'width', 'height']) element.style.removeProperty('--swipe-' + key);
    if (ariaHidden === null) element.removeAttribute('aria-hidden');
    else element.setAttribute('aria-hidden', ariaHidden);
    element.inert = inert;
  };
}

// A full-screen move needs more travel time than the 8px section reveal.
// The control easing covered most of a tab in two frames on a 30 Hz phone.
const slideTiming = { duration:260, easing:'cubic-bezier(.28,.08,.28,1)' };

function slidePanels(app, leaving, destination, bounds, distance) {
  const viewportWidth = innerWidth;
  const unpin = pinPage(leaving, bounds.left, bounds.top, bounds.width, innerHeight - bounds.top);
  app.classList.add('sliding-panels');
  const translation = x => ({ transform: `translate3d(${x}px, 0, 0)` });
  const incoming = playMotion(destination, [translation(distance), translation(0)], slideTiming);
  const outgoing = playMotion(leaving, [translation(0), translation(-distance)], { ...slideTiming, fill: 'forwards' });
  // Mobile browser controls can resize the viewport as a tab scrolls
  // back to the top. Only a width change invalidates horizontal travel.
  const onResize = () => {
    if (innerWidth !== viewportWidth) settle();
    else leaving.style.setProperty('--swipe-height', (innerHeight - bounds.top) + 'px');
  };
  const onScroll = () => { if (window.scrollY !== 0) settle(); };
  const onWheel = event => { if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) settle(); };
  // A tap or keyboard click may scroll to content in the destination. Settle
  // first so its position is measured in the final, untransformed layout.
  function settle() {
    // A previous animation's cancel event can arrive during the next slide.
    if (cancelSlide !== settle) return;
    cancelSlide = () => {};
    destination.removeEventListener('click', settle, true);
    window.removeEventListener('resize', onResize);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('wheel', onWheel);
    unpin();
    app.classList.remove('sliding-panels');
    incoming.cancel();
    outgoing.cancel();
  }
  cancelSlide = settle;
  destination.addEventListener('click', settle, true);
  window.addEventListener('resize', onResize);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('wheel', onWheel, { passive: true });
  outgoing.addEventListener('finish', settle, { once: true });
  outgoing.addEventListener('cancel', settle, { once: true });
  incoming.addEventListener('cancel', settle, { once: true });
}

export function switchSectionTab(next, update) {
  cancelSlide();
  cancelArrival();
  return selectSectionTab(next, update);
}

export function go(name, { fromBack = false, fromSwipe = false } = {}) {
  if (!pages[name]) return;
  cancelNavigationSwipe();
  cancelSectionMotion();
  cancelSlide();
  cancelArrival();
  const changed = name !== current;
  const fromIndex = TABS.indexOf(current), toIndex = TABS.indexOf(name);
  const leaving = document.getElementById('page-' + current);
  const destination = document.getElementById('page-' + name);
  const app = document.getElementById('app');
  // Read geometry before changing visibility. The fixed outgoing page keeps
  // its viewport offset even when returning to the top of the new tab.
  const mainTabs = fromIndex >= 0 && toIndex >= 0;
  const slide = changed && !fromSwipe && mainTabs && canAnimate(leaving);
  const bounds = slide ? leaving.getBoundingClientRect() : null;
  const distance = bounds?.width ? Math.sign(toIndex - fromIndex) * app.getBoundingClientRect().width : 0;
  const scrollToTop = changed && (window.scrollX !== 0 || window.scrollY !== 0);
  // Let the page we leave close its own history layers (e.g. the plan editor).
  if (changed) { pages[current]?.leave?.(); dismissUndo(); }
  // Focus inside the page being hidden would be lost: it moves to the new page's heading.
  const focusWasInPage = changed && !!leaving && leaving.contains(document.activeElement);
  current = name;
  if (distance) slidePanels(app, leaving, destination, bounds, distance);
  document.querySelectorAll('.page').forEach((p) => {
    const active = p.id === 'page-' + name;
    p.classList.toggle('active', active);
  });
  document.querySelectorAll('.nav-btn').forEach((b) => {
    const active = b.dataset.page === name;
    b.classList.toggle('active', active);
    if (active) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
  });
  document.body.dataset.page = name;
  pages[name].render?.();
  if (changed) pages[name].shown?.();
  if (scrollToTop) window.scrollTo(0, 0);
  if (changed && !mainTabs) animateViewArrival(destination);
  if (focusWasInPage) {
    const h = document.querySelector(`#page-${name} h1`);
    if (h) { if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
  // Any tab other than Today sits on one history layer, so "back" returns home.
  if (name === 'today') {
    if (tabLayerClose && !fromBack) tabLayerClose();
    tabLayerClose = null;
  } else if (TABS.includes(name) && !tabLayerClose) {
    tabLayerClose = pushLayer(() => { tabLayerClose = null; go('today', { fromBack: true }); });
  }
}

/** Re-renders the visible page (e.g. after cloud data arrived). */
export function refresh(name) {
  if (!name || name === current) pages[current]?.render?.();
}

// :active gives feedback while held. Scale only on activation so the hit
// target stays the same size during a tap, drag or cancelled swipe.
const tapTargets = [
  '.nav-btn', '[role=tab]', '.btn', '.link-btn', '.icon-btn', '.more-trigger', '.chip', '.toggle input',
  '.week-day', '.ready-view', '.ready-exercise', '.row-btn', '.up-row', '.fuel-open', '.routine', '.plan-rest > button',
  '.choice-trigger', '.choice-option', '.theme-tile', '.plate-option', '.setup-variant', '.machine-grid button',
  '.weight-pick', '.weight-steps button', '.exercise-title-link', '.ex-count', 'button.exercise-guide-button',
].join(',');
const taps = new WeakMap();
function tapFeedback(event) {
  const control = event.target.closest?.(tapTargets);
  if (!control || control.matches(':disabled,[aria-disabled=true]') || !canAnimate(control)) return;
  taps.get(control)?.cancel();
  // Keep the menu's 44px focus and hit area still when a sheet returns
  // focus to its opener, even if it is dismissed and reopened mid-tap.
  const target = control.matches('.more-trigger') ? control.querySelector('.icon') : control;
  if (!target) return;
  const minimum = control.clientWidth > 150 ? .98 : .95;
  taps.set(control, playMotion(target, [
    {scale:1, easing:'ease-out'}, {scale:minimum, offset:.28, easing:panelTiming.easing}, {scale:1},
  ], {duration:150}));
}

export function initNav() {
  document.addEventListener('click',tapFeedback,true);
  document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => go(b.dataset.page)));
  const settleMotion = () => { cancelNavigationSwipe(); cancelSectionMotion(); cancelSlide(); cancelArrival(); };
  window.addEventListener('blur', settleMotion);
  window.addEventListener('resize', () => { cancelSectionMotion(); cancelArrival(); });
  // Only a different account stops a slide: sync status updates (sent on every
  // sync while signed in) used to cut the tab slide off after its first frame.
  let accountId = null;
  window.addEventListener('gym:account', () => {
    import('../cloud/sync.js').then(({ account }) => {
      const id = account.user?.id || null;
      if (id !== accountId) { accountId = id; settleMotion(); cancelSectionMotion({clearScroll:true}); }
    }).catch(() => {});
  });
  window.addEventListener('pointerdown', () => { cancelArrival(); cancelSectionMotion(); }, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) settleMotion(); });
  setupSwipe();
  // Safety net: with no sheet and no workout screen open, a tap must reach the page.
  // If anything left it locked (inert, or a swipe preview that never settled), unlock it.
  window.addEventListener('pointerdown', () => {
    if (document.querySelector('#sheetRoot > .sheet-backdrop:not(.closing)')) return;
    const session = document.getElementById('session');
    if (session && !session.hidden) return;
    for (const id of ['app', 'bottomNav', 'activeBar']) { const el = document.getElementById(id); if (el?.inert) el.inert = false; }
    const page = document.querySelector('.page.active');
    if (!page) return;
    if (page.inert) page.inert = false;
    if (page.classList.contains('swipe-preview')) { page.classList.remove('swipe-preview', 'swipe-settling'); page.style.removeProperty('transform'); page.removeAttribute('aria-hidden'); }
  }, { capture: true, passive: true });
}

function setupSwipe() {
  let startX=0,startY=0,tracking=false,horizontal=false,source=null,preview=null,sourceName='',width=0,settleTimer=0;
  let samples=[]; // recent [x, time] pairs, for flick speed
  let startTarget = null;
  const ignore = 'input, textarea, select, [contenteditable], [role=slider], .no-swipe, .session, .graph, .chart-wrap, .drag-handle, [data-drag], .weight-wheel, .tour-track, video, iframe, label:has(input)';
  const modalOpen = () => document.querySelector('#sheetRoot > .sheet-backdrop:not(.closing), #session:not([hidden])');

  const inSideScroller=el=>{
    for(;el&&el!==document.body;el=el.parentElement)if(el.scrollWidth>el.clientWidth+2&&/auto|scroll/.test(getComputedStyle(el).overflowX))return true;
    return false;
  };
  function clearPreview() {
    if(!preview)return;
    const {element,unpin}=preview;
    element.classList.remove('swipe-settling');element.style.removeProperty('transform');element.style.removeProperty('transition-duration');
    unpin();preview=null;
  }
  function cleanup() {
    clearTimeout(settleTimer);settleTimer=0;clearPreview();
    if(source){source.classList.remove('swiping-page','swipe-settling');source.style.removeProperty('transform');source.style.removeProperty('transition-duration');delete source.dataset.swipeOffset;}
    tracking=false;horizontal=false;source=null;startTarget=null;
  }
  cancelNavigationSwipe=cleanup;
  function prepare(dx) {
    const direction=dx<0?1:-1,next=TABS[TABS.indexOf(sourceName)+direction];
    // No tab that way: a little stretch instead of a hard stop.
    if(!next){clearPreview();source.style.transform='translateX('+Math.sign(dx)*Math.min(48,Math.abs(dx)*.22)+'px)';return;}
    if(preview?.name!==next){
      clearPreview();pages[next]?.render?.();
      const element=document.getElementById('page-'+next),app=document.getElementById('app'),rect=source.getBoundingClientRect();
      const top=parseFloat(getComputedStyle(app).paddingTop)+(window.visualViewport?.offsetTop||0);
      const left = rect.x - (Number(source.dataset.swipeOffset) || 0);
      const height = Math.max(0, (window.visualViewport?.height || innerHeight) - top);
      preview = { name:next, element, direction, unpin:pinPage(element, left, top, rect.width, height) };
    }
    const offset=Math.max(-width,Math.min(width,dx));source.dataset.swipeOffset=String(offset);
    source.style.transform='translateX('+offset+'px)';preview.element.style.transform='translateX('+(preview.direction*width+offset)+'px)';
  }
  function settle(dx,cancel=false) {
    // Accept a long drag, or a short quick flick in the same direction.
    const first=samples[0],last=samples[samples.length-1];
    const speed=first&&last&&last[1]>first[1]?(last[0]-first[0])/(last[1]-first[1]):0; // px per ms
    const flick=Math.abs(speed)>.35&&Math.sign(speed)===Math.sign(dx)&&Math.abs(dx)>44; // a nudge under ~44px never changes tabs
    const reversed=Math.abs(speed)>.35&&Math.sign(speed)!==Math.sign(dx);
    // A reduced-motion swipe still navigates on release, without a moving preview.
    const next = reducedMotion() ? TABS[TABS.indexOf(sourceName)+(dx<0?1:-1)] : preview?.name;
    const accepted=!cancel&&next&&!reversed&&(flick||Math.abs(dx)>Math.min(96,Math.max(64,width*.2)));
    const destination=accepted?next:null;
    const finish=()=>{if(source)delete source.dataset.swipeOffset;cleanup();if(destination)go(destination,{fromSwipe:true});};
    tracking=false;
    if(!preview&&source&&!reducedMotion()){ // spring back from the edge stretch
      source.style.transitionDuration='180ms';source.classList.add('swipe-settling');source.style.transform='translateX(0px)';
      settleTimer=setTimeout(finish,190);return;
    }
    if(!preview||reducedMotion()){finish();return;}
    // Faster flicks and shorter remaining distances settle quicker.
    const remaining=accepted?width-Math.abs(dx):Math.abs(dx);
    const ms=Math.round(Math.max(140,Math.min(260,Math.abs(speed)>.2?remaining/Math.abs(speed)*1.6:remaining*.9)));
    for(const el of [source,preview.element])el.style.transitionDuration=ms+'ms';
    source.classList.add('swipe-settling');preview.element.classList.add('swipe-settling');
    source.style.transform='translateX('+(accepted?-preview.direction*width:0)+'px)';
    preview.element.style.transform='translateX('+(accepted?0:preview.direction*width)+'px)';
    settleTimer=setTimeout(finish,ms+10);
  }
  document.addEventListener('touchstart',event=>{
    if(settleTimer)return;
    cleanup();
    cancelSectionMotion();
    if (event.touches.length !== 1 || !(event.target instanceof Element) || event.target.closest(ignore) ||
        document.body.classList.contains('keyboard-open') || (window.visualViewport?.scale || 1) !== 1) return;
    startX = event.touches[0].clientX;
    startY = event.touches[0].clientY;
    sourceName = current;
    startTarget = event.target;
    tracking = !modalOpen() && TABS.includes(current) && !!startTarget.closest('#app') &&
      !!document.getElementById('page-' + current)?.getClientRects().length;
    if (tracking) samples = [[startX, event.timeStamp]];
  },{passive:true});
  document.addEventListener('touchmove',event=>{
    if(!tracking)return;
    if (event.touches.length !== 1 || current !== sourceName ||
        modalOpen()) { cleanup(); return; }
    const dx=event.touches[0].clientX-startX,dy=event.touches[0].clientY-startY;
    samples.push([event.touches[0].clientX,event.timeStamp]);while(samples.length>2&&event.timeStamp-samples[0][1]>90)samples.shift();
    if(!horizontal&&Math.abs(dy)>9&&Math.abs(dy)>Math.abs(dx)){cleanup();return;}
    if(!horizontal&&Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.35){
      if (inSideScroller(startTarget)) { cleanup(); return; }
      horizontal = true;
      cancelSlide();
      source = document.getElementById('page-'+current);
      width = document.getElementById('app').getBoundingClientRect().width;
      source.classList.add('swiping-page');
    }
    if(horizontal){
      event.preventDefault();
      if (!reducedMotion()) prepare(dx);
    }
  },{passive:false});
  const settleTouch = (event, cancelled = false) => {
    if (!tracking || !horizontal) { if (!settleTimer) cleanup(); return; }
    const x = event.changedTouches[0]?.clientX ?? startX;
    const dx = x - startX;
    if (cancelled) cleanup(); else settle(dx);
  };
  document.addEventListener('touchend', settleTouch, {passive:true});
  document.addEventListener('touchcancel', event => settleTouch(event, true), {passive:true});
  document.addEventListener('pointercancel', () => { if (tracking && !horizontal) cleanup(); }, {passive:true});
  window.visualViewport?.addEventListener('resize', cleanup);
  window.addEventListener('blur',cleanup);window.addEventListener('resize',cleanup);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cleanup();});
}
