// Floating dialogs, replacing window.prompt/confirm.
import { html, reducedMotion, replaceContent, updateToastReach } from '../core/dom.js';
import { pushLayer } from '../core/router.js';
import { icons } from './icons.js';

const open = []; // stack of open sheets; only the top one reacts to Escape
let counter = 0;

// Close and settle the menu before a selection opens the next dialog.
export async function actionSheet(trigger, title, actions, subtitle = '') {
  if (trigger.getAttribute('aria-expanded') === 'true') return;
  const items = actions.filter(Boolean);
  trigger.setAttribute('aria-expanded', 'true');
  try {
    const key = await openSheet({
      title, subtitle, className: 'workout-options', navigation: 'close', settleHistory: true,
      body: html`<div class="workout-options-list">${items.map(item => html`
        <button type="button" class="row row-btn workout-option${item.danger ? ' danger' : ''}" data-option="${item.key}"
          ${item.detail ? html`aria-label="${item.label}" aria-description="${item.detail}"` : ''}>
          <span class="option-glyph" aria-hidden="true">${item.icon}</span>
          <span class="row-main">${item.label}${item.detail ? html`<small>${item.detail}</small>` : ''}</span>
        </button>`)}
      </div>`,
      onMount(sheet, close) {
        sheet.querySelector('.workout-options-list').addEventListener('click', event => {
          const option = event.target.closest('[data-option]');
          if (option) close(option.dataset.option);
        });
      },
    });
    if (trigger.isConnected) return key;
  } finally {
    trigger.setAttribute('aria-expanded', 'false');
  }
}

export function discardAccountSheets() {
  [...open].reverse().forEach(entry => {
    // Let an intentional sign-out finish its own confirmation and feedback.
    if (!entry.backdrop.querySelector('.signout-sheet[data-busy]')) entry.discard();
  });
}

/**
 * Opens a dialog. Resolves with the value of the action pressed, or with
 * whatever `close(value)` was called with; null when dismissed.
 * - body: SafeHtml (use html``)
 * - actions: [{ label, value, tone: 'primary'|'secondary'|'danger'|'ghost', submit, onClick(finish, sheet, button) }]
 *   listed in the order they are shown and read (main action first)
 * - onMount(sheet, close): wire up custom controls
 * - dismissible: false for a question that must be answered (no close button;
 *   Escape, the backdrop, dragging and Back do not close it)
 * - fullScreen: cover the viewport without a drag handle or swipe dismissal
 * - navigation: use a consistent 'back' or 'close' button across a multi-step flow
 * - settleHistory: wait for native Back scroll restoration before returning a
 *   picker result that changes layout; ordinary save/auth results stay immediate
 */
export function openSheet({ title, subtitle = '', body = '', actions = [], onMount, className = '', dismissible = true, settleHistory = false, fullScreen = false, navigation = 'auto' }) {
  return new Promise((resolve) => {
    const id = 'sheet-title-' + ++counter;
    const root = document.getElementById('sheetRoot');
    const backdrop = document.createElement('div');
    backdrop.className = fullScreen ? 'sheet-backdrop sheet-fullscreen' : 'sheet-backdrop';
    replaceContent(backdrop, html`
      <form class="sheet ${className}" role="${dismissible ? 'dialog' : 'alertdialog'}" aria-modal="true" aria-labelledby="${id}" tabindex="-1" novalidate>
        ${fullScreen ? '' : html`<div class="sheet-handle" aria-hidden="true"></div>`}
        <header class="sheet-head">
          ${dismissible && navigation === 'back' ? html`<button type="button" class="icon-btn sheet-close" data-sheet-close aria-label="Back">${icons.back}</button>` : ''}
          <div>
            <h2 id="${id}">${title}</h2>
            ${subtitle ? html`<p class="sheet-sub">${subtitle}</p>` : ''}
          </div>
          ${dismissible && navigation !== 'back' ? html`<button type="button" class="icon-btn sheet-close" data-sheet-close aria-label="Close">${icons.x}</button>` : ''}
        </header>
        <div class="sheet-body" id="${id}-body">${body}<p class="form-status" aria-live="polite"></p></div>
        ${actions.length ? html`<div class="sheet-actions">${actions.map((a, i) => html`<button type="${a.submit ? 'submit' : 'button'}" class="btn btn-${a.tone || 'secondary'}" data-sheet-action="${i}">${a.label}</button>`)}</div>` : ''}
      </form>`);
    root.appendChild(backdrop);
    document.documentElement.classList.add('sheet-open');
    updateToastReach();
    // Described by its first sentence of text, not the whole body.
    const lead = backdrop.querySelector('.sheet-body .sheet-text');
    if (lead) { lead.id = id + '-desc'; backdrop.querySelector('.sheet').setAttribute('aria-describedby', lead.id); }
    const sheet = backdrop.querySelector('.sheet');
    // Everything behind the sheet (the page, the workout screen, older sheets) is inert.
    const previousFocus = document.activeElement;
    const behind = [...document.querySelectorAll('#app, #accountGate, #bottomNav, #activeBar, #session, #sheetRoot > .sheet-backdrop')].filter((el) => el !== backdrop && !el.inert);
    behind.forEach((el) => { el.inert = true; });
    let done = false;
    // While it saves (prompt submit), the sheet can't be closed: the result must be seen.
    const closable = () => dismissible && !sheet.dataset.busy;
    const entry = { close: () => { if (closable()) finish(null); }, discard: () => finish(null), backdrop, behind, previousFocus };
    open.push(entry);

    const finish = (value, fromBack) => {
      if (done) return;
      done = true;
      const at = open.indexOf(entry);
      open.splice(at, 1);
      const historyClosed = fromBack ? new Promise(done => requestAnimationFrame(done)) : closeLayer();
      const resolveValue = () => resolve(value === undefined ? null : value);
      // Cancelling does not change layout. Release the chooser without waiting,
      // so a focused trigger can be used again during history traversal.
      const waitForHistory = settleHistory && value != null;
      const resolveClosed = () => waitForHistory ? Promise.resolve(historyClosed).then(resolveValue) : resolveValue();
      backdrop.classList.remove('open');
      backdrop.classList.add('closing');
      // The exit animation is visual only; dismissed choices must stop being
      // interactive/exposed even when another picker opens immediately.
      backdrop.inert = true;
      backdrop.setAttribute('aria-hidden', 'true');
      updateToastReach();
      setTimeout(async () => {
        // Keep the shared dim layer through a slow WebView history transition.
        if (waitForHistory) await historyClosed;
        backdrop.remove();
        if (!root.querySelector('.sheet-backdrop')) document.documentElement.classList.remove('sheet-open');
      }, fullScreen || reducedMotion() ? 0 : 140);
      const above = open[at];
      if (above) {
        // A sheet above this one is still open: it keeps the page inert and
        // takes over where focus returns to; focus stays in it.
        entry.behind.forEach((el) => { if (el !== above.backdrop && !above.behind.includes(el)) above.behind.push(el); });
        if (!above.previousFocus?.isConnected || backdrop.contains(above.previousFocus)) above.previousFocus = entry.previousFocus;
        resolveClosed();
        return;
      }
      entry.behind.forEach((el) => { el.inert = false; });
      const previousFocus = entry.previousFocus;
      // The opener may have been replaced by a render while the child was up.
      const parent = open.at(-1)?.backdrop;
      if (previousFocus?.isConnected && !previousFocus.closest('[inert]') && (!parent || parent.contains(previousFocus))) {
        previousFocus.focus({ preventScroll: true });
      }
      if (document.activeElement === document.body || (parent && !parent.contains(document.activeElement))) {
        const h = parent?.querySelector('.sheet') || document.querySelector('#session:not([hidden]) h2')
          || document.querySelector('#app:not([inert]) .page.active h1, html[data-account-required] #accountGateTitle');
        if (h) { if (!h.hasAttribute('tabindex')) h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
      }
      resolveClosed();
    };
    // Back closes the sheet, unless it must be answered: then it stays.
    const onBack = () => { if (closable()) finish(null, true); else closeLayer = pushLayer(onBack); };
    let closeLayer = pushLayer(onBack);

    sheet.querySelector('[data-sheet-close]')?.addEventListener('click',()=>{if(closable()) finish(null);});
    let startedOutside = false;
    backdrop.addEventListener('pointerdown', event => { startedOutside = event.target === backdrop; });
    backdrop.addEventListener('wheel', event => { if (event.target === backdrop) event.preventDefault(); }, { passive: false });
    backdrop.addEventListener('click', (e) => {
      if (e.target !== backdrop || (!startedOutside && e.detail !== 0)) return;
      if (closable()) finish(null);
      else sheet.focus({ preventScroll: true }); // a tap beside it keeps focus in it
    });
    sheet.querySelectorAll('[data-sheet-action]').forEach((b) => {
      const a = actions[+b.dataset.sheetAction];
      if (!a.submit) b.onclick = () => { if (!sheet.dataset.busy) (a.onClick ? a.onClick(finish, sheet, b) : finish(a.value)); };
    });
    sheet.addEventListener('submit', (e) => {
      e.preventDefault();
      const i = actions.findIndex((x) => x.submit), a = actions[i];
      if (!a || sheet.dataset.busy) return;
      if (a.onClick) a.onClick(finish, sheet, sheet.querySelector(`[data-sheet-action="${i}"]`)); else finish(a.value);
    });
    if (dismissible && !fullScreen) enableDragToClose(sheet, () => { if (closable()) finish(null); });
    onMount?.(sheet, finish);
    if (done) return;
    const nav = sheet.querySelector('[data-sheet-close]');
    // Measure the initial layout once so the transition can start on this tick.
    const height = sheet.offsetHeight;
    if(nav && navigation === 'auto' && height >= backdrop.clientHeight * 0.75){
      nav.setAttribute('aria-label','Back');
      replaceContent(nav,icons.back);
      nav.parentElement.prepend(nav);
    }
    backdrop.classList.add('open');
    if (open.at(-1) === entry && !sheet.contains(document.activeElement)) {
      (sheet.querySelector('[autofocus]') || sheet).focus({ preventScroll: true });
    }
  });
}

document.addEventListener('keydown', (e) => {
  const top = open.at(-1);
  if (!top) return;
  if (e.key === 'Escape') {
    e.stopPropagation();
    top.close();
  } else if (e.key === 'Tab' && !e.altKey && !e.ctrlKey && !e.metaKey) {
    // Inert keeps the page out of the tab order. Wrap at either end so Tab
    // stays in the active dialog, including after its content changes.
    const sheet = top.backdrop.querySelector('.sheet');
    const fields = [...sheet.querySelectorAll('button, input, select, textarea, a[href], summary, [tabindex], [contenteditable]')]
      .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && !el.closest('[inert]')
        && el.getClientRects().length && getComputedStyle(el).visibility === 'visible');
    if (!fields.length || !sheet.contains(e.target) || (e.shiftKey ? e.target === fields[0] || e.target === sheet : e.target === fields.at(-1))) {
      e.preventDefault();
      ((e.shiftKey ? fields.at(-1) : fields[0]) || sheet).focus();
    }
  }
}, true);

function enableDragToClose(sheet, close) {
  const handle = sheet.querySelector('.sheet-handle'), head = sheet.querySelector('.sheet-head');
  let startY = 0, dy = 0, dragging = false;
  const start = (e) => { dragging = true; startY = e.touches[0].clientY; dy = 0; sheet.style.transition = 'none'; };
  const move = (e) => { if (!dragging) return; dy = Math.max(0, e.touches[0].clientY - startY); sheet.style.transform = `translateY(${dy}px)`; };
  const end = () => {
    if (!dragging) return;
    dragging = false;
    sheet.style.transition = '';
    sheet.style.transform = '';
    if (dy > 110) close();
  };
  [handle, head].forEach((el) => {
    el.addEventListener('touchstart', start, { passive: true });
    el.addEventListener('touchmove', move, { passive: true });
    el.addEventListener('touchend', end, { passive: true });
  });
}

/**
 * Marks an open sheet busy while it waits for the server: the pressed button
 * and a status line say what is happening (e.g. "Sending…"), fields are
 * read-only, and the ways to close it are marked unavailable. Returns a
 * function that ends the busy state.
 */
export function markBusy(sheet, button, label = 'Saving…') {
  const closers = [...sheet.querySelectorAll('[data-sheet-action]')].filter((b) => b !== button);
  const fields = [...sheet.querySelectorAll('input, textarea')].filter((f) => !f.readOnly);
  const status = sheet.querySelector('.form-status'); // rendered empty with the sheet, so the change is read
  const text = button.textContent;
  sheet.dataset.busy = '1';
  [button, ...closers].forEach((b) => b.setAttribute('aria-disabled', 'true'));
  button.textContent = label;
  fields.forEach((f) => { f.readOnly = true; });
  const error = sheet.querySelector('.form-error');
  if (error) error.textContent = '';
  status.textContent = label;
  return () => {
    delete sheet.dataset.busy;
    [button, ...closers].forEach((b) => b.removeAttribute('aria-disabled'));
    button.textContent = text;
    fields.forEach((f) => { f.readOnly = false; });
    status.textContent = '';
  };
}

export async function confirmDialog(message, { title = 'Are you sure?', ok = 'OK', cancel = 'Cancel', danger = false } = {}) {
  const value = await openSheet({
    title,
    className: 'confirmation-sheet'+(danger?' confirmation-danger':''),
    body: message ? html`<div class="confirmation-symbol" aria-hidden="true">${danger?icons.x:icons.check}</div><p class="sheet-text">${message}</p>` : '',
    actions: [{ label: cancel, value: false, tone: 'ghost' }, { label: ok, value: true, tone: danger ? 'danger' : 'primary' }],
  });
  return value === true;
}

/**
 * Asks for one value. `input` adds attributes for the field
 * (e.g. { inputmode: 'numeric', autocomplete: 'one-time-code' }).
 * `busy` says what submit() is doing ("Sending…"); `required` makes it a
 * question that only `cancel` (e.g. "Not now") or a valid answer closes.
 */
export function promptDialog({ title, label, value = '', placeholder = '', maxLength = 80, hint = '', ok = 'Save', type = 'text', validate, input = {}, submit, transform, trim = true, busy = 'Saving…', cancel = 'Cancel', required = false, autofocus = true, onMount }) {
  const extra = Object.entries({ autocomplete: 'off', ...input }).map(([k, v]) => html` ${k}="${v}"`);
  // The hint (why this is asked) and any error describe the field.
  const hintId = 'prompt-hint-' + ++counter, errorId = 'prompt-error-' + counter;
  return openSheet({
    title,
    dismissible: !required,
    onMount(sheet, close) {
      const field = sheet.querySelector('input[name=value]');
      if (transform) {
        const update = event => {
          if (event?.isComposing) return;
          const next = transform(field.value);
          if (!next || next === field.value) return;
          const delta = next.length - field.value.length;
          const position = field.selectionStart;
          field.value = next;
          field.setSelectionRange(position + delta, position + delta);
        };
        update();
        field.addEventListener('input', update);
        field.addEventListener('compositionend', update);
      }
      onMount?.(sheet, close);
    },
    body: html`
      <label class="field"><span>${label}</span>
        <input class="input" name="value" type="${type}" value="${value}" placeholder="${placeholder}" maxlength="${maxLength}"${extra} aria-describedby="${hint ? hintId + ' ' : ''}${errorId}"${autofocus ? html` autofocus` : ''}>
      </label>
      ${hint ? html`<p class="hint" id="${hintId}">${hint}</p>` : ''}
      <p class="form-error" id="${errorId}" aria-live="polite"></p>`,
    actions: [
      {
        label: ok, tone: 'primary', submit: true,
        onClick: async (finish, sheet) => {
          const field = sheet.querySelector('input[name=value]');
          const value = trim ? field.value.trim() : field.value;
          const v = transform ? transform(value) : value;
          const button = sheet.querySelector('[type=submit]');
          if (button.getAttribute('aria-disabled') === 'true') return;
          const showError = (error) => { sheet.querySelector('.form-error').textContent = error; field.focus(); };
          const error = validate ? validate(v) : (v ? '' : 'Please fill this in.');
          if (error) { showError(error); return; }
          // submit(v) saves on the server and returns an error to show, or '' (the prompt stays open on an error).
          if (submit) {
            const done = markBusy(sheet, button, busy);
            // A step that throws (e.g. the session ended) must not leave the prompt stuck.
            const failed = await Promise.resolve().then(() => submit(v)).catch((e) => (e && e.message) || 'Something went wrong. Try again.');
            done();
            if (failed) { showError(failed); return; }
          }
          finish(v);
        },
      },
      { label: cancel, value: null, tone: 'ghost' },
    ],
  });
}
