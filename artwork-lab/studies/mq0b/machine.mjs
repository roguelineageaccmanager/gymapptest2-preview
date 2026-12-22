// Adjustable MQ0B column. Coordinates in mm. The user faces +Y.
// The trolley height is the centre of its outlet between the two sheaves.
import { X,Y,Z,Model,add,sub,unit,len,spline,dot } from '../../renderer/geometry.mjs'
import { cableAttachment } from '../accessories/cable.mjs'
import { connector } from '../pulldowns/handles.mjs'

const r=55,pi=Math.PI
const point=(p,a)=>add(p,[0,r*Math.cos(a),r*Math.sin(a)])
const arc=(p,a,b,n=24)=>Array.from({length:n+1},(_,i)=>point(p,a+(b-a)*i/n))
export function outlet(y,h) {
  if(h<221||h>2030)throw Error('MQ0B carriage out of range')
  return {y,h,lower:[0,y,h-r],upper:[0,y,h+r]}
}
export function line(o,eye) {
  const high=eye[2]>=o.h
  const p=high?o.upper:o.lower,d=sub(eye,p)
  const angle=Math.atan2(d[2],d[1]),a=angle<0?angle+pi*2:angle
  const delta=Math.acos(r/Math.hypot(d[1],d[2]))
  const end=high?a-2*pi+delta:a-delta
  const sweep=high?arc(p,0,end):[...arc(o.upper,0,-pi/2),...arc(p,pi/2,end).slice(1)]
  const contact=sweep.at(-1),up=unit(sub(contact,eye)),free=len(sub(eye,contact))
  const length=free+r*(high?-end:end)
  const lift=(length-pi*r/2-137)/2
  if(!Number.isFinite(lift)||lift<0||lift>1210||free<=113)throw Error('Invalid free cable '+free+' lift '+lift)
  return {o,p,end,sweep,contact,up,free,lift,length,eye,lead:add(eye,up,92),joint:add(eye,up,Math.min(free,235))}
}

// A swivel pivots through the real attachment eye. The grip or bridge
// orientation is controlled by the hands, the stop always faces the outlet.
export function hardware(m,o,id,center,up=Z,right=X,options={}) {
  const layer=m?new Model():null
  const parts=cableAttachment(layer,id,center,up,right,options)
  const run=line(o,parts.eye)
  if(m) {
    const link=new Model()
    connector(link,add(parts.eye,run.up,-49),run.up,right)
    m.meshes.push(...layer.meshes.filter(q=>q.group==='bar'),layer.meshes.find(q=>q.group==='link'),...link.meshes.slice(1))
  }
  return {...parts,run,lead:run.lead}
}

function wheel(m,p,show=true) {
  const at=x=>add(p,X,x)
  m.rod(at(-21),at(21),51,61)
  if(show)for(const s of [-1,1]) {
    m.rod(at(s*21),at(s*31),55,108)
    m.rod(at(s*31),at(s*36),15,166)
  }
}
function transmission(m,run) {
  const {o:{y,h},lift,free,sweep,joint,lead}=run
  const floor=[0,y+255,169],a=[0,y+365,2040],b=[0,y+608,2040],
    moving=[0,y+608,616+lift],c=[0,y+498,2352],d=[0,y+110,2352]
  const path=[[0,y+200,h-38],...arc(floor,pi,2*pi),...arc(a,pi,pi/2),
    ...arc(b,pi/2,0),...arc(moving,0,-pi),...arc(c,0,pi/2),...arc(d,pi/2,pi),...sweep]
  m.group='frame'
  for(const p of [floor,a,b,moving,c,d])wheel(m,p)
  m.group='cable'
  m.tube(free>235?[...path,joint]:path,3.8,37,X,1,16)
  m.group='lead'
  m.rod(lead,joint,3.8,37)
  m.cable={...run,path}
}

export function machine(m,run) {
  const {o:{y,h,upper,lower},lift}=run
  const p=(x,d,z)=>[x,y+d,z]
  const steel=(arr,s=1)=>spline(arr.map(([x,d,z])=>p(x*s,d,z)))
  m.group='base'
  m.rod(p(0,127,99),p(0,726,99),42,161)
  m.rod(p(-329,691,108),p(329,691,108),41,171)
  m.rod(p(0,159,10),p(0,159,135),43,99)
  m.rod(p(0,159,0),p(0,159,24),57,60)
  for(const s of [-1,1]) {
    m.tube(steel([[311,73,113],[311,387,113],[311,642,113],[276,691,113],[208,691,113]],s),37,176)
    m.rod(p(311*s,128,15),p(311*s,128,114),36,101)
    m.rod(p(311*s,128,0),p(311*s,128,22),63,61)
    m.rod(p(206*s,691,12),p(206*s,691,222),41,127)
    m.rod(p(206*s,691,0),p(206*s,691,18),54,61)
  }
  m.group='frame'
  m.block(p(0,641,1230),[436,206,1821],125,37,.4)
  m.block(p(0,540,1198),[91,38,1727],50,15,.34)
  for(const s of [-1,1]) {
    m.block(p(126*s,569,1202),[175,120,1761],160,28,.32)
    m.tube(steel([[188,709,276],[225,701,339],[225,701,2034],[221,698,2123],[169,682,2200],[76,681,2210]],s),
      [38,41],192,X,.76)
    m.tube(steel([[183,587,287],[217,532,296],[238,412,329],[238,386,407],
      [238,386,1820],[227,412,1940],[195,580,2197]],s),16,188)
  }
  m.tube([p(-244,585,286),p(244,585,286)],[39,36],175,Y,.74)
  m.block(p(0,546,2204),[490,449,88],170,27,.56)
  m.block(p(0,546,2110),[351,210,139],117,25,.56)
  m.rod(p(0,104,2248),p(0,468,2248),26,157)
  for(const d of [110,498])m.rod(p(0,d,2246),p(0,d,2352),19,120)
  m.block(p(0,513,425+lift),[62,15,267],89,6,.45,'load')
  for(let i=0;i<6;i++)m.block(p(0,501,326+41*i+lift),[59,7,5],138,2,.48,'load')
  m.rod(p(0,477,356+lift),p(0,519,356+lift),18,206,'load')
  m.oval(p(0,479,356+lift),[20,16,19],214,'load')
  m.tube([p(0,159,96),p(0,159,2255)],[27,27],196,X,.45)
  for(const s of [-1,1])m.rod(p(s*27,159,118),p(s*27,159,2246),7,104)
  // Two opposed guide wheels retain the taut line at low and high pulls.
  wheel(m,upper)
  wheel(m,lower)
  m.group='carrier'
  m.block(p(0,159,h),[119,109,158],134,19,.49)
  m.rod(p(-94,162,h),p(-44,162,h),16,82)
  m.oval(p(-96,162,h),[18,23,23],77)
  for(const s of [-1,1]) {
    const q=(d,z)=>p(s*38,d,h+z)
    m.tube([q(0,-55),q(0,55)],[7,50],149,X,.61)
    m.tube([q(0,0),q(138,0)],[7,41],149,X,.68)
    for(const z of [-55,55]) {
      m.rod(q(-1,z),p(45*s,0,h+z),50,148)
      m.rod(q(0,z),p(49*s,0,h+z),12,78)
    }
  }
  transmission(m,run)
}

export function checkRoute(run) {
  const {up,p,contact,eye,lead,length,lift}=run
  const tangent=Math.abs(dot(up,unit(sub(contact,p))))
  const fixed=Math.abs(length-2*lift-137-pi*r/2)
  if(tangent>1e-6||fixed>.001||Math.abs(len(sub(lead,eye))-92)>.001)throw Error('MQ0B cable seam or tangent')
  return tangent
}
