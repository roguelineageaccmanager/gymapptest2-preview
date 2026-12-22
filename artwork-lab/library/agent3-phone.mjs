// Run from the checkout root after the Agent 3 assignment gate and family build.
// Substitute only this record's three original URLs. No server, app changes or live requests.
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {existsSync} from 'node:fs'
import {readFile, writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {chromium} from 'playwright'
import sharp from 'sharp'
import {preflight,slug,assignmentHash} from './agent3-guard.mjs'

const file = p => fileURLToPath(new URL('../' + p, import.meta.url))
const json = async p => JSON.parse(await readFile(file(p),'utf8'))
const {inventory} = await json('.cache/coverage.json')
const widths = [320,360,375,390,412,430]
const themes = [
  {name:'Light', preset:'ultra-white', capture:320},
  {name:'Dark', preset:'graphite', capture:375},
  {name:'Glass', preset:'ultra-white-glass', capture:430},
]
const origin = 'http://127.0.0.1:4276'
const fixture = `<!doctype html><html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="css/app.css"><link rel="stylesheet" href="css/exercise-guide.css">
<style>
#proofThumb {display:flex;align-items:center;justify-content:center;gap:12px;
  font:600 12px/1.2 Arial,sans-serif;letter-spacing:.03em;color:var(--text);padding:4px 0}
#proofThumb .guide-cutout {width:48px;height:48px}
</style></head>
<body><div id="app"></div><div id="session" hidden></div><div id="sheetRoot"></div>
<script type="module">
import './js/ui/guide-library.js'
import {openExerciseGuide} from './js/ui/exercise-guide.js'
import {applyTheme} from './js/ui/theme.js'
import {THEME_SETS} from './js/domain/appearance.js'
window.choose = preset => applyTheme(THEME_SETS.find(t=>t.id===preset).appearance)
window.inspectArt = ({id,name,thumb}) => {
  openExerciseGuide({exerciseId:id,setup:{name}})
  const preview = document.createElement('div')
  preview.id='proofThumb'
  const img = new Image(48,48)
  img.className='guide-list-thumb'
  img.dataset.guideSource=''
  img.src=thumb
  preview.append(img)
  document.querySelector('.exercise-guide-images').after(preview)
}
</script></body></html>`

async function inspect(browser, family, record) {
  const {id} = record
  const ref = inventory.find(r=>r.id===id)
  assert.ok(ref && ref.setups.length===1 && id!=='pendulum squat', 'Check assignment/setup '+id)
  const {shipped} = ref.setups[0]
  assert.equal(shipped.length,3)
  const substitutions = new Map(), seen = new Set(), errors = []
  for (const [k,suffix] of ['start','finish','thumb'].entries()) {
    const entry = record.files.find(f=>f.asset.endsWith('-'+suffix+'.webp'))
    assert.equal(entry.asset,'exports/library/'+family+'/'+slug(id)+'-'+suffix+'.webp')
    const bytes = await readFile(file(entry.asset))
    assert.equal(createHash('sha256').update(bytes).digest('hex'),entry.sha256)
    substitutions.set(shipped[k],bytes)
  }
  const page = await browser.newPage({viewport:{width:320,height:780},deviceScaleFactor:2,
    isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'})
  page.setDefaultTimeout(10000)
  try {
    page.on('pageerror', e=>errors.push(e.message))
    await page.route('**/*',async route=>{
      const url = new URL(route.request().url()), path = url.pathname.slice(1)
      if (url.href===origin+'/app.html') return route.fulfill({contentType:'text/html',body:fixture})
      if (url.origin===origin && /^(js|css|fonts|assets|vendor)\//.test(path)) {
        if (substitutions.has(path)) {
          seen.add(path)
          return route.fulfill({contentType:'image/webp',body:substitutions.get(path)})
        }
        if (existsSync(file('../'+path))) return route.fulfill({path:file('../'+path)})
      }
      errors.push('Unexpected or missing local resource '+url.href)
      return route.abort()
    })
    await page.goto(origin+'/app.html')
    await page.evaluate(data=>{
      window.choose('ultra-white')
      window.inspectArt(data)
    },{id,name:ref.name,thumb:shipped[2]})
    await page.waitForFunction(()=>document.querySelectorAll(
      '.exercise-guide-photo img[data-cutout="ready"] + canvas, #proofThumb img[data-cutout="ready"] + canvas'
    ).length===3)
    await page.evaluate(async ()=>{
      await document.fonts.ready
      await Promise.allSettled(document.getAnimations().filter(a=>Number.isFinite(
        a.effect?.getTiming().iterations)).map(a=>a.finished))
    })
    assert.deepEqual([...seen].sort(),[...shipped].sort())
    const captures=[], states=[]
    for (const theme of themes) {
      await page.evaluate(({name,preset,capture})=>{
        window.choose(preset)
        const box=document.querySelector('#proofThumb')
        if (box.lastChild.nodeType===3) box.lastChild.remove()
        box.append(name+'  ·  '+capture+' px   /   48 px thumbnail')
      },theme)
      for (const width of widths) {
        await page.setViewportSize({width,height:780})
        const check = await page.evaluate(async ()=>{
          // A resize can (re)center the bottom sheet on the next animation frame.
          await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
          await Promise.allSettled(document.getAnimations().filter(a=>Number.isFinite(
            a.effect?.getTiming().iterations)).map(a=>a.finished))
          const frame=document.querySelector('.exercise-guide-images')
          const strip=document.querySelector('#proofThumb')
          const sheet=frame.closest('.sheet-body')
          const rect=n=>n.getBoundingClientRect()
          const within=(a,b)=>a.left>=b.left-1 && a.right<=b.right+1 && a.top>=b.top-1 && a.bottom<=b.bottom+1
          const canvases=[...document.querySelectorAll('.exercise-guide-photo canvas, #proofThumb canvas')]
          return {
            width:innerWidth, light:document.documentElement.dataset.theme==='light',
            glass:document.documentElement.hasAttribute('data-glass-surfaces'),
            urls:canvases.map(c=>new URL(c.previousElementSibling.src).pathname.slice(1)),
            native:canvases.map(c=>c.previousElementSibling.naturalWidth),
            sizes:canvases.map(c=>[rect(c).width,rect(c).height]),
            contained:canvases.every(c=>within(rect(c),rect(c.parentElement)) &&
              within(rect(c),rect(sheet)) && rect(c).left>=0 && rect(c).right<=innerWidth &&
              rect(c).top>=0 && rect(c).bottom<=innerHeight),
            overflow:sheet.scrollWidth>sheet.clientWidth+1,
            clip:{x:0,y:Math.floor(rect(frame).top),width:innerWidth,
              height:Math.ceil(rect(strip).bottom)-Math.floor(rect(frame).top)}
          }
        })
        assert.equal(check.width,width)
        assert.equal(check.light,theme.name!=='Dark')
        assert.equal(check.glass,theme.name==='Glass')
        assert.deepEqual(check.urls,shipped)
        assert.deepEqual(check.native,[480,480,160])
        assert.deepEqual(check.sizes[0],check.sizes[1])
        assert.deepEqual(check.sizes[2],[48,48])
        assert.ok(check.contained && !check.overflow && check.sizes[0].every(d=>d>=96),JSON.stringify(check))
        states.push({width,theme:theme.name,pose:check.sizes[0],thumb:48,contained:check.contained,overflow:check.overflow})
        if (width===theme.capture) captures.push(await page.screenshot({clip:check.clip,scale:'css',animations:'disabled'}))
      }
    }
    assert.deepEqual(errors,[])
    return {id,name:ref.name,shipped,sha256:record.files.map(f=>f.sha256),states,captures}
  } finally {await page.close()}
}

async function sheet(items,path) {
  const tiles=[], width=320+375+430+32
  let top=0
  for (const {name,captures} of items) {
    const title=name.replaceAll('&','&amp;').replaceAll('<','&lt;')
    tiles.push({left:0,top,input:Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="36">
      <rect width="100%" height="100%" fill="#133b3b"/><text x="12" y="24" fill="#ffffff" font-family="Arial"
      font-weight="bold" font-size="16">${title}</text></svg>`)})
    const meta=await Promise.all(captures.map(b=>sharp(b).metadata()))
    const max=Math.max(...meta.map(m=>m.height))
    let left=8
    for (const [i,input] of captures.entries()) {
      tiles.push({input,top:top+44+max-meta[i].height,left})
      left+=meta[i].width+8
    }
    top+=max+52
  }
  await sharp({create:{width,height:top,channels:3,background:'#e7efef'}}).composite(tiles).png().toFile(path)
}

const families=process.argv.slice(2)
assert.ok(families.length,'Pass one or more agent3- family names')
const batches=await preflight(families)
const channel=process.env.CHROME_CHANNEL || (existsSync(chromium.executablePath()) ? undefined : 'chrome')
const browser=await chromium.launch({channel,headless:true})
try {
  for (const {family,entries} of batches) {
    const dir='comparisons/library/'+family+'/'
    const index=await json(dir+'index.json')
    assert.equal(index.family,family)
    assert.deepEqual(index.records.map(r=>r.id),entries.map(e=>e.id),'Rebuild the family for these entries')
    const report={family,assignmentHash,browser:browser.version(),deviceScaleFactor:2,height:780,widths,themes,
      method:'Isolated local exercise guide. The proof strip below the unchanged pose pair uses the app list thumbnail cutout at 48 CSS pixels. One capture per theme per record.',
      records:[],errors:[],sheets:[]}
    let group=[]
    for (const [i,record] of index.records.entries()) {
      try {
        const {captures,...row}=await inspect(browser,family,record)
        group.push({...row,captures})
        report.records.push(row)
      } catch (e) {
        report.errors.push({id:record.id,reason:e.message})
        console.error(family,record.id,e.message)
        process.exitCode=1
      }
      if (group.length && (group.length===6 || i===index.records.length-1)) {
        const name='phones-'+String(report.sheets.length+1).padStart(2,'0')+'.png'
        await sheet(group,file(dir+name))
        report.sheets.push(name)
        group=[]
      }
    }
    await writeFile(file(dir+'phone.json'),JSON.stringify(report,null,2)+'\n')
    console.log(family,report.records.length*18,'verified phone states,',report.errors.length,'errors')
  }
} finally {await browser.close()}
