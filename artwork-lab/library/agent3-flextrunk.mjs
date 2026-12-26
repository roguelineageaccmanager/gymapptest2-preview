// Millimetres. Guide steps and shipped references at these exact IDs.
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,dot,len,unit,mix,ortho,cross,spline} from '../renderer/geometry.mjs'
import {stance,avatar,both,swing,rest,rotate,arc,reachTo,dist,blend,moveMeshes,cos,sin,eye,forward} from './athlete.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {open,send,reach,near,level} from './agent3-flexarms.mjs'
export const entries=[
 {"id":"elbows back","k":15,"view":{"yaw":23,"elevation":13},"support":"Hands stay at the small of the back as both elbows draw inward."},
 {"id":"isometric chest squeezes","k":21,"view":{"yaw":149,"elevation":14},"support":"Palms press together at chest height with the fingers forward. Both views show the hold.","still":true},
 {"id":"knee circles","k":25,"view":{"yaw":147,"elevation":18},"support":"Both heels planted under a narrow stance. Bent knees circle across the midline."},
 {"id":"middle back stretch","k":31,"view":{"yaw":148,"elevation":13},"support":"Both hands on the waist and feet planted through alternating torso turns."},
 {"id":"overhead stretch","k":34,"view":{"yaw":139,"elevation":7},"support":"Hands travel together above the head. Extend through the trunk without lifting the heels."},
 {"id":"standing biceps stretch","k":57,"view":{"yaw":28,"elevation":12},"support":"Joined hands travel up behind the back. Both heels stay down."},
 {"id":"standing lateral stretch","k":63,"view":{"yaw":153,"elevation":9},"support":"Right hand on hip. Left hand behind the head as the torso bends right."},
 {"id":"standing pelvic tilt","k":64,"view":{"yaw":98,"elevation":8},"support":"Soft knees and hands at the waist. Pelvis shifts forward under a stable upper body."},
 {"id":"standing toe touches","k":66,"view":{"yaw":115,"elevation":10},"support":"Both heels and toes stay down as the hips move back and the torso folds over straight legs."},
 {"id":"stomach vacuum","k":68,"view":{"yaw":118,"elevation":11},"support":"Hands stay on the hips. The abdomen draws inward while the rib cage stays high."},
 {"id":"upper back stretch","k":73,"view":{"yaw":120,"elevation":13},"support":"Hands pressed together in front. Shoulders draw forward as the back rounds."},
 {"id":"upward stretch","k":75,"view":{"yaw":157,"elevation":8},"support":"Palms face in and meet above the head as the arms reach upward."}
]

// Wrist-target IK with an independent palm vector and a free elbow pole.
export function wrist(b,s,w,dir,pole,axis=X,palm=1){
 const S=b.S(s),d=dist(S,w),u=unit(sub(w,S)),p=ortho(sub(pole,S),u)
 assert.ok(d<589.001&&d>55,'wrist reach '+d)
 const a=(d*d+322**2-267**2)/(2*d)
 const E=add(add(S,u,a),p,Math.sqrt(Math.max(0,322**2-a*a)))
 const arm=swing(b,s,sub(E,S),sub(w,E),axis,palm,0,dir)
 near(dist(w,arm.wrist),0)
 return arm
}
export function waist(b,s){
 const h=add(b.hip,[s*173,31,104])
 return reach(b,s,h,add(b.S(s),[s*260,-195,-301]),Y,-s)
}
export function turn(m,b,axis,angle){
 const P=b.hip
 const fn=(p,q=1)=>add(P,eye(sub(p,P),axis,angle*q))
 moveMeshes(m,p=>fn(p,Math.min(1,Math.max(0,(p[2]-P[2]-54)/315))),['body'])
 moveMeshes(m,p=>fn(p),['arm','hand'])
 m.audit.turn=angle
 m.audit.hands=m.pose.arms.map(a=>fn(a.hand))
 m.audit.elbows=m.pose.arms.map(a=>fn(a.elbow))
}
export function scene({k},t){
 const m=new Model()
 const dy=k===66?-160*t:k===64?-50+86*t:k===25?-85:k===73?-40*t:0
 const lean=k===66?109*t:k===64?6-12*t:k===73?8*t:k===25?12:k===68?-3*t:0
 const x=k===25?92:k===63?213:151
 const b=stance({x,turn:k===25?2:8,dy,lean,height:k===64?891:k===25?862:undefined,drop:k===75?-34*t:k===73?0:0,reach:k===73?54*t:0})
 if(k===25)for(const l of b.legs){
    const c=mix(l.hip,l.ankle,.5),a=unit(sub(l.ankle,l.hip)),v=ortho([.55*cos(180*t),1,0],a)
    const d=dist(l.hip,l.ankle),h=(434**2-435**2+d*d)/(2*d)
    l.knee=add(add(l.hip,a,h),v,Math.sqrt(434**2-h**2))
 }
 const arms=both.map(s=>{
   if(k===15)return reach(b,s,add(b.hip,[s*103,-143,135]),add(b.S(s),[s*(410-371*t),-207-189*t,-275]),X,1)
   if(k===21){
     const w=add(b.S(s),[-s*177,338,-167])
     return wrist(b,s,w,forward(12),add(b.S(s),[-s*85,119,-287]),Z,-s)
   }
   if(k===34||k===75||k===57||k===73){
     const a=k===34?116+65*t:k===75?146+43*t:k===57?-22-29*t:75+21*t
     const d=arc(a),h=add(b.S(s),[-s*177,0,0])
     const w=add(h,d,k===73?544+16*t:560)
     return wrist(b,s,w,d,add(b.S(s),[s*187,100,-18]),arc(a+90),-s)
   }
   if(k===63&&s<0)return reach(b,s,add(b.S(s),[124,-104,207]),add(b.S(s),[-180,141,289]),Y,1)
   if(k===63){
     const root=add(b.hip,eye(sub(b.S(s),b.hip),Y,29*t))
     const a=waist({...b,S:()=>root},s)
     for(const key of ['S','elbow','hand','wrist'])a[key]=add(b.hip,eye(sub(a[key],b.hip),Y,-29*t))
     for(const key of ['direction','rail'])a[key]=eye(a[key],Y,-29*t)
     return a
   }
   if(k===66)return swing(b,s,[s*(.18-.235*t),.22-.461*t,-1],[s*(.045-.10*t),.19-.431*t,-1],Y,-s)
   if(k===31)return reach(b,s,add(b.hip,[s*181,15,144]),add(b.S(s),[s*290,-218,-325]),Y,-s)
   return waist(b,s)
 })
 send(m,b,arms,t,{head:k===66?7*t:k===73?18*t:0,audit:{hips:b.hip,knees:b.legs.map(l=>l.knee)}})
 if(k===66){
    const floor=Math.min(...m.meshes.filter(o=>o.group==='hand').flatMap(o=>o.verts.map(p=>p[2])))
    assert.ok(floor>0,'Fingertip height '+floor)
    m.audit.fingerHeight=floor
 }
 if(k===31)turn(m,b,Z,31-62*t)
 if(k===63)turn(m,b,Y,29*t)
 if(k===68){
   const f=p=>{
     const h=p[2]-b.hip[2],amount=38*t*Math.max(0,1-((h-208)/151)**2)**2*Math.max(0,Math.min(1,(p[1]+13)/93))
     return add(p,Y,-amount)
   }
   moveMeshes(m,f,['body'])
   m.audit.retraction=t*38
 }
 return m
}
