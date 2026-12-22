import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,unit,dot,ortho,spline,rad,len,cross,mix} from '../renderer/geometry.mjs'
import {avatar,both,rotate,swing,arc,sin,cos,dist,stance,rest,forward,moveMeshes,reachTo,blend,eye} from './athlete.mjs'
import {solveLeg} from '../character/articulated.mjs'
import {freeLeg,barFrame,bandHandle} from './agent3-pilot.mjs'
import {equipment,openHands} from './agent3-pressups.mjs'
import {box,dumbbell,bar} from './iron.mjs'
import {batch,finish,torso,close,footIK,xyz,frame,wrap,flat,webbing} from './agent3-contact.mjs'
import {scene as press} from './agent3-pressups.mjs'
import {disc,bell} from './agent3-carry.mjs'
import {recline,ballModel} from './agent3-supine.mjs'

export const entries=batch([
 ['weighted plank','hold',115,20,'Forearms and toes support an isometric hold. A plate rests across the upper back.',{still:true}],
 ['weighted push up','load',122,16,'A plate stays on the upper back. Both hands and toes stay on the ground.'],
 ['single arm push up','one',128,24,'Weight on the right palm, other hand against the lower back. The toes form a wide base.'],
 ['plyo push up','plyo',116,12,'Drive up from the bottom. The toes pivot and both palms leave the mat.'],
 ['drop push','drop',162,15,'Push off two raised blocks and land on the floor between them with bent arms.'],
 ['clock push up','clock',134,46,'Push away, rotate thirty degrees about the feet and land facing the new direction.'],
 ['pushups (close and wide hand positions)','width',156,25,'Show the close and wide supports, changing hand spacing at the top between repetitions.'],
 ['body tricep press','bar',52,17,'Take a shoulder-width grip on the fixed rack rail. Both elbows bend as the forehead approaches the rail.'],
 ['body up','up',129,19,'From forearms and toes, press both palms into the floor and raise both elbows.'],
 ['butt ups','pike',119,14,'Keep forearms and toes fixed on the mat. Flex at the hips to lift the pelvis.']
])
function loaded(k,t){
 const m=press({cfg:k==='hold'?{plank:true,width:197}:{width:279,low:198}},t)
 const up=forward(m.audit.pitch),normal=forward(m.audit.pitch+90)
 const pivot=add(m.pose.hip,up,385)
 const skin=xyz(m,['body']).map(p=>sub(p,pivot)).filter(p=>Math.hypot(p[0],dot(p,up))<159)
 const h=Math.max(...skin.map(p=>dot(p,normal)))
 const center=add(pivot,normal,h+25)
 disc(m,center,normal,166,16)
 m.audit.plate=center
 close(Math.min(...skin.map(p=>dot(sub(add(pivot,p),center),normal)*-1-25)))
 return m
}
export function lineBody(z,w=94,B=0){
 const a=Math.asin((z-205-B)/Math.sqrt(1417**2-(w-94)**2))/rad
 const d=(w-94)/869,l=Math.sqrt(869**2-(w-94)**2)
 const hip=add([0,76,205+B],forward(a),l)
 const b=torso(hip,90-a)
 b.legs=both.map(s=>{
   const thigh=add(mul(forward(a),-l/869),X,s*d)
   const leg=freeLeg(add(hip,X,s*94),s,thigh,thigh,-90)
   close(leg.tip[2],B)
   return leg
 })
 return b
}
function single(t){
 const b=lineBody(639-392*t,316),m=new Model()
 const active=flat(b,1,[201,1310,63],[.31,-1,.1])
 const hand=add(add(b.hip,rotate(Z,b.lean),141),forward(180-b.lean),154)
 const idle=reachTo(b,-1,add(hand,X,-17),Y,1,add(b.S(-1),[-340,-432,357]),28)
 const arms=[idle,active]
 wrap(m,b,arms,t,-9)
 const hands=m.meshes.filter(o=>o.group==='hand'),lines=m.lines.filter(o=>o.group==='hand')
 openHands(m,[active],{width:205})
 m.meshes.push(...hands.slice(0,hands.length/2))
 m.lines.push(...lines.slice(0,lines.length/2))
 return finish(m)
}
function air(k,t){
 const clock=k==='clock',width=k==='width',drop=k==='drop'
 const u=clock?Math.max(0,Math.min(1,(t-.25)*2)):t
 const change=Math.max(0,Math.min(1,(t-.375)*4))
 const w=drop?452-254*(1-(1-t)**2):width?135+268*change:246
 const power=clock?Math.sin(Math.PI*u):Math.sin(Math.PI*t)
 const h=drop?187*(1-t)+145*power:width?74*sin(180*change):clock?130*power:184*t*t
 const depth=drop?t*t:clock?1-Math.min(t*4,1):width?.61*sin(Math.min(1,Math.min(t,1-t)/.375)*180)**2:1-t
 const c={width:w,offset:width?-111:-102,H:h,low:218,flare:drop?.34:w<165?.38:.63}
 const m=press({cfg:c},depth)
 if(clock){
   const f=p=>eye(p,Z,u*30)
   moveMeshes(m,f)
   m.audit.hands=m.audit.hands.map(f)
   m.audit.heading=u*30
 }
 if(drop){
   const y=76+Math.sqrt(1417**2-(187+63+Math.sqrt(585**2-(452-197)**2-102**2)-205)**2)-102
   for(const [x,v,z] of xyz(m,['arm','hand']))if(z<186.8&&Math.abs(v-y-65)<158)assert.ok(Math.abs(x)<347,'Block clearance '+[x,v,z])
   equipment(m,{blocks:true,width:452,H:187},y)
 }else if(!clock){
    m.group='base'
    m.block([0,901,-6],[1094,2123,12],211,5,.16)
 }
 m.audit.palmHeight=h
 return m
}
function triceps(t){
 const m=new Model(),h=1280,y=1524
 const b=lineBody(1080+288*(1-t))
 const arms=both.map(s=>reachTo(b,s,[s*211,y,h],X,1,add(b.S(s),[s*120,300,-450]),18))
 wrap(m,b,arms,t,0)
 frame(m,y,1)
 m.group='bar'
 m.rod([-584,y,h],[584,y,h],16.5,72)
 for(const s of both)m.block([s*544,y,h],[59,63,76],98,7)
 return finish(m,{bar:[0,y,h]})
}
function forearms(k,t){
 const m=new Model(),up=k==='up'
 const ey=76+Math.sqrt(1417**2-164**2)
 const angle=up?0:26*t
 const y=ey-322*sin(angle),z=47+322*cos(angle)
 const r=Math.hypot(y-76,z-205)
 const p=(Math.atan2(z-205,y-76)+Math.acos(Math.min(1,(r*r+869**2-548**2)/(2*r*869))))/rad
 const hip=add([0,76,205],forward(p),869)
 const b=up?lineBody(369+183*t):torso(hip,90-Math.atan2(z-hip[2],y-hip[1])/rad)
 if(!up)b.legs=both.map(s=>freeLeg(add(hip,X,s*94),s,mul(forward(p),-1),mul(forward(p),-1),-90))
 const arms=both.map(s=>{
    const W=[s*197,ey+Math.sqrt(267**2-13**2),34+22*(up?t:0)]
    const S=b.S(s),d=dist(S,W),axis=unit(sub(W,S)),a=(322**2-267**2+d*d)/(2*d)
    const E=add(add(S,axis,a),ortho([0,-1,-1],axis),Math.sqrt(322**2-a*a))
    const F=sub(W,E)
    const arm=swing(b,s,sub(E,S),F,X,1,0,add(unit(F),[0,0,-.35]))
    close(dist(arm.wrist,W))
    return arm
 })
 wrap(m,b,arms,t,-15-angle)
 openHands(m,arms,{width:197,plank:true})
 for(const o of m.meshes.filter(o=>o.group==='arm'))for(const v of o.verts)v[2]=Math.max(v[2],0)
 equipment(m,{plank:true},0)
 return finish(m,{elbows:arms.map(a=>a.elbow)})
}
export function scene({kind:k},t){
 if(k==='load'||k==='hold')return loaded(k,t)
 if(k==='one')return single(t)
 if(k==='bar')return triceps(t)
 if(k==='up'||k==='pike')return forearms(k,t)
 return air(k,t)
}
