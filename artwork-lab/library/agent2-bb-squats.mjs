// Squat variants use the local guide by ID. The safety bar is a cambered padded yoke.
// https://www.roguefitness.com/theindex/movement-library/why-every-athlete-can-benefit-from-the-safety-squat-bar
// https://www.roguefitness.com/sb-1-rogue-safety-squat-bar
import assert from 'node:assert/strict'
import {Model,add,X,Y,Z,mix,unit,sub,len,cross} from '../renderer/geometry.mjs'
import {stance,avatar,both,blend,cos,sin,reachTo,rotate,swing} from './athlete.mjs'
import {checkIron,bar} from './iron.mjs'
import {flat} from './agent2-bb-support.mjs'
import {family,phase,mount,back,foot} from './agent2-bb-core.mjs'
export const entries=family([
 ['front squat',146,17,{crossed:true}],
 ['kneeling jump squat',55,15,{kneel:true,jump:true}],
 ['kneeling squat',58,13,{kneel:true}],
 ['one leg barbell squat',54,12,{leg:true}],
 ['safety bar squat',132,19,{yoke:true}],
 ['squat with plate movers',147,19,{plate:true}],
 ['weighted jump squat',47,10,{jump:true}],
 ['weighted sissy squat',142,14,{sissy:true}],
 ['zercher squat',130,16,{zercher:true}]
])
function kneel(m,jump,t){
 const x=145,h=56,r=Math.sqrt(434**2-(x-94)**2)
 const tilt=jump?63*(1-phase(t,0,.37)):63*t
 const kneeY=0
 const k=jump?phase(t,.37,1):0,d=sin(180*k)
 const hip=mix([0,-r*sin(tilt),h+r*cos(tilt)],[0,-185,465],k)
 hip[2]+=265*d
 const b=stance({hip,lean:tilt*.44+28*k,foot:s=>{
   const a=180*(1-k),normal=rotate(Z,a),toe=rotate(Y,a)
   const ankle=[s*x,blend(-435,0,k),blend(h,76,k)+279*d]
   return {normal,toe,sole:add(ankle,normal,-76),kneePole:[s*x,481*k,h+443*k]}
 }})
 if(!k)for(const l of b.legs)assert(Math.abs(l.knee[2]-56)<.01)
 m.group='support'
 m.block([0,-257,-9],[718,1190,18],171,9)
 return b
}
function single(m,t){
 const h=452
 flat(m,-627,true)
 return stance({hip:[0,-43*t,853-277*t],lean:6+14*t,foot:s=>s===1?
   foot(145,333,0,0,[210,667,680],7):foot(-133,-766,h,71,[-133,295,57],-3)})
}
// The shaft bears on the deltoids. The two hands cross to the other side.
function crossed(m,b,t){
 const center=add(b.S(1),[-197,13,65])
 const arms=both.map(s=>reachTo(b,s,add(center,X,s>0?-84:61),X,1,add(b.S(s),[s*221,493,67]),s<0?33.5:26.5))
 bar(m,arms)
 avatar(m,b,arms,t,{head:-b.lean*.6})
 checkIron(m)
 return m
}
function zercher(m,b,t){
 const arms=both.map(s=>swing(b,s,rotate([s*.04,.84,-.54],b.lean),rotate([-s*.45,.09,.91],b.lean),rotate(Y,b.lean),s))
 const c=add(arms[0].elbow,rotate([0,-52,92],b.lean))
 c[0]=0
 const start=m.meshes.length
 bar(m,both.map(s=>({s,hand:add(c,X,s*215),rail:X})))
 m.meshes=m.meshes.filter((o,i)=>i<=start||o.tag!=='grip')
 for(const a of arms){
   for(const p of [a.S,a.wrist]){
     const v=unit(sub(p,a.elbow)),offset=sub(c,a.elbow)
     offset[0]=0
     const gap=len(cross(v,offset))
     assert(gap>=48&&gap<=83,'Zercher fold '+gap)
   }
 }
 avatar(m,b,arms,t,{head:-b.lean*.56})
 return m
}
function yoke(m,b,t){
 const p=(x,y,z)=>add(b.hip,rotate([x,y,z],b.lean))
 const top=p(0,-95,618),sleeve=p(0,39,478)
 // Reuse the lab sleeve, collars and plate geometry. Replace the straight inner shaft.
 const start=m.meshes.length
 bar(m,both.map(s=>({s,hand:add(sleeve,X,s*300),rail:X})),{half:1150})
 m.meshes=m.meshes.filter((o,i)=>i<start||o.tag!=='grip')
 m.rod(add(top,X,-527),add(top,X,527),19,171)
 m.rod(add(top,X,-190),add(top,X,190),55,86)
 const arms=both.map(s=>{
   m.tube([add(top,X,s*521),add(top,X,s*555),add(sleeve,X,s*613),add(sleeve,X,s*705)],20,172)
   const at=(y,z)=>p(s*158,y,z)
   m.tube([at(-96,615),at(-28,634),at(58,628),at(141,583),at(166,524)],52,93)
   const high=at(174,539),low=at(270,288),axis=unit(sub(high,low))
   m.rod(high,low,16.5,138,'grip')
   m.rod(add(low,axis,3),add(low,axis,-28),20,73)
   return reachTo(b,s,mix(high,low,.57),axis,s,add(b.S(s),[s*179,65,-422]),29)
 })
 avatar(m,b,arms,t,{head:-b.lean*.57})
 checkIron(m)
 return m
}
function sissy(m,t){
 // Handled weight plate, inspired by Technogym's urethane free weights.
 // https://www.technogym.com/en-GB/product/urethane-plate_FD-UP.html
 // Catalogued as barbell. The guide specifies a plate held at the chest and an upright support.
 const tilt=35*t,heel=34*t,shin=44*t+4
 const b=stance({hip:[0,205*(1-cos(heel))+76*sin(heel)+435*sin(shin)-430*sin(tilt),
   205*sin(heel)+76*cos(heel)+435*cos(shin)+430*cos(tilt)],lean:-tilt,foot:s=>foot(s*150,0,0,heel,[s*174,518,541])})
 const p=(x,y,z)=>add(b.hip,rotate([x,y,z],b.lean)),axis=rotate(Y,b.lean),c=p(16,136,353)
 const rail=[-508,215,1316-233*t]
 m.group='support'
 m.rod([-508,215,54],[-508,215,1671],17,142,'grip')
 m.block([-508,215,29],[198,573,58],139,14)
 const ax=d=>add(c,axis,d)
 m.group='bar'
 m.rod(ax(-19),ax(19),87,77)
 m.rod(ax(19),ax(23),68,111)
 const circle=(a,r)=>add(c,rotate([-cos(a)*r,0,sin(a)*r],b.lean))
 for(const s of both){
   m.tube(Array.from({length:25},(_,i)=>circle(90*s+(i-12)*5,154)),17,81,axis)
   m.skin([[58,68],[72,127],[82,132],[107,112],[132,74],[149,32]].map(([h,r])=>[...circle(90*s,h),r,19]),X,axis,77,.36,36)
 }
 const mirror=add(c,X,-136),up=rotate(Z,b.lean)
 m.rod(add(mirror,up,-80),add(mirror,up,80),16.5,81)
 m.rod(ax(26),ax(31),39,70)
 m.rod(ax(31),ax(32),22,162)
 // The outer edge is cradled by the working hand.
 const handle=add(c,X,136),railDir=rotate(Z,b.lean)
 m.rod(add(handle,railDir,-79),add(handle,railDir,79),16.5,81,'grip')
 const arms=[reachTo(b,-1,rail,Z,1,[-503,-180,1104],30),
   reachTo(b,1,handle,railDir,-1,add(b.S(1),rotate([338,312,-472],b.lean)),31)]
 avatar(m,b,arms,t,{head:tilt*.56})
 checkIron(m)
 return m
}
export function scene(e,t){
 const m=new Model()
 if(e.sissy)return sissy(m,t)
 const u=e.jump?1-t:t,x=e.plate?287:e.crossed?177:174
 const high=e.plate?915:935,d=e.crossed?190:e.plate?232:241
 const b=e.kneel?kneel(m,e.jump,t):e.leg?single(m,t):stance({
   hip:[0,-d*u,blend(high,e.jump?621:e.plate?491:454,u)+(e.jump?281*t:0)],
   lean:(e.crossed?21:e.yoke?28:e.jump?22:31)*u,reach:e.crossed?80:0,drop:e.crossed?-12:0,
   foot:s=>foot(s*x,0,e.plate&&s>0?36:e.jump?194*t:0,e.jump?32*t:0,[s*(x+(e.plate?232:95)),453,621],s*(e.plate?26:11))})
 if(e.crossed)return crossed(m,b,t)
 if(e.yoke)return yoke(m,b,t)
 if(e.zercher)return zercher(m,b,t)
 if(e.plate){
   m.group='support'
   const p=h=>[x,43,h]
   m.rod(p(1),p(34),222,88)
   m.rod(p(34),p(36),173,117)
   m.rod(p(36),p(37),33,60)
 }
 return mount(m,b,t,back(b),e.jump?387:399,[365,-234,-466],{radius:e.jump?126:e.kneel?163:206})
}
