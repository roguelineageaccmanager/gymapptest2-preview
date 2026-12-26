import {Model,add,sub,X,Y,Z,mix,unit,len,mul,dot,spline,stance,avatar,swing,reachTo,both,rotate,moveMeshes,forward,sin,cos,dist,blend,eye,palms,freeLeg,solveLeg,assert,smooth,points,low,minZ,near,planted,flatLeg,entry,floor,elevate,frog,torso} from './agent3-corebase.mjs'
import {ballModel} from './agent3-supine.mjs'
// Crunch and sit-up contact studies. The bench option is absent when the guide permits feet flat.
export const entries=[
 ['crunches','crunch',139,31,'Soles planted. Keep the lumbar spine grounded and lift the shoulders about four inches.'],
 ['crunch hands overhead','long',116,28,'Both feet flat on the mat. Keep arms overhead through the curl.'],
 ['crunch legs on exercise ball','ballfeet',-67,22,'Calves and heels rest against the crown of the ball. Both hands beside the head.'],
 ['cross body crunch','cross',69,23,'Lift left knee and curl the right shoulder across the body. Right sole stays flat.'],
 ['elbow to knee','ankle',-71,29,'Right ankle rests over the bent left thigh. Left shoulder turns toward the right knee.'],
 ['frog sit ups','frog',141,33,'Soles together and knees spread outward. Fold arms over the chest.'],
 ['janda sit up','janda',-109,17,'Knees close to a right angle, heels and soles down. Arms folded across the chest.'],
 ['3/4 sit up','short',66,20,'Feet secured under a padded fixed rail. Start flat and raise the torso to vertical.'],
 ['sit up','sit',127,26,'Both feet secured under a stationary roller. Raise the chest to form a V with the thighs.'],
 ['weighted crunch','weight',118,20,'Both feet flat. Keep a medicine ball between the palms over the upper chest.']
].map(entry)
export function footBar(m,y){
 m.group='frame'
 const v=y+90
 for(const s of both){
  m.block([s*262,v,72],[46,46,142],148,6)
  m.block([s*262,v,23],[66,260,46],126,6)
  m.rod([s*239,v,120.4],[s*296,v,120.4],19,99)
 }
 m.rod([-244,v,120.4],[244,v,120.4],47,84)
}
export function scene({kind:k},t){
 const m=new Model(),hip=[0,0,117],y=k==='janda'?610:k==='short'?431:k==='sit'?475:409
 const tilt={crunch:14,long:19,ballfeet:15,cross:29,ankle:59,frog:23,janda:73,short:91,sit:69,weight:16}[k]
 const angle=tilt*t
 let legs=planted(hip,y),center
 if(k==='frog')legs=both.map(s=>frog(hip,s))
 if(k==='cross')legs[0]=solveLeg(add(hip,X,-94),-1,{sole:mix(legs[0].sole,[-115,198,508],t),toe:forward(64*t),normal:forward(90+64*t),kneePole:[-127,70,939]})
 if(k==='ankle'){
   const joint=legs[0].knee,ankle=add(joint,[0,-32,102]),normal=unit([-1,0,0])
   legs[1]=solveLeg(add(hip,X,94),1,{sole:add(ankle,normal,-76),toe:forward(110),normal,kneePole:[810,300,370]})
 }
 if(k==='ballfeet'){
   const r=250.56
   legs=both.map(s=>flatLeg(hip,s,90,0,90))
   center=[0,431,r]
   ballModel(m,center,r)
 }
 let c
 const arms=k==='long'?'long':k==='frog'||k==='janda'?'fold':k==='weight'?
 (b,s)=>{
  c=add(hip,[0,435,425])
  return reachTo(b,s,add(c,X,s*116),Z,-s,add(b.S(s),[s*288,103,-315]),22)
 }:'head'
 const {map}=torso(m,hip,legs,t,{angle,arms,twist:(k==='cross'?43:k==='ankle'?-42:0)*smooth(t),neck:8*t})
 if(c){
   ballModel(m,map(c),100)
   for(const a of m.pose.arms)near(dist(a.hand,map(c)),116)
 }
 if(center){
   const gaps=m.meshes.filter(o=>o.group==='shin').map(o=>Math.min(...o.verts.map(p=>dist(p,center)))-center[2])
   m.audit.gaps=gaps
   assert.ok(Math.abs(Math.min(...gaps))<5,'ball '+gaps)
 }
 if(k==='sit'||k==='short'){
   footBar(m,y)
   const gap=Math.min(...points(m,['shin']).map(p=>Math.hypot(p[1]-y-90,p[2]-120.4)-47))
   assert.ok(Math.abs(gap)<2,'roller gap '+gap)
   m.audit.rollerGap=gap
 }
 if(!['ballfeet','frog','cross'].includes(k))near(legs[0].sole[2])
 if(k==='frog')near(dist(legs[0].sole,legs[1].sole))
 m.audit.low=elevate(m)
 floor(m,k==='long'?-1290:-970,k==='ballfeet'?180:k==='janda'?926:786,k==='frog'?1060:840)
 return m
}
