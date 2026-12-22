import {assert,Model,add,sub,X,Y,Z,mul,unit,cross,dot,spline,ortho,mix,avatar,both,rotate,arc,forward,sin,cos,blend,moveMeshes,swing,reachTo,dist,stance,freeLeg,solveLeg,draw,body,foot,legs,spec,clamp,from,ease,axis,sagittal,armDrive,lateral,airLeg} from './agent3-jump-motion.mjs'
import {openHands} from './agent3-pressups.mjs'
export const entries=[
 spec('burpee',119,11,'Palms and toes support the plank. Gather the feet under the hips and jump upward.',{kind:'up'}),
 spec('jump rope',162,9,'The rope leaves both grips and clears the toes during the jump.',{kind:'rope'},1.11),
]
function rope(m,t){
 const lift=160*(1-t*t),b=body([0,0,928+lift],4)
 legs(b,s=>foot(s*97,0,lift,-15*(1-t),5*s))
 const arms=both.map(s=>swing(b,s,axis(-10,s*19),axis(50,s*23),X,1))
 draw(m,b,arms,t,{hands:false})
 m.group='bar'
 const ends=arms.map(a=>{
   const axis=mul(a.rail,a.s)
   m.rod(add(a.hand,axis,-69),add(a.hand,axis,92),16.5,102)
   m.rod(add(a.hand,axis,79),add(a.hand,axis,103),20,73)
   return add(a.hand,axis,103)
 })
 const centre=mix(...ends,.5)
 const rho=1056
 const points=Array.from({length:49},(_,j)=>{
   const a=j*180/48
   return add(add(centre,X,ends[0][0]*cos(a)),arc(-180*t),rho*sin(a))
 })
 m.group='cable'
 m.tube(points,8,119,X,1,16,'rope')
 const slack=Math.min(...points.map(p=>p[2]))-8
 assert.ok(slack>0&&dist(points[0],ends[0])<.001&&dist(points.at(-1),ends[1])<.001)
 // Distance to each straight cable segment, including the middle of the loop.
 let gap=Infinity
 for(let j=1;j<points.length;j++){
    const a=points[j-1],v=sub(points[j],a),d=dot(v,v)
    for(const o of m.meshes)if(['body','leg','shorts','arm','shin'].includes(o.group))for(const p of o.verts){
       if(Math.abs(p[0]-a[0])>195||Math.abs(p[2]-a[2])>237)continue
       const q=add(a,v,clamp(dot(sub(p,a),v)/d))
       gap=Math.min(gap,dist(p,q)-8)
    }
 }
 m.audit.cordClearance=Math.min(110,gap)
 assert.ok(gap>0,'cord clearance '+t+' '+gap)
 m.audit.endpoints=ends
 m.audit.bottom=slack
 return m
}
function burpee(m,t){
 const tuck=from(t,0,.4),rise=from(t,.4,.7),jump=from(t,.7,1)
 const endY=1107
 const shoulderZ=621
 const h=blend(205+(shoulderZ-205)*869/1417,502,tuck)+135*sin(180*tuck)
 const hipY=blend(76+Math.sqrt(869**2-(h-205)**2),924,tuck)
 const angle=Math.acos((shoulderZ-h)/548)*180/Math.PI
 const lean=blend(angle,14,rise)-14*jump
 const hip=[0,blend(hipY,1089,rise),blend(h,929,rise)+310*jump*(2-jump)]
 const b=body(hip,lean)
 if(jump){
   b.legs=both.map(s=>airLeg(b,s,blend(9,2,jump),blend(-10,-2,jump),-33*jump,4))
 }else{
   legs(b,s=>{
     const x=blend(94,159,tuck)*s
     const f=foot(x,endY*ease(tuck),152*sin(180*tuck),-90*(1-tuck),6*tuck*s)
     const ankle=add(f.sole,f.normal,76)
     f.kneePole=add(hip,[s*(94+54*tuck),hip[2]-ankle[2],ankle[1]-hip[1]])
     return f
   })
 }
 const arms=both.map(s=>{
   if(t<=.455){
     const W=[s*282,1405+96*rise,63+b.S(s)[2]-621],S=b.S(s),v=sub(W,S),k=dist(W,S),axis=unit(v)
     const d=(322**2-267**2+k*k)/(2*k)
     const elbow=add(add(S,axis,d),ortho([s*.72,-1,.27],axis),Math.sqrt(322**2-d*d))
     const a=swing(b,s,sub(elbow,S),sub(W,elbow),X,1,0,[0,Math.sqrt(67**2-63**2),-63])
     assert.ok(dist(a.wrist,W)<.01,'wrist unreachable '+k)
     return a
   }
   const u=from(t,.455,1)
   return sagittal(b,s,blend(-12,159,u),blend(12,172,u),14,3)
 })
 draw(m,b,arms,t,{hands:t>.455,head:-lean*.22})
 if(t<=.455)openHands(m,arms,{width:282,H:b.S(1)[2]-621})
 const floor=Math.min(...m.meshes.filter(o=>['body','leg','shorts','shin','arm','hand'].includes(o.group)).flatMap(o=>o.verts.map(p=>p[2])))
 assert.ok(floor>-3,'floor '+floor)
 m.audit.floor=floor
 return m
}
export function scene({kind},t){
 const m=new Model()
 return kind==='rope'?rope(m,t):burpee(m,t)
}
