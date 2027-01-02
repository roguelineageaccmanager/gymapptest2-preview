import {createHash} from 'node:crypto'
import {readFile,writeFile} from 'node:fs/promises'
import path from 'node:path'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import {dir,json,jobs,full,close} from './models.mjs'

const base='3f979edb7c27f686df04e986e62803755a24ee84',assign='4f6288fedb779ab2cb9f4776ec422cba1616e0d2',art='8af0de4587c4c40d8bf7eacecdf596fac1f793db'
const app=process.env.PREVIEW_ART_TREE||path.join(dir,'../../../../preview-art-2')
const git=(...args)=>execFileSync('git',['--no-optional-locks',...args],{cwd:app,encoding:'utf8',windowsHide:true,maxBuffer:16000000}).trim()
const hash=bytes=>createHash('sha256').update(bytes).digest('hex')
const digest=async file=>hash(await readFile(file))
const byFile=new Map(),outputs=[]
async function include(file,expected){
 assert(!file.includes('..')&&!path.isAbsolute(file))
 if(!byFile.has(file)){
   const sum=await digest(dir+file)
   byFile.set(file,sum);outputs.push({file,sha256:sum})
 }
 if(expected)assert.equal(byFile.get(file),expected,file)
}
assert.equal(git('rev-parse','HEAD'),base)
assert.equal(git('status','--porcelain'),'')
assert.equal(git('show',assign+':art-team/agent-2.csv').split(/\r?\n/).filter(s=>s.includes('","KEEP","')).length,467)
let preserved=0
for(const root of ['../','../next/'])for(const x of json(root+'manifest.json').outputs){
 assert.equal(await digest(dir+root+x.file),x.sha256,root+x.file)
 preserved++
}
const originals=json('originals.json'),qa=json('geometry.json'),screen=json('screen.json'),phones=json('phones/checks.json')
const items=JSON.parse((await readFile(dir+'review-data.js','utf8')).trim().slice('window.exercises='.length,-1))
assert.equal(new Set(jobs.map(j=>j.key)).size,326)
assert.equal(items.length,326)
assert.equal(Object.keys(originals).length,326)
const sources={}
for(const src of ['../next/dbbench.mjs','../next/bar.mjs','../next/weights.mjs','../next/clearance.mjs','../../library/athlete.mjs','../../library/iron.mjs','../../library/hinge.mjs','../../library/curls.mjs','../../library/press.mjs','../../library/extensions.mjs','../../library/shoulders.mjs','../../library/squats.mjs','../../library/stride.mjs','../../renderer/ink.mjs','../../renderer/geometry.mjs','../../studies/build.mjs'])sources[src]=await digest(dir+src)
const lean=process.argv.includes('--frames')
if(!lean)for(const f of ['README.md','assignment.json','originals.mjs','originals.json','bars.mjs','presses.mjs','models.mjs','render.mjs','geometry.mjs','geometry.json','bench-work/check.mjs','screen.json','screen.mjs','review.mjs','gallery.js','index.html','review-data.js','capture.mjs','verify.mjs','phones.cjs','phones/checks.json','proofs/mobile.png','package.ps1'])await include(f)
sharp.concurrency(1);sharp.cache(false)
const frames={},groups=new Map()
let roles=0,drafts=0,studies=0
for(const j of jobs){
 const e=items[j.i],o=originals[j.id]
 assert.deepEqual([e.exercise_id,e.attachment,e.position,e.key],[j.id,'','',j.key])
 assert.equal(j.action,'REVIEW')
 for(const [role,p] of Object.entries(o.roles))if(p){
   assert.equal(j[role],p.src);assert.equal(p.sha256,await digest(path.join(app,p.src)))
   await include(e.old[role],p.sha256);roles++
 }
 if(!j.model){assert.equal(e.status,'Original');assert(!e.scene&&!e.screen);continue}
 assert.equal(e.status,j.focus?'Study':'Draft')
 if(j.focus){
   studies++
   assert.equal(qa[j.key].samples,101)
   assert.equal(e.phones.length,2)
   assert(e.references.length>=2)
   if(!lean)await include('proofs/'+j.key+'.png')
 }else drafts++
 assert.equal(screen[j.key].samples,9)
 const meta=json(e.scene)
 assert.deepEqual(e.screen,screen[j.key])
 assert.equal(e.detail,meta.detail.label)
 assert.equal(meta.id,j.id)
 assert.deepEqual([meta.full.yaw,meta.full.elevation,meta.full.roll],[full.yaw,full.elevation,full.roll])
 assert.deepEqual([meta.detail.yaw,meta.detail.elevation,meta.detail.roll],[close.yaw,close.elevation,close.roll])
 assert.deepEqual(meta.fit,jobs.filter(x=>x.group===j.group).map(x=>x.key))
 if(groups.has(j.group))assert.deepEqual(groups.get(j.group),meta.full)
 else groups.set(j.group,meta.full)
 assert([0,1].includes(meta.thumb))
 assert.notEqual(meta.files['start.webp'],meta.files['finish.webp'])
 assert.equal(Object.keys(meta.files).length,j.focus?8:5)
 await include(e.scene)
 const root='renders/'+j.key+'/'
 for(const [name,sum] of Object.entries(meta.files)){
   const f=root+name
   await include(f,sum)
   const im=sharp(dir+f),{width:w,height:h,hasAlpha}=await im.metadata()
   assert(w===h&&hasAlpha,f)
   assert.equal(w,name.includes('master')?1440:name==='thumb.webp'?160:name==='40.png'?40:name==='contact.webp'&&!j.focus?320:480)
   const alpha=await im.extractChannel('alpha').raw().toBuffer()
   let xmin=w,xmax=-1,ymin=h,ymax=-1,empty=0,visible=0
   for(let i=0;i<alpha.length;i++){
     if(!alpha[i])empty++
     if(alpha[i]<12)continue
     const x=i%w,y=Math.floor(i/w)
     xmin=Math.min(xmin,x);xmax=Math.max(xmax,x);ymin=Math.min(ymin,y);ymax=Math.max(ymax,y);visible++
   }
   assert(empty>0&&visible>w*h*.006,f+' empty or opaque')
   if(!name.startsWith('contact')&&w>40)assert(xmin>0&&xmax<w-1&&ymin>0&&ymax<h-1,f+' clipped')
   frames[f]={pixels:w,alphaBounds:[xmin,ymin,xmax,ymax]}
 }
 assert.equal(hash(await sharp(dir+root+'thumb.webp').resize(40).png().toBuffer()),meta.files['40.png'])
 if(j.focus){
   const src=phones.sources[j.key]
   assert.equal(src.exercise_id,j.id)
   for(const role of ['thumb','start','finish']){
     assert.equal(src[role].sha256,meta.files[role+'.webp'])
     assert.equal(src[role].originalSHA256,o.roles[role==='thumb'?'thumbnail':role].sha256)
   }
 }
}
assert.deepEqual([studies,drafts,roles],[6,197,978])
assert.equal(phones.head,base);assert.equal(phones.results.length,12)
const observed=new Set()
for(const x of phones.results){
 assert(x.glass&&Object.keys(x.thumbs).length===6)
 observed.add(x.width+'-'+x.palette)
 for(const name of ['plan','guide']){
   const ss=x[name],f='phones/'+ss.file
   assert.equal(ss.overflow,0)
   await include(f,ss.sha256)
   const {width,height}=await sharp(dir+f).metadata()
   assert.deepEqual([width,height],[x.width,x.height])
 }
}
assert.equal(observed.size,12)
const coverage={studies,drafts,originalsOnly:items.length-studies-drafts,priorFilesPreserved:preserved,protected:467,originalPaths:outputs.filter(f=>f.file.startsWith('old/')).length,guideFlags:items.filter(i=>i.guideIssue).length,shared:items.filter(i=>i.shared).length,edgeChecks:items.filter(i=>i.crop).length,studySamples:studies*101,draftSamples:drafts*9,images:Object.keys(frames).length,profiles:phones.results.length,screenshots:24}
assert.equal(coverage.originalPaths,966)
console.log(coverage)
if(!lean){
 const manifest={status:'Private review only. No installation, mappings or release.',base,assign,art,coverage,entry:'index.html',records:items,frames,sources,outputs}
 const data=JSON.stringify(manifest,null,2)+'\n'
 if(process.argv.includes('--check'))assert((await readFile(dir+'manifest.json','utf8'))===data,'Manifest differs')
 else await writeFile(dir+'manifest.json',data)
 console.log(outputs.length,'files verified')
}
