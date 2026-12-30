// DOM helpers. Every string that reaches the page goes through html``, which
// escapes interpolated values unless they are already SafeHtml. With Trusted
// Types enforced by the CSP, the escaped strings enter the DOM only through
// the policy below.

class SafeHtml {
  constructor(value) { this.value = value; }
  toString() { return this.value; }
}

const ENTITIES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };

export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => ENTITIES[c]);
}

/** Trusted markup that should not be escaped (icons, already-built fragments). */
export function raw(markup) {
  return new SafeHtml(String(markup ?? ''));
}

function part(value) {
  if (value == null || typeof value === 'boolean') return '';
  if (value instanceof SafeHtml) return value.value;
  if (Array.isArray(value)) return value.map(part).join('');
  return esc(value);
}

export function html(strings, ...values) {
  let out = strings[0];
  values.forEach((value, i) => { out += part(value) + strings[i + 1]; });
  return new SafeHtml(out);
}

// The only way markup reaches innerHTML. Input is either built by html`` (all
// values escaped) or fixed strings from this codebase.
const policy = globalThis.trustedTypes?.createPolicy?.('tracker', {
  createHTML: (s) => s,
  // Allow only the workers bundled with the app.
  createScriptURL: (u) => { if (u !== 'sw.js' && !['js/meal-worker.js','js/barcode-worker.js','vendor/food-scan/worker.min.js'].includes(u)) throw new TypeError('Script URL not allowed: ' + u); return u; },
}) ?? null;

/** Script URL accepted by the Trusted Types policy. */
export const scriptURL = (u) => (policy ? policy.createScriptURL(u) : u);

/** Parses content into a fragment. */
export function fragment(content) {
  const tpl = document.createElement('template');
  const markup = part(content);
  tpl.innerHTML = policy ? policy.createHTML(markup) : markup;
  return tpl.content;
}

const focusable = 'a[href], button:not([disabled]), input:not([disabled]):not([type=hidden]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

function focusHeading(el, selector = 'h1, h2') {
  const h = el.querySelector(selector);
  if (!h) return false;
  if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
  h.focus({ preventScroll: true });
  return true;
}

/**
 * Updates `el` to show `content`, changing only what differs. Elements that
 * stay keep their identity, so focus, caret, scroll position and screen-reader
 * position survive background refreshes. Rows can carry data-key to be matched
 * by identity instead of position. If the focused control disappears (e.g. a
 * row was removed by a server update), focus moves to the same row, the next
 * row, or the page heading instead of being lost.
 */
export function render(el, content) {
  if (!el) return;
  const next = fragment(content);
  const active = document.activeElement;
  const hadFocus = !!active && active !== document.body && el.contains(active);
  // A different view (marked with data-view on its first element) is a new
  // screen: replace it, so a button being clicked is never morphed into another.
  const view = (node) => node?.firstElementChild?.getAttribute('data-view') ?? null;
  if (!el.firstChild || view(el) !== view(next)) {
    el.replaceChildren(next);
    if (hadFocus) focusHeading(el);
    return;
  }
  const row = hadFocus ? active.closest('[data-key]') : null;
  const siblings = row && row.parentElement ? [...row.parentElement.children] : [];
  const at = siblings.indexOf(row);
  // Where focus goes if the row disappears: the same row, the next, the previous ones.
  const keys = row ? [row, ...siblings.slice(at + 1), ...siblings.slice(0, at).reverse()].map((n) => n.getAttribute('data-key')).filter(Boolean) : [];
  const ancestors = [];
  for (let n = active?.parentElement; hadFocus && n && n !== el; n = n.parentElement) ancestors.push(n);
  const selection = hadFocus && typeof active.selectionStart === 'number' ? [active.selectionStart, active.selectionEnd] : null;
  morphChildren(el, next);
  if (!hadFocus) return;
  // A control that became disabled still looks focused here, but the browser
  // drops its focus a frame later, so it counts as lost.
  const usable = active.isConnected && el.contains(active) && !active.matches(':disabled');
  if (usable && document.activeElement === active) return;
  if (usable) {
    active.focus({ preventScroll: true });
    if (selection) { try { active.setSelectionRange(...selection); } catch { /* not a text field */ } }
    return;
  }
  for (const k of keys) {
    const target = el.querySelector(`[data-key="${CSS.escape(k)}"]`);
    if (!target) continue;
    if (/^H[1-6]$/.test(target.tagName)) { focusHeading(target.parentElement, `[data-key="${CSS.escape(k)}"]`); return; }
    const control = target.matches(focusable) || target.getAttribute('tabindex') === '-1' ? target : target.querySelector(focusable);
    // Never hand focus to a destructive control the user did not choose, nor
    // to the same action for another item (e.g. "Cancel request" of the next
    // person): that would invite the wrong thing to be done.
    if (control && !control.matches('.danger, .btn-danger') && !(active.nodeType === 1 && control.nodeType === 1 && actionOf(control) && actionOf(control) === actionOf(active))) {
      control.focus({ preventScroll: true });
      return;
    }
  }
  // Then the heading of the closest section that is still there, then the page heading.
  const scope = ancestors.find((n) => n.isConnected && el.contains(n) && n.querySelector('h2, h3'));
  if (scope) {
    // The heading just above where the row was (e.g. "Blocked people", not the card's first heading).
    const ref = ancestors.find((n) => n.isConnected && el.contains(n));
    const before = [...scope.querySelectorAll('h2, h3')].filter((h) => h.compareDocumentPosition(ref) & Node.DOCUMENT_POSITION_FOLLOWING && !h.contains(ref));
    const h = before.pop() || scope.querySelector('h2, h3');
    if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1');
    h.focus({ preventScroll: true });
    return;
  }
  focusHeading(el);
}

/** Replaces the content outright (a new screen, not an update of the current one). */
export function replaceContent(el, content) {
  if (el) el.replaceChildren(fragment(content));
}

/** Inserts content at the end of `el`. */
export function appendContent(el, content) {
  if (el) el.append(fragment(content));
}

const keyOf = (n) => (n.nodeType === 1 ? n.getAttribute('data-key') || (n.id ? '#' + n.id : null) : null);

function sameKind(a, b) {
  return a.nodeType === b.nodeType && (a.nodeType !== 1 || (a.tagName === b.tagName && a.getAttribute('type') === b.getAttribute('type')));
}

function morphChildren(from, to) {
  if (!from.firstChild && !to.firstChild) return;
  const children = [...to.childNodes];
  const wanted = new Set(children.map(keyOf).filter(Boolean));
  const keyed = new Map();
  [...from.childNodes].forEach((n) => { const k = keyOf(n); if (k) keyed.set(k, n); });
  let cursor = from.firstChild;
  children.forEach((next) => {
    // Keyed nodes that are no longer wanted go first, so they never stand
    // between an unkeyed node and its match.
    while (cursor && keyOf(cursor) && !wanted.has(keyOf(cursor))) { const n = cursor.nextSibling; cursor.remove(); cursor = n; }
    const k = keyOf(next);
    let match = null;
    if (k) {
      match = keyed.get(k) || null;
      if (match && !sameKind(match, next)) match = null;
    } else if (cursor && !keyOf(cursor) && sameKind(cursor, next) && sameAction(cursor, next)) {
      match = cursor;
    } else if (cursor && !keyOf(cursor)) {
      match = unkeyedAhead(cursor, next);
    }
    if (match) {
      // Moving an element blurs it, so remove what stands in front of it
      // instead, as long as those nodes are not needed later.
      while (cursor && cursor !== match && !wanted.has(keyOf(cursor)) && isAfter(match, cursor)) {
        const n = cursor.nextSibling;
        cursor.remove();
        cursor = n;
      }
      if (match === cursor) cursor = cursor.nextSibling;
      else if (match.contains(document.activeElement)) {
        // Moving the focused node would blur it: move what stands in front of it behind it instead.
        const after = match.nextSibling;
        for (let n = cursor; n && n !== match;) { const nx = n.nextSibling; from.insertBefore(n, after); n = nx; }
        cursor = match.nextSibling;
      } else from.insertBefore(match, cursor);
      morphNode(match, next);
      if (k) keyed.delete(k);
    } else {
      from.insertBefore(next, cursor);
    }
  });
  while (cursor) { const n = cursor.nextSibling; cursor.remove(); cursor = n; }
}

// An unkeyed element was removed in front of the one wanted next: find that
// one a few elements further on, unless the current one is itself wanted a
// little later (then something was inserted instead, and nothing matches).
const LOOKAHEAD = 6;
const actionOf = (n) => n.getAttributeNames().filter((a) => a.startsWith('data-')).sort().join(',');
const signature = (n) => (n.nodeType === 1 ? n.tagName + '|' + (n.getAttribute('type') || '') + '|' + (n.getAttribute('class') || '') + '|' + actionOf(n) : null);
// Two unkeyed elements of the same kind are only the same control if they do
// the same thing (same data-* attributes): Share must never turn into Delete.
const sameAction = (a, b) => a.nodeType !== 1 || actionOf(a) === actionOf(b);
function unkeyedAhead(cursor, next) {
  if (next.nodeType !== 1 || cursor.nodeType !== 1) return null;
  const want = signature(next), have = signature(cursor);
  const ahead = (start, limit) => {
    const out = [];
    for (let n = start; n && out.length < limit; n = n.nextSibling) {
      if (n.nodeType !== 1) continue;
      if (keyOf(n)) break;
      out.push(n);
    }
    return out;
  };
  if (ahead(next.nextSibling, LOOKAHEAD).some((n) => signature(n) === have)) return null;
  return ahead(cursor.nextSibling, LOOKAHEAD).find((n) => signature(n) === want) || null;
}

function isAfter(node, ref) {
  return !!(ref.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING);
}

function morphNode(a, b) {
  if (a.nodeType === 3 || a.nodeType === 8) {
    if (a.nodeValue !== b.nodeValue) a.nodeValue = b.nodeValue;
    return;
  }
  // Compare unchanged cards and icons in the browser instead of visiting
  // every descendant in JS. A select's live selectedIndex still needs to
  // follow the declared option even when its markup has not changed.
  if (a.isEqualNode(b) && a.tagName !== 'SELECT' && !a.querySelector('select')) return;
  const isField = a.matches('input, textarea, select');
  const focused = isField && a === document.activeElement;
  const oldValue = a.getAttribute('value'), oldChecked = a.hasAttribute('checked');
  // Headings made focusable as a focus fallback (tabindex="-1") stay focusable.
  const keep = (name) => name === 'tabindex' && /^H[1-6]$/.test(a.tagName) && a.getAttribute('tabindex') === '-1';
  [...a.attributes].forEach((attr) => { if (!b.hasAttribute(attr.name) && !keep(attr.name)) a.removeAttribute(attr.name); });
  [...b.attributes].forEach((attr) => {
    if (focused && isField && (attr.name === 'value' || attr.name === 'checked')) return;
    if (a.getAttribute(attr.name) !== attr.value) a.setAttributeNode(attr.cloneNode()); // older WebViews reject some parsed names in setAttribute
  });
  if (isField && !focused) {
    // Only apply what the app changed: text the user typed into a field the
    // app did not touch survives a background refresh.
    if (a.type === 'checkbox' || a.type === 'radio') {
      if (b.hasAttribute('checked') !== oldChecked) a.checked = b.hasAttribute('checked');
    } else if (a.tagName === 'TEXTAREA') {
      if (b.textContent !== a.defaultValue) a.value = b.textContent;
    } else if (a.tagName !== 'SELECT' && b.getAttribute('value') !== oldValue) {
      a.value = b.getAttribute('value') ?? '';
    }
  }
  if (a.tagName === 'TEXTAREA') return;
  morphChildren(a, b);
  if (a.tagName === 'SELECT' && !focused) {
    const sel = [...b.options].findIndex((o) => o.hasAttribute('selected'));
    if (sel >= 0) a.selectedIndex = sel;
  }
}

export const $ = (id) => document.getElementById(id);

/** Delegated event listener: handler(event, matchedElement). Busy (aria-disabled) controls are ignored. */
export function on(root, type, selector, handler, options) {
  root.addEventListener(type, (event) => {
    const target = event.target.closest?.(selector);
    if (!target || !root.contains(target)) return;
    if (target.getAttribute('aria-disabled') === 'true') { event.preventDefault(); return; }
    handler(event, target);
  }, options);
}

/** Marks a control busy without disabling it (disabling a focused control blurs it). */
export function busyAttr(isBusy) {
  return isBusy ? raw(' aria-disabled="true"') : '';
}

let toastTimer = null;
let toastOrigin = null;
let errorUntil = 0;
let shown = 0; // counts the messages shown, so a late answer can tell what came after its request
const waiting = []; // background messages held back while an Undo or an error is on screen
const TOAST_RESUME_MS = 1300;
let current = null; // { message, options, waited, at } of the message on screen
let toastLayoutObserver;
function positionTopToast() {
  const el = $('toast');
  if (!el.classList.contains('show')) return;
  if (current?.options.placement === 'top') {
    el.style.removeProperty('--toast-anchor-bottom');
    return;
  }
  const anchor = document.body.classList.contains('session-open')
    ? document.querySelector('#session .session-top')
    : document.querySelector('.page.active .editor-top') || $('updateNotice');
  const bottom = anchor?.getClientRects().length ? Math.max(0, anchor.getBoundingClientRect().bottom) : 0;
  el.style.setProperty('--toast-anchor-bottom', bottom + 'px');
  // Never cover the control that was just pressed (e.g. Install latest update):
  // when it sits where the toast would appear, the toast moves below it.
  const box = el.getBoundingClientRect();
  const pressed = [toastOrigin, document.activeElement, document.querySelector('.page.active [data-apply-update], .page.active [data-apply-android-update]')]
    .find(c => c && c !== document.body && c.isConnected && !el.contains(c) && c.getClientRects().length && (() => {
      const r = c.getBoundingClientRect();
      return r.bottom > box.top - 4 && r.top < box.bottom + 4 && r.right > box.left && r.left < box.right;
    })());
  if (pressed) el.style.setProperty('--toast-anchor-bottom', Math.max(bottom, pressed.getBoundingClientRect().bottom) + 'px');
}
// Toasts stack: when a new one arrives while another is still showing, the older
// one moves underneath (a copy, with its button still working) and finishes its
// own time there instead of being replaced.
function toastStack() {
  let stack = $('toastStack');
  if (!stack) { stack = document.createElement('div'); stack.id = 'toastStack'; stack.className = 'toast-stack'; document.body.append(stack); }
  return stack;
}
function placeToastStack() {
  const stack = $('toastStack'), el = $('toast');
  if (!stack || !el) return;
  const box = el.classList.contains('show') ? el.getBoundingClientRect() : null;
  stack.style.setProperty('--stack-top', (box ? box.bottom + 8 : parseFloat(getComputedStyle(el).top) || 12) + 'px');
}
function pushDownCurrent(el, group) {
  // Plain confirmations expire on replacement. Never offer an obsolete Undo.
  if (group && $('toastStack')?.firstElementChild?.dataset.group === group) $('toastStack').replaceChildren();
  if (!current?.options.action || (group && group === current.options.group) ||
      !el.classList.contains('show') || el.classList.contains('under-sheet')) return;
  const left = (current.until || 0) - Date.now();
  if (left < 400) return;
  const stack = toastStack();
  const ghost = el.cloneNode(true);
  ghost.removeAttribute('id'); ghost.removeAttribute('aria-hidden'); ghost.className = 'toast toast-ghost has-action';
  if (current.options.group) ghost.dataset.group = current.options.group;
  const action = current.options?.action, button = ghost.querySelector('.toast-action');
  if (button) { button.removeAttribute('aria-keyshortcuts'); button.onclick = () => { ghost.remove(); action?.onClick?.(); }; }
  swipeAway(ghost, () => ghost, () => ghost.remove());
  stack.prepend(ghost);
  while (stack.children.length > 1) stack.lastElementChild.remove();
  setTimeout(() => { ghost.classList.add('leaving'); setTimeout(() => ghost.remove(), 220); }, Math.min(left, 10000));
}
const nextWaiting = () => { const w = waiting.shift(); if (w) toast(w.message, { ...w.options, waited: true }); };
// Clear account-bound senders immediately, including messages under a sheet.
export function clearSenderToasts() {
  for (let i=waiting.length-1;i>=0;i--) if (waiting[i].options.isCurrent) waiting.splice(i,1);
  $('toastStack')?.querySelectorAll('.toast-ghost:has(.toast-person)').forEach(el=>el.remove());
  const el = $('toast');
  if (el && current?.options.isCurrent) { hideToast(el); el.replaceChildren(); }
}
/**
 * Short message. `action: { label, onClick }` adds a button (e.g. Undo).
 * Errors stay longer and are announced assertively (through a separate alert
 * region). A background message waits while an Undo is on screen and does not
 * push aside a recent error; the user's own next result replaces either. The
 * toast stays while it has focus or a mouse pointer.
 * `since` (from toastLater) marks a late answer: anything shown after its
 * request is newer, so the answer then waits like a background message.
 */
export function toast(message, options = {}) {
  if (options.isCurrent && !options.isCurrent()) {
    if (options.waited) queueMicrotask(nextWaiting);
    return;
  }
  // background: not caused by the user (e.g. a friend's gym date); such a
  // message never pushes aside an error the user still has to read.
  const { tone = 'default', ms = 2000, action = null, since = null } = options;
  const background = !!options.background || (since != null && shown > since);
  const el = $('toast');
  if (!el) return;
  wireToast(el);
  const alert = $('toastAlert');
  // A background message waits while an Undo is on screen; the user's own
  // next result replaces it (they have moved on).
  // A background message also waits while an error is still to be read; none is dropped.
  // Background messages queue behind whatever is showing, one at a time, instead of stacking.
  const busy = el.classList.contains('show') && (background || el.classList.contains('has-action') || Date.now() < errorUntil);
  // Behind a dialog nothing can be seen: a message waits until it closes
  // (an Undo is kept, hidden, so it can be used afterwards).
  if ((!action || action.shortcut === false) && ((background && busy) || el.classList.contains('under-sheet'))) {
    if (!waiting.some((w) => w.message === message)) waiting.push({ message, options });
    return;
  }
  // A message that waited its turn and has barely been seen goes back to the
  // front of the queue instead of being replaced (e.g. by a dialog's result).
  if (current?.waited && el.classList.contains('show') && Date.now() - current.at < 2000 && current.message !== message) {
    waiting.unshift({ message: current.message, options: current.options });
  }
  if (options.group || current?.message !== message) pushDownCurrent(el, options.group);
  current = { message, options, waited: !!options.waited, at: Date.now() };
  if (!background && tone !== 'error') errorUntil = 0; // the user moved on: their new result replaces the error
  if (el.contains(document.activeElement)) returnFocus(el); // replacing a toast the user is on
  const active = document.activeElement;
  if (active && active !== document.body && !el.contains(active)) toastOrigin = active;
  const symbol = document.createElement('span');
  symbol.className = options.leading ? 'toast-person' : 'toast-symbol';
  symbol.setAttribute('aria-hidden', 'true');
  if (options.leading) render(symbol, options.leading());
  const text = document.createElement('span');
  text.className = 'toast-message';
  text.textContent = message;
  el.replaceChildren(symbol, text);
  if (action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'toast-action';
    b.textContent = action.label;
    if (action.shortcut !== false) b.setAttribute('aria-keyshortcuts', 'Control+Z Meta+Z');
    b.inert = sheetOpen(); // a dialog is modal: its Undo waits until it is closed
    b.onclick = () => { hideToast(el); action.onClick(); };
    el.append(' ', b);
  }
  const assertive = tone === 'error' && !action && alert;
  if (alert) alert.textContent = assertive ? message : '';
  // The visible toast is a polite status; an error is read from the alert region instead.
  if (assertive) el.setAttribute('aria-hidden', 'true');
  else el.removeAttribute('aria-hidden');
  el.dataset.tone = tone;
  el.classList.toggle('has-action', !!action);
  el.classList.add('show');
  positionTopToast();
  toastLayoutObserver?.disconnect();
  if (typeof ResizeObserver !== 'undefined') {
    toastLayoutObserver ||= new ResizeObserver(positionTopToast);
    document.querySelectorAll('#updateNotice, #session .session-top').forEach(element => toastLayoutObserver.observe(element));
  }
  // The update pill pops in from slightly higher; measure again once it has settled.
  $('updateNotice')?.addEventListener('animationend', positionTopToast, { once: true });
  shown++;
  const duration = tone === 'error' ? Math.max(ms, 6000) : action ? Math.max(ms, 10000) : ms;
  if (tone === 'error') errorUntil = Date.now() + duration;
  current.until = Date.now() + duration;
  requestAnimationFrame(placeToastStack); setTimeout(placeToastStack, 400);
  if (el.classList.contains('under-sheet')) clearTimeout(toastTimer); // waits, hidden, until the dialog closes
  else scheduleHide(el, duration);
}

/**
 * For an answer that arrives after an await: call it when the request starts,
 * and show the answer with the function it returns. If the user got a newer
 * message meanwhile (e.g. an Undo), the answer waits behind it.
 */
export function toastLater() {
  const since = shown;
  return (message, options = {}) => toast(message, { ...options, since });
}

const sheetOpen = () => !!document.querySelector('#sheetRoot .sheet-backdrop:not(.closing)');

/**
 * While a dialog is open the toast is hidden (it would cover the dialog's
 * buttons). An Undo waits, hidden and with its time paused, and is shown and
 * read again when the dialog closes; a plain message just goes. Messages that
 * arrive meanwhile wait and follow. Called by the sheets.
 */
export function updateToastReach() {
  const el = $('toast');
  if (!el) return;
  const open = sheetOpen(), was = el.classList.contains('under-sheet');
  const b = el.querySelector('.toast-action');
  if (b) b.inert = open;
  if ($('toastStack')) $('toastStack').inert = open;
  el.classList.toggle('under-sheet', open);
  if (open === was) return;
  const shown = el.classList.contains('show'), undo = el.classList.contains('has-action');
  if (open) {
    if (shown && undo) clearTimeout(toastTimer);
    else if (shown) {
      // An error still to be read comes back after the dialog; a plain message just goes.
      if (current && current.options.tone === 'error' && Date.now() < errorUntil) waiting.unshift({ message: current.message, options: current.options });
      hideToast(el);
    }
  } else if (shown) {
    if (current?.options.isCurrent && !current.options.isCurrent()) { hideToast(el); return; }
    positionTopToast();
    requestAnimationFrame(placeToastStack);
    el.replaceChildren(...el.childNodes); // read again by screen readers
    scheduleHide(el, undo ? 6000 : TOAST_RESUME_MS);
  } else {
    // A moment later, so the dialog's own result (e.g. "Renamed.") comes first;
    // what waited follows it.
    setTimeout(() => { if (!el.classList.contains('show') && !el.classList.contains('under-sheet')) nextWaiting(); }, 300);
  }
}

/** Removes an Undo whose screen has gone (page change, workout closed): it could no longer act. */
export function dismissUndo() {
  const el = $('toast');
  if (el && el.classList.contains('show') && el.classList.contains('has-action')) hideToast(el);
}

// Ctrl/Cmd+Z runs the Undo on screen (Undo is far down the tab order), and
// Escape dismisses it; not while a dialog is open or a field is being edited.
if (typeof document !== 'undefined') {
  document.addEventListener('keydown', (e) => {
    const el = $('toast');
    const undo = el && el.classList.contains('show') ? el.querySelector('.toast-action') : null;
    if (!undo || sheetOpen()) return;
    const typing = e.target.closest?.('input:not([type=checkbox]):not([type=radio]), textarea, select, [contenteditable]');
    if ((e.ctrlKey || e.metaKey) && !e.shiftKey && e.key.toLowerCase() === 'z' && !typing && undo.hasAttribute('aria-keyshortcuts')) { e.preventDefault(); undo.click(); }
    // Escape dismisses the Undo first (before e.g. closing the workout screen).
    else if (e.key === 'Escape' && !e.defaultPrevented) { e.stopPropagation(); hideToast(el); }
  }, true);
}

function scheduleHide(el, ms) {
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => hideToast(el), ms);
}

/**
 * Lets a toast be flicked away: it follows the finger left, right or up, and a
 * drag past ~56px (or a quick flick) dismisses it; a short drag springs back.
 * `token` guards against the toast being replaced mid-swipe.
 */
function swipeAway(el, token, dismiss) {
  let start = null;
  const reset = () => { el.style.translate = ''; el.style.opacity = ''; el.style.transition = ''; };
  el.addEventListener('touchstart', event => {
    const touch = event.touches[0];
    start = event.touches.length === 1 && { x: touch.clientX, y: touch.clientY, t: Date.now(), token: token(), dx: 0, dy: 0 };
  }, { passive: true });
  el.addEventListener('touchmove', event => {
    if (!start) return;
    const touch = event.touches[0];
    const dx = touch.clientX - start.x, dy = Math.min(0, touch.clientY - start.y);
    if (!start.moved && Math.hypot(dx, dy) < 8) return;
    start.moved = true;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    start.dx = horizontal ? dx : 0; start.dy = horizontal ? 0 : dy;
    el.style.transition = 'none';
    el.style.translate = `${start.dx}px ${start.dy}px`;
    el.style.opacity = String(Math.max(.25, 1 - Math.hypot(start.dx, start.dy) / 160));
  }, { passive: true });
  el.addEventListener('touchcancel', () => { start = null; reset(); });
  el.addEventListener('touchend', () => {
    const s = start; start = null;
    if (!s?.moved) return;
    const distance = Math.hypot(s.dx, s.dy), fast = distance > 24 && Date.now() - s.t < 220;
    if (s.token === token() && (distance >= 56 || fast)) {
      el.style.transition = 'translate .16s ease-out, opacity .16s ease-out';
      el.style.translate = s.dx ? `${Math.sign(s.dx) * 140}%` + ' 0' : `0 ${Math.min(s.dy, 0) - 60}px`;
      el.style.opacity = '0';
      setTimeout(() => { dismiss(); setTimeout(reset, 200); }, 150);
    } else {
      el.style.transition = 'translate .2s ease, opacity .2s ease';
      el.style.translate = ''; el.style.opacity = '';
      setTimeout(() => { el.style.transition = ''; }, 220);
    }
  }, { passive: true });
}

function wireToast(el) {
  if (el.dataset.wired) return;
  el.dataset.wired = '1';
  // Swipe it away: it follows the finger sideways or up and goes past a short distance.
  swipeAway(el, () => current, () => hideToast(el));
  window.addEventListener('scroll', positionTopToast, { passive: true });
  const hold = () => clearTimeout(toastTimer);
  const resume = () => { if (el.classList.contains('show') && !el.classList.contains('under-sheet')) scheduleHide(el, TOAST_RESUME_MS); };
  el.addEventListener('focusin', hold);
  // Only a mouse holds it: a tap fires enter but no leave until something else is tapped.
  el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') hold(); });
  el.addEventListener('focusout', (e) => { if (!el.contains(e.relatedTarget)) resume(); });
  el.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !el.contains(document.activeElement)) resume(); });
}

// Focus on the toast goes back to where the user was, not to the page top.
function returnFocus(el) {
  if (!el.contains(document.activeElement)) return;
  const origin = toastOrigin;
  if (origin && origin.isConnected && !origin.closest('[inert]') && !origin.matches(':disabled')) origin.focus({ preventScroll: true });
  else focusHeading(document.querySelector('#session:not([hidden])') || document.querySelector('.page.active') || document.body);
}

function hideToast(el) {
  if (current) current.until = 0;
  requestAnimationFrame(placeToastStack);
  toastLayoutObserver?.disconnect();
  clearTimeout(toastTimer);
  returnFocus(el);
  toastOrigin = null;
  el.classList.remove('show', 'has-action');
  // An invisible Undo button must not stay reachable by keyboard, and an old
  // error must not linger in the alert region.
  const clear = () => {
    if (el.classList.contains('show')) return;
    el.replaceChildren();
    const alert = $('toastAlert');
    if (alert) alert.textContent = '';
    current = null;
    if (!el.classList.contains('under-sheet')) nextWaiting();
  };
  // A dialog already hides the toast. Clear it immediately so a queued error
  // is announced again even if the dialog closes before the fade would finish.
  if (el.classList.contains('under-sheet')) clear();
  else setTimeout(clear, 250);
}

/** Arrow keys move between tabs, radio chips, list options and calendar days (ARIA keyboard models). */
export function enableArrowKeys(root = document) {
  root.addEventListener('keydown', (e) => {
    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
    const grid = e.target.closest?.('[data-grid]');
    if (grid) {
      const cells = [...grid.querySelectorAll('[data-day]')].filter(cell => !cell.disabled);
      const i = cells.indexOf(e.target);
      if (i < 0) return;
      e.preventDefault();
      const steps = grid.dataset.grid === 'year' ? { ArrowLeft: -7, ArrowRight: 7, ArrowUp: -1, ArrowDown: 1 } : { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
      const step = { ...steps, Home: -i, End: cells.length - 1 - i }[e.key];
      const next = cells[Math.max(0, Math.min(cells.length - 1, i + step))];
      cells.forEach((c) => c.setAttribute('tabindex', c === next ? '0' : '-1'));
      next.focus();
      return;
    }
    const group = e.target.closest?.('[role=tablist], [role=radiogroup], [role=listbox]');
    if (!group) return;
    const items = [...group.querySelectorAll('[role=tab], [role=radio], [role=option]')].filter((x) => !x.disabled);
    const i = items.indexOf(e.target);
    if (i < 0) return;
    e.preventDefault();
    const n = items.length;
    const next = items[e.key === 'Home' ? 0 : e.key === 'End' ? n - 1 : (i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + n) % n];
    items.forEach((x) => x.setAttribute('tabindex', x === next ? '0' : '-1'));
    next.focus();
    // Tabs and radios follow focus; list options, and groups marked data-manual
    // (where choosing sends something to the server), wait for Enter/Space.
    if (group.getAttribute('role') !== 'listbox' && !group.hasAttribute('data-manual')) next.click();
  });
}

export function haptic(pattern = 12) {
  try { navigator.vibrate?.(pattern); } catch { /* not supported */ }
}

/** Colour bucket (0-11) for a username, used for avatar circles. */
function avatarHue(name) {
  let h = 0;
  for (const ch of String(name || '')) h = (h * 31 + ch.codePointAt(0)) % 360;
  return Math.floor(h / 30);
}

export function avatar(name, size = 'md', picture = '') {
  const label = Array.from(String(name || '').trim().toUpperCase())[0] || '?';
  const hue = avatarHue(name);
  const safe = typeof picture === 'string' && picture.length <= 100000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/]+=*$/.test(picture);
  return html`<span class="avatar avatar-${size} hue-${hue}" aria-hidden="true">${safe ? html`<img src="${picture}" alt="">` : html`
    <svg class="avatar-jersey hue-${hue}" viewBox="0 0 64 64" aria-hidden="true" focusable="false">
      <path d="M22 8c0 12 20 12 20 0l11 5c-1 12 1 17 6 20l-5 32H10L5 33c5-3 7-8 6-20Z"/>
      <path d="M17 11c0 8 9 12 15 13 6-1 15-5 15-13M15 20q0 12-9 17m43-17q0 12 9 17" fill="none" stroke="currentColor" stroke-width="2.3" opacity=".55"/>
      <text x="32" y="52" text-anchor="middle" fill="currentColor">${label}</text>
    </svg>`}</span>`;
}

/** Default effects follow the OS. An explicit device choice takes priority. */
export function reducedMotion() {
  const root = globalThis.document?.documentElement;
  if (root && !root.hasAttribute('data-full-visual-effects')) return true;
  return !root?.hasAttribute('data-force-motion') && globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
