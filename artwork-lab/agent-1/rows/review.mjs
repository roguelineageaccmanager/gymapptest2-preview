import {readFileSync as read, writeFileSync as write, mkdirSync} from 'node:fs'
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
const {loggingPositions}=await import(pathToFileURL(resolve(app,'js/domain/attachments.js')))
const stations=[
 {code:'mg25single',short:'Low Row',name:'Single-Arm Plate-Loaded Low Row',model:'Technogym Pure Strength MG25',
  link:'https://www.technogym.com/en-INT/product/pure-strength-low-row_MG25.html',names:{neutral:'Neutral',overhand:'Overhand'},
  note:'The upper lever lifts the plate. The free hand stays on the centre brace. Close and Wide remain separate from palm direction.'},
 {code:'mg30',short:'Row',name:'Single-Arm Plate-Loaded Row',model:'Technogym Pure Strength MG30',
  link:'https://www.technogym.com/en-INT/product/pure-strength-row_MG30.html',names:{neutral:'Neutral',overhand:'Overhand'},
  note:'The pivot sits below the grip. The inner rail and horizontal return give two hand positions. No extra handles have been added.'}
]
const ids=['single arm iso lateral row machine','single arm plate loaded row','single arm machine high row','single arm plate loaded low row','single arm machine low row']
const collisions=[]
for(const id of ids){
 const files=key=>{
  const m=getGuideMedia('exercise',id,undefined,key)
  return [m.thumbnail,...m.images].map(url=>{
   const path=fileURLToPath(url)
   return {file:relative(app,path).replaceAll('\\','/'),sha256:sha(read(path))}
  })
 }
 const base=files(undefined)
 const groups=Map.groupBy(loggingPositions(id).map(key=>({key,triplet:files(key)})),s=>JSON.stringify(s.triplet))
 for(const group of groups.values()){
  if(group.length<2)continue
  for(const {key,triplet} of group){
   collisions.push({exercise_id:id,attachment:'',position:key,triplet,sameAsBase:JSON.stringify(triplet)===JSON.stringify(base),status:'Unchanged. Exact setup art pending.'})
  }
 }
}
assert.equal(collisions.length,13)
const bundles=[]
const data=stations.map(s=>{
 const path='../'+s.code+'/'
 const manifest=JSON.parse(read(out(path+'manifest.json')))
 assert.equal(manifest.sceneHash,fileHash(path+'scene.mjs'))
 const id=s.name.toLowerCase().replaceAll('-',' ')
 assert(ids.includes(id))
 assert.deepEqual(manifest.camera.map(c=>[c.yaw,c.elevation]),[[65,32],[28,61]])
 const poses={}
 for(const [k,v] of Object.entries(manifest.variants)){
  const parts={}
  for(const [role,asset] of Object.entries(v)){
    assert.equal(fileHash(path+asset.file),asset.sha256)
    if(asset.master)assert.equal(fileHash(path+asset.master.file),asset.master.sha256)
    parts[role]='data:image/webp;base64,'+read(out(path+asset.file)).toString('base64')
  }
  poses[k]=parts
 }
 bundles.push({...s,exercise_id:id,status:'Machine study only. No app mapping or saved position assigned.',manifest:path+'manifest.json',sha256:fileHash(path+'manifest.json'),checks:manifest.checks})
 return {...s,poses}
})
const html=read(out('review.html'),'utf8').replace('/*DATA*/',()=>JSON.stringify(data)).replace('/*CUTOUT*/',()=>cutout)
write(out('index.html'),html)
mkdirSync(out('phones'),{recursive:true})
const browser=await chromium.launch({channel:'chrome',headless:true})
const errors=[],checks=[],contacts=[],images=[]
try{
 const page=await browser.newPage({viewport:{width:930,height:710},deviceScaleFactor:1,offline:true})
 page.on('pageerror',e=>{errors.push(e.message);console.error(e.message)})
 page.on('request',req=>{if(/^https?:/.test(req.url()))errors.push(req.url())})
 const ready=async()=>page.waitForFunction(()=>document.documentElement.dataset.ready==='true',null,{timeout:4500})
 await page.goto(pathToFileURL(out('index.html')).href)
 await ready()
 const show=async(code,grip)=>{
   await page.evaluate(([code,grip])=>{
    document.querySelector('[data-machine='+code+']').click()
    document.querySelector('[data-grip='+grip+']').click()
   },[code,grip])
   await ready()
 }
 await page.evaluate(()=>document.documentElement.classList.add('proof'))
 for(const s of stations)for(const grip of Object.keys(s.names)){
   await show(s.code,grip)
   const file=s.code+'-'+grip+'.png'
   await page.locator('article').screenshot({path:out(file)})
   images.push({file,sha256:fileHash(file)})
 }
 await page.evaluate(()=>document.documentElement.classList.remove('proof'))
 const metrics=()=>page.evaluate(()=>{
  const canvases=[...document.querySelectorAll('canvas')]
  const thumbs=document.querySelector('.thumb-art canvas')
  const problems=[]
  const width=innerWidth
  if(document.documentElement.scrollWidth>width)problems.push('overflow')
  if(canvases.length!==4)problems.push('missing cutout')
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
   if(rect.width<=0||rect.left<0||rect.right>innerWidth)problems.push('crop')
  }
  return {width,problems,frames:canvases.length}
 })
 const modes=[['graphite',false,false],['light',false,false],['glass',false,false],['glass',true,false],['glass',true,true],['glass',false,true]]
 for(const width of [320,375,390,430]){
  await page.setViewportSize({width,height:858})
  for(const [theme,clear,outlines] of modes){
    await page.evaluate(([theme,clear,outlines])=>{
      document.querySelector('[data-theme='+theme+']').click()
      for(const [k,checked] of [['clear',clear],['outlines',outlines]]){
       const el=document.getElementById(k)
       if(el.checked!==checked)el.click()
      }
    },[theme,clear,outlines])
    await ready()
    for(const s of stations)for(const grip of Object.keys(s.names)){
      await show(s.code,grip)
      const audit=await metrics()
      const key=s.code+'-'+grip
      const file='phones/'+width+'-'+theme+(clear?'-clear':'')+(outlines?'-outline':'')+'-'+key+'.png'
      assert.deepEqual(audit.problems,[],file)
      const rec={theme,clear,outlines,key,...audit}
      if((width===320&&theme==='light'||width===375&&theme==='graphite'||width===390&&theme==='glass'&&clear&&!outlines||width===430&&theme==='glass'&&clear&&outlines)){
        const buf=await page.screenshot({path:out(file),fullPage:true})
        const image={file,sha256:sha(buf)}
        images.push(image)
        Object.assign(rec,image)
      }
      checks.push(rec)
    }
  }
 }
 assert.deepEqual(errors,[])
} finally{await browser.close()}
const deps=['index.html','review.html','review.mjs','render.mjs','camera.mjs','wheel.mjs','../mg30/pose.mjs','../../character/articulated.mjs','../../renderer/ink.mjs','../../studies/build.mjs']
const report={status:'Private review only. No changes to bindings or application.',preview:head,
  artworkSource:'8af0de4587c4c40d8bf7eacecdf596fac1f793db',planning:'https://www.technogym.com/marketing-support/download/AB506ADD-F3F7-4902-BC77-83BA3423AAAA',
  assumptions:['The seat height, stops and athlete reach are illustrative.','The MG30 reference supplies two physical grips. No inference to four grip combinations.','The MG25 studies do not assign a hand angle to a saved width.','The nearer plate partly obscures the far arm in the chosen full view.'],
  cutoutSHA256:sha(cutout),files:Object.fromEntries(deps.map(p=>[p,fileHash(p)])),bundles,collisions,checks,images}
write(out('manifest.json'),JSON.stringify(report,null,2))
console.log('Verified',checks.length,'phone combinations,',images.length,'screenshots,',collisions.length,'collision keys.')
