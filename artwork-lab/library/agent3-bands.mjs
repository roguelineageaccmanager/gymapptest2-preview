// Band family. Reference order follows the exercise guide. Positive Y is forward.
// Studio geometry is in millimetres. Post/strap dimensions are illustrative.
import assert from 'node:assert/strict'
import {Model,add,sub,mul,len,unit,cross,dot,ortho,mix,spline,X,Y,Z} from '../renderer/geometry.mjs'
import {stance,avatar,swing,rest,reachTo,both,rotate,arc,forward,sin,cos,dist,blend} from './athlete.mjs'
import {bandHandle,underfoot,freeLeg} from './agent3-pilot.mjs'

const specs=[
 ['band pull apart',152,15,'Both fists grip one flat band. Arms sweep from in front to chest level.'],
 ['band reverse fly',46,31,'One tube wraps the fixed high post. Both handles move apart at shoulder level.'],
 ['band good morning',134,17,'The loop runs from under both feet across the upper back. The guide starts at the hinge.'],
 ['calf raises with bands',118,6,'Both forefeet pin the tube. Heels rise while the handles stay by the shoulders.'],
 ['upright row with bands',151,11,'Both soles pin the tube. Pronated handles travel close to the torso below the elbows.'],
 ['shoulder press with bands',142,10,'Both soles pin the tube. The handles travel from shoulder level to overhead.'],
 ['squats with bands',128,10,'Handles beside the face. Both heels and the middle of the band stay grounded throughout descent.'],
 ['banded lateral walk',161,14,'One loop around the shins, as in the shipped pair. Left foot planted through the lateral step.'],
 ['monster walk',216,23,'Two taut loops, below the knees and at the ankles. Left foot supports a forward right step.'],
 ['external rotation with band',154,21,'Left post at elbow height. Right elbow fixed at the side as the hand rotates outward.'],
 ['internal rotation with band',154,21,'Right post at elbow height. Right elbow fixed at the side as the hand rotates inward.'],
 ['hip extension with bands',132,15,'Two hands on the post crosspiece and left sole planted. The right ankle cuff travels away from the low post.'],
 ['hip flexion with band',121,14,'Left sole planted. Low rear anchor to the right ankle cuff, right knee lifts to hip height.']
]
export const entries=specs.map(([id,yaw,elevation,support])=>({id,view:{yaw,elevation},support}))
const close=(a,b,tol=.001)=>assert.ok(Math.abs(a-b)<tol,'contact '+a+' vs '+b)
const meets=(p,q)=>close(dist(p,q),0)
function line(m,anchor,eye,r=8){
  m.group='cable'
  m.rod(anchor,eye,r,81,'band')
  return {anchor,eye,span:dist(eye,anchor)}
}
function send(m,b,arms,t,lines,contacts={},head=0){
  avatar(m,b,arms,t,{head})
  for(const l of lines){
    assert.ok(l.span>100 && Number.isFinite(l.span))
    if(l.hand)assert.ok(arms.some(a=>dist(a.hand,l.hand)<.001))
  }
  m.audit={lines,feet:b.legs.map(l=>l.sole),...contacts}
  return m
}
function planted(b){
  for(const l of b.legs){
    close(l.sole[2],0)
    close(l.tip[2],0)
    close(l.heel[2],0)
  }
}
export function post(m,p,H,rear=Y){
  // PG10 Olympic Half Rack as a visual reference only: a single fixed upright,
  // light slotted rail, dark square tubing, low diagonal brace and long floor runner.
  const [x,y]=p,across=cross(rear,Z),point=(d,z)=>add([x,y,z],rear,d)
  m.group='frame'
  m.block([x,y,H/2],[65,65,H],113,7,.32,'post')
  m.block([x,y,H],[70,70,13],72,4)
  m.tube([point(-112,34),point(371,34)],[48,30],108,across,.30)
  for(const d of [-71,326])m.rod(point(d,63),point(d,72),15,71,'bolt')
  m.tube([point(6,250),point(210,58)],[23,21],131,across,.28)
  for(const z of [-71,326])m.tube([point(z-43,9),point(z+43,9)],[51,9],76,across,.33)
  // The accent rail stops clear of the actual wrap or hand support.
  if(H>810){
    const top=H-218
    for(const s of both){
      const offset=(d,z)=>add(point(0,z),across,s*d)
      m.tube([offset(34,376),offset(34,top)],[22,4],203,rear,.31)
      for(let z=426;z<top-28;z+=88)m.rod(offset(37,z),offset(40,z),12,83)
    }
  }
}
export function tie(m,P,dir){
  const a=add(P,dir,52),w=cross(dir,Z)
  m.group='cable'
  const q=(x,y)=>add(add(P,w,x),dir,y)
  m.tube([a,q(37,34),q(37,-34),q(31,-37),q(-31,-37),q(-37,-34),q(-37,34),a],[11,5],79,Z,.63)
  m.oval(a,[12,12,12],78)
  close(dist(P,a),52)
  return a
}
function spread(t,postFly){
  const m=new Model(),b=stance({x:178,reach:35*(1-t)})
  const az=postFly?(-5+91*t):4+73*t
  const arms=both.map(s=>swing(b,s,forward(-2,s*(az+3)),forward(postFly?2:-4,s*(az-3)),postFly?Z:forward(0,s*(az-3+90)),postFly?-s:s))
  planted(b)
  const [L,R]=arms.map(a=>a.hand)
  const lines=[]
  if(postFly){
    const P=[0,1470,L[2]]
    post(m,P,P[2]+134)
    m.group='cable'
    const wrap=[[-37,0,0],[-37,34,0],[-31,37,0],[31,37,0],[37,34,0],[37,0,0]].map(p=>add(P,p))
    m.tube(wrap,8,74)
    for(const a of arms){
      const l=bandHandle(m,a,a.s<0?wrap[0]:wrap.at(-1))
      close(dist(P,l.anchor),37)
      lines.push(l)
    }
  }else{
    m.group='cable'
    m.tube([L,R],[15,5],81,Z,.67,24,'band')
    for(const a of arms){
      const h=a.hand,d=a.rail
      m.tube([h,add(h,d,52),add(add(h,d,69),Z,-9),add(add(h,d,78),Z,-63)],[15,4],81,Z,.6)
    }
    assert.ok(L[1]>126 && dist(L,R)>410)
    lines.push({anchor:L,eye:R,span:dist(L,R)})
  }
  return send(m,b,arms,t,lines,{grips:[L,R]})
}
function heels(t){
  const a=24*t,x=139,pivot=145,dy=pivot*(1-cos(a)),z=pivot*sin(a)
  const b=stance({foot:s=>({sole:[s*x,dy,z],toe:forward(-a),normal:forward(90-a),kneePole:[s*x,450,600]}),
    hip:[0,dy+76*sin(a),z+76*cos(a)+862]})
  for(const l of b.legs){
    meets(add(l.sole,l.toe,pivot),[l.s*x,pivot,0])
    close(l.heel[2],(pivot+69)*sin(a))
  }
  return b
}
function standing(t,mode){
  const m=new Model(),calf=mode==='calf',sq=mode==='squat',row=mode==='row',press=mode==='press'
  const x=calf?139:sq?175:row?118:148
  const b=calf?heels(t):sq?stance({x,height:blend(936,494,t),dy:-238*t,lean:27*t,turn:9}):stance({x,turn:4})
  if(!calf)planted(b)
  const y=calf?145:row?167:54
  const root=underfoot(m,x,y)
  const arms=both.map(s=>{
    const S=b.S(s)
    if(row){
      // Independent handles turn with the forearms. No fixed bar spans these two hands.
      const target=add(S,[-s*41,163+61*t,-622+596*t]),u=unit(sub(target,S)),d=dist(S,target)
      const along=(322**2-334**2+d*d)/(2*d),radial=Math.sqrt(322**2-along**2)
      const E=add(add(S,u,along),ortho([s,-.45,.42],u),radial)
      const F=unit(sub(target,E)),rail=unit(cross(F,Z))
      const arm=swing(b,s,sub(E,S),F,rail,1)
      meets(arm.hand,target)
      assert.ok(E[2]>target[2])
      return arm
    }
    const k=press?t:0
    const h=add(S,[s*(177-92*k),124+36*(1-k),56+574*k])
    return reachTo(b,s,h,X,1,add(S,[s*515,102,-372]),29)
  })
  const lines=arms.map(a=>{
    const anchor=root(a.s)
    close(anchor[0],a.s*(x+66))
    // The straps pass in front of the forearm. Keep the handle axis fixed between the two ears.
    if(row)return bandHandle(m,a,anchor)
    const {hand:h,rail:r}=a
    const eye=add(h,[0,102,-68])
    m.group='bar'
    m.rod(add(h,r,-65),add(h,r,65),16,81,'handle')
    for(const j of both)m.tube([add(h,r,j*64),add(add(h,r,j*73),[0,49,-35]),eye],[8,5],92,null,.7)
    m.oval(eye,[11,11,12],68)
    return {...line(m,anchor,eye),hand:h}
  })
  close(lines[0].span,lines[1].span)
  for(const [i,l] of b.legs.entries()){
    const P=calf?add(l.sole,l.toe,145):add(l.sole,l.toe,y/l.toe[1])
    close(P[1],y)
    close(P[2],0)
    assert.ok(Math.abs(P[0]-lines[i].anchor[0])>=49)
  }
  const data=send(m,b,arms,t,lines,{heels:b.legs.map(l=>l.heel)},-b.lean*.6)
  if(calf){
    // Flex only the front of the shoe about its ball. The heel and ankle stay rigidly linked.
    for(const l of b.legs){
      const toe=p=>{
        if(p[0]*l.s<0)return p
        const d=sub(p,l.sole),u=dot(d,l.toe)-145
        if(u<=0)return p
        return [p[0],145+u,dot(d,l.normal)]
      }
      for(const o of m.meshes)if(o.group==='shin')o.verts=o.verts.map(toe)
      for(const o of m.lines)if(o.group==='shin')o.path=o.path.map(toe)
      l.tip=toe(l.tip)
      close(l.tip[2],0)
    }
  }
  return data
}
function morning(t){
  const m=new Model(),k=1-t,a=67*k
  const b=stance({x:123,lean:a,dy:-202*k,height:blend(937,906,k),turn:4})
  planted(b)
  const root=underfoot(m,123,53)
  const q=(x,y,z)=>add(b.hip,rotate([x,y,z],a))
  const arms=both.map(s=>reachTo(b,s,q(s*187,185,493),rotate(Z,a),s,add(b.S(s),rotate([s*234,30,-378],a)),28))
  const lines=[]
  m.group='cable'
  for(const arm of arms){
    const s=arm.s,anchor=root(s),h=arm.hand
    const path=[anchor,...spline([h,q(s*154,122,594),q(s*103,26,624),q(s*86,-78,609),q(s*58,-98,605),q(0,-104,602)])]
    m.tube(path,[16,5],72,X,.64)
    lines.push({anchor,eye:h,hand:h,span:dist(anchor,h),shoulder:path.at(-1)})
  }
  meets(lines[0].shoulder,lines[1].shoulder)
  return send(m,b,arms,t,lines,{},-a*.38)
}
function rotation(t,external){
  const m=new Model(),b=stance({x:155})
  planted(b)
  const az=blend(-56,60,external?t:1-t)
  const arm=swing(b,1,[.075,.1,-1],forward(4,az),Z,-1)
  const arms=[rest(b,-1),arm],s=external?-1:1
  const P=[s*951,238,arm.elbow[2]]
  post(m,P,P[2]+169,[s,0,0])
  const anchor=tie(m,P,[-s,0,0])
  const h=arm.hand
  m.group='bar'
  m.rod(add(h,Z,-55),add(h,Z,55),14,81,'wrap')
  const l=line(m,anchor,h)
  close(arm.elbow[2],anchor[2])
  meets(arm.elbow,add(b.S(1),unit([.075,.1,-1]),322))
  assert.ok(Math.abs(arm.flex-90)<9)
  return send(m,b,arms,t,[l],{elbow:arm.elbow})
}
function hip(t,extend){
  const m=new Model(),b=stance({x:120,lean:extend?7:0,hip:[-22,0,942],foot:s=>({sole:[s*116,0,0],toe:forward(0,s*5)})})
  const T=extend?-5-29*t:8+82*t,shin=extend?T-5:-9+t
  const l=b.legs[1]=freeLeg(add(b.hip,X,94),1,arc(T),arc(shin),extend?-22*t:5*t)
  const P=[72,extend?619:-826,153],d=extend?1:-1
  post(m,P,extend?1490:525,[0,d,0])
  const anchor=tie(m,P,[0,-d,0])
  let arms
  if(extend){
    const c=[72,566,1350]
    m.group='bar'
    m.rod(add(c,X,-287),add(c,X,246),16.5,72,'support')
    m.rod(add(c,Y,0),add(c,Y,31),24,117)
    arms=both.map(s=>reachTo(b,s,[s*156,566,1350],X,1,add(b.S(s),[s*330,-30,-390])))
    for(const a of arms)close(dist(a.hand,[156*a.s,566,1350]),0)
  }else arms=both.map(s=>swing(b,s,[s*.34,-.29,-1],[-s*.44,.65,-.71],Y,-s))
  const axis=unit(sub(l.knee,l.ankle)),center=add(l.ankle,axis,76)
  const tangent=ortho(sub(anchor,center),axis),eye=add(center,tangent,40)
  m.group='bar'
  m.rod(add(center,axis,-28),add(center,axis,28),39,87,'cuff')
  m.oval(eye,[11,11,12],79)
  close(dist(eye,center),40)
  close(b.legs[0].sole[2],0)
  assert.ok(Math.min(l.heel[2],l.tip[2])>-.01,'free shoe through floor')
  const lines=[line(m,anchor,eye)]
  return send(m,b,arms,t,lines,{cuff:center,knee:l.knee,heel:l.heel,toe:l.tip})
}
function walk(t,monster){
  const m=new Model()
  const b=stance({hip:[-65+92*t,-105+(monster?97*t:0),788],lean:17,
    foot:s=>({sole:[s*(s<0?167:monster?213+67*t:151+231*t),s<0?0:monster?-160+405*t:0,s<0?0:78*sin(180*t)],
      toe:forward(0,s*6),kneePole:[s*330,480,620]})})
  close(b.legs[0].sole[2],0)
  assert.ok(b.legs[1].sole[2]>=0)
  const arms=both.map(s=>reachTo(b,s,[s*63+b.hip[0],b.hip[1]+446,1160],Z,-s,add(b.S(s),[s*239,-105,-390])))
  const lines=[]
  for(const [f,r] of monster?[[.13,52],[.84,31]]:[[.45,51]]){
    const [L,R]=b.legs.map(l=>mix(l.knee,l.ankle,f))
    const across=unit(sub(R,L)),out=unit(cross(Z,across)),path=[]
    for(const [j,c] of [L,R].entries()){
      for(let i=0;i<=12;i++){
        const a=i*15+180*j
        path.push(add(add(c,out,r*cos(a)),across,-r*sin(a)))
        close(dist(path.at(-1),c),r)
      }
    }
    path.push(path[0])
    m.group='cable'
    m.tube(path,[19,4],79,Z,.55,16,'loop')
    lines.push({anchor:L,eye:R,span:dist(L,R),radius:r})
  }
  return send(m,b,arms,t,lines,{stance:b.legs[0].sole},-10)
}
export function scene({id},t){
  switch(id){
    case 'band pull apart':return spread(t,false)
    case 'band reverse fly':return spread(t,true)
    case 'band good morning':return morning(t)
    case 'calf raises with bands':return standing(t,'calf')
    case 'upright row with bands':return standing(t,'row')
    case 'shoulder press with bands':return standing(t,'press')
    case 'squats with bands':return standing(t,'squat')
    case 'banded lateral walk':return walk(t,false)
    case 'monster walk':return walk(t,true)
    case 'external rotation with band':return rotation(t,true)
    case 'internal rotation with band':return rotation(t,false)
    case 'hip extension with bands':return hip(t,true)
    case 'hip flexion with band':return hip(t,false)
    default:throw Error('Unlisted band exercise '+id)
  }
}
