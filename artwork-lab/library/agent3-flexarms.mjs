// Millimetres. Guide steps and shipped references at these exact IDs.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,dot,len,unit,mix,ortho,cross,spline} from '../renderer/geometry.mjs'
import {stance,avatar,both,swing,rest,rotate,arc,reachTo,dist,blend,moveMeshes,cos,sin,eye,forward} from './athlete.mjs'
import {freeLeg} from './agent3-pilot.mjs'

export const entries=[
 {"id":"arm circles","k":2,"view":{"yaw":158,"elevation":7},"support":"Feet planted. Straight arms describe opposite points on a 300 mm circle at shoulder level."},
 {"id":"chest and front of shoulder stretch","k":9,"view":{"yaw":128,"elevation":14},"support":"Both grips travel with one straight mobility stick from in front of the thighs to overhead and back."},
 {"id":"dynamic back stretch","k":12,"view":{"yaw":110,"elevation":5},"support":"Feet and shoulders remain aligned as straight arms swing up in front."},
 {"id":"dynamic chest stretch","k":13,"view":{"yaw":170,"elevation":18},"support":"Straight arms sweep apart from the midline, both soles grounded."},
 {"id":"elbow circles","k":14,"view":{"yaw":146,"elevation":11},"support":"Both hands fold toward the shoulder caps. Elbows circle together."},
 {"id":"round the world shoulder stretch","k":40,"view":{"yaw":16,"elevation":12},"support":"Wide overhand grip on a mobility stick. The arms sweep up from behind the hips."},
 {"id":"shoulder circles","k":50,"view":{"yaw":121,"elevation":10},"support":"Feet fixed and arms relaxed. Shoulders travel from forward and down to up and back."},
 {"id":"shoulder raise","k":51,"view":{"yaw":164,"elevation":9},"support":"Both soles planted and forearms relaxed as the shoulders rise."},
 {"id":"wrist circles","k":78,"view":{"yaw":169,"elevation":16},"support":"Arms extended parallel to the floor. Open hands rotate around the wrists."}
]

// Mobile version of the open palm used on the mat. Same wrist, loft, five digits and white material.
export function open(m,arms){
 m.meshes=m.meshes.filter(o=>o.group!=='hand')
 m.lines=m.lines.filter(o=>o.group!=='hand')
 m.group='hand'
 for(const {s,wrist:w,rail:r,direction:d,palm:p} of arms){
  const u=mul(r,s*p),v=mul(unit(cross(r,d)),p)
  const q=(x,y,z=0)=>{
    if(arms[0].curl&&y>65){
      const theta=(y-65)/73
      return add(add(add(w,u,x),d,65+73*Math.sin(theta)),v,z-73*(1-Math.cos(theta)))
    }
    return add(add(add(w,u,x),d,y),v,z)
  }
  m.skin(spline([[-13,21,16],[0,29,21],[24,34,20],[57,43,16],[77,42,13],[89,37,8]].map(([y,b,h])=>[...q(0,y),b,h])),u,v,255,.8)
  for(let j=0;j<4;j++){
    const L=[159,172,166,151][j],x=21*(j-1.5)
    m.tube(spline([[74,11],[89,10],[L-30,10],[L-7,8],[L,3]].map(([y,b])=>[...q(x*(1+(y-74)*.0014),y,-.045*(y-74)),b])),10,255,u,.88,16,'finger')
  }
  m.tube(spline([[-25,27,17],[-39,44,15],[-52,62,12],[-59,81,10],[-62,85,5]].map(([x,y,r])=>[...q(x,y,-7),r])),11,255,v,.9,16,'finger')
  m.line([q(-26,38,13),q(-23,52,15),q(-18,70,12)],4)
 }
}
export const near=(a,b,tol=.001)=>assert.ok(Math.abs(a-b)<tol,'contact '+a+' vs '+b)
export const level=b=>{for(const l of b.legs){near(l.heel[2],0);near(l.tip[2],0)}}
// Arm to arbitrary point, with hand axis continuing the forearm. No rigid rail constrains it.
export function reach(b,s,h,pole,axis=X,palm=1){
 const S=b.S(s),d=dist(S,h),u=unit(sub(h,S)),p=ortho(sub(pole,S),u)
 assert.ok(d<656.001&&d>145,'arm reach '+d)
 const a=(d*d+322**2-334**2)/(2*d)
 const E=add(add(S,u,a),p,Math.sqrt(Math.max(0,322**2-a*a)))
 const arm=swing(b,s,sub(E,S),sub(h,E),axis,palm)
 near(dist(h,arm.hand),0)
 return arm
}
export function send(m,b,arms,t,{head=0,hands=true,ground=true,audit={}}={}){
 if(ground)level(b)
 avatar(m,b,arms,t,{head})
 if(hands)open(m,arms)
 m.audit={feet:b.legs.map(l=>l.sole),hands:arms.map(a=>a.hand),elbows:arms.map(a=>a.elbow),...audit}
 return m
}
export function scene({k},t){
 const m=new Model(),stick=k===9||k===40
 const b=stance({x:stick?99:k===14?118:160,reach:k===50?28*cos(180*t):0,drop:k===50?15-64*t:k===51?5-58*t:0})
 const arms=both.map(s=>{
   if(k===2){
     const u=[.973*s,.22*sin(180*t),.22*cos(180*t)]
     return swing(b,s,u,u,Y,-s)
   }
   if(k===78){
     const u=[s,.015,0],v=[s,.45*sin(180*t),.45*cos(180*t)]
     return swing(b,s,u,u,Y,-s,0,v)
   }
   if(stick){
     const a=k===9?19+184*t:-19-116*t,dx=k===9?155:248
     const h=add(add(b.S(s),X,dx*s),arc(a),Math.sqrt(645**2-dx**2))
     return reachTo(b,s,h,X,k===9?1:-1,add(b.S(s),[s*155,sin(a-23)*300,-cos(a-23)*300]),28)
   }
   if(k===12){
     const u=arc(8+166*t)
     return swing(b,s,add(u,X,s*.11),u,X,1)
   }
   if(k===13){
     const f=forward(1,s*(-17.6+117*t))
     return swing(b,s,f,f,Z,-s,0,forward(1,s*(99.4*t)))
   }
   if(k===14){
     const a=20*cos(180*t),u=forward(a,s*(80-19*sin(180*t)))
     const v=add(mul(u,-cos(27)),ortho(Z,u),sin(27))
     const a0=swing(b,s,u,v,ortho(cross(Z,u),u),1,0,add(mul(u,-cos(6)),ortho(Z,u),-sin(6)))
     a0.curl=true
     return a0
   }
   return rest(b,s)
 })
 if(stick){
   const h=arms[1].hand
   near(dist(arms[0].hand,[-h[0],h[1],h[2]]),0)
   m.group='bar'
   m.rod([-628,h[1],h[2]],[628,h[1],h[2]],16,125,'mobility-stick')
   for(const s of both)m.rod([s*614,h[1],h[2]],[s*637,h[1],h[2]],18,72)
 }
 const out=send(m,b,arms,t,{hands:!stick,audit:{shoulders:arms.map(a=>a.S)}})
 if(stick){
   const [,y,z]=arms[1].hand
   const gap=Math.min(...m.meshes.filter(o=>['body','leg','shorts'].includes(o.group)).flatMap(o=>o.verts.map(p=>Math.hypot(y-p[1],z-p[2])-16)))
   assert.ok(gap>0,'pole clearance '+gap)
   out.audit.gap=gap
 }
 return out
}
