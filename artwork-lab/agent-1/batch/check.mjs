import {chromium} from 'playwright'
import {writeFileSync as write,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {dir,json,sha} from './jobs.mjs'
import assert from 'node:assert/strict'
const report=json('coverage.json')
const errors=[],checks=[],tested=[],proof=[]
const browser=await chromium.launch({channel:'chrome',headless:true})
const short=process.argv.includes('--fast')
mkdirSync(dir('proof'),{recursive:true})
try {
 const page=await browser.newPage({offline:true,viewport:{width:996,height:800},deviceScaleFactor:1})
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())})
 await page.goto(pathToFileURL(dir('index.html')).href,{timeout:60000})
 await page.waitForFunction(()=>document.documentElement.dataset.ready==='true',null,{timeout:9000})
 const selection=await page.evaluate(()=>[...new Set(data.list.map(e=>e.model))])
 assert.equal(selection.length,report.art.length)
 const load=async m=>page.evaluate(async k=>{
  const s=data.list.find(o=>o.model===k)
  await select(s.id,s.model)
  return document.querySelectorAll('canvas').length===Object.keys(data.files[k]).length&&current.model===k&&root.scrollWidth<=innerWidth
 },m)
 const capture=async (name,full=false)=>{
  const path='proof/'+name+'.png'
  if(full)await page.screenshot({path:dir(path),fullPage:true})
  else await page.locator('article').screenshot({path:dir(path)})
  proof.push({path,sha256:sha(path)})
 }
 await page.evaluate(()=>root.classList.add('proof'))
 const featured=['ilrow/closeNeutral','mnfc/chest','panatta/neutral','legstances/feetStandard','mg85/standard','mg75/feetStandard','smith/smith-machine-squat','mg65/bilateral','mnhcboth/bilateral','mnnc/neutral','treadmill/jog','skillrow/row','axiom/neutral']
 featured.push('bilateral/mg25Base','bilateral/mg30Base','pure/MG35Neutral','pure/MG05','hipdrive/MG87','extra/mg20','legstances/single')
 for(const family of ['tbar','rear','laterals','armcurl','core','dips','pullover','viking','landmine','ghd','chinbar','atlas','cycling','chair','glute','upper','selector','harness','strongman','wide']){
  const pick=selection.find(v=>v.startsWith(family+'/'))
  if(pick)featured.push(pick)
 }
 for(const name of featured)if(selection.includes(name)){
  assert(await load(name),name)
  await capture(name.replaceAll('/','-'))
 }
 await page.evaluate(()=>root.classList.remove('proof'))
 const controls=[['light',false,false],['graphite',false,false],['glass',false,false],['glass',true,false],['glass',true,true],['glass',false,true]]
 const widths=[320,375,390,430]
 for(const [i,width] of widths.entries()){
  await page.setViewportSize({width,height:851})
  for(const [j,[theme,clear,outlines]] of controls.entries()){
   const name=selection[(i*13+j*23)%selection.length]
   await page.evaluate(async ([theme,clear,outlines])=>{
    await document.querySelector('[data-theme='+theme+']').onclick()
    for(const [id,value] of [['clear',clear],['outlines',outlines]])if(by(id).checked!==value)by(id).click()
   },[theme,clear,outlines])
   assert(await load(name),name+' '+width)
   const result=await page.evaluate(()=>{
    const canvases=query('canvas'),thumb=document.querySelector('.thumb-art canvas')
    return {width:thumb.getBoundingClientRect().width,images:canvases.length,overflow:root.scrollWidth>innerWidth||canvases.some(c=>{const box=c.getBoundingClientRect();return box.left<0||box.right>innerWidth||!box.width})}
   })
   assert.equal(result.width,40);assert(!result.overflow)
   checks.push({width,theme,clear,outlines,name,...{result}})
   if(j===i||i===3&&j===4)await capture('phone-'+width+'-'+theme+(outlines?'-outline':''),true)
  }
  if(width===320&&!short){
   for(const name of selection){
    assert(await load(name),name+' at 320px')
    tested.push(name)
   }
  }
 }
 await page.locator('#next').click()
 await page.waitForFunction(()=>root.dataset.ready==='true')
 await page.locator('#back').click()
 await page.waitForFunction(()=>root.dataset.ready==='true')
 assert.deepEqual(errors,[])
} finally{await browser.close()}
write(dir('checks.json'),JSON.stringify({browser:'Offline Chrome, local study viewer using Preview cutout',catalog:sha('index.html'),tested,checks,proof,errors},null,2))
console.log('Verified',checks.length,'combinations',tested.length,'individual studies',proof.length,'proofs')
