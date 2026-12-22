/* global URL, console */
import assert from 'node:assert/strict'
import {readFile,mkdir,writeFile} from 'node:fs/promises'
import {fileURLToPath} from 'node:url'
import {createHash} from 'node:crypto'
import sharp from 'sharp'
import {pairs,gripStudies} from '../renderer/model.mjs'
import {camera} from '../cameras/fit.mjs'
import {render} from '../renderer/ink.mjs'
import {len,sub,cross,dot,add} from '../renderer/geometry.mjs'
import {studyCamera} from './build.mjs'
import {stations} from '../review/stations.js'
const file=p=>fileURLToPath(new URL('../'+p,import.meta.url))
await mkdir(file('.cache'),{recursive:true})
await import('./coverage.mjs')
const report={machines:{},approvedReproduced:0,files:[]}
const hashes=new Set()
const raw=src=>sharp(src).raw().toBuffer()
const distance=(a,b)=>len(sub(a,b))
const near=(x,y)=>assert.ok(Math.abs(x-y)<0.001,x+' vs '+y)
const average=points=>points.reduce((sum,p)=>add(sum,p,1/points.length),[0,0,0])
const cameraValues=cam=>[cam.cx,cam.cy,cam.size]
const stamp=o=>JSON.parse(JSON.stringify(o))
function validateBody({meshes,pose:{arms,legs}}) {
  assert.equal(arms.length,2)
  assert.equal(legs.length,2)
  const grips=meshes.filter(o=>o.group==='bar'||o.tag==='rail-grip')
  const fingers=meshes.filter(o=>o.tag==='finger')
  assert.equal(fingers.length,10)
  for(const [i,a] of arms.entries()){
    near(distance(a.S,a.elbow),322)
    near(distance(a.elbow,a.wrist),267)
    near(distance(a.wrist,a.hand),67)
    assert.ok(a.bend<26&&a.flex<148&&a.flex>10)
    const r=a.trueRail||a.rail
    // Locate the actual rod end rings in the drawing. The centre of the hand
    // needs room for the knuckles on both sides, away from the rod caps.
    assert.ok(grips.some(o=>{
      const ends=[o.verts.slice(0,24),o.verts.slice(-24)].map(average).map(p=>sub(p,a.hand))
      return ends.every(d=>len(cross(d,r))<0.001&&len(d)>45)&&dot(...ends)<0
    }),'No physical rail under hand '+i)
    for(const f of fingers.slice(5*i,5*i+5)){
      const radius=Math.min(...f.verts.map(p=>len(cross(sub(p,a.hand),r))))
      assert.ok(radius>11&&radius<17.5,'Finger clearance '+radius)
    }
  }
  for(const l of legs){
    near(distance(l.hip,l.knee),434)
    near(distance(l.knee,l.ankle),435)
    near(distance(l.ankle,l.sole),76)
    near(dot(l.normal,l.toe),0)
    near(distance(l.heel,l.tip),274)
  }
}
async function inspect(path,px,regenerate){
  const disk=await readFile(file(path))
  const {data,info}=await sharp(disk).raw().toBuffer({resolveWithObject:true})
  assert.deepEqual([info.width,info.height,info.channels],[px,px,4],path)
  let margin=px,opaque=0,partial=0
  for(let i=3;i<data.length;i+=4){
    if(!data[i])continue
    const n=(i-3)/4,x=n%px,y=Math.floor(n/px)
    margin=Math.min(margin,x,y,px-x-1,px-y-1)
    if(data[i]===255)opaque++
    else partial++
  }
  assert.ok(margin>=1&&partial>0&&opaque>px*px*.01,path+' has margin '+margin)
  if(regenerate){
    const fresh=await regenerate().resize(px).webp({lossless:true,effort:3}).toBuffer()
    assert.ok(data.equals(await raw(fresh)),'Out of date export '+path)
  }
  const pixels=createHash('sha256').update(data).digest('hex')
  assert.ok(!hashes.has(pixels),'Repeated pixels in '+path)
  hashes.add(pixels)
  report.files.push({path,px,margin,sha256:createHash('sha256').update(disk).digest('hex')})
}

for(const id of Object.keys(stations)){
  const {variants,scene,views,validate,detailTime}=await import('./'+id+'/scene.mjs')
  const manifest=JSON.parse(await readFile(file('comparisons/'+id+'/views.json'),'utf8'))
  assert.deepEqual(manifest.views,stamp(views))
  assert.deepEqual(manifest.variants,Object.keys(stations[id].options))
  assert.equal(manifest.frames.length,variants.length*3)
  const checks=await validate()
  assert.deepEqual(manifest.checks,stamp(checks))
  const endpoints=variants.flatMap(v=>[0,1].map(t=>scene(v,t)))
  const details=variants.map(v=>scene(v,detailTime?.(v)??views.detail.t??.25))
  const common=studyCamera(views.full,endpoints),detail=studyCamera(views.detail,details)
  for(const [i,v] of variants.entries()){
    const pair=endpoints.slice(2*i,2*i+2)
    for(const [role,m] of [['start',pair[0]],['finish',pair[1]],['detail',details[i]]]){
      const f=manifest.frames.find(r=>r.variant===v&&r.role===role)
      const close=role==='detail',cam=close?detail:common
      assert.deepEqual(f.framing,cameraValues(cam))
      assert.deepEqual(f.audit,stamp(m.audit))
      validateBody(m)
      await Promise.all([inspect(f.asset,close?288:480,()=>render(m,cam,1536,'ink',close)),inspect(f.master,1536)])
      if(role==='start')await inspect(f.thumb,160,()=>render(m,cam,960,'ink',true))
    }
    let previous=pair[0].pose
    for(let n=1;n<=20;n++){
      const m=n===20?pair[1]:scene(v,n/20)
      validateBody(m)
      for(let j=0;j<2;j++){
        for(const [group,key] of [['arms','elbow'],['arms','wrist'],['legs','knee'],['legs','ankle']]){
          const delta=distance(previous[group][j][key],m.pose[group][j][key])
          assert.ok(delta<80,'Discontinuity in '+v+' '+key+' at '+n+' of '+delta+' mm')
        }
      }
      previous=m.pose
    }
  }
  report.machines[id]={variants,full:cameraValues(common),detail:cameraValues(detail),checks}
  console.log(id,'passed',variants.length,'setups')
}
assert.equal(report.files.length,56)
const full=pairs(),details=gripStudies()
for(const [name,models] of [['mid',full],...['grip45','grip60','grip75'].map(view=>[view,details])]){
  const cam=camera(name,models)
  for(const m of models){
    const choices=cam.grip?[[name,1536,288,true]]:m.pose.t?[['finish',1536,480,false]]:[['start',1536,480,false],['thumb',960,160,true]]
    for(const [suffix,src,dst,small] of choices){
      const f=file('exports/'+m.pose.grip+'-'+suffix+'.webp')
      const [old,regenerated]=await Promise.all([raw(f),render(m,cam,src,'ink',small).resize(dst).webp({lossless:true,effort:3}).toBuffer().then(raw)])
      assert.ok(old.equals(regenerated),f)
      report.approvedReproduced++
    }
  }
}
assert.equal(report.approvedReproduced,18)
report.files.sort((a,b)=>a.path.localeCompare(b.path))
await writeFile(file('comparisons/checkpoint-2.json'),JSON.stringify(report,null,2)+'\n')
console.log('Verified',hashes.size,'distinct transparent frames and masters. MNLC matches all 18 files pixel for pixel.')
