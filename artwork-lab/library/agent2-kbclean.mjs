// The dead clean starts on the floor. The hang clean loads further back and
// above the deck. Alternating hang cleans use two independent wrists.
// On open-palm catches the bell is released, rotates freely and lands on the
// hands. These are the only intentional ballistic releases in this family.
// Clean and press combines the library's one-arm clean and overhead press.
import assert from 'node:assert/strict'
import {Model,add,sub,mul,unit,X,Y,Z,mix,cross,spline} from '../renderer/geometry.mjs'
import {stance,rest,both,sin,swing,arc,reachTo,eye,dist} from './athlete.mjs'
import {registry,rack,wrapped,rackAngle,finish,receive,clamp,grasp,bell,foot} from './agent2-kbrig.mjs'
export const entries=registry([
 ['alternating hang clean',{alt:true},151,14],
 ['bottoms up clean from the hang position',{single:true,up:true,hang:true},-146,12],
 ['double kettlebell alternating hang clean',{swap:true},148,13],
 ['double kettlebell snatch',{snatch:true,hang:true},155,15],
 ['kettlebell clean and press',{single:true,press:true},139],
 ['kettlebell dead clean',{single:true,dead:true},130,15],
 ['kettlebell hang clean',{single:true,hang:true},155],
 ['one arm kettlebell clean',{single:true},147,16],
 ['one arm kettlebell clean and jerk',{single:true,jerk:true},132,14],
 ['one arm kettlebell snatch',{single:true,snatch:true,hang:true},149],
 ['one arm kettlebell split snatch',{single:true,snatch:true,split:true},136],
 ['one arm open palm kettlebell clean',{single:true,open:true},126,19],
 ['open palm kettlebell clean',{open:true},148,18],
 ['two arm kettlebell clean',{},154]
])
function palmCatch(m,a,N){
 // The wrist stays on the solved arm. A shallow, cupped palm supports the
 // casting across the metacarpals, with each digit following the underside.
 const hands=m.meshes.filter(o=>o.group==='hand'),lines=m.lines.filter(o=>o.group==='hand')
 const chosen=a.s===1?hands.slice(-6):hands.slice(0,6)
 const ink=a.s===1?lines.slice(-6):lines.slice(0,6)
 m.meshes=m.meshes.filter(o=>!chosen.includes(o))
 m.lines=m.lines.filter(o=>!ink.includes(o))
 m.group='hand'
 const across=mul(unit(cross(Y,N)),a.s),p=(x,y,z)=>add(add(add(a.hand,across,x),Y,y),N,z)
 m.skin(spline([[-72,25,20],[-52,31,20],[-21,42,19],[9,44,17],[29,39,12]].map(([y,r,d])=>[...p(0,y,0),r,d]),3),across,N,255,.82,24)
 for(let i=0;i<4;i++){
   const x=(i-1.5)*21
   const l=[80,86,79,63][i]
   m.tube(spline([[17,0,10],[l*.61,4,10],[l*.87,16,9],[l,30,7],[l+2,33,3]].map(([y,z,r])=>[...p(x,y,z),r]),4),10,255,across,1,16,'finger')
   if(i)m.line([p(x-10,23,-10),p(x-10,42,-7),p(x-10,l*.85,10)],3,26,4)
 }
 m.tube(spline([[-24,-30,3,14],[-46,-24,8,14],[-59,-6,16,12],[-59,15,28,10],[-58,19,32,5]].map(([x,y,z,r])=>[...p(x,y,z),r]),4),12,255,null,1,20,'finger')
}
function catchPose(m,b,c,t){
 const sides=c.single?[1]:both
 const k=clamp(t/.65),j=clamp((t-.65)/.35),f=1-k
 const point=[c.single?31:0,175+380*k,foot+994*k]
 const pos=s=>add(point,X,c.single?0:s*51)
 const arms=both.map(s=>{
   if(s<0&&c.single)return rest(b,s)
   const early=reachTo(b,s,pos(s),X,1,add(b.S(s),[s*140,-207,-356]),26)
   if(!j)return early
   const dx=((c.single?209:63)-197)/322
   const U=[s*dx,.48,-Math.sqrt(1-.48*.48-dx*dx)]
   const from=unit(sub(early.elbow,early.S)),end=unit(sub(early.wrist,early.elbow))
   return swing(b,s,mix(from,U,j),mix(end,arc(120),j),X,1,s*j*180,mix(early.direction,Y,j))
 })
 const n=s=>c.single?Z:unit([-s*63,0,83])
 const a=arms[1]
 const support=add(a.hand,n(1),104)
 const launch=add(point,Z,-201)
 const center=add(mix(launch,support,j),[0,249,249],sin(j*180))
 const d=eye([0,0,-1],X,360*j)
 bell(m,add(center,d,-201),X,d)
 finish(m,b,arms,t,j?[]:sides)
 if(j)for(const a of [...arms].reverse())if(sides.includes(a.s)){
   palmCatch(m,a,n(a.s))
   if(t===1)assert(Math.abs(dist(center,a.hand)-104)<1)
 }
 return m
}
function hang(b,s,k,c){
 const S=b.S(s)
 const startX=c.single?(c.dead?24:65):148
 const low=c.hang?[s*startX,-33,446]:[s*startX,c.dead?77:156,foot]
 const H=mix(low,add(S,[s*47,191,98]),k)
 H[1]+=216*sin(k*180)
 const a=grasp(b,s,H,add(S,[s*(177+88*k),-356+596*k,-444]),(c.up?38:79)*k,19)
 return a
}
export function scene({cfg:c},t){
 const m=new Model()
 const overhead=c.snatch||c.jerk||c.press
 const lift=c.snatch?.59:overhead?.54:c.open?.65:1
 const u=clamp(t/lift),v=clamp((t-lift)/(1-lift||1)),q=1-u
 const d=c.jerk?clamp((v-.43)/.57):0
 const sw=c.swap?.45*sin(t*180):q
 const height=c.hang?769:c.dead?601:600
 const b=c.split&&v?receive(v):stance({
    hip:[0,-(c.hang?321:274)*sw-154*d,(c.single?933:912)*(1-sw)+height*sw-201*d],
    x:c.split?145:c.single?219:308,lean:(c.hang?63:c.dead?59:57)*sw+9*d,turn:21,drop:-24*v})
 if(c.open)return catchPose(m,b,c,t)
 const arms=both.map(s=>{
   if(s<0&&c.single)return swing(b,s,arc(12+33*q,-130),arc(21+33*q,-115),Y,-s)
   if(c.alt&&s<0){
     const a=swing(b,s,arc(40,-83),arc(24,-46),X)
     bell(m,a.hand,a.rail,[0,0,-1])
     return a
   }
   const k=c.swap&&s<0?1-u:u
   let a
   if(c.swap){
     const S=b.S(s)
     const h=add(S,[s*(126-79*k),67+124*k+187*sin(180*k),-627+725*k])
     a=grasp(b,s,h,add(S,[s*244,-356+596*k,-444]),79*k,19)
   }else if(v)a=rack(b,s,v)
   else a=hang(b,s,k,c)
   if(!c.hang&&!c.swap&&k<.32)bell(m,a.hand,a.rail,mix([0,0,-1],a.direction,k/.32))
   else if(c.up)wrapped(m,a,0)
   else wrapped(m,a,rackAngle(a)*clamp((k-.42)/.58))
   return a
 })
 return finish(m,b,arms,t,c.single?[1]:both)
}
