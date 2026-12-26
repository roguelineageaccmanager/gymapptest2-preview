// Single leg hip thrust. The assigned pair supplies the pose and the PG04 the flat split pads.
// https://www.technogym.com/en-US/product/adjustable-bench_PG04.html
import assert from 'node:assert/strict'
import {Model,add,sub,X,Y,mix} from '../renderer/geometry.mjs'
import {both,forward,rotate,moveMeshes,swing,dist,sin,cos} from './athlete.mjs'
import {drawSeated} from '../character/articulated.mjs'
import {freeLeg} from './agent3-pilot.mjs'
import {openHands} from './agent3-pressups.mjs'
import {pg04} from './agent3-bench.mjs'
import {finish,footIK,close,torso,wrap} from './agent3-contact.mjs'

export const entries=[{id:'single leg hip thrust',view:{yaw:-114,elevation:16},
 support:'Upper back on the flat bench, fingers curled over its front edge. The right sole stays planted as the hips rise. The left leg stays extended.'}]
const H=420,C=180
const template=new Model()
drawSeated(template,{hip:[0,0,0],lean:0,reach:0,drop:0,legs:[],arms:[],t:0})
// Use the back mesh and the rounded leading edge of the pad. Test mesh edges at the
// breaks in the pad profile too, so no triangle can pass through the support.
function contact({verts,faces}){
 let point,gap=Infinity
 function test(p){
   const [,y,z]=p
   if(y> -199.99999||y< -494)return
   const h=Math.min(H,H-4.5-(y+204.2)*4.5/10.8,H-15-(y+200)*10.5/4.2)
   if(z-h<gap){gap=z-h;point=p}
 }
 for(const v of verts)test(v)
 for(let i=0;i<faces.length;i++){
   const a=verts[faces[i]],b=verts[faces[i%3===2?i-2:i+1]]
   if(a[1]>-200&&b[1]>-200||a[1]<-215&&b[1]<-215)continue
   for(const y of [-200,-204.2,-215])if(a[1]<y&&y<b[1])test(mix(a,b,(y-a[1])/(b[1]-a[1])))
 }
 return {point,gap}
}
// Solve the elbow on the horizontal slice of the two limb spheres. The heel of
// each palm stays on the same spot. Elbows may roll along the pad as the back pivots.
const width=447,wy=-252
function folded(b,s){
 const S=b.S(s),W=[s*width,wy,H+31],z=H+55
 const x=width-197,y=wy-S[1],d=Math.hypot(x,y)
 const r=322**2-(S[2]-z)**2,f=267**2-(W[2]-z)**2
 const a=(r-f+d*d)/(2*d),h=Math.sqrt(r-a*a)
 const E=[s*(197+(x*a+y*h)/d),S[1]+(y*a-x*h)/d,z]
 const arm=swing(b,s,sub(E,S),sub(W,E),X,1,0,[s*.22,1,-.38])
 close(dist(arm.wrist,W))
 return arm
}
function fingers(m,arms){
 openHands(m,arms,{width,H})
 moveMeshes(m,([x,y,z])=>{
   const d=y+225,h=z-H
   const a=Math.max(0,Math.min(Math.PI/2,d/25))
   return [x,-225+Math.min(0,d)+Math.sin(a)*(25+h),H-25+Math.cos(a)*(25+h)-Math.max(0,d-Math.PI/2*25)]
 },['hand'])
 for(const o of m.meshes.filter(o=>o.group==='hand'&&o.tag!=='finger')){
   assert.ok(o.verts.some(([x,y,z])=>Math.abs(z-H)<.02&&y<-216))
 }
}
export function scene(e,t){
 const m=new Model(),angle=42-40*t,lean=angle-90
 const y=-210+434*cos(angle)+115*sin(angle)
 const back=template.meshes[0]
 const {gap}=contact({verts:back.verts.map(p=>add(rotate(p,lean),Y,y)),faces:back.faces})
 const hip=[0,y,-gap],b=torso(hip,lean)
 b.legs=[freeLeg(add(hip,X,-94),-1,forward(21-21*t),forward(19-21*t),90),
   footIK(b,1,[105,657,0],0,[112,690,1200],4)]
 const arms=both.map(s=>folded(b,s))
 wrap(m,b,arms,t,15)
 fingers(m,arms)
 const scapula=contact(m.meshes[0])
 close(scapula.gap)
 const forearmGap=Math.min(...m.meshes.filter(o=>o.group==='arm').flatMap(o=>o.verts.map(p=>p[2]-H)))
 assert.ok(forearmGap>0,'forearm gap '+forearmGap)
 assert.deepEqual(b.legs[1].sole,[105,657,0])
 close(b.legs[1].heel[2])
 close(b.legs[1].tip[2])
 assert.ok(b.legs[0].heel[2]>100)
 assert.ok(Math.abs(scapula.point[0])<100&&scapula.point[1]>=-245)
 if(t===1)assert.ok(Math.abs(b.legs[1].knee[1]-b.legs[1].ankle[1])<10)
 const bench=new Model()
 pg04(bench,true)
 moveMeshes(bench,p=>add(p,X,-C))
 m.meshes.push(...bench.meshes)
 m.lines.push(...bench.lines)
 return finish(m,{scapula,forearmGap,wrists:arms.map(a=>a.wrist),heel:b.legs[1].heel,tip:b.legs[1].tip})
}
