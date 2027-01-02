import {dir,json,sha,hash,jobs,load,record,scope} from './jobs.mjs'
import {readFileSync as read,writeFileSync as write,existsSync,readdirSync} from 'node:fs'
import {resolve,relative} from 'node:path'
import {strict as assert} from 'node:assert'
import sharp from 'sharp'
const c=json('coverage.json'),checks=json('checks.json'),s=c.stats
assert.deepEqual(c.records.map(record),scope.map(record))
assert.equal(checks.catalog,sha('index.html'))
assert.deepEqual(c.duplicatePairs,[])
assert.deepEqual(c.unrendered,[])
assert.equal(checks.checks.length,24)
assert.deepEqual(checks.errors,[])
assert.deepEqual(checks.tested.sort(),c.art.map(a=>a.model).sort())
assert.equal(c.art.length*4,s.files)
assert.equal(c.records.filter(r=>r.model).length,s.studyKeys)
assert.equal(s.review,s.pending+s.studyKeys)
const files=new Set(),roles={start:480,finish:480,detail:288,thumb:160}
const validation={},lock={}
const base=process.argv[2]
assert(base)
for(const name of ['renderer','cameras','character','studies','library']){
 for(const file of readdirSync(dir('../../'+name),{recursive:true}).filter(p=>p.endsWith('.mjs'))){
  const k=[name,file.replaceAll('\\','/')].join('/')
  const digest=sha('../../'+k)
  assert.equal(digest,hash(read(resolve(base,k))),k)
  lock[k]=digest
 }
}
const frozen=Object.keys(lock).length
const results=[],stations={},plates=[],pairs=new Map()
let smallest=500
for(const p of checks.proof)assert.equal(sha(p.path),p.sha256)
for(const [f,v] of Object.entries(c.families)){
 assert.equal(sha(v.manifest),v.hash)
 const mod=json(v.manifest)
 assert.equal(sha(mod.source),mod.sha256)
 assert(mod.checks)
 assert.deepEqual([mod.camera.yaw,mod.camera.elevation,mod.camera.roll],[65,32,0])
 validation[f]=mod.checks
}
for(const a of c.art){
 const f=a.family,v=a.variant
 const values=await Promise.all(Object.entries(roles).map(async([k,px])=>{
  const o=a.files[k]
  assert(o,a.model+' '+k)
  const file=dir(o.file).toLowerCase()
  assert(!files.has(file),o.file)
  files.add(file)
  const b=read(dir(o.file))
  assert.equal(hash(b),o.sha256)
  const data=sharp(b)
  const m=await data.metadata()
  assert.deepEqual([m.format,m.width,m.height,m.hasAlpha],['webp',px,px,true])
  const alpha=await data.extractChannel(3).raw().toBuffer()
  let margin=px,ink=0,partial=0
  for(let i=0;i<alpha.length;i++){
    if(alpha[i]<2)continue
    ink++
    if(alpha[i]<254)partial++
    const x=i%px,y=(i/px)|0
    margin=Math.min(margin,x,y,px-x-1,px-y-1)
  }
  assert(margin>0&&ink>px*px*.008&&ink<px*px*.95&&partial>0,o.file+' margin '+margin)
  smallest=Math.min(smallest,margin)
  return [k,{margin,ink,partial}]
 }))
 results.push({model:a.model,checks:Object.fromEntries(values)})
 if(a.detail)assert.deepEqual([a.detail.yaw,a.detail.elevation,a.detail.roll],[28,61,0])
 const j=jobs.find(j=>j.model===a.model)
 if(!j)continue
 const mod=await load(j)
 const id=mod.fitGroup?.(v)??(['smith','sled','cycles','cardiofive','seatedcardio','stairs'].includes(f)?v:f==='treadmill'?(/curved/i.test(v)?'curved':/manual/i.test(v)?'manual':'powered'):f)
 const key=f+'/'+id
 if(stations[key])assert.deepEqual(a.fit,stations[key],key)
 stations[key]=a.fit
 const r=json(c.families[f].manifest).variants[v]
 const diam=t=>t.plateDiameter??t.discDiameterMm??({pendulum:450,mg95:400,ilrow:450,highrow:444,panatta:444,sled:450}[f])??(f==='extra'&&v.startsWith('mg20')?450:0)
 const d=diam(r.audit[0])
 if(d){
  assert.equal(diam(r.audit[1]),d)
  const samples=[]
  for(const time of [0,.5,1]){
    const pose=mod.scene(j.entry||v,time)
    const tagged=pose.meshes.filter(o=>['plate','disc','load','loaded','wheel'].includes(o.tag)||a.model==='bilateral/mg25Base'&&o.tag==='moving')
    const bottom=Math.min(...tagged.map(o=>Math.min(...o.verts.map(p=>p[2]))))
    if(tagged.length)assert(Number.isFinite(bottom))
    samples.push({time,tagged:tagged.length,lowZmm:tagged.length?Math.round(bottom):null})
  }
  plates.push({model:a.model,visualKg:20,diameterMm:d,samples})
 }
}
for(const a of c.art.filter(a=>['mg25single','mg30'].includes(a.family)))plates.push({model:a.model,visualKg:20,diameterMm:450,reference:'Previously verified independent lever studies'})
assert.equal(files.size,s.files)
const status={catalog:sha('index.html'),coverage:sha('coverage.json'),studies:results.length,uniquePaths:files.size,smallestClearMarginPx:smallest,fitGroups:Object.keys(stations).length,loadedStudies:plates.length,frozen}
const note='Plate sizes are illustrative. Storage and selector stacks are excluded. The low Z values describe tagged mesh parts in their source coordinate systems. Consult the corresponding geometry checks for contacts and clearance.'
write(dir('quality.json'),JSON.stringify({status,lock,stations,results,plates,note},null,2))
console.log(status)
console.log('inspect',plates.filter(o=>o.samples?.some(p=>!p.tagged||p.lowZmm<0)).map(o=>o.model).join(' '))
