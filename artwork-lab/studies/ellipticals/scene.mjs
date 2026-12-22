import {Model,add,sub,X,Y,Z,rad,spline,len,dot,unit} from '../../renderer/geometry.mjs'
import {motion,sides,crank,ramp,slope} from './motion.mjs'
import {runner} from '../treadmill/runner.mjs'
export const variants=['synchro','vario']
export const hasDetail=false
export const views={full:{yaw:77,elevation:12,pad:1.074}}
const disc=(m,p,w,r,c)=>m.rod(add(p,X,-w),add(p,X,w),r,c)
function panel(m,P){
  const u=[0,Math.sin(.386),Math.cos(.386)],b=[0,u[2],-u[1]]
  const slab=(offset,w,h,r,tone)=>{
    const start=add(P,b,offset)
    m.skin([[-1,-23],[-.96,-7],[-.89,0],[.89,0],[.96,-7],[1,-23]].map(([f,d])=>
      [...add(start,u,h*f/2),w/2+d,r]),X,b,tone,.38)
  }
  slab(0,378,298,23,147)
  slab(-23,369,285,10,99)
  slab(-33,329,246,3,68)
}

function fixed(m){
  m.group='base'
  for(const s of sides){
    for(const y of [-1048,772])m.block([s*262,y,36],[152,180,69],111,22)
  }
  m.tube([[-318,-1048,41],[318,-1048,41]],[37,44],134,Z,.46)
  m.tube([[-318,772,41],[318,772,41]],[37,44],134,Z,.46)
  m.block([0,-114,75],[179,1962,83],130,29,.37)
  m.group='frame'
  m.skin(spline([[94,94,346,-680],[150,109,348,-679],[346,109,236,-687],
    [573,96,171,-735]].map(([z,x,d,y])=>[0,y,z,x,d]),3),X,Y,145,.47)
  disc(m,crank,101,328,135)
  disc(m,crank,112,305,101)
  disc(m,crank,120,278,136)
  for(const s of sides){
    const x=s*133
    const base=add(add(ramp,X,x),[0,-slope[2],slope[1]],-80)
    const tip=add(base,slope,942)
    m.tube([base,tip],[57,53],142,X,.54)
    m.rod(tip,[x,762,106],42,143)
    m.rod([x,-156,82],base,39,133)
  }
  m.tube(spline([[0,680,106],[0,869,112],[0,956,178],[0,944,301],[0,664,1048],
    [0,658,1187],[0,742,1300],[0,810,1480]],3),[86,39],182,X,.53)
  m.skin(spline([[0,787,52,101,161],[0,825,139,112,139],[0,899,324,97,82],[0,918,408,87,52]],3),X,Y,133,.49)
  m.rod([-298,682,1054],[298,682,1054],31,128)
  panel(m,[0,724,1503])
  m.block([0,631,1301],[214,154,29],93,12)
  for(const s of sides)m.tube(spline([[s*73,665,1170],[s*174,635,1231],[s*191,467,1274],[s*185,536,1420]],4),17,96,X)
}
function vario(m){
  m.group='base'
  m.block([0,129,61],[548,1571,106],132,39,.33)
  m.block([0,-684,52],[644,441,95],131,33)
  m.block([0,-684,94],[614,401,21],98,9)
  m.group='frame'
  m.tube(spline([[0,647,98],[0,896,132],[0,975,283],[0,954,938]],3),[123,40],189,X,.54)
  m.skin(spline([[0,750,229,109,94],[0,751,314,162,210],[0,753,720,178,222],[0,757,1032,171,226]],3),X,Y,148,.59)
  const hub=[0,757,1042]
  disc(m,hub,190,258,123)
  disc(m,hub,210,210,145)
  disc(m,hub,297,73,109)
  for(const s of sides){
    m.tube(spline([[s*325,552,65],[s*325,504,517],[s*325,411,835],[s*325,312,1042]],4),[35,29],181,X,.62)
    m.tube([[s*319,-98,1042],[s*319,760,1042]],[41,76],131,X,.51)
    disc(m,[s*319,-98,1042],41,74,130)
    m.block([s*264,668,52],[188,361,72],108,21)
    m.rod([s*325,-16,1042],[s*230,-16,1042],26,130)
  }
  m.tube(spline([[0,721,1139],[0,631,1301],[0,625,1487]],3),[63,39],170,X,.53)
  m.block([0,563,1293],[234,202,36],103,11)
  panel(m,[0,634,1506])
}
function drive(m,g,syn){
  const {plate,toe,normal,hand,rail,eye,P,pivot,joint}=g
  m.group='drive'
  if(syn){
    const {A,roller}=g
    disc(m,A,26,34,132)
    disc(m,A,29,17,84)
    m.tube([A,roller],[34,29],128,X,.45)
    disc(m,roller,58,27,83)
    m.rod(roller,joint,20,129)
    m.tube([joint,eye],[23,19],99,X,.49)
    m.tube(spline([eye,P(129,-219),P(121,-85),P(71,-32),pivot,P(-140,42),
      P(-293,96),P(-302,191),add(hand,rail,-92)],3),23,128,X)
  }else{
    m.tube(spline([eye,P(-34,-435),pivot,P(-98,157),P(-331,219),P(-432,263),
      add(hand,rail,-91)],3),22,118,X)
    m.tube([joint,g.end],[45,22],137,X,.4)
    m.rod(eye,joint,28,133)
    m.rod(g.end,g.anchor,27,103)
    disc(m,g.anchor,16,56,138)
    m.group='cable'
    m.rod(g.anchor,g.outlet,4,36)
    m.group='drive'
  }
  disc(m,eye,33,26,87)
  disc(m,pivot,36,32,115)
  m.group='bar'
  m.rod(add(hand,rail,-112),add(hand,rail,148),16.5,65,'rail-grip')
  m.rod(add(hand,rail,148),add(hand,rail,158),18,99)
  const sole=(d,z)=>add(add(plate,toe,d),normal,z)
  m.group='pedal'
  m.tube([sole(-119,-38),sole(104,-38)],[57,28],129,X,.45)
  m.skin([-196,-159,167,196].map(d=>[...sole(d,-16),Math.abs(d)>190?78:94,16]),X,normal,97,.39,24,'platform')
  m.rod(sole(125,-20),syn?g.roller:g.end,25,111)
  m.rod(add(sole(178,4),X,-79),add(sole(178,4),X,79),13,117)
  m.rod(add(sole(-170,1),X,-79),add(sole(-170,1),X,79),9,117)
}
export function scene(v,t){
  if(!variants.includes(v))throw Error('Unknown elliptical')
  const m=new Model(),{k,p,syn}=motion(v,t)
  if(syn)fixed(m)
  else vario(m)
  k.forEach((g)=>drive(m,g,syn))
  runner(m,p)
  m.audit={machine:syn?'DFH-DGE':'DFF-DGE',pedals:k.map(g=>g.plate)}
  return m
}
const distance=(a,b)=>len(sub(a,b))
const range=a=>[Math.min(...a),Math.max(...a)].map(n=>Number(n.toFixed(3)))
function ensure(ok,why){if(!ok)throw Error(why)}
export function validate(){
  const stats={}
  let maxError=0
  const exact=(a,b)=>{maxError=Math.max(maxError,Math.abs(a-b))}
  for(const name of variants){
    const fixed=m=>JSON.stringify(m.meshes.filter(o=>['base','frame'].includes(o.group)))
    const start=scene(name,0),end=scene(name,1)
    ensure(fixed(start)===fixed(end),name+' frame')
    for(const m of [start,end]){
      const fingers=m.meshes.filter(o=>o.tag==='finger')
      ensure(fingers.length===10,name+' hand geometry')
      for(const [j,g] of m.pose.arms.entries()){
        for(const f of fingers.slice(j*5,j*5+5)){
          const r=Math.min(...f.verts.map(pt=>{const d=sub(pt,g.hand);return len(add(d,g.rail,-dot(d,g.rail)))}))
          ensure(r>11&&r<17.5,name+' digital grip')
        }
      }
    }
    const knees=[],ankles=[],elbows=[],wrists=[],motionStep=[],pitch=[]
    let previous
    const base=motion(name,0)
    for(let i=0;i<=200;i++){
      const t=i/200,{syn,p,k}=motion(name,t)
      pitch.push(Math.abs(k[0].plate[1]-k[1].plate[1]))
      for(const [j,l] of p.legs.entries()){
        const a=p.arms[j],g=k[j]
        exact(distance(a.S,a.elbow),322)
        exact(distance(a.elbow,a.wrist),267)
        exact(distance(a.wrist,a.hand),67)
        exact(distance(a.hand,g.hand),0)
        exact(dot(a.rail,g.rail),1)
        exact(distance(g.pivot,g.hand),distance(base.k[j].pivot,base.k[j].hand))
        exact(distance(l.hip,l.knee),434)
        exact(distance(l.knee,l.ankle),435)
        exact(distance(l.sole,l.ankle),76)
        exact(distance(l.sole,g.plate),68)
        exact(dot(sub(l.heel,g.plate),g.normal),0)
        exact(dot(sub(l.tip,g.plate),g.normal),0)
        if(syn){
          exact(Math.hypot(g.A[1]-crank[1],g.A[2]-crank[2]),256)
          exact(distance(g.roller,g.A),1114)
          exact(distance(g.joint,g.eye),465)
          exact(distance(g.pivot,g.eye),853)
          exact(dot(sub(g.roller,ramp),[0,-slope[2],slope[1]]),0)
          ensure(g.roller[1]>ramp[1]&&g.roller[1]<ramp[1]+900,'roller travel')
        }else{
          exact(distance(g.pivot,g.eye),805)
          exact(distance(g.joint,g.end),699)
          exact(distance(g.end,g.anchor),114)
          ensure(g.outlet[2]>g.anchor[2]+480,'cable return clearance')
        }
        knees.push(l.flex)
        ankles.push(Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad)
        elbows.push(a.flex)
        wrists.push(a.bend)
        if(previous)motionStep.push(distance(previous.legs[j].ankle,l.ankle),distance(previous.arms[j].elbow,a.elbow))
      }
      previous=p
    }
    ensure(Math.min(...knees)>10&&Math.max(...knees)<130&&Math.min(...ankles)>60&&Math.max(...ankles)<118,'leg limits')
    ensure(Math.min(...elbows)>10&&Math.max(...elbows)<145&&Math.max(...wrists)<24,'arm limits')
    ensure(Math.max(...motionStep)<22,'link discontinuity '+name+' '+Math.max(...motionStep))
    if(name==='vario')ensure(pitch.at(-1)>pitch[0]+130,'stride change')
    stats[name]={kneeDegrees:range(knees),ankleDegrees:range(ankles),elbowDegrees:range(elbows),wristDegrees:range(wrists),jointTravelMm:range(motionStep),footSeparationMm:[pitch[0],pitch.at(-1)]}
  }
  ensure(maxError<.001,'rig error')
  return {samples:402,maxError,stats}
}
