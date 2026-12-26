// Hurdles, bounding and two-box depth jumps.
import {assert,Model,add,X,Y,Z,blend,both,from,ease,sin,cos,mix,body,foot,legs,armDrive,airLeg,sagittal,lateral,draw,spec,cone,solveLeg} from './agent3-jump-motion.mjs'
import {plyo,clearance} from './agent3-jump-step.mjs'
export const entries=[
 spec('alternate leg diagonal bound',142,15,'Push off the leading foot. Drive the other knee across the diagonal guide.',{kind:'diagonal'}),
 spec('depth jump leap',113,11,'Drop from 35 cm to both feet on the floor, then rebound to the 60 cm box.',{kind:'depth',H:600}),
 spec('front cone hops (or hurdle hops)',115,12,'Two-foot jump over the first cone. Both knees rise together.',{kind:'cone'}),
 spec('hurdle hops',111,11,'Swing both arms forward and bring the shoes up over the first hurdle.',{kind:'hurdle'}),
 spec('lateral bound',164,12,'Shift weight onto one foot. Drive the opposite knee out and reach laterally.',{kind:'bound'},1.245),
 spec('lateral cone hops',161,11,'Two feet together. Push across the cone without turning the trunk.',{kind:'lateral'}),
 spec('linear depth jump',66,12,'Drop into the gap, land with both legs bent and rebound onto the far box.',{kind:'depth',H:500}),
 spec('side hop sprint',150,10,'Jump sideways over the cone. The last rebound leads into a forward sprint.',{kind:'sprint'}),
 spec('side standing long jump',173,10,'Push off both feet to the right, arms lifted and legs extended.',{kind:'side'},1.275),
 spec('single leg hop progression',116,12,'Right sole supports the launch. The other leg stays bent through the hop.',{kind:'single'}),
 spec('single leg lateral hop',163,11,'Support on the left foot. The right shoe stays off the ground in the lateral hop.',{kind:'one'})
]
function depth(m,t,H){
 const h=H===500?500:350
 const boxes=[plyo(m,0,-117,h,750,500),plyo(m,0,1310,H,750,H===500?600:500)]
 const u=from(t,0,.42),v=from(t,.42,1),p=ease(v)
 const toe=from(u,0,.67),drop=ease(from(u,.54,1))
 const s=sin(180*v)
 const y=504*toe+748*p
 const z=h*(1-drop)+54*sin(180*u)+H*ease(from(v,0,.65))+204*s
 const b=body([0,blend(0,369,u)+763*v,blend(906+h,711,drop)+40*sin(180*u)+(H+101)*v+220*s],blend(5,32,u)-14*v)
 legs(b,k=>foot(k*156,y,z,0,5*k))
 const arms=both.map(k=>sagittal(b,k,blend(-4,-66,u)+144*v,blend(9,-45,u)+135*v))
 draw(m,b,arms,t,{extra:{deckTop:H,dropFrom:h}})
 m.audit.minimumBoxGap=clearance(m,boxes)
 return m
}
function hurdles(m,obstacles,y){
 m.group='frame'
 const h=318
 for(const x of [-410,410]){
   m.rod([x,y-145,12],[x,y+145,12],13,81)
   m.rod([x,y,13],[x,y,h],13,115)
   m.rod([x,y,h-12],[x,y,h+13],18,83)
 }
 m.rod([-410,y,h],[410,y,h],14,137)
 obstacles.push([0,y,h+14,820,28])
}
export function scene({kind:k,H},t){
 const m=new Model()
 if(k==='depth')return depth(m,t,H)
 const fwd=['hurdle','cone','single'].includes(k),diag=k==='diagonal',bound=k==='bound',side=k==='side',sprint=k==='sprint',one=k==='one',single=k==='single',solo=single||one
 const obstacles=[]
 const D=fwd?623:one?465:508
 if(k==='hurdle')for(const y of [D,1519])hurdles(m,obstacles,y)
 if(['one','sprint','lateral','cone','single'].includes(k)){
   for(const a of fwd?[D,1502]:[D]){
     const x=fwd?0:a,y=fwd?a:31
     cone(m,x,y,254)
     obstacles.push([x,y,254,168,168])
   }
 }
 if(diag){
   m.group='frame'
   m.tube([[162,-232,3],[162,1080,3]],[19,3],133,X,.35)
 }
 const u=from(t,0,.3),p=from(t,.3,1),h=p*(2-p)
 const y=fwd?(D-152)*p:diag?657*p:sprint?225*p:0
 const x=fwd?0:(diag?553:side?788:bound?697:one?D+169:D+48)*p
 const H0=solo?848:diag?874:745
 const height=blend(H0,934,u)+(fwd?375:side?306:274)*h
 const lean=blend(diag?13:26,diag?18:fwd?12:sprint?30:6,t)
 const b=body([x,y-blend(diag?6:125,0,u),height],lean)
 const lead=one?-1:1
 b.legs=both.map(s=>{
   if(solo&&s!==lead)return airLeg(b,s,blend(24,18,t),blend(-75,-96,t),-105,5)
   if(!p)return solveLeg(add(b.hip,X,s*94),s,foot(s*(solo?94:149),diag?s*114*(1-u):0,0,0,s*7))
   const [U,F,P,L]=diag?(s===-1?[89,-9,-34,6]:[-11,-65,-92,18]):
    bound?(s===1?[57,6,-18,37]:[-9,-26,-51,39]):
    side?[3,-3,-34,s*14]:
    sprint?(s===1?[75,-11,-31,17]:[-14,-48,-62,19]):
    one?[43,-10,-15,5]:[fwd?92:72,-8,-27,4]
   return airLeg(b,s,blend(9,U,p),blend(-8,F,p),P*p,blend(solo?0:4,L,p))
 })
 const arms=both.map(s=>{
   if(diag||sprint)return armDrive(b,s,s*(diag?1:-1)*blend(-.55,.97,t))
   if(fwd)return sagittal(b,s,blend(-60,74,t),blend(-45,98,t),13,4)
   if(bound||side)return lateral(b,s,blend(29,side?126:89,t))
   return sagittal(b,s,blend(-34,63,t),blend(4,110,t),blend(13,52,t),blend(3,27,t))
 })
 draw(m,b,arms,t,{hands:!diag&&!sprint,extra:{phase:p?'in flight':'takeoff'}})
 if(obstacles.length)m.audit.minBarrierGap=clearance(m,obstacles)
 return m
}
