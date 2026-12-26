// Olympic lifts. See getExerciseGuide(id).steps and guideCatalogueImages(id) in js/domain/exercise-guide-data.js.
// The floor and block starts solve hip height from the bar's fixed radius, shin clearance,
// hand spacing and arm length. Catch endpoints show the defining receiving position.
import assert from 'node:assert/strict'
import {Model,add,X,Z,mix} from '../renderer/geometry.mjs'
import {stance,blend,both,sin,cos} from './athlete.mjs'
import {mount,foot,rack,overhead,stepBlock,splitLegs,phase,pressPath} from './agent2-bb-core.mjs'
function pull(e,p){
 const {w}=e,dx=w-197,length=w>440?644:649
 // Continue through the knee, the power position and the shrug.
 const along=phase(p,0,.5),drive=phase(p,.5,.84),raise=phase(p,.84,1)
 const d=phase(p,.5,1)
 const lean=54-13*along-38*drive-8*raise
 const y=-312-15*along+327*drive+41*raise
 const barY=141+57*sin(180*phase(p,0,.74))+39*sin(180*drive)+45*raise
 const drop=-46*raise
 const dz=Math.sqrt(length**2-dx**2-(barY-y-548*sin(lean))**2)
 const h=225+295*along
 const z=blend(h+dz-548*cos(lean),933,drive)+64*raise
 const b=stance({hip:[0,y,z],lean,drop,foot:s=>foot(s*e.x,0,0,21*raise,[s*(e.x+35),396,551],s*7)})
 const center=[0,barY,b.S(1)[2]-dz]
 const {knee,ankle,hip}=b.legs[1],joint=center[2]<knee[2]?ankle:hip
 const gap=barY-joint[1]-(knee[1]-joint[1])*(center[2]-joint[2])/(knee[2]-joint[2])
 if(center[2]<hip[2]&&gap<71)throw Error('Shin clearance '+gap)
 return {b,center,pole:[334,-136,-180]}
}
function turn(e,k){
 const {w,split,power,muscle,combo}=e,wide=w>440
 const u=phase(k,.09,.75),r=phase(k,.13,1)
 const lean=blend(-5,muscle?0:split?5:power||combo?10:19,r)
 const y=blend(41,muscle?0:split?-21:power||combo?-118:-191,r)
 const z=blend(997,muscle?936:split?688:power||combo?746:wide?438:452,r)
 const drop=blend(-46,wide?-32:-16,u),reach=wide?0:72*u
 const b=stance({hip:[0,y,z],lean,drop,reach,foot:s=>{
   if(split)return foot(s*e.x,(s>0?404:-801)*u,35*sin(180*u),21*(1-u)+(s<0?58*u:0),s>0?[177,600,655]:[-177,270,125],s*7)
   return foot(s*blend(e.x,muscle?e.x:188,u),0,muscle?0:35*sin(180*u),21*(1-(muscle?r:u)),[s*222,435,589],s*(7+8*u))
 }})
 const S=b.S(1),mid=add(S,[-197,201,-155]),top=wide?overhead(b,w,b.hip[1]+32):rack(b)
 const launch=pull(e,1)
 const start=add(S,[-197,launch.center[1]-launch.b.S(1)[1],launch.center[2]-launch.b.S(1)[2]])
 const p=phase(k,0,.36),q=phase(k,.36,.78)
 let center,pole
 if(k<.36){
   center=mix(start,mid,p)
   pole=mix(launch.pole,[580,-50,236],p)
 }else if(wide){
   const brow=add(S,[-197,205,345])
   center=k<.75?mix(mid,brow,phase(k,.36,.75)):mix(brow,top,phase(k,.75,1))
   pole=mix([580,-50,236],[482,-202,-314],q)
 }else{
   const turnPoint=add(S,[-197,178,42])
   center=k<.67?mix(mid,turnPoint,phase(k,.36,.67)):mix(turnPoint,top,phase(k,.67,1))
   pole=mix([580,-50,236],[135,465,46],q)
 }
 return {b,center,pole}
}
function comboFinish(e,k){
 const split=e.combo==='jerk',v=phase(k,0,.33),dip=split?sin(180*phase(k,.33,.58)):0
 const u=split?phase(k,.58,1):0,q=phase(k,split?.48:.35,1)
 const b=stance({hip:[0,-118*(1-v)-23*u-41*dip,746+189*v-132*dip-244*u],lean:10*(1-v)+4*u,reach:72*(1-q),drop:-16-17*q,
   foot:s=>split?splitLegs(blend(188,151,u),u,38*sin(180*u))(s):foot(s*188,0,0,0,[s*222,435,589],s*15)})
 return {b,center:pressPath(b,e.w,rack(b),q),pole:mix([135,465,46],[490,128,-312],phase(q,0,.29))}
}
function delivery(e,k){
 const b=stance({x:157,lean:2,drop:-16,reach:72*k})
 const S=b.S(1),p=phase(k,0,.63),q=phase(k,.63,1)
 return {b,center:mix(add(S,[-197,158+42*p,-285+337*p]),rack(b),q),pole:mix([544,272,30],[142,522,50],k)}
}
export function scene(e,t){
 const m=new Model(),{w,blocks,pullOnly,combo,drill}=e,start=e.start||0
 if(blocks){
   const {center}=pull(e,start)
   for(const s of both)stepBlock(m,s*771,center[1],center[2]-225,379,606)
 }
 const end=combo?.62:1
 const p=pullOnly?1:end*(start>.5?.28:.49)
 const {b,center,pole}=drill?delivery(e,t):t<=p?pull(e,blend(start,1,t/p)):t<=end?turn(e,phase(t,p,end)):comboFinish(e,phase(t,end,1))
 assert(center[2]>=224.99)
 return mount(m,b,t,center,w,pole,{head:-Math.min(28,b.lean*.58),radius:drill?102:225,half:drill?967:1100,limit:30})
}
