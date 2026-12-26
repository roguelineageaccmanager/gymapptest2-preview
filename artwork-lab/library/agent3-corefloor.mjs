import {Model,add,sub,X,Y,Z,mix,unit,len,mul,dot,spline,stance,avatar,swing,reachTo,both,rotate,moveMeshes,forward,sin,cos,dist,blend,eye,palms,freeLeg,solveLeg,assert,smooth,points,low,minZ,near,planted,flatLeg,entry,floor,elevate,frog,torso} from './agent3-corebase.mjs'
import {ballModel} from './agent3-supine.mjs'
import {reach} from './agent3-flexarms.mjs'
import {recline} from './agent3-supine.mjs'
export const entries=[
 ['alternate heel touchers','heel',140,44,'Both feet stay wide and flat. Reach toward each heel in turn, passing through the middle.'],
 ['hug knees to chest','hug',114,18,'Support both thighs from underneath as the knees draw toward the shoulders.'],
 ['one knee to chest','one',54,23,'Pull the right knee toward the chest. Left leg stays long, left heel down.'],
 ['ankle on the knee','ankle',136,34,'Right ankle crosses the left knee. Grasp the supporting thigh and pull it toward the chest.'],
 ['knee across the body','across',123,41,'Left knee comes across the body toward the right hand. Right heel stays down.'],
 ['frog pump','frog',154,21,'The soles meet on the mat. Keep the knees apart and lift the hips with the shoulders and hands supported.'],
 ['platform hamstring slides','slide',-116,19,'Keep one leg extended, and pull the right heel in along the floor over a folded towel.']
].map(entry)
function matReach(m,k,t){
 const a=k==='frog'?17*t:0,hip=add([0,-548,117],rotate(Z,-90-a),-548)
 const b={hip,lean:0,drop:0,reach:0,S:s=>[197*s,-548,117]}
 if(k==='frog')b.legs=both.map(s=>solveLeg(add(hip,X,s*94),s,{sole:[0,334,57.25213753],toe:forward(20),normal:[s,0,0],kneePole:[s*560,130,176]}))
 else {
    const toe=forward(90-45*t),normal=forward(180-45*t)
    const heel=[94,939-523*t,14],sole=add(heel,toe,69)
    b.legs=[flatLeg(hip,-1),solveLeg(add(hip,X,94),1,{sole,normal,toe,kneePole:[118,500,1186]})]
    near(dist(b.legs[1].heel,heel))
    m.group='support'
    m.block([94,heel[1]+35,7],[238,251,14],144,5)
    m.block([94,heel[1]-59,7],[233,11,15],121,3)
 }
 const arms=both.map(s=>swing(b,s,[s*.25,1,-.195],[s*.165,1,-.121],X,1,0,[s*.165,1,-.075]))
 avatar(m,b,arms,t)
 recline(m,hip,a,0)
 palms(m,arms)
 if(k==='frog')near(dist(b.legs[0].sole,b.legs[1].sole))
 m.audit={hands:arms.map(a=>a.hand),heels:b.legs.map(l=>l.heel),hip,low:elevate(m)}
 floor(m,-978,k==='frog'?728:1120,k==='frog'?1120:864)
 return m
}
export function scene({kind:k},t){
 const m=new Model(),hip=[0,0,117],heel=k==='heel',ankle=k==='ankle',across=k==='across',one=k==='one'
 if(k==='frog'||k==='slide')return matReach(m,k,t)
 const u=2*t-1
 const legs=heel?planted(hip,177,244):both.map(s=>{
   if(one&&s===-1||across&&s===1)return flatLeg(hip,s)
   if(across)return freeLeg(add(hip,X,s*94),s,forward(71-56*t,149-64*t),forward(-16+12*t,26+7*t),72)
   return flatLeg(hip,s,(ankle?100:111)+22*t,-24+9*t,52+7*t)
 })
 if(ankle){
   const foot=add(legs[0].knee,[0,-40,106])
   legs[1]=solveLeg(add(hip,X,94),1,{sole:add(foot,X,76),toe:forward(110),normal:mul(X,-1),kneePole:[844,199,353]})
 }
 const angle=heel?12:across?4:0
 const targets=[]
 const arms=(b,s,dip,from)=>{
  const leg=legs[ankle||across?0:one?1:s===1?1:0]
  if(across&&s===-1)return swing(b,s,[-1,-.103,-.2],[-1,-.05,-.2],Z,1)
  let world
  if(heel){
    const extension=(1+s*u)/2
    world=[s*(423-139*extension),-63+149*extension,65]
  }else if(across)world=add(leg.knee,[56,0,29])
  else{
   const point=mix(leg.hip,leg.knee,.81)
   world=add(point,[s*(one||ankle?66:76),16,-23])
  }
  targets.push(world)
  return reach(b,s,from(world),add(b.S(s),[s*246,27,-394]),Z,-s)
 }
 torso(m,hip,legs,t,{angle,arms,twist:across?-8*t:0,lateral:heel?9*u:0,neck:heel?8:0})
 for(const p of targets)assert.ok(m.pose.arms.some(a=>dist(a.hand,p)<.01))
 m.audit.targets=targets
 m.audit.low=elevate(m)
 floor(m,-985,one||across?1072:689,heel?1040:across?1454:931)
 return m
}
