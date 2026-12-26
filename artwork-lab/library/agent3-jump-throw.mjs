// The medicine ball trajectory follows the hands to the release point.
// The second athlete in the passing drill uses a separately checked copy of the rig.
import {assert,Model,add,sub,X,Y,Z,mul,unit,cross,dot,spline,ortho,mix,avatar,both,rotate,arc,forward,sin,cos,blend,moveMeshes,swing,reachTo,dist,stance,freeLeg,solveLeg,draw,body,foot,legs,spec,clamp,from,ease,axis,sagittal,armsOn,press} from './agent3-jump-ball.mjs'
import {checkBody} from './athlete.mjs'
export const entries=[
 spec('backward medicine ball throw',142,13,'Both feet press through the floor. Swing from between the legs and release overhead behind the body.',{kind:'back'}),
 spec('catch and overhead throw',120,12,'Staggered feet. Throw from behind the head toward a partner.',{kind:'catch'},1.18),
 spec('medicine ball full twist',110,16,'Two athletes stand back to back. Turn the hips and shoulders together and meet at the side.',{kind:'twist'},1.21),
 spec('medicine ball scoop throw',116,12,'Start with the ball low in front. Drive the hips and release overhead at the peak of the jump.',{kind:'scoop'}),
 spec('one arm medicine ball slam',125,10,'The right hand supports the ball above the right shoulder and drives the release toward the floor.',{kind:'one'}),
 spec('overhead slam',119,10,'Both arms start at full extension. Release in front of the feet, following through with both hands.',{kind:'slam'}),
 spec('standing medicine ball overhead throw',108,10,'Feet planted at shoulder width. The ball passes above the head and travels forward.',{kind:'over'},1.19),
 spec('wood chop',173,13,'Both hands on the same dumbbell. Turn from high on one side to low on the other.',{kind:'wood'})
]
const yaw=([x,y,z],a)=>[x*cos(a)+y*sin(a),y*cos(a)-x*sin(a),z]
function turn(m,b,angle){
 const rot=(p,a)=>add(b.hip,yaw(sub(p,b.hip),a))
 moveMeshes(m,p=>rot(p,angle),['body','arm','hand','bar'])
 for(const o of m.meshes.filter(o=>o.group==='shorts').slice(0,2))o.verts=o.verts.map(p=>rot(p,angle*clamp((p[2]-b.hip[2]+115)/205)))
 m.pose.arms=m.pose.arms.map(a=>({...a,S:rot(a.S,angle),elbow:rot(a.elbow,angle),wrist:rot(a.wrist,angle),hand:rot(a.hand,angle),direction:yaw(a.direction,angle),rail:yaw(a.rail,angle)}))
 m.audit.hands=m.pose.arms.map(a=>a.hand)
 if(m.audit.ball)m.audit.ball=rot(m.audit.ball,angle)
}
function wood(m,t){
 const b=stance({x:235,lean:3+31*t,dy:-181*t,height:917-208*t})
 const h=add(b.S(1),[-197,452,blend(307,-375,t)])
 const R=X
 const arms=both.map(s=>reachTo(b,s,add(h,R,51*s),R,1,add(b.S(s),[390*s,-60,-321]),27))
 draw(m,b,arms,t,{hands:false})
 m.group='bar'
 m.rod(add(h,R,-165),add(h,R,165),16.5,145,'grip')
 for(const s of both){
   m.rod(add(h,R,s*109),add(h,R,s*172),82,82)
   m.rod(add(h,R,s*172),add(h,R,s*181),30,143)
 }
 turn(m,b,blend(-44,52,t))
 return m
}
function pair(m,t){
 const b=stance({x:223,lean:5,dy:311,height:897,foot:s=>foot(s*223,338,0,0,s*13)})
 const p=ease(t),c=add(b.hip,[248*p,451,-18+449+28*p])
 const angle=98*p
 press(m,b,c,t,{r:126})
 turn(m,b,angle)
 const q=new Model()
 const f=stance({x:216,lean:4,height:913})
 const arms=both.map(s=>{
   const target=add(f.hip,mix([s*209,442,413],s<0?[-128,552,508]:[-98,291,389],p))
   return reachTo(f,s,target,unit(cross(sub(target,f.S(s)),[173,-63,-384])),1,add(f.S(s),[173,-63,-384]))
 })
 draw(q,f,arms,t)
 turn(q,f,-84*p)
 checkBody(q)
 moveMeshes(q,([x,y,z])=>[-x,-y-311,z])
 for(const o of q.meshes){
   if(o.tag==='finger')o.tag='partner-finger'
   m.meshes.push(o)
 }
 m.lines.push(...q.lines)
 m.audit.partnerHands=q.pose.arms.map(a=>[-a.hand[0],-a.hand[1]-311,a.hand[2]])
 return m
}
export function scene({kind:k},t){
 const m=new Model()
 if(k==='wood')return wood(m,t)
 if(k==='twist')return pair(m,t)
 const back=k==='back',scoop=k==='scoop',up=back||scoop,one=k==='one',slam=k==='slam'||one,step=k==='catch'
 const release=from(t,slam?.62:.72,1),p=from(t,0,slam?.62:.72),v=ease(p)
 const lean=up?blend(back?62:68,back?-18:-10,v):slam?blend(-2,59,ease(t)):blend(-12,10,t)
 const h=up?blend(586,916,v)+122*from(t,.58,1):slam?blend(one?896:925,638,ease(t)):step?889:914
 const b=body([0,up?-187*(1-v):slam?-168*t:0,h],lean)
 const jump=up?112*from(t,.58,1):0
 legs(b,s=>foot(s*(up?287:188),one?-141*s:step?s*182:0,jump,up?-22*from(t,.56,1):0,s*9))
 const shoulder=add(b.S(1),X,-197)
 const a=up?blend(back?-19:1,back?191:175,v):slam?blend(172,47,v):blend(219,105,v)
 const d=up?blend(452,610,v):slam?one?557:612:blend(465,609,v)
 let c=add(shoulder,arc(a),d)
 if(one)c[0]=255-100*v
 const r=one?109:134
 const fly=release>0?(slam?mix(c,[one?181:0,936,r],release):add(c,[0,release*(up?(back?-580:-405):607),release*(up?319:151)-87*release**2])):null
 const pole=up?[284,-121,-267]:[310,67,-225]
 const opts={r,flying:fly,pole,bias:[0,-.09,-.11],spread:release*115}
 if(one){
   opts.one=1
   opts.other=s=>sagittal(b,s,-17-40*t,9-32*t,25,11)
   opts.bias=[1,-.22,-.47]
 }
 press(m,b,c,t,opts)
 return m
}
