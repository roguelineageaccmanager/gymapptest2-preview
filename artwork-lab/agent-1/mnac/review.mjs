import {readFileSync as read, writeFileSync as write} from 'node:fs'
import {resolve,relative} from 'node:path'
import {fileURLToPath,pathToFileURL} from 'node:url'
import {createHash} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const root=import.meta.dirname, out=file=>resolve(root,file)
const app=resolve(process.argv[2])
const sha=v=>createHash('sha256').update(v).digest('hex')
const fileHash=p=>sha(read(out(p)))
const head=execFileSync('git',['rev-parse','HEAD'],{cwd:app,encoding:'utf8'}).trim()
const guide=read(resolve(app,'js/ui/exercise-guide.js'),'utf8')
const cutout=guide.slice(guide.indexOf('function cutout(img)'),guide.indexOf('export function wireGuideArt(root)'))
assert(cutout.startsWith('function cutout(img)')&&cutout.length<9000)
const {getGuideMedia}=await import(pathToFileURL(resolve(app,'js/domain/guide-media.js')))
const record=JSON.parse(read(out('render.json')))
const files={}
const img=file=>'data:image/webp;base64,'+read(file).toString('base64')
const originals=[]
for(const [prefix,key] of [['old',undefined],['std','feetStandard']]){
 const m=getGuideMedia('exercise','leg press',undefined,key)
 const bundle={}
 for(const [role,url] of Object.entries({Thumb:m.thumbnail,Start:m.images[0],Finish:m.images[1],Detail:m.closeup})){
  if(!url)continue
  const path=fileURLToPath(url)
  bundle[role]={file:relative(app,path).replaceAll('\\','/'),sha256:sha(read(path))}
  if(role!=='Thumb')files[prefix+role]=img(path)
 }
 originals.push({id:{...record.id,position:key||''},status:'Reference only',files:bundle})
}
for(const [key,asset] of Object.entries(record.assets)) files[key]=img(out(asset.file))
for(let i=1;i<24;i++)files['step'+i]=img(out(record.motion[i].file))
const html=read(out('review.html'),'utf8').replace('/*DATA*/',()=>JSON.stringify(files)).replace('/*CUTOUT*/',()=>cutout)
write(out('index.html'),html)
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[],checks=[],contacts=[]
try{
 const page=await browser.newPage({viewport:{width:920,height:730},deviceScaleFactor:1,offline:true})
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())})
 const ready=async()=>page.waitForFunction(()=>document.documentElement.dataset.ready==='true',null,{timeout:4500})
 await page.goto(pathToFileURL(out('index.html')).href)
 await ready()
 await page.evaluate(()=>document.documentElement.classList.add('proof'))
 await page.locator('article').screenshot({path:out('leg-press.png')})
 await page.evaluate(()=>document.documentElement.classList.remove('proof'))
 const metrics=()=>page.evaluate(()=>{
  const canvases=[...document.querySelectorAll('canvas')]
  const thumbs=document.querySelector('.thumb-art canvas')
  const problems=[]
  const width=innerWidth
  if(document.documentElement.scrollWidth>width)problems.push('overflow')
  if(document.querySelectorAll('img').length!==canvases.length)problems.push('missing cutout')
  if(thumbs.getBoundingClientRect().width!==40)problems.push('thumbnail')
  for(const canvas of canvases){
   const {width:w,height:h}=canvas
   const pixels=canvas.getContext('2d').getImageData(0,0,w,h).data
   let ink=0,edge=0
   for(let i=0;i<w*h;i++)if(pixels[i*4+3]>35){
    ink++
    if(i%w===0||i%w===w-1||i<w||i>=(h-1)*w)edge++
   }
   if(ink<w*h*.03)problems.push('empty '+canvas.parentElement.dataset.file)
   if(edge)problems.push('edge '+canvas.parentElement.dataset.file)
   const rect=canvas.getBoundingClientRect()
   if(rect.width>0&&(rect.left<0||rect.right>innerWidth))problems.push('crop')
  }
  return {width,problems,frames:canvases.length}
 })
 const modes=[['graphite',false,false],['light',false,false],['glass',false,false],['glass',true,false],['glass',true,true],['glass',false,true]]
 for(const width of [320,375,390,430]){
  await page.setViewportSize({width,height:800})
  for(const [theme,clear,outlines] of modes){
   await page.locator('[data-theme='+theme+']').click()
   await ready()
   await page.locator('#clear').setChecked(clear)
   await page.locator('#outlines').setChecked(outlines)
   const audit=await metrics()
   const file='phones/'+width+'-'+theme+(clear?'-clear':'')+(outlines?'-outline':'')+'.png'
   assert.deepEqual(audit.problems,[],file)
   const buf=await page.screenshot({path:out(file),fullPage:true})
   checks.push({file,sha256:sha(buf),theme,clear,outlines,...audit})
   if(width===320&&theme==='light'||width===375&&theme==='graphite'||width===390&&theme==='glass'&&clear&&!outlines||width===430&&theme==='glass'&&clear&&outlines){
    contacts.push({width,buf})
   }
  }
  await page.locator('#standard summary').click()
  assert.deepEqual((await metrics()).problems,[])
  await page.locator('#standard summary').click()
 }
 await page.locator('#move').click()
 await ready()
 assert.deepEqual((await metrics()).problems,[])
 await page.locator('#travel').press('End')
 assert.equal(await page.locator('output').innerText(),'100%')
 await page.locator('#play').click()
 await page.waitForFunction(()=>Number(document.querySelector('#travel').value)<18)
 await page.locator('#play').click()
 await page.locator('#travel').press('Home')
 assert.equal(await page.locator('output').innerText(),'0%')
 await page.locator('[data-theme=graphite]').click()
 await ready()
 await page.locator('#play').click()
 await page.waitForFunction(()=>document.querySelector('#play').innerText==='Play',null,{timeout:7000})
 assert.equal(await page.locator('output').innerText(),'0%')
 await page.locator('#still').click()
 assert.deepEqual((await metrics()).problems,[])
 assert.deepEqual(errors,[])
} finally{await browser.close()}
let left=12
const composite=contacts.map(({width,buf})=>{
 const x=left;left+=width+12;return {input:buf,left:x,top:12}
})
await sharp({create:{width:left,height:824,channels:3,background:'#34404d'}}).composite(composite).png().toFile(out('phones.png'))
const manifest={...record,review:{previewRevision:head,cutoutSHA256:sha(cutout),originals,
 checks,scope:'Self-contained offline study using the Preview canvas cutout. Phone viewport checks in headless Chrome with simulated theme surfaces. No app installation.',
 motion:'25 separate renders. Scrub, Play, Pause, theme switch and full return passed.',
 proof:Object.fromEntries(['index.html','leg-press.png','phones.png','review.html','review.mjs'].map(p=>[p,fileHash(p)]))}}
write(out('manifest.json'),JSON.stringify(manifest,null,2))
console.log('Verified',checks.length,'phone combinations,',record.motion.length,'frames and both original tuples.')
