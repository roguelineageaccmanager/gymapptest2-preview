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

import {post,tie} from './agent3-bands.mjs'
import {pg04} from './agent3-bench.mjs'
import {walk} from './agent3-carry.mjs'
export const entries=batch([
 ['band good morning (pull through)','hinge',111,12,'Band passes around the upper back to the fixed post in front. Hip extension tensions the two strands.'],
 ['band skull crusher','skull',112,18,'Head and shoulders on the flat bench. Band anchored to the rear foot of the bench. Upper arms vertical.'],
 ['cross over with bands','fly',161,24,'Split stance facing away from the post. Both ends of the band sweep forward.'],
 ['seated band hamstring curl','curl',120,17,'Seated on the bench, loop behind both ankles. Draw both heels back against the low anchor.'],
 ['spanish squat','squat',109,11,'Both feet flat with the band behind both knees. Sit back with an upright torso.'],
 ['speed band overhead triceps','speed',55,14,'Pin the band under both feet. Keep upper arms beside the head as the elbows extend.'],
 ['chain press','press',152,23,'Press handles above the chest. The loose chain links gather on the ground during the descent.'],
 ['chain handle extension','extension',-114,20,'On the flat bench, the upper arms stay up while the handles lift a longer length of chain.'],
 ['backward drag','back',113,18,'Walk backwards facing a loaded sled. Both straps stay tensioned.'],
 ['forward drag with press','drag',123,17,'Plant the front foot and press both handles forward. The sled follows the taut straps.'],
 ['battle ropes','ropes',143,22,'Knees bent, feet apart. Alternate the raised hand and send opposite waves toward the centre anchor.']
])
function tension(m,a,e){
 m.group='cable'
 m.rod(a,e,9,65)
 return {anchor:a,eye:e,span:dist(a,e)}
}
function postAt(m,y,h,top){
 const p=[0,y,h],dir=mul(Y,Math.sign(y))
 post(m,p,top,dir)
 return tie(m,p,mul(dir,-1))
}
function standing(k,t){
 const m=new Model(),hinge=k==='hinge',squat=k==='squat',fly=k==='fly'
 const b=hinge?stance({lean:77*(1-t),dy:-303*(1-t),x:176,height:831+101*t}):
 squat?stance({lean:2+4*t,dy:-397*t,height:935-429*t,x:164}):
 fly?stance({x:132,step:265,height:882,lean:9}):stance({x:178})
 const lines=[]
 const arms=both.map(s=>{
   if(hinge){
     const root=add(b.S(s),X,-s*44)
     return reachTo(b,s,add(root,rotate(Y,b.lean),262),X,1,add(b.S(s),[s*100,70,-410]),25)
   }
   if(squat)return swing(b,s,arc(19+68*t,12*s),arc(140-49*t,-15*s),Z,-s)
   if(fly)return swing(b,s,forward(0,s*(93-102*t)),forward(-2,s*(79-98*t)),Z,-s)
   return swing(b,s,arc(177),arc(-34-141*t),X,1)
 })
 avatar(m,b,arms,t,{head:hinge?-32*(1-t):0})
 if(hinge){
   const anchor=postAt(m,1240,488,1127)
   const neck=add(add(b.hip,rotate(Z,b.lean),584),rotate(Y,b.lean),-102)
   const across=both.map(s=>add(neck,X,s*133))
   m.group='cable'
   m.tube([arms[0].hand,across[0],across[1],arms[1].hand],10,77)
   for(const a of arms)lines.push(tension(m,anchor,a.hand))
 }else if(squat){
   const anchor=postAt(m,1281,462,1100)
   const path=[]
   for(const l of b.legs){
     const a=add(l.knee,[l.s*62,-20,0]),p=add(l.knee,[l.s*25,-73,0])
     lines.push(tension(m,anchor,a));path.push([a,p])
   }
   m.tube([...path[0],...path[1].reverse()],[22,9],79,Z,.51)
 }else if(fly){
   const anchor=postAt(m,-1298,1405,1698)
   for(const a of arms){
     const under=add(a.elbow,[a.s*74,-21,-82])
     const guide=add(a.S,[a.s*82,-68,-103])
     const v=unit(sub(a.hand,anchor))
     const run=dot(sub(guide,anchor),v)
     const straight=add(anchor,v,run)
     const start=mix(straight,guide,Math.max(0,Math.min(1,(t-.55)*4)))
     const channel=mix(add(anchor,v,dot(sub(under,anchor),v)),under,Math.max(0,Math.min(1,(t-.55)*4)))
     const end=bandHandle(m,a,channel)
     const line=tension(m,anchor,start)
     const bend=tension(m,start,channel)
     lines.push({anchor,eye:end.eye,hand:a.hand,span:line.span+bend.span+end.span,guide:start,channel})
   }
 }else{
   for(const s of both){
     const p=[s*232,-44,8]
     m.group='cable'
     m.tube([[s*115,-44,6],[s*122,-44,0],[s*221,-44,0],p],[11,4],78,Y,.57)
     const a=arms[s>0?1:0]
     const q=add(a.hand,X,s*64)
     m.rod(add(a.hand,X,-65),add(a.hand,X,65),16,87)
     lines.push(tension(m,p,q))
   }
 }
 for(const l of b.legs)close(l.sole[2])
 return finish(m,{lines})
}
function chain(m,g,s){
 // The handle carries a doubled chain. The last links settle on the floor.
 m.group='support'
 const eye=add(g,[s*117,0,-103])
 m.rod(add(g,X,-67),add(g,X,67),16,91)
 for(const i of both)m.rod(add(g,X,i*66),eye,7,111)
 for(let i=0;i<24;i++){
   const h=eye[2]-49*i
   const c=add(eye,[s*Math.max(0,29-h)*.51,Math.max(0,29-h)*.62,Math.max(h,29)-eye[2]])
   const axis=h>29?Z:unit([s*.51,.62,0]),u=h>29?(i%2?X:Y):unit([.62,-s*.51,0])
   m.tube([[0,28],[16,18],[16,-18],[0,-28],[-16,-18],[-16,18],[0,28]].map(([x,z])=>add(add(c,u,x),axis,z)),7,76,null,1,9)
 }
 return {anchor:eye,span:eye[2]-29}
}
function bench(k,t){
 const m=new Model(),curl=k==='curl',press=k==='press',skull=k==='skull'
 const hip=[0,0,curl?523:537],lines=[]
 const b=torso(hip,curl?-8:0)
 if(curl){
   b.legs=both.map(s=>freeLeg(add(hip,X,s*94),s,forward(5),forward(-88*t),77-82*t))
 }else{
   b.S=s=>[s*197,-548,537]
   b.legs=both.map(s=>footIK(b,s,[s*238,382,0],0,[s*288,465,1212]))
 }
 const arms=both.map(s=>{
   if(curl)return swing(b,s,[s*.21,.19,-1],[-s*.54,.96,.08],Z,-s)
   if(press)return swing(b,s,unit([s*sin(10+79*t),.17,cos(10+79*t)]),[-s*.06,.07,1],X,1)
   return swing(b,s,[s*(skull?.03:.24),0,1],forward(9+81*t,180),X,1)
 })
 avatar(m,b,arms,t)
 if(!curl){
    const body=m.meshes.filter(o=>o.group==='body')
    recline(m,hip,0,0)
    moveMeshes(m,p=>add(p,Z,420),['body'])
    close(Math.min(...body[1].verts.map(v=>v[2])),420)
    for(const l of b.legs)close(l.sole[2])
 }
 pg04(m)
 if(curl){
    const a=postAt(m,1615,133,1093)
    const ends=b.legs.map(l=>add(l.ankle,[59*l.s,0,16]))
    for(const p of ends)lines.push(tension(m,a,p))
    m.tube([ends[0],add(ends[0],[25,-69,0]),add(ends[1],[-25,-69,0]),ends[1]],[19,8],74,Z,.51)
 }else for(const a of arms){
   if(skull){
     const g=add(a.hand,X,68*a.s),p=[a.s*220,-1056,69]
     m.group='cable'
     m.rod(add(a.hand,X,-69),add(a.hand,X,69),16.5,73)
     m.oval(p,[24,24,24],79)
     lines.push(tension(m,p,g))
   }else lines.push(chain(m,a.hand,a.s))
 }
 return finish(m,{lines})
}
function ropes(k,t){
 const m=new Model(),waves=k==='ropes',back=k==='back',d=back?1:-1
 const b=waves?stance({x:278,height:766,lean:22,dy:-169}):walk(back?1-t:t,-1,back?-18:20)
 const arms=both.map(s=>{
   if(waves){
     const a=44+s*38*cos(t*180)
     return swing(b,s,arc(a,12*s),arc(a+33,9*s),X,1)
   }
   if(back)return swing(b,s,arc(58,5*s),arc(67,-9*s),X,1)
   return swing(b,s,arc(-23+103*t,26*s),arc(119-36*t,-6*s),X,1)
 })
 avatar(m,b,arms,t)
 const lines=[]
 if(waves){
   const anchor=postAt(m,4600,148,540)
   for(const a of arms){
     const path=Array.from({length:97},(_,i)=>{
       const u=i/96,p=mix(a.hand,anchor,u)
       p[2]=24+(p[2]-24)*Math.exp(-u*16)+(1-Math.exp(-u*16))*(30+233*(1+cos(360*(u*4-.5*t)+(a.s<0?180:0))))*(1-u)**.56+124*u**12
       return p
     })
     path[96]=anchor
     m.tube(path,21,79,X,.98,14)
     m.rod(add(a.hand,X,-63),add(a.hand,X,63),17,81)
     lines.push({anchor,eye:a.hand,span:dist(anchor,a.hand)})
   }
 }else{
   const g=arms[1].hand,z=115,length=1848
   const y=g[1]+d*Math.sqrt(length**2-(g[2]-z)**2-(g[0]-219)**2)
   const c=[0,y+d*395,91]
   m.group='support'
   for(const s of both){
     const q=add(c,X,s*219)
     m.block(add(q,Z,-55),[102,946,72],141,12)
     m.rod(q,add(q,Z,63),23,130)
     const a=arms[s>0?1:0],p=[s*219,y,z]
     m.block(p,[65,84,105],105,8)
     m.rod(add(a.hand,X,-64),add(a.hand,X,64),16.5,70)
     lines.push(tension(m,p,a.hand))
     close(dist(p,a.hand),length)
   }
   m.block(c,[547,741,50],133,11)
   m.rod(c,add(c,Z,481),27,148)
   for(const h of [61,123,185])disc(m,add(c,Z,h),Z,192,29)
 }
 return finish(m,{lines})
}
export function scene({kind:k},t){
 if(['back','drag','ropes'].includes(k))return ropes(k,t)
 if(['skull','curl','press','extension'].includes(k))return bench(k,t)
 return standing(k,t)
}
