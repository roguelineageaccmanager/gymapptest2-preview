// Motion for explicitly registered content tabs. The existing click handlers
// remain the only path that selects a tab or starts loading its data.
import { fragment, reducedMotion } from './dom.js';

const curve = 'cubic-bezier(.25,.65,.3,1)';
const previews = new Map();
let positions = new WeakMap();
let stopMotion = () => {};
let swipeSelection;

export function registerSectionPreview(group, renderPreview) {
  previews.set(group, renderPreview);
}

export function cancelSectionMotion({ clearScroll = false } = {}) {
  stopMotion();
  if (clearScroll) positions = new WeakMap();
}

function panelFor(tab) {
  const box = tab?.closest('[data-seg]');
  if (box) return [...box.children].find(el => el.dataset.segPanel === tab.dataset.segTab);
  const id = tab?.getAttribute('aria-controls');
  return id ? document.getElementById(id) : null;
}

function sectionGroup(rail) {
  if (!rail) return null;
  const tabs = [...rail.querySelectorAll('[role=tab]:not([disabled])')];
  const index = tabs.findIndex(tab => tab.getAttribute('aria-selected') === 'true');
  const panel = panelFor(tabs[index]);
  if (!panel || tabs.length < 2) return null;
  const scope = panel.closest('.sheet-backdrop');
  const owner = rail.closest('[data-seg], .page') || rail;
  const scroller = scope ? panel.closest('.sheet-body') : window;
  if (!scroller) return null;
  return { rail, tabs, index, panel, scope, owner, scroller, key:rail.dataset.sectionTabs };
}

function activeSheet() {
  return [...document.querySelectorAll('#sheetRoot > .sheet-backdrop:not(.closing)')].at(-1) || null;
}

export function sectionAt(target, x, y) {
  const page = target.closest('.page.active') || document.querySelector('.page.active');
  const scope = activeSheet();
  if (scope && (!scope.classList.contains('open') || !scope.contains(target))) return null;
  if (!scope && (!page || x < 24 || x > innerWidth - 24)) return null;
  if (!scope && !page.contains(target) && !target.matches('html,body,#app')) return null;
  if (!scope && y >= (document.getElementById('bottomNav')?.getBoundingClientRect().top || innerHeight)) return null;
  const direct = target.closest('[data-section-tabs]');
  const container = scope || page;
  for (const rail of direct ? [direct] : container.querySelectorAll('[data-section-tabs]')) {
    if (!container.contains(rail)) continue;
    const group = sectionGroup(rail);
    if (!group || !rail.getClientRects().length || group.panel.hidden) continue;
    const rect = group.panel.getBoundingClientRect();
    const background = !scope && target.matches('html,body,#app,.page.active') && y >= rect.bottom &&
      x >= rect.left && x <= rect.right;
    if (group.panel.contains(target) || rail.contains(target) || background) {
      return { ...group, rect, offset:0 };
    }
  }
  return null;
}

export function sectionDragValid(group) {
  return group.panel.isConnected && !group.panel.hidden && group.scope === activeSheet();
}

const transform = x => 'translate3d(' + x + 'px,0,0)';
const frame = x => ({ transform:transform(x) });
const motionAllowed = panel => !document.documentElement.hasAttribute('data-starting') &&
  !reducedMotion() && typeof panel.animate === 'function';
const scrollAt = scroller => scroller === window ? window.scrollY : scroller.scrollTop;

function tabState(group) {
  const owner = group.scope || group.owner;
  let groups = positions.get(owner);
  if (!groups) positions.set(owner, groups = new Map());
  if (!groups.has(group.key)) groups.set(group.key, new Map());
  return groups.get(group.key);
}

// Temporary views only. IDs used by the live document must stay on the live
// panels, while SVG definitions unique to the outgoing panel can keep theirs.
export function prepareSectionVisual(panel) {
  panel.removeAttribute('hidden');
  panel.removeAttribute('role');
  panel.querySelectorAll('[autofocus]').forEach(node => node.removeAttribute('autofocus'));
  for (const node of [panel, ...panel.querySelectorAll('[id]')]) {
    if (node.id && document.getElementById(node.id)) node.removeAttribute('id');
  }
  return panel;
}

function stageFor(group, rect) {
  const stage = document.createElement('div');
  stage.className = 'section-motion-stage';
  stage.inert = true;
  stage.setAttribute('aria-hidden', 'true');
  const clip = group.scope ? group.scroller.getBoundingClientRect() : { top:0, bottom:innerHeight };
  const top = Math.max(clip.top, rect.top);
  const height = Math.min(clip.bottom, innerHeight) - top;
  if (!rect.width || height <= 0) return null;
  Object.assign(stage.style, { top:top+'px', left:rect.left+'px', width:rect.width+'px', height:height+'px' });
  const tile = document.createElement('div');
  tile.className = 'section-motion-tile';
  tile.style.top = (rect.top - top) + 'px';
  stage.append(tile);
  (group.scope || document.getElementById('app')).append(stage);
  return { stage, tile };
}

function beginMotion(group) {
  stopMotion();
  const animations = [];
  let observer;
  const scroll = scrollAt(group.scroller);
  const finish = () => {
    if (stopMotion !== finish) return;
    stopMotion = () => {};
    observer?.disconnect();
    group.visual?.stage.remove();
    group.panel.classList.remove('section-dragging');
    group.panel.style.removeProperty('transform');
    for (const animation of animations) animation.cancel();
    cancelAnimationFrame(group.raf);
    window.removeEventListener('scroll', onScroll, true);
  };
  const onScroll = e => {
    if ((e.target === document || e.target === group.scroller) && scrollAt(group.scroller) !== scroll) finish();
  };
  stopMotion = finish;
  const sheets = document.getElementById('sheetRoot');
  if (sheets) {
    observer = new MutationObserver(() => { if (!sectionDragValid(group)) finish(); });
    observer.observe(sheets, { childList:true });
    if (group.scope) observer.observe(group.scope, { attributes:true, attributeFilter:['class'] });
  }
  window.addEventListener('scroll', onScroll, { passive:true, capture:true });
  return { animations, finish };
}

function previewFor(group, tab) {
  const content = previews.get(group.key)?.(tab);
  if (content != null) {
    const panel = document.createElement('div');
    // Keep classes used by view-specific spacing without copying the live DOM.
    panel.className = group.panel.className;
    panel.classList.remove('section-dragging');
    panel.append(fragment(content));
    return panel;
  }
  const panel = panelFor(tab);
  return panel && panel !== group.panel ? panel.cloneNode(true) : null;
}

export function dragSection(group, dx) {
  if (!sectionDragValid(group) || !motionAllowed(group.panel)) return;
  if (!group.motion) {
    group.motion = beginMotion(group);
    group.panel.classList.add('section-dragging');
  }
  if (stopMotion !== group.motion.finish) return;
  const direction = Math.sign(-dx);
  const index = group.index + direction;
  const tab = direction && group.tabs[index];
  const width = group.rect.width;
  group.offset = tab ? Math.max(-width, Math.min(dx, width)) : Math.sign(dx) * Math.min(32, Math.abs(dx) * .22);
  group.direction = direction;
  if (group.raf) return;
  group.raf = requestAnimationFrame(() => {
    group.raf = 0;
    if (!sectionDragValid(group)) { group.motion.finish(); return; }
    const next = group.direction && group.tabs[group.index + group.direction];
    if (group.previewTab !== next) {
      group.previewTab = next;
      group.visual?.stage.remove();
      group.visual = null;
      const panel = next && previewFor(group, next);
      if (panel) {
        group.visual = stageFor(group, group.rect);
        group.visual?.tile.append(prepareSectionVisual(panel));
      }
    }
    group.panel.style.transform = transform(group.offset);
    if (group.visual) group.visual.tile.style.transform = transform(group.direction * width + group.offset);
  });
}

export function settleSection(group, dx, speed, cancelled) {
  const distance = Math.abs(dx);
  const direction = Math.sign(-dx);
  const next = group.tabs[group.index + direction];
  const movingBack = Math.abs(speed) > .35 && Math.sign(speed) !== Math.sign(dx);
  const flick = distance >= 26 && Math.abs(speed) >= .42 && !movingBack;
  const commit = direction && next && !cancelled && !movingBack && sectionDragValid(group) &&
    (!group.motion || stopMotion === group.motion.finish) && (distance >= group.rect.width * .24 || flick);
  if (commit) {
    swipeSelection = { tab:next, offset:direction === group.direction ? group.offset : 0 };
    try { next.click(); } finally { swipeSelection = undefined; }
    return;
  }
  if (!group.motion || stopMotion !== group.motion.finish) return;
  cancelAnimationFrame(group.raf);
  const duration = 160;
  const timing = { duration, easing:curve, fill:'forwards' };
  const outgoing = group.panel.animate([frame(group.offset), frame(0)], timing);
  group.motion.animations.push(outgoing);
  if (group.visual) {
    const x = group.direction * group.rect.width;
    group.motion.animations.push(group.visual.tile.animate([frame(x + group.offset), frame(x)], timing));
  }
  outgoing.addEventListener('finish', group.motion.finish, { once:true });
}

export function switchSectionTab(next, update) {
  const group = sectionGroup(next.closest('[data-section-tabs]') || next.closest('[role=tablist]'));
  const index = group?.tabs.indexOf(next);
  if (!group || index < 0) { update(); return false; }
  const direction = Math.sign(index - group.index);
  if (!direction) return false;
  const offset = swipeSelection?.tab === next ? swipeSelection.offset : 0;
  stopMotion();
  const animate = motionAllowed(group.panel);
  const before = animate ? group.panel.getBoundingClientRect() : null;
  // Static groups hide their mounted panels. Dynamic groups replace a keyed
  // panel, so the existing detached outgoing node can be reused directly.
  const nextPanel = panelFor(next);
  const staticPanel = !group.rail.hasAttribute('data-section-replaces') && nextPanel && nextPanel !== group.panel;
  const old = before && staticPanel ? group.panel.cloneNode(true) : group.panel;
  const tabs = tabState(group);
  const previous = scrollAt(group.scroller);
  const fields = panel => [...panel.querySelectorAll('[data-section-draft][id]')];
  tabs.set(group.index, {
    scroll:previous,
    drafts:new Map(fields(group.panel).map(input => [input.id, input.value])),
  });
  const focusWasInPanel = group.panel.contains(document.activeElement);
  update();
  if (focusWasInPanel && next.isConnected) next.focus({preventScroll:true});
  const destination = panelFor(next);
  if (!destination || destination.hidden) return true;
  const restored = tabs.get(index);
  if (restored) for (const input of fields(destination)) {
    if (restored.drafts.has(input.id)) input.value = restored.drafts.get(input.id);
  }
  const requested = restored?.scroll;
  const resting = requested ?? (previous ? Math.min(previous, Math.max(0, previous + group.rail.getBoundingClientRect().top)) : 0);
  // Reading scroll after replacing a panel would force layout even when the
  // section stays at the same offset, including in reduced-motion mode.
  if (resting !== previous) group.scroller.scrollTo({ top:resting, behavior:'instant' });
  if (!before || old.isConnected || !destination.isConnected) return true;
  const after = destination.getBoundingClientRect();
  const incoming = { ...group, panel:destination };
  const motion = beginMotion(incoming);
  incoming.visual = stageFor(incoming, before);
  if (!incoming.visual || !after.width || after.top >= innerHeight) { motion.finish(); return true; }
  incoming.visual.tile.append(prepareSectionVisual(old));
  const width = direction * after.width;
  const timing = { duration:offset ? 180 : 220, easing:curve, fill:'forwards' };
  motion.animations.push(destination.animate([frame(width + offset), frame(0)], timing));
  const outgoing = incoming.visual.tile.animate([frame(offset), frame(-width)], timing);
  motion.animations.push(outgoing);
  outgoing.addEventListener('finish', motion.finish, { once:true });
  return true;
}
