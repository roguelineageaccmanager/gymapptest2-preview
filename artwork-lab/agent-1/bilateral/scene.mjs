// Base illustrations only. These physical rails do not define saved width.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {scene as low,validate as validateLow} from '../../studies/mg25/scene.mjs'
import {scene as single} from '../mg30/scene.mjs'
import {scene as lowSingle} from '../mg25single/scene.mjs'
import {assembly,back,padN,padU,deckU,deckN,footDeck,seatZ} from '../mg30/pose.mjs'
import {drawSeated,solveArm} from '../../character/articulated.mjs'
import {Model,add,sub,dot,cross,len,mul,unit,rad} from '../../renderer/geometry.mjs'
import {sides,dist,close,rnd} from '../../studies/mg50/parts.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
import {views} from '../rows/camera.mjs'
import {studyCamera} from '../../studies/build.mjs'
export {views}
export const variants=['mg25Base','mg30Base']
export const fitGroup=v=>v.slice(0,4)
export const detailTime=v=>fitGroup(v)==='mg25'?.26:.38
const previous=Object.fromEntries(['mg25single','mg30'].map(name=>[name.slice(0,4),JSON.parse(readFileSync(new URL('../'+name+'/manifest.json',import.meta.url),'utf8')).camera]))
// MG25's loaded far-side disc rises above the old single-arm crop.
// Fit the union once. The existing PNG/WebP studies keep their original bytes.
let lowFit
export function cameraFit(v,role){
 if(v==='mg25Base'&&role==='full'){
    if(!lowFit){
      const poses=[0,1].flatMap(t=>[scene(v,t),lowSingle('overhand',t),lowSingle('neutral',t)])
      const {cx,cy,size}=studyCamera(views.full,poses)
      lowFit=[cx,cy,size]
    }
    return lowFit
 }
 return previous[fitGroup(v)][+(role==='detail')].fit
}
const mirror=([x,y,z])=>[-x,y,z]
function poseAt(t) {
 const {arms:[,work],pose}=assembly('overhand',t)
 const c=work.contact
 const left={...c,hand:mirror(c.hand),rail:mul(mirror(c.rail),-1),pole:mirror(c.pole)}
 pose.arms[0]=solveArm(mirror(pose.arms[1].S),-1,left)
 pose.reach=pose.reach[1];pose.drop=pose.drop[1]
 return {pose,work}
}
// Reuse the right mechanism. Reflect it about the midplane in object
// space and restore face winding. Draw both arms with the native rig.
const fixed=new Set(['base','storage','frame','pad','brace'])
const moving=new Set(['lever','load','link','bar'])
function row(t){
 const src=single('overhand',t),m=new Model()
 const {pose,work}=poseAt(t)
 assert(!src.lines.some(o=>moving.has(o.group)||fixed.has(o.group)))
 for(const o of src.meshes){
   if(fixed.has(o.group)){m.meshes.push(o);continue}
   if(!moving.has(o.group)||o.verts[0][0]<0)continue
   const faces=o.faces.slice()
   for(let i=0;i<faces.length;i+=3)[faces[i],faces[i+1]]=[faces[i+1],faces[i]]
   m.meshes.push(o,{...o,verts:o.verts.map(mirror),faces})
 }
 drawSeated(m,pose)
 m.group='shin';shoes(m,pose)
 const pair=q=>[mirror(q),q]
 m.audit={degrees:rnd(work.a/rad),contacts:pose.arms.map(a=>a.hand),pivots:pair(work.pivot),
  movingHorns:pair(add(work.load,work.horn,100)),axes:pair(work.horn),
  plateDiameter:450,rails:pose.arms.map(a=>a.rail),wristBend:pose.arms.map(a=>a.bend)}
 return m
}
export function scene(v,t){
 assert(variants.includes(v))
 const m=v==='mg25Base'?low('overhand',t):row(t)
 if(v==='mg25Base'){
   shoes(m,m.pose)
   for(const o of m.meshes)if(o.tag==='support')o.group='brace'
 }
 m.audit.bilateral=true
 m.audit.rail='horizontal return, base illustration only'
 return m
}
const centroid=a=>a.reduce((p,q)=>add(p,q,1/a.length),[0,0,0])
// Leave the unused center brace with the stationary frame in an isolated
// handle detail. In the complete view it remains present on both machines.
export function contact(v,t){
 const m=scene(v,t)
 for(const o of m.meshes)if(o.group==='brace')o.group='frame'
 return m
}
function contacts(m){
 const all=g=>m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts)
 const chest=all('body').filter(q=>Math.abs(dot(sub(q,back),padU))<134&&Math.abs(q[0])<94)
 const gap=Math.min(...chest.map(q=>dot(sub(back,q),padN)))-39
 close(gap,0,1)
 close(Math.min(...all('shorts').map(p=>p[2])),seatZ)
 const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
 assert.equal(soles.length,2)
 for(const sole of soles){
   const pts=sole.verts.filter(p=>Math.abs(dot(sub(p,footDeck),deckN))<.001&&Math.abs(dot(sub(p,footDeck),deckU))<110&&Math.abs(Math.abs(p[0])-129)<115)
   const along=pts.map(p=>dot(sub(p,footDeck),deckU))
   assert(pts.length>=5&&Math.min(...along)<-90&&Math.max(...along)>90)
   close(Math.min(...sole.verts.map(p=>dot(sub(p,footDeck),deckN))),0)
 }
 const fingers=m.meshes.filter(o=>o.tag==='finger')
 assert.equal(fingers.length,10)
 for(const [j,s] of sides.entries()){
   const arm=m.pose.arms[j]
   const grip=m.meshes.find(o=>o.tag==='overhand'&&o.verts[0][0]*s>0)
   const b=centroid(grip.verts.slice(0,24)),c=centroid(grip.verts.slice(-24))
   const axis=unit(sub(c,b))
   close(len(cross(sub(arm.hand,b),axis)),0)
   assert(dot(sub(arm.hand,b),sub(arm.hand,c))<0)
   for(const f of fingers.slice(j*5,j*5+5)){
     const near=Math.min(...f.verts.map(p=>len(cross(sub(p,b),axis))))
     assert(near>9&&near<17.5,'finger radius '+near)
   }
   const centre=m.audit.movingHorns[j],n=m.audit.axes[j]
   const pts=m.meshes.filter(o=>o.group==='load'&&o.verts[0][0]*s>0).flatMap(o=>o.verts)
   close(Math.max(...pts.map(p=>len(cross(sub(p,centre),n)))),225)
   assert(Math.min(...pts.map(p=>p[2]))>0)
 }
 return rnd(gap)
}
function validateRow(){
 const first=poseAt(0).work
 let prev,travel,rise,maxWrist=0,maxFlex=0,maxStep=0
 for(let i=0;i<=100;i++){
   const {pose,work}=poseAt(i/100),[left,right]=pose.arms
   close(dist(right.hand,work.contact.hand),0)
   close(dist(work.load,work.pivot),dist(first.load,first.pivot))
   close(dist(right.hand,work.pivot),dist(first.contact.hand,first.pivot))
   close(dist(work.load,right.hand),dist(first.load,first.contact.hand))
   for(const p of ['hand','wrist','elbow','S'])close(dist(mirror(left[p]),right[p]),0)
   for(const a of pose.arms){
     close(dist(a.S,a.elbow),322);close(dist(a.elbow,a.wrist),267);close(dist(a.wrist,a.hand),67)
     assert(a.bend<=22&&a.flex<146&&a.flex>10)
   }
   for(const a of pose.legs){close(dist(a.hip,a.knee),434);close(dist(a.knee,a.ankle),435)}
   maxWrist=Math.max(maxWrist,right.bend);maxFlex=Math.max(maxFlex,right.flex)
   if(prev){
    assert(right.hand[1]<prev.hand[1]&&work.load[2]>prev.load[2])
    maxStep=Math.max(maxStep,dist(right.elbow,prev.elbow))
   }
   prev={hand:right.hand,load:work.load,elbow:right.elbow}
   travel=first.contact.hand[1]-right.hand[1];rise=work.load[2]-first.load[2]
 }
 assert(maxStep<22)
 const stationary=m=>m.meshes.filter(o=>fixed.has(o.group))
 const home=stationary(row(0))
 const gaps=[0,.25,.38,.5,.75,1].map(t=>{
   const m=row(t);assert.deepEqual(stationary(m),home)
   return contacts(m)
 })
 return {samples:101,meshChecks:gaps.length,travel:rnd(travel),rise:rnd(rise),maxWrist:rnd(maxWrist),maxFlex:rnd(maxFlex),maxStep:rnd(maxStep),padGap:gaps[0]}
}
export function camera(v,role){
 const times=role==='detail'?[detailTime(v)]:[0,1]
 const models=times.map(t=>role==='detail'?contact(v,t):scene(v,t))
 const [cx,cy,size]=cameraFit(v,role)
 const c={...studyCamera(views[role],models),cx,cy,size}
 let radius=0
 for(const m of models)for(const o of m.meshes)if(c.show(o.group))for(const p of o.verts){
   const [x,y]=c.project(p)
   radius=Math.max(radius,Math.abs(x-cx),Math.abs(y-cy))
 }
 return {c,margin:rnd((.5-radius/size)*100)}
}
export function validate(){
 const results={mg25Base:validateLow().overhand,mg30Base:validateRow()}
 for(const v of variants)for(const role of ['full','detail']){
   const {margin}=camera(v,role)
   results[v][role+'MarginPct']=margin
   assert(margin>1,v+' '+role+' margin '+margin)
 }
 return results
}
