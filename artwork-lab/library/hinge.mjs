import {Model,add,X,Y,Z,mix} from '../renderer/geometry.mjs'
import {stance,avatar,both,cos,sin,blend,reachTo,eye} from './athlete.mjs'
import {dumbbell,bar,checkIron} from './iron.mjs'
const sets=[
 ['conventional deadlift',{}],['clean deadlift',{clean:true}],['deficit deadlift',{step:65}],
 ['sumo deadlift',{sumo:true}],['deadlift with bands',{bands:true}],
 ['sumo deadlift with bands',{sumo:true,bands:true}],['deadlift with chains',{chains:true}],
 ['sumo deadlift with chains',{sumo:true,chains:true}],
 ['reverse band deadlift',{reverse:true}],['reverse band sumo deadlift',{sumo:true,reverse:true}],
 ['snatch grip deadlift',{width:968}],['snatch deadlift',{clean:true,width:926}],
 ['trap bar deadlift',{trap:true}],['rack pull',{rack:true}],['rack pull with bands',{rack:true,bands:true}],
 ['romanian deadlift',{rdl:true}],['romanian deadlift from deficit',{rdl:true,step:79}],
 ['dumbbell romanian deadlift',{db:true,rdl:true}],['dumbbell stiff leg deadlift',{db:true,stiff:true}],
 ['stiff leg deadlift',{stiff:true}],['wide stance stiff legs',{stiff:true,sumo:true}],
 ['barbell row',{row:true}],['pendlay row',{row:true,deep:true}],
 ['reverse grip bent over rows',{row:true,under:true}],['barbell rear delt row',{row:true,rear:true}],
 ['bent over two dumbbell row',{db:true,row:true}],['bent over two dumbbell row with palms in',{db:true,neutral:true,row:true}]
]
export const entries=sets.map(([id,cfg])=>({id,cfg,view:{yaw:cfg.rack||cfg.reverse?160:cfg.sumo?151:cfg.db?114:cfg.trap?136:cfg.row?52:130,elevation:cfg.trap?28:cfg.row?19:15}}))
function rig(c,t){
 const x=c.sumo?408:c.clean?119:c.trap?153:131
 const base=c.step||0,fold=c.stiff||c.rdl
 const height=base+76+Math.sqrt(864**2-(x-94)**2)
 const grip=(c.width||(c.sumo?405:c.trap?671:c.db?644:c.rear?816:c.under?480:c.clean?561:534))*.5
 const startLean=c.stiff?84:c.rdl?(c.step?84:72):c.rack?46:c.sumo?46:c.clean?54:c.trap?49:62
 const k=c.row?0:fold?t:1-t
 const lean=c.row?(c.deep?84:c.rear?77:c.under?62:68)-t*(c.deep?3:6):startLean*k
 const back=-(c.rack?286:c.sumo?241:c.trap?297:c.stiff?196:c.rdl?306:c.clean?303:344)
 const dy=c.row?-335:back*k-(!c.row&&!fold&&!c.sumo&&!c.trap&&!c.rack?((c.clean||c.width||c.step?112:69)*sin(180*k)):0)
 const dx=grip-197
 const near=c.trap?35:c.sumo?112:c.width&&c.clean?152:c.db?154:c.rack?168:137
 const y=c.row?(c.deep?181:215):blend(c.trap?4:147,near,k)
 const armLength=c.width?644:649
 const dz0=Math.sqrt(armLength**2-dx**2-(near-back-548*sin(startLean))**2)
 const bottom=c.stiff?base+(c.sumo?803:906):c.rdl?base+820:c.row?(c.deep?812:816):
   (c.rack?466:c.trap?351:225)+dz0-548*cos(startLean)
 const z=c.row?bottom:blend(height,bottom,k)+(fold||c.sumo||c.rack||c.trap?0:(c.clean||c.step?60:41)*sin(180*k))
 const b=stance({x,height:z,lean,dy,turn:c.sumo?39:9,base,foot:s=>({sole:[s*x,0,base],toe:[s*sin(c.sumo?39:8),cos(c.sumo?39:8),0],
   kneePole:[s*(c.sumo?861:x+42),c.sumo?136:401,base+563]})})
 const S=b.S(1),y0=c.row?S[1]-30:y+(fold||c.sumo||c.rack||c.trap?0:(c.clean||c.width?89:34)*sin(180*k)**2)
 const z0=S[2]-Math.sqrt(armLength**2-dx**2-(y0-S[1])**2)
 const start=[grip,y0,z0]
 if(!c.trap&&!c.row&&!c.db){
   const {ankle,knee,hip}=b.legs[1]
   const joint=z0<knee[2]?ankle:hip
   const gap=y0-joint[1]-(knee[1]-joint[1])*(z0-joint[2])/(knee[2]-joint[2])
   if(gap<75)throw Error('Insufficient clearance '+gap)
 }
 const underChest=add(b.hip,[0,sin(lean),cos(lean)],c.rear?510:319)
 const end=add(underChest,[grip,152*cos(lean),-152*sin(lean)])
 const p=c.row?mix(start,end,t):start
 const arms=both.map(s=>{
   const target=[s*p[0],p[1],p[2]]
   const pole=add(b.S(s),[s*(c.rear?551:171),-560,c.row?137:-160])
   const a=reachTo(b,s,target,c.trap?Y:X,c.trap?-s:c.under?-1:1,pole,31)
   if(c.db&&(c.neutral||!c.row))a.rail=eye(a.rail,a.direction,s*(c.neutral?90:55))
   return a
 })
 return {b,arms}
}
function hex(m,arms){
 const d=126
 const center=bar(m,arms.map(a=>({...a,hand:add(a.hand,Z,-d)})))
 m.meshes=m.meshes.filter(o=>o.tag!=='grip')
 for(const a of arms){
   const s=a.s,h=a.hand[0],p=(x,y,z=0)=>add(center,[s*x,y,z])
   m.rod(p(445,0),p(680,0),24,156)
   m.tube([p(0,-325),p(253,-325),p(456,-44),p(456,44),p(253,325),p(0,325)],22,123)
   m.rod(p(337,-210),p(337,210),18,117)
   m.tube([p(337,-140),p(337,-85,d),p(337,85,d),p(337,140)],16,97)
   m.rod(p(Math.abs(h),-71,d),p(Math.abs(h),71,d),16.5,145,'grip')
 }
}
export function equipment(m,c,center,top=1950){
 m.group='support'
 if(c.step)m.block([0,47,c.step/2],[610,520,c.step],80,12)
 for(const s of both){
   const p=(x,y,z)=>[x*s,y,z],x=574
   const pt=add(center,X,s*873)
   if(c.rack||c.reverse){
     for(const y of [-365,516]){
       m.block(p(x,y,top/2),[78,78,top],156)
       for(let j=0;j<9;j++)m.rod(p(x+38,y,398+114*j),p(x+43,y,398+114*j),12,78)
     }
     m.block(p(x,78,39),[121,1088,78],124)
     m.block(p(x,78,top-39),[84,940,74],135)
     if(c.rack)m.rod(p(x,-365,416),p(x,516,416),35,94)
     if(s>0)m.block([0,-365,top-55],[1150,80,84],152)
   }
   if(c.bands||c.reverse){
     const root=c.reverse?p(x,135,top-46):c.rack?p(x,133,43):p(c.sumo?416:128,48,3)
     if(c.reverse||c.rack)m.rod(root,add(root,X,s*226),20,115)
     const end=c.reverse||c.rack?add(root,X,s*195):root
     if(!c.rack&&!c.reverse)m.rod(root,add(root,X,-s*84),6,76)
     m.tube([add(pt,X,s*34),end,pt],8,76)
   }
   if(c.chains){
     for(let j=0;j<(c.chainLinks||17);j++){
       const h=pt[2]-j*51
       const q=add(pt,[0,Math.max(0,27-h)*.67,Math.max(27,h)-pt[2]])
       const dir=h<27?Y:Z,u=j%2?X:h<27?Z:Y
       m.tube([[0,30],[17,17],[16,-18],[0,-30],[-16,-17],[-17,17],[0,30]].map(([x,z])=>add(add(q,dir,z),u,x)),6,86,null,1,10)
     }
   }
 }
}
export function scene({cfg:c},t){
 const m=new Model(),{b,arms}=rig(c,t)
 if(c.db)for(const a of arms)dumbbell(m,a,true)
 else if(c.trap)hex(m,arms)
 else {
   const center=bar(m,arms)
   equipment(m,c,center)
 }
 avatar(m,b,arms,t,{head:-Math.min(33,b.lean*.55)})
 checkIron(m)
 return m
}
