// Arm-local lever and grip geometry for IL-ROW. Millimetres, facing +Y.
import assert from 'node:assert/strict'
import { X,Y,Z,rad,Model,unit,add,sub,dot,cross,mul,len,spline } from '../../renderer/geometry.mjs'
import { solveSeated, drawSeated } from '../../character/articulated.mjs'
import { shoes } from '../../studies/mg50/shoes.mjs'
const single=['closeNeutral','wideNeutral','closeOverhand','wideOverhand']
export const variants=[...single,...single.map(v=>'both'+v[0].toUpperCase()+v.slice(1))]
const position=v=>v.replace(/^both([A-Z])/,(_,c)=>c.toLowerCase())
export const views={full:{yaw:65,elevation:32,roll:0},detail:{yaw:28,elevation:61,roll:0,groups:['body','hand','arm','bar','link','support','pad']}}
export const detailTime=()=>.27
const sides=[-1,1],lean=10,seat=673,hip=[0,-65,seat+103],padCenter=[0,183.26,seat+445]
const brace={hand:[0,428,932],rail:unit([0,.79,1]),palm:1,pole:[-362,80,745],wristLimit:22}
const axes={
 closeNeutral:[[88,673,1137],[-.1,.28,1],-1],
 wideNeutral:[[325,680,1134],[.08,.41,1],-1],
 closeOverhand:[[181,654,1056],[1,-.03,-.19],1],
 wideOverhand:[[235,709,1216],[1,-.06,-.12],1],
}
function lever(s,a){
 const axis=unit([1,.25*s,0]),pivot=[s*393,430,588],out=mul(axis,s)
 const c=Math.cos(a),q=Math.sin(a)
 const rot=v=>add(add(mul(v,c),cross(axis,v),q),axis,dot(v,axis)*(1-c))
 const at=(x,y,z)=>add(pivot,rot(sub([s*x,y,z],pivot)))
 const grips={}
 for(const [key,[pt,dir,palm]] of Object.entries(axes)){
   const hand=at(...pt),rail=rot(unit([dir[0]*(palm===1?1:s),dir[1]*(palm===1?s:1),dir[2]*(palm===1?s:1)]))
   grips[key]={hand,rail,palm:palm===1?1:-s,pole:[s*(key.startsWith('wide')||key==='closeNeutral'?490:287),-245,949],wristLimit:20}
 }
 const hub=at(350,854,344)
 const horn=rot(unit([s,.06,0]))
 return {s,a,pivot,axis,out,at,rot,grips,hub,horn,load:add(hub,horn,104)}
}
const stops={closeNeutral:[0,41],wideNeutral:[0,49],closeOverhand:[0,55],wideOverhand:[0,39]}
function assembly(v,t){
 const key=position(v),both=key!==v
 const [lo,hi]=stops[key],work=lever(1,(lo+(hi-lo)*t)*rad),rest=lever(-1,both?work.a:0)
 const feet=sides.map(s=>({sole:[s*207,249,245],normal:Z,toe:unit([s*.06,1,0]),kneePole:[s*231,415,724]}))
 const reach=36-72*t
 const pose=solveSeated({hip,lean,reach:[both?reach:12,reach],drop:[12,12],hands:[both?rest.grips[key]:brace,work.grips[key]],feet,t})
 return {work,rest,pose}
}

const section=(m,a,b,w,h,tone=145,axis=X)=>m.tube([a,b],[w/2,h/2],tone,axis,.25)
function frame(m){
 m.group='base'
 const crossbar=(y,z,w,d,h)=>section(m,[-w/2,y,z],[w/2,y,z],d,h,147,Y)
 crossbar(1146,68,894,74,89)
 crossbar(-144,68,850,63,45)
 crossbar(331,257,844,54,74)
 for(const s of sides){
  const pt=(x,y,z)=>[x*s,y,z]
  section(m,pt(412,-310,68),pt(412,1146,68),68,89)
  for(const y of [-290,1146]){
   m.block(pt(412,y,12),[138,116,24],74,7)
   m.block(pt(412,y,21),[105,108,11],125,4)
  }
  for(const y of [-155,-120,976,1042]){
   m.rod(pt(442,y,68),pt(452,y,68),12,78)
   m.rod(pt(452,y,68),pt(455,y,68),7,194)
  }
  section(m,pt(412,46,74),pt(412,345,279),69,76)
  section(m,pt(412,343,280),pt(412,308,554),68,78)
  section(m,pt(412,348,274),pt(412,612,66),68,73)
  section(m,pt(412,311,532),pt(412,423,587),58,52)
  const pivot=lever(s,0)
  const p=d=>add(pivot.pivot,pivot.out,d)
  m.rod(p(-117),p(118),17,189)
  for(const d of [-110,110]){
   section(m,p(d),add(pt(412,322,412),X,d*s),26,60,131)
   m.rod(p(d-14),p(d+14),45,92)
   m.rod(p(d-20),p(d+20),26,171)
   m.rod(p(d-23),p(d+23),14,73)
  }
  m.block(pt(207,315,226),[161,322,38],96,10)
  m.block(pt(207,315,240),[153,306,10],68,4)
  for(const y of [187,214,241,268,295,322,349,376,403,430])m.line([pt(142,y,245),pt(273,y,245)],5,146,3)
  m.tube(spline([pt(73,315,274),pt(73,286,288),pt(73,256,309),pt(73,245,356)]),[23,13],102,X,.46)
 }
 section(m,[0,-144,67],[0,251,1241],60,54)
 section(m,[0,160,933],[0,604,67],54,58)
 section(m,[-421,604,67],[421,604,67],56,62,151,Y)
 section(m,[0,-177,553],[0,97,553],122,52,108)
 section(m,[0,0,476],[0,62,669],78,78,100)
 for(let i=0;i<6;i++)m.rod([27,15+10*i,509+i*30],[43,15+10*i,509+i*30],7,193)
 m.block([0,-16,seat-52],[316,356,96],104,24,.46,'saddle')
 m.meshes.at(-1).verts=m.meshes.at(-1).verts.map(([x,y,z])=>[x*(1-.17*Math.max(0,y+65)/215),y,z+4-Math.max(0,y+65)*.21])
 m.group='support'
 const at=d=>add(brace.hand,brace.rail,d)
 section(m,[0,232,798],at(-93),36,38,125)
 m.rod(at(-105),at(99),16.5,73,'brace')
 m.rod(at(97),at(105),17,139)
 m.group='pad'
 for(const [d,w,h,b,tone] of [[61,169,290,38,82],[0,201,333,114,106]]){
  m.block([0,d,0],[w,b,h],tone,19,.43)
  const c=Math.cos(lean*rad),s=Math.sin(lean*rad)
  m.meshes.at(-1).verts=m.meshes.at(-1).verts.map(([x,y,z])=>add(padCenter,[x,c*y+s*z,c*z-s*y]))
 }
}
function disc(m,a){
 const {load,horn}=a,up=unit(cross(horn,Y)),ahead=cross(up,horn)
 const loc=(r,u,d)=>add(add(add(load,horn,d),up,r*Math.sin(u)),ahead,r*Math.cos(u))
 function annulus(r1,r2,d,tone,start=0,end=2*Math.PI){
  const verts=[],faces=[],n=Math.ceil((end-start)*10)
  for(let i=0;i<=n;i++){
   const u=start+(end-start)*i/n
   for(const [r,v] of [[r1,-d],[r2,-d],[r2,d],[r1,d]])verts.push(loc(r,u,v))
   if(i)for(let j=0;j<4;j++){
    const p=i*4+j,q=i*4+(j+1)%4
    faces.push(p-4,q-4,p,q-4,q,p)
   }
  }
  for(const p of [0,4*n])faces.push(p,p+1,p+2,p,p+2,p+3)
  m.meshes.push({verts,faces,tone,group:m.group,tag:'plate'})
 }
 annulus(25,49,32,89)
 annulus(47,136,18,145)
 annulus(189,209,18,143)
 annulus(205,225,24,71)
 for(const u of [0,Math.PI])annulus(134,191,18,145,u+.38,u+Math.PI-.38)
}
function handle(m,a){
 const {s,pivot,out,hub,horn,at,grips}=a
 m.group=s>0?'active':'parked'
 const base=at(325,650,1029)
 m.tube(spline([hub,at(331,854,779),at(324,839,878),at(325,779,953),base]),[31,46],177,out,.33)
 m.tube(spline([pivot,at(322,622,718),at(321,663,814),base]),[28,38],174,out,.33)
 section(m,pivot,at(336,854,612),54,60,161,out)
 m.rod(add(pivot,out,-48),add(pivot,out,48),51,108)
 const pin=d=>add(hub,horn,d)
 m.rod(pin(-43),pin(66),44,83)
 m.rod(pin(58),pin(277),24.8,201)
 m.rod(pin(271),pin(281),25,90)
 disc(m,a)
 m.group='link'
 m.rod(add(base,out,-30),add(base,out,32),26,105)
 m.rod(add(base,out,28),add(base,out,36),12,211)
 const on=(v,t)=>add(grips[v].hand,grips[v].rail,v.endsWith('Neutral')?t:s*t)
 const [cn,wn,co,wo]=single
 for(const points of [
  [base,on(co,111),on(co,75)],
  [on(co,-65),at(104,657,1072),on(cn,-50)],
  [base,on(wn,-75),on(wn,-46)],
  [on(wn,55),at(326,710,1207),on(wo,65)]
 ])m.tube(spline(points),15,93)
 m.group='bar'
 for(const [v,lo,hi] of [[cn,-65,93],[wn,-66,66],[co,-73,95],[wo,-87,70]]){
  m.rod(on(v,lo),on(v,hi),16.5,116,'grip')
  for(const d of [lo,hi])m.rod(on(v,d-3),on(v,d+3),17,64)
 }
}
export function scene(v,t){
 const m=new Model(),{work,rest,pose}=assembly(v,t)
 frame(m)
 handle(m,rest)
 handle(m,work)
 drawSeated(m,pose)
 shoes(m,pose)
 m.audit={bilateral:v!==position(v),degrees:work.a/rad,load:work.load,leftLoad:rest.load,contacts:pose.arms.map(a=>a.hand),rails:pose.arms.map(a=>a.rail),wristBend:pose.arms.map(a=>a.bend)}
 return m
}

const distance=(a,b)=>len(sub(a,b))
const near=(a,b,tol=.001)=>assert.ok(Math.abs(a-b)<tol,'Expected '+b+', saw '+a)
const center=verts=>verts.reduce((p,x)=>add(p,x,1/verts.length),[0,0,0])
const vertices=(m,g)=>m.meshes.filter(o=>o.group===g).flatMap(o=>o.verts)
function auditMesh(m,base){
 const both=m.audit.bilateral
 const {arms}=m.pose
 const staticGeometry=k=>k.meshes.filter(o=>['support','pad','base'].includes(o.group)||(!both&&o.group==='parked'))
 assert.deepEqual(staticGeometry(m),staticGeometry(base))
 const fingers=m.meshes.filter(o=>o.tag==='finger')
 assert.equal(fingers.length,10)
 for(const [j,a] of arms.entries()){
  const contact=m.meshes.filter(o=>o.tag===((j||both)?'grip':'brace'))
  assert.ok(contact.some(o=>{
    const p=center(o.verts.slice(0,24)),q=center(o.verts.slice(-24))
    return len(cross(sub(a.hand,p),a.rail))<.001&&len(cross(sub(a.hand,q),a.rail))<.001&&dot(sub(p,a.hand),sub(q,a.hand))<0
  }))
  for(const f of fingers.slice(j*5,j*5+5)){
   const d=Math.min(...f.verts.map(p=>len(cross(sub(p,a.hand),a.rail))))
   assert.ok(d>=12&&d<=16.51)
  }
  const foot=vertices(m,'shin').filter(([x])=>x*a.s>0)
  near(Math.min(...foot.map(p=>p[2])),245)
  const sole=foot.filter(p=>Math.abs(p[2]-245)<.001)
  assert.ok(sole.length>=6&&sole.every(([x,y])=>Math.abs(x-a.s*207)<=76.5&&y>=162&&y<=468))
  const leverAt=lever(j?1:-1,(j||both)?m.audit.degrees*rad:0)
  const plates=m.meshes.filter(o=>o.tag==='plate'&&o.group===(j?'active':'parked')).flatMap(o=>o.verts)
  near(Math.max(...plates.map(p=>len(cross(sub(p,leverAt.load),leverAt.horn)))),225)
  assert.ok(Math.min(...plates.map(p=>p[2]))>112)
 }
 const normal=[0,Math.cos(lean*rad),-Math.sin(lean*rad)]
 const gap=Math.min(...vertices(m,'body').filter(([x,,z])=>Math.abs(x)<100&&z>955&&z<1280).map(p=>dot(sub(padCenter,p),normal)-57))
 near(gap,0,.1)
 return gap
}
export function validate(){
 const result={}
 for(const v of variants){
  const first=assembly(v,0),base=scene(v,0),key=position(v),both=key!==v
  let previous,elbowStep=0,maxWrist=0,minFlex=180,maxFlex=0
  for(let i=0;i<=100;i++){
   const {work,rest,pose}=assembly(v,i/100),a=pose.arms[1]
   for(const arm of pose.arms){
    near(distance(arm.S,arm.elbow),322)
    near(distance(arm.wrist,arm.elbow),267)
    near(distance(arm.wrist,arm.hand),67)
    maxWrist=Math.max(maxWrist,arm.bend)
   }
   for(const leg of pose.legs){
    near(distance(leg.hip,leg.knee),434)
    near(distance(leg.knee,leg.ankle),435)
    near(leg.sole[2],245)
   }
   near(distance(pose.arms[0].hand,both?rest.grips[key].hand:brace.hand),0)
   if(both){
    const mirror=([x,y,z])=>[-x,y,z]
    for(const k of ['S','elbow','wrist','hand'])near(distance(pose.arms[0][k],mirror(a[k])),0)
    near(distance(rest.load,mirror(work.load)),0)
   }
   near(distance(a.hand,work.grips[key].hand),0)
   if(!both)near(distance(rest.load,first.rest.load),0)
   near(distance(work.load,work.pivot),distance(first.work.load,first.work.pivot))
   near(distance(work.load,a.hand),distance(first.work.load,first.pose.arms[1].hand))
   near(distance(a.hand,work.pivot),distance(first.pose.arms[1].hand,work.pivot))
   minFlex=Math.min(minFlex,a.flex)
   maxFlex=Math.max(maxFlex,a.flex)
   if(previous){
    assert.ok(work.load[2]>previous.work.load[2])
    assert.ok(a.hand[1]<previous.a.hand[1])
    elbowStep=Math.max(elbowStep,distance(a.elbow,previous.a.elbow))
   }
   previous={work,a}
  }
  assert.ok(elbowStep<15&&minFlex>10&&maxFlex<145&&maxWrist<=22)
  const samples=[0,detailTime(v),.5,.75,1]
  const gap=Math.max(...samples.map(t=>auditMesh(scene(v,t),base)))
  result[v]={samples:101,meshChecks:samples.length,elbowStep,minFlex,maxFlex,maxWrist,chestGap:gap,
   plateRise:previous.work.load[2]-first.work.load[2],attachment:'',position:key,bilateral:both,review:'study'}
 }
 return result
}
