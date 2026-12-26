// Motion for explicitly registered content tabs. The existing click handlers
// remain the only path that selects a tab or starts loading its data.
import { reducedMotion } from './dom.js';

// Keep the same curve as --ease on sheets and controls.
export const panelTiming = { duration:180, easing:'cubic-bezier(.2,.8,.2,1)' };
export const panelArrival = [
  { transform:'translateY(8px)', opacity:.6 },
  { transform:'none', opacity:1 },
];
let positions = new WeakMap();
let stopMotion = () => {};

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

export function switchSectionTab(next, update) {
  const group = sectionGroup(next.closest('[data-section-tabs]') || next.closest('[role=tablist]'));
  const index = group?.tabs.indexOf(next);
  if (!group || index < 0) { update(); return false; }
  if (index === group.index) return false;
  stopMotion();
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
  if (motionAllowed(destination)) {
    const animation = destination.animate(panelArrival, panelTiming);
    const cancel = () => {
      stopMotion = () => {};
      animation.cancel();
    };
    stopMotion = cancel;
    animation.onfinish = () => { if (stopMotion === cancel) stopMotion = () => {}; };
  }
  return true;
}
