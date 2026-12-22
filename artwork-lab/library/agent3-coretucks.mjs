import {Model,add,sub,X,Y,Z,mix,unit,len,mul,dot,spline,stance,avatar,swing,reachTo,both,rotate,moveMeshes,forward,sin,cos,dist,blend,eye,palms,freeLeg,solveLeg,assert,smooth,points,low,minZ,near,planted,flatLeg,entry,floor,elevate,frog,torso} from './agent3-corebase.mjs'
import {ballModel} from './agent3-supine.mjs'
import {footBar} from './agent3-coreabs.mjs'
import {recline} from './agent3-supine.mjs'
export const entries=[
 ['jackknife sit up','knife',112,17,'Lift straight legs about forty degrees. Extend the arms parallel to the shins, balancing on the seat.'],
 ['v up','v',-113,22,'Straight legs and long arms start flat and fold upward into a V.'],
 ['cocoons','cocoon',68,16,'Arms move over the head to the sides of the raised knees. Curl the pelvis against the lower back.'],
 ['toe touchers','toe',70,17,'Keep both legs near vertical. Reach toward the toes with the shoulders clear of the mat.'],
 ['tuck crunch','tuck',119,20,'Arms crossed over the chest. Thighs vertical and ankles crossed throughout.'],
 ['hollow body hold','hollow',111,14,'Keep the lower back on the mat. Move from the bent-leg preparation into the long hold.'],
 ['seated leg pull in','pull',-113,16,'Palms press the mat next to the hips. Bring the knees to the chest, keeping shins parallel.'],
 ['russian twist','twist',153,29,'Both soles fixed under the padded stop. Hands together, move through center to the other side.'],
 ['l sit','rails',126,15,'Fixed palms around two low parallettes. Extend the knees while keeping the feet clear of the floor.']
].map(entry)
function rails(m,t){
 const w=256,H=440,hip=[0,0,H+88],lean=1
 const b={hip,lean,reach:0,drop:1,S:s=>add(add(hip,X,s*197),rotate(Z,lean),547)}
 b.legs=both.map(s=>flatLeg(hip,s,12-10*t,-41+41*t,57+16*t))
 const arms=both.map(s=>reachTo(b,s,[s*w,18,H],Y,-s,add(b.S(s),[s*94,-300,-150]),21))
 avatar(m,b,arms,t)
 m.group='frame'
 for(const s of both){
  const pt=(y,z)=>[w*s,y,z]
  for(const d of both){
   m.rod(pt(d*182,H),pt(d*182,35),19,155)
   m.block(pt(d*182,28),[209,45,43],144,6)
   for(const a of both)m.block(add(pt(d*182,7),X,a*87),[38,49,14],74,3)
  }
  m.rod(pt(-186,H),pt(186,H),17,141)
  m.rod(pt(-126,H),pt(126,H),19,74)
 }
 for(const a of arms)near(dist(a.hand,[a.s*w,18,H]))
 const gap=minZ(m,['shin'])
 assert.ok(gap>0)
 m.audit={hands:arms.map(a=>a.hand),gap}
 return m
}
function pull(m,t,hip){
 const b={hip,lean:0,reach:0,drop:0,S:s=>[197*s,-548,117]}
 b.legs=both.map(s=>flatLeg(hip,s,1+108*t,0,88))
 const arms=both.map(s=>swing(b,s,[s*.25,1,-.195],[s*.165,1,-.121],X,1,0,[s*.165,1,-.075]))
 avatar(m,b,arms,t)
 recline(m,hip,0,0)
 palms(m,arms)
 const hands=m.meshes.filter(o=>o.group==='hand').map(low)
 for(const i of [0,6])near(hands[i])
 for(const leg of b.legs)near(leg.knee[2],leg.ankle[2])
 m.audit={hands,knees:b.legs.map(l=>l.knee),low:elevate(m)}
 floor(m,-986,1076)
 return m
}
export function scene({kind:k},t){
 const m=new Model(),hip=[0,0,117]
 if(k==='rails')return rails(m,t)
 if(k==='pull')return pull(m,t,hip)
 const v=k==='v',knife=k==='knife',cocoon=k==='cocoon',toe=k==='toe',tuck=k==='tuck',twist=k==='twist',hollow=k==='hollow'
 const angle=v?67*t:knife?52*t:cocoon?42*t:toe?26*t:tuck?21*t:twist?50:20+4*t
 const arms=tuck?'fold':(b,s)=>{
  const aim=v?blend(178,34,t):knife?blend(178,43,t):cocoon?blend(178,5,t):toe?45+20*t:twist?90-angle:blend(-8,154,t)
  const phi=aim+angle
  const spread=twist?-.235:toe?-.119:cocoon?.09:0
  return swing(b,s,[s*spread,sin(phi),-cos(phi)],[s*spread,sin(phi-3),-cos(phi-3)],X,1)
 }
 const legs=twist?planted(hip,475):both.map(s=>{
    if(tuck)return freeLeg(add(hip,X,s*94),s,forward(90),forward(s*6,-s*16),84,0)
    if(toe)return flatLeg(hip,s,91,84,171)
    if(cocoon)return flatLeg(hip,s,blend(-3.16,110,t),blend(-3.16,-12,t),90-25*t)
    if(hollow)return flatLeg(hip,s,blend(89,13,t),blend(-36,8,t),65-12*t)
    const a=blend(-3.16,v?61:42,t)
    return flatLeg(hip,s,a+1*t,a-1*t,90+38*t)
 })
 torso(m,hip,legs,t,{angle,arms,twist:twist?62*(1-2*t):0,neck:8*t})
 if(twist){
   footBar(m,475)
   for(const l of legs)near(l.sole[2])
 }
 m.audit.low=elevate(m)
 floor(m,v||knife||hollow||cocoon?-1280:-970,twist?777:toe||tuck?635:1070,836)
 return m
}
