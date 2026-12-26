import {Model,add,sub,X,Y,Z,mix,unit,len,mul,dot,spline,stance,avatar,swing,reachTo,both,rotate,moveMeshes,forward,sin,cos,dist,blend,eye,palms,freeLeg,solveLeg,assert,smooth,points,low,minZ,near,planted,flatLeg,entry,floor,elevate,frog,torso} from './agent3-corebase.mjs'
import {ballModel} from './agent3-supine.mjs'
import {partner} from './agent3-flexpartner.mjs'
import {kneeler} from './agent3-coreprone.mjs'
import {recline} from './agent3-supine.mjs'
export const entries=[
 ['lying bent leg groin','groin',61,27,'Both soles together on the mat. Kneeling helper steadies the outside of each knee and guides the knees apart.'],
 ['lying crossover','across',112,31,'Helper steadies the crossed knee and the opposing shoulder. Keep the other leg long.'],
 ['lying glute','glute',67,23,'Helper guides the raised knee and ankle together toward the chest. The opposite heel stays on the floor.']
].map(entry)
export function scene({kind:k},t){
 const m=new Model(),hip=[0,0,117],groin=k==='groin',glute=k==='glute'
 const b={hip,lean:0,drop:0,reach:0,S:s=>[197*s,-548,117]}
 if(groin)b.legs=both.map(s=>solveLeg(add(hip,X,s*94),s,{sole:[0,351,57.25213753],toe:forward(20),normal:[s,0,0],kneePole:[s*520,135,682-494*t]}))
 else if(glute)b.legs=[freeLeg(add(hip,X,-94),-1,forward(65+20*t,-80),forward(-23,107+32*t),48,83),flatLeg(hip,1)]
 else b.legs=[flatLeg(hip,-1),freeLeg(add(hip,X,94),1,forward(39-25*t,-77),forward(-3,-34),57,-14)]
 const arms=both.map(s=>swing(b,s,[s*.25,1,-.195],[s*.165,1,-.121],X,1,0,[s*.165,1,-.075]))
 avatar(m,b,arms,t)
 recline(m,hip,0,0)
 palms(m,arms)
 const lows=elevate(m),knees=b.legs.map(l=>l.knee)
 m.audit={knees,lows,ankles:b.legs.map(l=>l.ankle)}
 let helper,targets
 if(groin){
   helper=kneeler(0,856,62,361)
   targets=[add(knees[1],[0,21,65]),add(knees[0],[0,21,65])]
   partner(m,helper,targets,{yaw:180,t,head:8})
   near(dist(b.legs[0].sole,b.legs[1].sole))
 }else if(glute){
   helper=kneeler(-628,-93,40,385)
   targets=[add(knees[0],[-60,0,39]),add(b.legs[0].ankle,[-44,0,34])]
   partner(m,helper,targets,{yaw:-90,t,head:8})
 }else{
   helper=kneeler(-796,-259,60,348)
   targets=[add(knees[1],[-29,0,60]),[-185,-548,182]]
   partner(m,helper,targets,{yaw:-90,t,head:8})
 }
 floor(m,-987,groin?764:1080,groin?1102:811)
 return m
}
