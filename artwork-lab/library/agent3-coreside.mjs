import {Model,add,sub,X,Y,Z,mix,unit,len,mul,dot,spline,stance,avatar,swing,reachTo,both,rotate,moveMeshes,forward,sin,cos,dist,blend,eye,palms,freeLeg,solveLeg,assert,smooth,points,low,minZ,near,planted,flatLeg,entry,floor,elevate,frog,torso} from './agent3-corebase.mjs'
import {ballModel} from './agent3-supine.mjs'
import {reach} from './agent3-flexarms.mjs'
import {equipment} from './agent3-pressups.mjs'
import {leg} from '../character/figure.mjs'
import {ortho} from '../renderer/geometry.mjs'
export const entries=[
 ['clamshell','clam',107,29,'Side lying with bent knees. Keep ankles stacked while opening the upper knee.'],
 ['oblique crunches on the floor','curl',104,19,'Keep hips stacked and knees slightly bent. Lift the upper elbow toward the top hip.'],
 ['on your side quad stretch','quad',-82,29,'Lower knee bent for support. Draw upper ankle toward the glutes with the upper hand.'],
 ['side lying groin stretch','groin',98,25,'Lower knee bends forward for support. Upper hand follows the back of the raised knee.'],
 ['side lying floor stretch','long',-106,24,'Lower knee bends forward. Reach the opposite arm overhead and pull the wrist.'],
 ['side plank','plank',70,20,'Bottom forearm and outer shoe support the lift into a straight side plank.'],
 ['side plank with hip lift','dip',113,18,'Keep elbow, forearm and feet down. Lower the hip near the mat and raise it past alignment.'],
 ['copenhagen adduction','copen',112,14,'Support the top lower leg on the flat PG04 pad. Bottom forearm stays planted as the lower leg rises.']
].map(entry)
// The athlete faces +X on the right side. The right hip is below the left one.
export const sideV=([x,y,z])=>[y,-z,-x]
export const sidePoint=(hip,pitch,p)=>add(hip,rotate(sideV(p),pitch))
export function sideLeg(hip,s,u,v){
 const h=add(hip,Z,-s*94)
 const l=freeLeg(h,s,u,v,0,90)
 const axis=unit(v)
 const lateral=ortho(Z,axis)
 const toe=unit([axis[1],-axis[0],0]),normal=mul(axis,-1)
 const sole=add(l.ankle,normal,-76)
 return {...l,sole,toe,normal,tip:add(sole,toe,205),heel:add(sole,toe,-69)}
}
export function sideBody(m,hip,pitch,legs,armFn,t,headTilt=0){
 const map=p=>sidePoint(hip,pitch,sub(p,hip))
 const b={hip,lean:0,reach:0,drop:0,legs,S:s=>sidePoint(hip,pitch,[197*s,0,548])}
 const arms=both.map(s=>armFn(b,s))
 avatar(m,b,arms,t)
 moveMeshes(m,p=>{
  const q=map(p)
  q[2]-=headTilt*smooth((p[2]-hip[2]-580)/258)
  return q
 },['body'])
 for(const obj of m.meshes.filter(o=>o.group==='shorts').slice(0,2))obj.verts=obj.verts.map(map)
 m.audit={hands:arms.map(a=>a.hand),knees:legs.map(l=>l.knee),ankles:legs.map(l=>l.ankle),hip}
 return arms
}
const bent=(heading,elev=0)=>forward(elev,heading)
const level=(h,s,z)=>forward(Math.asin((z-h[2]+s*94)/869)*180/Math.PI)
export function scene({kind:k},t){
 const m=new Model(),clam=k==='clam',curl=k==='curl',quad=k==='quad',groin=k==='groin',long=k==='long',copen=k==='copen'
 const prop=['plank','dip','copen'].includes(k)
 const hip=[0,0,prop?copen?316+154*t:185+(k==='dip'?260:212)*t:183]
 const pitch=prop?Math.asin((355+197-hip[2])/548)*180/Math.PI:10+(curl?25*t:0)
 const legs=both.map(s=>{
   if(prop){
     const dir=level(hip,s,copen?(s===-1?495:78+249*t):s===1?77:227)
     return sideLeg(hip,s,dir,dir)
   }
   if(s===1||clam||curl){
     const a=clam||curl?43:67,el=s>0?-1:clam?41*t:0
     const F=bent(a,el),S=bent(-21,-el)
     return sideLeg(hip,s,F,S)
   }
   if(quad)return sideLeg(hip,s,bent(-5-8*t),bent(-124-29*t))
   if(groin)return sideLeg(hip,s,bent(35,38+42*t),bent(-36+65*t,31+39*t))
   const dir=level(hip,s,78)
   return sideLeg(hip,s,dir,dir)
 })
 const arms=sideBody(m,hip,pitch,legs,(b,s)=>{
   if(s===1){
     if(prop){
       const S=b.S(s),E=[0,S[1]-Math.sqrt(322**2-(S[2]-44)**2),44]
       return swing(b,s,sub(E,S),[267,0,-.8],Y,1)
     }
     if(long)return reach(b,s,[48,-1030,133],add(b.S(s),[229,-320,149]),Y)
     return swing(b,s,[.77,-1,-.04],[-.8,-1,.218],Y,1)
   }
   if(quad)return reach(b,s,add(legs[0].ankle,[-12,0,65]),add(b.S(s),[-249,350,-88]),X)
   if(groin)return reach(b,s,add(legs[0].knee,[-57,0,-42]),add(b.S(s),[231,329,0]),X)
   if(long)return reach(b,s,[0,-1079-72*t,169],add(b.S(s),[0,-321,-149]),X)
   if(curl)return reach(b,s,sidePoint(hip,pitch,[-127,46,765]),add(b.S(s),[328,-29,162]),X)
   return reach(b,s,add(hip,[56,0,174]),add(b.S(s),[-173,343,186]),X)
 },t,prop?0:161)
 if(long)moveMeshes(m,([x,y,z])=>[-x,y,z])
 const lows=Object.fromEntries(['body','leg','shorts','arm','hand','shin'].map(g=>[g,minZ(m,[g])]))
 m.audit.lows=lows
 if(copen)equipment(m,{bench:true,H:420},725)
 else floor(m,long?-1287:-1096,1085,1032)
 return m
}
