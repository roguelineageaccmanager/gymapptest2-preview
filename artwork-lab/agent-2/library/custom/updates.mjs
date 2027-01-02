import {chromium} from 'playwright'
import {pathToFileURL} from 'node:url'
import {dir,queue} from './draft.mjs'
import assert from 'node:assert/strict'
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:1110,height:850},offline:true})
 await page.goto(pathToFileURL(dir+'index.html').href)
 for(const width of [1110,320,375,390,430]){
  await page.setViewportSize({width,height:850})
  for(const n of [31,53,113]){
    const j=queue[n-1]
    await page.selectOption('#pick',j.key)
    const result=await page.evaluate(async()=>{
       await Promise.all([...document.querySelectorAll('main img')].map(img=>img.decode()))
       return {shots:document.querySelectorAll('#stage figure').length,detail:document.querySelector('#stage figure:last-child figcaption').textContent,thumb:document.querySelector('#thumb img').clientWidth,overflow:document.documentElement.scrollWidth-innerWidth,notes:document.querySelector('#notes').innerText}
    })
    assert.equal(result.overflow,0)
    assert.equal(result.thumb,40)
    assert.equal(result.shots,3)
    if(n===31)assert(result.notes.includes('bare'))
    else assert(result.notes.includes('20 kg'))
    if(width===1110)await page.screenshot({path:dir+'proofs/'+j.key+'.png',fullPage:true})
  }
 }
 console.log('Rechecked Foot-SMR, Log Lift and Weighted Squat at desktop and four mobile sizes')
}finally{await browser.close()}
