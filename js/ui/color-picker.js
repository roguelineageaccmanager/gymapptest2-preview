// A color picker in the app's own popup, used instead of the phone's built-in one
// for every <input type="color">. The input keeps its value and events: while
// choosing, `input` events update live previews; Done also fires `change`, which
// saves; Cancel puts the old color back.
import { html } from '../core/dom.js';
import { openSheet } from './sheet.js';
import { PRESETS } from '../domain/theme.js';

const QUICK = ['#000000', '#16181b', '#3a3f46', '#8a929c', '#d6dae0', '#ffffff', ...PRESETS.map(p => p.color), '#ef4444', '#22c55e', '#3b82f6'];
const RECENT_KEY = 'gym:recent-colors';

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const toHex = (r, g, b) => '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0')).join('');
function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
function rgbToHsv(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min;
  let h = 0;
  if (d) h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [(h * 60 + 360) % 360, max ? d / max : 0, max];
}
function hsvToHex(h, s, v) {
  const f = (n) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); };
  return toHex(f(5) * 255, f(3) * 255, f(1) * 255);
}
const validHex = (v) => /^#?[0-9a-f]{6}$/i.test(v.trim());
const normal = (v) => ('#' + v.trim().replace(/^#/, '')).toLowerCase();

function recentColors() {
  try { const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]'); return Array.isArray(list) ? list.filter(validHex).slice(0, 8) : []; } catch { return []; }
}
function rememberColor(hex) {
  try { localStorage.setItem(RECENT_KEY, JSON.stringify([hex, ...recentColors().filter(c => c !== hex)].slice(0, 8))); } catch { /* private mode */ }
}

function labelFor(input) {
  return input.getAttribute('aria-label') || input.closest('label')?.querySelector('span')?.textContent?.trim() || 'Color';
}

export async function openColorPicker(input) {
  const original = /^#[0-9a-f]{6}$/i.test(input.value) ? input.value.toLowerCase() : '#888888';
  let [h, s, v] = rgbToHsv(...hexToRgb(original));
  let current = original;
  const swatches = (list) => list.map(c => html`<button type="button" class="cp-swatch" data-cp-swatch="${c}" aria-label="${c.toUpperCase()}"></button>`);
  const recent = recentColors();

  const result = await openSheet({
    title: labelFor(input),
    className: 'color-picker-sheet',
    body: html`
      <div class="cp-top">
        <div class="cp-compare" aria-hidden="true"><span class="cp-old" title="Before"></span><span class="cp-new"></span></div>
        <label class="cp-hex"><span>Hex</span><input class="input" data-cp-hex value="${original.toUpperCase()}" maxlength="7" autocomplete="off" spellcheck="false" autocapitalize="characters" enterkeyhint="done"></label>
      </div>
      <div class="cp-area no-swipe" data-cp-area role="slider" tabindex="0" aria-label="Saturation and brightness" aria-valuetext="">
        <span class="cp-area-dot" aria-hidden="true"></span>
      </div>
      <label class="cp-hue-label"><span class="sr-only">Hue</span><input type="range" class="cp-hue" data-cp-hue min="0" max="360" step="1" value="${Math.round(h)}"></label>
      ${recent.length ? html`<p class="cp-title">Recent</p><div class="cp-swatches">${swatches(recent)}</div>` : ''}
      <p class="cp-title">Quick colors</p><div class="cp-swatches">${swatches(QUICK)}</div>`,
    actions: [{ label: 'Done', tone: 'primary', value: 'done' }, { label: 'Cancel', tone: 'ghost', value: null }],
    onMount(sheet) {
      const area = sheet.querySelector('[data-cp-area]'), dot = sheet.querySelector('.cp-area-dot');
      const hue = sheet.querySelector('[data-cp-hue]'), hex = sheet.querySelector('[data-cp-hex]');
      const fresh = sheet.querySelector('.cp-new');
      sheet.querySelector('.cp-old').style.setProperty('background', original);
      sheet.querySelectorAll('[data-cp-swatch]').forEach(b => b.style.setProperty('background', b.dataset.cpSwatch));

      const paint = (fromHex = false) => {
        current = hsvToHex(h, s, v);
        area.style.setProperty('--cp-hue', `hsl(${Math.round(h)} 100% 50%)`);
        dot.style.setProperty('left', s * 100 + '%');
        dot.style.setProperty('top', (1 - v) * 100 + '%');
        dot.style.setProperty('background', current);
        fresh.style.setProperty('background', current);
        area.setAttribute('aria-valuetext', `${Math.round(s * 100)}% saturation, ${Math.round(v * 100)}% brightness`);
        hue.value = String(Math.round(h));
        hue.dispatchEvent(new Event('input', { bubbles: true })); // refresh the slider fill
        if (!fromHex) hex.value = current.toUpperCase();
        sheet.querySelectorAll('[data-cp-swatch]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.cpSwatch === current)));
        input.value = current;
        input.dispatchEvent(new Event('input', { bubbles: true })); // live previews behind the popup
      };
      const setHex = (value, fromHex = false) => { [h, s, v] = rgbToHsv(...hexToRgb(normal(value))); paint(fromHex); };

      const pick = (event) => {
        const r = area.getBoundingClientRect();
        s = clamp((event.clientX - r.left) / r.width, 0, 1);
        v = clamp(1 - (event.clientY - r.top) / r.height, 0, 1);
        paint();
      };
      area.addEventListener('pointerdown', (event) => { event.preventDefault(); area.setPointerCapture(event.pointerId); area.focus({ preventScroll: true }); pick(event); });
      area.addEventListener('pointermove', (event) => { if (area.hasPointerCapture(event.pointerId)) pick(event); });
      area.addEventListener('keydown', (event) => {
        const step = event.shiftKey ? .1 : .02;
        const moves = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[event.key];
        if (!moves) return;
        event.preventDefault();
        s = clamp(s + moves[0], 0, 1); v = clamp(v + moves[1], 0, 1); paint();
      });
      hue.addEventListener('input', (event) => { if (!event.isTrusted) return; h = Number(hue.value); paint(); });
      hex.addEventListener('input', () => { if (validHex(hex.value)) setHex(hex.value, true); });
      hex.addEventListener('blur', () => { hex.value = current.toUpperCase(); });
      hex.addEventListener('keydown', (event) => { if (event.key === 'Enter') { event.preventDefault(); hex.blur(); } });
      sheet.addEventListener('click', (event) => {
        const swatch = event.target.closest('[data-cp-swatch]');
        if (swatch) setHex(swatch.dataset.cpSwatch);
      });
      paint();
    },
  });

  if (result === 'done') {
    input.value = current;
    rememberColor(current);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  } else {
    input.value = original;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }
  if (input.isConnected) input.focus({ preventScroll: true });
}

// Every color input opens the popup instead of the system picker.
export function initColorPicker() {
  const handle = (event) => {
    const input = event.target.closest?.('input[type=color]');
    if (!input || input.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    void openColorPicker(input);
  };
  document.addEventListener('click', handle, true);
  document.addEventListener('keydown', (event) => { if (event.key === 'Enter' || event.key === ' ') handle(event); }, true);
}
