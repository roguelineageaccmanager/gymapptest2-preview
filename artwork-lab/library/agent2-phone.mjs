// In-memory fixture. Read-only static resources from the handoff worktree.
import assert from 'node:assert/strict'
import {chromium} from 'playwright'
import fs from 'node:fs'
import {lab,rows,guard,hash} from './agent2-gate.mjs'
const out=lab+'comparisons/library/',origin='http://127.0.0.1:4293'
const args=process.argv.slice(2).filter(s=>!s.startsWith('--'))
const families=args.length?args:fs.readdirSync(out).filter(x=>x.startsWith('agent2-')&&fs.existsSync(out+x+'/index.json'))
const html=`<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width, initial-scale=1">
<link rel="stylesheet" href="/css/app.css"><link rel="stylesheet" href="/css/exercise-guide.css">
<style>*{transition:none!important;animation:none!important}main{padding:10px 14px;background:var(--surface);color:var(--text);width:100%}header{display:flex;align-items:center;gap:12px;font-size:15px;font-weight:650}header span{flex:none;width:48px;height:48px}header span{position:relative}section{border-bottom:1px solid var(--form-edge);padding:4px 0 8px}article{display:flex;justify-content:center;gap:12px}article span{width:96px}</style>
<link rel="stylesheet" href="/artwork-lab/review/phone.css"></head><body><main class="exercise-guide-sheet"></main>
<script type="module">
import {wireGuideArt} from '/js/ui/exercise-guide.js'
import {THEME_SETS} from '/js/domain/appearance.js'
import {applyTheme} from '/js/ui/theme.js'
window.draw=async ({records,theme})=>{
 let config=THEME_SETS.find(p=>p.id===(theme==='custom'?'graphite':theme)).appearance
 applyTheme(theme==='custom'?{...config,theme:{base:'dark',preset:'custom',color:'#62e4b7'},surfaceColor:'#0c2d34',backgroundColor:'#071b21',buttonColor:'#164044',textColor:'#e1fff5',selectedColor:'#62e4b7',borderColor:'#62e4b7'}:config)
 let root=document.querySelector('main')
 let image=f=>'<img '+(f.px===160?'class="exercise-guide-thumb" ':f.px===288?'data-setup-art ':'')+'data-guide-source src="/artwork-lab/'+f.asset+'" alt="">'
 root.innerHTML=records.map(r=>'<section><header><span>'+image(r.files[2])+'</span>'+r.name+'</header><div class="exercise-guide-images">'+r.files.slice(0,2).map((f,i)=>'<button class="btn exercise-guide-photo">'+image(f)+'<span class="exercise-guide-caption">'+(i?'Finish':'Start')+'</span></button>').join('')+'</div>'+(r.files[3]?'<article><span>'+image(r.files[3])+'</span></article>':'')+'</section>').join('')
 if(records.length===2&&records.every(r=>r.position)){
   root.classList.add('exercise-setup-sheet')
   root.innerHTML='<header>T-Bar Row</header><div class="setup-attachment-grid">'+records.map((r,j)=>'<label class="setup-attachment"><input type="radio" name="setup-grip" '+(j?'':'checked')+'><span class="setup-art setup-hand-detail">'+image(r.files[3])+'</span><span>'+(j?'Wide':'Close')+'</span></label>').join('')+'</div>'
 }
 await Promise.all([...document.images].map(x=>x.decode()))
 await document.fonts.ready
 wireGuideArt(root)
 return [...document.images].every(x=>x.dataset.cutout==='ready'&&x.nextElementSibling?.tagName==='CANVAS')
}
</script></body></html>`
const browser=await chromium.launch({channel:fs.existsSync(chromium.executablePath())?undefined:'chrome',headless:true})
const page=await browser.newPage({deviceScaleFactor:2,isMobile:true,hasTouch:true,serviceWorkers:'block',reducedMotion:'reduce'})
const errors=[]
page.on('pageerror',err=>{errors.push(err.message);console.error(err.message)})
await page.route('**/*',route=>{
 const u=new URL(route.request().url()),p=u.pathname.slice(1)
 if(u.origin!==origin)return route.abort()
 if(p==='phone')return route.fulfill({contentType:'text/html',body:html})
 if(p!=='artwork-lab/review/phone.css'&&!/^(?:js|css|fonts|vendor|assets|artwork-lab\/exports\/library\/agent2-[a-z0-9-]+)\//.test(p))return route.abort()
 return route.fulfill({path:lab+'../'+p})
})
const widths=[320,360,375,390,412,430],themes={light:'ultra-white',dark:'graphite',glass:'ultra-white-glass',custom:'custom'}
try{
 await page.goto(origin+'/phone')
 for(const family of families){
   const dir=out+family+'/',index=fs.readFileSync(dir+'index.json')
   if(process.argv.includes('--resume')&&fs.existsSync(dir+'phone.json')&&JSON.parse(fs.readFileSync(dir+'phone.json')).indexSha256===hash(index))continue
   const records=JSON.parse(index).records.map(r=>({...r,name:rows.find(x=>x.id===r.id).name+(r.position?' · '+r.position:'')}))
   guard(records)
   const tests=[]
   for(const [palette,theme] of Object.entries(themes)){
     assert(await page.evaluate(data=>window.draw(data),{records,theme}))
     for(const width of widths){
       await page.setViewportSize({width,height:820})
       const result=await page.evaluate(()=>{
         const canvases=[...document.querySelectorAll('canvas')]
         const boxes=canvases.map(c=>c.getBoundingClientRect())
         return {width:innerWidth,overflow:document.documentElement.scrollWidth-innerWidth,canvases:boxes.length,
          bad:boxes.filter(b=>b.left<-.5||b.right>innerWidth+.5||Math.min(b.height,b.width)<46).length}
       })
       assert.equal(result.overflow,0);assert.equal(result.bad,0);assert.equal(result.canvases,records.flatMap(r=>r.files).length)
       tests.push({palette,...result})
       if(width===({light:320,dark:390,glass:430,custom:375})[palette]){
        await page.screenshot({path:dir+'phone-'+palette+'.png',scale:'css',animations:'disabled'})
       }
     }
   }
   assert.deepEqual(errors,[])
   fs.writeFileSync(dir+'phone.json',JSON.stringify({family,indexSha256:hash(index),records:records.length,tests},null,2)+'\n')
   console.log(family,tests.length*records.length,'theme × width × record checks')
 }
 if(families.some(f=>f.startsWith('agent2-tbar'))){
   const records=guard(['close','wide'].map(v=>JSON.parse(fs.readFileSync(out+'agent2-tbar-'+v+'/index.json')).records[0]))
   const stats=[]
   for(const [palette,theme] of Object.entries(themes)){
    assert(await page.evaluate(data=>window.draw(data),{records,theme}))
    for(const width of widths){
     await page.setViewportSize({width,height:820})
     for(const mode of ['stock','whole']){
       const crops=await page.evaluate(mode=>{
         document.documentElement.dataset.labGrip=mode
         return Array.from(document.querySelectorAll('canvas'),c=>{
           const rect=c.getBoundingClientRect(),host=c.parentElement.getBoundingClientRect()
           const data=c.getContext('2d').getImageData(0,0,c.width,c.height).data
           let lost=0,ink=0
           for(let i=3;i<data.length;i+=4)if(data[i]>64){
              ink++
              const y=rect.top+(Math.floor((i-3)/4/c.width)+.5)*rect.height/c.height
              if(y<host.top||y>host.bottom)lost++
           }
           return {width:host.width,height:host.height,ink,lost}
         })
       },mode)
       assert.equal(crops.length,2)
       if(mode==='whole')assert(crops.every(c=>c.lost===0&&c.width>45))
       if(width===320||width===430)await page.locator('main').screenshot({path:out+'agent2-tbar/grips-'+width+'-'+palette+'-'+mode+'.png',scale:'css'})
       stats.push({palette,width,mode,crops})
     }
    }
   }
   assert.deepEqual(errors,[])
   fs.writeFileSync(out+'agent2-tbar/grips.json',JSON.stringify(stats,null,2))
   console.log('Selector layouts',stats.length,'stock layouts with crop',stats.filter(s=>s.mode==='stock'&&s.crops.some(c=>c.lost)).length)
 }
}finally{await browser.close()}
