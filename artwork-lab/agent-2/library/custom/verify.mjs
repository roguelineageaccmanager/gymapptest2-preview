import {dir,queue,full,close} from './draft.mjs'
import {digest,json,src,families,hash} from './render.mjs'
import {readFile,readdir,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import sharp from 'sharp'
import assert from 'node:assert/strict'
const app=process.env.PREVIEW_ART_TREE||path.join(dir,'../../../../../preview-art-2')
const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{cwd:app,windowsHide:true,encoding:'utf8'}).trim()
const prior=await json('../manifest.json'),phone=await json('phones/checks.json'),qa=await json('contacts.json'),originals=await json('originals.json')
const {base,assign,art}=prior
assert.equal(git('rev-parse','HEAD'),base)
assert.equal(git('status','--porcelain'),'')
assert.equal(phone.head,base)
assert.equal(phone.results.length,12)
const outputs=[],index=new Map()
async function include(file,expect){
 assert(!file.includes('..')&&!path.isAbsolute(file))
 if(!index.has(file)){
   const sha256=await digest(file)
   outputs.push({file,sha256});index.set(file,sha256)
 }
 if(expect)assert.equal(index.get(file),expect,file)
}
const rows=JSON.parse((await readFile(dir+'review-data.js','utf8')).trim().slice('window.exercises='.length,-1))
assert.deepEqual(rows.map(x=>x.exercise_id),prior.records.filter(x=>x.status==='Original').map(x=>x.exercise_id))
assert.equal(new Set(rows.map(x=>x.key)).size,123)
const current={},owner={},sources={}
for(const family of families){
 const mod=await import('./'+family+'.mjs')
 current[family]=await src(family)
 for(const n of mod.ids){
   assert(!owner[n]);owner[n]=family
 }
}
assert.equal(Object.keys(owner).length,123)
for(const f of ['../assignment.json','../manifest.json','../../manifest.json','../../next/manifest.json','../../next/weights.mjs','../../../character/articulated.mjs','../../../character/figure.mjs','../../../library/athlete.mjs','../../../renderer/geometry.mjs','../../../renderer/ink.mjs','../../../studies/build.mjs'])sources[f]=await digest(f)
let earlier=0
for(const root of ['../../','../../next/','../']){
 const m=await json(root+'manifest.json')
 for(let i=0;i<m.outputs.length;i+=24)await Promise.all(m.outputs.slice(i,i+24).map(async item=>{
    assert.equal(await digest(root+item.file),item.sha256,root+item.file);earlier++
 }))
}
console.log('Prior checksums',earlier)
const basis=['README.md','queue.json','originals.json','pose.mjs','draft.mjs','render.mjs','review.mjs','review-data.js','contacts.mjs','contacts.json','mobility-check/validate.mjs','implements-check/contact.mjs','index.html','gallery.js','capture.mjs','updates.mjs','verify.mjs','package.ps1','phones.cjs','phones/checks.json',...families.map(f=>f+'.mjs')]
for(const file of basis)await include(file)
for(const f of (await readdir(dir+'proofs')).sort())if(f.endsWith('.png'))await include('proofs/'+f)
const matrix=new Set(),variants=new Map(),plates={},records=[],poses=new Set()
for(const x of phone.results){
 assert(x.glass&&Object.keys(x.thumbs).length===6)
 matrix.add(x.width+'-'+x.palette)
 for(const name of ['plan','guide']){
  const s=x[name],p='phones/'+s.file
  assert.equal(s.overflow,0)
  await include(p,s.sha256)
  const {width,height}=await sharp(dir+p).metadata()
  assert.deepEqual([width,height],[x.width,x.height])
 }
}
for(const width of [320,375,390,430])for(const palette of ['graphite','ultra-white','midnight'])assert(matrix.has(width+'-'+palette))
assert.equal(Object.keys(phone.sources).length,6)
let checked=0,actors=0,images=0
sharp.cache(false);sharp.concurrency(1)
for(const row of rows){
 const {key,n,family}=row,job=queue[n-1],s=await json(row.scene),old=originals[n-1],root='renders/'+key+'/'
 assert.deepEqual([row.exercise_id,row.attachment,row.position,s.key,old.id,owner[n]],[job.id,'','',job.key,job.id,family])
 assert.deepEqual(s.source,current[family])
 assert.equal(row.frameType,job.paired?'setup and position':'start and finish')
 await include(row.scene)
 for(const [role,r] of Object.entries(old.roles))if(r){
   assert.equal(hash(await readFile(path.join(app,r.src))),r.sha256,r.src)
   await include(row.old[role],r.sha256)
 }
 const prev=prior.records.find(x=>x.exercise_id===job.id)
 assert.deepEqual(row.old,prev.old)
 for(const attr of ['yaw','elevation','roll']){
   assert.equal(s.full[attr],full[attr])
   assert.equal(s.detail[attr],close[attr])
 }
 assert([0,1].includes(s.thumb)&&[0,1].includes(s.detail.t))
 assert(s.detail.size>0&&s.full.size>0&&s.detail.center.every(Number.isFinite))
 assert.equal(row.detail,s.detail.label)
 assert.equal(row.thumb,s.thumb)
 assert.equal(row.notes[0],s.notes)
 if(variants.has(s.group))assert.deepEqual(variants.get(s.group),[s.full,s.fit])
 else variants.set(s.group,[s.full,s.fit])
 assert(s.fit.includes(n))
 for(const i of s.fit)assert.equal((await json(rows[i-1].scene)).group,s.group)
 const tests=qa.report[key]
 assert.equal(tests.length,family==='implements'?2:5)
 for(const sample of tests){
   checked++;actors+=sample.figures
   const frame=s.motion[Math.round(sample.t*4)]
   assert.equal(frame.reach.length,0)
   assert.equal(frame.figures,sample.figures)
   if(sample.plates)plates[key]=tests
 }
 const wanted={'start.webp':480,'finish.webp':480,'contact.webp':420,'thumb.webp':160,'40.png':40}
 assert.equal(Object.keys(s.files).length,5)
 assert.notEqual(s.files['start.webp'],s.files['finish.webp'])
 const pair=s.files['start.webp']+s.files['finish.webp']
 assert(!poses.has(pair),'Duplicate pair '+key)
 poses.add(pair)
 for(const [name,px] of Object.entries(wanted)){
   const f=root+name
   assert(s.files[name])
   await include(f,s.files[name])
   const im=sharp(dir+f),{width:w,height:h,hasAlpha}=await im.metadata()
   assert(w===px&&h===w&&hasAlpha,f)
   const alpha=await im.extractChannel('alpha').raw().toBuffer()
   let xmin=w,xmax=-1,ymin=w,ymax=-1,empty=0,count=0
   for(let i=0;i<alpha.length;i++){
     if(!alpha[i])empty++
     if(alpha[i]<12)continue
     const x=i%w,y=Math.floor(i/w)
     xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);count++
   }
   assert(empty>0&&count>w*w*.003,f)
   if(px!==40)assert.deepEqual([xmin,ymin,xmax,ymax],s.bounds[name.split('.')[0]])
   if(px!==40&&name!=='contact.webp')assert(xmin>0&&ymin>0&&xmax<w-1&&ymax<w-1,f+' clipped')
   images++
 }
 assert.equal(hash(await sharp(dir+root+'thumb.webp').resize(40).png().toBuffer()),s.files['40.png'])
 const src=phone.sources[key]
 if(src){
   assert.equal(src.exercise_id,s.id)
   assert.equal(row.phones.length,2)
   for(const role of ['thumb','start','finish']){
     assert.equal(src[role].sha256,s.files[role+'.webp'])
     assert.equal(src[role].originalSHA256,old.roles[role==='thumb'?'thumbnail':role].sha256)
   }
 }
 records.push({...row,review:'Private geometry study',framing:{full:s.full,detail:s.detail,thumb:s.thumb},files:Object.keys(s.files).map(f=>root+f)})
}
assert.deepEqual([checked,actors],[qa.count,qa.poses])
const coverage={studies:rows.length,customImages:images,previousImages:outputs.filter(r=>r.file.startsWith('old/')).length,samples:checked,people:actors,setupPairs:rows.filter(r=>r.frameType==='setup and position').length,guideFlags:rows.filter(r=>r.guideIssue).length,cameraNotes:rows.filter(r=>r.obscured).length,stepFree:rows.filter(r=>!r.stepCount).length,phoneCases:matrix.size,screenshots:matrix.size*2,priorFilesPreserved:earlier}
assert.deepEqual([coverage.studies,coverage.customImages,coverage.previousImages,coverage.setupPairs,coverage.guideFlags,coverage.cameraNotes,coverage.stepFree],[123,615,369,40,21,29,10])
assert.deepEqual(Object.keys(plates),['log-lift','weighted-squat'])
const data=JSON.stringify({status:'Private artwork review only. No app assets or bindings changed.',entry:'index.html',base,assign,art,coverage,plates,sources,records,outputs},null,2)+'\n'
if(process.argv.includes('--check'))assert(data===await readFile(dir+'manifest.json','utf8'),'Saved manifest changed')
else await writeFile(dir+'manifest.json',data)
console.log(coverage,outputs.length,'hashes')

