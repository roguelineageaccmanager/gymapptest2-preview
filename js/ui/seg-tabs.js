// Two (or more) buttons that switch between panels, e.g. Workout / Meals.
// The choice is remembered per key, so a panel that re-renders keeps its tab.
import { html, render } from '../core/dom.js';
import { icons, navIcons } from './icons.js';
import { switchSectionTab } from '../core/section-tabs.js';

const chosen = new Map();
let wired = false;

function wire() {
  if (wired) return;
  wired = true;
  const select = (box, button) => {
    chosen.set(box.dataset.seg, button.dataset.segTab);
    box.querySelectorAll(':scope > .segmented [data-seg-tab]').forEach(tab => {
      tab.setAttribute('aria-selected', String(tab === button));
      tab.tabIndex = tab === button ? 0 : -1;
    });
    box.querySelectorAll(':scope > [data-seg-panel]').forEach(panel => {
      panel.hidden = panel.dataset.segPanel !== button.dataset.segTab;
    });
  };
  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-seg-tab]');
    const box = button?.closest('[data-seg]');
    if (box) switchSectionTab(button, () => select(box,button));
  });
  document.addEventListener('keydown', (event) => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key)) return;
    const button = event.target.closest('[data-seg-tab]');
    const box = button?.closest('[data-seg]');
    if (!box) return;
    const tabs = [...box.querySelectorAll(':scope > .segmented [data-seg-tab]')];
    const index = tabs.indexOf(button), last = tabs.length - 1;
    const direction = getComputedStyle(box).direction === 'rtl' ? -1 : 1;
    const offset = event.key === 'ArrowLeft' ? -direction : direction;
    const next = tabs[event.key === 'Home' ? 0 : event.key === 'End' ? last : (index + offset + tabs.length) % tabs.length];
    if (!next) return;
    event.preventDefault();
    event.stopPropagation();
    switchSectionTab(next, () => select(box,next));
    next.focus({preventScroll:true});
  }, true);
}

function tabContent(tab) {
  const icon = ({Defaults:icons.sliders,'Gym weight plates':icons.plate,Overview:icons.label,Equipment:icons.dumbbell,Variants:icons.copy,Exercises:icons.dumbbell,Basics:icons.label,Workout:icons.dumbbell,Meals:navIcons.diet,Stats:navIcons.stats})[tab.label] || icons.label;
  return html`${icon}<span>${tab.label}</span>${tab.hint ? html`<span class="seg-hint">${icons.chevron}<span class="sr-only">${tab.hint}</span></span>` : ''}`;
}

// Refresh one tab without replacing open editors in its siblings.
export function updateSegTab(box, index, tab) {
  render(box.querySelector(`:scope > .segmented [data-seg-tab="${index}"]`), tabContent(tab));
  render(box.querySelector(`:scope > [data-seg-panel="${index}"]`), tab.body);
}

/** tabs: [{ label, body, hint? }]; key: remembers the chosen tab across re-renders. */
export function segTabs(key, tabs) {
  wire();
  const active = String(Math.min(Number(chosen.get(key) || 0), tabs.length - 1));
  return html`<div class="seg-tabs" data-seg="${key}">
    <div class="segmented small" role="tablist" data-section-tabs="segmented">${tabs.map((tab, i) => html`<button type="button" role="tab" data-seg-tab="${i}" aria-selected="${String(i) === active ? 'true' : 'false'}" tabindex="${String(i) === active ? '0' : '-1'}">${tabContent(tab)}</button>`)}</div>
    ${tabs.map((tab, i) => html`<div class="seg-panel" role="tabpanel" aria-label="${tab.label}" data-seg-panel="${i}"${String(i) === active ? '' : html` hidden`}>${tab.body}</div>`)}
  </div>`;
}

/** Starts the next segTabs with this key on its first tab. */
export const resetSegTabs = key => chosen.delete(key);
