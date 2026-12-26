// Kneeling return, athletic passes and the medicine ball clean.
import {assert,Model,add,sub,X,Y,Z,mul,unit,cross,dot,spline,ortho,mix,avatar,both,rotate,arc,forward,sin,cos,blend,moveMeshes,swing,reachTo,dist,stance,freeLeg,solveLeg,draw,body,foot,legs,spec,clamp,from,ease,axis,sagittal,armsOn,press} from './agent3-jump-ball.mjs'
export const entries=[
 spec('chest push (multiple response)',69,13,'Knees and toes stay on a mat. Extend through the hips and throw to the wall.',{kind:'multi'}),
 spec('chest push (single response)',123,13,'Kneeling on the mat, lean and drive the ball forward. Shown before the hands return to the mat.',{kind:'single'}),
 spec('chest push from 3 point stance',118,12,'Right fingertips and both feet on the floor. Pick up the ball and take two steps into the throw.',{kind:'three'}),
 spec('chest push with run release',113,11,'Start low with the ball between both hands. Step forward and accelerate through the pass.',{kind:'runpass'}),
 spec('medicine ball chest pass',127,10,'Receive at chest level, then push the ball forward with both hands.',{kind:'chest'}),
 spec('medicine ball clean',124,14,'Grip the ball on the floor, then receive it in a squat before standing. Both feet grounded.',{kind:'clean'}),
 spec('return push from stance',118,10,'Receive in a low stance and extend through the hips and elbows for the return throw.',{kind:'catch'}),
 spec('wall ball shot',73,8,'Both feet flat in the squat. Drive the ball from the chest toward the high wall target.',{kind:'shot'})
]
function wall(m,d,h,mark){
 m.group='frame'
 m.block([0,d+26,h/2],[730,52,h],198,9,.3)
 if(mark){
   m.rod([0,d-4,h-262],[0,d,h-262],158,129)
   m.rod([0,d-9,h-262],[0,d-3,h-262],129,176)
 }
}
function kneel(m,b,t){
 b.legs=both.map(s=>freeLeg(add(b.hip,X,s*94),s,arc(blend(15,0,t)),arc(-90-Math.asin(147/435)*180/Math.PI),-90,0))
 m.group='base'
 m.block([0,-66,-7],[692,1280,14],202,5,.3)
}
export function scene({kind:k},t){
 const m=new Model(),multi=k==='multi',knees=multi||k==='single',clean=k==='clean',shot=k==='shot',run=k==='runpass',three=k==='three',moving=run||three,recv=k==='catch'
 const release=from(t,.76,1),v=from(t,0,.76),p=ease(v),q=from(t,0,.43)
 const spin=clean?sin(180*from(t,0,.68)):0,stand=from(t,.68,1)
 const lean=knees?blend(multi?1:7,multi?22:31,t):clean?blend(76,29,from(t,0,.68))-28*spin-26*stand:shot?31-32*p:moving?blend(three?95:52,22,q):recv?blend(34,4,p):blend(2,8,p)
 const height=knees?58+434*cos(blend(15,0,t)):clean?566+339*spin+357*stand:shot?blend(566,934,p):moving?blend(three?598.805211:725,908,q):recv?blend(652,926,p):906
 const y=knees?-434*sin(blend(15,0,t)):clean?-202+152*spin+202*stand:shot?blend(-176,0,p):moving?blend(three?0:-144,647,t):recv?blend(-148,0,p):0
 const b=body([0,y,height],lean)
 if(knees)kneel(m,b,t)
 else if(moving){
   legs(b,s=>{
     const stride=s===1?ease(from(t,.35,.92)):ease(from(t,0,.50))
     const z=s===1?151*sin(180*stride):145*sin(180*stride)+337*from(t,.61,1)
     return foot(s*157,blend(s===1?-92:134,s===1?689:328,stride),z,s===1?-21*(1-stride):-13-25*t,4*s)
   })
 }else legs(b,s=>foot(s*(clean?245:shot?222:184),k==='chest'?s*136:0,0,0,s*9))
 const shoulder=add(b.S(1),X,-197)
 if(clean){
   const floorOffset=156-566-548*cos(76)
   const c=add(shoulder,[0,blend(37,315,ease(from(t,0,.55))),blend(floorOffset,-62,ease(from(t,0,.58)))])
   return press(m,b,c,t,{r:156})
 }
 let near=[0,295,-75]
 if(recv)near=mix([0,569,-56],near,ease(from(t,0,.34)))
 if(moving)near=mix(three?[0,210,-412]:[0,191,-510],near,ease(from(t,.13,.40)))
 const reach=shot?[0,278,563]:[0,623,55]
 const pull=from(t,moving?.4:recv?.34:0,.76)
 const c=add(shoulder,mix(near,reach,ease(pull)))
 if(shot)c[1]+=83*sin(180*pull)
 if(three)c[2]=shoulder[2]+blend(139-598.805211-548*cos(95),-75,ease(from(t,.13,.40)))
 const inFlight=release>0?add(c,shot?[0,348*release,536*release]:[0,(multi?410:500)*release,115*release-53*release**2]):null
 if(multi)wall(m,1400,1643)
 if(shot)wall(m,910,2862,true)
 const opts={flying:inFlight,spread:release*114}
 if(three&&t<.22){
   opts.one=-1
   const u=from(t,0,.22)
   const a=sagittal(b,1,blend(-48,-14,u),blend(40,34,u),10,-2)
   opts.other=()=>a
 }
 press(m,b,c,t,opts)
 if(three&&t===0){
   const z=Math.min(...m.meshes.filter(o=>o.group==='hand').map(o=>Math.min(...o.verts.map(p=>p[2]))))
   assert.ok(Math.abs(z)<.6,'hand contact '+z)
 }
 if(knees){
   const z=Math.min(...m.meshes.filter(o=>['leg','shin'].includes(o.group)).map(o=>Math.min(...o.verts.map(p=>p[2]))))
   assert.ok(z>=-2&&z<=.2,'mat contact '+z)
   m.audit.matGap=z
 }
 return m
}
