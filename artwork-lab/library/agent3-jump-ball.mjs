// Spherical medicine ball with panel seams. Visual reference Technogym A0001-MB.
// Position specified by ball centre in millimetres. Each hand is solved from
// the moving sphere, then the open palm and fingertips follow its curvature.
import {assert,Model,add,sub,X,Y,Z,mul,unit,cross,dot,spline,ortho,mix,avatar,both,rotate,arc,forward,sin,cos,blend,moveMeshes,swing,reachTo,dist,stance,freeLeg,solveLeg,draw,open,body,foot,legs,spec,clamp,from,ease,axis,sagittal,armDrive} from './agent3-jump-motion.mjs'
export {assert,Model,add,sub,X,Y,Z,mul,unit,cross,dot,spline,ortho,mix,avatar,both,rotate,arc,forward,sin,cos,blend,moveMeshes,swing,reachTo,dist,stance,freeLeg,solveLeg,draw,open,body,foot,legs,spec,clamp,from,ease,axis,sagittal,armDrive}
export function medicine(m,c,r){
 m.group='bar'
 m.oval(c,[r,r,r],120,'medicine')
 for(const az of [-55,42]){
   const u=forward(0,az)
   m.tube(Array.from({length:49},(_,j)=>add(add(c,Z,(r-.4)*cos(7.5*j)),u,(r-.4)*sin(7.5*j))),2.4,74)
 }
}
export function armsOn(b,c,r,opt={}){
 const {pole=[292,-210,-430],bias=[0,-.17,-.1],one=0,other,spread=0}=opt
 return both.map(s=>{
   if(one&&one!==s)return other(s)
   const R=unit([s,bias[1],bias[2]])
   const target=add(c,R,r+15+spread)
   const axis=unit(sub(target,b.S(s))),elbow=[s*pole[0],pole[1],pole[2]]
   const rail=unit(cross(axis,elbow))
   return reachTo(b,s,target,rail,1,add(b.S(s),elbow),24)
 })
}
function cup(m,a,c,r){
 const {wrist:w,hand:h,s}=a
 const N=unit(sub(h,c)),D=ortho(sub(h,w),N),B=unit(cross(N,D))
 const pt=(x,y,z)=>add(c,unit(add(add(N,D,y/r),B,x/r)),r+z)
 m.group='hand'
 const rows=[[-60,26,22],[-34,33,19],[-5,40,17],[14,39,13],[25,37,11]]
 m.skin(spline(rows.map(([y,b,d],j)=>[...mix(w,pt(0,y,d),j===0?0:j===1?.7:1),b,d])),B,N,255,.82)
 for(let i=0;i<4;i++){
   const x=(i-1.5)*22,length=[86,95,89,80][i]
   m.tube(spline([[14,11],[32,11],[length-16,9],[length-6,8],[length,3]].map(([y,d])=>[...pt(x*(1+(y-14)*.002),y,9),d])),10,255,B,.90,16,'finger')
 }
 m.tube(spline([[-25,-28,14],[-9,-41,13],[4,-57,12],[13,-70,9],[18,-74,4]].map(([y,x,d])=>[...pt(x*s,y,11),d])),11,255,N,.88,16,'finger')
}
export function press(m,b,c,t,opts={}){
 const {r=139,flying=null,one=0,head=-b.lean*.55,extra={},arms=armsOn(b,c,r,opts)}=opts
 draw(m,b,arms,t,{head,hands:false,extra})
 if(flying)open(m,arms)
 else {
   m.meshes=m.meshes.filter(o=>o.group!=='hand')
   m.lines=m.lines.filter(o=>o.group!=='hand')
   for(const a of arms)if(one&&a.s!==one){
     const layer=new Model()
     open(layer,[a])
     m.meshes.push(...layer.meshes)
     m.lines.push(...layer.lines)
   }else cup(m,a,c,r)
 }
 const centre=flying??c
 medicine(m,centre,r)
 const gaps=arms.map(a=>dist(a.hand,centre)-r)
 if(!flying)for(const [i,d] of gaps.entries())if(!one||arms[i].s===one)assert.ok(Math.abs(d-15)<.001,'hand span '+d)
 const shell=Math.min(...m.meshes.filter(o=>o.group==='body').map(o=>Math.min(...o.verts.map(p=>dist(p,centre)-r))))
 assert.ok(shell>-.5,'ball crosses torso '+shell)
 assert.ok(centre[2]>=r-.01,'ball through floor '+centre[2])
 Object.assign(m.audit,{ball:centre,radius:r,handCentreGaps:gaps,torsoGap:shell,released:!!flying})
 return m
}
