import { toast } from '../core/dom.js';
import { withGlass, THEME_SETS, cleanAppearance, applyAppearance, keepsOutlines, paletteAppearance, usesClearBackgrounds, usesGlassSurfaces } from '../domain/appearance.js';
// Applies the chosen theme (Settings → Appearance) to the page.
import { state, saveSettings } from '../state.js';
import { listen, emit, previewDemoProfile, readPreviewEntryTheme, read, write,
  previewEffectsKey, readPreviewEffects, writePreviewEffects } from '../core/store.js';
import { sanitizeTheme, resolveBase, themeColors, inkFor, selectionInk } from '../domain/theme.js';
import { navOpacity } from '../domain/settings.js';

const light = typeof matchMedia === 'function' ? matchMedia('(prefers-color-scheme: light)') : null;
const graphite = THEME_SETS.find(p => p.id === 'graphite');

export function paintPaletteSwatches(container) {
  for (const swatch of container.querySelectorAll('[data-theme-swatch]')) {
    const {appearance} = THEME_SETS.find(p => p.id === swatch.dataset.themeSwatch);
    swatch.style.setProperty('--swatch-start', appearance.backgroundColor);
    swatch.style.setProperty('--swatch-middle', appearance.wallpaperMiddle || appearance.surfaceColor);
    swatch.style.setProperty('--swatch-accent', appearance.selectedColor);
  }
}

export function previewEntryPalette(choice = readPreviewEntryTheme()) {
  const saved = THEME_SETS.find(p => p.id === choice?.id);
  if (saved && typeof choice.glass !== 'boolean') return saved;
  const preset = saved || graphite;
  return {...preset, appearance:withGlass(preset.appearance, choice?.glass ?? true)};
}

function activeAppearance() {
  if (!previewDemoProfile && document.documentElement.hasAttribute('data-account-required')) {
    return {...previewEntryPalette().appearance, clearBackgrounds:usesClearBackgrounds(state.settings)};
  }
  return state.settings;
}

/** The theme as shown now: { base, accent, ink, soft, adjusted } plus the stored choice. */
export function currentTheme(settings = activeAppearance()) {
  const theme = sanitizeTheme(settings.theme);
  const base = resolveBase(theme.base, !!light?.matches);
  return { ...theme, shown: base, ...themeColors(theme, base) };
}

export const buttonGlow = settings => settings.outlineAlpha ?? (usesGlassSurfaces(settings) ? 32 : 0);

export function applyTheme(appearance = activeAppearance()) {
  const t = currentTheme(appearance);
  // Baseline surfaces follow Graphite. Dependent controls must keep their CSS
  // fallbacks so custom button/selected colors also reach badges, nav and previews.
  const defaults = t.preset === 'graphite' && t.shown === 'dark'
    ? Object.fromEntries(['backgroundColor','surfaceColor','textColor','borderColor','bodyColor','buttonColor'].map(key => [key,graphite.appearance[key]])) : {};
  const settings = { ...defaults, ...appearance };
  for (const [fill, ink] of [['selectedColor','selectedTextColor'],['navColor','navTextColor'],['buttonColor','buttonTextColor']]) {
    if (appearance[fill] && !appearance[ink]) delete settings[ink];
  }
  const root = document.documentElement;
  if (t.shown === 'light') root.dataset.theme = 'light'; else delete root.dataset.theme;
  const glass = usesGlassSurfaces(settings);
  const clear = usesClearBackgrounds(settings);
  const outlines = keepsOutlines(appearance);
  root.toggleAttribute('data-glass-surfaces', glass);
  root.toggleAttribute('data-clear-badges', settings.clearBadgeBackgrounds !== false);
  root.toggleAttribute('data-no-backgrounds', clear);
  root.toggleAttribute('data-keep-outlines', outlines);
  root.toggleAttribute('data-star-background', settings.starBackground !== false);
  root.style.setProperty('--calendar-outline', (settings.calendarOutline ?? 65) + '%');
  root.toggleAttribute('data-wallpaper', settings.wallpaperGlass ?? glass);
  if (settings.buttonFinish && settings.buttonFinish !== 'theme') root.dataset.buttonFinish = settings.buttonFinish;
  else delete root.dataset.buttonFinish;
  root.dataset.wallpaperAngle = settings.wallpaperAngle ?? 'diagonal';
  root.style.setProperty('--button-alpha', (settings.buttonAlpha ?? 55) + '%');
  const docked = settings.workoutDock === 'docked'
    || (!settings.workoutDock || settings.workoutDock === 'auto') && clear && !glass;
  root.toggleAttribute('data-workout-docked', docked);
  root.toggleAttribute('data-third-stop', settings.thirdWallpaperColor === true);
  root.style.setProperty('--wallpaper-middle', settings.wallpaperMiddle || settings.surfaceColor || (t.shown === 'light' ? '#ffffff' : '#16181b'));
  root.style.setProperty('--wallpaper-end', settings.wallpaperEnd || t.accent);
  root.style.setProperty('--surface-alpha', (settings.surfaceAlpha ?? 77) + '%');
  root.toggleAttribute('data-surface-alpha', settings.surfaceAlpha !== undefined);
  root.toggleAttribute('data-clear-fill', settings.surfaceAlpha === 0);
  root.toggleAttribute('data-nav-solid', settings.navGlass === false);
  root.style.setProperty('--nav-opacity', navOpacity(settings.navOpacity) + '%');
  const background = /^#[0-9a-f]{6}$/i.test(settings.backgroundColor || '') ? settings.backgroundColor : '';
  if (background) root.style.setProperty('--page-bg', background);
  else root.style.removeProperty('--page-bg');
  const surface = /^#[0-9a-f]{6}$/i.test(settings.surfaceColor || '') ? settings.surfaceColor : '';
  if (surface) {
    root.style.setProperty('--surface', surface);
    root.style.setProperty('--surface-2', 'color-mix(in srgb, var(--surface) 88%, var(--text))');
    root.style.setProperty('--surface-3', 'color-mix(in srgb, var(--surface) 78%, var(--text))');
  } else {
    root.style.removeProperty('--surface');
    root.style.removeProperty('--surface-2');
    root.style.removeProperty('--surface-3');
  }
  const text = /^#[0-9a-f]{6}$/i.test(settings.textColor || '') ? settings.textColor : '';
  if (text) root.style.setProperty('--text', text);
  else root.style.removeProperty('--text');
  for (const [variable, strength] of [['--muted', 78], ['--dim', 66]]) {
    if (text) root.style.setProperty(variable, `color-mix(in srgb, var(--text) ${strength}%, var(--page-bg, var(--bg)))`);
    else root.style.removeProperty(variable);
  }
  root.style.setProperty('--accent', t.accent);
  root.style.setProperty('--accent-ink', t.ink);
  root.style.setProperty('--accent-text', t.text);
  root.style.setProperty('--accent-soft', t.soft);
  const validColor = (value) => /^#[0-9a-f]{6}$/i.test(value || '');
  const border = validColor(settings.borderColor) ? settings.borderColor : '';
  root.style.setProperty('--glow-color', border || t.accent);
  root.style.setProperty('--glow-opacity', buttonGlow(settings) + '%');
  if (outlines && border) {
    root.style.setProperty('--outline-color', border);
  } else {
    root.style.removeProperty('--outline-color');
  }
  if (validColor(settings.buttonTextColor)) root.style.setProperty('--button-text', settings.buttonTextColor);
  else root.style.removeProperty('--button-text');
  for (const [key, variable] of [['bodyColor', '--body-color'], ['updateColor', '--update-bg'], ['buttonColor', '--control-bg'], ['selectedColor', '--selected-bg'], ['inputColor', '--field-bg'], ['badgeColor', '--badge-bg'], ['streakColor', '--streak-bg'], ['navColor', '--nav-selected-bg']]) {
    if (validColor(settings[key])) root.style.setProperty(variable, settings[key]);
    else root.style.removeProperty(variable);
  }
  const selected = validColor(settings.selectedColor) ? settings.selectedColor : t.accent;
  root.style.setProperty('--selected-ink', selectionInk(selected, settings.selectedTextColor));
  for (const [key, variable] of [['updateColor', '--update-ink'], ['buttonColor', '--control-ink'], ['badgeColor', '--badge-ink'], ['streakColor', '--streak-ink']]) {
    if (validColor(settings[key])) root.style.setProperty(variable, inkFor(settings[key]));
    else root.style.removeProperty(variable);
  }
  if (validColor(settings.navColor) || validColor(settings.navTextColor)) {
    const nav = validColor(settings.navColor) ? settings.navColor : selected;
    root.style.setProperty('--nav-selected-ink', selectionInk(nav, settings.navTextColor));
  } else root.style.removeProperty('--nav-selected-ink');
  root.style.setProperty('--live', t.accent);
  root.style.setProperty('--live-ink', t.ink);
  // The phone's status bar matches the page.
  const styles = getComputedStyle(root);
  const bg = styles.getPropertyValue('--page-bg').trim() || styles.getPropertyValue('--bg').trim();
  root.style.setProperty('--boot-bg', bg || '#0d0e10');
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg || '#0d0e10');
}

const effectQueries = new Map([
  ['(prefers-reduced-motion:reduce)', {on:'not all', off:'all'}],
  ['(prefers-reduced-motion:no-preference)', {on:'all', off:'not all'}],
  ['not(prefers-reduced-transparency:reduce)', {on:'all', off:'not all'}],
]);
let effectRules;

export const fullVisualEffects = () => readPreviewEffects() !== 'false';

function applyVisualEffects(choice) {
  // An untouched phone starts with effects on and live OS media queries.
  // Do not save that default as an override of Reduce Motion.
  const enabled = choice !== 'false';
  document.documentElement.toggleAttribute('data-full-visual-effects', enabled);
  document.documentElement.toggleAttribute('data-force-motion', choice === 'true');
  const control = document.querySelector('[data-visual-effects]');
  if (control) control.checked = enabled;
  if (choice == null && !effectRules) return;
  effectRules ??= [...document.styleSheets]
    .filter(sheet => sheet.href && new URL(sheet.href).origin === location.origin)
    .flatMap(sheet => [...sheet.cssRules])
    .filter(rule => rule instanceof CSSMediaRule && effectQueries.has(rule.media.mediaText.replaceAll(/\s/g, '')))
    .map(rule => ({rule, original:rule.media.mediaText, ...effectQueries.get(rule.media.mediaText.replaceAll(/\s/g, ''))}));
  for (const {rule, original, on, off} of effectRules)
    rule.media.mediaText = choice === 'true' ? on : choice === 'false' ? off : original;
  emit('gym:effects-changed');
}

export function setVisualEffects(enabled) {
  writePreviewEffects(enabled);
  applyVisualEffects(String(enabled));
}

function initVisualEffects() {
  // Only adopt an earlier demo choice if the phone has no explicit setting.
  const saved = readPreviewEffects();
  const legacy = saved === null && previewDemoProfile ? read('gymFullVisualEffects', null) : null;
  if (typeof legacy === 'boolean') writePreviewEffects(legacy);
  applyVisualEffects(typeof legacy === 'boolean' ? String(legacy) : saved);
  window.addEventListener('storage', event => {
    if (event.key === previewEffectsKey || event.key === null) applyVisualEffects(readPreviewEffects());
  });
}

/** Follows the phone's dark/light setting while "Match phone" is chosen. */
export function initTheme() {
  const choice = readPreviewEntryTheme();
  const appliedKey = 'previewAppliedEntryTheme';
  const preset = choice && THEME_SETS.find(p => p.id === choice.id);
  if (!previewDemoProfile && preset && choice.revision && !choice.boot) {
    // Prime the next launch without marking an old selection as a new one.
    write('previewEntryTheme', {...choice, boot:previewEntryPalette(choice).appearance});
  }
  if (previewDemoProfile && preset && choice.revision && choice.revision !== read(appliedKey, null)) {
    // Older launcher choices stored only a palette ID. Keep its original Glass
    // mode and preserve the demo's own visibility settings when changing colors.
    const glass = typeof choice.glass === 'boolean' ? choice.glass : usesGlassSurfaces(preset.appearance);
    if (applyAppearance(state.settings, paletteAppearance(preset.appearance, glass, state.settings))) {
      saveSettings();
      write(appliedKey, choice.revision);
    }
  }
  applyTheme();
  initVisualEffects();
  light?.addEventListener?.('change', () => { if (sanitizeTheme(state.settings.theme).base === 'system') { applyTheme(); emit('gym:theme-changed'); } });
  // Settings removed at sign-out, or another account's on this phone: the page follows.
  listen('gym:account', () => applyTheme());
}

// Only the portable appearance is reversible. Never replace settings or roll
// back later changes to training, saved themes or device preferences.
let revision = 0;
export function changeAppearance(appearance, refreshView, message = 'Theme applied.') {
  const owner = state.sync.accountId;
  const before = cleanAppearance(state.settings);
  if (!applyAppearance(state.settings, appearance)) return;
  const id = ++revision;
  const after = JSON.stringify(cleanAppearance(state.settings));
  saveSettings();
  applyTheme();
  refreshView();
  toast(message, { group:'appearance', ms: 6000, action: { label: 'Undo', onClick() {
    if (owner !== state.sync.accountId || revision !== id || JSON.stringify(cleanAppearance(state.settings)) !== after) return;
    revision++;
    applyAppearance(state.settings, before);
    saveSettings();
    applyTheme();
    refreshView();
  } } });
}
