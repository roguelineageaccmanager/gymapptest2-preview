import {Model,add,sub,X,Y,Z,mix,unit,len,mul,dot,spline,stance,avatar,swing,reachTo,both,rotate,moveMeshes,forward,sin,cos,dist,blend,eye,palms,freeLeg,solveLeg,assert,smooth,points,low,minZ,near,planted,flatLeg,entry,floor,elevate,frog,torso} from './agent3-corebase.mjs'
import {ballModel} from './agent3-supine.mjs'
import {reach,open} from './agent3-flexarms.mjs'
import {armTo,grounded} from './agent3-corekneel.mjs'
import {partner} from './agent3-flexpartner.mjs'
export const entries=[
 ['superman','fly',129,27,'Belly support. Lift chest, outstretched arms and both feet away from the floor.'],
 ['lower back curl','curl',69,16,'Keep pelvis and tops of the shoes down. Lift chest with both arms alongside the torso.'],
 ['iron crosses (stretch)','cross',63,39,'Arms extended to the sides. Press both palms down as one bent leg crosses behind the other.'],
 ['one half locust','locust',65,24,'Hold the right ankle with the right hand and lift chest and bent knee. The left arm stays down.'],
 ['lying prone quadriceps','assist',69,25,'Helper kneels alongside, steadying the knee and guiding the lower leg toward the glutes.'],
 ['isometric wipers','wiper',174,26,'Two palms and toes stay fixed. Move sideways through a high plank between lowered positions.']
].map(entry)
export const kneeler=(x,y,lean=44,z=494)=>{
 const hip=[x,y,z]
 const b={hip,lean,reach:0,drop:0,S:s=>add(add(hip,X,s*197),rotate(Z,lean),548)}
 const q=Math.acos((z-60)/434)*180/Math.PI
 b.legs=both.map(s=>freeLeg(add(hip,X,s*94),s,forward(-90+q),forward(180),-150.865))
 return b
}
export function proneBody(m,hip,pitch,legs,arms,t,{head=-18,openHands=true}={}){
 const b={hip,lean:0,reach:0,drop:0,legs,S:s=>add(add(hip,X,s*197),forward(pitch),548)}
 const pose=both.map(s=>arms(b,s))
 avatar(m,b,pose,t,{head})
 if(openHands)open(m,pose)
 const transform=p=>add(hip,rotate(sub(p,hip),90-pitch))
 moveMeshes(m,transform,['body'])
 for(const obj of m.meshes.filter(o=>o.group==='shorts').slice(0,2))obj.verts=obj.verts.map(transform)
 m.audit={hip,pitch,arms:pose.map(a=>a.hand),knees:legs.map(l=>l.knee),feet:legs.map(l=>l.ankle)}
 return pose
}
function wiper(m,t){
 const x=185*(1-2*t),z=244+331*sin(180*t)
 const start=[0,76,205],shoulder=[x,0,z]
 shoulder[1]=76+Math.sqrt(1417**2-x*x-(z-205)**2)
 const hip=mix(start,shoulder,869/1417)
 const legs=both.map(s=>freeLeg(add(hip,X,s*94),s,sub(start,hip),sub(start,hip),-90))
 const pitch=Math.asin((z-hip[2])/548)*180/Math.PI
 const b={hip,S:s=>add(shoulder,X,197*s),lean:0,reach:0,drop:0,legs}
 const arms=both.map(s=>{
   const arm=armTo(b,s,[s*411,1380,63],[s*1,-1,.21],false)
   arm.down=true
   return arm
 })
 avatar(m,b,arms,t,{head:-11})
 const fn=p=>add(add(hip,rotate(sub(p,hip),90-pitch)),X,(x-hip[0])*Math.max(0,Math.min(1,(p[2]-hip[2])/548)))
 moveMeshes(m,fn,['body'])
 for(const o of m.meshes.filter(o=>o.group==='shorts').slice(0,2))o.verts=o.verts.map(fn)
 grounded(m,arms)
 for(const l of legs)near(l.tip[2])
 m.audit={feet:legs.map(l=>l.tip),hands:arms.map(a=>a.hand),low:elevate(m)}
 return m
}
export function scene({kind:k},t){
 const m=new Model()
 if(k==='wiper')return wiper(m,t)
 const fly=k==='fly',curl=k==='curl',cross=k==='cross',assist=k==='assist',locust=k==='locust'
 const hip=[0,0,119],pitch=fly?2+16*t:curl?2+26*t:locust?2+11*t:2
 const legs=both.map(s=>{
   const h=add(hip,X,s*94)
   if(assist&&s===-1||locust&&s===1)return freeLeg(h,s,forward(180-(locust?4+13*t:3)),forward(locust?28-1*t:37-10*t),-234)
   if(cross&&s===1)return freeLeg(h,s,forward(-4+35*t,180+69*t),forward(-3.8+61*sin(150*t),180+152*t),-151-105*t,127*t)
   return freeLeg(h,s,forward(184-(fly?19*t:0)),forward(183.84-(fly?24*t:0)),-151-(fly?19*t:0))
 })
 const arms=(b,s)=>{
  if(cross)return swing(b,s,[s*1,0,-.17],[s*1,0,-.218],Y,s)
  if(locust&&s===1)return reach(b,s,add(legs[1].ankle,[63,0,0]),add(b.S(s),[310,-299,-87]),X)
  if(locust)return reach(b,s,[-139,-11,48],add(b.S(s),[-130,-299,-87]),X)
  if(curl)return swing(b,s,[s*.22,-1,-.15+.16*t],[s*.14,-1,-.16+.14*t],X,1)
  return swing(b,s,forward(-8+(fly?33*t:0),7*s),forward(-10+(fly?35*t:0),5*s),X,1)
 }
 proneBody(m,hip,pitch,legs,arms,t,{head:-19,openHands:!locust})
 moveMeshes(m,p=>[p[0],p[1],Math.max(0,p[2])],['body','hand','shorts'])
 const lows=elevate(m)
 if(assist){
   const b=kneeler(-628,-251,55,366)
   const targets=[add(legs[0].knee,[-38,0,48]),add(legs[0].ankle,[-66,0,0])]
   partner(m,b,targets.reverse(),{yaw:-90,t,head:15})
 }
 floor(m,-1183,fly||assist?1430:1020,cross?1960:866)
 m.audit.lows=lows
 return m
}
