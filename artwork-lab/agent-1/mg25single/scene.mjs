// Single-arm MG25 Pure Strength low row. Reuses the frozen lab frame and rail
// geometry from studies/mg25. Original fixed-brace, parked-arm and IK study.
// Geometry labels only. No width label is inferred from palm orientation.
import assert from 'node:assert/strict'
import {X,Y,Z,rad, Model, ortho, unit, dot, add, sub, mul, len, cross, spline} from '../../renderer/geometry.mjs'
import {solveArm, solveSeated, drawSeated} from '../../character/articulated.mjs'
import {shoes} from '../../studies/mg50/shoes.mjs'
export const variants = ['neutral','overhand']
export const views={full:{yaw:65,elevation:32},detail:{yaw:28,elevation:61,groups:['body','arm','hand','bar','link','pad','brace'],t:0.26}}
export const detailTime=()=>views.detail.t
const sides=[-1,1]
const seatZ=540, lean=10, hip=[0,-65,seatZ+103]
const bottom=[0,476,863],top=[0,564,1090],braceAxis=unit(sub(top,bottom))
const brace={hand:add(bottom,braceAxis,99),rail:braceAxis,palm:1,pole:[-350,192,721],wristLimit:14}
function lever(s,t,variant){
  const A=15*rad, cs=Math.cos(A), sn=Math.sin(A)
  const axle=[cs,s*sn,0], out=mul(axle,s), front=[-s*sn,cs,0], pivot=[s*170,741,1600]
  const angle=s<0?0:-((variant==='neutral'?10.9+t*16.1:10.9+t*24))*rad
  const rotate=v=>add(add(mul(v,Math.cos(angle)),cross(axle,v),Math.sin(angle)),axle,dot(axle,v)*(1-Math.cos(angle)))
  const map=(x,y,z)=>add(pivot,rotate(sub([s*x,y,z],pivot)))
  const elbow=map(310,226,1407), root=map(166,762,850)
  const neutral={hand:map(75,650,656),rail:rotate(unit([-s*.294,.397,1])),palm:-s,pole:[s*280,-220,844],wristLimit:45}
  const overhand={hand:map(246,728,759),rail:rotate(unit([1,-s*.05,s*.098])),palm:1,pole:[s*440,-195,811],wristLimit:18}
  return {s,t,axle,out,front,pivot,angle,rotate,map,elbow,root,neutral,overhand}
}
function assembly(variant,t){
  const arms=sides.map(s=>lever(s,t,variant))
  const feet=sides.map(s=>({sole:[s*210,256,0],normal:Z,toe:unit([s*.14,1,0]),kneePole:[s*225,415,545]}))
  const pose=solveSeated({hip,lean,reach:[25,43-71*t],drop:[4,3+2*t],hands:[brace,arms[1][variant]],feet,t})
  if (variant==='neutral') pose.arms[1]=diagonalGrip(pose.arms[1],arms[1].neutral)
  return {arms,pose}
}

// The diagonal MG25 rails cross the palm obliquely as the forearm retracts.
// Solve the wrist at fixed length, then turn the finger row onto the physical
// grip. The knuckles stay on the cylinder and the cuff stays on the wrist.
function diagonalGrip(arm,contact){
  const rail=contact.rail
  const phi=Math.max(0,Math.min(18,arm.bend-15))*rad
  if(!phi)return arm
  let solution=arm
  for(let i=0;i<5;i++){
    const radial=ortho(sub(arm.hand,solution.elbow),rail)
    const virtual=add(mul(rail,Math.cos(phi)),radial,-Math.sin(phi))
    solution=solveArm(arm.S,arm.s,{...contact,rail:virtual})
  }
  return {...solution,trueRail:rail,palmSkew:phi/rad}
}
function fitWrap(m,pose){
  for(const arm of pose.arms){
    if (!arm.trueRail)continue
    const {rail,direction,hand,trueRail}=arm
    const dir=ortho(direction,trueRail)
    const corrections=(p)=>{
      const v=sub(p,hand)
      const u=dot(v,rail),w=dot(v,direction)
      const amount=Math.max(0,Math.min(1,(w+64)/44))
      return add(add(p,sub(trueRail,rail),u*amount),sub(dir,direction),w*amount)
    }
    // The central brace crosses x=0. Only transform the working hand.
    for (const key of ['meshes','lines']) {
      const handParts=m[key].filter(o=>o.group==='hand')
      assert.equal(handParts.length%2,0)
      const pts=key==='meshes'?'verts':'path'
      for (const o of handParts.slice(handParts.length/2))o[pts]=o[pts].map(corrections)
    }
    arm.rail=trueRail
  }
}

// A wheel with genuine openings between hub and rim. The outer sleeve and
// web profiles travel with the lever. No lettering or manufacturer marks.
function plate(m,p,axis,front,tilt,tag){
  const u=unit(cross(axis,front)),v=unit(cross(u,axis))
  const start=tilt
  const point=([r,a,b])=>add(add(add(p,axis,b),u,r*Math.sin(a+start)),v,r*Math.cos(a+start))
  const sector=(profile,lo,hi,tone)=>{
    const rows=Math.ceil((hi-lo)*16),verts=[],faces=[]
    for(let i=0;i<=rows;i++){
      const a=lo+(hi-lo)*i/rows
      for(const [j,[r,b]] of profile.entries()){
        const k=verts.length,h=k-profile.length
        verts.push(point([r,a,b]))
        if(i&&j)faces.push(k,k-1,h,h,h-1,k-1)
      }
    }
    m.meshes.push({verts,faces,tone,group:m.group,tag})
  }
  const tau=Math.PI*2
  sector([[27,-23],[32,-23],[36,-19],[132,-19],[132,19],[36,19],[32,23],[27,23]],0,tau,139)
  sector([[24,-29],[46,-29],[53,-22],[53,22],[46,29],[24,29]],0,tau,92)
  sector([[190,-19],[205,-19],[205,19],[190,19],[190,-19]],0,tau,139)
  sector([[201,-19],[207,-23],[219,-23],[225,-17],[225,17],[219,23],[207,23],[201,19]],0,tau,69)
  const gap=.37
  for(const a of [0,Math.PI]){
    sector([[131.8,-19],[190.2,-19],[190.2,19],[131.8,19]],a+gap,a+Math.PI-gap,139)
    for (const b of [a-gap,a+gap]){
      const verts=[[132,b,-19],[190,b,-19],[190,b,19],[132,b,19]].map(point)
      m.meshes.push({verts,faces:[0,1,2,2,3,0],tone:106,group:m.group,tag})
    }
  }
}
function sleeve(m,p,axis,front,span,tilt,tag){
  const pt=x=>add(p,axis,x)
  m.rod(pt(-45),pt(12),45,80,tag)
  m.rod(pt(10),pt(span),24.8,207,tag)
  m.rod(pt(span-9),pt(span),25,119,tag)
  m.rod(pt(span),pt(span+2),16,188,tag)
  plate(m,pt(44),axis,front,tilt,tag)
}
const padCenter=[0,183.26,985]
function fixedFrame(m){
  m.group='base'
  const members=(path,dim,tone,axis=Z,exp=.40)=>m.tube(spline(path),dim,tone,axis,exp)
  const base=[
    [575,-222,65],[575,695,65],[571,876,65],[526,976,65],[422,1017,65],[0,1017,65]
  ]
  members([...base,...base.slice(0,-1).reverse().map(([x,y,z])=>[-x,y,z])],[40,25],161)
  m.tube([[0,-260,65],[0,1017,65]],[40,25],161,Z,.4)
  m.block([0,946,92],[384,150,30],131,10)
  for(const s of sides){
    const p=(x,y,z)=>[x*s,y,z]
    for(const [x,y] of [[575,-186],[300,1013],[0,-231]]) if(x||s===1)
      m.block(p(x,y,20),[61,65,40],69,11,.44)
    m.block(p(295,-56,46),[553,104,34],90,10)
    m.block(p(295,-56,68),[510,96,10],205,4)
    for(const y of [-77,-42])m.block(p(295,y,74),[438,7,3],133,1)
  }
  // Height-adjustable saddle on the sloping centre spine.
  m.tube([[0,205,50],[0,278,1079]],[40,31],157,X,.36)
  m.block([0,229,seatZ-94],[98,90,178],93,13)
  m.block([0,193,seatZ-115],[64,29,116],117,7)
  m.tube([[0,-151,seatZ-86],[0,224,seatZ-86]],[62,29],135,X,.41)
  m.block([0,0,seatZ-113],[303,341,34],77,13,.38)
  m.block([0,0,seatZ-48],[316,357,96],109,23,.45)
  m.meshes.at(-1).verts=m.meshes.at(-1).verts.map(([x,y,z])=>{
    const f=Math.max(0,y+65)
    const taper=Math.min(1,f/180)
    return [x*(1-.18*taper),y,z-Math.max(0,Math.min(.34*f,23+.20*y))*(z-seatZ+96)/96]
  })
  m.group='frame'
  m.tube([[0,260,1091],[0,673,1091]],[39,25],154,X,.38)
  m.tube([[-195,683,1091],[195,683,1091]],[40,29],154,Y,.38)
  m.group='brace'
  m.rod(top,bottom,16,69,'support')
  m.rod([0,481,876],[0,476,861],19,118,'support')
  m.group='frame'
  for(const s of sides){
    const pts=[[118,934,85],[118,934,732],[122,917,850],[145,832,951],[194,641,1135],
      [212,584,1279],[201,620,1390],[174,716,1486],[159,781,1516]].map(([x,y,z])=>[x*s,y,z])
    const pivot=[170*s,741,1600],out=unit([s,.268,0])
    members(pts,[58,39],160,out,.42)
    m.tube([[s*131,887,908],[s*154,814,1508]],[42,37],145,out,.38)
    m.tube([[s*157,784,1470],pivot],[83,39],128,out,.45)
    m.rod(add(pivot,out,-88),add(pivot,out,88),37,83,'bearing')
    m.group='storage'
    sleeve(m,[s*176,929,432],[s,0,0],Y,252,0,'parked')
    m.group='frame'
  }
  const pad=(c,size,tone)=>{
    const ang=lean*rad, cs=Math.cos(ang),sn=Math.sin(ang)
    m.block([0,0,0],size,tone,19,.43)
    m.meshes.at(-1).verts=m.meshes.at(-1).verts.map(([x,y,z])=>add(c,[x,cs*y+sn*z,cs*z-sn*y]))
  }
  m.group='pad'
  pad([0,padCenter[1]+50,976],[189,37,284],76)
  pad(padCenter,[202,114,307],105)
}
function movingLever(m,a){
  const {s,root,pivot,elbow,rotate,map,out,front,neutral,overhand}=a
  const over=mul(overhand.rail,s)
  const on=(r,b)=>add(r.hand,r===neutral?r.rail:over,b)
  m.group='lever'
  m.tube([pivot,elbow],[56,46],202,out,.39)
  m.tube([elbow,root],[56,46],202,out,.39)
  const boss=(p,r,width,tone)=>m.rod(add(p,out,-width),add(p,out,width),r,tone)
  boss(elbow,53,56,201)
  boss(elbow,28,63,94)
  boss(pivot,39,65,201)
  boss(pivot,28,93,81)
  boss(pivot,17,95,217)
  boss(root,35,60,186)
  m.group='load'
  const horn=unit([s,.254,.10]),loadAxis=rotate(horn)
  sleeve(m,add(elbow,loadAxis,63),loadAxis,rotate(front),270,0,'moving')
  m.group='link'
  m.tube(spline([root,map(68,735,850),map(30,725,837),on(neutral,147),on(neutral,129)]),14,79)
  m.tube(spline([root,map(330,820,850),map(374,813,843),map(387,747,802),map(364,723,771),on(overhand,92)]),14,79)
  m.group='bar'
  for(const [r,lo,hi] of [[neutral,-65,150],[overhand,-109,99]]){
    m.rod(on(r,lo),on(r,hi),16.5,160,'grip')
    m.rod(on(r,lo-3),on(r,lo+4),17,77,'end')
    m.rod(on(r,hi-12),on(r,hi+3),17,88,'end')
  }
}
export function scene(variant,t){
  const m=new Model()
  const {arms,pose}=assembly(variant,t)
  pose.variant=variant
  fixedFrame(m)
  for (const a of arms) movingLever(m,a)
  drawSeated(m,pose)
  m.group='shin'
  shoes(m,pose)
  fitWrap(m,pose)
  m.audit={degrees:-arms[1].angle/rad,parkedDegrees:arms[0].angle/rad,pivots:arms.map(a=>a.pivot),movingHorns:arms.map(a=>add(a.elbow,a.rotate(unit([a.s,.254,.10])),107)),
    fixedHorns:sides.map(s=>[s*220,929,432]),contacts:pose.arms.map(a=>a.hand),plateDiameter:450,contactSpacing:len(sub(pose.arms[0].hand,pose.arms[1].hand)),rails:[braceAxis,arms[1][variant].rail],palmSkew:pose.arms.map(a=>a.palmSkew||0),wristBend:pose.arms.map(a=>a.bend)}
  return m
}

const close=(a,b,tol=1e-4)=>assert.ok(Math.abs(a-b)<tol,`${a} vs ${b}`)
const distance=(a,b)=>len(sub(a,b))
function verifyMeshes(model) {
  const {pose,meshes,audit}=model
  const get=group=>meshes.filter(o=>o.group===group)
  const verts=group=>get(group).flatMap(o=>o.verts)
  const feet=verts('shin')
  const chestNormal=[0,Math.cos(lean*rad),-Math.sin(lean*rad)]
  const chestGap=Math.min(...verts('body').filter(([x,,z])=>Math.abs(x)<100&&z>846&&z<1129)
   .map(p=>dot(chestNormal,sub(padCenter,p))-57))
  close(chestGap,0,.1)
  const fingers=get('hand').filter(o=>o.tag==='finger')
  assert.equal(fingers.length,10)
  for(const [i,s] of sides.entries()){
    const foot=feet.filter(([x])=>s*x>0)
    const floor=foot.filter((p)=>Math.abs(p[2])<.001)
    assert.ok(floor.length>4&&floor.every(([x,y])=>s*x>100&&s*x<530&&y>10&&y<695))
    close(Math.min(...foot.map(p=>p[2])),0)
    const h=pose.arms[i].hand,r=audit.rails[i]
    // Both chosen contacts must lie on the physical rail, not just an IK target.
    const centroids=(s===-1?get('brace').slice(0,1):get('bar').filter(o=>o.tag==='grip'&&o.verts[0][0]*s>0)).map(o=>{
      const center=ps=>ps.reduce((a,p)=>add(a,p,1/ps.length),[0,0,0])
      return [center(o.verts.slice(0,24)),center(o.verts.slice(-24))]
    })
    assert.ok(centroids.some(([a,b])=>len(cross(sub(h,a),r))<1e-4&&len(cross(sub(h,b),r))<1e-4&&dot(sub(h,a),sub(h,b))<0))
    for (const finger of fingers.slice(5*i,5*i+5)) {
      const near=Math.min(...finger.verts.map(p=>len(cross(sub(p,h),r))))
      assert.ok(near>11&&near<17.5,`Finger radius ${near}`)
    }
    for (const [layer,c] of [['storage',audit.fixedHorns[i]],['load',audit.movingHorns[i]]]) {
      const parts=get(layer).filter(o=>o.verts[0][0]*s>0)
      const axis=layer==='storage' ? [s,0,0] : unit(sub(c,lever(s,pose.t,pose.variant).elbow))
      const outside=Math.max(...parts.flatMap(o=>o.verts.map(p=>len(cross(sub(p,c),axis)))))
      close(outside*2,450)
    }
  }
  return chestGap
}

export function validate(){
  const output={}
  for(const v of variants){
    let maxWrist=0,maxFlex=0,minFlex=180,maxSkew=0,previous
    const base=assembly(v,0).arms
    for(let n=0;n<=100;n++){
      const t=n/100,{arms,pose}=assembly(v,t)
      for(const [i,l] of arms.entries()){
        const a=pose.arms[i],leg=pose.legs[i],b=base[i]
        close(distance(a.hand,i===0?brace.hand:l[v].hand),0)
        close(distance(a.S,a.elbow),322)
        close(distance(a.elbow,a.wrist),267)
        close(distance(a.wrist,a.hand),67)
        close(distance(leg.hip,leg.knee),434)
        close(distance(leg.knee,leg.ankle),435)
        close(leg.sole[2],0)
        close(distance(l.pivot,b.pivot),0)
        close(distance(l.elbow,l.pivot),distance(b.elbow,b.pivot))
        close(distance(l.root,l.pivot),distance(b.root,b.pivot))
        close(distance(l.neutral.hand,l.overhand.hand),distance(b.neutral.hand,b.overhand.hand))
        if(i===1){
          close(distance(a.hand,l.pivot),distance(b[v].hand,b.pivot))
          close(distance(a.hand,l.elbow),distance(b[v].hand,b.elbow))
          close(dot(sub(a.hand,l.pivot),l.axle),dot(sub(b[v].hand,b.pivot),b.axle))
        }else{
          close(distance(l.elbow,b.elbow),0)
          close(distance(l[v].hand,b[v].hand),0)
          close(distance(a.hand,brace.hand),0)
        }
        assert.ok(a.flex>10&&a.flex<145&&a.bend<25&&a.elbow[0]*l.s>155)
        assert.ok(leg.flex>60&&leg.flex<125)
        maxWrist=Math.max(maxWrist,a.bend)
        maxSkew=Math.max(maxSkew,a.palmSkew||0)
        minFlex=Math.min(minFlex,a.flex)
        maxFlex=Math.max(maxFlex,a.flex)
        if(previous&&i===1){
          assert.ok(l.elbow[2]>previous[i].elbow[2])
          assert.ok(a.hand[1]<previous[i][v].hand[1]&&a.hand[2]>previous[i][v].hand[2])
        }
      }
      previous=arms
    }
    const checks=[0,views.detail.t,.25,.5,.75,1].map(t=>scene(v,t))
    const [first,last]=[checks[0],checks.at(-1)]
    const chestGap=Math.max(...checks.map(verifyMeshes))
    for(const m of checks){
      assert.deepEqual(m.audit.fixedHorns,first.audit.fixedHorns)
      const staticPart=k=>k.meshes.filter(o=>['base','frame','storage','pad','brace'].includes(o.group)||(['lever','load','link','bar'].includes(o.group)&&o.verts[0][0]<0))
      assert.deepEqual(staticPart(m),staticPart(first))
      assert.deepEqual(m.pose.arms[0],first.pose.arms[0])
      assert.deepEqual(m.audit.movingHorns[0],first.audit.movingHorns[0])
    }
    output[v]={samples:101,meshChecks:checks.length,minFlex,maxFlex,maxWrist,maxSkew,chestGap,
      plateRise:last.audit.movingHorns[1][2]-first.audit.movingHorns[1][2],
      parkedDegrees:first.audit.parkedDegrees,bracedContact:brace.hand,
      startDegrees:first.audit.degrees,endDegrees:last.audit.degrees}
  }
  return output
}

