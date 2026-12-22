import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mix,unit,len,mul,dot,spline} from '../renderer/geometry.mjs'
import {stance,avatar,swing,both,rotate,moveMeshes,forward,sin,cos,dist,blend} from './athlete.mjs'
import {palms,freeLeg} from './agent3-pilot.mjs'
import {dumbbell} from './iron.mjs'
const sets=[
 ['single leg glute bridge','single',-111,18,'Right sole planted, left knee tucked. Opposite hip and knee stay flexed.'],
 ['pelvic tilt into bridge','tilt',67,19,'Feet stay under knees. Tailbone starts the roll before the back leaves the mat.'],
 ['hip lift with band','band',54,32,'A continuous loop passes over the hips to two stationary dumbbell handles outside the mat.'],
 ['90/90 hamstring','hamstring',69,14,'Right thigh vertical. Extend the knee while the left heel and both palms remain on the mat.'],
 ['scissor kick','scissor',112,14,'Fixed palms and trunk. Left heel rises from the shared hover as the right heel lowers.'],
 ['bent knee hip raise','bent',69,13,'Hold 75 degrees of knee flexion. Roll the pelvis toward the chest.'],
 ['reverse crunch','reverse',113,16,'Start with thighs vertical, knees at right angles. Roll the pelvis and draw both knees inward.'],
 ['bottoms up','bottoms',-122,21,'Start heels down. Tuck both legs and finish vertical over raised hips.'],
 ['dead bug','bug',111,19,'Keep arms vertical per the guide. Right leg extends from tabletop just above the mat.'],
 ['ball leg curl','ball',110,14,'Both heels on the rolling ball. Lift the hips and draw the ball inward under the feet.']
]
export const entries=sets.map(([id,kind,yaw,elevation,support])=>({id,kind,view:{yaw,elevation},support}))
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)}
const low=o=>Math.min(...o.verts.map(p=>p[2]))
const near=(x,ref=0,eps=.01)=>assert.ok(Math.abs(x-ref)<eps,'Contact '+x+' vs '+ref)
const edge=-Math.asin((117-69)/869)*180/Math.PI
function angles(k,s,t){
 const flat=[edge,edge,90]
 if(k==='hamstring')return s<0?flat:[90,88*t,84+79*t]
 if(k==='scissor'){
   const a=blend(7,s<0?45:1.9,t)
   return [a+4,a-4,a+63]
 }
 if(k==='bent')return [41+90*t,-34+90*t,41+90*t]
 if(k==='reverse')return [90+48*t,37*t,86+35*t]
 if(k==='bottoms'){
   const bend=82*sin(180*t)
   return [blend(edge,90,t)+bend*.63,blend(edge,90,t)-bend*.37,90+65*t]
 }
 if(k==='bug')return [90-(s>0?82*t:0),s>0?-t:0,80-15*t]
}
function band(m,b){
 const hip=b.hip
 const path=[]
 for(const s of both){
   const c=[s*566,0,104]
   dumbbell(m,{hand:c,rail:Y,s},true)
   path.push(c)
 }
 // Find the contact crown on the actual shorts surface. Outer spans are straight tangents.
 const top=m.meshes.find(o=>o.group==='shorts').verts.filter(p=>Math.abs(p[1]-hip[1]+57)<12).reduce((a,p)=>a[2]>p[2]?a:p)
 const y=top[1],h=top[2]+3
 const shoulder=Math.max(132,182-0.09*(h-230))
 const points=[[0,y,h],[75,y,h-2],[shoulder-22,y,h-9],[shoulder,y,h-10-22*(h-114)/(566-shoulder)]]
 const profile=spline(points,4)
 const full=[path[0],...profile.slice(1).reverse().map(([x,y,z])=>[-x,y,z]),...profile,path[1]]
 m.group='cable'
 m.tube(full,[26,5],147,Y,.5,20,'hip-band')
 for(const s of both){
   const c=path[s===1?1:0]
   m.rod(add(c,Y,-26),add(c,Y,26),21,137)
 }
 m.audit.anchors=path
 m.audit.crown=top
 m.audit.bandLength=full.slice(1).reduce((a,p,i)=>a+dist(p,full[i]),0)
 near(full[0][2],104)
 near(full.at(-1)[2],104)
}
// Keep the head and shoulder bed on the floor while the pelvic frame rotates.
export function recline(m,hip,a,lift){
 const pivot=[0,-548,117]
 moveMeshes(m,p=>{
   const v=sub(p,hip),z=v[2]
   const q=add(pivot,rotate(sub(v,[0,0,548]),-90-a))
   const flat=add(pivot,rotate(sub(v,[0,0,548]),-90))
   const f=smooth((z-90)/365)
   const pos=mix(q,flat,f)
   pos[2]-=smooth((z-553)/128)*(117-37.929745921848806)
   pos[2]-=2.72641033116*smooth((z-310)/100)*(1-smooth((z-490)/54))
   if(lift)pos[2]+=lift*(1-smooth(z/285))
   pos[2]=Math.max(0,pos[2])
   return pos
 },['body'])
 for(const o of m.meshes.filter(o=>o.group==='shorts').slice(0,2))o.verts=o.verts.map(p=>add(hip,rotate(sub(p,hip),-90-a)))
}
export function ballModel(m,c,r){
 m.group='support'
 const at=m.skin(Array.from({length:45},(_,i)=>[...add(c,Z,-r*cos(180*i/44)),r*sin(180*i/44)]),X,Y,186,1,64,'ball')
 for(const f of [.41,.46,.54,.59])m.line(Array.from({length:73},(_,j)=>at(f,5*j)),4,89,2)
}
function ballFeet(b,t){
 const radius=232,x=88,phase=smooth((t-.18)/.82),angle=19-17*phase
 // Local support point on the lower heel. Let the ball translate under this point.
 const c=[0,0,radius]
 const feet=both.map(s=>{
   const pitch=102-80*phase,toe=forward(pitch),normal=forward(pitch+90)
   const local=add(add([0,0,radius],forward(90+angle),Math.sqrt(radius**2-(x-26)**2)-2.5),toe,69)
   const offset=add(local,normal,76)
   const extent=864-277*phase
   c[1]=b.hip[1]+Math.sqrt(extent**2-(offset[2]-b.hip[2])**2-(x-94)**2)-offset[1]
   return {sole:[s*x,local[1]+c[1],local[2]],toe,normal,kneePole:[s*110,274,1275]}
 })
 const legs=stance({hip:b.hip,foot:s=>feet[s===1?1:0]}).legs
 return {c,radius,legs}
}
export function scene({kind:k},t){
 const m=new Model(),roll=['single','tilt','band'].includes(k)
 const lift=k==='tilt'?19*smooth(t*4)*(1-smooth((t-.25)/.7)):0
 const a=roll?(k==='tilt'?23*smooth((t-.16)/.84):23*t):k==='ball'?18*smooth(t/.36)+15*smooth((t-.36)/.64):k==='bottoms'?25*smooth((t-.46)/.54):k==='reverse'?19*smooth(t):k==='bent'?15*smooth((t-.45)/.55):0
 const P=[0,-548,117],hip=add(add(P,rotate(Z,-90-a),-548),Z,lift)
 const b=stance({hip,foot:s=>({sole:[s*(k==='tilt'?119:148),k==='tilt'?385:344,0],toe:forward(0,s*7),kneePole:[s*166,360,1220]})})
 if(k==='single')b.legs[0]=freeLeg(add(hip,X,-94),-1,forward(114+11*t),forward(6+3*t),64)
 let ball
 if(k==='ball'){
   ball=ballFeet(b,t)
   b.legs=ball.legs
   ballModel(m,ball.c,ball.radius)
 }else if(!roll){
   b.legs=both.map(s=>{
     const [u,v,w]=angles(k,s,t)
     return freeLeg(add(hip,X,s*94),s,forward(u),forward(v),w)
   })
 }
 b.S=s=>add(P,X,197*s)
 const arms=both.map(s=>k==='bug'?swing(b,s,[s*.04,.02,1],[s*.02,.09,1],Y,-s):
   swing(b,s,[s*.25,1,-.195],[s*.165,1,-.121],X,1,0,[s*.165,1,-.075]))
 avatar(m,b,arms,t)
 recline(m,hip,a,lift)
 if(k!=='bug')palms(m,arms)
 const body=m.meshes.filter(o=>o.group==='body'),hands=m.meshes.filter(o=>o.group==='hand')
 const head=low(body[1]),scapula=low(body[0]),skinMin=Math.min(...m.meshes.map(low))
 near(head);near(scapula)
 assert.ok(skinMin>-.51,'Floor penetration '+skinMin)
 if(k!=='bug')for(const i of [0,6])near(low(hands[i]))
 if(roll)for(const l of b.legs.slice(k==='single'?1:0))near(l.sole[2])
 m.audit={scapula,head,skinMin,hipHeight:hip[2],hands:arms.map(a=>a.hand),heels:b.legs.map(l=>l.heel)}
 if(k==='band')band(m,b)
 if(k==='ball'){
   const gaps=m.meshes.filter(o=>o.group==='shin').map(o=>Math.min(...o.verts.map(p=>dist(p,ball.c)))-ball.radius)
   for(const i of [2,5])assert.ok(gaps[i]>=-2.1&&gaps[i]<=0,'heel on ball')
   for(const i of [0,1,3,4])assert.ok(gaps[i]>0,'upper or shin through ball')
   m.audit.gaps=gaps
   m.audit.center=ball.c
 }
 m.group='base'
 const length=roll?1690:k==='ball'?1320:2090
 m.block([0,-990+length/2,-7],[810,length,14],213,6,.145,'mat')
 return m
}
