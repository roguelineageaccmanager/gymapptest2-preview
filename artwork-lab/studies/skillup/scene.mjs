import {Model,X,Y,Z,rad,add,sub,len,unit,dot,spline} from '../../renderer/geometry.mjs'
import {solveLeg} from '../../character/articulated.mjs'
import {runner} from '../treadmill/runner.mjs'

const sides=[-1,1]
const floor=37,offset=691
const angle=(v,w)=>Math.acos(dot(unit(v),unit(w)))/rad
export const variants=['double','alternate']
export const hasDetail=false
export const views={full:{yaw:68,elevation:16,pad:1.074}}
function setup(v,t){
  if(!variants.includes(v))throw Error('Unknown Skillup mode')
  const alternate=v==='alternate'
  const u=alternate?.33:t
  const lean=4+38*u,hip=[0,-73-112*u,967-75*u]
  const legs=sides.map(s=>solveLeg(add(hip,X,s*94),s,{sole:[s*174,0,floor],toe:Y,normal:Z,
    kneePole:[s*147,386,1027]}))
  const reach=sides.map(s=>alternate?s*(.5-t)*49:8-17*t)
  const drop=8+u*13
  const arms=sides.map((s,i)=>{
    const phase=alternate&&s<0?1-t:t
    const S=add(add(hip,[0,Math.sin(lean*rad),Math.cos(lean*rad)],548),[s*197,reach[i],-drop])
    const shoulder=(67-(alternate?92:100)*phase)*rad
    const rotation=shoulder+(91-67*phase**1.7)*rad
    const downward=a=>[0,Math.sin(a),-Math.cos(a)]
    const upper=unit(add(downward(shoulder),X,s*.44))
    const elbow=add(S,upper,322)
    const direction=unit(add(downward(rotation),X,-s*.09))
    const wrist=add(elbow,direction,267),hand=add(wrist,direction,67)
    const rail=[0,Math.cos(rotation),Math.sin(rotation)]
    return {S,s,elbow,wrist,hand,rail,direction,palm:-s,bend:0,flex:angle(upper,direction)}
  })
  const paths=arms.map(({s,rail,hand})=>{
    const outlet=[s*201,offset-31,2136]
    const end=add(hand,rail,80)
    return {outlet,end,length:len(sub(outlet,end))}
  })
  return {arms,legs,hip,lean,reach,drop,t,paths,ties:[]}
}

function station(m){
  m.group='base'
  m.block([0,256,18.5],[600,1180,37],128,15,.19)
  m.block([0,6,35],[562,647,4],105,2,.22)
  m.group='frame'
  m.tube([[0,offset,41],[0,offset,1418]],[97,84],159,X,.43)
  m.skin(spline([[432,148,165,83],[537,131,144,74],[594,103,127,54],[624,89,101,25],
    [645,79,71,14],[686,47,37,8]].map(([y,w,d,h])=>[0,y,358,w,d+h]),3),X,Z,154,.61)
  m.tube(spline([[0,579,420],[0,604,553],[0,628,657],[0,645,763],[0,649,1122]],4),[87,57],162,X,.52)
  m.rod([0,406,357],[0,692,357],212,139)
  m.rod([0,389,357],[0,410,357],201,86)
  m.rod([0,382,357],[0,391,357],176,116)
  m.rod([0,378,357],[0,382,357],150,100)
  m.rod([0,373,357],[0,380,357],37,135)
  m.rod([0,577,754],[0,622,754],42,78)
  m.rod([0,554,754],[0,583,754],31,191)
  m.rod([0,562,925],[0,631,959],30,104)
  m.tube([[0,557,881],[0,592,982]],[106,20],91,X,.47)
  m.tube([[0,534,893],[0,561,972]],[89,4],61,X,.39)
  for(const s of sides){
    const x=s*201
    const path=[[s*42,offset,1245],[s*46,offset,1480],[s*68,offset,1674],[s*142,offset,2125]]
    m.tube(spline(path,5),[48,79],159,X,.53)
    m.rod([s*113,offset,2136],[s*230,offset,2136],45,119)
    m.rod([s*183,offset,2136],[s*224,offset,2136],47,85)
    m.rod([x,offset-23,2136],[x,offset-37,2136],15,65)
    m.rod([s*62,627,1284],[s*135,627,1284],23,94)
  }
}

export function scene(v,t){
  const p=setup(v,t),m=new Model()
  station(m)
  for(const [i,a] of p.arms.entries()){
    const {hand,rail}=a,{outlet,end}=p.paths[i]
    m.group='bar'
    m.rod(add(hand,rail,-77),end,16.5,65,'rail-grip')
    m.rod(add(hand,rail,-81),add(hand,rail,-66),30,93)
    m.group='link'
    m.rod(add(hand,rail,65),end,19,108)
    m.group='cable'
    m.rod(outlet,end,4,36)
  }
  runner(m,p)
  m.audit={machine:'DJAA',cables:p.paths}
  return m
}
const distance=(a,b)=>len(sub(a,b))
const range=a=>[Math.min(...a),Math.max(...a)].map(n=>Number(n.toFixed(3)))
function ensure(ok,why){if(!ok)throw Error(why)}
export function validate(){
  let maxError=0
  const exact=(a,b)=>{maxError=Math.max(maxError,Math.abs(a-b))}
  const knees=[],elbows=[],ankles=[],lengths=[]
  const fixed=m=>JSON.stringify(m.meshes.filter(o=>['frame','base'].includes(o.group)))
  const frame=fixed(scene('double',0))
  for(const name of variants){
    let prev
    for(const t of [0,.5,1]){
      const m=scene(name,t)
      ensure(frame===fixed(m),'changed station')
      const digits=m.meshes.filter(o=>o.tag==='finger'),cords=m.meshes.filter(o=>o.group==='cable')
      ensure(digits.length===10&&cords.length===2,'missing hand or cable')
      for(const [j,g] of m.pose.arms.entries()){
        const {hand,rail}=g
        for(const finger of digits.slice(j*5,j*5+5)){
          const distances=finger.verts.map(pt=>{const d=sub(pt,hand);return len(add(d,rail,-dot(rail,d)))})
          ensure(Math.min(...distances)>11&&Math.min(...distances)<17.5,'grip contact')
        }
        const {outlet,end}=m.pose.paths[j]
        for(const v of cords[j].verts.slice(0,24))exact(distance(v,outlet),4)
        for(const v of cords[j].verts.slice(-24))exact(distance(v,end),4)
        const points=m.meshes.filter(o=>['hand','arm','body'].includes(o.group)).flatMap(o=>o.verts)
        const path=unit(sub(outlet,end))
        const clearance=Math.min(...points.map(pt=>{
          const d=sub(pt,end)
          return len(add(d,path,-Math.max(0,dot(d,path))))
        }))
        ensure(clearance>5,'cable entered limb')
      }
    }
    for(let i=0;i<=100;i++){
      const p=setup(name,i/100)
      for(const [j,a] of p.arms.entries()){
        const q=p.paths[j],l=p.legs[j]
        exact(distance(a.S,a.elbow),322)
        exact(distance(a.wrist,a.elbow),267)
        exact(distance(a.hand,a.wrist),67)
        exact(dot(a.direction,a.rail),0)
        exact(distance(l.hip,l.knee),434)
        exact(distance(l.knee,l.ankle),435)
        exact(l.tip[2],floor)
        exact(l.heel[2],floor)
        exact(distance(q.end,add(a.hand,a.rail,80)),0)
        if(prev){
          const sign=name==='alternate'?a.s:1
          ensure(sign*(q.length-prev.paths[j].length)>0,'non-monotone cable '+name+' '+i)
          exact(distance(l.sole,prev.legs[j].sole),0)
        }
        lengths.push(q.length)
        knees.push(l.flex)
        elbows.push(a.flex)
        ankles.push(angle(l.toe,sub(l.knee,l.ankle)))
      }
      prev=p
    }
  }
  ensure(maxError<.001,'rig error')
  ensure(Math.min(...elbows)>10&&Math.max(...elbows)<145,'arm flexion')
  ensure(Math.min(...knees)>10&&Math.max(...knees)<100&&Math.min(...ankles)>60,'leg limits')
  return {samples:202,maxError,kneeDegrees:range(knees),elbowDegrees:range(elbows),ankleDegrees:range(ankles),payoutMm:range(lengths)}
}
