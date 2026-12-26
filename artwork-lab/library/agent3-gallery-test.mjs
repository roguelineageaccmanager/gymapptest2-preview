import {chromium} from 'playwright'
import {existsSync,writeFileSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
const dir=new URL('../comparisons/library/agent3-essentials/',import.meta.url)
const records=JSON.parse(readFileSync(new URL('manifest.json',dir))).records
const br=await chromium.launch({channel:existsSync(chromium.executablePath())?undefined:'chrome',headless:true})
const errors=[],checks=[]
try {
 const p=await br.newPage({viewport:{width:1366,height:900}})
 p.on('pageerror',err=>errors.push(err.message))
 await p.goto(new URL('review.html',dir).href)
 await p.evaluate(async()=>{for(const r of data)for(const [j,url] of r.images.entries()){
  const pic=new Image()
  pic.src=url
  await pic.decode()
  if(pic.width!==(j===2?160:480)||pic.height!==pic.width)throw Error(r.name)
 }})
 for(const width of [1366,320,375,430]){
   await p.setViewportSize({width,height:width===1366?900:814})
   const check=await p.evaluate(async()=>{
    let overflow=false
    const names=[]
    for(let i=0;i<data.length;i++){
      show(i,false)
      await Promise.all([$('#start').decode(),$('#finish').decode()])
      overflow||=document.documentElement.scrollWidth>innerWidth
      names.push($('h2').textContent)
    }
    show(0)
    return {overflow,names}
   })
   assert.ok(!check.overflow,'overflow at '+width)
   assert.deepEqual(check.names,records.map(r=>r.name))
   checks.push({width,views:check.names.length,horizontalOverflow:check.overflow})
   if([1366,320].includes(width))await p.screenshot({path:fileURLToPath(new URL('gallery-'+width+'.png',dir)),fullPage:true})
 }
 await p.fill('#search','pull')
 assert.ok((await p.locator('nav button').count())>=3)
 await p.fill('#search','')
 await p.selectOption('#family','Core')
 assert.equal(await p.locator('nav button').count(),records.filter(r=>r.group==='Core').length)
 await p.click('#next')
 await p.click('#prev')
 await p.click('#finish')
 assert.ok(await p.isVisible('dialog'))
 await p.click('dialog img')
 for(const mode of ['dark','glass','grid','']){
  await p.selectOption('#bg',mode)
  assert.equal(await p.evaluate(()=>document.body.className),mode)
 }
 assert.deepEqual(errors,[])
 const out={browser:br.version(),images:3*records.length,checks,controls:['search','groups','previous and next','zoom','backgrounds'],errors}
 writeFileSync(new URL('gallery-test.json',dir),JSON.stringify(out,null,2))
 console.log(out)
} finally {await br.close()}
