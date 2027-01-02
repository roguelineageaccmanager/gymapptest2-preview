import {studies,dir} from './render.mjs'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {pathToFileURL} from 'node:url'
import {chromium} from 'playwright'
import assert from 'node:assert/strict'
const app=process.env.PREVIEW_ART_TREE||path.join(dir,'../../../../preview-art-2')
const read=file=>readFile(path.join(dir,file),'utf8')
const checks=JSON.parse(await read('phones/checks.json'))
const img=async file=>'data:image/'+(file.endsWith('.png')?'png':'webp')+';base64,'+(await readFile(file)).toString('base64')
const notes=JSON.parse(await read('visibility.json'))
const rows=[],phones=[]
for(const [i,[id,exercise,family,title]] of studies.entries()){
 const s=checks.sources[id],row={id,title,t:JSON.parse(await read("renders/"+id+"/scene.json")).detail.t,notes:notes[id]}
 for(const field of ['start','finish','thumb'])row['old'+field[0].toUpperCase()+field.slice(1)]=await img(path.join(app,s[field].request))
 for(const field of ['start','finish','contact','thumb'])row[field]=await img(path.join(dir,'renders',id,field==='thumb'?'40.png':field+'-master.webp'))
 rows.push(row)
}
for(const {width,palette,clear,outlines,plan,guide,guideKey} of checks.results)phones.push({width,palette,clear,outlines,id:guideKey,guide:await img(path.join(dir,'phones',guide.file))})
const html=(await read('review-template.html')).replace('DATA_HERE',()=>JSON.stringify(rows)).replace('PHONE_HERE',()=>JSON.stringify(phones))
const dest=path.join(dir,'approval')
await mkdir(dest,{recursive:true})
const pageFile=path.join(dest,'Free-weights.html')
await writeFile(pageFile,html)
const browser=await chromium.launch({channel:'chrome',headless:true})
try{
 const page=await browser.newPage({viewport:{width:1516,height:1580}})
 const errors=[]
 page.on('pageerror',e=>errors.push(e.message))
 page.setDefaultTimeout(7500)
 const settle=()=>page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].filter(el=>el.currentSrc).map(im=>im.decode()))})
 await page.goto(pathToFileURL(pageFile).href)
 await page.evaluate(()=>document.body.classList.add('static'))
 await settle()
 await page.setViewportSize({width:1430,height:1340})
 for(const {id,title} of rows){
   await page.evaluate(k=>location.hash=k,id)
   await page.locator('article h1').filter({hasText:title}).waitFor()
   await settle()
   assert.equal(await page.locator('#study').count(),1)
   assert.equal(await page.locator('#study .panel img').count(),3)
   assert.equal(await page.locator('#study .tile img').last().evaluate(i=>i.width),40)
   await page.locator('#study').screenshot({path:path.join(dest,id+'.png')})
 }
 await page.evaluate(()=>document.body.classList.remove('static'))
 for(const w of [320,375,390,430]){
   await page.setViewportSize({width:w,height:820})
   for(const {id,title} of rows){
    await page.locator('select').selectOption(id)
    await page.locator('article h1').filter({hasText:title}).waitFor()
    await settle()
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'width '+w)
    assert.equal(await page.locator('.shots figure').count(),2)
   }
   await page.locator('#next').click()
   await page.locator('article h1').filter({hasText:rows[0].title}).waitFor()
   await page.locator('.contact button').click()
   await page.locator('dialog').waitFor()
   await page.keyboard.press('Escape')
   await page.locator('#prev').click()
   await page.locator('article h1').filter({hasText:rows.at(-1).title}).waitFor()
 }
 assert.deepEqual(errors,[])
 console.log('Six individual approvals, 24 mobile layouts, navigation and detail zoom passed')
}finally{await browser.close()}
