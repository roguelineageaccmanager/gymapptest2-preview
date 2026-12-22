/* global URL, console, document */
import {readFile, mkdir, writeFile} from 'node:fs/promises'
import {existsSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import assert from 'node:assert/strict'
import {chromium} from 'playwright'

// Local review packaging only. The gallery, builder and app stay unchanged.
const lab=path=>new URL('../'+path,import.meta.url)
const text=path=>readFile(lab(path),'utf8')
const [catalog,template,css,script]=await Promise.all([
 text('comparisons/library/catalog.json'),text('review/library.html'),
 text('review/library.css'),text('review/library.js')
])
const data=JSON.parse(catalog)
const files=new Map()
for(const [stem,meta] of Object.entries(data.art)){
 for(const [role,digest] of Object.entries(meta.hashes))files.set('../'+stem+'-'+role+'.webp',digest)
 meta.masters=false
}
for(const h of data.hardware)files.set('../'+h.asset,null)
// Embed existing artwork only for a setup with something new to compare.
for(const e of data.inventory)for(const s of e.setups)if(s.candidate)
 for(const path of s.shipped.slice(0,s.shipped.length===1?1:-1))files.set('../../'+path,null)
const assets={}
const paths=[...files.keys()]
for(let i=0;i<paths.length;i+=12){
 const group=paths.slice(i,i+12)
 await Promise.all(group.map(async path=>{
   assert.match(path,/^(?:\.\.\/exports\/|\.\.\/\.\.\/assets\/guide\/)[a-zA-Z0-9_/-]+\.webp$/)
   const buf=await readFile(lab('review/'+path))
   const digest=files.get(path)
   if(digest)assert.equal(createHash('sha256').update(buf).digest('hex'),digest,path)
   assets[path]='data:image/webp;base64,'+buf.toString('base64')
 }))
}
// Enable the gallery's original image control only for the embedded pairs.
const substitute=(s,a,b)=>{assert.ok(s.includes(a),'Missing template element '+a);return s.replace(a,()=>b)}
let js=substitute(script,"$('#old').hidden=portable||!meta||!s.shipped","$('#old').hidden=!meta||!s.shipped")
js=substitute(js,"if(!portable&&s.shipped&&(!meta||$('#before').checked))","if(meta&&s.shipped&&$('#before').checked)")
let page=substitute(template,'<link rel="stylesheet" href="library.css">','<style>'+css+'</style>')
page=substitute(page,'<script defer src="library.js"></script>','')
const embed=JSON.stringify(data).replaceAll('<','\\u003c')
page=substitute(page,'</body>','<script>window.artLibrary='+embed+';window.artImages='+JSON.stringify(assets)+'</script><script>'+js+'</script></body>')
await mkdir(lab('.cache/portable/'),{recursive:true})
const dest=lab('.cache/portable/Exercise-library.html')
await writeFile(dest,page)
const b=await chromium.launch({channel:existsSync(chromium.executablePath())?undefined:'chrome',headless:true})
try{
 const p=await b.newPage({viewport:{width:1250,height:840}})
 const errors=[]
 p.on('pageerror',e=>errors.push(String(e)))
 await p.route('http*/**',r=>{errors.push('network access');return r.abort()})
 await p.goto(dest.href)
 await p.locator('#art img').first().waitFor({timeout:15000})
 await p.locator('#before').check()
 const view=async()=>p.evaluate(()=>Promise.all([...document.querySelectorAll('#viewer img')].map(img=>img.decode())))
 for(const id of ['lat pulldown','linear leg press','single arm machine low row','pendulum squat','plate loaded pendulum squat','smith single leg split squat','smith machine hip raise','cable rear delt fly','treadmill run','plate loaded low row']){
   await p.locator('.row[data-id="'+id+'"]').click()
   await view()
   if(id!=='plate loaded low row')assert.ok(await p.locator('#oldart img').count()>0,id)
 }
 await p.locator('#hardware').click()
 assert.equal(await p.locator('#hardwaregrid img').count(),18)
 await p.evaluate(()=>Promise.all([...document.querySelectorAll('#hardwaregrid img')].map(img=>img.decode())))
 await p.locator('#return').click()
 await p.locator('#group').selectOption('queue')
 assert.equal(await p.locator('#oldart img').count(),0)
 await p.locator('#group').selectOption('drawn')
 await p.locator('#q').fill('cable rear delt fly')
 await p.locator('.row[data-id="cable rear delt fly"]').click()
 const choices=p.locator('#choices button')
 assert.equal(await choices.count(),4)
 for(let j=3;j>=0;j--){await choices.nth(j).click();await view()}
 await p.locator('#art button').last().click()
 const size=await p.locator('dialog img').evaluate(async el=>{await el.decode();return el.naturalWidth})
 assert.equal(size,480)
 assert.deepEqual(errors,[])
 console.log('Offline comparison, 18 attachments, reverse fly setups, originals, zoom and pending entries passed',paths.length,'images',fileURLToPath(dest))
}finally{await b.close()}
