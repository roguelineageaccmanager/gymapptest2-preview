import { sanitizeTheme, isHex } from './theme.js';

export const APPEARANCE_COLORS = ['wallpaperMiddle', 'wallpaperEnd', 'updateColor', 'backgroundColor', 'surfaceColor', 'textColor', 'borderColor', 'buttonTextColor', 'buttonColor', 'selectedColor', 'selectedTextColor', 'inputColor', 'badgeColor', 'streakColor', 'navColor', 'navTextColor', 'bodyColor'];
export const APPEARANCE_CHOICES = {
  buttonFinish: {theme:'Match theme', solid:'Solid', tinted:'Tinted', glass:'Glass', outline:'Outline'},
  workoutDock: {auto:'Automatic', docked:'Pinned below sets', floating:'Floating over sets'},
  wallpaperAngle: {diagonal:'Diagonal', vertical:'Top to bottom', horizontal:'Left to right'},
};
export const APPEARANCE_OPTIONS = [...Object.keys(APPEARANCE_CHOICES), 'buttonAlpha'];

export function cleanAppearance(input) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const out = { theme: sanitizeTheme(input.theme) };
  for (const key of APPEARANCE_COLORS) if (isHex(input[key])) out[key] = input[key].toLowerCase();
  for (const key of ['wallpaperGlass', 'glassSurfaces', 'thirdWallpaperColor', 'clearBackgrounds', 'keepOutlines', 'starBackground']) {
    if (typeof input[key] === 'boolean') out[key] = input[key];
  }
  for (const [key, choices] of Object.entries(APPEARANCE_CHOICES)) {
    if (typeof input[key] === 'string' && Object.hasOwn(choices,input[key])) out[key] = input[key];
  }
  for (const key of ['surfaceAlpha', 'outlineAlpha', 'buttonAlpha']) {
    if (Number.isInteger(input[key]) && input[key] >= 0 && input[key] <= 100) out[key] = input[key];
  }
  return out;
}
export function cleanThemePresets(input) {
  if (!Array.isArray(input)) return [];
  const seen = new Set();
  return input.slice(0, 20).flatMap(p => {
    if (!p || typeof p.id !== 'string' || !/^[a-z0-9_-]{1,80}$/i.test(p.id) || seen.has(p.id) || typeof p.name !== 'string' || !p.name.trim()) return [];
    const appearance = cleanAppearance(p.appearance);
    if (!appearance) return [];
    seen.add(p.id);
    return [{ id: p.id, name: Array.from(p.name.trim()).slice(0, 40).join(''), appearance }];
  });
}
export function applyAppearance(settings, appearance) {
  const safe = cleanAppearance(appearance);
  if (!safe) return false;
  for (const key of [...APPEARANCE_COLORS, ...APPEARANCE_OPTIONS, 'clearBackgrounds', 'surfaceAlpha', 'outlineAlpha', 'wallpaperGlass', 'glassSurfaces', 'thirdWallpaperColor', 'keepOutlines', 'starBackground']) delete settings[key];
  // Keep omitted options unset so the look can supply its defaults.
  Object.assign(settings, safe);
  return true;
}
// Display names can change without invalidating older launcher or demo IDs.
const paletteNames = {
  'ultra-white':'White', graphite:'Gray', 'ultra-dark':'Black', espresso:'Brown',
  crimson:'Red', ember:'Orange', volt:'Lime', forest:'Green', lagoon:'Teal',
  skyline:'Blue', midnight:'Purple', orchid:'Pink',
};
function palette(id, name, base, accent, bg, surface, text, button, border, body) {
  const ink = base === 'light' ? '#173047' : '#f1f7ff';
  return { id, name:paletteNames[id] ?? name, appearance: { theme: { base, preset: 'custom', color: accent }, backgroundColor: bg, surfaceColor: surface, textColor: text, buttonColor: button, buttonTextColor: ink, borderColor: border, inputColor: button, updateColor: surface, selectedColor: accent, selectedTextColor: '#10212e', navColor: accent, navTextColor: '#10212e', badgeColor: button, streakColor: button, bodyColor: body, clearBackgrounds:true } };
}
export const THEME_SETS = [
  palette('ultra-white', 'Ultra White', 'light', '#d2deea', '#ffffff', '#ffffff', '#16212b', '#f0f3f6', '#cbd1d7', '#bac5cf'),
  palette('ultra-dark', 'Ultra Dark', 'dark', '#aebfd2', '#000000', '#090a0c', '#ecedf0', '#15171a', '#768497', '#434b55'),
  palette('crimson', 'Crimson', 'dark', '#fa6478', '#130b10', '#24151d', '#ffe9ef', '#391d29', '#623543', '#70404c'),
  palette('icy-blue', 'Icy Blue', 'dark', '#94dfff', '#08121c', '#102332', '#e5f5ff', '#17384b', '#315061', '#416579'),
  palette('midnight', 'Midnight', 'dark', '#c1b6ff', '#10101b', '#1a192c', '#f0edff', '#2b2741', '#48415e', '#645981'),
  palette('forest', 'Forest', 'dark', '#9bdfb0', '#0b1712', '#15291e', '#e7f5ec', '#234332', '#3a5a46', '#42634e'),
  palette('graphite', 'Graphite', 'dark', '#d6e1eb', '#0d0e10', '#181b1f', '#f0f3f7', '#252b32', '#424a54', '#525d68'),
  palette('ember', 'Ember', 'dark', '#ffc17b', '#17110c', '#281c13', '#fff0df', '#3c2819', '#674833', '#79503b'),
  palette('aurora', 'Aurora', 'dark', '#8ef3d8', '#09151a', '#132631', '#e2f9f5', '#1d3944', '#3a5965', '#456978'),
  palette('plum', 'Plum', 'dark', '#eeabf7', '#170e1b', '#26172e', '#fff0ff', '#3d2348', '#5d4367', '#73517d'),
].map(p => ({...p, appearance: {...p.appearance, wallpaperGlass: false, glassSurfaces: false, thirdWallpaperColor: false, surfaceAlpha: 100, outlineAlpha: 35}}));

const glassPalettes = [
  ['Ultra Dark Glass', '#000000', '#0a0c0f', '#030405', '#acbac9'],
  ['Lagoon', '#081822', '#123743', '#155347', '#89ead9'],
  ['Afterglow', '#20101c', '#46283d', '#402519', '#ffa991'],
  ['Borealis', '#0d1325', '#263456', '#163e3b', '#a6eddb'],
  ['Amethyst', '#151125', '#34244a', '#302042', '#d3adff'],
  ['Copper', '#191311', '#38281e', '#443028', '#edb68e'],
  ['Abyss', '#091525', '#102c4c', '#192138', '#90c7ff'],
  ['Moss', '#101a14', '#1b382c', '#343720', '#c6df95'],
  ['Mulberry', '#1d101b', '#412239', '#302139', '#efa5d4'],
];
for (const [name, start, middle, end, accent] of glassPalettes) {
  const preset = palette(name.toLowerCase().replaceAll(' ', '-'), name, 'dark', accent, start, middle, '#f2f3f5', middle, accent, middle);
  Object.assign(preset.appearance, {wallpaperGlass: true, glassSurfaces: true, keepOutlines: true, starBackground: true,
    thirdWallpaperColor: true, wallpaperMiddle: middle, wallpaperEnd: end, surfaceAlpha: 62, outlineAlpha: 24});
  THEME_SETS.push(preset);
}

const whiteGlass = palette('ultra-white-glass','Ultra White Glass','light','#ccdae8','#ffffff','#fafcff','#16212b','#eff4fa','#cdd5dc','#bcc8d4');
Object.assign(whiteGlass.appearance,{wallpaperGlass:true,glassSurfaces:true,keepOutlines:true,starBackground:true,
  thirdWallpaperColor:true,wallpaperMiddle:'#edf3f9',wallpaperEnd:'#ffffff',surfaceAlpha:65,outlineAlpha:24});
THEME_SETS.push(whiteGlass);

// Additional presets share the same saved appearance format as the original collection.
const additions = [
  palette('volt', 'Volt', 'dark', '#c4f657', '#0d100c', '#191f17', '#f0f7e8', '#2a3425', '#637552', '#687e59'),
  palette('espresso', 'Espresso', 'dark', '#efc39e', '#181210', '#2b211e', '#fff2e9', '#41302a', '#85665a', '#946e58'),
  palette('linen', 'Linen', 'light', '#edbd80', '#f7f1e7', '#fffcf6', '#33271c', '#f1e4d1', '#a99070', '#ad9378'),
  palette('sage', 'Sage', 'light', '#95d5b3', '#edf5ee', '#fafffa', '#142f26', '#dcece0', '#709985', '#83a68c'),
  palette('neon-tide', 'Neon Tide', 'dark', '#54f1f5', '#051522', '#11334e', '#ebfaff', '#163951', '#569fa9', '#528ca6'),
  palette('orchid', 'Orchid', 'dark', '#ff9fd6', '#1d0d24', '#442040', '#fff2fc', '#4b284b', '#a36599', '#9c6798'),
  palette('blossom', 'Blossom', 'light', '#f5aec6', '#fff7fa', '#fff9fb', '#401c32', '#f7dfea', '#bd829b', '#be8ca0'),
  palette('skyline', 'Skyline', 'light', '#92c9fc', '#f4fbff', '#f7fbff', '#112944', '#dfedff', '#7197bd', '#8caacf'),
];
const gradients = {
  'neon-tide':['#093843','#232057'], orchid:['#49213f','#27194d'],
  blossom:['#f9dce6','#eae3ff'], skyline:['#cde9ff','#cff3eb']
};
for (const preset of additions) {
  const stops = gradients[preset.id], glass = !!stops;
  Object.assign(preset.appearance, {
    wallpaperGlass:glass, glassSurfaces:glass, thirdWallpaperColor:glass, keepOutlines:true,
    surfaceAlpha:glass ? 68 : 100, outlineAlpha:glass ? 28 : 35,
    starBackground:true,
    ...(glass ? {wallpaperMiddle:stops[0], wallpaperEnd:stops[1]} : {})
  });
  THEME_SETS.push({...preset, isNew:true});
}

// Keep legacy IDs readable for saved previews. The picker offers each color once.
export const PALETTES = Object.keys(paletteNames).map(id => THEME_SETS.find(p => p.id === id));

/** Glass, outlines and wallpaper are presentation choices for the same palette. */
export function activePalette(settings) {
  const appearance = cleanAppearance(settings);
  if (!appearance) return undefined;
  const { theme } = appearance;
  if (!appearance.backgroundColor && theme.preset === 'graphite' && theme.base === 'dark')
    return PALETTES.find(p => p.id === 'graphite');
  const preset = THEME_SETS.find(({appearance: candidate}) =>
    candidate.theme.base === theme.base && candidate.theme.color === theme.color &&
    ['backgroundColor','surfaceColor','textColor'].every(key => candidate[key] === appearance[key]));
  return preset && THEME_SETS.find(p => p.id === preset.id.replace(/-glass$/, ''));
}

export const usesGlassSurfaces = settings => settings.glassSurfaces ?? settings.wallpaperGlass ?? true;
export const usesClearBackgrounds = settings => settings.clearBackgrounds !== false;
export const keepsOutlines = settings => settings.keepOutlines
  ?? (usesGlassSurfaces(settings) || activePalette(settings)?.isNew === true);

export function withGlass(appearance, glass, keepOutlines = appearance.keepOutlines) {
  // Neutral palettes have dedicated wallpaper stops. Copy the preset so a
  // user's display choices never mutate the defaults for the next preview.
  const neutral = glass && PALETTES.find(p => p.appearance === appearance && p.id.startsWith('ultra-'));
  const next = neutral ? {...THEME_SETS.find(p => p.id === neutral.id+'-glass').appearance}
    : {...appearance, wallpaperGlass:glass, glassSurfaces:glass,
      surfaceAlpha:glass ? (appearance.surfaceAlpha < 100 ? appearance.surfaceAlpha : 68) : 100};
  if (glass && next.starBackground === undefined) next.starBackground = true;
  return typeof keepOutlines === 'boolean' ? {...next, keepOutlines} : next;
}

// Switching colors should not reverse explicit visibility choices.
export function paletteAppearance(appearance, glass, settings) {
  const next = withGlass(appearance, glass, settings.keepOutlines);
  if (typeof settings.clearBackgrounds === 'boolean') next.clearBackgrounds = settings.clearBackgrounds;
  if (typeof settings.starBackground === 'boolean') next.starBackground = settings.starBackground;
  if (settings.outlineAlpha === 0) next.outlineAlpha = 0;
  if (settings.surfaceAlpha === 0) next.surfaceAlpha = 0;
  return next;
}
