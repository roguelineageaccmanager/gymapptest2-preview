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
    // Match the module gate before the first paint. The Preview module tag
    // precedes this script but executes after the document is parsed.
    var preview = root.hasAttribute('data-preview-frame') && document.querySelector('script[src*="dev-panel.js"]');
    var second = preview && params.get('preview-phone') === 'b';
    var phone = second ? 'B' : 'A';
    var demo = preview && params.get('demo-account');
    var devicePrefix = second ? 'gymTrackerPreviewB:' : 'gymTrackerPreview:';
    var prefix = devicePrefix;
    if (/^[0-9a-f-]{36}$/.test(demo || '')) {
      var accounts = JSON.parse(localStorage.getItem('gymTrackerDemoIndex:' + phone) || '[]');
      if (Array.isArray(accounts) && accounts.some(function (row) { return row && row.id === demo && typeof row.name === 'string'; })) {
        prefix = 'gymTrackerDemo' + phone + ':' + demo + ':';
      }
    }
    var settings = JSON.parse(localStorage.getItem(prefix + 'gymSettings') || '{}') || {};
    // Match the launcher or a newly selected demo palette on the first paint.
    // Once that choice was applied, the demo owns its saved colors again.
    try {
      var entry = JSON.parse(localStorage.getItem(devicePrefix + 'previewEntryTheme'));
      var inDemo = prefix !== devicePrefix;
      if (entry?.boot && entry.revision && (inDemo
        ? entry.revision !== JSON.parse(localStorage.getItem(prefix + 'previewAppliedEntryTheme'))
        : !JSON.parse(localStorage.getItem(prefix + 'gymSyncState'))?.accountId)) {
        var boot = entry.boot;
        if (typeof settings.clearBackgrounds === 'boolean') boot.clearBackgrounds = settings.clearBackgrounds;
        if (inDemo) {
          ['keepOutlines', 'starBackground', 'navGlass', 'clearBadgeBackgrounds', 'navOpacity', 'calendarOutline'].forEach(function (key) {
            if (settings[key] !== undefined) boot[key] = settings[key];
          });
          if (settings.surfaceAlpha === 0) boot.surfaceAlpha = 0;
          if (settings.outlineAlpha === 0) boot.outlineAlpha = 0;
        }
        settings = boot;
      }
    } catch { /* Invalid launcher data must not prevent restoring saved settings. */ }
    var t = settings.theme || {};
    var light = t.base === 'light' || (t.base === 'system' && window.matchMedia && matchMedia('(prefers-color-scheme: light)').matches);
    var glass = typeof settings.glassSurfaces === 'boolean' ? settings.glassSurfaces : settings.wallpaperGlass !== false;
    var clear = settings.clearBackgrounds !== false;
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
    root.toggleAttribute('data-keep-outlines', settings.keepOutlines ?? glass);
    root.toggleAttribute('data-star-background', settings.starBackground !== false);
    try {
      var effects = localStorage.getItem(devicePrefix + 'gymFullVisualEffects');
      if (effects === null && prefix !== devicePrefix) effects = localStorage.getItem(prefix + 'gymFullVisualEffects');
      root.toggleAttribute('data-full-visual-effects', effects !== 'false');
      root.toggleAttribute('data-force-motion', effects === 'true');
    } catch { root.setAttribute('data-full-visual-effects',''); }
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
      borderColor: ['--glow-color', '--outline-color'], buttonTextColor: ['--button-text'],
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

// Keep the first view covered until the account gate and any restored workout
// are ready. This lives outside the module graph so it can also handle a failed import.
(function () {
  var root = document.documentElement;
  if (!root.hasAttribute('data-starting')) return;
  var starting = true;
  var nativeReleased = false;
  var observer;
  var watchdog = setTimeout(showRetry, 20000);

  function releaseNativeSplash() {
    var startup = window.Capacitor?.Plugins?.Startup;
    if (nativeReleased || !startup?.ready) return;
    nativeReleased = true;
    startup.ready().catch(() => {}); // The Activity also has a bounded fallback.
  }

  function showRetry() {
    if (!starting) return;
    var status = document.querySelector('#loadingScreen .loading-status');
    var retry = document.getElementById('startupRetry');
    if (!status || !retry) return;
    status.textContent = 'Gym Tracker couldn’t finish opening.';
    retry.hidden = false;
    releaseNativeSplash();
  }

  window.addEventListener('gym:startup-ready', function () {
    starting = false;
    clearTimeout(watchdog);
    observer?.disconnect();
    document.getElementById('loadingScreen')?.remove();
    root.removeAttribute('data-starting');
    releaseNativeSplash();
  }, { once: true });

  window.addEventListener('error', function (event) {
    if (event.target.id === 'appMain' || event.filename?.endsWith('/js/main.js')) showRetry();
  }, true);
  window.addEventListener('click', function (event) {
    if (event.target.id === 'startupRetry') location.reload();
  });
  window.addEventListener('gym:startup-checking', function (event) {
    if (!starting) return;
    var status = document.querySelector('#loadingScreen .loading-status');
    if (status && document.getElementById('startupRetry').hidden) {
      status.textContent = event.detail || 'Checking your sign-in…';
    }
    if (observer) return;
    // An ownership or password prompt may need an answer before auth can finish.
    var sheets = document.getElementById('sheetRoot');
    function showStartupPrompt() {
      if (!sheets.querySelector('.sheet-backdrop.open:not(.closing)')) return;
      observer.disconnect();
      releaseNativeSplash();
    }
    observer = new MutationObserver(showStartupPrompt);
    observer.observe(sheets, { subtree: true, childList: true, attributes: true, attributeFilter: ['class'] });
    showStartupPrompt();
  });
})();
