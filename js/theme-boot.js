// Restore the saved appearance before the stylesheet paints.
(function () {
  var root = document.documentElement;
  var ios = /iP(?:hone|ad|od)/.test(navigator.userAgent) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  root.toggleAttribute('data-ios-web', ios);
  if (!ios && root.hasAttribute('data-preview-frame') && window.top === window &&
      matchMedia('(min-width: 441px) and (hover: hover) and (pointer: fine)').matches) {
    location.replace('phone.html' + location.search + location.hash);
  }
  try {
    var params = new URLSearchParams(location.search);
    var second = params.get('preview-phone') === 'b';
    var phone = second ? 'B' : 'A';
    var demo = params.get('demo-account');
    var prefix = second ? 'gymTrackerPreviewB:' : 'gymTrackerPreview:';
    if (/^[0-9a-f-]{36}$/.test(demo || '')) {
      var accounts = JSON.parse(localStorage.getItem('gymTrackerDemoIndex:' + phone) || '[]');
      if (Array.isArray(accounts) && accounts.some(function (row) { return row && row.id === demo && typeof row.name === 'string'; })) {
        prefix = 'gymTrackerDemo' + phone + ':' + demo + ':';
      }
    }
    var settings = JSON.parse(localStorage.getItem(prefix + 'gymSettings') || '{}') || {};
    var t = settings.theme || {};
    var light = t.base === 'light' || (t.base === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches);
    var glass = typeof settings.glassSurfaces === 'boolean' ? settings.glassSurfaces : settings.wallpaperGlass === true;
    var clear = settings.clearBackgrounds === true;
    root.toggleAttribute('data-glass-surfaces', glass);
    root.toggleAttribute('data-no-backgrounds', clear);
    if (['solid','tinted','glass','outline'].includes(settings.buttonFinish)) root.dataset.buttonFinish = settings.buttonFinish;
    root.dataset.wallpaperAngle = settings.wallpaperAngle || 'diagonal';
    root.toggleAttribute('data-clear-badges', settings.clearBadgeBackgrounds !== false);
    root.toggleAttribute('data-nav-solid', settings.navGlass === false);
    root.toggleAttribute('data-clear-fill', settings.surfaceAlpha === 0);
    root.toggleAttribute('data-surface-alpha', Number.isInteger(settings.surfaceAlpha));
    [['surfaceAlpha','--surface-alpha'],['outlineAlpha','--glow-opacity'],['navOpacity','--nav-opacity'],['calendarOutline','--calendar-outline']].forEach(function (pair) {
      var value = settings[pair[0]];
      if (Number.isInteger(value) && value >= 0 && value <= 100) root.style.setProperty(pair[1], value + '%');
    });
    var alpha = settings.buttonAlpha;
    root.style.setProperty('--button-alpha', (Number.isInteger(alpha) && alpha >= 0 && alpha <= 100 ? alpha : 55) + '%');
    root.toggleAttribute('data-workout-docked', settings.workoutDock === 'docked' ||
      (!settings.workoutDock || settings.workoutDock === 'auto') && clear && !glass);
    root.toggleAttribute('data-keep-outlines', settings.keepOutlines === true);
    root.toggleAttribute('data-star-background', clear && settings.starBackground === true);
    try {
      root.toggleAttribute('data-full-visual-effects', JSON.parse(localStorage.getItem(prefix + 'gymFullVisualEffects') || 'false') === true);
    } catch { root.removeAttribute('data-full-visual-effects'); }
    var isColor = function (value) { return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value); };
    if (isColor(t.color)) root.style.setProperty('--accent', t.color);
    if (light) root.setAttribute('data-theme', 'light');
    var background = isColor(settings.backgroundColor) ? settings.backgroundColor : '';
    root.style.setProperty('--boot-bg', background || (light ? '#f5f6f8' : '#0d0e10'));
    if (background) root.style.setProperty('--page-bg', background);
    if (settings.wallpaperGlass === true || (typeof settings.wallpaperGlass !== 'boolean' && glass)) {
      root.setAttribute('data-wallpaper', '');
      var defaultMiddle = light ? '#ffffff' : !t.preset || t.preset === 'graphite' ? '#181b1f' : '#16181b';
      var surface = isColor(settings.surfaceColor) ? settings.surfaceColor : defaultMiddle;
      var middle = isColor(settings.wallpaperMiddle) ? settings.wallpaperMiddle : surface;
      root.style.setProperty('--wallpaper-middle', middle);
      if (settings.thirdWallpaperColor === true) {
        root.setAttribute('data-third-stop', '');
        root.style.setProperty('--wallpaper-end', isColor(settings.wallpaperEnd) ? settings.wallpaperEnd : isColor(t.color) ? t.color : '#d6e1eb');
      }
    }
    // Restore saved colors before the first stylesheet paint, including the
    // loading text. The module theme applies derived contrast colors later.
    var savedColors = {
      bodyColor: ['--body-color'], surfaceColor: ['--surface'], textColor: ['--text'],
      borderColor: ['--glow-color'], buttonTextColor: ['--button-text'],
      updateColor: ['--update-bg'], buttonColor: ['--control-bg'], selectedColor: ['--selected-bg'],
      selectedTextColor: ['--selected-ink'], inputColor: ['--field-bg'], badgeColor: ['--badge-bg'], streakColor: ['--streak-bg'], navColor: ['--nav-selected-bg'], navTextColor: ['--nav-selected-ink']
    };
    Object.keys(savedColors).forEach(function (key) {
      if (!isColor(settings[key])) return;
      savedColors[key].forEach(function (variable) { root.style.setProperty(variable, settings[key]); });
    });
    if (isColor(settings.textColor)) {
      root.style.setProperty('--muted', 'color-mix(in srgb, var(--text) 78%, var(--page-bg, var(--bg)))');
      root.style.setProperty('--dim', 'color-mix(in srgb, var(--text) 66%, var(--page-bg, var(--bg)))');
    }
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta && background) meta.setAttribute('content', background);
    else if (meta && light) meta.setAttribute('content', '#f5f6f8');
  } catch { /* defaults to dark */ }
})();
