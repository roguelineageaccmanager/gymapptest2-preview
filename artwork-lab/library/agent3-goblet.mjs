import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,Z,mul,unit,dot,ortho,spline,rad,len,cross,mix} from '../renderer/geometry.mjs'
import {avatar,both,rotate,swing,arc,sin,cos,dist,stance,rest,forward,moveMeshes,reachTo,blend,eye} from './athlete.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {batch,finish,torso,close,footIK,xyz,frame,wrap,flat,webbing} from './agent3-contact.mjs'

export const entries=batch([
 ['heels elevated goblet squat','goblet',125,10,'Heels raised on two wedges. Keep both feet planted and hold the kettlebell close to the chest as the knees bend.']
])
export function scene(e,t){
 const m=new Model(),pitch=-12,turn=14
 const base=205*sin(-pitch)+3
 const b=stance({hip:[0,-6-193*t,978-435*t],lean:3+17*t,foot:s=>({
  sole:[s*205,0,base],toe:forward(pitch,turn*s),normal:forward(90+pitch,turn*s),kneePole:[s*335,472,548]})})
 const H=add(add(b.hip,rotate(Z,b.lean),537),rotate(Y,b.lean),270+33*t)
 const arms=both.map(s=>reachTo(b,s,add(H,X,64*s),X,1,add(b.S(s),[s*69,152,-453]),23))
 avatar(m,b,arms,t,{head:-b.lean*.72})
 m.group='support'
 const at=(x,z)=>add(add(H,X,x),Z,z)
 m.tube(spline([[-78,-125],[-111,-58],[-112,-20],[-95,-2],[-78,0],[78,0],[95,-2],[112,-20],[111,-58],[78,-125]].map(([x,z])=>at(x,z))),16.5,75,Y)
 const C=at(0,-180)
 m.oval(C,[117,114,111],92)
 m.rod(at(0,-288),at(0,-274),62,81)
 const gap=Math.min(...xyz(m,['leg','body','shorts']).map(p=>dist(p,C)))-117
 assert.ok(gap>=0,'kettlebell clearance '+gap)
 const rise=[]
 for(const [i,l] of b.legs.entries()){
   const s=both[i],side=[cos(turn),-s*sin(turn),0]
   const q=new Model()
   q.group='support'
   q.block([0,66,0],[160,292,2],105,.43,.22)
   moveMeshes(q,([x,y,z])=>{
      const p=add(add(l.sole,l.toe,y),side,x)
      p[2]*=(z+1)/2
      return p
   })
   m.meshes.push(...q.meshes)
   rise.push(l.heel[2])
   close(l.tip[2],3)
   close(dist(arms[i].hand,add(H,X,64*s)))
 }
 return finish(m,{heelHeight:rise,handle:H,bodyClearance:gap})
}
