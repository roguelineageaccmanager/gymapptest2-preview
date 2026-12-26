// Recheck only the 38 selected records on top of the original kit. No changes to the library.
import {readFileSync as read, writeFileSync as write} from 'node:fs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {render} from '../renderer/ink.mjs'
import {studyCamera} from '../studies/build.mjs'
import {checkBody} from './athlete.mjs'
import {validate,key,slug,unique,assignmentHash} from './agent3-guard.mjs'
import {focus} from './agent3-priority.mjs'
const lab=new URL('../',import.meta.url),out='comparisons/library/agent3-essentials/'
const src=p=>read(new URL(p,lab))
const hash=data=>createHash('sha256').update(data).digest('hex')
const manifest=JSON.parse(src(out+'manifest.json'))
assert.equal(process.versions.node.split('.')[0],'24')
assert.equal(assignmentHash,manifest.assignmentHash)
assert.deepEqual([...focus.keys()],manifest.records.map(r=>r.id))
const keys=new Set(),paths=new Set(),log=[]
for(const r of manifest.records){
 validate(r.id,r.attachment,r.position)
 unique(keys,key(r.id,r.attachment,r.position))
 assert.equal(r.source.module,'library/'+r.family+'.mjs')
 assert.equal(r.source.sha256,hash(src(r.source.module)))
 for(const [j,f] of r.files.entries()){
   assert.equal(f.path,'exports/library/'+r.family+'/'+slug(r.id)+'-'+['start','finish','thumb'][j]+'.webp')
   assert.equal(f.sha256,hash(src(f.path)))
   unique(paths,f.path.toLowerCase())
 }
}
assert.equal(paths.size,3*keys.size)
for(const r of manifest.records){
 const {entries,scene}=await import(new URL(r.source.module,lab))
 const e=entries.find(x=>x.id===r.id)
 assert.deepEqual(e.view,r.view)
 const pair=[scene(e,0),scene(e,1)],cam=studyCamera(e.view,pair)
 assert.deepEqual([cam.cx,cam.cy,cam.size],r.framing)
 for(let i=0;i<17;i++)checkBody(i%16?scene(e,i/16):pair[i/16])
 for(const [i,f] of r.files.entries()){
   const bytes=await render(pair[i%2],cam,i===2?960:1536,'ink',i===2).resize(i===2?160:480).webp({lossless:true,effort:2}).toBuffer()
   assert.equal(hash(bytes),f.sha256,r.id+' '+f.role)
 }
 console.log('Reproduced',r.id)
 log.push({id:r.id,matchingFiles:r.files.length,samples:17})
}
const report={node:process.version,assignmentHash,manifestHash:hash(src(out+'manifest.json')),uniqueKeys:keys.size,uniquePaths:paths.size,log}
if(process.argv.includes('--report'))write(new URL(out+'reproduction.json',lab),JSON.stringify(report,null,2)+'\n')
console.log('PASS',keys.size,'records',paths.size,'byte-identical WebPs')
