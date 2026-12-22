import { X,Z,unit,ortho,add,sub,cross,dot,len,mix,mul } from '../../renderer/geometry.mjs'
import { connector,attachment } from '../pulldowns/handles.mjs'

// A centred swivel with a fixed, straight or cambered shaft. A different
// palm choice never moves the joints, stops or metal sleeve.
export function bar(m,id,center,up=Z,right=X,{palm=1,spacing}={}) {
  const z=unit(up),x=ortho(right,z),y=cross(z,x)
  if(!['bar','ezbar','angledlatbar'].includes(id)||Math.abs(palm)!==1||len(y)<.999)throw Error('Cable bar frame')
  const ez=id==='ezbar',angled=id==='angledlatbar'
  const half=spacing?spacing/2:ez?232:angled?425:208
  const profile=ez?[[0,0],[64,0],[145,36],[309,-17],[368,-17]]:
    angled?[[0,0],[122,26],[313,22],[527,-64]]:[[0,0],[285,0]]
  const i=profile.findIndex(([a])=>a>=half)
  if(i<1||half-profile[i-1][0]<50||profile[i][0]-half<50)throw Error('Grip straddles a bend')
  const contacts=[]
  if(m)m.group='bar'
  for(const s of [-1,1]) {
    const path=profile.map(([a,h])=>add(add(center,x,s*a),z,h))
    const [a,b]=[path[i-1],path[i]],axis=unit(sub(b,a))
    const hand=mix(a,b,(half-profile[i-1][0])/(profile[i][0]-profile[i-1][0]))
    const rail=mul(axis,s)
    const start=add(a,axis,3),end=add(b,axis,-3)
    contacts.push({s,hand,rail,palm,start,end,radius:16.5})
    m?.tube(path,14,181,y)
    m?.rod(start,end,16.5,72,'rail-grip')
    const pt=path.at(-1),v=unit(sub(pt,path.at(-2)))
    m?.rod(add(pt,v,-8),add(pt,v,6),19.5,94)
    m?.rod(add(pt,v,-13),add(pt,v,-8),17,155)
  }
  m?.rod(add(center,x,-32),add(center,x,32),19,168)
  m?.rod(add(center,x,-13),add(center,x,13),22,108)
  return {contacts,...connector(m,center,up,right)}
}

// Four twisting cords surround a textile core. The dark core under each
// hand has the same radius as the rigid handle for the closed-finger rig.
function braid(m,a,b) {
  const axis=unit(sub(b,a)),u=ortho(Math.abs(axis[2])>.94?X:Z,axis),v=cross(axis,u)
  const l=len(sub(b,a)),steps=Math.ceil(l/6)
  m.rod(a,b,13,51)
  for(let k=0;k<4;k++) {
    const path=Array.from({length:steps+1},(_,i)=>{
      const t=i/steps,angle=t*l*.064+k*Math.PI/2
      return add(add(mix(a,b,t),u,9.5*Math.cos(angle)),v,9.5*Math.sin(angle))
    })
    m.tube(path,6.1,k%2?70:88,null,.96,8)
  }
}
export function rope(m,id,center,up=Z,right=X,{spread=99,down,side=1,hanging=false}={}) {
  const z=unit(up),x=ortho(right,z)
  const d=down?ortho(down,x):cross(z,x)
  const single=id==='singlerope'
  const span={rope:183,longrope:326,singlerope:190}[id]
  if(!span||len(d)<.99||len(x)<.99||Math.abs(side)!==1)throw Error('Cable rope frame')
  if(m)m.group='bar'
  m?.rod(add(center,x,-24),add(center,x,24),20.5,159)
  m?.rod(add(center,x,-16),add(center,x,16),21,189)
  const contacts=[]
  for(const s of single?[side]:[-1,1]) {
    const a=add(center,x,single?0:s*19),h=single?0:spread-19
    if(Math.abs(h)>=span)throw Error('Rope spread beyond tail length')
    // Total tail length is invariant. The loaded section aims from swivel
    // to the upper knuckle. The free section follows the curled hand.
    const b=add(add(a,x,s*h),z,-Math.sqrt(span**2-h**2))
    const axisHand=hanging?unit(sub(b,a)):d
    const hand=add(b,axisHand,57)
    const end=add(hand,axisHand,59)
    if(m) {
      if(hanging)braid(m,a,end)
      else {
        braid(m,a,b)
        m.oval(b,[15.5,15.5,15.5],64)
        m.rod(b,end,16.5,62,'rail-grip')
      }
      const axis=ortho(x,axisHand),across=cross(axisHand,axis)
      m.skin([[0,19],[5,26],[11,30],[34,30],[39,27],[42,20]].map(([k,r])=>[...add(end,axisHand,k),r]),axis,across,62,.91,24)
      m.rod(add(end,axisHand,36),add(end,axisHand,43),14,99)
    }
    const palm=dot(cross(d,z),x)>0?s:-s
    contacts.push({s,hand,rail:axisHand,palm,start:b,end,radius:16.5,tail:span+158})
  }
  return {contacts,...connector(m,center,up,right)}
}

export function cableAttachment(m,id,center,up=Z,right=X,options={}) {
  if(['bar','ezbar','angledlatbar'].includes(id))return bar(m,id,center,up,right,options)
  if(['rope','longrope','singlerope'].includes(id))return rope(m,id,center,up,right,options)
  return attachment(m,id,center,up,right,options.side??1)
}
