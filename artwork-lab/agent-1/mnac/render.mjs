import {scene,validate,contact,setup} from './scene.mjs'
import {studyCamera} from '../../studies/build.mjs'
import {render} from '../../renderer/ink.mjs'
import {dot,sub} from '../../renderer/geometry.mjs'
import {checkHands,close,rnd,tilt} from '../../studies/mg50/parts.mjs'
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
import {resolve} from 'node:path'
import assert from 'node:assert/strict'
import sharp from 'sharp'
const root=import.meta.dirname, out=file=>resolve(root,file)
for(const name of ['study','frames','masters','phones'])mkdirSync(out(name),{recursive:true})
const sha256=file=>createHash('sha256').update(readFileSync(out(file))).digest('hex')
const poses=[0,1].map(scene), feet=contact(.76)
const camConfig={yaw:-61,elevation:27,pad:1.074}
const cam=studyCamera(camConfig,poses)
const detailConfig={yaw:0,elevation:10,pad:1.094}
const detailCam=studyCamera(detailConfig,[feet])
const report=validate()
const fixed=poses[0].meshes.filter(o=>['base','plate'].includes(o.group))
const sole=(m)=>m.meshes.filter(o=>o.group==='shin' && o.tone===173).map(o=>o.verts)
assert.deepEqual(sole(feet),sole(poses[0]))
function check(m) {
  checkHands(m)
  assert.deepEqual(sole(m),sole(poses[0]))
  assert.deepEqual(m.meshes.filter(o=>['base','plate'].includes(o.group)),fixed)
  const hip=m.pose.hip,project=(p,angle)=>dot(sub(p,hip),tilt(angle))
  const skull=m.meshes.filter(o=>o.group==='body')[1]
  const point=skull.verts.reduce((a,b)=>project(a,28)<project(b,28)?a:b)
  close(project(point,28),-114,.01)
  assert(Math.abs(project(point,118)-676)<301*.443&&Math.abs(point[0])<157)
  const seatGap=106+Math.min(...m.meshes.find(o=>o.group==='shorts').verts.map(p=>project(p,93)))
  close(seatGap,0,.2)
  const load=m.meshes.find(o=>o.tag==='load')
  const rise=Math.min(...load.verts.map(p=>p[2]))-217
  close(rise,(m.audit.railOffsetMm-25)*.5,.001)
  return {...m.audit,headSupportMm:rnd(project(point,118)),seatGapMm:rnd(seatGap),loadRiseMm:rnd(rise)}
}
async function bake(file,model,camera,size,px,bold=false){
 const path=out(file)
 await render(model,camera,size,'ink',bold).resize(px).webp({lossless:true,effort:3}).toFile(path)
 const {data,info}=await sharp(path).ensureAlpha().extractChannel(3).raw().toBuffer({resolveWithObject:true})
 assert.equal(px,info.width);assert.equal(px,info.height)
 let left=px,right=0,top=px,bottom=0,ink=0
 for(let i=0;i<data.length;i++) if(data[i]>4){
   const x=i%px,y=Math.floor(i/px)
   left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);ink++
 }
 assert(ink>.07*px**2&&ink<.93*px**2&&Math.min(left,top,px-1-right,px-1-bottom)>=2,file)
 return {file,sha256:sha256(file),px,bounds:[left,top,right,bottom],inkPercent:rnd(100*ink/(px*px))}
}
const assets={},masters={}
for (const [i,key] of ['start','finish','detail'].entries()){
 const detail=i===2, model=detail?feet:poses[i],camera=detail?detailCam:cam
 assets[key]=await bake('study/'+key+'.webp',model,camera,1728,detail?288:480,detail)
 masters[key]=await bake('masters/'+key+'.webp',model,camera,2560,1536)
}
assets.thumb=await bake('study/thumb.webp',poses[0],cam,1152,160,true)
const motion=[]
const count=24
for(let i=0;i<=count;i++){
 const t=i/count,m=i===0?poses[0]:i===count?poses[1]:scene(t)
 const audit=check(m)
 const frame=i===0?assets.start:i===count?assets.finish:await bake('frames/'+String(i).padStart(2,'0')+'.webp',m,cam,1180,480)
 const previous=motion.at(-1)?.audit
 if(previous)assert(audit.travelMm>previous.travelMm&&audit.loadRiseMm>previous.loadRiseMm&&audit.kneeFlex[0]<previous.kneeFlex[0])
 motion.push({t,audit,...frame})
}
const record={
 status:'Draft for visual review. Unbound. Base only.',
 id:{exercise_id:'leg press',attachment:'',position:''}, machine:'Technogym Selection 700 Leg Press MNAC',
 reference:['https://www.technogym.com/en-INT/product/selection-700-leg-press_MNAC.html',
 'https://webapi-prod.technogym.com/dw/image/v2/BFLQ_PRD/on/demandware.static/-/Sites-tg-catalog-master/default/dwe74ed273/product/MNAC/selection_700_leg_press_related_2.jpg',
 'https://www.technogym.com/marketing-support/download/57F73A65-57DC-4C66-B20B-3F6F592D2263'],
 basis:'Local refinement of studies/mnac, 8af0de4587c4c40d8bf7eacecdf596fac1f793db. Original pose solver, MG25 ink, local frame and carriage, cable, tread, headrest, grip supports, leg contour and foot contact changes.',
 limitations:['8 degree incline follows planning geometry and photo. Confirm exact rail pitch on installed model.','Only the exposed part of the cable is modeled. Hidden routing and 2:1 lift ratio are assumed.','Far hand largely concealed in main camera. Both hand contacts tested separately.','No automatic substitution for feetStandard or any other position.'],
 camera:{...camConfig,framing:[cam.cx,cam.cy,cam.size]},detail:{...detailConfig,t:.76},report,
 sourceHashes:Object.fromEntries(['scene.mjs','tower.mjs','render.mjs','../../renderer/ink.mjs','../../character/articulated.mjs','../../studies/build.mjs','../../studies/mg50/parts.mjs','../../studies/mg50/shoes.mjs'].map(p=>[p,sha256(p)])),
 assets,masters,motion
}
writeFileSync(out('render.json'),JSON.stringify(record,null,2))
console.log(JSON.stringify({report,assets,frames:motion.length,start:motion[0].audit,finish:motion.at(-1).audit}))
