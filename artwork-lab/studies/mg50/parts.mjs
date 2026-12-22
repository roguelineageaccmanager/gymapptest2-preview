// Shared construction for the two lever and carriage studies, in mm.
import assert from 'node:assert/strict'
import { Model, X, Z, add, sub, dot, unit, cross, len, rad, spline } from '../../renderer/geometry.mjs'
import { seated, solveSeated } from '../../character/articulated.mjs'
import { shoes, supportHead } from './shoes.mjs'

export const sides=[-1,1]
export const tilt=a=>[0,Math.cos(a*rad),Math.sin(a*rad)]
export const rnd=v=>Math.round(v*1000)/1000
const around=p=>p.map(rnd)
export const dist=(a,b)=>len(sub(a,b))
export const close=(x,y,tol=1e-4)=>assert.ok(Math.abs(x-y)<tol,'Expected '+y+', got '+x)
export const range=(x,a,b)=>assert.ok(x>=a&&x<=b,'Outside interval '+[x,a,b].join(', '))
export const beam=(m,a,b,w,h,tone=152,tag='')=>m.tube([a,b],[w/2,h/2],tone,X,.45,24,tag)
export const tube=(m,points,w,h,tone=152)=>m.tube(spline(points),[w/2,h/2],tone,X,.56)
export function pad(m,center,dir,width,height,depth,tone=95,tag='') {
  const shape=[[-.5,.82,.6],[-.482,.956,.91],[-.443,1,1],[.443,1,1],[.482,.956,.91],[.5,.82,.6]]
  m.skin(shape.map(([v,w,h])=>[...add(center,dir,v*height),w*width/2,h*depth/2]),X,unit(cross(X,dir)),tone,.49,36,tag)
}
export function disc(m,at,offset,storage=false,diameter=450) {
  const a=offset,b=a+55,r=diameter/2
  m.rod(at(a),at(b),r,84,storage?'storage':'disc')
  m.rod(at(a-3),at(b+3),r-23,150)
  m.rod(at(a-6),at(b+6),50,97)
  m.rod(at(a-10),at(b+11),34,195)
  for(const sign of sides) {
    const p=z=>add(at(b+4),[0,sign*r*.62,z])
    m.tube([[-48,18],[-36,25],[36,25],[48,18]].map(([z,w])=>[...p(z),2,w]),1,69,X,.6)
  }
}
export function sleeve(m,at,a,b,tag='horn') {
  m.rod(at(a),at(a+45),47,105)
  m.rod(at(a+34),at(b),24,205,tag)
  m.rod(at(b-22),at(b+2),25,145)
  m.rod(at(b+1),at(b+4),20,216)
}
export function grip(m,hand,axis) {
  m.rod(add(hand,axis,-97),add(hand,axis,99),17,60,'grip')
  for(const s of sides)m.rod(add(hand,axis,96*s),add(hand,axis,104*s),18,155)
}
// All contact points are generated in a physical plane. The working stance
// changes the solution along the mechanism, never the plane's dimensions.
export function board(m,{center,rising,normal,width,height},split) {
  m.group='plate'
  const p=(x,z,d=0)=>add(add(add(center,X,x),rising,z),normal,d)
  pad(m,p(0,0,-34),rising,width+10,height+6,58,split?143:106,'backing')
  const gap=split?8:4
  for(const s of sides) {
    const w=width/2-gap
    pad(m,p(s*(gap+w/2),0,-2.5),rising,w,height,5,split?200:144,'tread')
    for(let i=-4;i<=4;i++) {
      const row=height/10*i
      if(split) {
        for(let j=0;j<4;j++) {
          const u=s*(gap+w*(j+.5)/4)
          m.line([p(u-23,row),p(u,row),p(u+23,row)],6,126,2)
        }
      } else m.line([p(16*s,row),p(s*w/2,row),p(s*(w-23),row)],11,88,2)
    }
  }
  return p
}
export function stanceState({stance,mechanism,hands,rest,lean,reach,startFlex,finishFlex},v,t) {
  const [offset,height,turn]=stance[v]
  const foot=(state,s)=>({
    sole:add(add(state.center,state.rising,height),X,s*offset),
    normal:state.normal,toe:unit(add(state.rising,X,s*Math.tan(turn*rad))),
    kneePole:add(state.hip,[s*(offset+20),0,540]),
  })
  function root(flex) {
    const distance=Math.sqrt(434**2+435**2+2*434*435*Math.cos(flex*rad))
    let l=-1,h=1
    for(let i=0;i<36;i++) {
      const k=(l+h)/2,state=mechanism(k)
      if(dist(add(foot(state,1).sole,state.normal,76),add(state.hip,X,94))>distance)h=k
      else l=k
    }
    assert.ok(l>-.999&&h<.999,v+' outside travel')
    return (l+h)/2
  }
  const start=root(startFlex),end=root(finishFlex),position=start+(end-start)*t
  const state=mechanism(position),inactive=v==='single'?rest(state):null
  const feet=sides.map(s=>inactive&&s===inactive.side?inactive:foot(state,s))
  const options={hip:state.hip,lean,reach,hands:hands(state),feet,t}
  return {...state,start,end,position,options,inactive}
}
export function pressScene(state,station) {
  const m=new Model()
  const {center,options,width,height}=state
  const {back,thickness,extra}=station(m,state)
  const pose=seated(m,options)
  const headRecline=back?supportHead(m,pose.hip,pose.lean,back,thickness):0
  shoes(m,pose)
  m.audit={feet:pose.legs.map(l=>around(l.sole)),kneeFlex:pose.legs.map(l=>rnd(l.flex)),
    hands:pose.arms.map(a=>around(a.hand)),wristBend:pose.arms.map(a=>rnd(a.bend)),
    footplateMm:[width,height],plateCenter:around(center),hip:around(pose.hip),
    headRecline:rnd(headRecline),...extra}
  return m
}
const ring=(obj,end)=>obj.verts.slice(end*24,end*24+24).reduce((a,p)=>add(a,p,1/24),[0,0,0])
const tagged=(m,tag)=>m.meshes.filter(o=>o.tag===tag)
export function checkHands(m) {
  const grips=tagged(m,'grip')
  assert.equal(grips.length,2)
  const digits=tagged(m,'finger')
  assert.equal(digits.length,10)
  for(const [j,g] of grips.entries()) {
    const a=m.pose.arms[j],origin=ring(g,0),axis=unit(sub(ring(g,1),origin))
    const distToGrip=p=>len(cross(sub(p,origin),axis))
    close(distToGrip(a.hand),0)
    range(dot(sub(a.hand,origin),axis),82,115)
    const fingers=digits.filter(f=>Math.sign(f.verts[0][0])===a.s)
    assert.equal(fingers.length,5)
    for(const f of fingers)range(Math.min(...f.verts.map(distToGrip)),9,17.1)
  }
}
export function checkLimbs(pose) {
  for(const a of pose.arms) {
    close(dist(a.S,a.elbow),322)
    close(dist(a.elbow,a.wrist),267)
    close(dist(a.wrist,a.hand),67)
    range(a.bend,0,20)
  }
  for(const l of pose.legs) {
    close(dist(l.hip,l.knee),434)
    close(dist(l.knee,l.ankle),435)
    close(dist(l.ankle,l.sole),76)
    range(l.flex,5,145)
  }
}
export function checkDisc(m,diameter=450) {
  const discs=tagged(m,'disc')
  assert.ok(discs.length>0)
  for(const d of discs)for(const p of d.verts)close(len(cross(sub(p,ring(d,0)),X)),diameter/2)
  return discs.length
}
export function validatePress({variants,setup,scene,detailTime,test,split}) {
  const report={samples:0,meshSamples:0,variants:{}}
  const reference=setup(variants[0],detailTime(variants[0]))
  const fixed=scene(variants[0],0).meshes.filter(o=>o.group==='base')
  for(const v of variants) {
    let edge=Infinity,ankleMin=180,ankleMax=0,lastPosition=-Infinity,lastFlex=180
    let lowestHeel=Infinity
    let minRest=Infinity,maxRest=0
    const details=setup(v,detailTime(v))
    close(dist(details.center,reference.center),0)
    for(let i=0;i<=100;i++) {
      const state=setup(v,i/100),p=solveSeated(state.options)
      checkLimbs(p)
      test(state,p)
      assert.ok(state.position>lastPosition)
      lastPosition=state.position
      for(const l of p.legs) {
        if(l.s===state.inactive?.side) {
          close(dot(sub(l.sole,state.inactive.sole),Z),0)
          range(Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad,60,120)
          minRest=Math.min(minRest,l.flex)
          maxRest=Math.max(maxRest,l.flex)
          continue
        }
        assert.ok(l.flex<lastFlex)
        for(const pt of [l.sole,l.tip,l.heel])close(dot(sub(pt,state.center),state.normal),0)
        const ankle=Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad
        ankleMin=Math.min(ankle,ankleMin)
        ankleMax=Math.max(ankle,ankleMax)
        range(ankle,60,120)
      }
      lastFlex=p.legs.find(l=>l.s!==state.inactive?.side).flex
      report.samples++
    }
    for(const t of [0,detailTime(v),1]) {
      const st=setup(v,t),m=scene(v,t)
      checkHands(m)
      if(split)assert.equal(checkDisc(m),2)
      const current=m.meshes.filter(o=>o.group==='base')
      assert.equal(current.length,fixed.length)
      for(const [j,obj]of current.entries())assert.deepEqual(obj.verts,fixed[j].verts)
      const soles=m.meshes.filter(o=>o.group==='shin'&&o.tone===173)
      assert.equal(soles.length,2)
      for(const [k,obj] of soles.entries()) {
        const idle=st.inactive?.side===sides[k]
        const plane=idle?st.inactive.sole:st.center,n=idle?st.inactive.normal:st.normal
        let touches=0,heelGap=Infinity
        for(const p of obj.verts) {
          const d=dot(sub(p,plane),n)
          assert.ok(d>=-1e-5)
          if(d<1e-5)touches++
          if(!idle) {
            const x=Math.abs(p[0])
            edge=Math.min(edge,x-(split?8:4),st.width/2-x,st.height/2-Math.abs(dot(sub(p,plane),st.rising)))
          } else {
            const {surface,w,h}=st.inactive
            range(p[2]-surface[2],-1e-5,110)
            heelGap=Math.min(heelGap,p[2]-surface[2])
            range(p[0]-surface[0],-w/2,w/2)
            range(p[1]-surface[1],-h/2,h/2)
          }
        }
        assert.ok(touches>=8)
        if(idle){close(heelGap,0);lowestHeel=Math.min(lowestHeel,heelGap)}
      }
      report.meshSamples++
    }
    assert.ok(edge>=25,'Edge clearance '+edge)
    report.variants[v]={ankleAngleDeg:[rnd(ankleMin),rnd(ankleMax)],edgeClearanceMm:rnd(edge),
      ...(maxRest?{restingKneeFlexDeg:[rnd(minRest),rnd(maxRest)],heelGapMm:rnd(lowestHeel)}:{})}
  }
  return report
}
