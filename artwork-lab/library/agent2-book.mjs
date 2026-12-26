// Standalone proof book. No shared app or picker files are written.
import fs from 'node:fs'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import {lab,guard,key,hash} from './agent2-gate.mjs'
const dir=lab+'comparisons/library/agent2-handoff/'
const {records}=JSON.parse(fs.readFileSync(dir+'manifest.json'))
guard(records)
const esc=x=>String(x).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('"','&quot;')
const href=f=>'../../../'+f.path.replace(/^artwork-lab\//,'')
const link=(f,alt,lazy=true)=>`<a href="${href(f)}" target="_blank" rel="noopener"><img src="${href(f)}" width="${f.px}" height="${f.px}" ${lazy?'loading="lazy"':''} alt="${esc(alt)}"></a>`
const pilot=['overhead press','chest supported row','single leg dumbbell rdl']
const rank=r=>pilot.includes(r.id)?pilot.indexOf(r.id):3
records.sort((a,b)=>rank(a)-rank(b)||a.name.localeCompare(b.name)||(a.position||'').localeCompare(b.position||''))
const groups=[...new Set(records.map(r=>r.equipment))].sort()
function card(r,i){
 const f=r.files, name=r.name+(r.position?' · '+r.position+' grip':''), family='../'+r.family+'/'
 const tag=r.family==='agent2-pilot'?'Pilot':r.equipment
 return `<article data-search="${esc([r.id,name,r.family,r.equipment].join(' ').toLowerCase())}" data-group="${esc(r.equipment)}" data-note="${!!r.review.notes.length}">
 <header>${link(f.thumb,name+' thumbnail',i>=4)}<div><small>${esc(tag)}</small><h2>${esc(name)}</h2></div></header>
 <div class="poses">${['start','finish'].map(k=>`<figure>${link(f[k],name+' '+k,i>=4)}<figcaption>${k}</figcaption></figure>`).join('')}</div>
 ${f.grip?`<aside>${link(f.grip,name+' grip detail')}<span>Grip detail<br>288 × 288</span></aside>`:''}
 ${r.review.notes.length?`<p>${esc(r.review.notes.join(' '))}</p>`:''}
 <footer>${[['sheet','Family sheet'],['thumbs','48 px'],['phone-light','Light'],['phone-dark','Dark'],['phone-glass','Glass'],['phone-custom','Custom']].map(([file,label])=>`<a href="${family+file}.png" target="_blank" rel="noopener">${label}</a>`).join('')}</footer></article>`
}
const html=`<!doctype html>
<html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Free weights · Agent 2 art review</title>
<style>
:root{color-scheme:light;--bg:#edf2f0;--paper:#fff;--ink:#112f2c;--sub:#49615d;--stage:#e5efeb;--line:#cbdad6;--accent:#036756}
@media(prefers-color-scheme:dark){:root{color-scheme:dark;--bg:#0e1c1c;--paper:#182b2a;--ink:#f2faf7;--sub:#b0c9c4;--stage:#354745;--line:#38534e;--accent:#74e3c2}}
*{box-sizing:border-box}body{margin:auto;max-width:1512px;padding:clamp(12px,3vw,48px);background:var(--bg);color:var(--ink);font:15px/1.45 system-ui,sans-serif}
h1,h2,p,figure{margin:0}h1{font-size:clamp(36px,5vw,62px);letter-spacing:-.05em;line-height:1.15;margin:6px 0 10px}
h2{font-size:clamp(16px,1.55vw,21px);line-height:1.2;letter-spacing:-.025em}small,figcaption{text-transform:uppercase;letter-spacing:.11em;font-size:11px;font-weight:700;color:var(--accent)}
a{color:var(--accent);text-underline-offset:3px}nav,section,footer,aside,header{display:flex;align-items:center;gap:12px}
section,nav,footer{flex-wrap:wrap}nav{margin:12px 0 18px;font-size:14px}section{padding:10px 0;background:var(--bg);margin-bottom:10px}
input,select{font:inherit;color:var(--ink);border:1px solid var(--line);background:var(--paper);padding:10px;border-radius:8px;max-width:100%}input[type=search]{flex:1;min-width:180px}input[type=checkbox]{accent-color:var(--accent)}
output{font-variant-numeric:tabular-nums;color:var(--sub);font-weight:600}main{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,480px),1fr));gap:20px;align-items:start}
article{border:1px solid var(--line);background:var(--paper);border-radius:16px;overflow:hidden;padding:clamp(10px,1.5vw,20px)}
header{min-height:58px;margin-bottom:12px}header a{flex:none;width:48px}img{display:block;width:100%;height:auto;object-fit:contain}
.poses{display:grid;grid-template-columns:1fr 1fr;gap:4px}figure{text-align:center;background:var(--stage);padding:5px 0 10px}figure:first-child{border-radius:10px 0 0 10px}figure:last-child{border-radius:0 10px 10px 0}
figcaption{color:var(--sub);margin-top:5px}p,aside{color:var(--sub)}article p,aside{font-size:14px;margin-top:12px}
aside a{width:96px}footer{margin-top:14px;font-size:13px;gap:7px 14px}footer a:first-child{font-weight:650}summary{cursor:pointer}
@media(min-width:900px){section{position:sticky;top:0;z-index:1}}
</style>
<small>Gym Tracker &nbsp; / &nbsp; Agent 2 &nbsp; / &nbsp; Candidate artwork</small><h1>Free weights</h1>
<p>214 exercises · 216 setups · 30 families. Open either pose at 480 px. The small preview shows the thumbnail at 48 px.</p>
<nav><a href="sampler.png">Sampler</a><a href="PROJECT_MEMORY.md">Review notes</a><a href="manifest.json">Manifest</a><a href="tests.json">Test results</a></nav>
<section><input type="search" aria-label="Find an exercise" placeholder="Find an exercise or family"><select aria-label="Filter by equipment"><option value="">All equipment</option>${groups.map(g=>`<option value="${esc(g)}">${esc(g[0].toUpperCase()+g.slice(1))}</option>`).join('')}</select>
<label><input type="checkbox"> With notes</label><output aria-live="polite">216 setups</output></section>
<main>${records.map(card).join('\n')}</main>
<script>
const [search,notes]=document.querySelectorAll('input'),group=document.querySelector('select'),cards=[...document.querySelectorAll('article')]
function filter(){let count=0;const words=search.value.toLowerCase().trim().split(/\s+/)
for(const card of cards){const d=card.dataset;card.hidden=!words.every(w=>d.search.includes(w))||(group.value&&d.group!==group.value)||(notes.checked&&d.note!=='true');if(!card.hidden) count++}
document.querySelector('output').textContent=count+(count===1?' setup':' setups')}
document.querySelector('section').oninput=filter;filter()
</script></html>`
const path=dir+'review.html'
fs.writeFileSync(path,html)
const browser=await chromium.launch({channel:fs.existsSync(chromium.executablePath())?undefined:'chrome',headless:true})
try {
 const page=await browser.newPage()
 await page.goto(pathToFileURL(path).href)
 const decoded=await page.evaluate(async()=>{
  const images=[...document.images]
  for(let i=0;i<images.length;i+=30)await Promise.all(images.slice(i,i+30).map(async im=>{im.loading='eager';await im.decode();if(im.naturalWidth!==Number(im.getAttribute('width'))) throw Error(im.src)}))
  return new Set(images.map(im=>im.src)).size
 })
 assert.equal(decoded,650)
 assert.equal(await page.locator('article').count(),216)
 const widths=[320,430,1366]
 for(const width of widths){
  await page.setViewportSize({width,height:840})
  assert.equal(await page.evaluate(()=>document.body.scrollWidth<=innerWidth&&[...document.querySelectorAll('article')].every(a=>a.scrollWidth<=a.clientWidth+1)),true)
 }
 await page.locator('input[type=search]').fill('t-bar row')
 assert.equal(await page.locator('article:visible').count(),3)
 await page.locator('input[type=checkbox]').check()
 assert.equal(await page.locator('article:visible').count(),2)
 await page.locator('input[type=search]').fill('')
 await page.locator('input[type=checkbox]').uncheck()
 await page.locator('select').selectOption({index:1})
 assert.equal(await page.locator('article:visible').count(),records.filter(r=>r.equipment===groups[0]).length)
 const result={sha256:hash(html),decoded,records:new Set(records.map(key)).size,widths,filters:true}
 fs.writeFileSync(dir+'review-tests.json',JSON.stringify(result,null,2)+'\n')
 console.log(result)
}finally{await browser.close()}
