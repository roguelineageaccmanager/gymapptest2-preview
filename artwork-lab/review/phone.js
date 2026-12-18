/* global window, document, URL */
// Only the same-origin preview iframe loads app modules. It never mounts the
// application or imports the user's settings, session or workout state.
;(() => {
  const script = document.currentScript
  const localFile = new URL(script.src).protocol === 'file:'
  const base = new URL('.', script.src)
  const esc = (text) =>
    String(text).replace(
      /[&<>"']/g,
      (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
    )
  const name = 'Lat Pulldown'
  const gripNames = { overhand: 'Overhand', wide: 'Wide overhand', underhand: 'Underhand' }
  const handles = {
    latbar: 'Wide lat bar',
    neutralhandle: 'Close-grip neutral handle',
    ergowideover: 'Ergo wide, overhand',
    mediumhandle: 'Medium neutral handle',
    widehandle: 'Wide neutral handle',
    vbar: 'Close-grip V-bar',
  }
  const original = (kind, grip) =>
    new URL(
      `../../assets/guide/positions/grips/lat-pulldown--${grip}-${{ start: 1, finish: 2, thumb: 'p', grip: 't' }[kind]}.webp`,
      base,
    ).href

  if (!script.hasAttribute('data-phone-preview')) {
    const instances = new WeakMap()
    window.phone = function phone(container, options) {
      let app = instances.get(container)
      if (!app || app.element.parentNode !== container) {
        const element = document.createElement('section')
        element.className = 'phone-review'
        element.innerHTML = `<div class="phone-tools" role="group" aria-label="Phone preview">
          <button type="button" data-screen="picker">Picker</button>
          <button type="button" data-screen="setup">Setup</button>
          <button type="button" data-screen="guide">Guide</button>
          <label><input type="checkbox" name="original">Original art</label>
          <label><input type="checkbox" name="crop">App crop</label>
        </div><div class="phone-viewport"></div><div class="phone-status" role="status"></div>`
        const frame = document.createElement('iframe')
        frame.title = 'Gym Tracker · Lat Pulldown'
        app = { element, frame, screen: 'setup', attachment: 'latbar', ready: false }
        instances.set(container, app)
        const tools = element.querySelector('.phone-tools')
        const status = element.querySelector('.phone-status')
        app.show = (screen) => {
          if (screen) app.screen = screen
          const {
            width = 390,
            height = 740,
            asset,
            theme = 'dark',
            phase = 'start',
            grip = 'overhand',
          } = app.options
          frame.width = Math.min(430, Math.max(320, Number(width) || 390))
          frame.height = Number(height) || 740
          const isOriginal = tools.querySelector('[name="original"]').checked
          const crop = tools.querySelector('[name="crop"]')
          crop.disabled = app.screen !== 'setup' || app.attachment !== 'latbar'
          for (const button of tools.querySelectorAll('button')) {
            button.setAttribute(
              'aria-pressed',
              button.dataset.screen === app.screen || (app.screen === 'zoom' && button.dataset.screen === 'guide'),
            )
          }
          if (!app.ready) return
          const selected = (kind, id = grip) =>
            isOriginal || !asset ? original(kind, id) : new URL(asset(kind, id), document.baseURI).href
          frame.contentWindow.paintPhone({
            grip,
            phase,
            theme,
            screen: app.screen,
            attachment: app.attachment,
            more: app.more,
            crop: crop.checked,
            selected,
            report: (message) => {
              status.textContent = message
            },
            navigate: (screen) => app.show(screen),
            expand: () => {
              app.more = !app.more
              app.show()
            },
            handle: (id) => {
              app.attachment = id
              app.show()
            },
            update: (patch) => {
              app.options = { ...app.options, ...patch }
              app.show()
              app.options.onChange?.(patch)
            },
          })
        }
        tools.addEventListener('change', () => app.show())
        tools.addEventListener('click', (event) => {
          const screen = event.target.closest('button')?.dataset.screen
          if (!screen) return
          app.attachment = 'latbar'
          app.show(screen)
        })
        frame.onload = () => {
          if (!frame.contentWindow?.paintPhone) {
            status.textContent = 'Preview unavailable. Open the review from the local server.'
            return
          }
          app.ready = true
          app.show()
        }
        frame.srcdoc = `<!doctype html><html lang="en" class="sheet-open">
          <head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
          <base href="${esc(base.href)}">
          <link rel="stylesheet" href="../../css/app.css">
          <link rel="stylesheet" href="../../css/exercise-guide.css">
          <link rel="stylesheet" href="phone.css"></head>
          <body><div id="sheetRoot"></div><script src="phone.js" data-phone-preview></script></body></html>`
        element.querySelector('.phone-viewport').append(frame)
        container.replaceChildren(element)
      }
      app.options = { ...options }
      app.show(options.screen)
      return app.frame
    }
    return
  }

  const root = document.documentElement
  const target = document.getElementById('sheetRoot')
  // file:// cannot reliably import ES modules or read image pixels. Keep those
  // pictures usable and make the lack of recolouring explicit.
  const modules = localFile
    ? null
    : Promise.all([
        import('../../js/ui/exercise-guide.js'),
        import('../../js/ui/setup-focus.js'),
        import('../../js/domain/appearance.js'),
        import('../../js/domain/theme.js'),
        import('../../js/domain/attachments.js'),
        import('../../js/domain/exercise-guide-data.js'),
        import('../../js/ui/icons.js'),
      ])
  let state
  function setTheme(theme, palettes, colors) {
    const id = { dark: 'graphite', light: 'ultra-white', glass: 'ultra-white-glass', custom: 'graphite' }[theme]
    const a = palettes?.THEME_SETS.find((p) => p.id === id)?.appearance
    const light = theme === 'light' || theme === 'glass'
    const custom = theme === 'custom'
    const glass = theme === 'glass'
    const accent = custom ? '#62e4b7' : a?.theme.color || (light ? '#d2deea' : '#d6e1eb')
    const outlines = a ? palettes.keepsOutlines(a) : glass
    const border = custom ? accent : a?.borderColor
    const t = colors?.themeColors(
      { base: light ? 'light' : 'dark', preset: 'custom', color: accent },
      light ? 'light' : 'dark',
    )
    const vars = {
      'page-bg': custom ? '#071b21' : a?.backgroundColor,
      surface: custom ? '#0c2d34' : a?.surfaceColor,
      text: custom ? '#e1fff5' : a?.textColor,
      accent: t?.accent || accent,
      'accent-ink': t?.ink,
      'accent-text': t?.text || accent,
      'accent-soft': t?.soft,
      'glow-color': border,
      'glow-opacity': (a?.outlineAlpha ?? (glass ? 32 : 0)) + '%',
      'surface-alpha': (a?.surfaceAlpha ?? 100) + '%',
      'control-bg': custom ? '#164044' : a?.buttonColor,
      'button-text': a?.buttonTextColor,
      'field-bg': a?.inputColor,
      'selected-bg': accent,
      'selected-ink': a?.selectedTextColor || '#10212e',
      'outline-color': outlines && border,
      'wallpaper-middle': a?.wallpaperMiddle,
      'wallpaper-end': a?.wallpaperEnd,
      muted: 'color-mix(in srgb,var(--text) 78%,var(--page-bg,var(--bg)))',
      'surface-2': 'color-mix(in srgb,var(--surface) 88%,var(--text))',
      'surface-3': 'color-mix(in srgb,var(--surface) 78%,var(--text))',
    }
    if (light) root.dataset.theme = 'light'
    else delete root.dataset.theme
    root.toggleAttribute('data-surface-alpha', true)
    root.toggleAttribute('data-keep-outlines', outlines)
    for (const flag of ['glass-surfaces', 'wallpaper', 'star-background', 'no-backgrounds', 'third-stop']) {
      root.toggleAttribute('data-' + flag, glass)
    }
    for (const [k, v] of Object.entries(vars)) {
      if (v) root.style.setProperty('--' + k, v)
      else root.style.removeProperty('--' + k)
    }
  }

  window.paintPhone = async (options) => {
    const previous = state
    state = options
    const [guide, focus, palettes, colors, hardware, library, svg] = (await modules) || []
    if (state !== options) return
    const { screen, attachment, phase, grip, selected, crop, theme } = state
    root.dataset.labGrip = crop ? 'cropped' : 'whole'
    root.dataset.screen = screen
    setTheme(theme, palettes, colors)
    const icons = svg?.icons || { chevron: '›', x: '×', back: '‹' }
    const setup = { name, attachment, grip: attachment === 'latbar' ? grip : undefined }
    const labels = (id) => esc(hardware?.attachmentLabel(setup, id) || handles[id])
    const positions = hardware?.setupPositions(name, 'latbar') || Object.keys(gripNames)
    const ids = hardware?.setupAttachments(name).filter((id) => id !== 'none') || Object.keys(handles)
    const active = (kind) =>
      attachment === 'latbar'
        ? selected(kind)
        : `../../assets/guide/held/pulldown--${attachment}-${{ start: 1, finish: 2, thumb: 't' }[kind]}.webp`
    const image = (url, attrs = '') =>
      `<img data-guide-source ${localFile ? 'data-cutout="fallback"' : ''} src="${esc(url)}" alt="" ${attrs}>`
    const art = (url, detail = false) =>
      `<span class="setup-art${detail ? ' setup-hand-detail' : ''}" aria-hidden="true">${image(url, 'data-setup-art')}</span>`
    const kit = (id) => art(`../../assets/guide/attachments/${id}-t.webp`)
    const row = (label, content) => `<fieldset class="setup-attachments"><legend>${label}</legend>
        <div class="setup-attachment-grid">${content}</div></fieldset>`
    function setupView() {
      const shown = state.more ? ids : ids.slice(0, 4)
      if (!shown.includes(attachment)) shown[3] = attachment
      const more = `<button type="button" class="link-btn setup-more" data-more aria-expanded="${!!state.more}">${state.more ? 'Less' : 'More'}</button>`
      const hardwareRow = row(
        'Attachment' + more,
        shown
          .map(
            (id) => `<label class="setup-attachment">
        <input type="radio" name="setup-attachment" value="${id}" ${id === attachment ? 'checked' : ''}>
        ${kit(id)}<span>${labels(id)}</span></label>`,
          )
          .join(''),
      )
      const grips = row(
        'Grip',
        positions
          .map(
            (id) => `<label class="setup-attachment">
        <input type="radio" name="setup-grip" value="${id}" ${id === grip ? 'checked' : ''}>
        ${art(selected('grip', id), true)}
        <span>${esc(hardware?.gripLabel({ name, grip: id }) || gripNames[id])}</span></label>`,
          )
          .join(''),
      )
      return `<div data-setup-content><div class="setup-overview">
        <button type="button" class="setup-preview" data-go="guide" aria-label="Open exercise guide">${art(active(phase))}</button>
        <div data-live-focus>${focus?.focusPanel(setup, ids) || '<strong>Lats</strong><small>Biceps · Mid back</small>'}</div>
        </div>${hardwareRow}${attachment === 'latbar' ? grips : '<p class="phone-context">Existing fixed handle illustration</p>'}</div>`
    }
    function pickerView() {
      return `<div class="exercise-guide-result-line"><button type="button" class="exercise-library-row" data-go="setup">
          <span class="exercise-library-name"><b>Lat Pulldown</b><small>Lats · Cable</small></span>
          <span class="quick-pick-action" aria-hidden="true">${icons.chevron}</span></button>
          <button type="button" class="icon-btn exercise-guide-button" data-go="guide" aria-label="Exercise guide">
            ${image(active('thumb'), 'class="exercise-guide-thumb"')}</button>
        </div>`
    }
    function guideView() {
      const entry = library?.getExerciseGuide(name)
      const steps = entry?.steps || [
        'Sit facing the high pulley with your thighs under the pad. Take the selected attachment in both hands.',
        'Draw your elbows down toward your sides, then let the attachment rise under control.',
      ]
      return `<div class="exercise-guide-content"><div class="exercise-guide-images">
        <span class="guide-direction" aria-hidden="true">${icons.chevron}</span>
        ${['start', 'finish']
          .map(
            (p) => `<button type="button" class="btn exercise-guide-photo" data-photo="${p}">
          ${image(active(p))}<span class="exercise-guide-caption">${p === 'start' ? 'Start' : 'Finish'}</span></button>`,
          )
          .join('')}
        </div><label class="exercise-guide-preview"><span>Attachment</span><select name="setup-attachment">
          ${ids.map((id) => `<option value="${id}" ${id === attachment ? 'selected' : ''}>${labels(id)}</option>`).join('')}</select></label>
        <dl class="exercise-guide-facts"><div><dt>Primary</dt><dd>Back</dd></div></dl>
        <h3>Standard setup instructions</h3><ol class="exercise-guide-instructions">
        ${steps.map((s) => `<li>${esc(s)}</li>`).join('')}</ol></div>`
    }
    function zoomView() {
      return `<div class="phone-zoom">${image(active(phase))}</div>
      <div class="exercise-guide-photo-controls">
        <button type="button" class="icon-btn" data-photo="start" aria-label="Start" ${phase === 'start' ? 'disabled' : ''}>${icons.back}</button>
        <span>${phase === 'start' ? 'Start' : 'Finish'}</span>
        <button type="button" class="icon-btn" data-photo="finish" aria-label="Finish" ${phase === 'finish' ? 'disabled' : ''}>${icons.chevron}</button>
      </div>`
    }
    const picker = screen === 'picker',
      configuring = screen === 'setup'
    const back = configuring ? 'picker' : screen === 'zoom' ? 'guide' : 'setup'
    const body = { picker: pickerView, setup: setupView, guide: guideView, zoom: zoomView }[screen]()
    const sheet = {
      picker: 'exercise-picker',
      setup: 'exercise-setup-sheet',
      guide: 'exercise-guide-sheet',
      zoom: 'exercise-guide-viewer',
    }[screen]
    const focused = document.activeElement
    const scroll = target.querySelector('.sheet-body')?.scrollTop || 0
    target.innerHTML = `<div class="sheet-backdrop open"><section class="sheet ${sheet}" aria-label="Exercise preview">
      <div class="sheet-handle" aria-hidden="true"></div><header class="sheet-head"><div><h2>${picker ? 'Add exercise' : name}</h2></div>
        <button type="button" class="icon-btn sheet-close" data-go="${back}" aria-label="${configuring ? 'Close' : 'Back'}">${configuring ? icons.x : icons.back}</button></header>
      <div class="sheet-body">${body}<p class="form-status" aria-live="polite"></p></div>
      ${
        configuring
          ? `<div class="sheet-actions"><button type="button" class="btn btn-ghost" data-go="picker" data-sheet-action="0">Back</button>
        <button type="button" class="btn btn-primary" data-go="guide" data-sheet-action="1" title="Preview only. Opens the guide without saving.">Confirm exercise</button></div>`
          : ''
      }
      </section></div>`
    if (previous?.screen === screen) {
      target.querySelector('.sheet-body').scrollTop = scroll
      const restore = focused?.name
        ? `[name="${focused.name}"]:is(:checked,select)`
        : focused?.hasAttribute('data-more')
          ? '[data-more]'
          : null
      if (restore) target.querySelector(restore)?.focus({ preventScroll: true })
    }
    const images = [...target.querySelectorAll('img')]
    await Promise.allSettled(images.map((img) => img.decode()))
    if (state !== options) return
    guide?.wireGuideArt(target)
    const missing = images.filter((img) => !img.naturalWidth).length
    const failed = images.filter((img) => img.dataset.cutout !== 'ready').length
    const box = target.querySelector('.setup-hand-detail')?.getBoundingClientRect()
    const dimensions = box ? `${Math.round(box.width)} × ${Math.round(box.height)} px grip viewport · ` : ''
    const status = missing
      ? `${missing} missing image(s)`
      : localFile
        ? 'Source colours · open on localhost for app tint'
        : failed
          ? `${failed} image(s) bypass app tint`
          : 'App tint'
    state.report(dimensions + status + (attachment === 'latbar' ? '' : ' · Existing attachment art'))
  }
  target.addEventListener('change', (event) => {
    const { name, value } = event.target
    if (name === 'setup-attachment') state.handle(value)
    if (name === 'setup-grip') state.update({ grip: value })
  })
  target.addEventListener('click', (event) => {
    const button = event.target.closest('button')
    if (!button) return
    if (button.hasAttribute('data-more')) state.expand()
    if (button.dataset.go) state.navigate(button.dataset.go)
    if (button.dataset.photo) {
      state.navigate('zoom')
      state.update({ phase: button.dataset.photo })
    }
  })
})()
