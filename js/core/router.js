// Tabs, the back gesture/button, and swipe navigation between tabs.
// Every overlay (workout screen, sheet, non-home tab) pushes a "layer" onto the
// browser history, so the phone's back gesture closes it instead of leaving the app.
import { dismissUndo, reducedMotion } from './dom.js';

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
const motionCurve = 'cubic-bezier(.25,.65,.3,1)';
let cancelSlide = () => {};
let arrival = [];
let sectionSwipe = null;
function cancelArrival() {
  arrival.forEach(animation => animation.cancel());
  arrival = [];
}
function stopMotion() {
  cancelSlide();
  cancelArrival();
  activeMotion.forEach(animation => animation.cancel());
  activeMotion.clear();
}
function canAnimate(element) {
  if (!reducedMotion()) return typeof element?.animate === 'function';
  stopMotion();
  return false;
}
window.addEventListener('gym:effects-changed', () => { if (reducedMotion()) stopMotion(); });
reduceMotion.addEventListener?.('change', () => { if (reducedMotion()) stopMotion(); });

function playMotion(element, frames, timing) {
  const animation = element.animate(frames, timing);
  activeMotion.add(animation);
  const clear = () => activeMotion.delete(animation);
  animation.addEventListener('finish', clear, { once: true });
  animation.addEventListener('cancel', clear, { once: true });
  return animation;
}

export function animateViewArrival(container, direction = 1) {
  cancelArrival();
  if (!container?.closest('.page.active') || container.closest('.sliding-panels') || !canAnimate(container)) return;
  // The whole view moves in together, sideways like the tab slides: no part
  // drops from the top while another rises from the bottom.
  arrival = [playMotion(container, [
    { transform: `translate3d(${direction * 28}px, 0, 0)`, opacity: .4 },
    { transform: 'none', opacity: 1 },
  ], { duration: 220, easing: motionCurve })];
}

export function animateAddedRows(rows) {
  if (!canAnimate(rows[0])) return;
  for (const row of rows.slice(0, 4)) {
    playMotion(row, [{ transform: 'translateY(4px)', opacity: .7 }, { transform: 'none', opacity: 1 }],
      { duration: 180, easing: motionCurve });
  }
}

function slidePanels({ departed, destination, direction, duration, outgoingTop, offsetX = 0, section = false }) {
  const app = document.getElementById('app');
  const bounds = app.getBoundingClientRect();
  const target = destination.getBoundingClientRect();
  const stageTop = Math.max(0, target.top);
  const height = innerHeight - stageTop;
  if (!bounds.width || !target.width || height <= 0) return;
  const stride = direction * bounds.width;
  const distance = stride * departed.length;
  const translation = x => ({ transform: `translate3d(${x}px, 0, 0)` });
  const stage = document.createElement('div'), strip = document.createElement('div');
  stage.className = 'tab-slide-stage';
  stage.inert = true;
  stage.setAttribute('aria-hidden', 'true');
  Object.assign(stage.style, {
    width: bounds.width + 'px', height: height + 'px',
    left: bounds.left + 'px', top: stageTop + 'px',
  });
  stage.append(strip);
  app.append(stage);
  app.classList.add('sliding-panels');
  if (section) stage.classList.add('section-slide-stage');
  const tiles = departed.map(({ panel, live }, index) => {
    const tile = document.createElement('div');
    tile.className = 'tab-slide-tile';
    Object.assign(tile.style, {
      left: stride * index + 'px',
      paddingLeft: Math.max(0, target.left - bounds.left) + 'px',
      paddingRight: Math.max(0, bounds.right - target.right) + 'px',
    });
    const slot = live ? document.createComment('sliding page') : null;
    if (slot) panel.before(slot);
    const content = document.createElement('div');
    const parentPage = destination.parentElement.closest('.page');
    if (parentPage) {
      // Keep section typography and card spacing while the outgoing copy slides.
      content.className = 'page';
      content.dataset.slidePage = parentPage.id;
    }
    tile.append(content);
    content.append(panel);
    strip.append(tile);
    return { content, panel, slot };
  });
  const offsets = tiles.map(({ panel }, index) => (
    (index === 0 ? outgoingTop : target.top) - panel.getBoundingClientRect().top
  ));
  tiles.forEach(({ content }, index) => {
    if (offsets[index]) content.style.transform = `translateY(${offsets[index]}px)`;
  });
  // Past several tabs: ease in as well as out, so the tabs in between can be seen.
  const timing = { duration, easing: departed.length > 1 ? 'cubic-bezier(.55,0,.25,1)' : motionCurve };
  const incoming = playMotion(destination, [translation(distance + offsetX), translation(0)], timing);
  const outgoing = playMotion(strip, [translation(offsetX), translation(-distance)], { ...timing, fill: 'forwards' });
  // Tab copies take a phone a moment to draw: hold the first frame until they are
  // painted, so the slide does not jump ahead and skip the tabs in between.
  if (!section && departed.length > 1) {
    incoming.pause(); outgoing.pause();
    requestAnimationFrame(() => requestAnimationFrame(() => { if (stage.isConnected) { incoming.play(); outgoing.play(); } }));
  }
  const scrollY = window.scrollY;
  const settle = () => { if (stage.isConnected) cancelSlide(); };
  const onScroll = () => { if (window.scrollY !== scrollY) settle(); };
  const onWheel = event => { if (Math.abs(event.deltaY) > Math.abs(event.deltaX)) settle(); };
  // A tap or keyboard click may scroll to content in the destination. Settle
  // first so its position is measured in the final, untransformed layout.
  destination.addEventListener('click', settle, true);
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('wheel', onWheel, { passive: true });
  cancelSlide = () => {
    cancelSlide = () => {};
    destination.removeEventListener('click', settle, true);
    window.removeEventListener('scroll', onScroll);
    window.removeEventListener('wheel', onWheel);
    tiles.forEach(({ slot, panel }) => slot?.replaceWith(panel));
    stage.remove();
    app.classList.remove('sliding-panels');
    incoming.cancel();
    outgoing.cancel();
  };
  outgoing.addEventListener('finish', settle, { once: true });
  outgoing.addEventListener('cancel', settle, { once: true });
  incoming.addEventListener('cancel', settle, { once: true });
}

export function switchSectionTab(next, update, panelId, renderIntermediate) {
  const rail = next.closest('[role=tablist]');
  const previous = rail?.querySelector('[aria-selected=true]');
  const tabs = rail ? [...rail.querySelectorAll('[role=tab]')] : [];
  const fromIndex = tabs.indexOf(previous), toIndex = tabs.indexOf(next);
  const distance = previous ? toIndex - fromIndex : 0;
  if (!distance) { update(); return; }
  cancelSlide();
  const before = document.getElementById(panelId);
  const outgoingTop = before?.getBoundingClientRect().top;
  const animate = canAnimate(before);
  // Both sections replace their keyed panel on tab changes. Slide the actual
  // outgoing panel, including its already-rendered cards and images.
  update();
  const outgoing = animate && !before.isConnected ? before : null;
  const direction = sectionSwipe?.direction ?? Math.sign(distance);
  const departed = outgoing ? [{ panel: outgoing }] : [];
  if (outgoing && renderIntermediate && !sectionSwipe) {
    for (let index = fromIndex + direction; index !== toIndex; index += direction) {
      departed.push({ panel: renderIntermediate(tabs[index]) });
    }
  }
  const duration = sectionSwipe ? 230 : 245 + 70 * Math.max(0, departed.length - 1);
  const destination = document.getElementById(panelId);
  if (!outgoing || !destination) return;
  // Keep form IDs on the live panel and retain SVG IDs that have no live match.
  for (const {panel} of departed) {
    for (const el of [panel, ...panel.querySelectorAll('[id]')]) {
      if (document.getElementById(el.id)) el.removeAttribute('id');
    }
  }
  slidePanels({ departed, destination, direction, duration, outgoingTop, offsetX: sectionSwipe?.offset ?? 0, section: true });
}

export function go(name, { fromBack = false, fromSwipe = false } = {}) {
  if (!pages[name]) return;
  cancelNavigationSwipe();
  cancelSlide();
  cancelArrival();
  const changed = name !== current;
  const fromIndex = TABS.indexOf(current), toIndex = TABS.indexOf(name);
  const distance = toIndex < 0 ? 1 : fromIndex < 0 ? -1 : toIndex - fromIndex;
  const leaving = document.getElementById('page-' + current);
  const outgoingTop = leaving?.getBoundingClientRect().top;
  const slide = changed && !fromSwipe && fromIndex >= 0 && toIndex >= 0 && canAnimate(leaving) && leaving.getBoundingClientRect().width > 0;
  // Let the page we leave close its own history layers (e.g. the plan editor).
  if (changed) { pages[current]?.leave?.(); dismissUndo(); }
  // Focus inside the page being hidden would be lost: it moves to the new page's heading.
  const focusWasInPage = changed && !!leaving && leaving.contains(document.activeElement);
  current = name;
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
  if (changed) window.scrollTo(0, 0);
  if (changed) {
    const direction = Math.sign(distance);
    if (slide) {
      // The slide passes every tab in between (copies of how they last looked), so a jump
      // from Today to Friends shows Plan, Stats and Meals going by (owner's request, 7 Dec 2026).
      const departed = [{ panel: leaving, live: true }];
      for (let index = fromIndex + direction; index !== toIndex; index += direction) {
        const page = document.getElementById('page-' + TABS[index]);
        if (page && !page.childElementCount) pages[TABS[index]]?.render?.(); // never opened yet
        if (page?.childElementCount) departed.push({ panel: page.cloneNode(true) });
      }
      slidePanels({ departed, destination: document.getElementById('page-' + name), direction, duration: 280 + 170 * (departed.length - 1), outgoingTop });
    } else if (fromIndex < 0 || toIndex < 0) animateViewArrival(document.getElementById('page-' + name), toIndex < 0 ? 1 : -1);
  }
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

export function initNav() {
  document.querySelectorAll('.nav-btn').forEach((b) => b.addEventListener('click', () => go(b.dataset.page)));
  const settleMotion = () => { cancelSlide(); cancelArrival(); };
  for (const event of ['resize', 'blur']) window.addEventListener(event, settleMotion);
  // Only a different account stops a slide: sync status updates (sent on every
  // sync while signed in) used to cut the tab slide off after its first frame.
  let accountId = null;
  window.addEventListener('gym:account', () => {
    import('../cloud/sync.js').then(({ account }) => {
      const id = account.user?.id || null;
      if (id !== accountId) { accountId = id; settleMotion(); }
    }).catch(() => {});
  });
  window.addEventListener('pointerdown', cancelArrival, { capture: true, passive: true });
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
  let section = null, sectionReturn = null, sectionFrame = 0;
  const ignore='input, textarea, select, .no-swipe, .sheet-backdrop, .session, .graph, [data-drag]';

  function sectionAt(target, x, y) {
    const panel = source.querySelector('#stats-panel, #crew-panel');
    if (!panel) return null;
    const rect = panel.getBoundingClientRect();
    const tabRail = target.closest('.app-section-tabs');
    if (!panel.contains(target) && !source.contains(tabRail)) {
      // Short lists leave part of the page blank. Keep that area in the same tab group.
      const pageBackground = target === source || target === source.parentElement || target === document.body || target === document.documentElement;
      if (!pageBackground || y < rect.bottom || y >= document.getElementById('bottomNav').getBoundingClientRect().top) return null;
    }
    const edge = Math.min(56, rect.width * .15);
    if (x < rect.left + edge || x > rect.right - edge) return null;
    const tabs = [...source.querySelectorAll('.app-section-tabs [role=tab]')];
    const selected = tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true');
    return selected >= 0 ? {panel, tabs, selected, offset: 0} : null;
  }

  function adjacentSection({ tabs, selected }, dx) {
    const next = tabs[selected + (dx < 0 ? 1 : -1)];
    return next || (dx < 0 && tabs[selected].dataset.crewTab === 'announcements' ? tabs[selected - 1] : null);
  }

  function dragSection(dx) {
    if (reducedMotion()) return;
    const pull = adjacentSection(section, dx) ? .65 : .19;
    section.offset = Math.sign(dx) * Math.min(90, Math.abs(dx) * pull);
    if (!sectionFrame) sectionFrame = requestAnimationFrame(() => {
      sectionFrame = 0;
      section.panel.style.transform = `translate3d(${section.offset}px, 0, 0)`;
    });
  }

  function settleSection(dx) {
    const { panel, offset } = section;
    const next = Math.abs(dx) >= 36 ? adjacentSection(section, dx) : null;
    cleanup();
    if (next) {
      sectionSwipe = { offset, direction: Math.sign(-dx) };
      try { next.click(); } finally { sectionSwipe = null; }
    } else if (offset && canAnimate(panel)) {
      sectionReturn = playMotion(panel, [{transform:`translate3d(${offset}px, 0, 0)`}, {transform:'none'}], {duration:150, easing:motionCurve});
    }
  }
  const inSideScroller=el=>{
    for(;el&&el!==document.body;el=el.parentElement)if(el.scrollWidth>el.clientWidth+2&&/auto|scroll/.test(getComputedStyle(el).overflowX))return true;
    return false;
  };
  function clearPreview() {
    if(!preview)return;
    const {element,ariaHidden,inert}=preview;
    element.classList.remove('swipe-preview','swipe-settling');element.style.removeProperty('transform');element.style.removeProperty('transition-duration');
    for(const key of ['left','top','width','height'])element.style.removeProperty('--swipe-'+key);
    if(ariaHidden===null)element.removeAttribute('aria-hidden');else element.setAttribute('aria-hidden',ariaHidden);
    element.inert=inert;preview=null;
  }
  function cleanup() {
    clearTimeout(settleTimer);settleTimer=0;clearPreview();
    if(source){source.classList.remove('swiping-page','swipe-settling');source.style.removeProperty('transform');source.style.removeProperty('transition-duration');delete source.dataset.swipeOffset;}
    cancelAnimationFrame(sectionFrame);
    sectionFrame = 0;
    section?.panel.classList.remove('section-dragging');
    section?.panel.style.removeProperty('transform');
    section = null;
    sectionReturn?.cancel();
    sectionReturn = null;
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
      preview={name:next,element,direction,ariaHidden:element.getAttribute('aria-hidden'),inert:element.inert};
      element.inert=true;element.setAttribute('aria-hidden','true');
      element.style.setProperty('--swipe-left',(rect.x-(Number(source.dataset.swipeOffset)||0))+'px');
      element.style.setProperty('--swipe-top',top+'px');element.style.setProperty('--swipe-width',rect.width+'px');
      element.style.setProperty('--swipe-height',Math.max(0,(window.visualViewport?.height||innerHeight)-top)+'px');
      element.classList.add('swipe-preview');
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
    const accepted=!cancel&&preview&&!reversed&&(flick||Math.abs(dx)>Math.min(96,Math.max(64,width*.2)));
    const destination=accepted?preview.name:null;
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
    tracking=event.touches.length===1&&!event.target.closest(ignore)&&TABS.includes(current)&&(window.visualViewport?.scale||1)===1;
    if(!tracking)return;
    startX=event.touches[0].clientX;startY=event.touches[0].clientY;sourceName=current;
    startTarget=event.target;samples=[[startX,event.timeStamp]];
  },{passive:true});
  document.addEventListener('touchmove',event=>{
    if(!tracking)return;
    if(event.touches.length!==1||current!==sourceName){cleanup();return;}
    const dx=event.touches[0].clientX-startX,dy=event.touches[0].clientY-startY;
    samples.push([event.touches[0].clientX,event.timeStamp]);while(samples.length>2&&event.timeStamp-samples[0][1]>90)samples.shift();
    if(!horizontal&&Math.abs(dy)>12&&Math.abs(dy)>Math.abs(dx)){cleanup();return;}
    if(!horizontal&&Math.abs(dx)>12&&Math.abs(dx)>Math.abs(dy)*1.4){
      if (inSideScroller(startTarget)) { cleanup(); return; }
      source=document.getElementById('page-'+current);
      width=document.getElementById('app').getBoundingClientRect().width;
      section = sectionAt(startTarget, startX, startY);
      horizontal=true;
      cancelSlide();
      if (section && !reducedMotion()) section.panel.classList.add('section-dragging');
      else if (!section) source.classList.add('swiping-page');
    }
    if(horizontal){
      event.preventDefault();
      if (section) dragSection(dx);
      else prepare(dx);
    }
  },{passive:false});
  document.addEventListener('touchend',event=>{
    if(!tracking||!horizontal){if(!settleTimer)cleanup();return;}
    const dx = event.changedTouches[0].clientX - startX;
    if (section) settleSection(dx);
    else settle(dx);
  },{passive:true});
  document.addEventListener('touchcancel',cleanup,{passive:true});
  window.addEventListener('blur',cleanup);window.addEventListener('resize',cleanup);
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cleanup();});
}
