import assert from 'node:assert/strict'
import {Model,add,X,Y,Z,mix,sub,dot,len,unit} from '../../renderer/geometry.mjs'
import {stance,avatar,both,sin,cos,arc,blend,reachTo,swing,rest,moveMeshes,dist,checkBody} from '../../library/athlete.mjs'
import {inspect,separation} from './clearance.mjs'
import {checkIron} from '../../library/iron.mjs'
import {enclosure,circuit,signFor} from './frame.mjs'
import bindings from './bindings.json' with {type:'json'}
export const variants=[...new Set(bindings.map(r=>r.variant))]
export const hasDetail=false
export const views={full:{yaw:24,elevation:18,pad:1.074}}
const modes={
 fly:{port:1},adduction:{port:2},press:{port:1},curl:{port:0},'curl-one':{port:0,one:1},
 lateral:{port:0},front:{port:0,one:-1},reverse:{port:1,cross:true},'reverse-one':{port:1,cross:true,one:1}
}
const signs={}
export function setup(id,t){
 const {port,one,cross}=modes[id]
 const angle=cross?(one?32:0):180
 const rotate=([x,y,z])=>[x*cos(angle)+y*sin(angle),y*cos(angle)-x*sin(angle),z]
 const shift=cross?[one?120:0,one?-965:-1220,0]:[0,id==='adduction'?-277:port===0?-123:-485,0]
 const point=p=>add(rotate(p),shift)
 const stride=cross?12:id==='press'?224:port===0?39:128
 const lean=id==='press'?12:cross?9:id.includes('curl')?1:6
 const b=stance({step:stride,x:cross?174:149,lean,height:stride>175?879:909,dy:0,drop:id==='press'?-8*t:0,reach:id==='press'?49*t:0})
 const held=[],contacts={}
 const arms=both.map(s=>{
   if(one&&one!==s)return rest(b,s)
   const S=b.S(s)
   let a
   if(cross){
     const az=blend(one?-30:-7,one?83:91,t),h=one?87:blend(90,88,t)+s*2
     a=swing(b,s,arc(h,s*(az+6)),arc(h,s*(az-7)),Z,s)
   }else if(id==='fly'){
     const angle=blend(88,-10,t)
     a=swing(b,s,arc(86,s*(angle+14)),arc(88,s*(angle-14)),Z,-s)
   }else if(id==='adduction'){
     const angle=blend(92,37,t),az=blend(87,-14,t)
     a=swing(b,s,arc(angle,s*(az+6)),arc(angle-6,s*(az-6)),Y,-s)
   }else if(id==='press'){
     const hand=mix(add(S,[s*141,127,-130]),add(S,[s*25,637,-69]),t)
     a=reachTo(b,s,hand,Z,-s,add(S,[s*392,-308,-206]),29)
   }else if(id==='lateral'){
     a=swing(b,s,arc(blend(9,88,t),s*79),arc(blend(15,86,t),s*63),Y,-s)
   }else if(id==='front'){
     a=swing(b,s,arc(blend(20,89,t),s*33),arc(blend(17,97,t),s*8),X,1)
   }else{
     a=swing(b,s,arc(20,s*65),arc(blend(21,145,t),-s*7),X,-1)
   }
   held.push(s)
   const rail=rotate(a.rail),side=-s
   const k=id+'-'+s
   if(t===0)signs[k]=signFor(side,port,rail)
   contacts[side]={hand:point(a.hand),rail,port,sign:signs[k]}
   return a
 })
 return {b,arms,held,contacts,point}
}
for(const v of variants)setup(v,0)
export function scene(id,t){
 const m=new Model(),{b,arms,contacts,point,held}=setup(id,t)
 enclosure(m)
 const layer=new Model()
 avatar(layer,b,arms,t,{head:-b.lean*.5})
 moveMeshes(layer,point)
 m.meshes.push(...layer.meshes)
 m.lines.push(...layer.lines)
 const runs=both.map(s=>circuit(m,s,contacts[s]))
 m.pose={...layer.pose,arms:arms.map(a=>({...a,hand:point(a.hand),rail:unit(sub(point(a.rail),point([0,0,0])))}))}
 checkIron(m,held)
 m.pose=layer.pose
 checkBody(m)
 m.audit={outlets:8,handles:6,port:['low','middle','high'][modes[id].port],
   leadExtension:runs.map(r=>+r.takeup.toFixed(2)),working:held}
 return m
}
export function validate(){
 const results=[]
 for(const id of variants){
   let prev=null,travel=0,peak=0,maxStep=0,clearance=Infinity,crossing=Infinity
   for(let j=0;j<=100;j++){
     const pose=setup(id,j/100),{b,arms,contacts,held}=pose
     clearance=Math.min(clearance,inspect(pose)[0].gap)
     if(id==='reverse'){
       assert.equal(contacts[1].port,1)
       assert.equal(contacts[-1].port,1)
       crossing=Math.min(crossing,separation(contacts)-9.4)
       assert.ok(crossing>0,'Crossed leads touching')
     }
     const lengths=both.map(s=>circuit(null,s,contacts[s]).takeup)
     const total=lengths[0]+lengths[1]
     if(j===0)travel=-total
     if(j===100)travel+=total
     if(prev)maxStep=Math.max(maxStep,...lengths.map((v,i)=>Math.abs(v-prev[i])))
     prev=lengths
     for(const a of arms){
       assert.ok(Math.abs(len(sub(a.wrist,a.elbow))-267)<.001&&Math.abs(dist(a.S,a.elbow)-322)<.001)
       assert.ok(Math.abs(dist(a.wrist,a.hand)-67)<.001&&Math.abs(dot(a.direction,a.rail))<.001)
       assert.ok(a.flex<150&&a.bend<32)
     }
     for(const l of b.legs)assert.equal(l.sole[2],0)
     assert.equal(lengths.filter(x=>x>1).length,held.length)
     peak=Math.max(peak,...lengths)
   }
   assert.ok(maxStep<75&&travel>10,id+' cable '+travel+' step '+maxStep)
   assert.ok(clearance>0,id+' intersects '+clearance)
   results.push({id,samples:101,travel,peak,maxStep,clearance,crossing:Number.isFinite(crossing)?crossing:undefined})
 }
 return results
}
