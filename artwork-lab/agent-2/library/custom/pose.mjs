// The frozen athlete in a movable body frame. World coordinates in mm.
import {Model,add,sub,dot,cross,unit,ortho,mul,mix,len,X,Y,Z,spline} from '../../../renderer/geometry.mjs'
import {drawSeated} from '../../../character/articulated.mjs'
import {arm,leg} from '../../../character/figure.mjs'
import {rotate} from '../../../library/athlete.mjs'
const axis=(p,n)=>len(cross(p,n))>.00001?ortho(p,n):ortho(Math.abs(n[2])<.9?Z:Y,n)
const side=(v,s,...args)=>typeof v==='function'?v(s,...args):Array.isArray(v)?v[s<0?0:1]:v
const angle=(a,b)=>Math.acos(Math.max(-1,Math.min(1,dot(unit(a),unit(b)))))*180/Math.PI
function solve(m,start,target,pole,L,R,key){
 const d=sub(target,start),axisD=len(d)>.0001?unit(d):Z
 const r=Math.max(Math.abs(L-R)+.001,Math.min(L+R,len(d)))
 if(Math.abs(r-len(d))>.01)(m.warnings??=[]).push({key,mm:+Math.abs(r-len(d)).toFixed(2)})
 const k=(L*L-R*R+r*r)/(2*r)
 const arc=axis(sub(pole,start),axisD)
 return [add(add(start,axisD,k),arc,Math.sqrt(Math.max(0,L*L-k*k))),add(start,axisD,r)]
}
function foot(m,hip,s,c){
 const normal=unit(c.normal||Z),toe=axis(c.toe||Y,normal)
 let knee,ankle
 if(c.thigh){
   knee=add(hip,unit(c.thigh),434)
   ankle=add(knee,unit(c.shin||c.thigh),435)
 }else [knee,ankle]=solve(m,hip,add(c.sole,normal,76),c.pole||c.kneePole||add(hip,[s*60,400,0]),434,435,'ankle'+s)
 const sole=add(ankle,normal,-76)
 return {s,hip,knee,ankle,normal,toe,sole,heel:add(sole,toe,-69),tip:add(sole,toe,205),flex:angle(sub(knee,hip),sub(ankle,knee))}
}
function reach(m,S,s,c){
 let elbow,wrist,hand,direction
 const fingers=c.fingers&&unit(c.fingers)
 if(c.upper){
   elbow=add(S,unit(c.upper),322)
   wrist=add(elbow,unit(c.fore||c.upper),267)
   direction=fingers||unit(sub(wrist,elbow))
   hand=add(wrist,direction,67)
 }else{
   const pole=c.pole||add(S,[s*120,-230,-460])
   if(fingers){
     ;[elbow,wrist]=solve(m,S,add(c.to,fingers,-67),pole,322,267,'wrist'+s)
     direction=fingers;hand=add(wrist,direction,67)
   }else{
     ;[elbow,hand]=solve(m,S,c.to,pole,322,334,'hand'+s)
     direction=unit(sub(hand,elbow));wrist=add(hand,direction,-67)
   }
 }
 const rail=axis(c.rail||X,direction)
 const normal=axis(c.handNormal||mul(cross(rail,direction),c.palm||1),direction)
 return {s,S,elbow,wrist,hand,direction,rail,palm:c.palm||1,normal,open:!!c.open,flex:angle(sub(elbow,S),sub(wrist,elbow)),bend:angle(direction,sub(wrist,elbow))}
}
function openHand(m,a){
 const {hand:H,direction:F,normal:N,s}=a
 const U=mul(unit(cross(F,N)),s)
 const p=(u,v,h)=>add(add(add(H,U,u),F,v),N,h)
 m.group='hand'
 m.skin(spline([[-78,23,17],[-59,29,18],[-29,39,19],[0,43,17],[24,43,13],[37,36,9]].map(([v,w,h])=>[...p(0,v,0),w,h]),3),U,N,255,.82,24)
 for(let i=0;i<4;i++){
   const x=(i-1.5)*21,d=[98,109,102,85][i]
   m.tube([[x,16,-1,11],[x,41,-2,10.5],[x*1.1,d-17,-7,9],[x*1.13,d-5,-10,8],[x*1.13,d,-11,3]].map(([u,v,z,r])=>[...p(u,v,z),r]),10,255,U,.9,12,'finger')
   if(i<3)m.line([p(x+10.5,29,9),p(x+11,54,4),p(x+12,d-16,0)],3,57,4)
 }
 m.tube([[-20,-44,-1,15],[-39,-17,-3,14],[-54,9,-7,12],[-63,30,-9,10],[-64,37,-10,4]].map(([u,v,z,r])=>[...p(u,v,z),r]),13,255,U,.8,14,'finger')
}
const neutral=new Model()
drawSeated(neutral,{hip:[0,0,0],lean:0,reach:0,drop:0,arms:[],legs:[]})
function append(m,part,fn,omit){
 for(const obj of part.meshes)if(obj.group!==omit)m.meshes.push({...obj,verts:obj.verts.map(fn)})
 for(const line of part.lines)if(line.group!==omit)m.lines.push({...line,path:line.path.map(fn)})
}
function basis(Xa,Za){
 const z=unit(Za),x=axis(Xa,z),y=unit(cross(z,x))
 const world=([a,b,c])=>[a*x[0]+b*y[0]+c*z[0],a*x[1]+b*y[1]+c*z[1],a*x[2]+b*y[2]+c*z[2]]
 const local=p=>[dot(p,x),dot(p,y),dot(p,z)]
 return {x,y,z,world,local}
}
function limbAxes(base,u,v){
 if(Math.abs(dot(unit(u),base.x))<.988&&Math.abs(dot(unit(v),base.x))<.988)return base
 return basis(add(base.x,base.y,.4),base.z)
}
export function figure(m,c){
 const hip=c.hip,frame=basis(c.right||X,c.up||Z),{x,y,z}=frame
 const legs=[-1,1].map(s=>foot(m,add(hip,x,s*94),s,side(c.legs,s)))
 const arms=[-1,1].map(s=>{
   const S=add(add(hip,z,548),x,197*s)
   return reach(m,S,s,side(c.arms,s,S,legs))
 })
 const skull=[0,0,579]
 append(m,neutral,p=>{
   if(c.head&&p[2]>579){
     const u=Math.min(1,(p[2]-579)/80)
     p=add(skull,rotate(sub(p,skull),c.head*u*u*(3-2*u)))
   }
   return add(hip,frame.world(p))
 })
 for(const l of legs){
   const f=limbAxes(frame,sub(l.knee,l.hip),sub(l.ankle,l.knee)),piece=new Model()
   const r={...l}
   for(const k of ['hip','knee','ankle','normal','toe','sole'])r[k]=f.local(l[k])
   leg(piece,r);append(m,piece,f.world)
 }
 for(const a of arms){
   const f=limbAxes(frame,sub(a.elbow,a.S),sub(a.wrist,a.elbow)),piece=new Model()
   const r={...a}
   for(const k of ['S','elbow','wrist','hand','rail','direction'])r[k]=f.local(a[k])
   arm(piece,r);append(m,piece,f.world,a.open?'hand':undefined)
   if(a.open)openHand(m,a)
 }
 const pose={hip,up:z,right:x,forward:y,arms,legs}
 ;(m.poses??=[]).push(pose)
 m.pose=pose
 return pose
}
