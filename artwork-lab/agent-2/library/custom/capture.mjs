import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {dir,queue as jobs} from './draft.mjs'
import {mkdir} from 'node:fs/promises'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true})
const page=await browser.newPage({viewport:{width:1110,height:850},offline:true})
const errors=[]
page.on('pageerror',e=>errors.push(e.message))
page.on('requestfailed',r=>errors.push(r.url()))
const base=pathToFileURL(dir+'index.html').href
const ready=()=>page.evaluate(async()=>{await Promise.all([...document.querySelectorAll('main img')].map(img=>img.decode()));await document.fonts.ready})
const go=async i=>{
 await page.locator('#pick').selectOption({value:jobs[i].key})
 await ready()
 assert.equal(await page.locator('h1').textContent(),jobs[i].name)
 const stats=await page.evaluate(()=>{
   const rect=q=>document.querySelector(q).getBoundingClientRect()
   return [document.documentElement.scrollWidth-window.innerWidth,rect('#thumb img').width,rect('#stage figure:last-child').width,document.querySelectorAll('#stage figure').length,rect('#tiny').bottom-rect('#stage figure:last-child').bottom]
 })
 assert.equal(stats[0],0,jobs[i].id+' overflow')
 assert.equal(stats[1],40)
 assert.equal(stats[3],3)
 if(page.viewportSize().width<=660)assert(stats[4]<=1,'thumb position '+stats[4])
}
try{
 await mkdir(dir+'proofs',{recursive:true})
 await page.goto(base)
 assert.equal(await page.locator('#pick option').count(),123)
 for(let i=0;i<jobs.length;i++){
    await go(i)
    if([1,2,3,4,5,11,21,28,34,58,69,77,82,103,108,112,117,120,123].includes(i+1))await page.screenshot({path:dir+'proofs/'+jobs[i].key+'.png',fullPage:true})
 }
 for(const width of [320,375,390,430]){
   await page.setViewportSize({width,height:820})
   if(width===375||width===430)await page.click('#switch')
   for(const i of [0,1,2,3,4,5,7,10,12,33,38,57,68,76,100,107,111,116,119,122])await go(i)
   await go(0)
   if(width===320)await page.screenshot({path:dir+'proofs/mobile.png',fullPage:true})
   await page.locator('#next').click()
   await ready()
   assert.equal(await page.locator('h1').textContent(),jobs[1].name)
   await go(0)
   for(const q of ['#stage button','.phone']){
     await page.locator(q).first().click()
     await page.locator('dialog img').evaluate(i=>i.decode())
     await page.keyboard.press('Escape')
   }
 }
 for(const value of await page.locator('#filter option').evaluateAll(nodes=>nodes.map(n=>n.value))){
   await page.locator('#filter').selectOption(value)
   await ready()
   assert(await page.locator('#pick option').count()>0)
 }
 assert.deepEqual(errors,[])
 console.log('Offline gallery passed, 123 selections, 4 phone widths, 10 filters, image and phone dialogs.')
}finally{await browser.close()}
