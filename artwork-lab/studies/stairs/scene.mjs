import {Model,add,sub,X,Y,Z,rad,unit,dot,len,spline} from '../../renderer/geometry.mjs'
import {solveSeated} from '../../character/articulated.mjs'
import {runner} from '../treadmill/runner.mjs'
const sides=[-1,1]
const smooth=t=>{t=Math.min(1,Math.max(0,t));return t*t*(3-2*t)}
const millStep=(j,t)=>[0,-340+(j-t)*280,265+(j-t)*200]
const rockerRadius=447
export const variants=['mill','stepper']
export const hasDetail=false
export const views={full:{yaw:14,elevation:23,pad:1.077}}

export function motion(variant,t){
  if(!variants.includes(variant))throw Error('Unknown step station')
  const mill=variant==='mill'
  const hip=mill?[0,-153,1362+39*Math.sin(Math.PI*t)**2]:[0,-231,1092+24*Math.sin(Math.PI*t)**2]
  const lean=mill?16:21
  const frames=[]
  const feet=sides.map(s=>{
    if(mill){
      // One leg stays with the descending tread. Its partner has to clear
      // both moving noses before it can touch down two treads farther up.
      const base=millStep(s===1?2:1,t)
      const advance=s<0?560*smooth((t-.23)/.72):0
      const lift=s<0?400*smooth(t/.505)+67*Math.sin(t*Math.PI)**2:0
      const a=s<0?-34*rad*smooth(t/.31)*(1-smooth((t-.43)/.28)):0
      const toe=[0,Math.cos(a),Math.sin(a)],normal=[0,-toe[2],toe[1]]
      const ankle=add(base,[s*116,advance-68,lift+76])
      return {sole:add(ankle,normal,-76),toe,normal}
    }
    const a=rad*(s*14.25*Math.cos(t*Math.PI)+1.2*Math.sin(2*t*Math.PI))
    const lower=[s*115,499,190],upper=add(lower,Z,74)
    const span=[0,-rockerRadius*Math.cos(a),rockerRadius*Math.sin(a)]
    const rear=add(lower,span),top=add(upper,span)
    frames.push({rear,top,lower,upper})
    return {sole:add(top,[0,-68,51]),toe:Y,normal:Z}
  })
  const hands=sides.map(s=>({
    hand:mill?[s*331,17,1444]:[s*309,-61,1125],
    rail:mill?[0,1,.65]:[0,1,.32],palm:-s,pole:add(hip,[s*346,-290,75])
  }))
  const p=solveSeated({hip,lean,drop:16,reach:0,hands,feet,t})
  p.ties=[]
  return {mill,p,frames}
}
function display(m,P,w,h,a){
  const u=[0,Math.sin(rad*a),Math.cos(rad*a)],b=[0,u[2],-u[1]]
  const slab=(offset,w,h,r,tone)=>{
    const start=add(P,b,offset)
    m.skin([[-1,-23],[-.97,-7],[-.91,0],[.91,0],[.97,-7],[1,-23]].map(([f,d])=>
      [...add(start,u,h*f/2),w/2+d,r]),X,b,tone,.38)
  }
  slab(0,w,h,27,135)
  slab(-23,w-6,h-6,10,95)
  slab(-34,w-48,h-54,3,68)
}

function carousel(m,p){
  m.group='base'
  m.block([0,5,50],[692,1220,90],91,38,.44)
  m.block([0,8,121],[623,1175,107],106,38,.34)
  m.group='frame'
  m.skin(spline([[61,290,490,126],[143,322,521,138],[573,350,530,122],
    [759,326,534,122],[987,297,529,103],[1080,265,513,81]].map(([z,w,y,d])=>[0,y,z,w,d]),3),X,Y,151,.47)
  for(const s of sides){
    const x=s*309
    const contour=[[-619,333,252],[-566,361,301],[-462,398,335],[-321,437,374],
      [-70,534,466],[174,622,551],[372,673,606],[488,686,597],[611,594,485]]
    m.skin(spline(contour.map(([y,z,h])=>[x,y,z,74,h*.79]),3),X,Z,147,.42)
    m.tube(spline([[-473,565],[-375,661],[-183,817],[200,1104],[361,1161],[585,1148]]
      .map(([y,z])=>[x,y,z]),3),[72,23],166,X,.45)
    m.tube(spline([[-516,555],[-328,687],[238,1110],[363,1150],[566,1149]]
      .map(([y,z])=>[s*384,y,z-86]),3),[5,9],104,X,.6)
    m.block([s*306,-500,594],[123,251,43],90,14)
    const {hand,rail}=p.arms[s===1?1:0],v=d=>add(hand,rail,d)
    m.tube(spline([[s*331,-340,638],[s*331,-487,1067],[s*331,-483,1122],
      [s*331,-448,1158],v(-184),v(-72)],3),23,103,X)
    m.tube(spline([v(70),v(158),[s*331,232,1560],[s*331,326,1589],[s*331,551,1872]],3),22,99,X)
    m.tube(spline([[s*331,324,1591],[s*331,393,1448],[s*331,480,1419],[s*257,585,1419]],4),21,111,X)
  }
  m.tube(spline([[0,503,1027],[0,591,1324],[0,615,1546],[0,564,1744]],3),[73,43],182,X,.54)
  m.rod([-298,585,1419],[298,585,1419],29,111)
  m.block([0,523,1525],[333,154,31],114,13)
  display(m,[0,575,1749],434,342,36)
  m.group='steps'
  for(let j=0;j<=4;j++){
    const [,y,z]=millStep(j,p.t)
    const from=Math.max(-578,y-140),to=Math.min(403,y+140)
    if(from>=to)continue
    m.block([0,(from+to)/2,z-16],[468,to-from,32],95,5,.24,'tread')
    m.block([0,(from+to)/2,z-3],[452,to-from,6],116,2,.19)
    if(y-140>=from-.01){
      m.block([0,from+13,z-11],[468,26,22],181,5)
      const low=Math.max(z-200,124)
      if(z>low)m.block([0,from+15,(z+low)/2],[463,29,z-low],78,6,.22)
    }
  }
}

function stepper(m,p,frames){
  m.group='base'
  m.rod([-329,699,38],[329,699,38],25,109)
  for(const s of sides){
    m.block([s*309,-301,22],[71,82,44],78,12)
    m.block([s*302,699,17],[65,75,31],78,12)
    m.tube(spline([[s*98,475,76],[s*254,200,45],[s*309,-221,45],[s*309,-301,45]],4),26,124,X)
  }
  m.group='frame'
  const body=[[40,139,513,171],[130,174,534,214],[386,181,511,229],[571,164,535,197],
    [762,121,563,153],[916,86,571,104],[980,53,581,62]]
  m.skin(spline(body.map(([z,w,y,d])=>[0,y,z,w,d]),4),X,Y,144,.59)
  m.tube(spline([[0,513,909],[0,580,1056],[0,567,1196],[0,496,1269]],3),[57,45],161,X,.48)
  display(m,[0,452,1342],442,366,24)
  m.block([0,413,1126],[409,202,67],113,29,.46)
  for(const [i,s] of sides.entries()){
    m.rod([s*104,503,272],[s*134,503,272],49,103)
    const {hand,rail}=p.arms[i],v=d=>add(hand,rail,d)
    const vertical=[[s*309,-301,39],[s*309,-297,862],[s*309,-264,987],[s*309,-231,1045],v(-121),v(-70)]
    m.tube(spline(vertical,4),21,121,X)
    const upper=[v(69),v(183),[s*309,257,1259],[s*300,339,1461],[s*287,491,1657],
      [s*202,524,1705],[0,526,1708]]
    m.tube(spline(upper,4),21,112,X)
    m.tube(spline([[s*297,332,1452],[s*257,448,1167],[s*155,525,1097],[0,548,1094]],3),16,129,X)
  }
  m.group='steps'
  for(const {rear,top,lower,upper} of frames){
    for(const [a,b] of [[rear,lower],[top,upper]]){
      m.tube([a,b],[34,21],119,X,.49)
      m.rod(add(a,X,-46),add(a,X,46),25,95)
    }
    m.tube([rear,add(top,Z,16)],[39,31],129,X,.59)
    m.block(add(top,Z,29),[197,348,42],107,17,.29,'pedal')
    m.block(add(top,Z,47),[172,321,8],149,4,.27)
  }
}

export function scene(variant,t){
  const {p,frames,mill}=motion(variant,t),m=new Model()
  if(mill)carousel(m,p)
  else stepper(m,p,frames)
  m.group='bar'
  for(const a of p.arms)m.rod(add(a.hand,a.rail,-93),add(a.hand,a.rail,93),16.5,65,'rail-grip')
  runner(m,p)
  m.audit={machine:mill?'DFE-DGE':'OTHER-STAIR-STEPPER',configuration:mill?'consecutive treads':'two independently level pedals'}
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
    const fixed=m=>JSON.stringify(m.meshes.filter(o=>['base','frame','bar'].includes(o.group)))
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
    const knees=[],ankles=[],elbows=[],wrists=[],motionStep=[]
    let previous
    for(let i=0;i<=200;i++){
      const t=i/200,{mill,p,frames}=motion(name,t)
      for(const [j,l] of p.legs.entries()){
        const a=p.arms[j]
        exact(distance(a.S,a.elbow),322)
        exact(distance(a.elbow,a.wrist),267)
        exact(distance(a.wrist,a.hand),67)
        exact(distance(a.hand,start.pose.arms[j].hand),0)
        exact(distance(l.hip,l.knee),434)
        exact(distance(l.knee,l.ankle),435)
        exact(distance(l.sole,l.ankle),76)
        if(mill){
          // Evaluate the top directly at the toe and heel. During recovery
          // the shoe pitches down and all subsequent steps are higher.
          for(const pt of [l.heel,l.tip]){
            const j=Math.floor((pt[1]+480)/280+t)
            const gap=pt[2]-millStep(j,t)[2]
            ensure(gap>=-.001&&Math.abs(pt[0])+57<=234,'step contact '+i+' '+gap)
            if(l.s===1||i===0||i===200)exact(gap,0)
          }
        }else{
          const {rear,top,lower,upper}=frames[j]
          exact(distance(top,upper),rockerRadius)
          exact(distance(rear,lower),rockerRadius)
          exact(distance(rear,top),74)
          exact(distance(add(top,[0,-68,51]),l.sole),0)
          exact(l.heel[2],l.tip[2])
        }
        knees.push(l.flex)
        ankles.push(Math.acos(dot(l.toe,unit(sub(l.knee,l.ankle))))/rad)
        elbows.push(a.flex)
        wrists.push(a.bend)
        if(previous)motionStep.push(distance(previous.legs[j].ankle,l.ankle))
      }
      previous=p
    }
    ensure(Math.min(...knees)>10&&Math.max(...knees)<130&&Math.min(...ankles)>60&&Math.max(...ankles)<118,'leg limits')
    ensure(Math.min(...elbows)>10&&Math.max(...elbows)<145&&Math.max(...wrists)<24,'arm limits')
    ensure(Math.max(...motionStep)<20,'step discontinuity')
    stats[name]={kneeDegrees:range(knees),ankleDegrees:range(ankles),elbowDegrees:range(elbows),wristDegrees:range(wrists),ankleStepMm:range(motionStep)}
  }
  ensure(maxError<.001,'rig error')
  return {samples:402,maxError,stats}
}
