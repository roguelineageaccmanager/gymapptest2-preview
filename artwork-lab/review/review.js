/* global document, window, localStorage, URL, Blob */
'use strict'
const $ = (id) => document.getElementById(id)
const grips = { overhand: 'Overhand', wide: 'Wide overhand', underhand: 'Underhand' }
const info = { overhand: '608 mm · Palms away', wide: '962 mm · Palms away', underhand: '448 mm · Palms in' }
const views = {
  mid: 'Rear 35° · 23° up',
  near: 'Rear 28° · 21° up',
  high: 'Rear 39° · 20° up',
  rear: 'Rear 32° · 12° up',
  low: 'Rear 5° · 16° up',
  side: 'Side 68° · 22° up',
  front: 'Front 54° · 18° up',
  lens: 'Rear 35° · Perspective',
}
const angles = { grip45: '45°', grip60: '60°', grip75: '75°', offset: '60° · Offset' }
const tabs = {
  poses: 'Poses',
  grips: 'Grips',
  compare: 'Before & after',
  camera: 'Cameras',
  model: 'Equipment',
  styles: 'Styles',
  phone: 'Phone',
  sizes: 'Exports',
}
const styles = { flat: 'Flat ink', tone: 'Cel shading', ink: 'Illustrated' }
const stages = { start: 'Start', finish: 'Finish' },
  all = { ...stages, grip: 'Grip', thumb: 'Thumbnail' }
const s = {
  tab: 'poses',
  grip: 'overhand',
  phase: 'start',
  mode: 'both',
  bg: 'light',
  view: 'mid',
  angle: 'grip60',
  width: 390,
  theme: 'dark',
  kind: 'start',
}
const storeKey = 'gym-tracker.art-lab.mnlc.r1'
let votes = {}
try {
  votes = JSON.parse(localStorage.getItem(storeKey) || '{}')
} catch {
  /* Session only */
}
const btn = (key, value, label, cls = '') =>
  `<button class="${cls}" data-set="${key}" data-value="${value}" aria-pressed="${s[key] === value}">${label}</button>`
const map = (obj, fn) =>
  Object.entries(obj)
    .map(([v, l]) => fn(v, l))
    .join('')
const seg = (key, obj) =>
  `<div class="seg" role="group" aria-label="${key}">${map(obj, (v, l) => btn(key, v, l))}</div>`
const menu = (key, obj, label) =>
  `<label class="row"><small>${label}</small><select data-key="${key}">${map(obj, (v, l) => `<option value="${v}" ${String(s[key]) === v ? 'selected' : ''}>${l}</option>`)}</select></label>`
const old = (kind, g = s.grip) =>
  '../../assets/guide/positions/grips/lat-pulldown--' +
  g +
  '-' +
  { start: 1, finish: 2, thumb: 'p', grip: 't' }[kind] +
  '.webp'
const art = (kind, g = s.grip, folder = 'exports') =>
  '../' + folder + '/' + g + '-' + (kind === 'grip' ? s.angle : kind) + '.webp'
const src = (kind, g = s.grip, view = 'mid', style = 'ink') => {
  if (kind === 'thumb') return art(kind, g)
  const k = kind === 'grip' ? (style === 'ink' ? s.angle : 'grip60') : kind
  const prefix =
    style !== 'ink' ? style + '-' : k === 'offset' ? 'offset-' : kind === 'grip' || view === 'mid' ? '' : view + '-'
  return '../prototypes/' + prefix + g + '-' + k + '.webp'
}
const tile = (url, title, detail = '', cls = '') =>
  `<button class="tile ${cls}" data-zoom="${url}" title="Inspect ${title}"><span class="surface"><img src="${url}" alt="${title}"></span><span class="cap">${title}<small>${detail}</small></span></button>`
const card = (title, body, tools = '', note = '', cls = '') =>
  `<section class="card ${cls}"><div class="cardhead"><h3>${title}</h3>${tools}</div>${body}${note ? ' <div class="note">' + note + '</div>' : ''}</section>`
const grid = (content, n = 2) =>
  `<div class="sheet ${n === 3 ? 'trio' : ''}" ${n === 1 ? 'style="--cols:1"' : ''}>${content}</div>`
const angle = () => seg('angle', angles)
const phase = () => seg('phase', stages)
const gripPick = () => seg('grip', grips)
const zoomLink = (url, title) => `<button class="link" data-zoom="${url}">${title}</button>`
function paint() {
  const tab = s.tab,
    g = s.grip,
    label = grips[g],
    kind = s.kind
  document.body.dataset.surface = s.bg
  $('tabs').innerHTML = map(tabs, (v, l) => btn('tab', v, l))
  $('surfaces').innerHTML =
    '<small>Background</small>' +
    map(
      { light: 'Light', dark: 'Dark', check: 'Checkerboard' },
      (v, l) =>
        `<button title="${l}" aria-label="${l}" data-surface="${v}" data-set="bg" data-value="${v}" aria-pressed="${s.bg === v}"></button>`,
    )
  $('reviewCount').textContent = 'Decisions (' + Object.keys(votes).length + ')'
  $('rate').textContent = votes[context()]?.status || 'Review example'
  $('mobile').hidden = tab !== 'phone'
  let tools = gripPick(),
    board = ''
  if (tab === 'poses') {
    tools = menu('view', views, 'Camera') + seg('mode', { both: 'Both poses', ...stages })
    const frames = s.mode === 'both' ? stages : { [s.mode]: stages[s.mode] }
    const picks = map(grips, (id, l) =>
      btn(
        'grip',
        id,
        `<span class="surface"><img src="${src('grip', id)}" alt=""></span><span>${l}<small>${info[id]}</small></span>`,
        'choice',
      ),
    )
    board =
      '<div class="layout">' +
      card(
        label,
        grid(
          map(frames, (k, l) => tile(src(k, g, s.view), l, 'Inspect ↗', 'pose')),
          Object.keys(frames).length,
        ),
        '<small>Locked camera · Same scale</small>',
        'The shoulders lower as the bar approaches the upper chest. ' +
          btn('tab', 'camera', 'Compare angles', 'link'),
      ) +
      card(
        'Hand placement',
        '<div class="choices">' + picks + '</div>',
        menu('angle', angles, 'View'),
        zoomLink(src('grip'), 'Enlarge ' + label.toLowerCase() + ' grip') +
          ' &nbsp; · &nbsp; ' +
          btn('tab', 'phone', 'Phone preview', 'link'),
      ) +
      '</div>'
  } else if (tab === 'grips') {
    tools = gripPick() + angle()
    board =
      card(
        'Same bar · ' + angles[s.angle] + ' from horizontal',
        grid(
          map(grips, (id, l) => tile(src('grip', id), l, info[id])),
          3,
        ),
        '<small>Contact spacing, centre to centre</small>',
        'The camera looks down from behind the athlete just after the pull begins. The frame, lower body and upper cable run are hidden for clarity.',
        'strip',
      ) +
      card(
        label + ' · Elevation comparison',
        grid(['grip45', 'grip60', 'grip75'].map((a) => tile(art(a, g, 'prototypes'), angles[a])).join(''), 3),
      )
  } else if (tab === 'compare') {
    tools += seg('kind', all)
    board = card(
      label + ' · ' + all[kind],
      grid(
        tile(old(kind), 'Current Preview', '5.5.2') +
          tile(src(kind), 'Proposal', kind === 'grip' ? angles[s.angle] : 'MNLC'),
      ),
      kind === 'grip' ? angle() : '',
      kind === 'grip'
        ? 'The old view reduced the distance between hands. The new view retains the middle of the bar and the shoulders as a width reference.'
        : 'The new frame has a covered selector, twin thigh rollers and a swept overhead support. Use the same camera for start and finish.',
    )
  } else if (tab === 'camera') {
    tools += phase()
    board =
      '<div class="gallery">' +
      map(views, (v, l) =>
        card(l, tile(src(s.phase, g, v), stages[s.phase], v === 'lens' ? '8.4 m camera distance' : 'Orthographic')),
      ) +
      '</div>'
  } else if (tab === 'model') {
    tools = '<span class="muted">Hardware and support surfaces</span>' + phase()
    board =
      card(
        'Cable station',
        grid(
          tile('../../assets/guide/equipment/lat-pulldown.webp', 'Preview equipment') +
            tile('../prototypes/station.webp', 'MNLC study') +
            tile(src(s.phase, g, 'high'), 'Loaded · ' + stages[s.phase]),
          3,
        ),
        gripPick(),
        'Both feet use the floor. The two fixed pulleys give equal travel at the bar and stack. The selector slot shows the moving portion of the load. The roller height is an illustration setting.',
      ) +
      card(
        'Bar and foot support',
        grid(
          tile('../../assets/guide/attachments/latbar.webp', 'Existing attachment') +
            tile('../prototypes/attachment.webp', 'Fixed shaft · 1,201 mm nominal') +
            tile('../prototypes/feet.webp', 'Floor contact · Detail'),
          3,
        ),
      )
  } else if (tab === 'styles') {
    tools += seg('kind', { ...stages, grip: 'Grip' })
    const k = kind === 'thumb' ? 'start' : kind
    board = card(
      'Rendering comparison',
      grid(
        map(styles, (v, l) => tile(src(k, g, 'mid', v), l, v === 'ink' ? 'Preferred' : '')),
        3,
      ),
      '',
      'Flat ink keeps the app’s high contrast. Cel shading shows the underlying volumes but loses the muscle strokes. The illustrated version combines 3D geometry with tapered strokes and restrained machine tones.',
    )
  } else if (tab === 'phone') {
    tools =
      menu('width', Object.fromEntries([320, 360, 375, 390, 412, 430].map((w) => [w, w + ' px'])), 'Phone') +
      seg('theme', { dark: 'Dark', light: 'Light', glass: 'Glass', custom: 'Custom' }) +
      angle()
    const which = s.theme === 'dark' && Number(s.width) === 390 && g !== 'overhand' ? g : s.theme
    const proof = '../comparisons/mobile/' + s.width + '-' + which + '.png'
    $('phoneInfo').innerHTML =
      '<h2>Grip selector</h2><p>Change the grip on the phone. Use App crop to compare the original viewport. Confirm exercise opens the guide in this preview.</p><div class="row">' +
      gripPick() +
      '</div>' +
      tile(src('grip'), label, angles[s.angle]) +
      '<p>Selector image · ' +
      info[g] +
      '</p><div class="row">' +
      zoomLink(proof, 'Captured app screen at ' + s.width + ' px') +
      zoomLink('../comparisons/mobile/390-original.png', 'Original at 390 px') +
      '</div><p>Captures use the real picker on simulated devices. The live example at left uses the app’s theme and artwork pipeline. Other handles retain existing artwork.</p>'
    window.phone($('phone'), {
      ...s,
      width: +s.width,
      asset: (k, id) => (s.angle === 'offset' && k === 'grip' ? src(k, id) : art(k, id)),
      onChange: (change) => {
        Object.assign(s, change)
        paint()
      },
    })
  } else if (tab === 'sizes') {
    tools += seg('kind', all)
    const path = art(kind)
    board =
      card(
        'Display sizes · ' + all[kind],
        '<div class="sizebar">' +
          [192, 96, 64, 48]
            .map(
              (n) =>
                `<div class="sample"><img class="surface" src="${path}" width="${n}" alt="${n} pixels"><small>${n} px</small></div>`,
            )
            .join('') +
          '</div>',
        zoomLink(path, 'View application file'),
      ) +
      card(
        'Downsampling · Overhand start',
        grid(
          tile('../comparisons/at-480.webp', '480 px direct') +
            tile(art('start', 'overhand'), '1,536 → 480 px') +
            tile('../comparisons/at-2048.webp', '2,048 → 480 px'),
          3,
        ),
        '',
        'Lossless WebP with transparent edges. The 1,536 px pass balances line smoothness and render cost.',
      )
  }
  $('board').innerHTML = board
  $('tools').innerHTML = tools
}
function context() {
  const a = s.tab
  return [
    tabs[a],
    grips[s.grip],
    a === 'poses'
      ? views[s.view] + ' · ' + s.mode
      : a === 'camera' || a === 'model'
        ? stages[s.phase]
        : a === 'phone'
          ? s.width + ' px · ' + s.theme
          : a === 'grips'
            ? ''
            : all[s.kind],
    ['poses', 'grips', 'phone'].includes(a) || (['compare', 'sizes'].includes(a) && s.kind === 'grip')
      ? angles[s.angle]
      : '',
  ]
    .filter(Boolean)
    .join(' / ')
}
function save() {
  try {
    localStorage.setItem(storeKey, JSON.stringify(votes))
  } catch {
    window.alert('Storage unavailable. Export your decisions before closing this page.')
  }
  paint()
}
function rate() {
  const id = context(),
    entry = votes[id] || {}
  $('decisionTitle').textContent = 'Review example'
  $('entries').innerHTML =
    '<p></p><div class="row">' +
    ['Approved', 'Needs changes', 'Rejected']
      .map((v) => `<button class="vote" aria-pressed="${entry.status === v}">${v}</button>`)
      .join('') +
    '</div><textarea maxlength="3000" placeholder="Notes for the next revision" aria-label="Review notes"></textarea><div class="row"><button id="submit" class="primary">Save decision</button><button id="clear">Clear decision</button></div>'
  $('entries').querySelector('p').textContent = id
  const box = $('entries').querySelector('textarea')
  box.value = entry.notes || ''
  let choice = entry.status
  const buttons = $('entries').querySelectorAll('.vote')
  buttons.forEach(
    (b) =>
      (b.onclick = () => {
        choice = b.textContent
        buttons.forEach((c) => c.setAttribute('aria-pressed', String(c === b)))
      }),
  )
  $('submit').onclick = () => {
    votes[id] = { status: choice || 'Needs changes', notes: box.value }
    save()
    $('decisions').close()
  }
  $('clear').onclick = () => {
    delete votes[id]
    save()
    $('decisions').close()
  }
  $('decisions').showModal()
}
$('rate').onclick = rate
$('reviewCount').onclick = () => {
  $('decisionTitle').textContent = 'Saved decisions'
  const area = $('entries')
  area.innerHTML = Object.keys(votes).length
    ? '<button id="download">Export JSON</button>'
    : '<p>No decisions yet. Choose Review example on any study.</p>'
  for (const [key, v] of Object.entries(votes)) {
    const node = document.createElement('article')
    node.innerHTML = '<small></small><h3></h3><p></p>'
    node.children[0].textContent = key
    node.children[1].textContent = v.status
    node.children[2].textContent = v.notes
    area.append(node)
  }
  if ($('download'))
    $('download').onclick = () => {
      const a = document.createElement('a')
      a.download = 'lat-pulldown-decisions.json'
      a.href = URL.createObjectURL(new Blob([JSON.stringify(votes, null, 2)], { type: 'application/json' }))
      a.click()
      URL.revokeObjectURL(a.href)
    }
  $('decisions').showModal()
}
function actual(raw) {
  $('zoomImage').parentElement.classList.toggle('raw', raw)
  $('pixel').textContent = raw ? 'Fit to view' : 'Actual size'
}
$('pixel').onclick = () => actual($('pixel').textContent === 'Actual size')
document.addEventListener('change', (e) => {
  if (e.target.dataset.key) {
    s[e.target.dataset.key] = e.target.value
    paint()
  }
})
document.addEventListener('click', (e) => {
  const b = e.target.closest('button')
  if (!b) return
  if (b.classList.contains('dismiss')) b.closest('dialog').close()
  if (b.dataset.set) {
    s[b.dataset.set] = b.dataset.value
    if (s.tab === 'styles' && s.kind === 'thumb') s.kind = 'start'
    if (s.tab === 'sizes' && s.angle === 'offset') s.angle = 'grip60'
    paint()
    const dest = document.querySelector(`button[data-set="${b.dataset.set}"][data-value="${b.dataset.value}"]`)
    if (dest) dest.focus({ preventScroll: true })
  }
  if (b.dataset.zoom) {
    const img = $('zoomImage'),
      title = b.querySelector('img')?.alt || b.textContent
    $('open').href = b.dataset.zoom
    $('zoomTitle').textContent = title
    img.onload = () => {
      $('zoomTitle').textContent = title + ' · ' + img.naturalWidth + ' × ' + img.naturalHeight
    }
    img.src = b.dataset.zoom
    img.alt = title
    actual(false)
    $('zoom').showModal()
  }
})
paint()
